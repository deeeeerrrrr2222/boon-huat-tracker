import React, { useState } from 'react';
import { X, Check, Save } from 'lucide-react';
import { Invoice } from '../types';

interface AddInvoiceModalProps {
  onClose: () => void;
  onSave: (invoice: Invoice) => Promise<void>;
  isSaving: boolean;
  existingInvoices: Invoice[];
}

export default function AddInvoiceModal({
  onClose,
  onSave,
  isSaving,
  existingInvoices
}: AddInvoiceModalProps) {
  const todayIso = new Date().toISOString().split('T')[0];
  const defaultDueObj = new Date();
  defaultDueObj.setDate(defaultDueObj.getDate() + 30);
  const defaultDueIso = defaultDueObj.toISOString().split('T')[0];

  const [invoiceId, setInvoiceId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayIso);
  const [dueDate, setDueDate] = useState(defaultDueIso);
  const [paymentTerms, setPaymentTerms] = useState('Net 30');
  const [poReference, setPoReference] = useState('');
  const [amount, setAmount] = useState('');
  const [matchStatus, setMatchStatus] = useState<'Matched' | 'Discrepancy' | 'Pending'>('Matched');
  const [paymentStatus, setPaymentStatus] = useState<'Unpaid' | 'Scheduled' | 'Paid'>('Unpaid');
  const [notes, setNotes] = useState('');
  const [pastIssues, setPastIssues] = useState('');
  
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!invoiceId.trim()) return setError('Invoice ID is required.');
    if (!supplierName.trim()) return setError('Supplier Name is required.');
    if (!amount.trim() || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
      return setError('Please enter a valid positive decimal amount.');
    }

    // Check for ID collision
    const idExists = existingInvoices.some((inv) => inv.invoiceId.trim().toLowerCase() === invoiceId.trim().toLowerCase());
    if (idExists) {
      return setError(`Invoice ID "${invoiceId}" already exists in the ledger. Please check spelling.`);
    }

    const newInvoice: Invoice = {
      invoiceId: invoiceId.trim().toUpperCase(),
      supplierName: supplierName.trim(),
      invoiceDate,
      dueDate,
      paymentTerms,
      poReference: poReference.trim(),
      paymentApproved: 'No',
      amount: parseFloat(amount),
      matchStatus,
      paymentStatus,
      notes: notes.trim(),
      pastIssues: pastIssues.trim() || 'None'
    };

    // Confirm addition
    const confirmed = window.confirm(
      `Register New Invoice:\n\nAre you sure you want to add Invoice #${newInvoice.invoiceId} for ${newInvoice.supplierName}?\n\nThis will append a row to your "Invoice Tracker" Google Sheet.`
    );
    if (!confirmed) return;

    try {
      await onSave(newInvoice);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save invoice to Google Sheets.');
    }
  };

  // Helper to suggest ID
  const handleSuggestId = () => {
    const ids = existingInvoices
      .map((inv) => parseInt(inv.invoiceId.replace('INV-', '')))
      .filter((num) => !isNaN(num));
    const nextNum = ids.length > 0 ? Math.max(...ids) + 1 : 1008;
    setInvoiceId(`INV-${nextNum}`);
  };

  // Auto fill past issues from other invoices of same supplier if found
  const handleSupplierBlur = () => {
    if (!supplierName.trim()) return;
    const existingSupplier = existingInvoices.find(
      (inv) => inv.supplierName.trim().toLowerCase() === supplierName.trim().toLowerCase() && inv.pastIssues && inv.pastIssues !== 'None'
    );
    if (existingSupplier) {
      setPastIssues(existingSupplier.pastIssues);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-50 flex justify-center items-center p-4 font-sans">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-display">Record Incoming Invoice</h3>
            <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-0.5">Record metadata, matching details, and terms into Google Sheet</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-100 text-rose-800 text-xs font-semibold rounded-xl">
              ⚠️ {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {/* Invoice ID */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">Invoice ID</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="e.g. INV-1008"
                  value={invoiceId}
                  onChange={(e) => setInvoiceId(e.target.value)}
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow"
                  required
                />
                <button
                  type="button"
                  onClick={handleSuggestId}
                  className="px-3 py-1 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100/50 cursor-pointer transition-colors"
                  title="Auto-generate sequential ID"
                >
                  Auto ID
                </button>
              </div>
            </div>

            {/* Supplier Name */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">Supplier Name</label>
              <input
                type="text"
                placeholder="e.g. Apex Abrasives Pte Ltd"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                onBlur={handleSupplierBlur}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow"
                required
              />
            </div>

            {/* PO Reference */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">PO Reference</label>
              <input
                type="text"
                placeholder="e.g. PO-2026-010"
                value={poReference}
                onChange={(e) => setPoReference(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {/* Invoice Date */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">Invoice Date</label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-[11px] bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow"
                required
              />
            </div>

            {/* Due Date */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-[11px] bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow"
                required
              />
            </div>

            {/* Amount */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">Amount (SGD)</label>
              <input
                type="number"
                step="0.01"
                placeholder="e.g. 3400.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white font-mono focus:ring-2 focus:ring-blue-600 outline-none transition-shadow"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {/* Payment Terms */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">Payment Terms</label>
              <select
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-[11px] bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow cursor-pointer"
              >
                <option value="Net 7">Net 7</option>
                <option value="Net 14">Net 14</option>
                <option value="Net 30">Net 30</option>
                <option value="Net 60">Net 60</option>
                <option value="COD">Cash on Delivery</option>
              </select>
            </div>

            {/* 3-Way Match */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">3-Way Match</label>
              <select
                value={matchStatus}
                onChange={(e) => setMatchStatus(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-[11px] bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow cursor-pointer"
              >
                <option value="Matched">Matched</option>
                <option value="Discrepancy">Discrepancy</option>
                <option value="Pending">Pending</option>
              </select>
            </div>

            {/* Payment Status */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">Payment Status</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-[11px] bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow cursor-pointer"
              >
                <option value="Unpaid">Unpaid</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
          </div>

          {/* Supplier Past Issues warning log */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">
              Supplier Warning Log / Past Issues (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Prior overcharging, late delivery history, or leave blank"
              value={pastIssues}
              onChange={(e) => setPastIssues(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              If other invoices for this vendor share warnings, they will be automatically retrieved.
            </p>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 tracking-wider">Notes / Discrepancy details</label>
            <textarea
              rows={2}
              placeholder="Add details about purchase order discrepancies, receiving note issues, or comments..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-shadow"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="p-5 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 text-xs font-bold rounded-xl bg-white text-slate-600 hover:bg-slate-50 cursor-pointer transition-colors"
            disabled={isSaving}
          >
            Cancel
          </button>
          
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="inline-flex items-center px-5 py-2 text-xs font-bold rounded-xl text-white bg-blue-600 hover:bg-blue-700 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            {isSaving ? (
              <>
                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Saving to Google Drive...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-1.5" />
                <span>Save Invoice Row</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
