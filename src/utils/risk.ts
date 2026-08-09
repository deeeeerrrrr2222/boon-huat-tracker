import { Invoice, RiskAnalysis } from '../types';

export const TODAY_REFERENCE_DATE = new Date();

/**
 * Safely parses any date string, Date object, or Excel serial number into a valid Date object.
 */
export function parseInvoiceDate(val: string | Date | number | undefined | null): Date | null {
  if (val === undefined || val === null || val === '') {
    return null;
  }

  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    const yr = val.getFullYear();
    if (yr < 1970 || yr > 2100) return null;
    return val;
  }

  const raw = val.toString().trim();
  if (!raw) return null;

  // 1. Full ISO format starting with 4-digit year: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:T|\s|$)/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      const d = new Date(year, month, day);
      if (!isNaN(d.getTime()) && d.getFullYear() >= 1970 && d.getFullYear() <= 2100) {
        return d;
      }
    }
  }

  // 2. 4-digit year at end: DD/MM/YYYY, MM/DD/YYYY, DD-MM-YYYY, MM-DD-YYYY
  const dmy4Match = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy4Match) {
    const p1 = parseInt(dmy4Match[1], 10);
    const p2 = parseInt(dmy4Match[2], 10);
    const year = parseInt(dmy4Match[3], 10);

    let day = p1;
    let month = p2 - 1;
    if (p1 > 12 && p2 <= 12) {
      day = p1;
      month = p2 - 1;
    } else if (p2 > 12 && p1 <= 12) {
      day = p2;
      month = p1 - 1;
    }

    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      const d = new Date(year, month, day);
      if (!isNaN(d.getTime()) && d.getFullYear() >= 1970 && d.getFullYear() <= 2100) {
        return d;
      }
    }
  }

  // 3. 2-digit short date: YY-MM-DD, DD-MM-YY, YY/MM/DD, DD/MM/YY
  const shortMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (shortMatch) {
    const p1 = parseInt(shortMatch[1], 10);
    const p2 = parseInt(shortMatch[2], 10);
    const p3 = parseInt(shortMatch[3], 10);

    let year = p3 < 100 ? p3 + 2000 : p3;
    let month = p2 - 1;
    let day = p1;

    if (p1 > 12 && p2 <= 12) {
      year = p1 < 100 ? p1 + 2000 : p1;
      month = p2 - 1;
      day = p3;
    } else if (p1 <= 12 && p2 <= 12 && p3 > 12) {
      year = p3 < 100 ? p3 + 2000 : p3;
      month = p2 - 1;
      day = p1;
    }

    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      const d = new Date(year, month, day);
      if (!isNaN(d.getTime()) && d.getFullYear() >= 1970 && d.getFullYear() <= 2100) {
        return d;
      }
    }
  }

  // 4. Excel serial number (e.g., 46213)
  if (/^\d{5,6}$/.test(raw)) {
    const serial = parseFloat(raw);
    const utcDays = Math.floor(serial - 25569);
    const utcValue = utcDays * 86400 * 1000;
    const d = new Date(utcValue);
    if (!isNaN(d.getTime())) {
      const res = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      if (res.getFullYear() >= 1970 && res.getFullYear() <= 2100) {
        return res;
      }
    }
  }

  // 5. Standard Date constructor fallback
  const fallback = new Date(raw);
  if (!isNaN(fallback.getTime())) {
    let yr = fallback.getUTCFullYear();
    if (yr < 100) yr += 2000;
    if (yr >= 1970 && yr <= 2100) {
      return new Date(yr, fallback.getUTCMonth(), fallback.getUTCDate());
    }
  }

  return null;
}

/**
 * Calculates the difference in days between target date (due_date) and reference date (today).
 * Positive = future (due in X days)
 * Negative = past (overdue by X days)
 */
export function getDaysDiff(
  targetDateInput: Date | string,
  referenceDateInput: Date | string = TODAY_REFERENCE_DATE
): number {
  const rawTarget = typeof targetDateInput === 'string' 
    ? targetDateInput 
    : (targetDateInput instanceof Date ? targetDateInput.toISOString().split('T')[0] : String(targetDateInput));

  const rawRef = typeof referenceDateInput === 'string' 
    ? referenceDateInput 
    : (referenceDateInput instanceof Date ? referenceDateInput.toISOString().split('T')[0] : String(referenceDateInput));

  const parsedTarget = parseInvoiceDate(targetDateInput);
  const parsedRef = parseInvoiceDate(referenceDateInput);

  // 1. Log the raw due_date value as it's read in, and confirm it's being correctly parsed into an actual date object
  console.log(`[DateDebug] Raw due_date: "${rawTarget}" -> Parsed Date Object:`, parsedTarget ? parsedTarget.toDateString() : 'INVALID DATE');

  // 2. Log the "today" reference date being used for comparison
  console.log(`[DateDebug] Raw "today" reference date: "${rawRef}" -> Parsed Date Object:`, parsedRef ? parsedRef.toDateString() : 'INVALID DATE');

  if (!parsedTarget || !parsedRef) {
    console.log(`[DateDebug] Unable to parse due_date ("${rawTarget}") or reference date ("${rawRef}").`);
    return 999999;
  }

  // Normalize both dates to exact local midnight
  const d1 = new Date(parsedTarget.getFullYear(), parsedTarget.getMonth(), parsedTarget.getDate());
  const d2 = new Date(parsedRef.getFullYear(), parsedRef.getMonth(), parsedRef.getDate());

  // 3. Fix the day-difference calculation
  const diffMs = d1.getTime() - d2.getTime();
  const ONE_DAY_MS = 1000 * 60 * 60 * 24;
  const daysDiff = Math.round(diffMs / ONE_DAY_MS);

  console.log(`[DateDebug] Day Difference (due_date - today): ${daysDiff} day(s)`);

  // 4. Add a sanity check: if calculated overdue days > 3650 (10 years), treat as date parsing failure
  if (Math.abs(daysDiff) > 3650) {
    console.log(`[DateDebug] Calculated days difference (${daysDiff}) exceeds 3650 days (10 years). Treating as invalid date.`);
    return 999999; // Return sentinel value indicating sanity check failure
  }

  return daysDiff;
}

/**
 * Evaluates the risk profile of an invoice based on business rules.
 */
export function analyzeInvoiceRisk(
  invoice: Invoice,
  allInvoices: Invoice[],
  currentDate: Date = TODAY_REFERENCE_DATE
): RiskAnalysis {
  const reasons: string[] = [];
  const details: string[] = [];

  const daysToDue = getDaysDiff(invoice.dueDate, currentDate);

  // 1. Due Date Check
  if (invoice.paymentStatus !== 'Paid') {
    if (daysToDue === 999999 || Math.abs(daysToDue) > 3650) {
      reasons.push('Invalid Due Date');
      details.push('due date is invalid or exceeds reasonable 10-year limit');
    } else if (daysToDue < 0) {
      const overdueDays = Math.abs(daysToDue);
      reasons.push('Overdue');
      details.push(`overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}`);
    } else if (daysToDue <= 3) {
      reasons.push('Due Soon (Within 3 Days)');
      details.push(`due in ${daysToDue} day${daysToDue === 1 ? '' : 's'}`);
    }
  }

  // 2. 3-Way Match Check
  if (invoice.matchStatus === 'Discrepancy') {
    reasons.push('3-Way Match Discrepancy');
    details.push('invoice has a 3-way match discrepancy (price/quantity mismatch)');
  } else if (invoice.matchStatus === 'Pending') {
    reasons.push('3-Way Match Pending');
    details.push('invoice is still pending a 3-way match verification');
  }

  // 3. Duplicate Detection
  const invoiceDateObj = parseInvoiceDate(invoice.invoiceDate);
  const possibleDuplicates = allInvoices.filter((other) => {
    if (other.invoiceId.trim().toUpperCase() === invoice.invoiceId.trim().toUpperCase()) return false;
    
    const cleanOtherNum = (other.invoiceId || '').trim().toLowerCase();
    const cleanCurrNum = (invoice.invoiceId || '').trim().toLowerCase();
    const sameInvoiceNumber = cleanOtherNum !== '' && cleanOtherNum === cleanCurrNum;

    if (sameInvoiceNumber) return true;

    const sameSupplier = other.supplierName.trim().toLowerCase() === invoice.supplierName.trim().toLowerCase();
    const sameAmount = Math.abs(other.amount - invoice.amount) < 0.01 && invoice.amount > 0;
    
    if (sameSupplier && sameAmount && invoiceDateObj) {
      const otherDateObj = parseInvoiceDate(other.invoiceDate);
      if (otherDateObj) {
        const dateDiffDays = Math.abs(getDaysDiff(invoiceDateObj, otherDateObj));
        return dateDiffDays <= 14;
      }
    }
    return false;
  });

  if (possibleDuplicates.length > 0) {
    reasons.push('Potential Duplicate');
    const duplicateIds = possibleDuplicates.map((d) => `#${d.invoiceId}`).join(', ');
    details.push(`amount and supplier closely match invoice(s) ${duplicateIds} within a 14-day window`);
  }

  // 4. Past Issues Check
  const pastIssuesClean = invoice.pastIssues?.trim().toLowerCase() || '';
  const hasPastIssues = pastIssuesClean !== '' && 
                        pastIssuesClean !== 'none' && 
                        pastIssuesClean !== 'no' && 
                        pastIssuesClean !== 'no issues' && 
                        pastIssuesClean !== 'n/a';
                        
  if (hasPastIssues) {
    reasons.push('Supplier History Warning');
    details.push(`supplier has a documented past issue: "${invoice.pastIssues}"`);
  }

  const isFlagged = reasons.length > 0;
  
  let explanation = '';
  if (isFlagged) {
    explanation = `Flagged: ${details.join(', and ')}. Please review before initiating payment.`;
  } else {
    explanation = 'No risk indicators detected. Invoice is in good standing.';
  }

  return {
    isFlagged,
    reasons,
    explanation,
  };
}

/**
 * Groups invoices into: Overdue, Due within 3 days, Due within 7 days, On track.
 */
export function groupAndSortInvoices(
  invoices: Invoice[],
  currentDate: Date = TODAY_REFERENCE_DATE
): {
  overdue: { invoice: Invoice; risk: RiskAnalysis }[];
  due3: { invoice: Invoice; risk: RiskAnalysis }[];
  due7: { invoice: Invoice; risk: RiskAnalysis }[];
  onTrack: { invoice: Invoice; risk: RiskAnalysis }[];
} {
  const overdue: { invoice: Invoice; risk: RiskAnalysis }[] = [];
  const due3: { invoice: Invoice; risk: RiskAnalysis }[] = [];
  const due7: { invoice: Invoice; risk: RiskAnalysis }[] = [];
  const onTrack: { invoice: Invoice; risk: RiskAnalysis }[] = [];

  const analyzed = invoices.map((invoice) => ({
    invoice,
    risk: analyzeInvoiceRisk(invoice, invoices, currentDate),
  }));

  const getRiskScore = (item: { invoice: Invoice; risk: RiskAnalysis }) => {
    let score = 0;
    const days = getDaysDiff(item.invoice.dueDate, currentDate);
    
    if (item.invoice.paymentStatus === 'Paid') return -9999;

    if (days < 0 && days !== 999999) {
      score += 1000 + Math.abs(days) * 10;
    } else if (days <= 3) {
      score += 500 + (3 - days) * 50;
    } else if (days <= 7) {
      score += 200;
    }

    if (item.risk.reasons.includes('3-Way Match Discrepancy')) score += 300;
    if (item.risk.reasons.includes('Potential Duplicate')) score += 400;
    if (item.risk.reasons.includes('3-Way Match Pending')) score += 100;
    if (item.risk.reasons.includes('Supplier History Warning')) score += 150;
    if (item.risk.reasons.includes('Invalid Due Date')) score += 500;

    return score;
  };

  analyzed.forEach((item) => {
    const days = getDaysDiff(item.invoice.dueDate, currentDate);

    if (item.invoice.paymentStatus === 'Paid') {
      onTrack.push(item);
    } else if (days < 0 || item.risk.reasons.includes('Invalid Due Date')) {
      overdue.push(item);
    } else if (days <= 3) {
      due3.push(item);
    } else if (days <= 7) {
      due7.push(item);
    } else {
      onTrack.push(item);
    }
  });

  const sortByRisk = (a: any, b: any) => getRiskScore(b) - getRiskScore(a);

  return {
    overdue: overdue.sort(sortByRisk),
    due3: due3.sort(sortByRisk),
    due7: due7.sort(sortByRisk),
    onTrack: onTrack.sort((a, b) => {
      if (a.invoice.paymentStatus === 'Paid' && b.invoice.paymentStatus !== 'Paid') return 1;
      if (a.invoice.paymentStatus !== 'Paid' && b.invoice.paymentStatus === 'Paid') return -1;
      return getDaysDiff(a.invoice.dueDate, currentDate) - getDaysDiff(b.invoice.dueDate, currentDate);
    }),
  };
}
