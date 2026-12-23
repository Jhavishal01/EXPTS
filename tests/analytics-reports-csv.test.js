const { registerAndLoginUser } = require('./helpers');

describe('Dashboard Empty State, Analytics, CSV Import/Export & PDF Reports', () => {
  test('handles empty dashboard and invalid custom date range gracefully', async () => {
    const { client } = await registerAndLoginUser();

    const dash = await client.get('/api/dashboard?range=this_month');
    expect(dash.status).toBe(200);
    expect(dash.body.data.summary.incomeMinor).toBe(0);
    expect(dash.body.data.summary.expenseMinor).toBe(0);
    expect(dash.body.data.summary.savingsRatePercent).toBe(0);

    const invalid = await client.get('/api/dashboard?range=custom&startDate=2026-12-20&endDate=2026-12-01');
    expect(invalid.status).toBe(400);
  });

  test('previews, detects duplicates, imports CSV, neutralizes CSV formula injection, and generates PDF report', async () => {
    const { client } = await registerAndLoginUser();
    const bank = (await client.post('/api/accounts', { name: 'Main Bank', type: 'bank', openingBalance: '5000' })).body.data.account;

    const templateRes = await client.get('/api/import/template');
    expect(templateRes.status).toBe(200);
    expect(templateRes.text).toContain('title,amount,type');

    const csvContent = [
      'title,amount,type,category,account,destinationAccount,paymentMethod,date,description,tags',
      '=HYPERLINK("http://evil.example"),150.00,expense,Food,Main Bank,,upi,2026-12-05,Lunch,test',
      'Bad Row,-50,expense,Food,Main Bank,,upi,2026-12-06,Invalid,',
      'Freelance Payment,2000.00,income,Freelance,Main Bank,,bank_transfer,2026-12-07,Project,'
    ].join('\n');

    // Preview CSV
    const prevRes = await client.agent
      .post('/api/import/preview')
      .set('X-CSRF-Token', client.csrfToken)
      .attach('file', Buffer.from(csvContent, 'utf-8'), 'test.csv');
    expect(prevRes.status).toBe(200);
    expect(prevRes.body.data.preview.totalRows).toBe(3);
    expect(prevRes.body.data.preview.validCount).toBe(2);
    expect(prevRes.body.data.preview.invalidCount).toBe(1);

    // Confirm import
    const impRes = await client.agent
      .post('/api/import/confirm')
      .set('X-CSRF-Token', client.csrfToken)
      .attach('file', Buffer.from(csvContent, 'utf-8'), 'test.csv');
    expect(impRes.status).toBe(201);
    expect(impRes.body.data.importedCount).toBe(2);
    expect(impRes.body.data.failedCount).toBe(1);

    // Re-uploading should detect duplicates and import 0
    const dupRes = await client.agent
      .post('/api/import/confirm')
      .set('X-CSRF-Token', client.csrfToken)
      .attach('file', Buffer.from(csvContent, 'utf-8'), 'test.csv');
    expect(dupRes.body.data.importedCount).toBe(0);
    expect(dupRes.body.data.duplicateCount).toBe(2);

    // Check bank balance: 5000 - 150 + 2000 = 6850
    const bankAfter = (await client.get(`/api/accounts/${bank._id}`)).body.data.account;
    expect(bankAfter.currentBalanceMinor).toBe(685000);

    // Export CSV neutralizes leading '=' with single quote
    const exportRes = await client.get('/api/transactions/export');
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain("'=HYPERLINK");

    // Generate PDF report via PDFKit
    const pdfRes = await client.get('/api/reports/pdf?range=custom&startDate=2026-12-01&endDate=2026-12-31')
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 5).toString()).toBe('%PDF-');

    // Analytics endpoint returns real metrics
    const anRes = await client.get('/api/analytics?range=custom&startDate=2026-12-01&endDate=2026-12-31&granularity=day');
    expect(anRes.status).toBe(200);
    expect(anRes.body.data.metrics.incomeMinor).toBe(200000);
    expect(anRes.body.data.metrics.expenseMinor).toBe(15000);
  });
});
