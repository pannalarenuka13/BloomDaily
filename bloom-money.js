// bloom-money.js — BloomDaily Money Tracker PDF Statement & Review Module
(() => {
  const CATEGORIES = [
    "Food & Dining",
    "Groceries",
    "Shopping",
    "Transportation",
    "Education",
    "Healthcare",
    "Bills & Utilities",
    "Entertainment",
    "Travel",
    "Housing",
    "Personal Care",
    "Transfers",
    "Income",
    "Other",
  ];

  const MONTHS = {
    jan: 0, january: 0,
    feb: 1, february: 1,
    mar: 2, march: 2,
    apr: 3, april: 3,
    may: 4,
    jun: 5, june: 5,
    jul: 6, july: 6,
    aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    oct: 9, october: 9,
    nov: 10, november: 10,
    dec: 11, december: 11,
  };

  function normalizeText(str = "") {
    return String(str)
      .replace(/〒/g, "₹")
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+/g, " ")
      .trim();
  }

  function parseAmount(raw) {
    if (raw == null) return null;
    const cleaned = String(raw)
      .replace(/[₹〒,\s]/g, "")
      .replace(/[^\d.+-]/g, "");
    if (!cleaned || cleaned === "." || cleaned === "-" || cleaned === "+") return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
  }

  function parseDateStr(raw) {
    if (!raw) return null;
    const s = normalizeText(raw).replace(",", "");
    const m = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/);
    if (!m) return null;
    const day = parseInt(m[1], 10);
    const monthIdx = MONTHS[m[2].toLowerCase()];
    const year = parseInt(m[3], 10);
    if (monthIdx === undefined || day < 1 || day > 31) return null;
    const dt = new Date(Date.UTC(year, monthIdx, day));
    if (dt.getUTCMonth() !== monthIdx || dt.getUTCDate() !== day) return null;
    return dt.toISOString().slice(0, 10); // YYYY-MM-DD
  }

  function categorizeTransaction(description = "", isCredit = false) {
    const d = description.toLowerCase();
    if (isCredit) {
      if (/\breversal\b|\brefund\b/.test(d)) return { category: "Transfers", source: "rule:reversal" };
      if (/salary|payroll|stipend|dividend|interest|received from/.test(d)) {
        return { category: "Income", source: "rule:credit" };
      }
      return { category: "Transfers", source: "rule:incoming" };
    }

    if (/swiggy|zomato|bakery|foods|dhaba|cool drinks|pani puri|biriyani|mess|coffee|ice gola|waffles|burger king|dakshina ruchulu|ibaco|sweet magic|vasanta grand|grills and rolls|punugu|malpoori|badam milk/.test(d)) {
      return { category: "Food & Dining", source: "rule:food" };
    }
    if (/blinkit|zepto|zeptonow|avenue supermarts|kirana|vegetables|fruits|dairy|creamery|oil and department|supermarket|grocery/.test(d)) {
      return { category: "Groceries", source: "rule:groceries" };
    }
    if (/amazon|meesho|flipkart|myntra|fashion|variety|fancy|zudio|baazar retail/.test(d)) {
      return { category: "Shopping", source: "rule:shopping" };
    }
    if (/rapido|metro|transportation|transport|auto|cab|uber|ola|fuel|petrol|diesel|parking/.test(d)) {
      return { category: "Transportation", source: "rule:transport" };
    }
    if (/vrsiddhartha|siddhartha|college|university|school|tuition|exam|pgecet|railway recruitment|rrb|xerox|internet/.test(d)) {
      return { category: "Education", source: "rule:education" };
    }
    if (/apollo|pharmacy|medicals|pharma|hospital|clinic|doctor|dr\.|health|patanjali arogya|herbals/.test(d)) {
      return { category: "Healthcare", source: "rule:healthcare" };
    }
    if (/power distribution|apcpdcl|electricity|bill payment|recharge|airtel|bsnl|jio|broadband|water bill/.test(d)) {
      return { category: "Bills & Utilities", source: "rule:utilities" };
    }
    if (/movie|cinema|pvr|inox|spotify|netflix|hotstar|gaming|lighthouses/.test(d)) {
      return { category: "Entertainment", source: "rule:entertainment" };
    }
    if (/irctc|railway|flight|indigo|air india|makemytrip|goibibo|hotel|resort/.test(d)) {
      return { category: "Travel", source: "rule:travel" };
    }
    if (/rent|pg |hostel|maintenance|housing|home needs/.test(d)) {
      return { category: "Housing", source: "rule:housing" };
    }
    if (/salon|spa|parlour|skincare|cosmetic|grooming/.test(d)) {
      return { category: "Personal Care", source: "rule:care" };
    }
    if (/^paid to\b|\btransfer\b|\bupi\b|\bneft\b|\bimps\b|\brtgs\b/.test(d)) {
      return { category: "Transfers", source: "rule:p2p" };
    }
    return { category: "Other", source: "rule:fallback" };
  }

  async function sha256Hex(input) {
    const buf = new TextEncoder().encode(input);
    const hash = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  async function buildDedupeKey(tx, userId = "") {
    const refPart = (tx.reference || "").trim();
    const base = refPart
      ? `${userId}|ref:${refPart}|${tx.txn_date}|${tx.amount_out}|${tx.amount_in}`
      : `${userId}|${tx.txn_date}|${tx.txn_time || ""}|${normalizeText(tx.description).toLowerCase()}|${tx.amount_out}|${tx.amount_in}`;
    const dedupe_key = await sha256Hex(base);
    const id = `tx_${dedupe_key.slice(0, 24)}`;
    return { id, dedupe_key };
  }

  // --- PDF Validation & Text / OCR Extraction ---
  async function loadPdfJs() {
    if (window.pdfjsLib) return window.pdfjsLib;
    const mod = await import("./vendor/pdf.min.mjs");
    const lib = mod.default || mod;
    lib.GlobalWorkerOptions.workerSrc = "./vendor/pdf.worker.min.mjs";
    window.pdfjsLib = lib;
    return lib;
  }

  async function extractPdfPages(file, onProgress) {
    const buffer = await file.arrayBuffer();
    const header = new TextDecoder("latin1").decode(buffer.slice(0, 8));
    if (!header.startsWith("%PDF-")) {
      throw new Error("Invalid file header: selected file is not a valid PDF.");
    }

    const pdfjsLib = await loadPdfJs();
    let doc;
    try {
      doc = await pdfjsLib.getDocument({ data: buffer }).promise;
    } catch (err) {
      if (err && (err.name === "PasswordException" || /password/i.test(err.message || ""))) {
        throw new Error("This PDF is password-protected. Please unlock/export it without a password and try again.");
      }
      throw new Error(`Unable to read PDF (${err?.message || "corrupted or malformed file"}).`);
    }

    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      if (onProgress) onProgress(`Reading page ${p} of ${doc.numPages}...`);
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      // Group items by Y coordinate to preserve lines
      const rowsMap = new Map();
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const y = Math.round(item.transform[5] / 3) * 3;
        if (!rowsMap.has(y)) rowsMap.set(y, []);
        rowsMap.get(y).push({ x: item.transform[4], str: item.str });
      }
      const sortedLines = Array.from(rowsMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([, items]) =>
          items
            .sort((a, b) => a.x - b.x)
            .map((i) => i.str)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
        )
        .filter(Boolean);

      let pageText = sortedLines.join("\n");

      // OCR fallback when embedded text layer is sparse/missing (scanned/image PDF)
      if (pageText.replace(/[^A-Za-z0-9]/g, "").length < 25 && window.Tesseract) {
        if (onProgress) onProgress(`Running OCR on scanned page ${p} of ${doc.numPages}...`);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;
        const ocr = await window.Tesseract.recognize(canvas, "eng");
        if (ocr?.data?.text) pageText = ocr.data.text;
      }

      pages.push({ pageNumber: p, text: normalizeText(pageText), lines: sortedLines });
    }

    const combined = pages.map((p) => p.text).join("\n").trim();
    if (!combined) {
      throw new Error("No readable text or transactions could be extracted from this PDF.");
    }
    return pages;
  }

  // --- Layout-Specific Parsers ---
  function parseReceiptPdf(pages, fileName) {
    const txns = [];
    const dateRe = /\b(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})\b/;
    const amtRe = /([+-]?\d[\d,]*\.\d{2})/;

    for (const page of pages) {
      for (const line of page.lines) {
        if (/^(Name\s*\|\s*Bank|Transaction History|Powered by UPI|YES BANK|\d{1,2}\s+[A-Za-z]+\s+\d{4}\s+to\s+\d{1,2}\s+[A-Za-z]+\s+\d{4})/i.test(line)) {
          continue;
        }
        const dm = line.match(dateRe);
        const am = line.match(amtRe);
        if (!dm || !am) continue;

        const txnDate = parseDateStr(dm[1]);
        const rawAmt = parseAmount(am[1]);
        if (!txnDate || rawAmt === null) continue;

        const isFailed = /\bFAILED\b/i.test(line);
        const isCredit = /^\+/.test(am[1].trim());
        const absAmt = Math.abs(rawAmt);
        const amount_in = isCredit ? absAmt : 0;
        const amount_out = isCredit ? 0 : absAmt;

        const descPart = line
          .slice(0, am.index)
          .replace(/\bUnion\s*(?:XXXX)?\d+\b/gi, "")
          .replace(/\|/g, " ")
          .replace(/\s+/g, " ")
          .trim() || "UPI Transaction";

        const cat = categorizeTransaction(descPart, isCredit);
        txns.push({
          txn_date: txnDate,
          txn_time: "",
          description: descPart,
          reference: "",
          upi_id: "",
          amount_out,
          amount_in,
          balance: null,
          category: cat.category,
          category_source: cat.source,
          status: isFailed ? "failed_review" : "auto",
          needs_review: isFailed || descPart.length < 2,
          source: `pdf:receipt:${fileName}`,
        });
      }
    }
    return txns;
  }

  function parseGPayPdf(pages, fileName) {
    const txns = [];
    const blockStartRe = /^(\d{1,2}\s+[A-Za-z]{3},\s+\d{4})\s+(\d{1,2}:\d{2}\s*(?:AM|PM))?\s*(.*)$/i;
    const allLines = pages.flatMap((p) => p.lines);

    let current = null;
    const flush = () => {
      if (!current) return;
      const joined = current.parts.join(" ");
      if (!/UPI Transaction ID:/i.test(joined) && !/Paid to|Received from/i.test(joined)) {
        current = null;
        return;
      }
      const refMatch = joined.match(/UPI Transaction ID:\s*([A-Za-z0-9]+)/i);
      const amtMatch = joined.match(/(?:₹|〒)\s*([\d,]+(?:\.\d{1,2})?)/) || joined.match(/\b([\d,]+\.\d{2})\b/);
      const amount = amtMatch ? parseAmount(amtMatch[1]) : null;

      const isReceived = /\bReceived from\b/i.test(joined) || /\bPaid to Union Bank\b/i.test(joined);
      const isPaid = /\bPaid to\b/i.test(joined) || /\bPaid by Union Bank\b/i.test(joined);
      const isCredit = isReceived && !isPaid ? true : false;

      let desc = joined
        .replace(/UPI Transaction ID:\s*[A-Za-z0-9]+/gi, "")
        .replace(/Paid (?:to|by) Union Bank of India\s*\d*/gi, "")
        .replace(/(?:₹|〒)\s*[\d,]+(?:\.\d{1,2})?/g, "")
        .replace(/\s+/g, " ")
        .trim();

      const cat = categorizeTransaction(desc, isCredit);
      txns.push({
        txn_date: current.txn_date,
        txn_time: current.txn_time,
        description: desc || "Google Pay UPI",
        reference: refMatch ? refMatch[1] : "",
        upi_id: "",
        amount_out: amount !== null && !isCredit ? amount : 0,
        amount_in: amount !== null && isCredit ? amount : 0,
        balance: null,
        category: cat.category,
        category_source: cat.source,
        status: "auto",
        needs_review: amount === null || (!isReceived && !isPaid),
        source: `pdf:gpay:${fileName}`,
      });
      current = null;
    };

    for (const line of allLines) {
      if (/^(Google Pay|Transaction statement period|Date & time|Transaction statement|Note:|Powered by UPI|Page \d+ of \d+)/i.test(line)) {
        continue;
      }
      const m = line.match(blockStartRe);
      if (m && parseDateStr(m[1])) {
        flush();
        current = {
          txn_date: parseDateStr(m[1]),
          txn_time: normalizeText(m[2] || ""),
          parts: [normalizeText(m[3] || "")].filter(Boolean),
        };
      } else if (current) {
        current.parts.push(line);
      }
    }
    flush();
    return txns;
  }

  function parseNaviPdf(pages, fileName) {
    const txns = [];
    const dateStartRe = /^(\d{1,2}\s+[A-Za-z]{3}\s+\d{4})\b(.*)$/i;
    const allLines = pages.flatMap((p) => p.lines);

    let current = null;
    const flush = () => {
      if (!current) return;
      const joined = current.parts.join(" ");
      if (!/(Paid to|Received from|Bill payment of|Recharge of|UPI txn ID:)/i.test(joined)) {
        current = null;
        return;
      }
      const refMatch = joined.match(/UPI txn ID:\s*([A-Za-z0-9]+)/i);
      const rupeeMatch = joined.match(/(?:₹|〒)\s*([\d,]+(?:\.\d{1,2})?)/);
      const trailingNumMatch = joined.match(/\b6231\b[^\d]*([\d,]+(?:\.\d{1,2})?)\s*$/) || joined.match(/\s([\d,]+(?:\.\d{1,2})?)\s*$/);
      const amount = rupeeMatch
        ? parseAmount(rupeeMatch[1])
        : trailingNumMatch
        ? parseAmount(trailingNumMatch[1])
        : null;

      const isCredit = /\bReceived from\b/i.test(joined) || /\bReversal\b/i.test(joined);
      let desc = joined
        .replace(/UPI txn ID:\s*[A-Za-z0-9]+/gi, "")
        .replace(/\bUnion Bank of India\b/gi, "")
        .replace(/\b6231\b/g, "")
        .replace(/\b\d{1,2}:\d{2}\s*(?:AM|PM)\b/gi, "")
        .replace(/(?:₹|〒)\s*[\d,]+(?:\.\d{1,2})?/g, "")
        .replace(/\s+[\d,]+(?:\.\d{1,2})?\s*$/, "")
        .replace(/\s+/g, " ")
        .trim();

      const cat = categorizeTransaction(desc, isCredit);
      txns.push({
        txn_date: current.txn_date,
        txn_time: current.txn_time,
        description: desc || "Navi UPI Transaction",
        reference: refMatch ? refMatch[1] : "",
        upi_id: "",
        amount_out: amount !== null && !isCredit ? amount : 0,
        amount_in: amount !== null && isCredit ? amount : 0,
        balance: null,
        category: cat.category,
        category_source: cat.source,
        status: "auto",
        needs_review: amount === null,
        source: `pdf:navi:${fileName}`,
      });
      current = null;
    };

    for (const line of allLines) {
      if (/^(navi UPI|NIFIED PAYMENTS INTERFACE|RENUKA PANNALA|\+91\s*\d+|Transaction statement from|ALL UPI,|Date\s*\|\s*Transaction|Powered by UPI)/i.test(line)) {
        continue;
      }
      const m = line.match(dateStartRe);
      if (m && parseDateStr(m[1])) {
        flush();
        const rest = normalizeText(m[2] || "");
        const tm = rest.match(/^(\d{1,2}:\d{2}\s*(?:AM|PM))\s*(.*)$/i);
        current = {
          txn_date: parseDateStr(m[1]),
          txn_time: tm ? tm[1].toUpperCase() : "",
          parts: [tm ? tm[2] : rest].filter(Boolean),
        };
      } else if (current) {
        current.parts.push(line);
      }
    }
    flush();
    return txns;
  }

  async function extractTransactionsFromPdf(file, onProgress) {
    const pages = await extractPdfPages(file, onProgress);
    const fullText = pages.map((p) => p.text).join("\n");

    let rawTxns = [];
    if (/Google Pay/i.test(fullText) && /UPI Transaction ID:/i.test(fullText)) {
      rawTxns = parseGPayPdf(pages, file.name);
    } else if (/Transaction History/i.test(fullText) && /\b(SUCCESS|FAILED)\b/i.test(fullText)) {
      rawTxns = parseReceiptPdf(pages, file.name);
    } else {
      rawTxns = parseNaviPdf(pages, file.name);
    }

    // Attach deterministic keys
    const enriched = [];
    for (let i = 0; i < rawTxns.length; i++) {
      const tx = rawTxns[i];
      const keys = await buildDedupeKey({ ...tx, seq: i });
      enriched.push({ ...tx, seq: i, id: keys.id, dedupe_key: keys.dedupe_key });
    }
    return enriched;
  }

  // --- Supabase Persistence (Deduplicated via dedupe_key & id) ---
  async function saveConfirmedTransactionsToSupabase(supabaseClient, userId, transactions) {
    if (!supabaseClient || !userId) {
      throw new Error("Sign in first so transactions can be saved to your Supabase account.");
    }
    const valid = transactions.filter((t) => !t.excluded && (Number(t.amount_out) > 0 || Number(t.amount_in) > 0));
    if (!valid.length) return { insertedOrUpdated: 0 };

    // Fetch existing dedupe_keys for this user to avoid duplicate imports
    const keys = valid.map((v) => v.dedupe_key);
    const { data: existingRows, error: selErr } = await supabaseClient
      .from("bloom_transactions")
      .select("dedupe_key")
      .eq("user_id", userId)
      .in("dedupe_key", keys);

    if (selErr) throw selErr;
    const existingSet = new Set((existingRows || []).map((r) => r.dedupe_key));
    const fresh = valid.filter((v) => !existingSet.has(v.dedupe_key));

    if (!fresh.length) {
      return { insertedOrUpdated: 0, skippedDuplicates: valid.length };
    }

    const rows = fresh.map((t, idx) => ({
      user_id: userId,
      id: t.id,
      dedupe_key: t.dedupe_key,
      txn_date: t.txn_date,
      txn_time: t.txn_time || null,
      description: t.description,
      upi_id: t.upi_id || null,
      reference: t.reference || null,
      amount_out: Number(t.amount_out || 0),
      amount_in: Number(t.amount_in || 0),
      balance: t.balance ?? null,
      purpose: t.purpose || "",
      category: CATEGORIES.includes(t.category) ? t.category : "Other",
      category_source: t.category_source || "user:confirmed",
      status: t.status === "failed_review" ? "failed" : "confirmed",
      kind: Number(t.amount_in) > 0 && Number(t.amount_out) === 0 ? "cr" : "dr",
      source: t.source || "pdf_import",
      seq: t.seq ?? idx,
      deleted: false,
      updated_at: new Date().toISOString(),
    }));

    const { error: insErr } = await supabaseClient
      .from("bloom_transactions")
      .upsert(rows, { onConflict: "user_id,id", ignoreDuplicates: true });

    if (insErr) throw insErr;
    return {
      insertedOrUpdated: rows.length,
      skippedDuplicates: valid.length - rows.length,
    };
  }

  // --- Preview & Dashboard Renderer ---
  function renderPreviewModal(containerEl, stagedTxns, onConfirm) {
    const totalDebit = stagedTxns.reduce((s, t) => s + (t.excluded ? 0 : Number(t.amount_out || 0)), 0);
    const totalCredit = stagedTxns.reduce((s, t) => s + (t.excluded ? 0 : Number(t.amount_in || 0)), 0);
    const activeCount = stagedTxns.filter((t) => !t.excluded).length;

    containerEl.innerHTML = `
      <div class="bd-pdf-preview" style="background:#fffafc;border:1px solid #f3d5e2;border-radius:16px;padding:16px;margin-top:14px;">
        <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <strong>Extraction Preview</strong>
            <div style="font-size:13px;color:#6b5b63;">
              Transactions: <b>${activeCount}</b> (${stagedTxns.length} parsed) ·
              Total Debit: <b style="color:#b8325a;">₹${totalDebit.toFixed(2)}</b> ·
              Total Credit: <b style="color:#1f7a5c;">₹${totalCredit.toFixed(2)}</b>
            </div>
          </div>
          <button type="button" id="bdConfirmSavePdfBtn" style="background:#d65a8a;color:#fff;border:none;border-radius:10px;padding:10px 16px;font-weight:600;cursor:pointer;">
            Confirm & Save (${activeCount})
          </button>
        </div>
        <div style="overflow-x:auto;max-height:420px;overflow-y:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead>
              <tr style="border-bottom:1px solid #f0d7e3;text-align:left;color:#5c4a52;">
                <th style="padding:8px;">Include</th>
                <th style="padding:8px;">Date</th>
                <th style="padding:8px;">Description</th>
                <th style="padding:8px;">Debit (₹)</th>
                <th style="padding:8px;">Credit (₹)</th>
                <th style="padding:8px;">Category</th>
              </tr>
            </thead>
            <tbody>
              ${stagedTxns
                .map(
                  (t, idx) => `
                <tr style="border-bottom:1px solid #f8e8ef;${t.needs_review ? "background:#fff4f7;" : ""}">
                  <td style="padding:6px;">
                    <input type="checkbox" data-idx="${idx}" class="bd-inc-chk" ${t.excluded ? "" : "checked"} />
                  </td>
                  <td style="padding:6px;">
                    <input type="date" data-idx="${idx}" class="bd-date-inp" value="${t.txn_date || ""}" style="border:1px solid #e6c6d4;border-radius:6px;padding:4px;" />
                  </td>
                  <td style="padding:6px;">
                    <input type="text" data-idx="${idx}" class="bd-desc-inp" value="${(t.description || "").replace(/"/g, "&quot;")}" style="width:100%;min-width:180px;border:1px solid #e6c6d4;border-radius:6px;padding:4px;" />
                  </td>
                  <td style="padding:6px;">
                    <input type="number" step="0.01" min="0" data-idx="${idx}" class="bd-out-inp" value="${Number(t.amount_out || 0).toFixed(2)}" style="width:90px;border:1px solid #e6c6d4;border-radius:6px;padding:4px;" />
                  </td>
                  <td style="padding:6px;">
                    <input type="number" step="0.01" min="0" data-idx="${idx}" class="bd-in-inp" value="${Number(t.amount_in || 0).toFixed(2)}" style="width:90px;border:1px solid #e6c6d4;border-radius:6px;padding:4px;" />
                  </td>
                  <td style="padding:6px;">
                    <select data-idx="${idx}" class="bd-cat-sel" style="border:1px solid #e6c6d4;border-radius:6px;padding:4px;background:#fff;">
                      ${CATEGORIES.map((c) => `<option value="${c}" ${t.category === c ? "selected" : ""}>${c}</option>`).join("")}
                    </select>
                  </td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    containerEl.querySelectorAll(".bd-inc-chk").forEach((el) => {
      el.addEventListener("change", (e) => {
        stagedTxns[Number(e.target.dataset.idx)].excluded = !e.target.checked;
        renderPreviewModal(containerEl, stagedTxns, onConfirm);
      });
    });
    containerEl.querySelectorAll(".bd-date-inp").forEach((el) => {
      el.addEventListener("change", (e) => {
        stagedTxns[Number(e.target.dataset.idx)].txn_date = e.target.value;
      });
    });
    containerEl.querySelectorAll(".bd-desc-inp").forEach((el) => {
      el.addEventListener("input", (e) => {
        stagedTxns[Number(e.target.dataset.idx)].description = e.target.value;
      });
    });
    containerEl.querySelectorAll(".bd-out-inp").forEach((el) => {
      el.addEventListener("change", (e) => {
        stagedTxns[Number(e.target.dataset.idx)].amount_out = Math.max(0, Number(e.target.value || 0));
      });
    });
    containerEl.querySelectorAll(".bd-in-inp").forEach((el) => {
      el.addEventListener("change", (e) => {
        stagedTxns[Number(e.target.dataset.idx)].amount_in = Math.max(0, Number(e.target.value || 0));
      });
    });
    containerEl.querySelectorAll(".bd-cat-sel").forEach((el) => {
      el.addEventListener("change", (e) => {
        stagedTxns[Number(e.target.dataset.idx)].category = e.target.value;
        stagedTxns[Number(e.target.dataset.idx)].category_source = "user:edited";
      });
    });

    const confirmBtn = containerEl.querySelector("#bdConfirmSavePdfBtn");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => onConfirm(stagedTxns));
    }
  }

  function computeDashboardMetrics(rows = [], filters = {}) {
    const active = rows.filter((r) => !r.deleted && r.status !== "failed");
    const filtered = active.filter((r) => {
      if (filters.month && filters.month !== "all" && !(r.txn_date || "").startsWith(filters.month)) return false;
      if (filters.fromDate && r.txn_date < filters.fromDate) return false;
      if (filters.toDate && r.txn_date > filters.toDate) return false;
      if (filters.category && filters.category !== "all" && r.category !== filters.category) return false;
      if (filters.direction === "debit" && !(Number(r.amount_out) > 0)) return false;
      if (filters.direction === "credit" && !(Number(r.amount_in) > 0)) return false;
      return true;
    });

    const totalExpenses = filtered.reduce((s, r) => s + Number(r.amount_out || 0), 0);
    const totalIncome = filtered.reduce((s, r) => s + Number(r.amount_in || 0), 0);
    const netSavings = totalIncome - totalExpenses;

    const byCategory = {};
    const dailySpend = {};
    for (const r of filtered) {
      const out = Number(r.amount_out || 0);
      if (out > 0) {
        const cat = r.category || "Other";
        byCategory[cat] = (byCategory[cat] || 0) + out;
        const d = r.txn_date || "unknown";
        dailySpend[d] = (dailySpend[d] || 0) + out;
      }
    }

    return {
      filtered,
      totalExpenses,
      totalIncome,
      netSavings,
      byCategory,
      dailySpend,
    };
  }

  window.BloomMoneyPDF = {
    CATEGORIES,
    extractTransactionsFromPdf,
    saveConfirmedTransactionsToSupabase,
    renderPreviewModal,
    computeDashboardMetrics,
    categorizeTransaction,
  };
})();
