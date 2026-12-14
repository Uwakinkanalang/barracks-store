const $=id=>document.getElementById(id);
let password=sessionStorage.getItem("barracks-admin-key")||"",products=[],orders=[];
const money=n=>new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP"}).format(n/100);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function api(path,options={}){const r=await fetch(path,{...options,headers:{"Content-Type":"application/json","x-admin-password":password,...options.headers}});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||"Request failed");return data;}
async function boot(){const status=await fetch("/api/admin/status").then(r=>r.json());if(!status.configured){$("login-message").textContent="Admin access is not configured. Add ADMIN_PASSWORD to Railway Variables before signing in.";return;}if(password){try{await api("/api/admin/products");showDashboard();await refresh();}catch{password="";sessionStorage.removeItem("barracks-admin-key");}}}
function showDashboard(){$("login-view").hidden=true;$("dashboard").hidden=false;}
$("login-form").onsubmit=async e=>{e.preventDefault();password=$("admin-password").value;try{await api("/api/admin/products");sessionStorage.setItem("barracks-admin-key",password);$("login-message").textContent="";showDashboard();await refresh();}catch(err){password="";$("login-message").textContent=err.message;}};
$("logout").onclick=()=>{password="";sessionStorage.removeItem("barracks-admin-key");$("dashboard").hidden=true;$("login-view").hidden=false;$("admin-password").value="";};
async function refresh(){await Promise.all([loadProducts(),loadOrders()]);}
async function loadProducts(){products=await api("/api/admin/products");$("stat-products").textContent=products.filter(p=>p.active).length;$("stat-low").textContent=products.filter(p=>p.active&&p.stock<=5).length;$("product-rows").innerHTML=products.map(p=>"<tr><td><b>"+esc(p.name)+"</b><small>"+esc(p.id)+"</small></td><td>"+esc(p.category)+"</td><td>"+money(p.price)+"</td><td><span class='"+(p.stock<=5?"stock-low":"stock-ok")+"'>"+p.stock+"</span></td><td><span class='status-pill "+(p.active?"is-active":"is-hidden")+"'>"+(p.active?"ACTIVE":"ARCHIVED")+"</span></td><td><button class='table-action' data-edit='"+esc(p.id)+"'>EDIT</button>"+(p.active?"<button class='table-action danger' data-archive='"+esc(p.id)+"'>ARCHIVE</button>":"")+"</td></tr>").join("")||"<tr><td colspan='6'>No products in inventory.</td></tr>";$("product-rows").querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editProduct(b.dataset.edit));$("product-rows").querySelectorAll("[data-archive]").forEach(b=>b.onclick=async()=>{if(!confirm("Archive this product? It will disappear from the storefront."))return;try{await api("/api/admin/products/"+encodeURIComponent(b.dataset.archive),{method:"DELETE"});await loadProducts();}catch(e){alert(e.message);}});applyAdminProductFilters();}
async function loadOrders(){
 orders=await api("/api/admin/orders");
 $("stat-orders").textContent=orders.length;
 const counts=["pending","confirmed","processing","shipped","completed","cancelled"].map(s=>({status:s,count:orders.filter(o=>o.status===s).length}));
 $("order-summary").innerHTML=counts.map(x=>"<div class='order-count'><span>"+x.status.toUpperCase()+"</span><b>"+x.count+"</b></div>").join("");
 $("order-list").innerHTML=orders.map(o=>{
  const steps=["pending","confirmed","processing","shipped","completed"],current=steps.indexOf(o.status);
  const progress=o.status==="cancelled"?-1:current;
  const timeline=o.status==="cancelled"?"<span class='timeline-cancelled'>ORDER CANCELLED</span>":"<div class='order-timeline'>"+steps.map((s,i)=>"<span class='"+(i<=progress?"done":"")+(i===progress?" current":"")+"'>"+s+"</span>").join("")+"</div>";
  return "<article class='order-card' data-order-status='"+esc(o.status)+"'><div class='order-top'><div><b>ORDER #"+esc(o.id)+"</b><small>"+new Date(o.created_at).toLocaleString("en-PH")+"</small></div><div class='order-total'><strong>"+money(o.total_centavos)+"</strong><span class='status-pill order-status "+(o.status==="cancelled"?"is-hidden":o.status==="completed"?"is-active":"")+"'>"+esc(o.status).toUpperCase()+"</span></div></div>"+timeline+"<div class='order-customer'><b>"+esc(o.customer_name)+"</b><span>"+esc(o.customer_email)+"</span><span>"+esc(o.shipping_address)+"</span></div><div class='order-items'>"+(Array.isArray(o.items)?o.items.map(i=>esc(i.name)+" × "+i.quantity+(i.size?" · "+esc(i.size):"")+(i.color?" · "+esc(i.color):"")).join("<br>"):"")+"</div><div class='order-bottom'><span class='payment-label'>"+esc(o.payment_method)+"</span><div class='order-update'><select data-status='"+esc(o.id)+"' aria-label='Update status for order "+esc(o.id)+"' "+(o.status==="cancelled"?"disabled":"")+">"+["pending","confirmed","processing","shipped","completed","cancelled"].map(s=>"<option value='"+s+"'"+(o.status===s?" selected":"")+">"+s.toUpperCase()+"</option>").join("")+"</select><span class='update-hint'>UPDATE STATUS</span></div></div></article>";
 }).join("")||"<p class='admin-muted'>No customer orders yet. New checkouts will appear here.</p>";
 $("order-list").querySelectorAll("[data-status]").forEach(sel=>sel.onchange=async()=>{
  const previous=orders.find(o=>String(o.id)===sel.dataset.status)?.status;
  if(sel.value==="cancelled"&&!confirm("Cancel this order and restore its reserved stock?")){sel.value=previous;return;}
  const next=sel.value;sel.disabled=true;sel.classList.add("is-saving");
  try{const result=await api("/api/admin/orders/"+encodeURIComponent(sel.dataset.status),{method:"PATCH",body:JSON.stringify({status:next})});if(result.stockRestored)await loadProducts();await loadOrders();}
  catch(e){alert(e.message);await loadOrders();}
 });
 applyAdminOrderFilter();
}
function editProduct(id){const p=products.find(x=>x.id===id);if(p)openProduct(p);}
function openProduct(p=null){$("product-form").reset();$("product-message").textContent="";$("p-original-id").value=p?.id||"";$("p-id").value=p?.id||"";$("p-id").disabled=!!p;$("p-name").value=p?.name||"";$("p-category").value=p?.category||"APPAREL";$("p-price").value=p?(p.price/100).toFixed(2):"";$("p-stock").value=p?.stock??0;$("p-image").value=p?.image||"";$("p-sizes").value=(p?.sizes||[]).join(", ");$("p-colors").value=(p?.colors||[]).join(", ");$("p-description").value=p?.description||"";$("p-active").checked=p?.active!==false;$("form-title").innerHTML=p?"EDIT <em>PRODUCT</em>":"NEW <em>PRODUCT</em>";$("product-modal").classList.add("show");}
$("new-product").onclick=()=>openProduct();$("close-product").onclick=()=>$("product-modal").classList.remove("show");
$("product-form").onsubmit=async e=>{e.preventDefault();const original=$("p-original-id").value;const body={id:$("p-id").value.trim(),name:$("p-name").value.trim(),category:$("p-category").value.trim(),price:Math.round(Number($("p-price").value)*100),stock:Number($("p-stock").value),image:$("p-image").value.trim(),sizes:$("p-sizes").value.split(",").map(s=>s.trim()).filter(Boolean),colors:$("p-colors").value.split(",").map(s=>s.trim()).filter(Boolean),description:$("p-description").value.trim(),active:$("p-active").checked};try{await api(original?"/api/admin/products/"+encodeURIComponent(original):"/api/admin/products",{method:original?"PUT":"POST",body:JSON.stringify(body)});$("product-modal").classList.remove("show");await loadProducts();}catch(err){$("product-message").textContent=err.message;}};
$("refresh-orders").onclick=()=>loadOrders().catch(e=>alert(e.message));
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x===b));$("products-panel").hidden=b.dataset.tab!=="products";$("orders-panel").hidden=b.dataset.tab!=="orders";});
boot().catch(e=>$("login-message").textContent=e.message);

function applyAdminProductFilters(){const q=$("admin-product-search")?.value.trim().toLowerCase()||"";const mode=$("admin-product-filter")?.value||"all";document.querySelectorAll("#product-rows tr").forEach(row=>{const text=row.textContent.toLowerCase();const archived=row.querySelector(".is-hidden")!==null;row.hidden=!(text.includes(q)&&(mode==="all"||(mode==="active"&&!archived)||(mode==="archived"&&archived)));});}
function applyAdminOrderFilter(){const q=$("admin-order-search")?.value.trim().toLowerCase()||"";const status=$("admin-status-filter")?.value||"all";document.querySelectorAll("#order-list .order-card").forEach(card=>{card.hidden=!(card.textContent.toLowerCase().includes(q)&&(status==="all"||card.dataset.orderStatus===status));});}
$("admin-product-search")?.addEventListener("input",applyAdminProductFilters);
$("admin-product-filter")?.addEventListener("change",applyAdminProductFilters);
$("admin-order-search")?.addEventListener("input",applyAdminOrderFilter);
$("admin-status-filter")?.addEventListener("change",applyAdminOrderFilter);
