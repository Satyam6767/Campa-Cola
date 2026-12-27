const mongoose = require("mongoose");

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const id = (value, label = "ID") => {
  const raw = typeof value === "object" && value !== null ? value._id : value;
  if (typeof raw !== "string" && !(raw instanceof mongoose.Types.ObjectId)) fail(400, `Invalid ${label}`);
  if (!mongoose.isObjectIdOrHexString(raw)) fail(400, `Invalid ${label}`);
  return String(raw);
};
const string = (value, label, { required = true, max = 500 } = {}) => {
  if (value === undefined || value === null) {
    if (required) fail(400, `${label} is required`);
    return "";
  }
  if (typeof value !== "string") fail(400, `Invalid ${label}`);
  const result = value.trim();
  if ((required && !result) || result.length > max) fail(400, `Invalid ${label}`);
  return result;
};
const number = (value, label, { min = 0, integer = false, max = 1e10 } = {}) => {
  if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") fail(400, `Invalid ${label}`);
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max || (integer && !Number.isSafeInteger(result))) fail(400, `Invalid ${label}`);
  return result;
};
const money = (value, label = "Amount") => {
  const n = number(value, label);
  const paise = Math.round(n * 100);
  if (Math.abs(n * 100 - paise) > 0.00001) fail(400, `${label} must have at most two decimal places`);
  return paise;
};
const quantity = value => number(value, "quantity", { min: 1, max: 1000000, integer: true });
const list = value => {
  if (!Array.isArray(value) || !value.length || value.length > 1000) fail(400, "Invalid items");
  return value;
};
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const searchText = value => escapeRegex(string(value, "search", {required:false,max:100}));
const pagination = (query, fallback=10) => {
  const page = query.page === undefined ? 1 : number(query.page, "page", {min:1, integer:true, max:1000000});
  const limit = query.limit === undefined ? fallback : number(query.limit,"limit",{min:1,integer:true,max:1000});
  return { page, limit };
};
module.exports = { HttpError, fail, id, string, number, money, quantity, list, escapeRegex, searchText, pagination };
