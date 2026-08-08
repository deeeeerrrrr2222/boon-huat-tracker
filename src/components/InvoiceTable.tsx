import React, { useState } from 'react';
import { Search, Filter, AlertTriangle, Check, CheckCircle, HelpCircle, XCircle, ChevronRight, Eye, Trash2, Mail } from 'lucide-react';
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
  const [matchFilter, setMatchFilter] = useState<'ALL' | 'Matched' | 'Discrepancy' | 'Pending'>('ALL');
  const [flaggedOnly, setFlaggedOnly] = useState(false);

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

    // 3. Match filter
    const matchMatch = matchFilter === 'ALL' || inv.matchStatus === matchFilter;

    // 4. Flagged only filter
    const risk = analyzeInvoiceRisk(inv, allInvoices);
    const flagMatch = !flaggedOnly || risk.isFlagged;

    return searchMatch && statusMatch && matchMatch && flagMatch;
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
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

          {/* 3-Way Match Status Dropdown */}
          <div className="relative">
            <select
              id="match-status-filter"
              value={matchFilter}
              onChange={(e) => setMatchFilter(e.target.value as any)}
              className="px-3 py-2 w-full bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow appearance-none cursor-pointer"
            >
              <option value="ALL">All 3-Way Match Statuses</option>
              <option value="Matched">Matched (Correct)</option>
              <option value="Discrepancy">Discrepancy (Flagged)</option>
              <option value="Pending">Pending Audit</option>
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
              <th scope="col" className="px-6 py-3.5 text-center">3-Way Match</th>
              <th scope="col" className="px-6 py-3.5 text-center">AP Status</th>
              <th scope="col" className="px-6 py-3.5 text-center">Reminder Status</th>
              <th scope="col" className="px-6 py-3.5 text-left">System Audit Flags</th>
              <th scope="col" className="px-6 py-3.5 text-center">Action</th>
            </tr>
          </thead>
          
          <tbody className="divide-y divide-slate-50 text-xs">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center text-slate-400 text-xs italic">
                  No invoices match your selected search filters. Try clearing filters to view all entries.
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv, idx) => {
                const risk = analyzeInvoiceRisk(inv, allInvoices);
                const reminderStatus = getInvoiceReminderStatus(inv, reminderLogs);
                const isSelected = selectedInvoice?.invoiceId === inv.invoiceId;
                
                return (
                  <tr
                    id={`invoice-row-${inv.invoiceId}-${idx}`}
                    key={`${inv.invoiceId}-${idx}`}
                    className={`hover:bg-slate-50/80 transition-colors cursor-pointer relative ${isSelected ? 'bg-blue-50/30 font-medium' : ''}`}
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
                        <div className="text-[10px] text-slate-400 font-medium tracking-wide">{inv.paymentTerms}</div>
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
                    
                    {/* 3-Way Match */}
                    <td className="px-6 py-4 text-center">
                      {inv.matchStatus === 'Matched' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-100">
                          Matched
                        </span>
                      )}
                      {inv.matchStatus === 'Discrepancy' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-50 text-orange-800 border border-orange-100">
                          Discrepancy
                        </span>
                      )}
                      {inv.matchStatus === 'Pending' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-50 text-slate-600 border border-slate-200">
                          Pending
                        </span>
                      )}
                    </td>
                    
                    {/* Payment Status */}
                    <td className="px-6 py-4 text-center">
                      {inv.paymentStatus === 'Paid' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 uppercase tracking-wider">
                          Paid
                        </span>
                      )}
                      {inv.paymentStatus === 'Approved' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-900 border border-blue-200 uppercase tracking-wider">
                          Approved
                        </span>
                      )}
                      {inv.paymentStatus === 'On Hold' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-950 border border-rose-200 uppercase tracking-wider">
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
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const confirmed = window.confirm(
                                `Are you sure you want to delete Invoice #${inv.invoiceId} (${inv.supplierName})?\n\nThis will permanently remove it from storage.`
                              );
                              if (confirmed) {
                                onDeleteInvoice(inv.invoiceId);
                              }
                            }}
                            className="p-1.5 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-600 transition-colors inline-flex items-center space-x-1 cursor-pointer"
                            title="Delete Invoice"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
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
