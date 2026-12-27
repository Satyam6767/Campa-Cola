const test=require("node:test");
const assert=require("node:assert/strict");
const mongoose=require("mongoose");
const bcrypt=require("bcryptjs");
const jwt=require("jsonwebtoken");
const Product=require("../models/Product");
const Bill=require("../models/Bill");
const Counter=require("../models/Counter");
const User=require("../models/User");
const Order=require("../models/Order");
const Cart=require("../models/Cart");
const billing=require("../routes/billing");
const authRoutes=require("../routes/auth");
const cartRoutes=require("../routes/cart");
const orders=require("../routes/order");
const auth=require("../middleware/auth");
const {indiaParts,financialYear,invoicePrefix,indiaDay}=require("../utils/businessDate");
const {money,searchText}=require("../utils/validation");
const A="65a123456789012345678901", B="65a123456789012345678902", UID="65a123456789012345678903";
const handler=(router,method,path)=>router.stack.find(x=>x.route?.path===path && x.route.methods[method]).route.stack.at(-1).handle;
const response=()=>({statusCode:200,body:null,status(code){this.statusCode=code;return this;},json(data){this.body=data;return this;}});
const query=value=>({session(){return this;},lean(){return this;},select(){return this;},limit(){return this;},sort(){return this;},then(resolve,reject){return Promise.resolve(value).then(resolve,reject);}});
const fields=(items,paidAmount=0)=>({customerName:"Test Customer",customerAddress:"Test Address",customerMobile:"1234567890",items,paidAmount,paymentMode:"Cash"});
function mockInventory(t,stock, {failSave=false}={}) {
  let bills=[];
  const session={test:true};
  t.mock.method(mongoose.connection,"transaction",async work=>{
    const snapshot=structuredClone(stock), original=bills.slice();
    try{return await work(session);}catch(error){for(const key of Object.keys(stock))delete stock[key];Object.assign(stock,snapshot);bills=original;throw error;}
  });
  t.mock.method(Product,"updateOne",async(filter,update,opts)=>{
    assert.equal(opts.session,session);
    const value=stock[filter._id];
    if(value===undefined || (filter.stock && value<filter.stock.$gte))return {matchedCount:0};
    stock[filter._id]+=update.$inc.stock;return {matchedCount:1};
  });
  t.mock.method(Product,"findById",id=>query(stock[id]===undefined?null:{title:"Test product",stock:stock[id]}));
  t.mock.method(Bill,"aggregate",()=>query([{max:7}]));
  t.mock.method(Bill,"countDocuments",()=>query(3));
  t.mock.method(Counter,"updateOne",async(filter,update,options)=>{assert.equal(options.session,session);assert.equal(update.$max.seq,7);return {matchedCount:1};});
  t.mock.method(Counter,"findOneAndUpdate",()=>Promise.resolve({seq:8}));
  t.mock.method(Bill,"create",async(docs,opts)=>{
    assert.equal(opts.session,session);
    if(failSave)throw Error("simulated write failure");
    bills.push(...docs);return docs;
  });
  return ()=>bills;
}
test("public registration always saves user role",async t=>{
  t.mock.method(User,"exists",async()=>null);
  let record;
  t.mock.method(User,"create",async data=>{record=data;return data;});
  const res=response();
  await handler(authRoutes,"post","/register")({body:{name:"Test",email:"test@example.com",password:"TestPassword123",role:"admin"}},res);
  assert.equal(res.statusCode,201);assert.equal(record.role,"user");assert.notEqual(record.password,"TestPassword123");
});
test("legacy Google-only password and invalid password cannot authenticate",async t=>{
  process.env.JWT_SECRET="test-secret-only-not-for-production";
  const hash=await bcrypt.hash("google_oauth_login",4);
  t.mock.method(User,"find",()=>query([{_id:UID,role:"user",authProvider:"password",password:hash}]));
  const res=response();
  await handler(authRoutes,"post","/login")({body:{email:"test@example.com",password:"google_oauth_login"}},res);
  assert.equal(res.statusCode,401);assert.equal(res.body.token,undefined);
});
test("authorization checks exact stored role and token version",async t=>{
  process.env.JWT_SECRET="test-secret-only-not-for-production";
  t.mock.method(User,"findById",()=>query({_id:UID,role:"user",tokenVersion:0}));
  let called=false;
  const headers={authorization:"Bearer "+jwt.sign({id:UID,role:"user",ver:0},process.env.JWT_SECRET)};
  const res=response();
  await auth(["admin"])({headers},res,()=>{called=true;});
  assert.equal(res.statusCode,403);assert.equal(called,false);
  const expired=response();
  await auth(["user"])({headers:{authorization:"Bearer "+jwt.sign({id:UID,role:"user",ver:1},process.env.JWT_SECRET)}},expired,()=>{});
  assert.equal(expired.statusCode,401);
});
test("billing rejects overpayment before opening transaction",async t=>{
  const spy=t.mock.method(mongoose.connection,"transaction",async()=>assert.fail("transaction should not run"));
  await assert.rejects(handler(billing,"post","/create")({body:fields([{productId:A,quantity:2,price:100}],300)},response()),{status:400});
  assert.equal(spy.mock.callCount(),0);
});
test("billing rejects negative and fractional quantities before stock write",async t=>{
  const spy=t.mock.method(Product,"updateOne",async()=>assert.fail());
  for(const quantity of [-1,1.5,0]) await assert.rejects(handler(billing,"post","/create")({body:fields([{productId:A,quantity,price:10}])},response()),{status:400});
  assert.equal(spy.mock.callCount(),0);
});
test("simulated transaction rolls back first stock deduction when second item fails",async t=>{
  const stock={[A]:10,[B]:1}, getBills=mockInventory(t,stock);
  await assert.rejects(handler(billing,"post","/create")({body:fields([{productId:A,quantity:2,price:10},{productId:B,quantity:2,price:10}])},response()),{status:400});
  assert.deepEqual(stock,{[A]:10,[B]:1});assert.equal(getBills().length,0);
});
test("simulated transaction rolls back stock on invoice write failure",async t=>{
  const stock={[A]:10},getBills=mockInventory(t,stock,{failSave:true});
  await assert.rejects(handler(billing,"post","/create")({body:fields([{productId:A,quantity:2,price:10}])},response()),/simulated write failure/);
  assert.equal(stock[A],10);assert.equal(getBills().length,0);
});
test("successful bill keeps original payment fields, aggregates duplicate stock and preserves number format",async t=>{
  const stock={[A]:10},getBills=mockInventory(t,stock),res=response();
  await handler(billing,"post","/create")({body:fields([{productId:A,quantity:2,price:10.25},{productId:A,quantity:1,price:10.25}],5)},res);
  assert.equal(res.statusCode,201);assert.equal(stock[A],7);
  assert.equal(getBills()[0].totalAmount,30.75);assert.equal(getBills()[0].pendingAmount,25.75);assert.equal(getBills()[0].paymentStatus,"Partial");
  assert.match(getBills()[0].invoiceNumber,/^[A-Z]+00008$/);
});
test("cart route includes update endpoint and billing routes still exist",()=>{
  assert.equal(typeof handler(cartRoutes,"put","/update"),"function");
  for(const [method,path] of [["get","/all"],["get","/:id"],["put","/:id"],["delete","/:id"]])assert.equal(typeof handler(billing,method,path),"function");
});
test("checkout uses server product price, reserves stock and clears cart in one simulated transaction",async t=>{
  const session={test:true}; const stock={[A]:10}; let cartCleared=false;
  t.mock.method(mongoose.connection,"transaction",async work=>work(session));
  t.mock.method(User,"updateOne",async()=>({matchedCount:1}));
  t.mock.method(Cart,"find",()=>query([{_id:"cart",items:[{productId:A,quantity:2}]}]));
  t.mock.method(Product,"find",()=>query([{_id:A,price:50,title:"Drink",stock:stock[A]}]));
  t.mock.method(Product,"updateOne",async(filter,update,options)=>{assert.equal(options.session,session);stock[A]+=update.$inc.stock;return {matchedCount:1};});
  t.mock.method(Cart,"updateOne",async(filter,update,options)=>{assert.equal(options.session,session);assert.deepEqual(update.$set.items,[]);cartCleared=true;return {matchedCount:1};});
  t.mock.method(Order,"findOne",()=>query(null));
  t.mock.method(Order,"create",async(docs,options)=>{assert.equal(options.session,session);return docs;});
  const res=response();
  await handler(orders,"post","/create")({user:{id:UID},body:{contact:"9876543210",address:"Test",paymentMode:"COD",totalAmount:1,checkoutKey:"test-key",items:[{productId:A,quantity:1,price:1}]}},res);
  assert.equal(res.body.order.totalAmount,100);assert.equal(res.body.order.items[0].price,50);assert.equal(stock[A],8);assert.equal(cartCleared,true);
});
test("IST financial-year and date boundaries, literal search and money math",()=>{
  const date=new Date("2026-03-31T18:30:00.000Z");
  assert.deepEqual(indiaParts(date),{year:2026,month:4,day:1});
  assert.equal(financialYear(date),2026);assert.equal(invoicePrefix(2026),"A");
  assert.equal(invoicePrefix(2027),"B");assert.equal(indiaDay(date).toISOString(),"2026-03-31T18:30:00.000Z");
  assert.equal(searchText("a.*[x]"),"a\\.\\*\\[x\\]");
  assert.equal(money(10.25),1025);assert.throws(()=>money(-5),{status:400});
});

test("editing bill uses net stock delta, preserves invoice and leaves original bill unchanged on failure",async t=>{
  const stock={[A]:7,[B]:1}; mockInventory(t,stock);
  const original={_id:"bill",invoiceNumber:"A00007",items:[{productId:A,quantity:3,price:10}],totalAmount:30,save:async()=>{}};
  t.mock.method(Bill,"findById",()=>query(original));
  const request={params:{id:"65a123456789012345678904"},body:fields([{productId:A,quantity:4,price:10}])};
  const res=response();
  await handler(billing,"put","/:id")(request,res);
  assert.equal(stock[A],6);assert.equal(original.invoiceNumber,"A00007");assert.equal(original.totalAmount,40);
  await assert.rejects(handler(billing,"put","/:id")({...request,body:fields([{productId:A,quantity:2,price:10},{productId:B,quantity:2,price:10}])},response()),{status:400});
  assert.deepEqual(stock,{[A]:6,[B]:1});assert.equal(original.totalAmount,40);assert.equal(original.items[0].quantity,4);
});
test("deleting bill returns only its quantity within the transaction",async t=>{
  const stock={[A]:7};mockInventory(t,stock);
  t.mock.method(Bill,"findById",()=>query({items:[{productId:A,quantity:3}]}));
  let deleted=false;t.mock.method(Bill,"deleteOne",async(filter,opts)=>{assert.equal(opts.session.test,true);deleted=true;return {deletedCount:1};});
  const res=response();
  await handler(billing,"delete","/:id")({params:{id:"65a123456789012345678904"}},res);
  assert.equal(stock[A],10);assert.equal(deleted,true);
});
