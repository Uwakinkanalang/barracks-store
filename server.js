const express = require("express");
const path = require("path");
const { neon } = require("@neondatabase/serverless");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;

const demoProducts = [
  { id: "tee-01", name: "Barracks Core Tee", category: "APPAREL", price: 49900, image: "", sizes: ["S","M","L","XL","2XL"], colors: ["Black","Olive","Sand"], description: "Everyday uniform. Heavyweight military-inspired streetwear." },
  { id: "tee-02", name: "Unit Operations Tee", category: "APPAREL", price: 54900, image: "", sizes: ["S","M","L","XL","2XL"], colors: ["Black","Olive"], description: "Built for the ones who show up." },
  { id: "cap-01", name: "Barracks Field Cap", category: "ACCESSORIES", price: 39900, image: "", sizes: ["One size"], colors: ["Black","Olive"], description: "Low-profile cap with an adjustable fit." },
  { id: "mug-01", name: "Barracks Camp Mug", category: "GEAR", price: 29900, image: "", sizes: ["One size"], colors: ["Black"], description: "Your daily fuel, on and off duty." }
];

app.get("/api/health", (_req,res) => res.json({ ok:true, database:!!sql }));
app.get("/api/products", async (_req,res) => {
  try {
    if (sql) {
      const rows = await sql`SELECT id, name, category, price, image_url AS image, sizes, colors, description FROM products WHERE active = true ORDER BY created_at DESC`;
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
      const [p] = await sql`SELECT id,name,price FROM products WHERE id = ${item.id} AND active = true`;
      if (!p || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) continue;
      orderItems.push({id:p.id,name:p.name,price:p.price,quantity:item.quantity,size:typeof item.size==="string"?item.size:null,color:typeof item.color==="string"?item.color:null});
      total += p.price * item.quantity;
    }
    if (!orderItems.length) return res.status(400).json({error:"No valid items in cart."});
    const [order] = await sql`INSERT INTO orders (customer_name, customer_email, shipping_address, payment_method, notes, items, total_centavos, status) VALUES (${customer.name},${customer.email},${address},${paymentMethod},${notes || ""},${JSON.stringify(orderItems)},${total},'pending') RETURNING id`;
    res.status(201).json({orderId:order.id,total,paymentMethod,status:"pending"});
  } catch (e) { console.error(e); res.status(500).json({error:"Order could not be placed."}); }
});
const port = process.env.PORT || 3000;
app.listen(port, () => console.log("Barracks Store listening on " + port));
