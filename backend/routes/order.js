const express=require("express");
const Order=require("../models/Order");
const Product=require("../models/Product");
const auth=require("../middleware/auth");
const transaction=require("../utils/transaction");
const {active,adjustInventory}=require("../utils/inventory");
const {lockUser,loadCart,saveCart}=require("../utils/cartStore");
const {id,string,money,quantity,fail}=require("../utils/validation");
const router=express.Router(), user=auth(["user"]), admin=auth(["admin"]);
const statuses=["Pending","Processing","Shipped","Delivered","Cancelled"];
router.post("/create",user,async(req,res)=>{
  const contact=string(req.body?.contact,"contact",{max:30});
  const digits=contact.replace(/\D/g,"");
  if(digits.length<7 || digits.length>15 || !/^[+0-9()\s-]+$/.test(contact)) fail(400,"Invalid contact number");
  const address=string(req.body?.address,"address",{max:1000});
  if((req.body?.paymentMode??"COD")!=="COD") fail(400,"Only cash on delivery is supported");
  const checkoutKey=req.body?.checkoutKey===undefined?null:string(req.body.checkoutKey,"checkout key",{max:100});
  const order=await transaction(async session=>{
    await lockUser(req.user.id,session);
    if(checkoutKey) {
      const previous=await Order.findOne({userId:req.user.id,checkoutKey}).session(session);
      if(previous) return previous;
    }
    const {docs,items:cartItems}=await loadCart(req.user.id,session);
    if(!cartItems.length) fail(400,"Your cart is empty");
    const products=await Product.find({_id:{$in:cartItems.map(i=>i.productId)},...active}).session(session).lean();
    const map=new Map(products.map(p=>[String(p._id),p]));
    let totalPaise=0;
    const items=cartItems.map(item=>{
      const product=map.get(item.productId);
      if(!product) fail(400,"A product in your cart is unavailable");
      const qty=quantity(item.quantity);
      const pricePaise=money(product.price,"product price");
      totalPaise+=pricePaise*qty;
      if(!Number.isSafeInteger(totalPaise) || totalPaise>1e12) fail(400,"Order total is too large");
      return {productId:item.productId,quantity:qty,price:pricePaise/100,title:product.title};
    });
    await adjustInventory([],items,session);
    const [created]=await Order.create([{userId:req.user.id,items,totalAmount:totalPaise/100,contact,address,paymentMode:"COD",inventoryManaged:true,stockReserved:true,...(checkoutKey?{checkoutKey}:{})}],{session});
    await saveCart(req.user.id,docs,[],session);
    return created;
  },{retryDuplicate:true});
  res.status(201).json({msg:"Order placed successfully",order});
});
async function orderDocuments(filter,includeUser=false) {
  let query=Order.find(filter).sort({createdAt:-1,_id:-1});
  if(includeUser) query=query.populate("userId","name email");
  const orders=await query.lean();
  // Populate in one query; preserve price/title snapshots and missing references.
  const ids=[...new Set(orders.flatMap(o=>o.items.map(i=>String(i.productId))))];
  const products=await Product.find({_id:{$in:ids}}).lean();
  const map=new Map(products.map(p=>[String(p._id),p]));
  return orders.map(o=>({...o,items:o.items.map(i=>({...i,productId:{...(map.get(String(i.productId))||{_id:i.productId,title:"Deleted product"}),...(i.title?{title:i.title}:{}),...(i.price!==undefined?{price:i.price}:{})}}))}));
}
router.get("/my-orders",user,async(req,res)=>res.json(await orderDocuments({userId:req.user.id})));
router.get("/all",admin,async(req,res)=>res.json(await orderDocuments({},true)));
router.put("/status/:id",admin,async(req,res)=>{
  const orderId=id(req.params.id,"order");
  const status=req.body?.status;
  if(!statuses.includes(status)) fail(400,"Invalid order status");
  const order=await transaction(async session=>{
    const order=await Order.findById(orderId).session(session);
    if(!order) fail(404,"Order not found");
    if(order.inventoryManaged) {
      if(status==="Cancelled" && order.stockReserved) {
        await adjustInventory(order.items,[],session); order.stockReserved=false;
      } else if(status!=="Cancelled" && !order.stockReserved) {
        await adjustInventory([],order.items,session); order.stockReserved=true;
      }
    }
    order.status=status;
    await order.save({session});
    return order;
  });
  res.json({msg:"Order status updated",order});
});
module.exports=router;
