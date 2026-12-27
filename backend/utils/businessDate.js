const OFFSET = 330 * 60 * 1000;
const shifted = date => new Date(date.getTime() + OFFSET);
const indiaParts = (date = new Date()) => {
  const d = shifted(date);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
};
const istDate = (year, month, day = 1) => new Date(Date.UTC(year, month - 1, day) - OFFSET);
const indiaDay = (date = new Date()) => {
  const {year,month,day} = indiaParts(date);
  return istDate(year,month,day);
};
const key = date => shifted(date).toISOString().slice(0,10);
const financialYear = date => { const {year,month} = indiaParts(date); return month >= 4 ? year : year - 1; };
const invoicePrefix = year => {
  let index = year - 2026 + 1, out = "";
  while(index > 0) { index--; out = String.fromCharCode(65 + index % 26) + out; index = Math.floor(index / 26); }
  return out;
};
module.exports = { indiaParts, istDate, indiaDay, key, financialYear, invoicePrefix };
