const express = require("express");
const path = require("path");
const { neon } = require("@neondatabase/serverless");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

const demoProducts = [
  { id: "tee-01", name: "Barracks Core Tee", category: "APPAREL", price: 49900, image: "", sizes: ["S","M","L","XL","2XL"], colors: ["Black","Olive","Sand"], description: "Everyday uniform. Heavyweight military-inspired streetwear.", stock: 25 },
  { id: "tee-02", name: "Unit Operations Tee", category: "APPAREL", price: 54900, image: "", sizes: ["S","M","L","XL","2XL"], colors: ["Black","Olive"], description: "Built for the ones who show up.", stock: 20 },
  { id: "cap-01", name: "Barracks Field Cap", category: "ACCESSORIES", price: 39900, image: "", sizes: ["One size"], colors: ["Black","Olive"], description: "Low-profile cap with an adjustable fit.", stock: 15 },
  { id: "mug-01", name: "Barracks Camp Mug", category: "GEAR", price: 29900, image: "", sizes: ["One size"], colors: ["Black"], description: "Your daily fuel, on and off duty.", stock: 30 }
];

const crypto = require("crypto");
function requireAdmin(req,res,next){
  const configured=process.env.ADMIN_PASSWORD;
  if(!configured) return res.status(503).json({error:"Admin access is not configured. Set ADMIN_PASSWORD in Railway Variables."});
  const a=Buffer.from(String(req.get("x-admin-password")||"")), b=Buffer.from(configured);
  if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return res.status(401).json({error:"Invalid admin password."});
  next();
}
app.get("/api/admin/status",(_req,res)=>res.json({configured:!!process.env.ADMIN_PASSWORD}));
app.get("/api/admin/products",requireAdmin,async(_req,res)=>{if(!sql)return res.status(503).json({error:"Database is not connected."});try{res.json(await sql`SELECT id,name,category,price,image_url AS image,sizes,colors,description,stock,active,created_at FROM products ORDER BY created_at DESC`);}catch(e){console.error(e);res.status(500).json({error:"Could not load products."});}});
app.post("/api/admin/products",requireAdmin,async(req,res)=>{if(!sql)return res.status(503).json({error:"Database is not connected."});const p=req.body||{};if(!/^[a-z0-9][a-z0-9-]{1,59}$/.test(String(p.id||""))||!String(p.name||"").trim()||!String(p.category||"").trim()||!Number.isInteger(p.price)||p.price<0||!Number.isInteger(p.stock)||p.stock<0)return res.status(400).json({error:"Enter a valid product ID, name, category, price in centavos, and stock."});try{const [row]=await sql`INSERT INTO products(id,name,category,price,image_url,sizes,colors,description,stock,active) VALUES(${p.id},${p.name.trim()},${p.category.trim().toUpperCase()},${p.price},${p.image||""},${Array.isArray(p.sizes)?p.sizes:[]},${Array.isArray(p.colors)?p.colors:[]},${p.description||""},${p.stock},true) RETURNING id`;res.status(201).json({id:row.id});}catch(e){if(e.code==="23505")return res.status(409).json({error:"That product ID already exists."});console.error(e);res.status(500).json({error:"Could not create product."});}});
app.put("/api/admin/products/:id",requireAdmin,async(req,res)=>{if(!sql)return res.status(503).json({error:"Database is not connected."});const p=req.body||{};if(!String(p.name||"").trim()||!String(p.category||"").trim()||!Number.isInteger(p.price)||p.price<0||!Number.isInteger(p.stock)||p.stock<0)return res.status(400).json({error:"Enter valid product details and stock."});try{const rows=await sql`UPDATE products SET name=${p.name.trim()},category=${p.category.trim().toUpperCase()},price=${p.price},image_url=${p.image||""},sizes=${Array.isArray(p.sizes)?p.sizes:[]},colors=${Array.isArray(p.colors)?p.colors:[]},description=${p.description||""},stock=${p.stock},active=${p.active!==false} WHERE id=${req.params.id} RETURNING id`;if(!rows.length)return res.status(404).json({error:"Product not found."});res.json({ok:true});}catch(e){console.error(e);res.status(500).json({error:"Could not update product."});}});
app.delete("/api/admin/products/:id",requireAdmin,async(req,res)=>{if(!sql)return res.status(503).json({error:"Database is not connected."});try{const rows=await sql`UPDATE products SET active=false WHERE id=${req.params.id} RETURNING id`;if(!rows.length)return res.status(404).json({error:"Product not found."});res.json({ok:true});}catch(e){console.error(e);res.status(500).json({error:"Could not archive product."});}});
app.get("/api/admin/orders",requireAdmin,async(_req,res)=>{if(!sql)return res.status(503).json({error:"Database is not connected."});try{res.json(await sql`SELECT id,customer_name,customer_email,shipping_address,payment_method,notes,items,total_centavos,status,created_at FROM orders ORDER BY created_at DESC LIMIT 200`);}catch(e){console.error(e);res.status(500).json({error:"Could not load orders."});}});
app.patch("/api/admin/orders/:id",requireAdmin,async(req,res)=>{
  if(!sql)return res.status(503).json({error:"Database is not connected."});
  const allowed=["pending","confirmed","processing","shipped","completed","cancelled"];
  const nextStatus=req.body?.status;
  if(!allowed.includes(nextStatus))return res.status(400).json({error:"Invalid order status."});
  try{
    if(nextStatus==="cancelled"){
      const [row]=await sql`WITH cancelled AS (UPDATE orders SET status='cancelled' WHERE id=${req.params.id} AND status <> 'cancelled' RETURNING items), quantities AS (SELECT id,SUM(quantity)::integer AS quantity FROM cancelled,jsonb_to_recordset(cancelled.items) AS x(id text,quantity integer) GROUP BY id), restored AS (UPDATE products p SET stock=p.stock+quantities.quantity FROM quantities WHERE p.id=quantities.id RETURNING p.id) SELECT (SELECT COUNT(*) FROM cancelled) AS changed`;
      if(!row)return res.status(404).json({error:"Order not found."});
      if(Number(row.changed)===0)return res.status(409).json({error:"This order is already cancelled."});
      return res.json({ok:true,stockRestored:true});
    }
    const rows=await sql`UPDATE orders SET status=${nextStatus} WHERE id=${req.params.id} AND status <> ${"cancelled"} RETURNING id`;
    if(!rows.length)return res.status(409).json({error:"Order not found or already cancelled. Cancelled orders cannot be reopened."});
    res.json({ok:true});
  }catch(e){console.error(e);res.status(500).json({error:"Could not update order."});}
});

// Public order lookup: require both the order reference and checkout email.
const trackingAttempts = new Map();
app.post("/api/track-order", async (req,res) => {
  const orderId=String(req.body?.orderId||"").trim();
  const email=String(req.body?.email||"").trim().toLowerCase();
  if(!orderId||!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:"Enter the order reference and the email used at checkout."});
  const key=req.ip||"unknown";const now=Date.now();const recent=(trackingAttempts.get(key)||[]).filter(t=>now-t<10*60*1000);
  if(recent.length>=20)return res.status(429).json({error:"Too many lookup attempts. Please try again in a few minutes."});
  recent.push(now);trackingAttempts.set(key,recent);
  if(!sql)return res.status(503).json({error:"Order tracking is temporarily unavailable."});
  try{
    const rows=await sql`SELECT id,customer_email,payment_method,total_centavos,status,created_at,items FROM orders WHERE id::text=${orderId} AND lower(customer_email)=${email} LIMIT 1`;
    if(!rows.length)return res.status(404).json({error:"We couldn't find an order matching those details. Check the reference and email, then try again."});
    const order=rows[0];
    res.json({orderId:order.id,status:order.status,paymentMethod:order.payment_method,total:order.total_centavos,createdAt:order.created_at,items:Array.isArray(order.items)?order.items.map(item=>({name:item.name,quantity:item.quantity,size:item.size,color:item.color})):[]});
  }catch(e){console.error(e);res.status(500).json({error:"We couldn't retrieve that order right now. Please try again."});}
});

app.get("/api/health", (_req,res) => res.json({ ok:true, database:!!sql }));
app.get("/api/products", async (_req,res) => {
  try {
    if (sql) {
      const rows = await sql`SELECT id, name, category, price, image_url AS image, sizes, colors, description, stock FROM products WHERE active = true ORDER BY created_at DESC`;
      if (rows.length) return res.json(rows);
    }
    res.json(demoProducts);
  } catch (e) { console.error(e); res.status(500).json({error:"Could not load products"}); }
});
app.post("/api/orders", async (req,res) => {
  const { customer, items, paymentMethod, address, notes } = req.body || {};
  if (!customer?.name || !customer?.email || !address || !Array.isArray(items) || !items.length || !["cod","gcash_manual"].includes(paymentMethod)) {
    return res.status(400).json({error:"Please complete the required checkout details."});
  }
  if (!sql) return res.status(503).json({error:"Checkout is in preview mode. Store orders will activate after DATABASE_URL is connected."});
  try {
    const orderItems = [];
    let total = 0;
    for (const item of items) {
      const [p] = await sql`SELECT id,name,price,sizes,colors,stock FROM products WHERE id = ${item.id} AND active = true`;
      if (!p) return res.status(400).json({error:"One of the products in your cart is no longer available. Please refresh your cart."});
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) return res.status(400).json({error:"Please check the quantity for "+p.name+"."});
      const size = typeof item.size === "string" ? item.size : null;
      const color = typeof item.color === "string" ? item.color : null;
      if (size && Array.isArray(p.sizes) && p.sizes.length && !p.sizes.includes(size)) return res.status(400).json({error:"The selected size for "+p.name+" is no longer available."});
      if (color && Array.isArray(p.colors) && p.colors.length && !p.colors.includes(color)) return res.status(400).json({error:"The selected color for "+p.name+" is no longer available."});
      if (Number(p.stock) < item.quantity) return res.status(409).json({error:"Not enough stock for "+p.name+". Available: "+p.stock+"."});
      orderItems.push({id:p.id,name:p.name,price:p.price,quantity:item.quantity,size,color});
      total += p.price * item.quantity;
    }
    if (!orderItems.length) return res.status(400).json({error:"No valid items in cart."});
    // Lock and reserve all requested products atomically before creating the order.
    const [order] = await sql`
      WITH line_items AS MATERIALIZED (
        SELECT id, quantity FROM jsonb_to_recordset(${JSON.stringify(orderItems)}::jsonb) AS x(id text, quantity integer)
      ),
      requested AS MATERIALIZED (
        SELECT id, SUM(quantity)::integer AS quantity FROM line_items GROUP BY id
      ),
      locked AS MATERIALIZED (
        SELECT p.id, p.stock, r.quantity FROM products p
        JOIN requested r ON r.id = p.id WHERE p.active = true
        ORDER BY p.id FOR UPDATE OF p
      ),
      ready AS MATERIALIZED (
        SELECT COUNT(*) = (SELECT COUNT(*) FROM requested)
          AND COALESCE(BOOL_AND(stock >= quantity), false) AS ok FROM locked
      ),
      decremented AS (
        UPDATE products p SET stock = p.stock - locked.quantity
        FROM locked, ready WHERE p.id = locked.id AND ready.ok RETURNING p.id
      ),
      created AS (
        INSERT INTO orders (customer_name, customer_email, shipping_address, payment_method, notes, items, total_centavos, status)
        SELECT ${customer.name}, ${customer.email}, ${address}, ${paymentMethod}, ${notes || ""},
          ${JSON.stringify(orderItems)}::jsonb, ${total}, 'pending'
        WHERE (SELECT COUNT(*) FROM decremented) = (SELECT COUNT(*) FROM requested)
        RETURNING id
      )
      SELECT id FROM created
    `;
    if (!order) return res.status(409).json({error:"Stock changed during checkout. Refresh your cart and try again."});
    res.status(201).json({orderId:order.id,total,paymentMethod,status:"pending"});
  } catch (e) { console.error(e); res.status(500).json({error:"Order could not be placed."}); }
});
const port = process.env.PORT || 3000;
app.listen(port, () => console.log("Barracks Store listening on " + port));
