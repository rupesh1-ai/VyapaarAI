import React,{useEffect,useMemo,useRef,useState} from "react";
import {Mic,MicOff,LayoutDashboard,Package,Receipt,Users,ChartNoAxesCombined,Settings,ArrowUpRight,ArrowDownRight,Search,Bell,Plus,Send,Volume2,Sparkles,Check,AlertTriangle,Wallet,TrendingUp,Menu,X,LoaderCircle,RefreshCw} from "lucide-react";

const API="/api";
const apiFetch=(path,options={})=>fetch(API+path,{...options,headers:{...(options.headers||{}),...(localStorage.getItem("vyapaarai_token")?{Authorization:`Bearer ${localStorage.getItem("vyapaarai_token")}`}:{})}});
const money=n=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(n||0));
const initialProducts=[
 {name:"Rice",unit:"kg",stock:80,price:60},{name:"Wheat flour",unit:"kg",stock:45,price:42},{name:"Cooking oil",unit:"litre",stock:30,price:150},{name:"Biscuits",unit:"packet",stock:120,price:10},{name:"Sugar",unit:"kg",stock:55,price:45}
];
function AuthScreen({onAuth}){
 const [mode,setMode]=useState("login"),[name,setName]=useState(""),[shop,setShop]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function submit(e){e.preventDefault();setBusy(true);setError("");try{const r=await fetch(`${API}/auth/${mode}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(mode==="signup"?{name,shop_name:shop,email,password}:{email,password})});const j=await r.json();if(!r.ok)throw new Error(j.detail||"Authentication failed");onAuth(j);}catch(err){setError(err.message);}finally{setBusy(false);}}
 return <div className="auth-shell"><div className="auth-glow"/><div className="auth-card"><div className="auth-brand"><div className="brand-mark"><Sparkles size={23}/></div><div><b>Vyapaar<span>AI</span></b><small>SMART SHOPKEEPING</small></div></div><div className="auth-intro"><div className="eyebrow"><span/> YOUR BUSINESS, YOUR VOICE</div><h1>{mode==="login"?"Welcome back":"Create your shop account"}</h1><p>{mode==="login"?"Sign in to manage your business workspace.":"Start your own secure VyapaarAI workspace."}</p></div><div className="auth-tabs"><button type="button" className={mode==="login"?"selected":""} onClick={()=>{setMode("login");setError("")}}>Login</button><button type="button" className={mode==="signup"?"selected":""} onClick={()=>{setMode("signup");setError("")}}>Sign up</button></div><form onSubmit={submit} className="auth-form">{mode==="signup"&&<><label>Your name<input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Shop Owner" required minLength={2}/></label><label>Shop name<input value={shop} onChange={e=>setShop(e.target.value)} placeholder="e.g. My Kirana Store" required minLength={2}/></label></>}<label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" required minLength={8}/></label>{error&&<div className="auth-error">{error}</div>}<button className="auth-submit" disabled={busy}>{busy?"Please wait…":mode==="login"?"Sign in to VyapaarAI":"Create account"}<ArrowUpRight size={17}/></button></form><div className="auth-foot"><span><i/> Private shop workspace</span><span>Secure account access</span></div></div><div className="auth-caption">VOICE-FIRST BUSINESS MANAGEMENT FOR EVERY SHOP</div></div>
}

export default function App(){
 const [token,setToken]=useState(()=>localStorage.getItem("vyapaarai_token")||"");
 const [owner,setOwner]=useState(()=>{try{return JSON.parse(localStorage.getItem("vyapaarai_user")||"null")}catch{return null}});
 function handleAuth(payload){localStorage.setItem("vyapaarai_token",payload.access_token);localStorage.setItem("vyapaarai_user",JSON.stringify(payload.user));setToken(payload.access_token);setOwner(payload.user);}
 function logout(){localStorage.removeItem("vyapaarai_token");localStorage.removeItem("vyapaarai_user");setToken("");setOwner(null);setDash(null);setProducts([]);}
 const [tab,setTab]=useState("Overview"),[dash,setDash]=useState(null),[products,setProducts]=useState([]),[loading,setLoading]=useState(true);
 const [command,setCommand]=useState(""),[parsed,setParsed]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [question,setQuestion]=useState(""),[answer,setAnswer]=useState("Hi! I'm your VyapaarAI business assistant. Ask me about today's sales, inventory, low stock or expenses."),[chatBusy,setChatBusy]=useState(false);
 const [showAssistant,setShowAssistant]=useState(false),[listening,setListening]=useState(false),[mobileMenu,setMobileMenu]=useState(false),[profileMenu,setProfileMenu]=useState(false);
 const recognition=useRef(null);
 async function refresh(){
  setLoading(true);
  try{const [d,p]=await Promise.all([apiFetch("/dashboard"),apiFetch("/products")]);if(!d.ok||!p.ok)throw new Error("API unavailable");setDash(await d.json());setProducts(await p.json());}
  catch(e){setNotice("Backend is not connected yet. Start the app using the README instructions.");setDash({today_sales:0,today_expenses:0,estimated_net:0,transactions:0,low_stock_count:0,inventory_value:0,recent_sales:[],low_stock:[]});setProducts(initialProducts);}
  finally{setLoading(false);}
 }
 useEffect(()=>{if(token){apiFetch("/auth/me").then(r=>{if(!r.ok)throw new Error("Session expired");return r.json()}).then(setOwner).catch(logout);refresh();}},[token]);
 const stats=useMemo(()=>[
  {label:"Today's sales",value:money(dash?.today_sales),delta:"Recorded today",icon:Wallet,color:"blue"},
  {label:"Transactions",value:dash?.transactions??0,delta:"Sales recorded today",icon:Receipt,color:"violet"},
  {label:"Inventory value",value:money(dash?.inventory_value),delta:"Based on current stock",icon:Package,color:"mint"},
  {label:"Today's expenses",value:money(dash?.today_expenses),delta:"Recorded expenses",icon:TrendingUp,color:"amber"}
 ],[dash]);
 if(!token)return <AuthScreen onAuth={handleAuth}/>;
 async function interpret(){
  if(!command.trim())return;
  setBusy(true);setNotice("");setParsed(null);
  try{const r=await apiFetch("/interpret",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:command})});const j=await r.json();if(!r.ok)throw new Error(j.detail||"Could not process command");setParsed(j);}
  catch(e){setNotice(e.message);}
  finally{setBusy(false);}
 }
 async function confirmAction(){
  if(!parsed)return;setBusy(true);
  try{
   let endpoint="",body=parsed.data;
   if(parsed.intent==="sale")endpoint="/sales";
   else if(parsed.intent==="stock")endpoint="/products";
   else if(parsed.intent==="expense")endpoint="/expenses";
   else return;
   const r=await apiFetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const j=await r.json();if(!r.ok)throw new Error(j.detail||"Could not save transaction");
   setNotice(j.message||"Saved successfully.");setParsed(null);setCommand("");await refresh();
  }catch(e){setNotice(e.message);}finally{setBusy(false);}
 }
 function startVoice(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){setNotice("Browser voice recognition is unavailable. You can use Wispr Flow to dictate into the command box.");return;}
  const rec=new SR();rec.lang="en-IN";rec.interimResults=false;rec.maxAlternatives=1;
  rec.onresult=e=>{const t=e.results[0][0].transcript;setCommand(t);setListening(false);};
  rec.onerror=()=>{setListening(false);setNotice("Voice capture failed. Try again or use Wispr Flow dictation.");};
  rec.onend=()=>setListening(false);recognition.current=rec;setListening(true);rec.start();
 }
 async function ask(){
  if(!question.trim())return;setChatBusy(true);
  try{const r=await apiFetch("/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question})});const j=await r.json();setAnswer(j.answer||"I couldn't find an answer.");}
  catch(e){setAnswer("I can't reach the business assistant right now. Check that the backend is running.");}
  finally{setChatBusy(false);setQuestion("");}
 }
 const nav=[["Overview",LayoutDashboard],["Inventory",Package],["Sales",Receipt],["Customers",Users],["Expenses",ChartNoAxesCombined]];
 return <div className="app-shell">
  <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
  <aside className={`sidebar ${mobileMenu?"open":""}`}>
   <div className="brand"><div className="brand-mark"><Sparkles size={22}/></div><div><b>Vyapaar<span>AI</span></b><small>SMART SHOPKEEPING</small></div><button className="mobile-close" onClick={()=>setMobileMenu(false)}><X/></button></div>
   <div className="store-switch"><div className="store-avatar">K</div><div><b>{owner?.shop_name||"My Shop"}</b><small>Retail workspace</small></div><span className="online-dot"/></div>
   <div className="nav-label">WORKSPACE</div>
   {nav.map(([n,I])=><button key={n} className={`nav-item ${tab===n?"active":""}`} onClick={()=>{setTab(n);setMobileMenu(false)}}><I size={18}/>{n}{n==="Inventory"&&dash?.low_stock_count>0&&<em>{dash.low_stock_count}</em>}</button>)}
   <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><Sparkles size={17}/></div><b>Your AI shop assistant</b><p>Ask about sales, stock and your shop's performance.</p><button onClick={()=>setShowAssistant(true)}>Ask assistant <ArrowUpRight size={14}/></button></div><button className="nav-item"><Settings size={18}/>Settings</button><div className="profile"><div className="profile-avatar">KR</div><div className="profile-identity"><b>{owner?.name||"Shop Owner"}</b><small>{owner?.email||"Owner account"}</small></div><button className="profile-menu-trigger" aria-label="Open shop owner menu" aria-expanded={profileMenu} onClick={()=>setProfileMenu(v=>!v)}>•••</button>{profileMenu&&<div className="profile-menu"><button onClick={()=>{setProfileMenu(false);refresh();}}>Refresh business data</button><button onClick={()=>{setProfileMenu(false);setShowAssistant(true);}}>Open AI assistant</button><button onClick={()=>{setProfileMenu(false);setNotice("Your shop data is isolated from other owner accounts.");}}>About this workspace</button><button className="logout-action" onClick={logout}>Sign out</button></div>}</div></div>
  </aside>
  <main className="main">
   <header className="topbar"><button className="menu-toggle" onClick={()=>setMobileMenu(true)}><Menu/></button><div className="crumb">Workspace <span>/</span> {tab}</div><div className="top-actions"><div className="status-pill"><i/> All systems ready</div><button className="icon-button" aria-label="Notifications"><Bell size={18}/></button><div className="top-avatar">{(owner?.name||"S").slice(0,1).toUpperCase()}</div></div></header>
   <div className="content">
    <section className="welcome-row"><div><div className="eyebrow"><span/> YOUR BUSINESS AT A GLANCE</div><h1>{tab==="Overview"?"Good morning, Shopkeeper":tab}<span className="wave">✦</span></h1><p>Here's what's happening with your store today.</p></div><button className="refresh-btn" onClick={refresh}><RefreshCw size={15}/> Refresh data</button></section>
    {notice&&<div className="notice"><AlertTriangle size={17}/><span>{notice}</span><button onClick={()=>setNotice("")}><X size={15}/></button></div>}
    {tab==="Overview"&&dash?.demo_data&&<div className="notice demo-notice"><Sparkles size={17}/><span>Demo data is preloaded for your walkthrough. These are sample figures, not actual shop transactions. Add your own records to replace them.</span></div>}
    {tab==="Overview"&&<>
     <section className="hero-card"><div className="hero-copy"><div className="hero-tag"><Sparkles size={14}/> VOICE-FIRST BUSINESS ASSISTANT</div><h2>Your shop.<br/><span>Your voice.</span></h2><p>Skip the paperwork. Speak naturally and let VyapaarAI take care of your daily records.</p><button className="hero-cta" onClick={()=>document.getElementById("voicebox")?.scrollIntoView({behavior:"smooth"})}><Mic size={17}/> Record a sale <ArrowUpRight size={16}/></button></div><div className="hero-orbit"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="orb-core"><Mic size={45}/></div><div className="float-chip chip-one"><span/> Voice ready</div><div className="float-chip chip-two"><Sparkles size={15}/> AI powered</div><div className="float-chip chip-three">₹ Sales tracked</div></div><div className="hero-shine"/></section>
     <section className="stats-grid">{stats.map((s,i)=><div className={`stat-card stat-${s.color}`} key={s.label}><div className="stat-top"><div className="stat-icon"><s.icon size={19}/></div><span className="stat-menu">•••</span></div><small>{s.label}</small><strong>{s.value}</strong><div className="stat-foot"><span className="trend-dot"/>{s.delta}</div></div>)}</section>
     <section className="work-grid">
      <div className="panel voice-panel" id="voicebox"><div className="panel-head"><div><div className="section-kicker">THE FAST WAY TO RECORD</div><h3>Talk to your business</h3></div><span className="live-badge"><i/> LIVE INPUT</span></div><p className="muted">Try saying: “I sold 5 kg rice for 300 rupees.”</p><div className={`voice-stage ${listening?"listening":""}`}><div className="sound-rings"><span/><span/><span/></div><button className="mic-button" onClick={startVoice} aria-label="Start voice input">{listening?<MicOff size={25}/>:<Mic size={25}/>}</button><div><b>{listening?"Listening to you…":"Tap to speak"}</b><small>{listening?"Speak your transaction clearly":"Or type below / use Wispr Flow"}</small></div></div><div className="command-row"><input value={command} onChange={e=>setCommand(e.target.value)} onKeyDown={e=>e.key==="Enter"&&interpret()} placeholder="Type or dictate your sales command…"/><button onClick={interpret} disabled={busy||!command.trim()}>{busy?<LoaderCircle className="spin"/>:<ArrowUpRight/>}</button></div>{parsed&&<div className="parsed-card"><div className="parsed-title"><Check size={16}/> {parsed.reply}</div>{parsed.intent!=="question"&&<><div className="parsed-data">{Object.entries(parsed.data).map(([k,v])=><span key={k}><small>{k}</small><b>{v}</b></span>)}</div><button className="confirm-btn" onClick={confirmAction} disabled={busy}>{busy?"Saving…":"Confirm and save transaction"}</button></>}</div>}</div>
      <div className="panel assistant-panel"><div className="assistant-head"><div className="assistant-avatar"><Sparkles size={20}/></div><div><h3>VyapaarAI Assistant</h3><small><i/> Ready to help</small></div><span className="ai-label">AI</span></div><div className="assistant-message"><div className="tiny-bot"><Sparkles size={14}/></div><p>{answer}</p></div><div className="suggestions"><button onClick={()=>setQuestion("How much did I sell today?")}>Today's sales</button><button onClick={()=>setQuestion("What is low in stock?")}>Low stock</button><button onClick={()=>setQuestion("Show my inventory")}>Inventory</button></div><div className="ask-row"><input value={question} onChange={e=>setQuestion(e.target.value)} onKeyDown={e=>e.key==="Enter"&&ask()} placeholder="Ask about your business…"/><button onClick={ask} disabled={chatBusy||!question.trim()}>{chatBusy?<LoaderCircle className="spin"/>:<Send size={16}/>}</button></div><small className="assistant-foot">Answers are based on your saved shop records.</small></div>
     </section>
     <section className="bottom-grid"><div className="panel"><div className="panel-head"><div><div className="section-kicker">LATEST ACTIVITY</div><h3>Recent sales</h3></div><button className="text-link" onClick={()=>setTab("Sales")}>View all <ArrowUpRight size={14}/></button></div>{dash?.recent_sales?.length?dash.recent_sales.map(s=><div className="sale-row" key={s.id}><div className="product-thumb">{s.product_name.slice(0,1)}</div><div className="sale-info"><b>{s.product_name}</b><small>{s.quantity} units · {new Date(s.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</small></div><strong>{money(s.amount)}</strong><span className="sale-check"><Check size={14}/></span></div>):<div className="empty-state">No sales recorded today. Try your first voice transaction.</div>}</div><div className="panel stock-panel"><div className="panel-head"><div><div className="section-kicker">INVENTORY HEALTH</div><h3>Stock overview</h3></div><button className="text-link" onClick={()=>setTab("Inventory")}>Manage <ArrowUpRight size={14}/></button></div>{products.slice(0,5).map(p=><div className="stock-row" key={p.name}><div><b>{p.name}</b><small>{p.stock} {p.unit} available</small></div><div className="stock-track"><span style={{width:`${Math.min(100,p.stock)}%`}} className={p.stock<=10?"low":""}/></div><small className={p.stock<=10?"low-text":""}>{p.stock<=10?"Low":"Good"}</small></div>)}</div></section>
    </>}
    {tab==="Inventory"&&<section className="panel table-panel"><div className="panel-head"><div><div className="section-kicker">YOUR PRODUCTS</div><h3>Inventory management</h3></div></div><div className="table-wrap"><table><thead><tr><th>Product</th><th>Available stock</th><th>Unit price</th><th>Status</th></tr></thead><tbody>{products.map(p=><tr key={p.id||p.name}><td><b>{p.name}</b></td><td>{p.stock} {p.unit}</td><td>{money(p.price)}</td><td><span className={`table-status ${p.stock<=10?"warn":""}`}>{p.stock<=10?"Low stock":"In stock"}</span></td></tr>)}</tbody></table></div><p className="muted">To add stock, use the voice command box on the Overview page.</p></section>}
    {tab==="Sales"&&<section className="panel table-panel"><div className="panel-head"><div><div className="section-kicker">TRANSACTION HISTORY</div><h3>Sales records</h3></div></div>{dash?.recent_sales?.length?<div className="table-wrap"><table><thead><tr><th>Product</th><th>Quantity</th><th>Amount</th><th>Date</th></tr></thead><tbody>{dash.recent_sales.map(s=><tr key={s.id}><td>{s.product_name}</td><td>{s.quantity}</td><td>{money(s.amount)}</td><td>{new Date(s.created_at).toLocaleString()}</td></tr>)}</tbody></table></div>:<div className="empty-state">No sales yet. Record your first sale from Overview.</div>}</section>}
    {tab==="Customers"&&<section className="panel table-panel"><div className="panel-head"><div><div className="section-kicker">CUSTOMER RECORDS</div><h3>Customer ledger</h3></div></div><p className="muted">Customer credit tracking is part of the next development milestone. The current prototype focuses on the complete voice-to-sale workflow.</p></section>}
    {tab==="Expenses"&&<section className="panel table-panel"><div className="panel-head"><div><div className="section-kicker">SHOP COSTS</div><h3>Expense tracking</h3></div></div><p className="muted">Record an expense using the voice command input on the Overview page, for example: “I spent 200 on transport”.</p></section>}
    <footer>© 2026 VyapaarAI <span>Built for India's small businesses</span><span className="footer-live"><i/> Prototype online</span></footer>
   </div>
  </main>
  {showAssistant&&<div className="assistant-modal-backdrop" onClick={()=>setShowAssistant(false)}><div className="assistant-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setShowAssistant(false)}><X/></button><div className="assistant-avatar big"><Sparkles/></div><h2>Ask VyapaarAI</h2><p>Get answers about your shop's sales, inventory and expenses.</p><div className="modal-answer">{answer}</div><div className="ask-row"><input value={question} onChange={e=>setQuestion(e.target.value)} onKeyDown={e=>e.key==="Enter"&&ask()} placeholder="Ask a business question…"/><button onClick={ask}><Send size={16}/></button></div></div></div>}
 </div>
}
