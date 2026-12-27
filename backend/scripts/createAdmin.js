require("dotenv").config();
const mongoose=require("mongoose");
const bcrypt=require("bcryptjs");
const User=require("../models/User");
async function run() {
  const name=process.env.ADMIN_NAME?.trim(), email=process.env.ADMIN_EMAIL?.trim().toLowerCase(), password=process.env.ADMIN_PASSWORD;
  if(!process.env.MONGO_URL || !name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length<12 || Buffer.byteLength(password)>72)
    throw Error("Set MONGO_URL, ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD (12–72 bytes) in the environment");
  await mongoose.connect(process.env.MONGO_URL);
  await User.init();
  if(await User.exists({email})) throw Error("An account already exists with this email; no changes made");
  await User.create({name,email,password:await bcrypt.hash(password,12),role:"admin",authProvider:"password"});
  console.log("Admin created successfully. Remove ADMIN_PASSWORD from the environment.");
}
run().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>mongoose.disconnect());
