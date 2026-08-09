import React, { useState } from 'react';
import { Search, Filter, AlertTriangle, Check, CheckCircle, PauseCircle, HelpCircle, XCircle, ChevronRight, Eye, Trash2, Mail } from 'lucide-react';
import { Invoice, ReminderLog, RiskAnalysis } from '../types';
import { analyzeInvoiceRisk } from '../utils/risk';
import { getInvoiceReminderStatus } from '../utils/reminders';

interface InvoiceTableProps {
  invoices: Invoice[];
  allInvoices: Invoice[];
  onSelectInvoice: (invoice: Invoice) => void;
  selectedInvoice: Invoice | null;
  onDeleteInvoice?: (invoiceId: string) => void;
  reminderLogs?: ReminderLog[];
}

export default function InvoiceTable({
  invoices,
  allInvoices,
  onSelectInvoice,
  selectedInvoice,
  onDeleteInvoice,
  reminderLogs = []
}: InvoiceTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Unpaid' | 'Approved' | 'On Hold' | 'Paid' | 'Scheduled'>('ALL');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' }).format(value);
  };

  // Filter logic
  const filteredInvoices = invoices.filter((inv) => {
    // 1. Search supplier, ID, or PO reference
    const searchMatch =
      inv.supplierName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.invoiceId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (inv.poReference && inv.poReference.toLowerCase().includes(searchTerm.toLowerCase()));

    // 2. Status filter
    const statusMatch = statusFilter === 'ALL' || inv.paymentStatus === statusFilter;

    // 3. Flagged only filter
    const risk = analyzeInvoiceRisk(inv, allInvoices);
    const flagMatch = !flaggedOnly || risk.isFlagged;

    return searchMatch && statusMatch && flagMatch;
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden font-sans">
      {/* Table Filters Header */}
      <div className="p-5 border-b border-slate-100 bg-slate-50/50 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Invoices List ({filteredInvoices.length})</h3>
          
          <div className="flex items-center space-x-2">
            <input
              id="flagged-only-checkbox"
              type="checkbox"
              checked={flaggedOnly}
              onChange={(e) => setFlaggedOnly(e.target.checked)}
              className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
            />
            <label htmlFor="flagged-only-checkbox" className="text-xs font-semibold text-slate-600 flex items-center cursor-pointer select-none">
              <AlertTriangle className="h-3.5 w-3.5 text-orange-500 mr-1.5" />
              Show Flagged Invoices Only
            </label>
          </div>
        </div>

        {/* Filter Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              id="invoice-search-input"
              type="text"
              placeholder="Search supplier, invoice ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-2 w-full bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
            />
          </div>

          {/* Payment Status Dropdown */}
          <div className="relative">
            <select
              id="payment-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 w-full bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow appearance-none cursor-pointer"
            >
              <option value="ALL">All Payment Statuses</option>
              <option value="Unpaid">Unpaid / Open</option>
              <option value="Approved">Approved for payment</option>
              <option value="On Hold">On hold, needs review</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Paid">Paid</option>
            </select>
          </div>
        </div>
      </div>

      {/* Actual Data Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100">
          <thead className="bg-slate-50/70 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
            <tr>
              <th scope="col" className="px-6 py-3.5 text-left">Invoice ID</th>
              <th scope="col" className="px-6 py-3.5 text-left">Supplier</th>
              <th scope="col" className="px-6 py-3.5 text-left">Invoice/Due Dates</th>
              <th scope="col" className="px-6 py-3.5 text-right">Amount</th>
              <th scope="col" className="px-6 py-3.5 text-center">AP Status</th>
              <th scope="col" className="px-6 py-3.5 text-center">Reminder Status</th>
              <th scope="col" className="px-6 py-3.5 text-left">System Audit Flags</th>
              <th scope="col" className="px-6 py-3.5 text-center">Action</th>
            </tr>
          </thead>
          
          <tbody className="divide-y divide-slate-50 text-xs">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-slate-400 text-xs italic">
                  No invoices match your selected search filters. Try clearing filters to view all entries.
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv, idx) => {
                const risk = analyzeInvoiceRisk(inv, allInvoices);
                const reminderStatus = getInvoiceReminderStatus(inv, reminderLogs);
                const isSelected = selectedInvoice?.invoiceId === inv.invoiceId;
                
                let rowStyle = "hover:bg-slate-50/80 transition-colors cursor-pointer relative";
                if (isSelected) {
                  rowStyle = "bg-blue-50/40 font-medium hover:bg-blue-50/60 transition-colors cursor-pointer relative";
                } else if (inv.paymentStatus === 'Paid') {
                  rowStyle = "bg-emerald-50/25 hover:bg-emerald-50/45 transition-colors cursor-pointer relative opacity-90";
                } else if (inv.paymentStatus === 'On Hold') {
                  rowStyle = "bg-amber-50/40 hover:bg-amber-50/60 transition-colors cursor-pointer relative";
                }

                return (
                  <tr
                    id={`invoice-row-${inv.invoiceId}-${idx}`}
                    key={`${inv.invoiceId}-${idx}`}
                    className={rowStyle}
                    onClick={() => onSelectInvoice(inv)}
                  >
                    {/* ID */}
                    <td className="px-6 py-4 font-mono text-slate-900 font-semibold">
                      {isSelected && <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-600" />}
                      <div>{inv.invoiceId}</div>
                      {inv.poReference && (
                        <div className="text-[10px] text-slate-400 font-normal mt-0.5">PO: {inv.poReference}</div>
                      )}
                    </td>
                    
                    {/* Supplier */}
                    <td className="px-6 py-4 text-slate-800">
                      <div>
                        <div className="font-semibold text-slate-900">{inv.supplierName}</div>
                      </div>
                    </td>
                    
                    {/* Dates */}
                    <td className="px-6 py-4 text-slate-600">
                      <div>
                        <div className="text-[10px] text-slate-400">Invoiced: {inv.invoiceDate}</div>
                        <div className="text-[10px] font-bold text-slate-700 mt-0.5">Due: {inv.dueDate}</div>
                      </div>
                    </td>
                    
                    {/* Amount */}
                    <td className="px-6 py-4 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(inv.amount)}
                    </td>
                    
                    {/* Payment Status */}
                    <td className="px-6 py-4 text-center">
                      {inv.paymentStatus === 'Paid' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 uppercase tracking-wider">
                          <CheckCircle className="h-2.5 w-2.5 mr-1 text-emerald-700" />
                          Paid
                        </span>
                      )}
                      {inv.paymentStatus === 'Approved' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-900 border border-blue-200 uppercase tracking-wider">
                          Approved
                        </span>
                      )}
                      {inv.paymentStatus === 'On Hold' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-950 border border-amber-300 uppercase tracking-wider">
                          <PauseCircle className="h-2.5 w-2.5 mr-1 text-amber-800" />
                          On Hold
                        </span>
                      )}
                      {inv.paymentStatus === 'Scheduled' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-150 uppercase tracking-wider">
                          Scheduled
                        </span>
                      )}
                      {inv.paymentStatus === 'Unpaid' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-50 text-orange-800 border border-orange-150 uppercase tracking-wider">
                          Unpaid
                        </span>
                      )}
                    </td>

                    {/* Reminder Status */}
                    <td className="px-6 py-4 text-center">
                      {reminderStatus.isOverdue ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          {reminderStatus.text}
                        </span>
                      ) : reminderStatus.milestonesSent.length > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          <Mail className="h-2.5 w-2.5 mr-1 text-blue-600" />
                          {reminderStatus.text}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-50 text-slate-500 border border-slate-200">
                          No reminders sent yet
                        </span>
                      )}
                    </td>
                    
                    {/* Risk Audit Flags */}
                    <td className="px-6 py-4">
                      {risk.isFlagged ? (
                        <div className="flex flex-col space-y-1">
                          {risk.reasons.map((reason, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center self-start text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-100 uppercase tracking-wide"
                            >
                              <AlertTriangle className="h-2.5 w-2.5 mr-1 text-rose-600" />
                              {reason}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400">Clear</span>
                      )}
                    </td>
                    
                    {/* Action */}
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center space-x-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectInvoice(inv);
                          }}
                          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors inline-flex items-center space-x-1 cursor-pointer"
                          title="Audit & Approve Payment"
                        >
                          <Eye className="h-4 w-4" />
                          <span className="text-[10px] font-semibold">Audit</span>
                        </button>
                        {onDeleteInvoice && (
                          confirmingDeleteId === inv.invoiceId ? (
                            <div className="flex items-center space-x-1 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200" onClick={(e) => e.stopPropagation()}>
                              <span className="text-[10px] font-bold text-rose-700">Delete?</span>
                              <button
                                type="button"
                                id={`confirm-delete-${inv.invoiceId}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  console.log(`Delete clicked for invoice ${inv.invoiceId}`);
                                  console.log('[InvoiceTable] User confirmed deletion of:', inv.invoiceId);
                                  setConfirmingDeleteId(null);
                                  onDeleteInvoice(inv.invoiceId);
                                }}
                                className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold rounded cursor-pointer shadow-sm transition-colors"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  console.log('[InvoiceTable] User cancelled deletion of:', inv.invoiceId);
                                  setConfirmingDeleteId(null);
                                }}
                                className="px-1.5 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-bold rounded cursor-pointer transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              id={`delete-invoice-${inv.invoiceId}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                console.log(`Delete clicked for invoice ${inv.invoiceId}`);
                                setConfirmingDeleteId(inv.invoiceId);
                              }}
                              className="p-1.5 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-600 transition-colors inline-flex items-center space-x-1 cursor-pointer"
                              title="Delete Invoice"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
