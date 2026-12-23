const {
  CSV_TEMPLATE_HEADERS,
  getCsvTemplate,
  parseCsvBuffer,
  validateCsvRows,
  commitCsvImport
} = require('../services/csvService');
const { BadRequestError } = require('../utils/errors');
const { sendSuccess, asyncHandler } = require('../utils/response');

const downloadTemplate = (_req, res) => {
  const csv = getCsvTemplate();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="expense-tracker-import-template.csv"');
  return res.status(200).send('\uFEFF' + csv);
};

function autoDetectMapping(headers) {
  const lower = new Map(headers.map((h) => [h.toLowerCase().replace(/[^a-z0-9]/g, ''), h]));
  const pick = (candidates) => {
    for (const c of candidates) {
      if (lower.has(c)) return lower.get(c);
    }
    return '';
  };

  return {
    title: pick(['title', 'name', 'description', 'memo', 'narration']),
    amount: pick(['amount', 'value', 'total', 'debit', 'credit']),
    type: pick(['type', 'transactiontype', 'kind']),
    category: pick(['category', 'categoryname']),
    account: pick(['account', 'accountname', 'wallet', 'sourceaccount']),
    destinationAccount: pick(['destinationaccount', 'toaccount', 'destaccount', 'destination']),
    paymentMethod: pick(['paymentmethod', 'method', 'mode']),
    date: pick(['date', 'transactiondate', 'txndate']),
    description: pick(['description', 'notes', 'note', 'remarks']),
    tags: pick(['tags', 'tag', 'labels'])
  };
}

const previewCsv = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new BadRequestError('Please upload a CSV file');
  }

  const { headers, rows } = await parseCsvBuffer(req.file.buffer);
  if (headers.length === 0 || rows.length === 0) {
    throw new BadRequestError('The uploaded CSV file is empty or has no data rows');
  }
  if (rows.length > 1000) {
    throw new BadRequestError('Maximum 1,000 rows per CSV import');
  }

  let customMapping = null;
  if (req.body.mapping) {
    try {
      customMapping = typeof req.body.mapping === 'string' ? JSON.parse(req.body.mapping) : req.body.mapping;
    } catch {
      throw new BadRequestError('Invalid column mapping JSON');
    }
  }

  const mapping = customMapping || autoDetectMapping(headers);
  const validation = await validateCsvRows(req.userId, rows, mapping, req.body.defaultAccountId || null);

  return sendSuccess(res, {
    fileName: req.file.originalname,
    headers,
    expectedFields: CSV_TEMPLATE_HEADERS.map((h) => h.key),
    mapping,
    preview: validation
  }, 'CSV validated for preview');
});

const confirmCsvImport = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new BadRequestError('Please upload the CSV file to confirm import');
  }

  const { headers, rows } = await parseCsvBuffer(req.file.buffer);
  if (rows.length === 0) {
    throw new BadRequestError('No rows found to import');
  }
  if (rows.length > 1000) {
    throw new BadRequestError('Maximum 1,000 rows per CSV import');
  }

  let mapping = autoDetectMapping(headers);
  if (req.body.mapping) {
    try {
      mapping = typeof req.body.mapping === 'string' ? JSON.parse(req.body.mapping) : req.body.mapping;
    } catch {
      throw new BadRequestError('Invalid column mapping JSON');
    }
  }

  const validation = await validateCsvRows(req.userId, rows, mapping, req.body.defaultAccountId || null);
  const result = await commitCsvImport(req.userId, validation.rows);

  return sendSuccess(res, {
    totalRows: validation.totalRows,
    duplicateCount: validation.duplicateCount,
    ...result
  }, `Imported ${result.importedCount} transaction(s), skipped ${result.failedCount} row(s)`, 201);
});

module.exports = {
  downloadTemplate,
  previewCsv,
  confirmCsvImport
};
