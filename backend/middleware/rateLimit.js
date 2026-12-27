// Per-process limiter. For multiple backend instances use a shared Redis/gateway limiter.
module.exports = ({ limit = 20, windowMs = 15 * 60 * 1000 } = {}) => {
  const entries = new Map();
  return (req, res, next) => {
    const now = Date.now();
    // Bound memory and discard expired keys.
    if (entries.size >= 10000) {
      for (const [key, entry] of entries) if (entry.end <= now) entries.delete(key);
      if (entries.size >= 10000 && !entries.has(req.ip)) return res.status(429).json({msg:"Too many requests. Try again later."});
    }
    let entry = entries.get(req.ip);
    if (!entry || entry.end <= now) { entry = { count:0, end:now+windowMs }; entries.set(req.ip,entry); }
    if (++entry.count > limit) {
      res.set("Retry-After", String(Math.ceil((entry.end-now)/1000)));
      return res.status(429).json({msg:"Too many requests. Try again later."});
    }
    next();
  };
};
