require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const passport = require("./passport");
const authRoute = require("./routes/auth");
const { HttpError } = require("./utils/validation");
const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_PROXY_HOPS) app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
const origins = (process.env.CORS_ORIGINS || "http://localhost:5173,https://www.jankienterprisespupri.com,https://jankienterprisespupri.com").split(",").map(s=>s.trim()).filter(Boolean);
app.use(cors({origin:origins,credentials:true}));
app.use((req,res,next)=>{
  res.set("X-Content-Type-Options","nosniff");
  res.set("Referrer-Policy","no-referrer");
  res.set("X-Frame-Options","DENY");
  if (req.path.startsWith("/api/auth") || req.path.startsWith("/auth")) res.set("Cache-Control","no-store");
  next();
});
app.use(express.json({limit:"1mb"}));
app.use(passport.initialize());
app.use("/api/auth",authRoute);
app.use("/auth",authRoute.googleRouter);
for (const [path,file] of Object.entries({products:"product",orders:"order",categories:"category",billing:"billing","admin/dashboard":"dashboard",cart:"cart",customers:"customer"})) app.use("/api/"+path,require("./routes/"+file));
app.get("/",(req,res)=>res.send("CampaCola Backend Running"));
app.use((req,res)=>res.status(404).json({error:"Route not found"}));
app.use((err,req,res,next)=>{
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({error:err.message,msg:err.message});
  if (err.code===11000) return res.status(409).json({error:"A record with these details already exists",msg:"A record with these details already exists"});
  if (["ValidationError","CastError"].includes(err.name)) return res.status(400).json({error:"Invalid request data"});
  if (err.status===400 || err.status===413) return res.status(err.status).json({error:"Invalid or oversized request"});
  console.error("Request failed:",err.name,err.code || "");
  res.status(500).json({error:"Internal server error"});
});
async function start() {
  if (!process.env.MONGO_URL || !process.env.JWT_SECRET) throw Error("MONGO_URL and JWT_SECRET are required");
  if (process.env.NODE_ENV==="production" && (Buffer.byteLength(process.env.JWT_SECRET)<32 || process.env.JWT_SECRET.startsWith("REPLACE_"))) throw Error("Use a strong random JWT_SECRET of at least 32 bytes in production");
  await mongoose.connect(process.env.MONGO_URL);
  // Ensure model indexes before accepting writes (including invoice and checkout uniqueness).
  await Promise.all(Object.values(mongoose.models).map(model=>model.init()));
  console.log("MongoDB Connected");
  const PORT = process.env.PORT || 5000;
  return app.listen(PORT,()=>console.log(`Server running on PORT ${PORT}`));
}
if (require.main===module) start().catch(err=>{console.error("Startup failed:",err.name,err.message);process.exitCode=1; mongoose.disconnect().catch(()=>{});});
module.exports = {app,start};
