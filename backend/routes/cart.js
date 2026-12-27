const express=require("express");
const auth=require("../middleware/auth");
const Product=require("../models/Product");
const transaction=require("../utils/transaction");
const {active}=require("../utils/inventory");
const {id,quantity,fail}=require("../utils/validation");
const {lockUser,loadCart,saveCart,populatedCart}=require("../utils/cartStore");
const router=express.Router(), user=auth(["user"]);
const mutate=(mode)=>async(req,res)=>{
  const productId=id(req.body?.productId,"product");
  const qty=mode==="remove"?0:quantity(req.body?.quantity??1);
  const cart=await transaction(async session=>{
    await lockUser(req.user.id,session);
    const {docs,items}=await loadCart(req.user.id,session);
    const index=items.findIndex(i=>i.productId===productId);
    if(mode==="remove") {
      if(index!==-1) items.splice(index,1);
    } else {
      if(mode==="update" && index===-1) fail(404,"Cart item not found");
      const next=mode==="add" ? (index===-1?0:items[index].quantity)+qty : qty;
      const product=await Product.findOne({_id:productId,...active}).session(session).lean();
      if(!product || next>product.stock) fail(400,"Product not available in requested quantity");
      if(index===-1) items.push({productId,quantity:next}); else items[index].quantity=next;
    }
    await saveCart(req.user.id,docs,items,session);
    return populatedCart(req.user.id,session);
  });
  res.json({msg:mode==="remove"?"Item removed from cart":mode==="update"?"Cart updated":"Item added to cart",cart});
};
router.post("/add",user,mutate("add"));
router.put("/update",user,mutate("update"));
router.get("/",user,async(req,res)=>res.json(await populatedCart(req.user.id)));
router.delete("/remove",user,mutate("remove"));
module.exports=router;
