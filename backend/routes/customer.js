const express=require("express");
const auth=require("../middleware/auth");
const Customer=require("../models/Customer");
const Bill=require("../models/Bill");
const {id,string,searchText,pagination,fail}=require("../utils/validation");
const router=express.Router(), admin=auth(["admin"]);
const customerFields=(body={})=>({
  name:string(body.name,"name",{max:200}),
  phone:string(body.phone,"phone",{max:30}),
  address:string(body.address,"address",{required:false,max:1000})
});
const emptyStats={totalBills:0,totalSpent:0,pendingAmount:0,lastPurchase:null};
async function withStats(customers) {
  if(!customers.length) return customers;
  const rows=await Bill.aggregate([
    {$match:{customerMobile:{$in:customers.map(c=>c.phone)}}},
    {$group:{_id:"$customerMobile",totalBills:{$sum:1},totalSpent:{$sum:"$totalAmount"},pendingAmount:{$sum:{$ifNull:["$pendingAmount",0]}},lastPurchase:{$max:"$createdAt"}}}
  ]);
  const map=new Map(rows.map(({_id,...stats})=>[_id,stats]));
  return customers.map(c=>({...c,...emptyStats,...map.get(c.phone)}));
}
router.post("/",admin,async(req,res)=>{
  const fields=customerFields(req.body);
  if(await Customer.exists({phone:fields.phone})) fail(409,"Customer with this phone already exists");
  const customer=await Customer.create(fields);
  res.status(201).json({message:"Customer added successfully",customer});
});
router.get("/search",admin,async(req,res)=>{
  const search=searchText(req.query.q);
  if(!search) return res.json([]);
  res.json(await Customer.find({$or:["name","phone"].map(field=>({[field]:{$regex:search,$options:"i"}}))}).limit(10).lean());
});
router.get("/",admin,async(req,res)=>{
  const {page,limit}=pagination(req.query);
  const search=searchText(req.query.search), query={};
  if(search) query.$or=["name","phone"].map(field=>({[field]:{$regex:search,$options:"i"}}));
  const [total,customers]=await Promise.all([Customer.countDocuments(query),Customer.find(query).sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean()]);
  res.json({customers:await withStats(customers),total,page,totalPages:Math.ceil(total/limit)});
});
router.get("/:id/bills",admin,async(req,res)=>{
  const customer=await Customer.findById(id(req.params.id,"customer")).lean();
  if(!customer) fail(404,"Customer not found");
  const bills=await Bill.find({customerMobile:customer.phone}).sort({createdAt:-1,_id:-1}).lean();
  const stats={totalBills:bills.length,totalSpent:bills.reduce((sum,b)=>sum+Number(b.totalAmount||0),0),pendingAmount:bills.reduce((sum,b)=>sum+Number(b.pendingAmount||0),0),lastPurchase:bills[0]?.createdAt||null};
  res.json({customer:{...customer,...stats},bills,...stats});
});
router.get("/:id",admin,async(req,res)=>{
  const customer=await Customer.findById(id(req.params.id,"customer")).lean();
  if(!customer) fail(404,"Customer not found");
  res.json((await withStats([customer]))[0]);
});
router.put("/:id",admin,async(req,res)=>{
  const customerId=id(req.params.id,"customer"), fields=customerFields(req.body);
  const old=await Customer.findById(customerId).lean();
  if(!old) fail(404,"Customer not found");
  // Bills are linked by phone. Do not detach past bills or rewrite existing invoices.
  if(old.phone!==fields.phone && await Bill.exists({customerMobile:old.phone})) fail(409,"Cannot change the phone of a customer with existing bills");
  const customer=await Customer.findByIdAndUpdate(customerId,{$set:fields},{new:true,runValidators:true});
  if(!customer) fail(404,"Customer not found");
  res.json({message:"Customer updated",customer});
});
router.delete("/:id",admin,async(req,res)=>{
  const customer=await Customer.findByIdAndDelete(id(req.params.id,"customer"));
  if(!customer) fail(404,"Customer not found");
  res.json({message:"Customer deleted"});
});
module.exports=router;
