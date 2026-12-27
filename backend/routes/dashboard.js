const express=require("express");
const auth=require("../middleware/auth");
const Order=require("../models/Order");
const Bill=require("../models/Bill");
const Product=require("../models/Product");
const Customer=require("../models/Customer");
const {active}=require("../utils/inventory");
const {indiaParts,istDate,indiaDay,key}=require("../utils/businessDate");
const {fail}=require("../utils/validation");
const router=express.Router();
const TZ="Asia/Kolkata";
const monthNames=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function productSales(match,byQuantity=false) {
  return Bill.aggregate([
    ...(match?[{$match:match}]:[]),
    {$unwind:"$items"},
    {$group:{_id:"$items.productId",totalQty:{$sum:"$items.quantity"},totalRevenue:{$sum:{$multiply:["$items.price","$items.quantity"]}}}},
    {$sort:byQuantity?{totalQty:-1,_id:1}:{totalRevenue:-1,_id:1}},
    ...(byQuantity?[{$limit:5}]:[]),
    {$lookup:{from:Product.collection.name,localField:"_id",foreignField:"_id",as:"product"}},
    {$set:{product:{$arrayElemAt:["$product",0]}}},
    {$project:{_id:0,id:{$toString:"$_id"},title:{$ifNull:["$product.title","Deleted product"]},image:{$ifNull:["$product.image",""]},weight:{$ifNull:["$product.weight",""]},totalQty:1,totalRevenue:1,
      totalUnits:"$totalQty",totalSales:"$totalRevenue",price:{$cond:[{$gt:["$totalQty",0]},{$round:[{$divide:["$totalRevenue","$totalQty"]},2]},0]}}}
  ]);
}
router.get("/",auth(["admin"]),async(req,res)=>{
  const now=new Date();
  const {year,month}=indiaParts(now);
  const selected=req.query.month||`${year}-${String(month).padStart(2,"0")}`;
  if(typeof selected!=="string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(selected)) fail(400,"Invalid month; use YYYY-MM");
  const [sy,sm]=selected.split("-").map(Number);
  if(sy<2000 || sy>9998) fail(400,"Invalid year");
  const today=indiaDay(now), sevenDays=new Date(today.getTime()-6*86400000);
  const tomorrow=new Date(today.getTime()+86400000);
  const yearStart=istDate(year,1), yearEnd=istDate(year+1,1);
  const monthStart=istDate(sy,sm), monthEnd=istDate(sy,sm+1);
  const [ordersSummary,billSummary,dailyRows,monthRows,totalProducts,lowStockCount,lowStockProducts,totalCustomers,topProducts,monthProductSales,topCustomers,recentBills]=await Promise.all([
    Order.aggregate([{$group:{_id:null,totalOrders:{$sum:1},deliveredOrders:{$sum:{$cond:[{$eq:["$status","Delivered"]},1,0]}},pendingOrders:{$sum:{$cond:[{$in:["$status",["Pending","Processing","Shipped","Confirmed","Out for Delivery"]]},1,0]}}}}]),
    Bill.aggregate([{$group:{_id:null,totalBills:{$sum:1},totalRevenue:{$sum:"$totalAmount"},totalCollected:{$sum:{$ifNull:["$paidAmount",{$subtract:[{$ifNull:["$totalAmount",0]},{$ifNull:["$pendingAmount",0]}]}]}},totalPendingPayments:{$sum:{$ifNull:["$pendingAmount",0]}}}}]),
    Bill.aggregate([{$match:{createdAt:{$gte:sevenDays,$lt:tomorrow}}},{$group:{_id:{$dateToString:{format:"%Y-%m-%d",date:"$createdAt",timezone:TZ}},revenue:{$sum:"$totalAmount"}}}]),
    Bill.aggregate([{$match:{createdAt:{$gte:yearStart,$lt:yearEnd}}},{$group:{_id:{$month:{date:"$createdAt",timezone:TZ}},revenue:{$sum:"$totalAmount"}}}]),
    Product.countDocuments(active),Product.countDocuments({...active,stock:{$lte:10}}),
    Product.find({...active,stock:{$lte:10}}).select("title stock image").sort({stock:1,_id:1}).limit(5).lean(),
    Customer.countDocuments(),productSales(null,true),productSales({createdAt:{$gte:monthStart,$lt:monthEnd}}),
    Bill.aggregate([
      {$sort:{createdAt:-1}},
      {$set:{phone:{$trim:{input:{$ifNull:["$customerMobile",""]}}},customerKeyName:{$toLower:{$trim:{input:{$ifNull:["$customerName","Unknown"]}}}},customerKeyAddress:{$toLower:{$trim:{input:{$ifNull:["$customerAddress",""]}}}}}},
      {$group:{_id:{$cond:[{$and:[{$ne:["$phone",""]},{$ne:[{$toUpper:"$phone"},"N/A"]}]},{$concat:["phone:","$phone"]},{$concat:["name:","$customerKeyName","|","$customerKeyAddress"]}]},name:{$first:"$customerName"},total:{$sum:"$totalAmount"}}},
      {$sort:{total:-1,_id:1}},{$limit:5},{$project:{_id:0,id:"$_id",name:1,total:1}}
    ]),
    Bill.find().sort({createdAt:-1,_id:-1}).limit(5).lean()
  ]);
  const daily=new Map(dailyRows.map(r=>[r._id,r.revenue]));
  const monthly=new Map(monthRows.map(r=>[r._id,r.revenue]));
  const salesGraph=Array.from({length:7},(_,i)=>{
    const date=new Date(sevenDays.getTime()+i*86400000);
    return {date:date.toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:TZ}),revenue:daily.get(key(date))||0};
  });
  const monthlySales=monthNames.map((name,i)=>({month:name,revenue:monthly.get(i+1)||0}));
  const selectedMonthLabel=monthStart.toLocaleDateString("en-IN",{month:"long",year:"numeric",timeZone:TZ});
  res.json({
    totalOrders:0,deliveredOrders:0,pendingOrders:0,...ordersSummary[0],
    totalBills:0,totalRevenue:0,totalCollected:0,totalPendingPayments:0,...billSummary[0],
    todayRevenue:daily.get(key(today))||0,monthRevenue:monthly.get(month)||0,
    totalProducts,lowStockCount,lowStockProducts,totalCustomers,topCustomers,salesGraph,monthlySales,topProducts,
    selectedMonth:selected,selectedMonthLabel,monthProductSales,
    // Old clients may still read this field. Updated UI uses monthProductSales.
    augustProductSales:monthProductSales,recentBills
  });
});
module.exports=router;
