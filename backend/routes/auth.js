const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const passport = require("passport");
const crypto = require("node:crypto");
const User = require("../models/User");
const auth = require("../middleware/auth");
const rateLimit = require("../middleware/rateLimit");
const { fail, string, escapeRegex } = require("../utils/validation");
const router = express.Router();
const googleRouter = express.Router();
const loginLimit = rateLimit({limit:20});
const registerLimit = rateLimit({limit:10});
const resetLimit = rateLimit({limit:8});
const frontend = () => (process.env.FRONTEND_URL || "https://www.jankienterprisespupri.com").replace(/\/$/,"");
const emailValue = value => {
  const email = string(value,"email",{max:254}).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,"Invalid email");
  return email;
};
const emailQuery = email => ({email: {$regex:`^${escapeRegex(email)}$`, $options:"i"}});
const tokenFor = user => jwt.sign({id:user._id,role:user.role,name:user.name,email:user.email,ver:user.tokenVersion||0},process.env.JWT_SECRET,{algorithm:"HS256",expiresIn:"7d"});
router.post("/register",registerLimit,async(req,res)=>{
  const name = string(req.body?.name,"name",{max:200});
  const email = emailValue(req.body?.email);
  const password = req.body?.password;
  if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72 || password==="google_oauth_login") fail(400,"Password must be at least 8 characters and at most 72 bytes");
  const phone = string(req.body?.phone,"phone",{required:false,max:30});
  const address = string(req.body?.address,"address",{required:false,max:1000});
  if (await User.exists(emailQuery(email))) fail(409,"Email already registered");
  await User.create({name,email,password:await bcrypt.hash(password,12),phone,address,role:"user",authProvider:"password"});
  res.status(201).json({msg:"User registered successfully"});
});
router.post("/login",loginLimit,async(req,res)=>{
  const email = emailValue(req.body?.email);
  const password = req.body?.password;
  if (typeof password !== "string" || !password || Buffer.byteLength(password)>72) fail(400,"Invalid credentials");
  const users = await User.find(emailQuery(email)).select("+password +tokenVersion").limit(2);
  const user = users.length===1 ? users[0] : null;
  // Legacy Google-only accounts were assigned a fixed password. Never accept it.
  const legacyGooglePassword = "google_oauth_login";
  if (!user || !user.password || user.authProvider==="google" || password===legacyGooglePassword ||
      !["admin","user"].includes(user.role) || !(await bcrypt.compare(password,user.password))) {
    return res.status(401).json({msg:"Invalid credentials"});
  }
  res.json({msg:"Login successful",token:tokenFor(user),role:user.role,name:user.name});
});
// Optional email recovery. Never disclose whether an email address belongs to an account.
const resetHash = token => crypto.createHash("sha256").update(token).digest("hex");
router.post("/forgot-password",resetLimit,async(req,res)=>{
  if(!process.env.RESEND_API_KEY || !process.env.RESET_FROM_EMAIL) fail(503,"Password recovery is not configured. Please contact support.");
  const email=emailValue(req.body?.email);
  const users=await User.find(emailQuery(email)).select("+resetTokenHash").limit(2);
  const user=users.length===1?users[0]:null;
  if(user && user.authProvider!=="google") {
    const token=crypto.randomBytes(32).toString("hex");
    const hash=resetHash(token);
    await User.updateOne({_id:user._id},{$set:{resetTokenHash:hash,resetTokenExpires:new Date(Date.now()+15*60*1000)}});
    try {
      const link=`${frontend()}/login#reset=${token}`;
      const delivery=await fetch("https://api.resend.com/emails",{
        method:"POST",headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,"Content-Type":"application/json"},
        body:JSON.stringify({from:process.env.RESET_FROM_EMAIL,to:[user.email],subject:"Janki Enterprises password reset",text:`Reset your password: ${link}\nThis link expires in 15 minutes. Ignore this email if you did not request it.`}),
        signal:AbortSignal.timeout(10000)
      });
      if(!delivery.ok)throw Error("Email delivery failed");
    }catch{
      // Only clear this request's token, never a more recent reset request.
      await User.updateOne({_id:user._id,resetTokenHash:hash},{$unset:{resetTokenHash:1,resetTokenExpires:1}});
      console.error("Password reset delivery failed");
    }
  }
  res.json({msg:"If the account is eligible, a reset link will be sent."});
});
router.post("/reset-password",resetLimit,async(req,res)=>{
  const token=req.body?.token, password=req.body?.password;
  if(typeof token!=="string" || !/^[a-f0-9]{64}$/.test(token)) fail(400,"Invalid or expired reset link");
  if(typeof password!=="string" || password.length<8 || Buffer.byteLength(password)>72 || password==="google_oauth_login") fail(400,"Choose a password of at least 8 characters and at most 72 bytes");
  const hashed=await bcrypt.hash(password,12);
  const result=await User.updateOne({resetTokenHash:resetHash(token),resetTokenExpires:{$gt:new Date()},authProvider:{$ne:"google"}},
    {$set:{password:hashed,authProvider:"password"},$unset:{resetTokenHash:1,resetTokenExpires:1},$inc:{tokenVersion:1}});
  if(!result.matchedCount) fail(400,"Invalid or expired reset link");
  res.json({msg:"Password updated successfully. Please log in."});
});
router.get("/me",auth(),async(req,res)=>{
  const user = await User.findById(req.user.id).select("name email phone address role").lean();
  if (!user) fail(404,"User not found");
  res.json(user);
});
const cookieName = "janki_oauth_state";
const cookieOptions = () => ({httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:10*60*1000});
const googleEnabled = (req,res,next) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return res.redirect(`${frontend()}/login?oauth=unavailable`);
  next();
};
googleRouter.get("/google",googleEnabled,loginLimit,(req,res,next)=>{
  const state = crypto.randomBytes(32).toString("hex");
  res.cookie(cookieName,state,cookieOptions());
  passport.authenticate("google",{scope:["profile","email"],session:false,state})(req,res,next);
});
googleRouter.get("/google/callback",googleEnabled,(req,res,next)=>{
  const stored = (req.headers.cookie||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(cookieName+"="))?.slice(cookieName.length+1);
  const state = req.query.state;
  const {maxAge,...options} = cookieOptions();
  res.clearCookie(cookieName,options);
  if (typeof state!=="string" || !/^[a-f0-9]{64}$/.test(state) || !stored || !/^[a-f0-9]{64}$/.test(stored) ||
      !crypto.timingSafeEqual(Buffer.from(state),Buffer.from(stored))) return res.redirect(`${frontend()}/login?oauth=failed`);
  passport.authenticate("google",{session:false},(err,user)=>{
    if (err || !user) return res.redirect(`${frontend()}/login?oauth=failed`);
    // Fragment prevents bearer token from appearing in server/proxy query logs.
    res.set("Cache-Control","no-store");
    res.redirect(`${frontend()}/login-success#token=${encodeURIComponent(tokenFor(user))}`);
  })(req,res,next);
});
router.use(googleRouter);
module.exports = router;
module.exports.googleRouter = googleRouter;
