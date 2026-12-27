const Cart=require("../models/Cart");
const User=require("../models/User");
const Product=require("../models/Product");
const {fail}=require("./validation");
async function lockUser(userId,session) {
  const result=await User.updateOne({_id:userId},{$inc:{cartRevision:1}},{session});
  if(!result.matchedCount) fail(401,"User not found");
}
async function loadCart(userId,session) {
  let query=Cart.find({userId}).sort({_id:1}).lean();
  if(session) query=query.session(session);
  const docs=await query;
  const merged=new Map();
  for(const doc of docs) for(const item of doc.items||[]) {
    if(!item.productId || !Number.isSafeInteger(item.quantity) || item.quantity<=0) continue;
    const productId=String(item.productId);
    merged.set(productId,(merged.get(productId)||0)+item.quantity);
  }
  return {docs,items:[...merged].map(([productId,quantity])=>({productId,quantity}))};
}
async function saveCart(userId,docs,items,session) {
  if(docs.length) {
    await Cart.updateOne({_id:docs[0]._id},{$set:{items}},{session,runValidators:true});
    if(docs.length>1) await Cart.deleteMany({_id:{$in:docs.slice(1).map(d=>d._id)}},{session});
  } else if(items.length) await Cart.create([{userId,items}],{session});
}
async function populatedCart(userId,session) {
  const {docs,items}=await loadCart(userId,session);
  let query=Product.find({_id:{$in:items.map(i=>i.productId)}}).lean();
  if(session) query=query.session(session);
  const map=new Map((await query).map(p=>[String(p._id),p]));
  return { ...(docs[0]?{_id:docs[0]._id,userId}:{}), items:items.map(i=>({...i,productId:map.get(i.productId)||{_id:i.productId,title:"Deleted product",price:0,stock:0,archived:true}})) };
}
module.exports={lockUser,loadCart,saveCart,populatedCart};
