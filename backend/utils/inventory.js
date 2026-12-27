const Product = require("../models/Product");
const { fail } = require("./validation");
const active = { archived: { $ne: true } };
const totals = items => {
  const map = new Map();
  for (const item of items) {
    const productId = String(item.productId?._id || item.productId);
    map.set(productId, (map.get(productId) || 0) + Number(item.quantity));
  }
  return map;
};
// All inventory changes are inside the same transaction as the associated bill/order.
async function adjustInventory(before, after, session) {
  const old = totals(before), next = totals(after);
  const ids = [...new Set([...old.keys(), ...next.keys()])].sort();
  // Check unchanged references as well for new operations; deleted legacy products
  // can be removed from history but may not be used for additional sales.
  for (const productId of ids) {
    const delta = (next.get(productId) || 0) - (old.get(productId) || 0);
    if (!delta) continue;
    const filter = { _id: productId };
    if (delta > 0) Object.assign(filter, active, { stock: { $gte: delta } });
    const result = await Product.updateOne(filter, { $inc: { stock: -delta } }, { session });
    if (!result.matchedCount && delta > 0) {
      const product = await Product.findById(productId).session(session).lean();
      fail(400, product && !product.archived ? `Insufficient stock for ${product.title}` : "Product not found or unavailable");
    }
    // A product deleted by an older version cannot be restored; no record is recreated.
  }
}
async function attachProducts(document) {
  const ids = document.items.map(item => item.productId).filter(Boolean);
  const products = await Product.find({_id:{$in:ids}}).lean();
  const map = new Map(products.map(product=>[String(product._id),product]));
  return {...document,items:document.items.map(item=>({...item,productId:map.get(String(item.productId)) || {_id:item.productId,title:"Deleted product",price:item.price ?? 0,archived:true}}))};
}
module.exports = { active, totals, adjustInventory, attachProducts };
