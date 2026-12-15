const escapeCsvValue = (val) => {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toCsv = (headers, rows) => {
  const headerLine = headers.map((h) => escapeCsvValue(h.label)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeCsvValue(typeof h.value === 'function' ? h.value(row) : row[h.key])).join(',')
  );
  return [headerLine, ...dataLines].join('\r\n');
};

module.exports = { toCsv };
