import { readSheet } from 'read-excel-file/browser';

export const MAX_PRODUCT_IMPORT_ROWS = 200;

const FIELD_BY_HEADER = {
  name: 'name',
  productname: 'name',
  category: 'category',
  barcode: 'barcode',
  sku: 'barcode',
  mrp: 'mrp',
  purchaseprice: 'purchasePrice',
  sellingprice: 'sellingPrice',
  gstrate: 'gstRate',
  expirydate: 'expiryDate',
  supplier: 'supplier',
  stock: 'stock',
  unit: 'unit',
  lowstockthreshold: 'lowStockThreshold',
};

const REQUIRED_FIELDS = ['name', 'purchasePrice', 'sellingPrice'];
const ALLOWED_UNITS = ['pcs', 'kg', 'g', 'litre', 'ml', 'packet', 'box', 'dozen', 'meter'];
const TEMPLATE_HEADERS = [
  'name',
  'category',
  'barcode',
  'purchasePrice',
  'sellingPrice',
  'mrp',
  'gstRate',
  'expiryDate',
  'supplier',
  'stock',
  'unit',
  'lowStockThreshold',
];

const normalizeHeader = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');

const cellText = (value) => (value === undefined || value === null ? '' : String(value).trim());

const isEmptyRow = (row) => row.every((value) => cellText(value) === '');

const parseNumber = (value, label, errors, { required = false, fallback = null, max = Infinity } = {}) => {
  if (cellText(value) === '') {
    if (required) errors.push(`${label} is required.`);
    return fallback;
  }

  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > max) {
    errors.push(
      max === Infinity
        ? `${label} must be a valid non-negative number.`
        : `${label} must be between 0 and ${max}.`
    );
    return fallback;
  }

  return parsed;
};

const parseExpiryDate = (value, errors) => {
  if (cellText(value) === '') return null;

  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) {
      errors.push('Expiry date must be a valid date.');
      return null;
    }
    return value.toISOString().slice(0, 10);
  }

  const dateText = cellText(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    errors.push('Expiry date must use YYYY-MM-DD format (or be an Excel date cell).');
    return null;
  }

  const dateTime = Date.parse(`${dateText}T00:00:00Z`);
  if (!Number.isFinite(dateTime) || new Date(dateTime).toISOString().slice(0, 10) !== dateText) {
    errors.push('Expiry date must be a valid calendar date.');
    return null;
  }

  return dateText;
};

const parseCsvRows = (text) => {
  const rows = [];
  let row = [];
  let field = '';
  let insideQuotes = false;
  const csvText = text.replace(/^\uFEFF/, '');

  for (let index = 0; index < csvText.length; index += 1) {
    const character = csvText[index];
    if (insideQuotes) {
      if (character === '"' && csvText[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        insideQuotes = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      insideQuotes = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\r' || character === '\n') {
      if (character === '\r' && csvText[index + 1] === '\n') index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (insideQuotes) throw new Error('The CSV file contains an unclosed quoted field.');
  row.push(field);
  if (row.some((value) => value !== '') || rows.length === 0) rows.push(row);
  return rows;
};

const validateProductRow = (cells, columns, rowNumber) => {
  const getValue = (field) => {
    const columnIndex = columns[field];
    return columnIndex === undefined ? '' : cells[columnIndex];
  };
  const errors = [];
  const name = cellText(getValue('name'));
  const purchasePrice = parseNumber(getValue('purchasePrice'), 'Purchase price', errors, {
    required: true,
  });
  const sellingPrice = parseNumber(getValue('sellingPrice'), 'Selling price', errors, {
    required: true,
  });
  const mrp = parseNumber(getValue('mrp'), 'MRP', errors);
  const gstRate = parseNumber(getValue('gstRate'), 'GST rate', errors, { fallback: 0, max: 100 });
  const stock = parseNumber(getValue('stock'), 'Stock', errors, { fallback: 0 });
  const lowStockThreshold = parseNumber(getValue('lowStockThreshold'), 'Low-stock threshold', errors, {
    fallback: 5,
  });
  const expiryDate = parseExpiryDate(getValue('expiryDate'), errors);
  const unitText = cellText(getValue('unit')).toLowerCase();
  const unit = unitText || 'pcs';
  const supplier = cellText(getValue('supplier'));

  if (!name) errors.push('Product name is required.');
  if (name.length > 120) errors.push('Product name must be 120 characters or fewer.');
  if (!ALLOWED_UNITS.includes(unit)) {
    errors.push(`Unit must be one of: ${ALLOWED_UNITS.join(', ')}.`);
  }
  if (supplier.length > 120) errors.push('Supplier must be 120 characters or fewer.');

  return {
    rowNumber,
    product: {
      name,
      category: cellText(getValue('category')) || 'General',
      barcode: cellText(getValue('barcode')),
      purchasePrice,
      sellingPrice,
      mrp,
      gstRate,
      expiryDate,
      supplier,
      stock,
      unit,
      lowStockThreshold,
    },
    errors,
  };
};

export const parseProductImportFile = async (file) => {
  const fileName = String(file?.name || '').toLowerCase();
  if (!fileName.endsWith('.csv') && !fileName.endsWith('.xlsx')) {
    throw new Error('Choose a CSV or .xlsx file.');
  }

  const rows = fileName.endsWith('.csv') ? parseCsvRows(await file.text()) : await readSheet(file);
  if (rows.length === 0) throw new Error('The selected file is empty.');

  const columns = {};
  rows[0].forEach((header, index) => {
    const normalized = normalizeHeader(header);
    const field = Object.prototype.hasOwnProperty.call(FIELD_BY_HEADER, normalized)
      ? FIELD_BY_HEADER[normalized]
      : null;
    if (!field) return;
    if (columns[field] !== undefined) {
      throw new Error(`The file contains duplicate columns for "${field}".`);
    }
    columns[field] = index;
  });

  const missingFields = REQUIRED_FIELDS.filter((field) => columns[field] === undefined);
  if (missingFields.length > 0) {
    throw new Error(`Missing required columns: ${missingFields.join(', ')}.`);
  }

  const dataRows = rows
    .slice(1)
    .map((cells, index) => ({ cells, rowNumber: index + 2 }))
    .filter(({ cells }) => !isEmptyRow(cells));

  if (dataRows.length === 0) throw new Error('The file has no product rows.');
  if (dataRows.length > MAX_PRODUCT_IMPORT_ROWS) {
    throw new Error(`Import up to ${MAX_PRODUCT_IMPORT_ROWS} products per file.`);
  }

  return dataRows.map(({ cells, rowNumber }) => validateProductRow(cells, columns, rowNumber));
};

export const createProductImportTemplate = () => `\uFEFF${TEMPLATE_HEADERS.join(',')}\r\n`;
