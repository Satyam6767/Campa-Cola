const express = require("express");
const auth = require("../middleware/auth");
const Bill = require("../models/Bill");
const Counter = require("../models/Counter");
const transaction = require("../utils/transaction");
const { adjustInventory, attachProducts } = require("../utils/inventory");
const { fail, id, string, money, quantity, list, searchText, pagination } = require("../utils/validation");
const {financialYear,invoicePrefix,indiaDay,istDate} = require("../utils/businessDate");
const router = express.Router();
const admin = auth(["admin"]);

function validateBill(body={}) {
  const customerName = string(body.customerName,"customer name",{max:200});
  const customerMobile = string(body.customerMobile,"customer mobile",{required:false,max:30});
  const customerAddress = string(body.customerAddress,"customer address",{max:1000});
  const paymentMode = body.paymentMode ?? "Cash";
  if (!["Cash","Card","UPI"].includes(paymentMode)) fail(400,"Invalid payment mode");
  let totalPaise = 0;
  const items = list(body.items).map(item=>{
    const productId = id(item?.productId,"product");
    const qty = quantity(item?.quantity);
    const pricePaise = money(item?.price,"price");
    totalPaise += pricePaise * qty;
    if (!Number.isSafeInteger(totalPaise) || totalPaise > 1e12) fail(400,"Bill total is too large");
    return {productId,quantity:qty,price:pricePaise/100};
  });
  const paid = money(body.paidAmount ?? 0,"paid amount");
  if (paid > totalPaise) fail(400,"Paid amount cannot exceed total amount");
  const pending = totalPaise - paid;
  return { customerName,customerMobile,customerAddress,items,paymentMode,
    totalAmount:totalPaise/100, paidAmount:paid/100,pendingAmount:pending/100,
    paymentStatus:pending===0?"Paid":paid===0?"Unpaid":"Partial" };
}
// Preserve the existing financial-year letter and minimum five-digit invoice number.
// Seed/repair the sequence using the greatest existing suffix, not number of records.
async function nextInvoice(session, date = new Date()) {
  const year = financialYear(date);
  const prefix = invoicePrefix(year);
  if (!prefix) fail(400,"Invalid financial year setup");
  const counterName = `invoice-${year}`;
  const [existing] = await Bill.aggregate([
    {$match:{invoiceNumber:{$regex:`^${prefix}[0-9]+$`}}},
    {$project:{suffix:{$convert:{input:{$substrBytes:["$invoiceNumber",prefix.length,{$subtract:[{$strLenBytes:"$invoiceNumber"},prefix.length]}]},to:"long",onError:0,onNull:0}}}},
    {$group:{_id:null,max:{$max:"$suffix"}}}
  ]).session(session);
  const legacyCount=await Bill.countDocuments({createdAt:{$gte:istDate(year,4),$lt:istDate(year+1,4)}}).session(session);
  await Counter.updateOne({name:counterName},{$max:{seq:Math.max(Number(existing?.max || 0),legacyCount)}},{upsert:true,session});
  const counter = await Counter.findOneAndUpdate({name:counterName},{$inc:{seq:1}},{new:true,session});
  return prefix+String(counter.seq).padStart(5,"0");
}
router.post("/create",admin,async(req,res)=>{
  const fields = validateBill(req.body);
  const bill = await transaction(async session=>{
    await adjustInventory([],fields.items,session);
    const invoiceNumber = await nextInvoice(session);
    const [created] = await Bill.create([{...fields,invoiceNumber}],{session});
    return created;
  },{retryDuplicate:true});
  res.status(201).json({message:"Bill created successfully",bill});
});
router.get("/all",admin,async(req,res)=>{
  const {page,limit} = pagination(req.query);
  const search = searchText(req.query.search);
  const query = {};
  if (search) query.$or = ["customerName","customerMobile","invoiceNumber"].map(field=>({[field]:{$regex:search,$options:"i"}}));
  const payment = req.query.payment || "all";
  if (!["all","Paid","Unpaid","Partial"].includes(payment)) fail(400,"Invalid payment filter");
  if (payment==="Paid") query.pendingAmount=0;
  if (payment==="Unpaid") Object.assign(query,{paidAmount:0,pendingAmount:{$gt:0}});
  if (payment==="Partial") Object.assign(query,{paidAmount:{$gt:0},pendingAmount:{$gt:0}});
  const date = req.query.date || "all";
  if (!["all","today","7days","30days"].includes(date)) fail(400,"Invalid date filter");
  if (date!=="all") {
    const today = indiaDay();
    const days = date==="today"?0:date==="7days"?6:29;
    query.createdAt={$gte:new Date(today.getTime()-days*86400000),$lt:new Date(today.getTime()+86400000)};
  }
  const [total,bills] = await Promise.all([
    Bill.countDocuments(query),
    Bill.find(query).sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean()
  ]);
  res.json({bills,total,page,totalPages:Math.ceil(total/limit)});
});
router.get("/:id",admin,async(req,res)=>{
  const bill=await Bill.findById(id(req.params.id,"bill")).lean();
  if (!bill) fail(404,"Bill not found");
  res.json(await attachProducts(bill));
});
router.put("/:id",admin,async(req,res)=>{
  const billId=id(req.params.id,"bill");
  const fields=validateBill(req.body);
  const bill=await transaction(async session=>{
    const old=await Bill.findById(billId).session(session);
    if(!old) fail(404,"Bill not found");
    await adjustInventory(old.items,fields.items,session);
    Object.assign(old,fields);
    await old.save({session});
    return old;
  });
  res.json({message:"Bill updated successfully",bill});
});
router.delete("/:id",admin,async(req,res)=>{
  const billId=id(req.params.id,"bill");
  await transaction(async session=>{
    const bill=await Bill.findById(billId).session(session);
    if(!bill) fail(404,"Bill not found");
    await adjustInventory(bill.items,[],session);
    await Bill.deleteOne({_id:billId},{session});
  });
  res.json({message:"Bill deleted successfully"});
});
module.exports=router;
