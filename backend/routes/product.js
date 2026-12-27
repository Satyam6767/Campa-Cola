const express = require("express");
const Product = require("../models/Product");
const auth = require("../middleware/auth");
const {id,string,number,money,fail} = require("../utils/validation");
const {active} = require("../utils/inventory");
const router=express.Router();
const admin=auth(["admin"]);
function fields(body={},partial=false) {
  const out={};
  if(!partial || body.title!==undefined) out.title=string(body.title,"title",{max:200});
  if(!partial || body.price!==undefined) out.price=money(body.price,"price")/100;
  if(!partial || body.stock!==undefined) out.stock=number(body.stock??0,"stock",{integer:true,max:100000000});
  for(const field of ["description","image","category"]) {
    if(body[field]!==undefined) out[field]=string(body[field],field,{required:false,max:field==="description"?5000:2000});
  }
  if (out.image && !/^https?:\/\//i.test(out.image) && !/^\/(?!\/)/.test(out.image)) fail(400,"Image must be an HTTP(S) URL or a local path");
  return out;
}
router.post("/",admin,async(req,res)=>{
  const product=await Product.create(fields(req.body));
  res.status(201).json({msg:"Product added successfully",product});
});
router.get("/",async(req,res)=>{
  let query=Product.find(active);
  if(req.query.limit!==undefined) query=query.limit(number(req.query.limit,"limit",{min:1,max:1000,integer:true}));
  res.json(await query.lean());
});
router.get("/:id",async(req,res)=>{
  const product=await Product.findOne({_id:id(req.params.id,"product"),...active}).lean();
  if(!product) fail(404,"Product not found");
  res.json(product);
});
router.put("/:id",admin,async(req,res)=>{
  const product=await Product.findOneAndUpdate({_id:id(req.params.id,"product"),...active},{$set:fields(req.body,true)},{new:true,runValidators:true});
  if(!product) fail(404,"Product not found");
  res.json({msg:"Product updated",product});
});
// Archive, instead of physically deleting, so existing invoices and orders keep their product references.
router.delete("/:id",admin,async(req,res)=>{
  const product=await Product.findOneAndUpdate({_id:id(req.params.id,"product"),...active},{$set:{archived:true}},{new:true});
  if(!product) fail(404,"Product not found");
  res.json({msg:"Product deleted"});
});
module.exports=router;
