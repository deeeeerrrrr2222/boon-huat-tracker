import { Invoice, ReminderLog } from '../types';
import { getDaysDiff, TODAY_REFERENCE_DATE } from './risk';
import { sendGmail } from '../gmail';
import { readReminderLogsFromSheet, appendReminderLogToSheet } from '../sheets';

export const MADAM_LIM_EMAIL = 'dxcx86905@gmail.com';

export interface ProcessRemindersResult {
  sentLogs: ReminderLog[];
  skippedCount: number;
  errors: string[];
}

export interface ReminderStatusInfo {
  text: string;
  milestonesSent: string[];
  lastSentTimestamp?: string;
  isOverdue: boolean;
}

/**
 * Calculates reminder status history for a given invoice.
 */
export function getInvoiceReminderStatus(
  invoice: Invoice,
  reminderLogs: ReminderLog[],
  currentDate: Date = TODAY_REFERENCE_DATE
): ReminderStatusInfo {
  const daysToDue = getDaysDiff(invoice.dueDate, currentDate);

  if (invoice.paymentStatus === 'Paid') {
    return {
      text: 'Paid',
      milestonesSent: [],
      isOverdue: false
    };
  }

  if (invoice.paymentStatus === 'On Hold') {
    return {
      text: 'On Hold (Reminders Paused)',
      milestonesSent: [],
      isOverdue: false
    };
  }

  // Rule 4: If overdue (due date has passed), show it as overdue separately from reminder milestones
  if (daysToDue < 0) {
    const absDays = Math.abs(daysToDue);
    return {
      text: `Overdue (${absDays} day${absDays === 1 ? '' : 's'} past due)`,
      milestonesSent: [],
      isOverdue: true
    };
  }

  const invIdUpper = invoice.invoiceId.trim().toUpperCase();

  // Find all logs for this invoice from sheet logs
  const invLogs = reminderLogs.filter(
    (l) => l.invoiceNumber.trim().toUpperCase() === invIdUpper
  );

  // Check localStorage sent milestones as well
  const localMap: Record<string, string[]> = JSON.parse(
    localStorage.getItem('sent_milestones_map') || '{}'
  );
  const localMilestones = localMap[invIdUpper] || [];

  const sentMilestones = new Set<string>(localMilestones);

  invLogs.forEach((l) => {
    if (l.milestone) {
      sentMilestones.add(l.milestone);
    } else if (['14-day', '7-day', '3-day', 'overdue'].includes(l.statusCategory)) {
      sentMilestones.add(l.statusCategory);
    } else {
      const r = l.reason.toLowerCase();
      if (r.includes('14-day')) sentMilestones.add('14-day');
      if (r.includes('7-day')) sentMilestones.add('7-day');
      if (r.includes('3-day')) sentMilestones.add('3-day');
      if (r.includes('overdue')) sentMilestones.add('overdue');
    }
  });

  const milestoneList = Array.from(sentMilestones);

  // If overdue (due date has passed)
  if (daysToDue < 0) {
    const absDays = Math.abs(daysToDue);
    const hasOverdueSent = sentMilestones.has('overdue');
    return {
      text: hasOverdueSent
        ? 'Overdue reminder sent'
        : `Overdue (${absDays} day${absDays === 1 ? '' : 's'} past due)`,
      milestonesSent: milestoneList,
      lastSentTimestamp: invLogs[0]?.timestamp,
      isOverdue: true
    };
  }

  // Milestone display precedence: 3-day > 7-day > 14-day
  if (sentMilestones.has('3-day')) {
    return {
      text: '3-day reminder sent',
      milestonesSent: milestoneList,
      lastSentTimestamp: invLogs[0]?.timestamp,
      isOverdue: false
    };
  } else if (sentMilestones.has('7-day')) {
    return {
      text: '7-day reminder sent',
      milestonesSent: milestoneList,
      lastSentTimestamp: invLogs[0]?.timestamp,
      isOverdue: false
    };
  } else if (sentMilestones.has('14-day')) {
    return {
      text: '14-day reminder sent',
      milestonesSent: milestoneList,
      lastSentTimestamp: invLogs[0]?.timestamp,
      isOverdue: false
    };
  }

  return {
    text: 'No reminders sent yet',
    milestonesSent: [],
    isOverdue: false
  };
}

/**
 * Evaluates unpaid invoices and automatically sends milestone reminder emails (14-day, 7-day, 3-day)
 * via Gmail to Madam Lim.
 * 
 * Rules:
 * 1. Each milestone (14-day, 7-day, 3-day) fires ONLY ONCE per invoice.
 * 2. Deduplication is persisted across sessions via Google Sheets & localStorage.
 * 3. Overdue invoices (daysToDue < 0) stop receiving upcoming reminder emails.
 * 4. Email body is short, plain English (supplier name, invoice number, amount, due date).
 */
export async function processAutomatedReminders(
  invoices: Invoice[],
  spreadsheetId: string,
  accessToken: string,
  currentDate: Date = TODAY_REFERENCE_DATE
): Promise<ProcessRemindersResult> {
  const result: ProcessRemindersResult = {
    sentLogs: [],
    skippedCount: 0,
    errors: []
  };

  if (!accessToken || !spreadsheetId) return result;

  const dateStr = currentDate.toISOString().split('T')[0];

  try {
    // 1. Fetch existing logs from sheet
    const existingLogs = await readReminderLogsFromSheet(spreadsheetId, accessToken);

    // 2. Load persistent sent milestones map from localStorage
    const localMap: Record<string, string[]> = JSON.parse(
      localStorage.getItem('sent_milestones_map') || '{}'
    );

    // Build sent keys set: `${invoiceId}_${milestone}`
    const sentMilestoneKeys = new Set<string>();

    existingLogs.forEach((log) => {
      const invId = log.invoiceNumber.trim().toUpperCase();
      let milestone = log.milestone || log.statusCategory;
      if (!['14-day', '7-day', '3-day', 'overdue'].includes(milestone)) {
        const r = log.reason.toLowerCase();
        if (r.includes('14-day')) milestone = '14-day';
        else if (r.includes('7-day')) milestone = '7-day';
        else if (r.includes('3-day')) milestone = '3-day';
        else if (r.includes('overdue')) milestone = 'overdue';
      }
      if (['14-day', '7-day', '3-day', 'overdue'].includes(milestone)) {
        sentMilestoneKeys.add(`${invId}_${milestone}`);
      }
    });

    Object.entries(localMap).forEach(([invId, milestones]) => {
      const normId = invId.trim().toUpperCase();
      milestones.forEach((m) => sentMilestoneKeys.add(`${normId}_${m}`));
    });

    // 3. Process unpaid / open invoices (skip Paid, Approved, and On Hold)
    const unpaid = invoices.filter((i) => i.paymentStatus !== 'Paid' && i.paymentStatus !== 'Approved' && i.paymentStatus !== 'On Hold');

    for (const invoice of unpaid) {
      const invIdUpper = invoice.invoiceId.trim().toUpperCase();
      const daysToDue = getDaysDiff(invoice.dueDate, currentDate);

      // Determine active milestone
      let activeMilestone: '14-day' | '7-day' | '3-day' | 'overdue' | null = null;
      if (daysToDue < 0) {
        activeMilestone = 'overdue';
      } else if (daysToDue <= 3) {
        activeMilestone = '3-day';
      } else if (daysToDue <= 7) {
        activeMilestone = '7-day';
      } else if (daysToDue <= 14) {
        activeMilestone = '14-day';
      }

      if (!activeMilestone) continue;

      const dedupeKey = `${invIdUpper}_${activeMilestone}`;

      // Rule 1 & 3: Check if this milestone or overdue notice has already been sent for this invoice
      if (sentMilestoneKeys.has(dedupeKey)) {
        result.skippedCount++;
        continue;
      }

      const formattedAmount = invoice.amount.toLocaleString('en-SG', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });

      let subject = '';
      let body = '';
      let reasonText = '';

      if (activeMilestone === 'overdue') {
        const absDays = Math.abs(daysToDue);
        subject = `Overdue Payment Notice: Invoice ${invoice.invoiceId}`;
        body =
`Hello Madam Lim,

This is an urgent notice that the following invoice is past its payment due date:

• Supplier Name: ${invoice.supplierName}
• Invoice Number: ${invoice.invoiceId}
• Amount: SGD ${formattedAmount}
• Due Date: ${invoice.dueDate} (${absDays} day${absDays === 1 ? '' : 's'} past due)

Please review and process payment for this overdue invoice as soon as possible.

Thank you.`;
        reasonText = `Overdue reminder sent (${absDays} day${absDays === 1 ? '' : 's'} past due)`;
      } else {
        subject = `Payment Reminder: Invoice ${invoice.invoiceId} (${activeMilestone} milestone)`;
        body =
`Hello Madam Lim,

This is a payment reminder for the following invoice approaching its due date:

• Supplier Name: ${invoice.supplierName}
• Invoice Number: ${invoice.invoiceId}
• Amount: SGD ${formattedAmount}
• Due Date: ${invoice.dueDate} (${daysToDue} day${daysToDue === 1 ? '' : 's'} remaining)

Please review this invoice for timely payment processing.

Thank you.`;
        reasonText = `${activeMilestone} reminder sent (${daysToDue} day${daysToDue === 1 ? '' : 's'} until due)`;
      }

      try {
        await sendGmail(accessToken, {
          to: MADAM_LIM_EMAIL,
          subject,
          body
        });

        const now = new Date();
        const logEntry: ReminderLog = {
          timestamp: now.toLocaleString('en-SG', { dateStyle: 'short', timeStyle: 'medium' }),
          dateStr,
          invoiceNumber: invoice.invoiceId,
          supplierName: invoice.supplierName,
          recipient: MADAM_LIM_EMAIL,
          daysUntilDue: daysToDue,
          statusCategory: activeMilestone,
          milestone: activeMilestone,
          reason: reasonText
        };

        await appendReminderLogToSheet(spreadsheetId, logEntry, accessToken);

        // Update persistent tracking
        sentMilestoneKeys.add(dedupeKey);
        if (!localMap[invIdUpper]) localMap[invIdUpper] = [];
        if (!localMap[invIdUpper].includes(activeMilestone)) {
          localMap[invIdUpper].push(activeMilestone);
        }
        localStorage.setItem('sent_milestones_map', JSON.stringify(localMap));

        result.sentLogs.push(logEntry);
      } catch (sendErr: any) {
        console.error(`Failed to send ${activeMilestone} reminder for ${invoice.invoiceId}:`, sendErr);
        result.errors.push(`Invoice ${invoice.invoiceId}: ${sendErr.message || 'Gmail error'}`);
      }
    }
  } catch (err: any) {
    console.error('Error in processAutomatedReminders:', err);
    result.errors.push(err.message || 'Auto-reminder processing error');
  }

  return result;
}
