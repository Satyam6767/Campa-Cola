const mongoose = require("mongoose");
const productSchema = new mongoose.Schema({
  title: { type: String, required: true, trim:true },
  price: { type: Number, required: true, min:0 },
  description: String,
  image: String,
  category: String,
  stock: { type: Number, default: 0, min:0, validate:Number.isSafeInteger },
  archived: {type:Boolean,default:false}
}, { timestamps: true });
module.exports = mongoose.model("Product", productSchema);
