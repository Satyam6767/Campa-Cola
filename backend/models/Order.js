const mongoose = require("mongoose");
const orderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required:true, index:true },
  items: [{
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required:true },
    quantity: {type:Number,min:1,required:true,validate:Number.isSafeInteger},
    price: {type:Number,min:0},
    title: String
  }],
  totalAmount: {type:Number,min:0,required:true},
  contact: String,
  address: String,
  status: {type:String,enum:["Pending","Processing","Shipped","Delivered","Cancelled","Confirmed","Out for Delivery"],default:"Pending"},
  paymentMode: String,
  // Only new orders reserve inventory. Existing orders remain untouched.
  inventoryManaged: {type:Boolean,default:false},
  stockReserved: {type:Boolean,default:false},
  checkoutKey: String,
}, { timestamps: true });
orderSchema.index({userId:1,checkoutKey:1},{unique:true,partialFilterExpression:{checkoutKey:{$type:"string"}}});
module.exports = mongoose.model("Order", orderSchema);
