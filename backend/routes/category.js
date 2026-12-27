const express=require("express");
const Category=require("../models/Category");
const Product=require("../models/Product");
const auth=require("../middleware/auth");
const transaction=require("../utils/transaction");
const {id,string,fail}=require("../utils/validation");
const router=express.Router(), admin=auth(["admin"]);
function fields(body={},partial=false) {
  const result={};
  if(!partial || body.name!==undefined) result.name=string(body.name,"category name",{max:200});
  if(body.image!==undefined) result.image=string(body.image,"image",{required:false,max:2000});
  return result;
}
router.post("/",admin,async(req,res)=>{
  const category=await Category.create(fields(req.body));
  res.status(201).json({msg:"Category added",category});
});
router.get("/",async(req,res)=>res.json(await Category.find().lean()));
router.put("/:id",admin,async(req,res)=>{
  const categoryId=id(req.params.id,"category"), changes=fields(req.body,true);
  const category=await transaction(async session=>{
    const old=await Category.findById(categoryId).session(session);
    if(!old) fail(404,"Category not found");
    if(changes.name && old.name!==changes.name) await Product.updateMany({category:old.name},{$set:{category:changes.name}},{session});
    Object.assign(old,changes); await old.save({session}); return old;
  });
  res.json({msg:"Category updated",category});
});
router.delete("/:id",admin,async(req,res)=>{
  const categoryId=id(req.params.id,"category");
  await transaction(async session=>{
    const category=await Category.findById(categoryId).session(session);
    if(!category) fail(404,"Category not found");
    if(await Product.exists({category:category.name,archived:{$ne:true}}).session(session)) fail(409,"Category is assigned to products. Reassign those products first.");
    await Category.deleteOne({_id:categoryId},{session});
  });
  res.json({msg:"Category deleted"});
});
module.exports=router;
