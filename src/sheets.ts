import { Invoice, ReminderLog } from './types';

// Column headers
export const SHEET_COLUMNS = [
  'Invoice ID',
  'Supplier Name',
  'Invoice Date',
  'Due Date',
  'Payment Terms',
  'Amount',
  '3-Way Match Status',
  'Payment Status',
  'Notes',
  'Past Issues',
  'PO Reference',
  'Payment Approved'
];

/**
 * Helper to fetch with Bearer token authentication.
 */
async function apiCall(url: string, token: string, options: RequestInit = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    ...(options.headers || {})
  };
  
  const response = await fetch(url, { ...options, headers });
  
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API Call failed: ${response.status} ${response.statusText} - ${text}`);
  }
  
  return response.json();
}

/**
 * Searches for a file named "Invoice Tracker" in the user's Drive.
 * Returns the spreadsheet ID if found, otherwise null.
 */
export async function findInvoiceTrackerSheet(accessToken: string): Promise<string | null> {
  const query = encodeURIComponent("name = 'Invoice Tracker' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false");
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`;
  
  try {
    const data = await apiCall(url, accessToken, { method: 'GET' });
    if (data.files && data.files.length > 0) {
      return data.files[0].id;
    }
    return null;
  } catch (error) {
    console.error('Error finding sheet:', error);
    throw error;
  }
}

/**
 * Fetches sheet metadata to get the actual name of the first tab.
 */
export async function getFirstSheetName(spreadsheetId: string, accessToken: string): Promise<string> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(title))`;
  const data = await apiCall(url, accessToken, { method: 'GET' });
  if (data.sheets && data.sheets.length > 0) {
    return data.sheets[0].properties.title;
  }
  return 'Sheet1';
}

/**
 * Creates a new Google Sheet named "Invoice Tracker" and seeds it with sample data.
 */
export async function createAndSeedSheet(accessToken: string): Promise<string> {
  const driveUrl = 'https://www.googleapis.com/drive/v3/files';
  
  try {
    // 1. Create file
    const fileMetadata = {
      name: 'Invoice Tracker',
      mimeType: 'application/vnd.google-apps.spreadsheet'
    };
    
    const spreadsheet = await apiCall(driveUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify(fileMetadata)
    });
    
    const spreadsheetId = spreadsheet.id;
    const sheetName = await getFirstSheetName(spreadsheetId, accessToken);
    
    // 2. Prepare empty header row
    const sampleRows = [
      SHEET_COLUMNS // Headers only - no mock data
    ];
    
    // 3. Write data to sheet
    const sheetsUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A1?valueInputOption=USER_ENTERED`;
    await apiCall(sheetsUrl, accessToken, {
      method: 'PUT',
      body: JSON.stringify({
        values: sampleRows
      })
    });
    
    return spreadsheetId;
  } catch (error) {
    console.error('Error creating sheet:', error);
    throw error;
  }
}

/**
 * Detects whether a cell string matches common invoice header names.
 */
function isHeaderCellName(cellVal: any): boolean {
  if (!cellVal) return false;
  const norm = cellVal.toString().trim().toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!norm) return false;
  const keywords = [
    'invoice id', 'invoice number', 'invoice no', 'invoice', 'id', 'inv id', 'inv no',
    'supplier name', 'supplier', 'vendor name', 'vendor', 'company',
    'invoice date', 'inv date', 'bill date', 'date',
    'due date', 'payment due date', 'payment due', 'due',
    'payment terms', 'terms', 'net terms',
    'amount', 'total amount', 'total billed', 'total', 'billed', 'amt', 'value',
    '3 way match', 'match status', 'match',
    'payment status', 'status',
    'po reference', 'po number', 'po ref', 'po no', 'po'
  ];
  return keywords.some((k) => norm === k || norm.includes(k));
}

/**
 * Robust ISO date formatter that parses YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, etc.
 */
export function formatToIsoDate(val: any): string {
  if (!val) return '';
  const raw = val.toString().trim();
  if (!raw) return '';

  // Check YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:T|\s|$)/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, '0');
    const day = isoMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Check DD/MM/YYYY, MM/DD/YYYY, DD-MM-YYYY, MM-DD-YYYY
  const dmy4Match = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy4Match) {
    const p1 = parseInt(dmy4Match[1], 10);
    const p2 = parseInt(dmy4Match[2], 10);
    const year = dmy4Match[3];

    let day = p1;
    let month = p2;
    if (p1 > 12 && p2 <= 12) {
      day = p1;
      month = p2;
    } else if (p2 > 12 && p1 <= 12) {
      day = p2;
      month = p1;
    }
    const mStr = month.toString().padStart(2, '0');
    const dStr = day.toString().padStart(2, '0');
    return `${year}-${mStr}-${dStr}`;
  }

  const d = new Date(raw);
  if (!isNaN(d.getTime())) {
    const yr = d.getFullYear();
    const mo = (d.getMonth() + 1).toString().padStart(2, '0');
    const da = d.getDate().toString().padStart(2, '0');
    return `${yr}-${mo}-${da}`;
  }

  return raw;
}

export interface HeaderColumnMapping {
  colInvoiceId: number;
  colInvoiceNumber: number;
  colSupplierName: number;
  colPoReference: number;
  colInvoiceDate: number;
  colDueDate: number;
  colPaymentTerms: number;
  colAmount: number;
  colMatchStatus: number;
  colPaymentStatus: number;
  colNotes: number;
  colPastIssues: number;
  colPaymentApproved: number;
  colCurrency: number;
}

export function detectColumnMapping(headerRow: any[]): HeaderColumnMapping {
  let colInvoiceId = -1;
  let colInvoiceNumber = -1;
  let colSupplierName = -1;
  let colPoReference = -1;
  let colInvoiceDate = -1;
  let colDueDate = -1;
  let colPaymentTerms = -1;
  let colAmount = -1;
  let colMatchStatus = -1;
  let colPaymentStatus = -1;
  let colNotes = -1;
  let colPastIssues = -1;
  let colPaymentApproved = -1;
  let colCurrency = -1;

  headerRow.forEach((cell: any, idx: number) => {
    let norm = (cell || '').toString().trim().toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!norm) return;
    norm = norm.replace(/\bp\s+o\b/g, 'po');

    if (
      norm.includes('invoice id') ||
      norm.includes('invoiceid') ||
      norm.includes('inv id') ||
      norm === 'id' ||
      norm === 'invoice'
    ) {
      if (colInvoiceId === -1) colInvoiceId = idx;
    } else if (
      norm.includes('invoice number') ||
      norm.includes('invoice no') ||
      norm.includes('inv no') ||
      norm.includes('invoice num')
    ) {
      if (colInvoiceNumber === -1) colInvoiceNumber = idx;
    } else if (
      norm.includes('supplier') ||
      norm.includes('vendor') ||
      norm.includes('company')
    ) {
      if (colSupplierName === -1) colSupplierName = idx;
    } else if (
      norm.includes('po ref') ||
      norm.includes('po number') ||
      norm.includes('po no') ||
      norm.includes('po reference') ||
      norm.includes('purchase order') ||
      norm === 'po' ||
      norm.includes('po')
    ) {
      if (colPoReference === -1) colPoReference = idx;
    } else if (
      norm.includes('invoice date') ||
      norm.includes('inv date') ||
      norm.includes('bill date') ||
      (norm.includes('date') && !norm.includes('due'))
    ) {
      if (colInvoiceDate === -1) colInvoiceDate = idx;
    } else if (
      norm.includes('due date') ||
      norm.includes('payment due') ||
      norm.includes('due')
    ) {
      if (colDueDate === -1) colDueDate = idx;
    } else if (
      norm.includes('payment term') ||
      norm.includes('payment terms') ||
      norm.includes('terms') ||
      norm.includes('net term') ||
      norm.includes('credit term')
    ) {
      if (colPaymentTerms === -1) colPaymentTerms = idx;
    } else if (
      !norm.includes('qty') &&
      !norm.includes('quantity') &&
      !norm.includes('unit') &&
      (
        norm.includes('total billed') ||
        norm.includes('total amount') ||
        norm.includes('invoice amount') ||
        norm.includes('billed amount') ||
        norm.includes('amount') ||
        norm.includes('total') ||
        norm.includes('billed') ||
        norm === 'amt' ||
        norm === 'value'
      )
    ) {
      if (colAmount === -1) colAmount = idx;
    } else if (
      norm.includes('3 way match') ||
      norm.includes('match status') ||
      norm === 'match'
    ) {
      if (colMatchStatus === -1) colMatchStatus = idx;
    } else if (
      norm.includes('payment status') ||
      norm === 'status'
    ) {
      if (colPaymentStatus === -1) colPaymentStatus = idx;
    } else if (
      norm.includes('note') ||
      norm.includes('remark') ||
      norm.includes('description') ||
      norm.includes('comment')
    ) {
      if (colNotes === -1) colNotes = idx;
    } else if (
      norm.includes('past issue') ||
      norm.includes('issue')
    ) {
      if (colPastIssues === -1) colPastIssues = idx;
    } else if (
      norm.includes('payment approved') ||
      norm.includes('approved')
    ) {
      if (colPaymentApproved === -1) colPaymentApproved = idx;
    } else if (
      norm.includes('currency') ||
      norm.includes('curr')
    ) {
      if (colCurrency === -1) colCurrency = idx;
    }
  });

  // Secondary fallback for invoice column if no primary invoice_id column was found
  if (colInvoiceId === -1) {
    if (colInvoiceNumber !== -1) {
      colInvoiceId = colInvoiceNumber;
    } else {
      headerRow.forEach((cell: any, idx: number) => {
        const norm = (cell || '').toString().trim().toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
        if (norm === 'invoice' || norm.includes('invoice')) {
          if (colInvoiceId === -1) colInvoiceId = idx;
        }
      });
    }
  }

  return {
    colInvoiceId,
    colInvoiceNumber,
    colSupplierName,
    colPoReference,
    colInvoiceDate,
    colDueDate,
    colPaymentTerms,
    colAmount,
    colMatchStatus,
    colPaymentStatus,
    colNotes,
    colPastIssues,
    colPaymentApproved,
    colCurrency
  };
}

/**
 * Validates that a row represents a legitimate invoice record rather than a header or summary row.
 */
export function isValidInvoiceRecordData(invoiceId: string, supplierName: string): boolean {
  const cleanId = (invoiceId || '').toString().trim();
  const cleanSupplier = (supplierName || '').toString().trim();

  if (!cleanId || !cleanSupplier) return false;

  const idLower = cleanId.toLowerCase().replace(/_/g, ' ');
  const supplierLower = cleanSupplier.toLowerCase().replace(/_/g, ' ');

  // Explicitly reject if ID or Supplier is a header label
  const headerKeywords = [
    'invoice id', 'invoice_id', 'invoice #', 'invoice no', 'invoice number', 'invoiceid', 'inv id', 'invoice', 'id',
    'supplier name', 'supplier_name', 'supplier', 'vendor name', 'vendor_name', 'vendor', 'company'
  ];

  if (headerKeywords.includes(idLower) || headerKeywords.includes(supplierLower)) {
    return false;
  }

  // Reject summary rows like "Total", "Subtotal", "Count"
  const summaryKeywords = ['total', 'grand total', 'subtotal', 'sum', 'count', 'average', 'summary'];
  if (summaryKeywords.includes(idLower) || summaryKeywords.includes(supplierLower)) {
    return false;
  }

  return true;
}

/**
 * Reads all invoices from the Google Sheet.
 */
export async function readInvoicesFromSheet(spreadsheetId: string, accessToken: string): Promise<Invoice[]> {
  try {
    const sheetName = await getFirstSheetName(spreadsheetId, accessToken);
    const range = `${sheetName}!A1:L200`; // up to 200 rows with 12 columns
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
    
    const data = await apiCall(url, accessToken, { method: 'GET' });
    
    if (!data.values || data.values.length === 0) {
      return [];
    }
    
    const rows: any[][] = data.values;

    // Scan top 10 rows to detect header row
    let headerIndex = -1;
    for (let r = 0; r < Math.min(rows.length, 10); r++) {
      const row = rows[r];
      if (!row || row.length === 0) continue;
      const headerMatches = row.filter((cell) => isHeaderCellName(cell)).length;
      if (headerMatches >= 1) {
        headerIndex = r;
        break;
      }
    }

    // Determine column mapping by header name or fallback
    let mapping: HeaderColumnMapping = {
      colInvoiceId: 0,
      colInvoiceNumber: -1,
      colSupplierName: 1,
      colInvoiceDate: 2,
      colDueDate: 3,
      colPaymentTerms: 4,
      colAmount: 5,
      colMatchStatus: 6,
      colPaymentStatus: 7,
      colNotes: 8,
      colPastIssues: 9,
      colPoReference: 10,
      colPaymentApproved: 11,
      colCurrency: -1
    };

    if (headerIndex !== -1) {
      mapping = detectColumnMapping(rows[headerIndex]);
    }

    const startRowIndex = headerIndex !== -1 ? headerIndex + 1 : 0;
    const invoices: Invoice[] = [];
    
    for (let i = startRowIndex; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;
      
      const rawId = mapping.colInvoiceId !== -1 ? (row[mapping.colInvoiceId] || '').toString().trim() : '';
      const rawNum = mapping.colInvoiceNumber !== -1 ? (row[mapping.colInvoiceNumber] || '').toString().trim() : '';
      const invoiceId = rawId || rawNum;

      const supplierName = mapping.colSupplierName !== -1 ? (row[mapping.colSupplierName] || '').toString().trim() : '';

      // Skip invalid rows, header repeats, or summary rows
      if (!isValidInvoiceRecordData(invoiceId, supplierName)) {
        continue;
      }

      const rawInvDate = mapping.colInvoiceDate !== -1 ? (row[mapping.colInvoiceDate] || '').toString().trim() : '';
      const rawDueDate = mapping.colDueDate !== -1 ? (row[mapping.colDueDate] || '').toString().trim() : '';
      const paymentTerms = mapping.colPaymentTerms !== -1 ? (row[mapping.colPaymentTerms] || '').toString().trim() : '';
      const amountStr = mapping.colAmount !== -1 ? (row[mapping.colAmount] || '0').toString().trim() : '0';
      const matchStatusStr = mapping.colMatchStatus !== -1 ? (row[mapping.colMatchStatus] || 'Pending').toString().trim() : 'Pending';
      const paymentStatusStr = mapping.colPaymentStatus !== -1 ? (row[mapping.colPaymentStatus] || 'Unpaid').toString().trim() : 'Unpaid';
      let rawNotes = mapping.colNotes !== -1 ? (row[mapping.colNotes] || '').toString().trim() : '';
      if (
        /\[.*by Madam Lim\]/i.test(rawNotes) ||
        /imported|ledger|excel|system|auto/i.test(rawNotes) ||
        rawNotes.toLowerCase() === 'in review' ||
        rawNotes.toLowerCase() === 'none'
      ) {
        rawNotes = '';
      }
      const notes = rawNotes;
      const pastIssues = mapping.colPastIssues !== -1 ? (row[mapping.colPastIssues] || '').toString().trim() : '';
      const poReference = mapping.colPoReference !== -1 ? (row[mapping.colPoReference] || '').toString().trim() : '';
      const paymentApproved = mapping.colPaymentApproved !== -1 ? (row[mapping.colPaymentApproved] || 'No').toString().trim() : 'No';
      
      const invoiceDate = formatToIsoDate(rawInvDate);
      const dueDate = formatToIsoDate(rawDueDate);

      // Clean status values
      let matchStatus: 'Matched' | 'Discrepancy' | 'Pending' = 'Pending';
      if (['matched', 'discrepancy', 'pending'].includes(matchStatusStr.toLowerCase())) {
        matchStatus = (matchStatusStr.charAt(0).toUpperCase() + matchStatusStr.slice(1).toLowerCase()) as any;
      }
      
      let paymentStatus: 'Unpaid' | 'Scheduled' | 'Paid' | 'Approved' | 'On Hold' = 'Unpaid';
      const psLower = paymentStatusStr.toLowerCase();
      if (psLower === 'unpaid') paymentStatus = 'Unpaid';
      else if (psLower === 'scheduled') paymentStatus = 'Scheduled';
      else if (psLower === 'paid') paymentStatus = 'Paid';
      else if (psLower === 'approved' || psLower === 'approved for payment') paymentStatus = 'Approved';
      else if (psLower === 'on hold' || psLower === 'on hold, needs review' || psLower === 'hold') paymentStatus = 'On Hold';
      
      invoices.push({
        invoiceId,
        supplierName,
        invoiceDate,
        dueDate,
        paymentTerms: paymentTerms || 'Net 30',
        amount: parseFloat(amountStr.replace(/[^0-9.-]+/g, '')) || 0,
        matchStatus,
        paymentStatus,
        notes,
        pastIssues: pastIssues || 'None',
        poReference: poReference || (rawNum && rawNum !== invoiceId ? rawNum : ''),
        paymentApproved: paymentApproved || 'No'
      });
    }
    
    return invoices;
  } catch (error) {
    console.error('Error reading invoices:', error);
    throw error;
  }
}

/**
 * Deletes a single invoice from the Google Sheet by Invoice ID.
 */
export async function deleteInvoiceFromSheet(
  spreadsheetId: string,
  invoiceId: string,
  accessToken: string
): Promise<void> {
  try {
    const sheetName = await getFirstSheetName(spreadsheetId, accessToken);
    
    // Fetch numeric sheet ID
    const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(sheetId,title))`;
    const meta = await apiCall(metaUrl, accessToken, { method: 'GET' });
    const sheetObj = meta.sheets?.find((s: any) => s.properties?.title === sheetName);
    const numericSheetId = sheetObj?.properties?.sheetId ?? 0;

    // Fetch rows (A1:Z500) to find row index across all columns
    const readUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A1:Z500`;
    const data = await apiCall(readUrl, accessToken, { method: 'GET' });
    
    if (!data.values || data.values.length === 0) return;

    const rows = data.values;
    const targetId = invoiceId.trim().toUpperCase();

    // Detect header index
    let headerIndex = -1;
    for (let r = 0; r < Math.min(rows.length, 10); r++) {
      const row = rows[r];
      if (!row || row.length === 0) continue;
      if (row.filter((cell) => isHeaderCellName(cell)).length >= 1) {
        headerIndex = r;
        break;
      }
    }

    const mapping = headerIndex !== -1 ? detectColumnMapping(rows[headerIndex]) : {
      colInvoiceId: 0,
      colInvoiceNumber: -1,
      colSupplierName: 1,
      colInvoiceDate: 2,
      colDueDate: 3,
      colPaymentTerms: 4,
      colAmount: 5,
      colMatchStatus: 6,
      colPaymentStatus: 7,
      colNotes: 8,
      colPastIssues: 9,
      colPoReference: 10,
      colPaymentApproved: 11,
      colCurrency: -1
    };

    const matchingIndices: number[] = [];
    rows.forEach((row: any[], idx: number) => {
      if (headerIndex !== -1 && idx <= headerIndex) return;
      if (headerIndex === -1 && idx === 0) return; // skip row 0 if header not recognized explicitly

      const id1 = mapping.colInvoiceId !== -1 && row[mapping.colInvoiceId] ? row[mapping.colInvoiceId].toString().trim().toUpperCase() : '';
      const id2 = mapping.colInvoiceNumber !== -1 && row[mapping.colInvoiceNumber] ? row[mapping.colInvoiceNumber].toString().trim().toUpperCase() : '';
      const colA = row[0] ? row[0].toString().trim().toUpperCase() : '';

      const anyCellMatch = row.some((cell: any) => cell && cell.toString().trim().toUpperCase() === targetId);

      if (id1 === targetId || id2 === targetId || colA === targetId || anyCellMatch) {
        matchingIndices.push(idx);
      }
    });

    if (matchingIndices.length === 0) return;

    // Delete in reverse order so row index shifts do not mess up earlier indices
    const requests = matchingIndices.reverse().map((idx) => ({
      deleteDimension: {
        range: {
          sheetId: numericSheetId,
          dimension: 'ROWS',
          startIndex: idx,
          endIndex: idx + 1
        }
      }
    }));

    const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
    await apiCall(batchUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({ requests })
    });
  } catch (error) {
    console.error('Error deleting invoice from sheet:', error);
    throw error;
  }
}

/**
 * Clears all invoice rows from the Google Sheet (leaving header row intact).
 */
export async function clearAllInvoicesFromSheet(
  spreadsheetId: string,
  accessToken: string
): Promise<void> {
  try {
    const sheetName = await getFirstSheetName(spreadsheetId, accessToken);
    const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A2:L1000:clear`;
    await apiCall(clearUrl, accessToken, { method: 'POST' });
  } catch (error) {
    console.error('Error clearing invoices from sheet:', error);
    throw error;
  }
}

/**
 * Appends a new invoice row to the Google Sheet.
 */
export async function appendInvoiceToSheet(spreadsheetId: string, invoice: Invoice, accessToken: string): Promise<void> {
  try {
    const sheetName = await getFirstSheetName(spreadsheetId, accessToken);
    const range = `${sheetName}!A1:L`;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;
    
    const rowData = [
      invoice.invoiceId,
      invoice.supplierName,
      invoice.invoiceDate,
      invoice.dueDate,
      invoice.paymentTerms,
      invoice.amount.toFixed(2),
      invoice.matchStatus,
      invoice.paymentStatus === 'Approved' ? 'Approved' : (invoice.paymentStatus === 'On Hold' ? 'On Hold' : invoice.paymentStatus),
      invoice.notes,
      invoice.pastIssues || 'None',
      invoice.poReference || '',
      invoice.paymentApproved || 'No'
    ];
    
    await apiCall(url, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        values: [rowData]
      })
    });
  } catch (error) {
    console.error('Error appending invoice:', error);
    throw error;
  }
}

/**
 * Updates an existing invoice in the Google Sheet.
 * Finds the row based on the Invoice ID.
 */
export async function updateInvoiceInSheet(spreadsheetId: string, invoice: Invoice, accessToken: string): Promise<void> {
  try {
    const sheetName = await getFirstSheetName(spreadsheetId, accessToken);
    
    // 1. Fetch current rows to find matching Invoice ID
    const readUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A1:A200`;
    const data = await apiCall(readUrl, accessToken, { method: 'GET' });
    
    if (!data.values || data.values.length === 0) {
      throw new Error('Spreadsheet is empty or headers are missing.');
    }
    
    const idColumn = data.values.map((row: any) => row[0]);
    const rowIndex = idColumn.findIndex((id: string) => id.trim().toLowerCase() === invoice.invoiceId.trim().toLowerCase()) + 1;
    
    if (rowIndex <= 0) {
      throw new Error(`Invoice ID ${invoice.invoiceId} not found in the sheet.`);
    }
    
    // 2. Map status to write
    let psWrite = invoice.paymentStatus as string;
    if (invoice.paymentStatus === 'Approved') psWrite = 'Approved';
    else if (invoice.paymentStatus === 'On Hold') psWrite = 'On Hold';
    
    // 3. Write back to specific row (A_row:L_row)
    const updateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName)}!A${rowIndex}:L${rowIndex}?valueInputOption=USER_ENTERED`;
    const rowData = [
      invoice.invoiceId,
      invoice.supplierName,
      invoice.invoiceDate,
      invoice.dueDate,
      invoice.paymentTerms,
      invoice.amount.toFixed(2),
      invoice.matchStatus,
      psWrite,
      invoice.notes,
      invoice.pastIssues || 'None',
      invoice.poReference || '',
      invoice.paymentApproved || 'No'
    ];
    
    await apiCall(updateUrl, accessToken, {
      method: 'PUT',
      body: JSON.stringify({
        values: [rowData]
      })
    });
  } catch (error) {
    console.error('Error updating invoice:', error);
    throw error;
  }
}

export const REMINDER_LOG_COLUMNS = [
  'Timestamp',
  'Date',
  'Invoice Number',
  'Supplier Name',
  'Recipient',
  'Days Until Due',
  'Status Category',
  'Reason'
];

/**
 * Ensures the "Reminder Logs" sheet tab exists on the spreadsheet.
 */
export async function ensureReminderLogsTab(spreadsheetId: string, accessToken: string): Promise<void> {
  try {
    const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(title))`;
    const meta = await apiCall(metaUrl, accessToken, { method: 'GET' });
    const titles = (meta.sheets || []).map((s: any) => s.properties?.title);

    if (!titles.includes('Reminder Logs')) {
      const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
      await apiCall(batchUrl, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: 'Reminder Logs'
                }
              }
            }
          ]
        })
      });

      // Add headers
      const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Reminder Logs!A1:H1')}:append?valueInputOption=USER_ENTERED`;
      await apiCall(appendUrl, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          values: [REMINDER_LOG_COLUMNS]
        })
      });
    }
  } catch (error) {
    console.warn('Note on ensureReminderLogsTab:', error);
  }
}

/**
 * Reads all reminder log rows from the "Reminder Logs" tab.
 */
export async function readReminderLogsFromSheet(
  spreadsheetId: string,
  accessToken: string
): Promise<ReminderLog[]> {
  try {
    await ensureReminderLogsTab(spreadsheetId, accessToken);
    const range = `'Reminder Logs'!A1:H500`;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
    const data = await apiCall(url, accessToken, { method: 'GET' });

    if (!data.values || data.values.length <= 1) {
      return [];
    }

    const rows = data.values.slice(1); // skip headers
    return rows.map((r: any) => ({
      timestamp: r[0] || '',
      dateStr: r[1] || '',
      invoiceNumber: r[2] || '',
      supplierName: r[3] || '',
      recipient: r[4] || '',
      daysUntilDue: parseInt(r[5] || '0', 10),
      statusCategory: r[6] || '3-day',
      milestone: (['14-day', '7-day', '3-day', 'overdue'].includes(r[6]) ? r[6] : undefined) as any,
      reason: r[7] || ''
    }));
  } catch (error) {
    console.error('Error reading reminder logs:', error);
    return [];
  }
}

/**
 * Appends a reminder log entry to the "Reminder Logs" tab.
 */
export async function appendReminderLogToSheet(
  spreadsheetId: string,
  log: ReminderLog,
  accessToken: string
): Promise<void> {
  try {
    await ensureReminderLogsTab(spreadsheetId, accessToken);
    const range = `'Reminder Logs'!A1:H`;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;

    const rowData = [
      log.timestamp,
      log.dateStr,
      log.invoiceNumber,
      log.supplierName,
      log.recipient,
      log.daysUntilDue,
      log.milestone || log.statusCategory,
      log.reason
    ];

    await apiCall(url, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        values: [rowData]
      })
    });
  } catch (error) {
    console.error('Error appending reminder log:', error);
  }
}

/**
 * Deletes all reminder log rows for a specific invoice from the "Reminder Logs" tab.
 */
export async function deleteReminderLogsForInvoiceFromSheet(
  spreadsheetId: string,
  invoiceId: string,
  accessToken: string
): Promise<void> {
  try {
    const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(sheetId,title))`;
    const meta = await apiCall(metaUrl, accessToken, { method: 'GET' });
    const logSheet = (meta.sheets || []).find((s: any) => s.properties?.title === 'Reminder Logs');
    if (!logSheet) return;

    const numericSheetId = logSheet.properties.sheetId;

    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent("'Reminder Logs'!A1:H500")}`;
    const data = await apiCall(url, accessToken, { method: 'GET' });
    if (!data.values || data.values.length <= 1) return;

    const targetId = invoiceId.trim().toUpperCase();
    const matchingIndices: number[] = [];

    data.values.forEach((row: any, idx: number) => {
      if (idx > 0 && row[2] && row[2].toString().trim().toUpperCase() === targetId) {
        matchingIndices.push(idx);
      }
    });

    if (matchingIndices.length === 0) return;

    const requests = matchingIndices.reverse().map((idx) => ({
      deleteDimension: {
        range: {
          sheetId: numericSheetId,
          dimension: 'ROWS',
          startIndex: idx,
          endIndex: idx + 1
        }
      }
    }));

    const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
    await apiCall(batchUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({ requests })
    });
  } catch (error) {
    console.error('Error deleting reminder logs for invoice:', error);
  }
}

/**
 * Clears all reminder logs from the "Reminder Logs" tab (leaving headers intact).
 */
export async function clearAllReminderLogsFromSheet(
  spreadsheetId: string,
  accessToken: string
): Promise<void> {
  try {
    const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent("'Reminder Logs'!A2:H1000")}:clear`;
    await apiCall(clearUrl, accessToken, { method: 'POST' });
  } catch (error) {
    console.error('Error clearing reminder logs:', error);
  }
}
