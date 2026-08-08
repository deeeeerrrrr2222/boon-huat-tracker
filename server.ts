import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const app = express();
const PORT = 3000;

// Body parser
app.use(express.json());

// Initialize Gemini SDK safely
let ai: GoogleGenAI | null = null;
const key = process.env.GEMINI_API_KEY;

if (key && key !== 'MY_GEMINI_API_KEY') {
  ai = new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// AI Summary Endpoint
app.post('/api/ai-summary', async (req, res) => {
  try {
    const { invoices } = req.body;
    
    if (!invoices || !Array.isArray(invoices)) {
      return res.status(400).json({ error: 'Invoices array is required' });
    }

    if (!ai) {
      // Return a fallback friendly message if Gemini API key is not fully configured yet
      const unpaid = invoices.filter((i: any) => i.paymentStatus !== 'Paid');
      const overdue = unpaid.filter((i: any) => {
        const days = Math.ceil((new Date(i.dueDate).getTime() - new Date('2026-07-14').getTime()) / (1000 * 60 * 60 * 24));
        return days < 0;
      });
      const due3 = unpaid.filter((i: any) => {
        const days = Math.ceil((new Date(i.dueDate).getTime() - new Date('2026-07-14').getTime()) / (1000 * 60 * 60 * 24));
        return days >= 0 && days <= 3;
      });

      return res.json({
        summary: `### Accounts Payable Summary (System Fallback - AI API Key Pending Configuration)\n\nHello Mr. Boon,\n\nHere is a quick update of our supplier invoices status as of **July 14, 2026**:\n\n* **Total Invoices tracked**: ${invoices.length} invoices\n* **Overdue**: We have **${overdue.length}** overdue invoice${overdue.length === 1 ? '' : 's'} that we need to pay immediately to prevent credit term issues.\n* **Due in 3 Days**: There are **${due3.length}** invoices due within 3 days.\n* **Discrepancies**: We have some invoices on hold or flagged with match discrepancies that require your direct review.\n\n*Madam Lim is actively monitoring these to ensure we do not make duplicate payments or miss critical deadlines.*`
      });
    }

    // Prepare prompt with current state of invoices
    const invoiceSummaryList = invoices.map((i: any) => {
      return `- ID: ${i.invoiceId}, Supplier: ${i.supplierName}, Amount: $${i.amount}, Due: ${i.dueDate}, Status: ${i.paymentStatus}, Match: ${i.matchStatus}, Issues: ${i.pastIssues || 'None'}`;
    }).join('\n');

    const prompt = `
You are the helpful AP assistant for Boon Huat Hardware & Supplies, writing a professional, simple, jargon-free weekly summary report of accounts payable status as of July 14, 2026. This report is written specifically for the owner, Mr. Boon, who is a non-technical small business owner. It should be written so it can be read aloud directly to him by Madam Lim (the Accounts Executive).

Here is the current list of invoices:
${invoiceSummaryList}

Generate a clear, respectful summary of what is due, what is overdue (critical list first!), what is on track, and what needs review (e.g., discrepancies, potential duplicates, or supplier warning flags) in conversational, friendly English. Explain any flags in plain terms so Mr. Boon understands the risk (e.g., "duplicate invoice" or "pricing mismatch"). Emphasize that Madam Lim is reviewing everything and nothing gets paid automatically.

Guidelines:
- Keep the tone respectful, warm, and highly practical.
- Use bullet points for easy scanning.
- Avoid technical jargon (e.g., do not say "OAuth", "API", or "Drizzle"). Use terms like "Supplier Tracker" or "payment spreadsheet".
- Address him directly as "Mr. Boon".
- Keep it concise enough to read aloud in 2 minutes.
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
    });

    res.json({
      summary: response.text || 'Failed to generate summary content from Gemini'
    });
  } catch (error: any) {
    console.error('Gemini summary error:', error);
    res.status(500).json({ error: error.message || 'An error occurred during summary generation' });
  }
});

// Setup Vite Dev Server / Serve static build in Production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Boon Huat Server running on port ${PORT}`);
  });
}

startServer();
