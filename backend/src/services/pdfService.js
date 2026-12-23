const PDFDocument = require('pdfkit');
const { formatPdfMoney } = require('../utils/money');
const { formatDateKey } = require('./dateService');

function drawSectionTitle(doc, title) {
  if (doc.y > 700) doc.addPage();
  doc.moveDown(0.8);
  doc.font('Helvetica-Bold').fontSize(13).fillColor('#312e81').text(title);
  doc.moveTo(doc.page.margins.left, doc.y + 3)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y + 3)
    .strokeColor('#c7d2fe')
    .lineWidth(1)
    .stroke();
  doc.moveDown(0.6);
}

function generateFinancialReportPdf({
  user,
  range,
  currency,
  summary,
  accounts,
  categoryBreakdown,
  budgetPerformance,
  transactions,
  generatedAt = new Date()
}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 48,
        bufferPages: true,
        info: {
          Title: `Expense Tracker System Report - ${range.label}`,
          Author: 'Expense Tracker System'
        }
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

      // Header Banner
      doc.rect(0, 0, doc.page.width, 96).fill('#1e1b4b');
      doc.font('Helvetica-Bold').fontSize(20).fillColor('#ffffff').text('Expense Tracker System', 48, 28);
      doc.font('Helvetica').fontSize(10).fillColor('#c7d2fe').text('Personal Financial Report', 48, 54);
      doc.font('Helvetica').fontSize(9).fillColor('#e0e7ff').text(
        `Generated: ${formatDateKey(generatedAt)}`,
        48, 30, { align: 'right', width: pageWidth }
      );
      doc.text(
        `Currency: ${currency}`,
        48, 45, { align: 'right', width: pageWidth }
      );

      doc.y = 114;

      // User & Reporting Period Info
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a').text(`Account Holder: ${user.name}`);
      doc.font('Helvetica').fontSize(10).fillColor('#475569').text(`Email: ${user.email}`);
      doc.text(`Reporting Period: ${range.label} (${formatDateKey(range.start)} to ${formatDateKey(range.end)})`);

      // Summary KPI Boxes
      drawSectionTitle(doc, 'Financial Summary');
      const boxY = doc.y;
      const boxW = (pageWidth - 24) / 3;
      const boxH = 56;
      const cards = [
        { label: 'Total Income', value: formatPdfMoney(summary.incomeMinor, currency), color: '#059669' },
        { label: 'Total Expenses', value: formatPdfMoney(summary.expenseMinor, currency), color: '#dc2626' },
        { label: 'Net Savings', value: formatPdfMoney(summary.netSavingsMinor, currency), color: summary.netSavingsMinor >= 0 ? '#4f46e5' : '#dc2626' }
      ];

      cards.forEach((c, idx) => {
        const x = 48 + idx * (boxW + 12);
        doc.roundedRect(x, boxY, boxW, boxH, 6).fillAndStroke('#f8fafc', '#e2e8f0');
        doc.font('Helvetica').fontSize(9).fillColor('#64748b').text(c.label, x + 12, boxY + 12);
        doc.font('Helvetica-Bold').fontSize(13).fillColor(c.color).text(c.value, x + 12, boxY + 28, { width: boxW - 24 });
      });

      doc.y = boxY + boxH + 10;
      doc.font('Helvetica').fontSize(9).fillColor('#475569').text(`Savings Rate: ${summary.savingsRatePercent}%`);

      // Account Balances
      drawSectionTitle(doc, 'Account Balances');
      if (!accounts || accounts.length === 0) {
        doc.font('Helvetica').fontSize(10).fillColor('#64748b').text('No active accounts recorded.');
      } else {
        for (const acc of accounts) {
          if (doc.y > 740) doc.addPage();
          const rowY = doc.y;
          const label = acc.type === 'credit_card' ? `${acc.name} (Credit Card Liability)` : `${acc.name} (${acc.type.replace('_', ' ')})`;
          doc.font('Helvetica').fontSize(10).fillColor('#1e293b').text(label, 48, rowY, { width: pageWidth * 0.65 });
          doc.font('Helvetica-Bold').fontSize(10).fillColor(acc.type === 'credit_card' ? '#dc2626' : '#0f172a')
            .text(formatPdfMoney(acc.currentBalanceMinor, acc.currency), 48, rowY, { align: 'right', width: pageWidth });
          doc.moveDown(0.35);
        }
      }

      // Category-wise Expense Breakdown
      drawSectionTitle(doc, 'Category-wise Expense Breakdown');
      if (!categoryBreakdown || categoryBreakdown.length === 0) {
        doc.font('Helvetica').fontSize(10).fillColor('#64748b').text('No expense transactions found in this reporting period.');
      } else {
        for (const cat of categoryBreakdown) {
          if (doc.y > 740) doc.addPage();
          const rowY = doc.y;
          doc.font('Helvetica').fontSize(10).fillColor('#1e293b').text(
            `${cat.name} (${cat.count} txn${cat.count === 1 ? '' : 's'})`,
            48, rowY, { width: pageWidth * 0.55 }
          );
          doc.font('Helvetica').fontSize(10).fillColor('#475569').text(
            `${cat.percentage}%`,
            48 + pageWidth * 0.55, rowY, { width: pageWidth * 0.15, align: 'right' }
          );
          doc.font('Helvetica-Bold').fontSize(10).fillColor('#dc2626').text(
            formatPdfMoney(cat.totalMinor, currency),
            48 + pageWidth * 0.7, rowY, { width: pageWidth * 0.3, align: 'right' }
          );
          doc.moveDown(0.35);
        }
      }

      // Budget Performance
      drawSectionTitle(doc, 'Budget Performance');
      if (!budgetPerformance || !budgetPerformance.items || budgetPerformance.items.length === 0) {
        doc.font('Helvetica').fontSize(10).fillColor('#64748b').text('No monthly budgets configured for this period.');
      } else {
        doc.font('Helvetica').fontSize(9).fillColor('#475569').text(
          `Overall Utilization: ${budgetPerformance.utilizationPercent}% (${formatPdfMoney(budgetPerformance.totalSpentMinor, currency)} of ${formatPdfMoney(budgetPerformance.totalLimitMinor, currency)})`
        );
        doc.moveDown(0.4);
        for (const b of budgetPerformance.items) {
          if (doc.y > 740) doc.addPage();
          const rowY = doc.y;
          const color = b.status === 'exceeded' ? '#dc2626' : b.status === 'warning' ? '#d97706' : '#059669';
          doc.font('Helvetica').fontSize(10).fillColor('#1e293b').text(b.categoryName, 48, rowY, { width: pageWidth * 0.35 });
          doc.font('Helvetica').fontSize(9).fillColor('#475569').text(
            `${formatPdfMoney(b.spentMinor, currency)} / ${formatPdfMoney(b.limitMinor, currency)}`,
            48 + pageWidth * 0.35, rowY, { width: pageWidth * 0.45, align: 'right' }
          );
          doc.font('Helvetica-Bold').fontSize(9).fillColor(color).text(
            `${b.utilizationPercent}%`,
            48 + pageWidth * 0.8, rowY, { width: pageWidth * 0.2, align: 'right' }
          );
          doc.moveDown(0.35);
        }
      }

      // Transaction Summary
      drawSectionTitle(doc, `Transaction Summary (${transactions.length} record${transactions.length === 1 ? '' : 's'})`);
      if (!transactions || transactions.length === 0) {
        doc.font('Helvetica').fontSize(10).fillColor('#64748b').text('No transactions recorded during this reporting period.');
      } else {
        const headerY = doc.y;
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475569');
        doc.text('Date', 48, headerY, { width: 68 });
        doc.text('Title', 118, headerY, { width: 170 });
        doc.text('Category / Type', 290, headerY, { width: 110 });
        doc.text('Amount', 404, headerY, { width: pageWidth - 356, align: 'right' });
        doc.moveDown(0.4);

        const maxRows = 100;
        const list = transactions.slice(0, maxRows);
        for (const t of list) {
          if (doc.y > 755) doc.addPage();
          const rowY = doc.y;
          const typeLabel = t.type === 'transfer' ? 'Transfer' : (t.categoryId?.name || t.type);
          const amtColor = t.type === 'income' ? '#059669' : t.type === 'expense' ? '#dc2626' : '#4f46e5';
          const prefix = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '';

          doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(formatDateKey(t.transactionDate), 48, rowY, { width: 68 });
          doc.text(String(t.title).slice(0, 38), 118, rowY, { width: 170 });
          doc.fillColor('#64748b').text(String(typeLabel).slice(0, 22), 290, rowY, { width: 110 });
          doc.font('Helvetica-Bold').fillColor(amtColor).text(
            `${prefix}${formatPdfMoney(t.amountMinor, t.currency)}`,
            404, rowY, { width: pageWidth - 356, align: 'right' }
          );
          doc.moveDown(0.32);
        }

        if (transactions.length > maxRows) {
          doc.moveDown(0.3);
          doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#64748b')
            .text(`Showing first ${maxRows} of ${transactions.length} transactions. Export CSV for the full transaction ledger.`);
        }
      }

      // Footer page numbers
      const rangePages = doc.bufferedPageRange();
      for (let i = 0; i < rangePages.count; i++) {
        doc.switchToPage(i);
        doc.font('Helvetica').fontSize(8).fillColor('#94a3b8').text(
          `Expense Tracker System  •  Confidential Personal Finance Report  •  Page ${i + 1} of ${rangePages.count}`,
          48, doc.page.height - 32,
          { align: 'center', width: pageWidth }
        );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  generateFinancialReportPdf
};
