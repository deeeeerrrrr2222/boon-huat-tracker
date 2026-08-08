import React from 'react';
import { AlertCircle, Calendar, Clock, CheckCircle2, TrendingUp, ShieldAlert } from 'lucide-react';
import { Invoice, RiskAnalysis } from '../types';
import { analyzeInvoiceRisk, TODAY_REFERENCE_DATE } from '../utils/risk';

interface DashboardProps {
  invoices: Invoice[];
  groups: {
    overdue: { invoice: Invoice; risk: RiskAnalysis }[];
    due3: { invoice: Invoice; risk: RiskAnalysis }[];
    due7: { invoice: Invoice; risk: RiskAnalysis }[];
    onTrack: { invoice: Invoice; risk: RiskAnalysis }[];
  };
  onGroupClick: (groupName: 'all' | 'overdue' | 'due3' | 'due7' | 'onTrack') => void;
  activeGroup: 'all' | 'overdue' | 'due3' | 'due7' | 'onTrack';
}

export default function Dashboard({ invoices, groups, onGroupClick, activeGroup }: DashboardProps) {
  // Calculations
  const totalAmount = invoices.reduce((sum, inv) => sum + inv.amount, 0);
  const unpaidInvoices = invoices.filter((inv) => inv.paymentStatus !== 'Paid');
  const totalUnpaidAmount = unpaidInvoices.reduce((sum, inv) => sum + inv.amount, 0);
  
  const overdueCount = groups.overdue.length;
  const overdueAmount = groups.overdue.reduce((sum, item) => sum + item.invoice.amount, 0);
  
  const due3Count = groups.due3.length;
  const due3Amount = groups.due3.reduce((sum, item) => sum + item.invoice.amount, 0);
  
  const due7Count = groups.due7.length;
  const due7Amount = groups.due7.reduce((sum, item) => sum + item.invoice.amount, 0);
  
  const onTrackUnpaid = groups.onTrack.filter((i) => i.invoice.paymentStatus !== 'Paid');
  const onTrackCount = onTrackUnpaid.length;
  const onTrackAmount = onTrackUnpaid.reduce((sum, item) => sum + item.invoice.amount, 0);

  const flaggedInvoicesCount = invoices.filter((inv) => {
    if (inv.paymentStatus === 'Paid') return false;
    return analyzeInvoiceRisk(inv, invoices, TODAY_REFERENCE_DATE).isFlagged;
  }).length;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' }).format(value);
  };

  const cardStyle = (groupName: typeof activeGroup) => {
    const base = "cursor-pointer rounded-2xl p-5 border transition-all duration-200 shadow-xs relative overflow-hidden ";
    if (activeGroup === groupName) {
      return base + "ring-2 ring-blue-600 scale-[1.01] bg-blue-50/20 border-blue-500";
    }
    return base + "bg-white hover:bg-slate-50 border-slate-200/80";
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Overview Stat Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-white border border-slate-200/80 p-6 rounded-2xl shadow-xs">
        <div className="flex items-center space-x-4">
          <div className="p-3 bg-blue-50 rounded-xl">
            <TrendingUp className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold tracking-widest uppercase">Total AP Outstanding</p>
            <p className="text-2xl font-bold font-display text-slate-900 tracking-tight mt-0.5">{formatCurrency(totalUnpaidAmount)}</p>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">{unpaidInvoices.length} outstanding invoices</p>
          </div>
        </div>
        
        <div className="flex items-center space-x-4 border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-6">
          <div className="p-3 bg-rose-50 rounded-xl">
            <ShieldAlert className="h-6 w-6 text-rose-600" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold tracking-widest uppercase">Invoices Requiring AP Review</p>
            <p className="text-2xl font-bold font-display text-slate-900 tracking-tight mt-0.5">{flaggedInvoicesCount}</p>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">High priority items flagged by rules</p>
          </div>
        </div>

        <div className="flex items-center space-x-4 border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-6">
          <div className="p-3 bg-slate-50 rounded-xl">
            <CheckCircle2 className="h-6 w-6 text-slate-600" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-bold tracking-widest uppercase">Settled This Month</p>
            <p className="text-2xl font-bold font-display text-slate-950 tracking-tight mt-0.5">
              {formatCurrency(invoices.filter(i => i.paymentStatus === 'Paid').reduce((sum, i) => sum + i.amount, 0))}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">{invoices.filter(i => i.paymentStatus === 'Paid').length} invoices fully paid</p>
          </div>
        </div>
      </div>

      {/* Group Quick Filters */}
      <div>
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">AP Due Timeline & Priority Groups</h3>
          <button 
            onClick={() => onGroupClick('all')} 
            className={`text-xs px-2.5 py-1 rounded-lg transition-all ${activeGroup === 'all' ? 'bg-slate-150 text-slate-800 font-semibold shadow-xs' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'}`}
          >
            Clear Filters / Show All
          </button>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* OVERDUE */}
          <div 
            id="dash-card-overdue"
            onClick={() => onGroupClick('overdue')}
            className={cardStyle('overdue')}
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-rose-500" />
            <div className="flex justify-between items-start">
              <div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-100 mb-2 uppercase tracking-wide">
                  <AlertCircle className="h-3 w-3 mr-1" /> Overdue
                </span>
                <p className="text-2xl font-bold font-display text-slate-900 mt-1">{overdueCount}</p>
                <p className="text-sm font-semibold text-slate-600 mt-0.5">{formatCurrency(overdueAmount)}</p>
              </div>
              <div className="h-8 w-8 bg-rose-50 rounded-lg flex items-center justify-center text-rose-600">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-4">
              {overdueCount > 0 ? "⚠️ Immediate check required" : "✓ No overdue suppliers"}
            </p>
          </div>

          {/* DUE WITHIN 3 DAYS */}
          <div 
            id="dash-card-due3"
            onClick={() => onGroupClick('due3')}
            className={cardStyle('due3')}
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-orange-500" />
            <div className="flex justify-between items-start">
              <div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-50 text-orange-800 border border-orange-100 mb-2 uppercase tracking-wide">
                  <Calendar className="h-3 w-3 mr-1" /> Due 3 Days
                </span>
                <p className="text-2xl font-bold font-display text-slate-900 mt-1">{due3Count}</p>
                <p className="text-sm font-semibold text-slate-600 mt-0.5">{formatCurrency(due3Amount)}</p>
              </div>
              <div className="h-8 w-8 bg-orange-50 rounded-lg flex items-center justify-center text-orange-600">
                <AlertCircle className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-4">
              {due3Count > 0 ? `⚠️ ${due3Count} bill${due3Count === 1 ? '' : 's'} nearing limits` : "✓ Zero bills due in 3 days"}
            </p>
          </div>

          {/* DUE WITHIN 7 DAYS */}
          <div 
            id="dash-card-due7"
            onClick={() => onGroupClick('due7')}
            className={cardStyle('due7')}
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
            <div className="flex justify-between items-start">
              <div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-100 mb-2 uppercase tracking-wide">
                  <Calendar className="h-3 w-3 mr-1" /> Due 7 Days
                </span>
                <p className="text-2xl font-bold font-display text-slate-900 mt-1">{due7Count}</p>
                <p className="text-sm font-semibold text-slate-600 mt-0.5">{formatCurrency(due7Amount)}</p>
              </div>
              <div className="h-8 w-8 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600">
                <Calendar className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-4">
              {due7Count > 0 ? `${due7Count} invoice${due7Count === 1 ? '' : 's'} to queue` : "No bills due in 4-7 days"}
            </p>
          </div>

          {/* ON TRACK */}
          <div 
            id="dash-card-on-track"
            onClick={() => onGroupClick('onTrack')}
            className={cardStyle('onTrack')}
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-slate-400" />
            <div className="flex justify-between items-start">
              <div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-50 text-slate-700 border border-slate-200 mb-2 uppercase tracking-wide">
                  <CheckCircle2 className="h-3 w-3 mr-1" /> On Track
                </span>
                <p className="text-2xl font-bold font-display text-slate-900 mt-1">{onTrackCount}</p>
                <p className="text-sm font-semibold text-slate-600 mt-0.5">{formatCurrency(onTrackAmount)}</p>
              </div>
              <div className="h-8 w-8 bg-slate-50 rounded-lg flex items-center justify-center text-slate-500">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-4 font-sans">
              Paid items + bills due after 7 days
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
