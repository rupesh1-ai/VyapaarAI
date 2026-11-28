
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Mic, MicOff, LayoutDashboard, Package, Receipt, Users,
  ChartNoAxesCombined, Settings, ArrowUpRight, Bell, Send,
  Sparkles, Check, AlertTriangle, Wallet, TrendingUp, Menu,
  X, LoaderCircle, RefreshCw
} from "lucide-react";

import { supabase } from "./supabaseClient";
import { apiFetch } from "./supabaseApi";

const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(n || 0));

function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [shop, setShop] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      const r = await apiFetch(`/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "signup"
            ? { name, shop_name: shop, email, password }
            : { email, password }
        )
      });

      const result = await r.json();

      if (!r.ok) {
        throw new Error(result.detail || "Authentication failed.");
      }

      if (!result.access_token) {
        setError(
          result.message ||
          "Please confirm your email and then sign in."
        );
        return;
      }

      onAuth(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-glow" />

      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">
            <Sparkles size={23} />
          </div>
          <div>
            <b>Vyapaar<span>AI</span></b>
            <small>SMART SHOPKEEPING</small>
          </div>
        </div>

        <div className="auth-intro">
          <div className="eyebrow">
            <span /> YOUR BUSINESS, YOUR VOICE
          </div>
          <h1>
            {mode === "login"
              ? "Welcome back"
              : "Create your shop account"}
          </h1>
          <p>
            {mode === "login"
              ? "Sign in to manage your business workspace."
              : "Start your own secure VyapaarAI workspace."}
          </p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "selected" : ""}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Login
          </button>

          <button
            type="button"
            className={mode === "signup" ? "selected" : ""}
            onClick={() => {
              setMode("signup");
              setError("");
            }}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="auth-form">
          {mode === "signup" && (
            <>
              <label>
                Your name
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Shop Owner"
                  required
                  minLength={2}
                />
              </label>

              <label>
                Shop name
                <input
                  value={shop}
                  onChange={(e) => setShop(e.target.value)}
                  placeholder="e.g. My Kirana Store"
                  required
                  minLength={2}
                />
              </label>
            </>
          )}

          <label>
            Email address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              minLength={8}
            />
          </label>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-submit" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign in to VyapaarAI"
                : "Create account"}
            <ArrowUpRight size={17} />
          </button>
        </form>

        <div className="auth-foot">
          <span><i /> Private shop workspace</span>
          <span>Secure account access</span>
        </div>
      </div>

      <div className="auth-caption">
        VOICE-FIRST BUSINESS MANAGEMENT FOR EVERY SHOP
      </div>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState("");
  const [owner, setOwner] = useState(null);

  const [tab, setTab] = useState("Overview");
  const [dash, setDash] = useState(null);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [command, setCommand] = useState("");
  const [parsed, setParsed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(
    "Hi! I'm your VyapaarAI business assistant. Ask me about today's sales, inventory, low stock or expenses."
  );
  const [chatBusy, setChatBusy] = useState(false);

  const [showAssistant, setShowAssistant] = useState(false);
  const [listening, setListening] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [profileMenu, setProfileMenu] = useState(false);

  const recognition = useRef(null);

  // Restore the Supabase session when the app opens.
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;

      if (error) {
        setNotice(error.message);
        setLoading(false);
        return;
      }

      setToken(data.session?.access_token || "");
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setToken(session?.access_token || "");
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  function handleAuth(payload) {
    setToken(payload.access_token);
    setOwner(payload.user);
    setNotice("");
  }

  async function logout() {
    await supabase.auth.signOut();

    setToken("");
    setOwner(null);
    setDash(null);
    setProducts([]);
    setCustomers([]);
    setParsed(null);
    setCommand("");
    setNotice("");
  }

  async function refresh() {
    setLoading(true);

    try {
      const [dashboardResponse, productsResponse, customersResponse] =
        await Promise.all([
          apiFetch("/dashboard"),
          apiFetch("/products"),
          apiFetch("/customers")
        ]);

      const [dashboardData, productsData, customersData] =
        await Promise.all([
          dashboardResponse.json(),
          productsResponse.json(),
          customersResponse.json()
        ]);

      if (!dashboardResponse.ok) {
        throw new Error(
          dashboardData.detail || "Could not load dashboard."
        );
      }

      if (!productsResponse.ok) {
        throw new Error(
          productsData.detail || "Could not load inventory."
        );
      }

      setDash(dashboardData);
      setProducts(productsData);
      setCustomers(
        customersResponse.ok ? customersData : []
      );
    } catch (error) {
      setNotice(error.message);
    } finally {
      setLoading(false);
    }
  }

  // Load profile and business data after authentication.
  useEffect(() => {
    let active = true;

    if (!token) {
      setLoading(false);
      return;
    }

    async function loadAccount() {
      try {
        const response = await apiFetch("/auth/me");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.detail || "Could not load your account."
          );
        }

        if (!active) return;

        setOwner(data);
        await refresh();
      } catch (error) {
        if (active) {
          setNotice(error.message);
          setLoading(false);
        }
      }
    }

    loadAccount();

    return () => {
      active = false;
    };
  }, [token]);

  const stats = useMemo(() => [
    {
      label: "Today's sales",
      value: money(dash?.today_sales),
      delta: "Recorded today",
      icon: Wallet,
      color: "blue"
    },
    {
      label: "Transactions",
      value: dash?.transactions ?? 0,
      delta: "Sales recorded today",
      icon: Receipt,
      color: "violet"
    },
    {
      label: "Inventory value",
      value: money(dash?.inventory_value),
      delta: "Based on current stock",
      icon: Package,
      color: "mint"
    },
    {
      label: "Today's expenses",
      value: money(dash?.today_expenses),
      delta: "Recorded expenses",
      icon: TrendingUp,
      color: "amber"
    }
  ], [dash]);

  async function interpret() {
    if (!command.trim()) return;

    setBusy(true);
    setNotice("");
    setParsed(null);

    try {
      const r = await apiFetch("/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: command })
      });

      const data = await r.json();

      if (!r.ok) {
        throw new Error(data.detail || "Could not process command.");
      }

      setParsed(data);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmAction() {
    if (!parsed) return;

    setBusy(true);

    try {
      let endpoint;

      if (parsed.intent === "sale") {
        endpoint = "/sales";
      } else if (parsed.intent === "stock") {
        endpoint = "/products";
      } else if (parsed.intent === "expense") {
        endpoint = "/expenses";
      } else {
        throw new Error("Unsupported transaction type.");
      }

      const r = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data)
      });

      const data = await r.json();

      if (!r.ok) {
        throw new Error(data.detail || "Could not save transaction.");
      }

      setNotice(data.message || "Saved successfully.");
      setParsed(null);
      setCommand("");

      await refresh();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function startVoice() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setNotice(
        "Browser voice recognition is unavailable. You can use Wispr Flow to dictate into the command box."
      );
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setCommand(transcript);
      setListening(false);
    };

    rec.onerror = () => {
      setListening(false);
      setNotice("Voice capture failed. Please try again.");
    };

    rec.onend = () => setListening(false);

    recognition.current = rec;
    setListening(true);
    rec.start();
  }

  async function ask() {
    if (!question.trim()) return;

    setChatBusy(true);

    try {
      const r = await apiFetch("/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question })
      });

      const data = await r.json();

      if (!r.ok) {
        throw new Error(data.detail || "Assistant request failed.");
      }

      setAnswer(data.answer || "I couldn't find an answer.");
    } catch (error) {
      setAnswer(error.message);
    } finally {
      setChatBusy(false);
      setQuestion("");
    }
  }

  const nav = [
    ["Overview", LayoutDashboard],
    ["Inventory", Package],
    ["Sales", Receipt],
    ["Customers", Users],
    ["Expenses", ChartNoAxesCombined]
  ];

  if (!token) {
    return <AuthScreen onAuth={handleAuth} />;
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <aside className={`sidebar ${mobileMenu ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <Sparkles size={22} />
          </div>
          <div>
            <b>Vyapaar<span>AI</span></b>
            <small>SMART SHOPKEEPING</small>
          </div>
          <button
            className="mobile-close"
            onClick={() => setMobileMenu(false)}
          >
            <X />
          </button>
        </div>

        <div className="store-switch">
          <div className="store-avatar">K</div>
          <div>
            <b>{owner?.shop_name || "My Shop"}</b>
            <small>Retail workspace</small>
          </div>
          <span className="online-dot" />
        </div>

        <div className="nav-label">WORKSPACE</div>

        {nav.map(([name, Icon]) => (
          <button
            key={name}
            className={`nav-item ${tab === name ? "active" : ""}`}
            onClick={() => {
              setTab(name);
              setMobileMenu(false);
            }}
          >
            <Icon size={18} />
            {name}
            {name === "Inventory" && dash?.low_stock_count > 0 && (
              <em>{dash.low_stock_count}</em>
            )}
          </button>
        ))}

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">
              <Sparkles size={17} />
            </div>
            <b>Your AI shop assistant</b>
            <p>
              Ask about sales, stock and your shop's performance.
            </p>
            <button onClick={() => setShowAssistant(true)}>
              Ask assistant <ArrowUpRight size={14} />
            </button>
          </div>

          <button className="nav-item">
            <Settings size={18} /> Settings
          </button>

          <div className="profile">
            <div className="profile-avatar">KR</div>
            <div className="profile-identity">
              <b>{owner?.name || "Shop Owner"}</b>
              <small>{owner?.email || "Owner account"}</small>
            </div>

            <button
              className="profile-menu-trigger"
              aria-label="Open shop owner menu"
              aria-expanded={profileMenu}
              onClick={() => setProfileMenu(v => !v)}
            >
              •••
            </button>

            {profileMenu && (
              <div className="profile-menu">
                <button onClick={() => {
                  setProfileMenu(false);
                  refresh();
                }}>
                  Refresh business data
                </button>

                <button onClick={() => {
                  setProfileMenu(false);
                  setShowAssistant(true);
                }}>
                  Open AI assistant
                </button>

                <button onClick={() => {
                  setProfileMenu(false);
                  setNotice(
                    "Your shop data is isolated from other owner accounts."
                  );
                }}>
                  About this workspace
                </button>

                <button
                  className="logout-action"
                  onClick={logout}
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button
            className="menu-toggle"
            onClick={() => setMobileMenu(true)}
          >
            <Menu />
          </button>

          <div className="crumb">
            Workspace <span>/</span> {tab}
          </div>

          <div className="top-actions">
            <div className="status-pill">
              <i /> Supabase connected
            </div>

            <button className="icon-button" aria-label="Notifications">
              <Bell size={18} />
            </button>

            <div className="top-avatar">
              {(owner?.name || "S").slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>

        <div className="content">
          <section className="welcome-row">
            <div>
              <div className="eyebrow">
                <span /> YOUR BUSINESS AT A GLANCE
              </div>
              <h1>
                {tab === "Overview" ? "Good morning, Shopkeeper" : tab}
                <span className="wave">✦</span>
              </h1>
              <p>Here's what's happening with your store today.</p>
            </div>

            <button className="refresh-btn" onClick={refresh}>
              <RefreshCw size={15} /> Refresh data
            </button>
          </section>

          {notice && (
            <div className="notice">
              <AlertTriangle size={17} />
              <span>{notice}</span>
              <button onClick={() => setNotice("")}>
                <X size={15} />
              </button>
            </div>
          )}

          {loading && (
            <div className="notice">
              <LoaderCircle className="spin" size={17} />
              <span>Loading your Supabase business records…</span>
            </div>
          )}

          {tab === "Overview" && (
            <>
              <section className="hero-card">
                <div className="hero-copy">
                  <div className="hero-tag">
                    <Sparkles size={14} /> VOICE-FIRST BUSINESS ASSISTANT
                  </div>

                  <h2>
                    Your shop.<br />
                    <span>Your voice.</span>
                  </h2>

                  <p>
                    Skip the paperwork. Speak naturally and let
                    VyapaarAI take care of your daily records.
                  </p>

                  <button
                    className="hero-cta"
                    onClick={() =>
                      document.getElementById("voicebox")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    <Mic size={17} /> Record a sale
                    <ArrowUpRight size={16} />
                  </button>
                </div>

                <div className="hero-orbit">
                  <div className="orbit orbit-a" />
                  <div className="orbit orbit-b" />
                  <div className="orb-core">
                    <Mic size={45} />
                  </div>
                  <div className="float-chip chip-one">
                    <span /> Voice ready
                  </div>
                  <div className="float-chip chip-two">
                    <Sparkles size={15} /> AI powered
                  </div>
                  <div className="float-chip chip-three">
                    ₹ Sales tracked
                  </div>
                </div>

                <div className="hero-shine" />
              </section>

              <section className="stats-grid">
                {stats.map((stat) => (
                  <div
                    className={`stat-card stat-${stat.color}`}
                    key={stat.label}
                  >
                    <div className="stat-top">
                      <div className="stat-icon">
                        <stat.icon size={19} />
                      </div>
                      <span className="stat-menu">•••</span>
                    </div>

                    <small>{stat.label}</small>
                    <strong>{stat.value}</strong>

                    <div className="stat-foot">
                      <span className="trend-dot" />
                      {stat.delta}
                    </div>
                  </div>
                ))}
              </section>

              <section className="work-grid">
                <div className="panel voice-panel" id="voicebox">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">
                        THE FAST WAY TO RECORD
                      </div>
                      <h3>Talk to your business</h3>
                    </div>
                    <span className="live-badge">
                      <i /> LIVE INPUT
                    </span>
                  </div>

                  <p className="muted">
                    Try saying: “I sold 5 kg rice for 300 rupees.”
                  </p>

                  <div className={`voice-stage ${listening ? "listening" : ""}`}>
                    <div className="sound-rings">
                      <span />
                      <span />
                      <span />
                    </div>

                    <button
                      className="mic-button"
                      onClick={startVoice}
                      aria-label="Start voice input"
                    >
                      {listening
                        ? <MicOff size={25} />
                        : <Mic size={25} />}
                    </button>

                    <div>
                      <b>
                        {listening ? "Listening to you…" : "Tap to speak"}
                      </b>
                      <small>
                        {listening
                          ? "Speak your transaction clearly"
                          : "Or type below / use Wispr Flow"}
                      </small>
                    </div>
                  </div>

                  <div className="command-row">
                    <input
                      value={command}
                      onChange={e => setCommand(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && interpret()}
                      placeholder="Type or dictate your sales command…"
                    />

                    <button
                      onClick={interpret}
                      disabled={busy || !command.trim()}
                    >
                      {busy
                        ? <LoaderCircle className="spin" />
                        : <ArrowUpRight />}
                    </button>
                  </div>

                  {parsed && (
                    <div className="parsed-card">
                      <div className="parsed-title">
                        <Check size={16} /> {parsed.reply}
                      </div>

                      {parsed.intent !== "question" && (
                        <>
                          <div className="parsed-data">
                            {Object.entries(parsed.data).map(([key, value]) => (
                              <span key={key}>
                                <small>{key}</small>
                                <b>{value}</b>
                              </span>
                            ))}
                          </div>

                          <button
                            className="confirm-btn"
                            onClick={confirmAction}
                            disabled={busy}
                          >
                            {busy
                              ? "Saving…"
                              : "Confirm and save transaction"}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="panel assistant-panel">
                  <div className="assistant-head">
                    <div className="assistant-avatar">
                      <Sparkles size={20} />
                    </div>

                    <div>
                      <h3>VyapaarAI Assistant</h3>
                      <small><i /> Ready to help</small>
                    </div>

                    <span className="ai-label">AI</span>
                  </div>

                  <div className="assistant-message">
                    <div className="tiny-bot">
                      <Sparkles size={14} />
                    </div>
                    <p>{answer}</p>
                  </div>

                  <div className="suggestions">
                    <button onClick={() =>
                      setQuestion("How much did I sell today?")
                    }>
                      Today's sales
                    </button>

                    <button onClick={() =>
                      setQuestion("What is low in stock?")
                    }>
                      Low stock
                    </button>

                    <button onClick={() =>
                      setQuestion("Show my inventory")
                    }>
                      Inventory
                    </button>
                  </div>

                  <div className="ask-row">
                    <input
                      value={question}
                      onChange={e => setQuestion(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && ask()}
                      placeholder="Ask about your business…"
                    />

                    <button
                      onClick={ask}
                      disabled={chatBusy || !question.trim()}
                    >
                      {chatBusy
                        ? <LoaderCircle className="spin" />
                        : <Send size={16} />}
                    </button>
                  </div>

                  <small className="assistant-foot">
                    Answers are based on your saved shop records.
                  </small>
                </div>
              </section>

              <section className="bottom-grid">
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">LATEST ACTIVITY</div>
                      <h3>Recent sales</h3>
                    </div>

                    <button
                      className="text-link"
                      onClick={() => setTab("Sales")}
                    >
                      View all <ArrowUpRight size={14} />
                    </button>
                  </div>

                  {dash?.recent_sales?.length ? (
                    dash.recent_sales.map(sale => (
                      <div className="sale-row" key={sale.id}>
                        <div className="product-thumb">
                          {sale.product_name.slice(0, 1)}
                        </div>

                        <div className="sale-info">
                          <b>{sale.product_name}</b>
                          <small>
                            {sale.quantity} units ·{" "}
                            {new Date(sale.created_at).toLocaleTimeString(
                              [],
                              { hour: "2-digit", minute: "2-digit" }
                            )}
                          </small>
                        </div>

                        <strong>{money(sale.amount)}</strong>
                        <span className="sale-check">
                          <Check size={14} />
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="empty-state">
                      No sales recorded today. Try your first voice transaction.
                    </div>
                  )}
                </div>

                <div className="panel stock-panel">
                  <div className="panel-head">
                    <div>
                      <div className="section-kicker">INVENTORY HEALTH</div>
                      <h3>Stock overview</h3>
                    </div>

                    <button
                      className="text-link"
                      onClick={() => setTab("Inventory")}
                    >
                      Manage <ArrowUpRight size={14} />
                    </button>
                  </div>

                  {products.slice(0, 5).map(product => (
                    <div className="stock-row" key={product.id}>
                      <div>
                        <b>{product.name}</b>
                        <small>
                          {product.stock} {product.unit} available
                        </small>
                      </div>

                      <div className="stock-track">
                        <span
                          style={{
                            width: `${Math.min(100, Number(product.stock))}%`
                          }}
                          className={product.stock <= 10 ? "low" : ""}
                        />
                      </div>

                      <small className={
                        product.stock <= 10 ? "low-text" : ""
                      }>
                        {product.stock <= 10 ? "Low" : "Good"}
                      </small>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {tab === "Inventory" && (
            <section className="panel table-panel">
              <div className="panel-head">
                <div>
                  <div className="section-kicker">YOUR PRODUCTS</div>
                  <h3>Inventory management</h3>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Available stock</th>
                      <th>Unit price</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {products.map(product => (
                      <tr key={product.id}>
                        <td><b>{product.name}</b></td>
                        <td>{product.stock} {product.unit}</td>
                        <td>{money(product.price)}</td>
                        <td>
                          <span className={
                            `table-status ${product.stock <= 10 ? "warn" : ""}`
                          }>
                            {product.stock <= 10 ? "Low stock" : "In stock"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="muted">
                To add stock, use the voice command box on the Overview page.
              </p>
            </section>
          )}

          {tab === "Sales" && (
            <section className="panel table-panel">
              <div className="panel-head">
                <div>
                  <div className="section-kicker">TRANSACTION HISTORY</div>
                  <h3>Sales records</h3>
                </div>
              </div>

              {dash?.recent_sales?.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Quantity</th>
                        <th>Amount</th>
                        <th>Date</th>
                      </tr>
                    </thead>

                    <tbody>
                      {dash.recent_sales.map(sale => (
                        <tr key={sale.id}>
                          <td>{sale.product_name}</td>
                          <td>{sale.quantity}</td>
                          <td>{money(sale.amount)}</td>
                          <td>
                            {new Date(sale.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">No sales yet.</div>
              )}
            </section>
          )}

          {tab === "Customers" && (
            <section className="panel table-panel">
              <div className="panel-head">
                <div>
                  <div className="section-kicker">CUSTOMER RECORDS</div>
                  <h3>Customer ledger</h3>
                </div>
              </div>

              {customers.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Outstanding balance</th>
                      </tr>
                    </thead>

                    <tbody>
                      {customers.map(customer => (
                        <tr key={customer.id}>
                          <td>{customer.name}</td>
                          <td>{money(customer.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  No customer records yet.
                </div>
              )}
            </section>
          )}

          {tab === "Expenses" && (
            <section className="panel table-panel">
              <div className="panel-head">
                <div>
                  <div className="section-kicker">SHOP COSTS</div>
                  <h3>Expense tracking</h3>
                </div>
              </div>

              <p className="muted">
                Record an expense using the voice command input on the
                Overview page, for example: “I spent 200 on transport”.
              </p>
            </section>
          )}

          <footer>
            © 2026 VyapaarAI
            <span>Built for India's small businesses</span>
            <span className="footer-live">
              <i /> Prototype online
            </span>
          </footer>
        </div>
      </main>

      {showAssistant && (
        <div
          className="assistant-modal-backdrop"
          onClick={() => setShowAssistant(false)}
        >
          <div
            className="assistant-modal"
            onClick={e => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setShowAssistant(false)}
            >
              <X />
            </button>

            <div className="assistant-avatar big">
              <Sparkles />
            </div>

            <h2>Ask VyapaarAI</h2>
            <p>
              Get answers about your shop's sales, inventory and expenses.
            </p>

            <div className="modal-answer">{answer}</div>

            <div className="ask-row">
              <input
                value={question}
                onChange={e => setQuestion(e.target.value)}
                onKeyDown={e => e.key === "Enter" && ask()}
                placeholder="Ask a business question…"
              />

              <button onClick={ask} disabled={chatBusy}>
                {chatBusy
                  ? <LoaderCircle className="spin" />
                  : <Send size={16} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
