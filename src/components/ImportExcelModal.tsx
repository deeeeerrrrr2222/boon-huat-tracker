import React, { useState, useRef } from 'react';
import { X, FileSpreadsheet, Check, AlertTriangle, Upload, FileText, Paperclip } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Invoice } from '../types';

import { isValidInvoiceRecordData, detectColumnMapping, formatToIsoDate } from '../sheets';

interface ImportExcelModalProps {
  onClose: () => void;
  onImport: (invoices: Invoice[]) => Promise<void>;
  existingInvoices: Invoice[];
  isImporting: boolean;
}

export default function ImportExcelModal({
  onClose,
  onImport,
  existingInvoices,
  isImporting
}: ImportExcelModalProps) {
  const [pasteData, setPasteData] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sample data to prefill if user wants to test quickly
  const sampleExcelText = 
`AA-2026-301\tApex Abrasives Pte Ltd\t2026-08-01\t2026-08-31\tNet 30\t1250.00
BSH-2026-302\tBright Star Hardware Pte Ltd\t2026-08-02\t2026-08-16\tNet 14\t890.50
MEC-2026-303\tMetro Engineering Corp\t2026-07-25\t2026-08-02\tNet 7\t3400.00
AA-2026-304\tApex Abrasives Pte Ltd\t2026-07-20\t2026-08-01\tNet 10\t1250.00`;

  const processFile = (file: File) => {
    setError('');
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['xlsx', 'xls', 'csv', 'tsv', 'txt'].includes(ext || '')) {
      setError('Unsupported file type. Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result as ArrayBuffer;
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          setError('No sheet found in uploaded spreadsheet file.');
          return;
        }
        const worksheet = workbook.Sheets[sheetName];
        // Convert to tab-separated text so existing parser processes it seamlessly
        const tsvText = XLSX.utils.sheet_to_csv(worksheet, { FS: '\t' });
        
        if (!tsvText.trim()) {
          setError('Spreadsheet file appears to be empty.');
          return;
        }

        setPasteData(tsvText);
        setUploadedFileName(file.name);
      } catch (err: any) {
        console.error('Error reading Excel/CSV file:', err);
        setError('Failed to read file. Please verify it is a valid Excel or CSV document.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const todayIso = new Date().toISOString().split('T')[0];
  const defaultDueObj = new Date();
  defaultDueObj.setDate(defaultDueObj.getDate() + 30);
  const defaultDueIso = defaultDueObj.toISOString().split('T')[0];

  const parseDate = (val: string): string => {
    return formatToIsoDate(val) || todayIso;
  };

  const parsePastedRows = (): { invoices: Invoice[]; warnings: string[] } => {
    if (!pasteData.trim()) return { invoices: [], warnings: [] };

    const rawLines = pasteData.trim().split(/\r?\n/);

    // 1. Check if paste is key-value formatted (e.g., invoice_id: INV-0007 \n supplier_name: Tan Brothers Metal Works ...)
    const isKeyValue = rawLines.length >= 2 && rawLines.some((l) => /^\s*([a-zA-Z_#\s]+)\s*[:=]\s*(.+)$/.test(l));

    if (isKeyValue) {
      const blocks: Record<string, string>[] = [];
      let currentBlock: Record<string, string> = {};

      for (const line of rawLines) {
        const trimmed = line.trim();
        if (!trimmed) {
          if (Object.keys(currentBlock).length > 0) {
            blocks.push(currentBlock);
            currentBlock = {};
          }
          continue;
        }

        const match = trimmed.match(/^\s*([a-zA-Z_#\s]+)\s*[:=]\s*(.+)$/);
        if (match) {
          const normKey = match[1].toLowerCase().replace(/_/g, ' ').replace(/[#:]/g, '').trim();
          const val = match[2].trim();
          if (['invoice id', 'invoiceid', 'inv id', 'id'].includes(normKey) && currentBlock['invoice_id']) {
            blocks.push(currentBlock);
            currentBlock = {};
          }
          currentBlock[normKey] = val;
        }
      }
      if (Object.keys(currentBlock).length > 0) {
        blocks.push(currentBlock);
      }

      if (blocks.length > 0) {
        const invoices: Invoice[] = [];
        const warnings: string[] = [];
        const existingIds = new Set(existingInvoices.map((i) => i.invoiceId.trim().toUpperCase()));
        const batchIds = new Set<string>();

        blocks.forEach((block, idx) => {
          const findKey = (candidates: string[], exclude: string[] = []) => {
            for (const cand of candidates) {
              for (const key of Object.keys(block)) {
                const normKey = key.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').replace(/\bp\s+o\b/g, 'po').trim();
                if (exclude.some((ex) => normKey.includes(ex))) continue;
                if (normKey === cand || normKey.includes(cand)) {
                  return block[key];
                }
              }
            }
            return '';
          };

          const rawId = (findKey(['invoice id', 'invoiceid', 'inv id', 'id', 'invoice number', 'invoice no', 'invoice']) || '').trim().toUpperCase();
          const supplierName = (findKey(['supplier name', 'supplier', 'vendor name', 'vendor', 'company']) || '').trim();

          if (!isValidInvoiceRecordData(rawId, supplierName)) return;

          const rawInvDate = findKey(['invoice date', 'inv date', 'bill date', 'date'], ['due']);
          const rawDueDate = findKey(['due date', 'payment due date', 'payment due', 'due'], ['invoice date']);
          const po = findKey(['po reference', 'po number', 'po ref', 'po no', 'purchase order', 'po'], ['invoice', 'supplier']);
          const terms = findKey(['payment terms', 'terms', 'net terms']) || 'Net 30';
          const rawAmount = (findKey(['total billed', 'total amount', 'invoice amount', 'billed amount', 'amount', 'total', 'amt'], ['qty', 'quantity', 'unit']) || '0').replace(/[\$,\s]/g, '');
          const amount = parseFloat(rawAmount) || 0;

          const invoiceDate = formatToIsoDate(rawInvDate) || todayIso;
          const dueDate = formatToIsoDate(rawDueDate) || defaultDueIso;

          if (existingIds.has(rawId) || batchIds.has(rawId)) {
            warnings.push(`Record ${idx + 1}: Invoice ID "${rawId}" is a duplicate and will be imported with suffix -DUP.`);
          }
          batchIds.add(rawId);

          const knownSupplier = existingInvoices.find(
            (i) => i.supplierName.trim().toLowerCase() === supplierName.toLowerCase() && i.pastIssues && i.pastIssues !== 'None'
          );

          let rawImportNotes = (block['notes'] || block['remarks'] || '').trim();
          if (/imported|ledger|excel|system|auto/i.test(rawImportNotes) || rawImportNotes.toLowerCase() === 'in review' || rawImportNotes.toLowerCase() === 'none') {
            rawImportNotes = '';
          }

          invoices.push({
            invoiceId: existingIds.has(rawId) ? `${rawId}-DUP` : rawId,
            supplierName,
            invoiceDate,
            dueDate,
            paymentTerms: terms || 'Net 30',
            amount,
            matchStatus: 'Matched',
            paymentStatus: 'Unpaid',
            notes: '',
            pastIssues: block['past issues'] || knownSupplier?.pastIssues || 'None',
            paymentApproved: 'No',
            poReference: po || ''
          });
        });

        if (invoices.length > 0) {
          return { invoices, warnings };
        }
      }
    }

    // 2. Tab/Comma delimited Grid Parsing
    const grid: string[][] = rawLines.map((line) =>
      line.includes('\t') ? line.split('\t') : line.split(',')
    );

    // Detect header row by checking top rows for column header keywords
    let headerIndex = -1;
    for (let r = 0; r < Math.min(grid.length, 10); r++) {
      const row = grid[r];
      if (!row || row.length === 0) continue;
      const headerMatches = row.filter((cell) => {
        const norm = (cell || '').toString().toLowerCase().trim().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
        return [
          'invoice id', 'invoice number', 'invoice no', 'invoice', 'id', 'inv id',
          'supplier name', 'supplier', 'vendor name', 'vendor',
          'po number', 'po ref', 'po reference', 'po no', 'po', 'purchase order',
          'invoice date', 'inv date', 'date',
          'due date', 'payment due date', 'payment due', 'due',
          'payment terms', 'terms',
          'amount', 'total amount', 'total billed', 'total', 'amt', 'billed'
        ].some((k) => norm === k || norm.includes(k));
      }).length;

      if (headerMatches >= 1) {
        headerIndex = r;
        break;
      }
    }

    let mapping = {
      colInvoiceId: 0,
      colInvoiceNumber: -1,
      colSupplierName: 1,
      colInvoiceDate: 2,
      colDueDate: 3,
      colPaymentTerms: 4,
      colAmount: 5,
      colMatchStatus: -1,
      colPaymentStatus: -1,
      colNotes: -1,
      colPastIssues: -1,
      colPoReference: -1,
      colPaymentApproved: -1,
      colCurrency: -1
    };

    if (headerIndex !== -1) {
      mapping = detectColumnMapping(grid[headerIndex]);
    }

    const startRowIndex = headerIndex !== -1 ? headerIndex + 1 : 0;
    const invoices: Invoice[] = [];
    const warnings: string[] = [];

    const existingIds = new Set(existingInvoices.map((i) => i.invoiceId.trim().toUpperCase()));
    const batchIds = new Set<string>();

    for (let idx = startRowIndex; idx < grid.length; idx++) {
      const cells = grid[idx];
      if (!cells || cells.length < 2) continue;

      const rawId = mapping.colInvoiceId !== -1 ? (cells[mapping.colInvoiceId] || '').trim().toUpperCase() : '';
      const rawNum = mapping.colInvoiceNumber !== -1 ? (cells[mapping.colInvoiceNumber] || '').trim().toUpperCase() : '';
      const invoiceId = rawId || rawNum;

      const supplierName = mapping.colSupplierName !== -1 ? (cells[mapping.colSupplierName] || '').trim() : '';

      if (!isValidInvoiceRecordData(invoiceId, supplierName)) {
        continue;
      }

      const rawInvDate = mapping.colInvoiceDate !== -1 ? (cells[mapping.colInvoiceDate] || '').trim() : '';
      const rawDueDate = mapping.colDueDate !== -1 ? (cells[mapping.colDueDate] || '').trim() : '';
      const paymentTerms = mapping.colPaymentTerms !== -1 ? (cells[mapping.colPaymentTerms] || 'Net 30').trim() : 'Net 30';
      const rawAmount = mapping.colAmount !== -1 ? (cells[mapping.colAmount] || '0').trim().replace(/[\$,\s]/g, '') : '0';
      const poReference = mapping.colPoReference !== -1 ? (cells[mapping.colPoReference] || '').trim() : '';

      const amount = parseFloat(rawAmount) || 0;
      const invoiceDate = formatToIsoDate(rawInvDate) || todayIso;
      const dueDate = formatToIsoDate(rawDueDate) || defaultDueIso;

      if (existingIds.has(invoiceId) || batchIds.has(invoiceId)) {
        warnings.push(`Row ${idx + 1}: Invoice ID "${invoiceId}" is a duplicate and will be imported with suffix -DUP.`);
      }
      batchIds.add(invoiceId);

      const knownSupplier = existingInvoices.find(
        (i) => i.supplierName.trim().toLowerCase() === supplierName.toLowerCase() && i.pastIssues && i.pastIssues !== 'None'
      );

      const finalPoRef = poReference || (rawNum && rawNum !== invoiceId ? rawNum : '');

      let notesStr = mapping.colNotes !== -1 ? (cells[mapping.colNotes] || '').trim() : '';
      if (/imported|ledger|excel|system|auto/i.test(notesStr) || notesStr.toLowerCase() === 'in review' || notesStr.toLowerCase() === 'none') {
        notesStr = '';
      }

      invoices.push({
        invoiceId: existingIds.has(invoiceId) ? `${invoiceId}-DUP` : invoiceId,
        supplierName,
        invoiceDate,
        dueDate,
        paymentTerms: paymentTerms || 'Net 30',
        amount,
        matchStatus: 'Matched',
        paymentStatus: 'Unpaid',
        notes: '',
        pastIssues: knownSupplier?.pastIssues || 'None',
        paymentApproved: 'No',
        poReference: finalPoRef
      });
    }

    return { invoices, warnings };
  };

  const { invoices: parsedInvoices, warnings } = parsePastedRows();

  const handleImportSubmit = async () => {
    setError('');
    if (parsedInvoices.length === 0) {
      setError('No valid invoice rows found. Please check column ordering and paste data.');
      return;
    }

    try {
      await onImport(parsedInvoices);
      onClose();
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to import invoices.');
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-50 flex justify-center items-center p-4 font-sans">
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-emerald-50 border border-emerald-100 text-emerald-700 rounded-xl">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">Import Invoices from Excel</h3>
              <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-0.5">
                Paste tab-separated spreadsheet rows directly from Microsoft Excel or Google Sheets
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-100 text-rose-800 text-xs font-semibold rounded-xl flex items-center">
              <AlertTriangle className="h-4 w-4 mr-2 text-rose-600 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Expected Columns Box */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-xs text-slate-600">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Required Column Order:
              </span>
              <button
                type="button"
                onClick={() => {
                  setPasteData(sampleExcelText);
                  setUploadedFileName(null);
                }}
                className="text-[10px] font-bold text-blue-600 hover:text-blue-800 underline cursor-pointer"
              >
                Insert Sample Data
              </button>
            </div>
            <div className="font-mono text-[11px] bg-white border border-slate-200 p-2 rounded-lg text-slate-800 font-medium overflow-x-auto">
              Invoice ID &nbsp; | &nbsp; Supplier &nbsp; | &nbsp; Invoice Date &nbsp; | &nbsp; Due Date &nbsp; | &nbsp; Payment Terms &nbsp; | &nbsp; Amount
            </div>
          </div>

          {/* File Upload Dropzone */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">
              Upload Excel or CSV File
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-emerald-500 bg-emerald-50/60'
                  : 'border-slate-200 hover:border-emerald-400 bg-slate-50/50 hover:bg-emerald-50/20'
              }`}
            >
              <div className="flex flex-col items-center justify-center space-y-1.5">
                <div className="p-2 bg-emerald-100/70 text-emerald-700 rounded-xl">
                  <Upload className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    {uploadedFileName ? (
                      <span className="text-emerald-700 font-mono">Uploaded: {uploadedFileName}</span>
                    ) : (
                      'Drag & drop your file here, or click to browse'
                    )}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Supports Microsoft Excel (.xlsx, .xls) and CSV (.csv) files
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="mt-1 px-3 py-1 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-semibold rounded-lg text-xs shadow-2xs cursor-pointer"
                >
                  {uploadedFileName ? 'Choose Different File' : 'Choose File'}
                </button>
              </div>
            </div>
          </div>

          {/* Textarea for pasting alternative */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Or Paste Excel Data Here
              </label>
              {pasteData && (
                <button
                  type="button"
                  onClick={() => {
                    setPasteData('');
                    setUploadedFileName(null);
                  }}
                  className="text-[10px] text-slate-400 hover:text-slate-600 underline cursor-pointer"
                >
                  Clear text
                </button>
              )}
            </div>
            <textarea
              rows={4}
              value={pasteData}
              onChange={(e) => {
                setPasteData(e.target.value);
                setUploadedFileName(null);
              }}
              placeholder="Copy rows in Excel (Ctrl+C) and paste here (Ctrl+V)...&#10;e.g. AA-2026-301    Apex Abrasives Pte Ltd    2026-08-01    2026-08-31    Net 30    1250.00"
              className="w-full p-3 border border-slate-200 rounded-xl text-xs font-mono bg-white focus:ring-2 focus:ring-emerald-600 outline-none transition-shadow"
            />
          </div>

          {/* Live Preview Table */}
          {parsedInvoices.length > 0 && (
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Parsed Invoices Preview ({parsedInvoices.length} row{parsedInvoices.length === 1 ? '' : 's'})
                </span>
                <span className="text-xs font-bold text-slate-900 font-mono">
                  Total: ${parsedInvoices.reduce((acc, i) => acc + i.amount, 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {warnings.length > 0 && (
                <div className="mb-2 p-2 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] rounded-lg">
                  {warnings.map((w, i) => (
                    <div key={i}>⚠️ {w}</div>
                  ))}
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto text-xs">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="p-2 pl-3">ID</th>
                      <th className="p-2">Supplier</th>
                      <th className="p-2">Due Date</th>
                      <th className="p-2">Terms</th>
                      <th className="p-2 pr-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-sans">
                    {parsedInvoices.map((inv, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-2 pl-3 font-mono font-bold text-slate-900">{inv.invoiceId}</td>
                        <td className="p-2 font-medium text-slate-800">{inv.supplierName}</td>
                        <td className="p-2 text-slate-600 font-mono text-[11px]">{inv.dueDate}</td>
                        <td className="p-2 text-slate-500">{inv.paymentTerms}</td>
                        <td className="p-2 pr-3 text-right font-mono font-bold text-slate-900">
                          ${inv.amount.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-slate-100 bg-slate-50/50 flex justify-between items-center">
          <span className="text-[11px] text-slate-400 font-medium">
            Risk audit flags (Overdue, Discrepancy, History Warning) will run automatically on import.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-xs font-bold rounded-xl bg-white text-slate-600 hover:bg-slate-50 cursor-pointer transition-colors"
              disabled={isImporting}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImportSubmit}
              disabled={isImporting || parsedInvoices.length === 0}
              className="inline-flex items-center px-5 py-2 text-xs font-bold rounded-xl text-white bg-emerald-600 hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {isImporting ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Importing Invoices...</span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-1.5" />
                  <span>Import {parsedInvoices.length > 0 ? `${parsedInvoices.length} Invoice${parsedInvoices.length === 1 ? '' : 's'}` : ''}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
