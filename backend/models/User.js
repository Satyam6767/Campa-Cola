const mongoose = require("mongoose");
const userSchema = new mongoose.Schema({
  name: {type:String,required:true,trim:true},
  // Normalize at the route boundary, to avoid silently changing stored legacy addresses.
  email: { type: String, unique: true, required:true, trim:true },
  password: {type:String,select:false},
  address: String,
  phone: String,
  role: { type: String, enum: ["user", "admin"], default:"user", required:true },
  tokenVersion: {type:Number,default:0,select:false},
  resetTokenHash: {type:String,select:false},
  resetTokenExpires: {type:Date,select:false},
  cartRevision: {type:Number, default:0, select:false},
  googleId: {type:String,select:false,unique:true,sparse:true},
  authProvider: {type:String,enum:["password","google"],default:"password"},
});
module.exports = mongoose.model("User", userSchema);
