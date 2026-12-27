const jwt = require("jsonwebtoken");
const User = require("../models/User");
const mongoose = require("mongoose");
module.exports = (roles = []) => {
  const allowed = Array.isArray(roles) ? roles : [roles];
  return async (req, res, next) => {
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || "");
    if (!match) return res.status(401).json({ msg: "Access denied, no token" });
    let decoded;
    try {
      decoded = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ["HS256"] });
      if (!mongoose.isObjectIdOrHexString(decoded.id) || !["admin", "user"].includes(decoded.role)) throw Error("Invalid claims");
    } catch {
      return res.status(401).json({ msg: "Invalid or expired token" });
    }
    try {
      const user = await User.findById(decoded.id).select("name email role +tokenVersion").lean();
      if (!user || user.role !== decoded.role || (user.tokenVersion || 0) !== (decoded.ver || 0)) return res.status(401).json({ msg: "Session expired, please log in again" });
      if (allowed.length && !allowed.includes(user.role)) return res.status(403).json({ msg: "Unauthorized Access" });
      req.user = { id: String(user._id), role: user.role, name: user.name, email: user.email };
      next();
    } catch (error) { next(error); }
  };
};
