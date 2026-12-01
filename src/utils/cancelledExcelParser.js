const HEADER_ALIASES = {
  order_number: ['order id', 'order_id', 'order number', 'order_number', 'order #', 'order#'],
  urn: ['urn', 'mrn', 'patient id'],
  patient_name: ['customer name', 'customer', 'patient name', 'patient'],
  delivery_date: ['date / time', 'date/time', 'delivery date', 'date'],
  total_amount: ['total amt', 'total amount', 'amount', 'total'],
  cancellation_reason: ['cancellation reason', 'reason'],
  notes: ['notes', 'note'],
};

function normHeader(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function normalizeExcelDate(val, XLSX) {
  if (val === null || val === undefined || val === '') return '';

  if (typeof val === 'number' && XLSX?.SSF?.parse_date_code) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${val.getFullYear()}-${pad2(val.getMonth() + 1)}-${pad2(val.getDate())}`;
  }

  const str = String(val).trim();
  if (!str) return '';

  // YYYY-MM-DD (optionally with time)
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${pad2(isoMatch[2])}-${pad2(isoMatch[3])}`;
  }

  // DD/MM/YYYY or MM/DD/YYYY (default DD/MM/YYYY unless second part > 12)
  const slashMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slashMatch) {
    let first = Number(slashMatch[1]);
    let second = Number(slashMatch[2]);
    const year = slashMatch[3];
    if (second > 12 && first <= 12) {
      // MM/DD/YYYY
      return `${year}-${pad2(first)}-${pad2(second)}`;
    }
    // DD/MM/YYYY
    return `${year}-${pad2(second)}-${pad2(first)}`;
  }

  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  return '';
}

export function normalizeExcelAmount(val) {
  if (val === 0 || val === '0') return 0;
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : '';
  }
  const cleaned = String(val).replace(/[^0-9.-]/g, '').trim();
  if (!cleaned) return '';
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return '';
  return Math.round(num * 100) / 100;
}

export function mergeReasonAndNotes(reason, notes) {
  const r = String(reason || '').trim();
  const n = String(notes || '').trim();
  if (r && n && r.toLowerCase() !== n.toLowerCase()) {
    return `${r} — ${n}`;
  }
  return r || n || '';
}

function detectMapping(headers, override = null) {
  const byNorm = new Map();
  headers.forEach((h) => byNorm.set(normHeader(h), h));

  const resolved = {};
  Object.entries(HEADER_ALIASES).forEach(([field, aliases]) => {
    if (override && override[field] && headers.includes(override[field])) {
      resolved[field] = override[field];
      return;
    }
    for (const alias of aliases) {
      if (byNorm.has(alias)) {
        resolved[field] = byNorm.get(alias);
        return;
      }
    }
    resolved[field] = '';
  });
  return resolved;
}

/**
 * Parses an Excel/CSV File client-side into an O(1) Map keyed by normalized Order ID.
 * Raw file buffer is discarded after extraction.
 */
export async function parseCancelledExcel(file, columnOverride = null) {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Excel file contains no worksheets');
  }

  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (!rawRows || rawRows.length === 0) {
    throw new Error('Worksheet is empty');
  }

  const headers = Object.keys(rawRows[0]);
  const mapping = detectMapping(headers, columnOverride);

  if (!mapping.order_number) {
    throw new Error('Could not find "Order ID" column in the Excel sheet');
  }

  const rowsMap = new Map();
  const reasonSet = new Set();

  rawRows.forEach((row) => {
    const orderId = String(row[mapping.order_number] ?? '').trim();
    if (!orderId) return;

    const urn = mapping.urn ? String(row[mapping.urn] ?? '').trim() : '';
    const patientName = mapping.patient_name ? String(row[mapping.patient_name] ?? '').trim() : '';
    const deliveryDate = mapping.delivery_date ? normalizeExcelDate(row[mapping.delivery_date], XLSX) : '';
    const totalAmount = mapping.total_amount ? normalizeExcelAmount(row[mapping.total_amount]) : '';
    const rawReason = mapping.cancellation_reason ? row[mapping.cancellation_reason] : '';
    const rawNotes = mapping.notes ? row[mapping.notes] : '';
    const mergedReason = mergeReasonAndNotes(rawReason, rawNotes);

    if (mergedReason) reasonSet.add(mergedReason);

    rowsMap.set(orderId, {
      order_number: orderId,
      urn,
      patient_name: patientName,
      delivery_date: deliveryDate,
      total_amount: totalAmount,
      cancellation_reason: mergedReason,
    });
  });

  return {
    rowsMap,
    rowCount: rowsMap.size,
    sheetName,
    headers,
    mapping,
    uniqueReasons: [...reasonSet],
  };
}
