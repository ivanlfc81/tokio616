import React, { useState, useEffect, useCallback } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Building2, CreditCard, CalendarDays, Megaphone, Wrench, Users,
  UserCircle, ShieldCheck, LogOut, Plus, X, Check, Trash2, Flame,
  PartyPopper, Home, Lock, Eye, EyeOff,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  Supabase                                                           */
/*  El Project URL y la clave "anon/publishable" son seguras de tener  */
/*  en el código del cliente: el acceso real se controla con las       */
/*  políticas (RLS) que ya corriste en el SQL Editor de Supabase.      */
/* ------------------------------------------------------------------ */
const supabaseUrl = "https://pljkuwcroxlkskvmevdt.supabase.co";
const supabaseKey = "sb_publishable_aoTBNZcxA8-i61iAQPjieQ_L8mKjFgE";
const supabase = createClient(supabaseUrl, supabaseKey);

/* ------------------------------------------------------------------ */
/*  Config                                                             */
/* ------------------------------------------------------------------ */
const TOTAL_DEPTOS = 43;
const ADMIN_CODE = "TOKIO616-ADMIN"; // cámbialo por el tuyo
const YEAR = 2026;
const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const AREAS = [
  { id: "salon", label: "Salón de eventos", icon: PartyPopper },
  { id: "asador", label: "Zona de asador", icon: Flame },
];

const money = (n) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n);
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (iso) =>
  new Date(iso + "T00:00:00").toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

async function hashPassword(pw) {
  const enc = new TextEncoder().encode(pw);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ------------------------------------------------------------------ */
/*  Small UI atoms                                                     */
/* ------------------------------------------------------------------ */
function Pill({ tone = "neutral", children }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}
function Card({ title, eyebrow, children, className = "" }) {
  return (
    <div className={`card ${className}`}>
      {eyebrow && <div className="card-eyebrow">{eyebrow}</div>}
      {title && <h3 className="card-title">{title}</h3>}
      {children}
    </div>
  );
}
function Empty({ text }) {
  return <p className="empty">{text}</p>;
}

/* ------------------------------------------------------------------ */
/*  App                                                                 */
/* ------------------------------------------------------------------ */
export default function App() {
  const [booting, setBooting] = useState(true);
  const [users, setUsers] = useState([]);
  const [payments, setPayments] = useState([]); // filas: {depto, mes, status, fecha}
  const [reservations, setReservations] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [reports, setReports] = useState([]);
  const [cuota, setCuota] = useState(1850);

  const [currentUser, setCurrentUser] = useState(null);
  const [tab, setTab] = useState("resumen");
  const [authMode, setAuthMode] = useState("login");
  const [authError, setAuthError] = useState("");
  const [toast, setToast] = useState("");

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const loadAll = useCallback(async () => {
    const [u, p, r, a, rep, cfg] = await Promise.all([
      supabase.from("usuarios").select("*"),
      supabase.from("pagos").select("*"),
      supabase.from("reservaciones").select("*"),
      supabase.from("avisos").select("*").order("fecha", { ascending: false }),
      supabase.from("reportes").select("*").order("fecha", { ascending: false }),
      supabase.from("config").select("*").eq("clave", "cuota_mensual").single(),
    ]);
    setUsers(u.data || []);
    setPayments(p.data || []);
    setReservations(r.data || []);
    setAnnouncements(a.data || []);
    setReports(rep.data || []);
    if (cfg.data) setCuota(Number(cfg.data.valor));
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
      const savedId = localStorage.getItem("tokio616_session");
      if (savedId) {
        const { data } = await supabase.from("usuarios").select("*").eq("id", savedId).single();
        if (data) setCurrentUser(data);
      }
      setBooting(false);
    })();
  }, [loadAll]);

  const logout = () => {
    setCurrentUser(null);
    setTab("resumen");
    localStorage.removeItem("tokio616_session");
  };

  if (booting) {
    return (
      <div className="boot-screen">
        <Root />
        <div className="boot-mark">TOKIO 616</div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="app-shell">
        <Root />
        <AuthScreen
          users={users}
          onRegister={async (payload) => {
            setAuthError("");
            if (users.some((u) => u.email.toLowerCase() === payload.email.toLowerCase())) {
              setAuthError("Ese correo ya tiene una cuenta. Inicia sesión.");
              return;
            }
            if (payload.wantsAdmin && payload.adminCode !== ADMIN_CODE) {
              setAuthError("El código de administrador no es correcto.");
              return;
            }
            const password_hash = await hashPassword(payload.password);
            const { data, error } = await supabase
              .from("usuarios")
              .insert([{
                depto: payload.depto, nombre: payload.nombre, email: payload.email,
                telefono: payload.telefono, password_hash, share_contact: false,
                is_admin: payload.wantsAdmin,
              }])
              .select()
              .single();
            if (error) { setAuthError("No se pudo crear la cuenta. Intenta de nuevo."); return; }
            setUsers((prev) => [...prev, data]);
            setCurrentUser(data);
            localStorage.setItem("tokio616_session", data.id);
            flash(`Bienvenido(a), depto ${data.depto}`);
          }}
          onLogin={async (email, password) => {
            setAuthError("");
            const { data } = await supabase.from("usuarios").select("*").eq("email", email).single();
            if (!data) { setAuthError("Correo o contraseña incorrectos."); return; }
            const hash = await hashPassword(password);
            if (hash !== data.password_hash) { setAuthError("Correo o contraseña incorrectos."); return; }
            setCurrentUser(data);
            localStorage.setItem("tokio616_session", data.id);
          }}
          authMode={authMode}
          setAuthMode={setAuthMode}
          authError={authError}
        />
      </div>
    );
  }

  return (
    <div className="app-shell logged-in">
      <Root />
      <TopBar user={currentUser} onLogout={logout} />
      <div className="layout">
        <Sidebar tab={tab} setTab={setTab} isAdmin={currentUser.is_admin} />
        <main className="content">
          {tab === "resumen" && (
            <Resumen user={currentUser} payments={payments} reservations={reservations}
              announcements={announcements} reports={reports} cuota={cuota} />
          )}
          {tab === "pagos" && (
            <Pagos user={currentUser} payments={payments} reload={loadAll} cuota={cuota} flash={flash} />
          )}
          {tab === "reservas" && (
            <Reservas user={currentUser} reservations={reservations} reload={loadAll} flash={flash} />
          )}
          {tab === "avisos" && (
            <Avisos user={currentUser} announcements={announcements} reload={loadAll} flash={flash} />
          )}
          {tab === "reportes" && (
            <Reportes user={currentUser} reports={reports} reload={loadAll} flash={flash} />
          )}
          {tab === "directorio" && <Directorio users={users} />}
          {tab === "perfil" && (
            <Perfil user={currentUser} setCurrentUser={setCurrentUser} reload={loadAll} flash={flash} />
          )}
          {tab === "admin" && currentUser.is_admin && (
            <Admin users={users} payments={payments} reservations={reservations}
              cuota={cuota} reload={loadAll} flash={flash} />
          )}
        </main>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Estilos (idénticos a la versión de prueba)                         */
/* ------------------------------------------------------------------ */
function Root() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
      :root{
        --ink:#1C1D21; --paper:#F7F5F0; --paper-dim:#EDE8DD; --panel:#FFFFFF;
        --indigo:#232B4D; --indigo-dark:#161A30; --indigo-soft:#3A4270;
        --vermilion:#BF3B1F; --vermilion-soft:#E7DAD3;
        --moss:#4C6B4F; --moss-soft:#DCE6DC;
        --gold:#B8923D; --gold-soft:#EFE4C7;
        --line:#DDD6C6;
        --font-display:'Oswald',sans-serif; --font-body:'IBM Plex Sans',sans-serif; --font-mono:'IBM Plex Mono',monospace;
      }
      *{box-sizing:border-box;}
      .app-shell, .boot-screen{font-family:var(--font-body); color:var(--ink); background:var(--paper); min-height:100vh; width:100%;}
      .boot-screen{display:flex;align-items:center;justify-content:center;background:var(--indigo-dark);}
      .boot-mark{font-family:var(--font-display);color:#EFE9DB;letter-spacing:.35em;font-size:14px;text-transform:uppercase;opacity:.8;animation:pulse 1.4s ease-in-out infinite;}
      @keyframes pulse{0%,100%{opacity:.35}50%{opacity:.9}}
      .auth-wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(1200px 600px at 15% -10%, #2C355E 0%, var(--indigo-dark) 55%);padding:24px;}
      .plaque{width:100%;max-width:440px;background:var(--panel);border-radius:2px;overflow:hidden;box-shadow:0 30px 60px rgba(10,12,30,.45);}
      .plaque-head{background:var(--indigo-dark);color:#EFE9DB;padding:28px 28px 22px;position:relative;}
      .plaque-head::after{content:"";position:absolute;left:0;right:0;bottom:0;height:4px;background:var(--vermilion);}
      .plaque-eyebrow{font-family:var(--font-mono);font-size:11px;letter-spacing:.25em;text-transform:uppercase;color:#B7BEDD;margin-bottom:6px;}
      .plaque-title{font-family:var(--font-display);font-size:34px;letter-spacing:.08em;text-transform:uppercase;font-weight:600;line-height:1;}
      .plaque-sub{font-family:var(--font-body);font-size:13px;color:#C7CCE6;margin-top:8px;}
      .auth-tabs{display:flex;border-bottom:1px solid var(--line);}
      .auth-tab{flex:1;padding:14px;text-align:center;font-family:var(--font-display);letter-spacing:.06em;text-transform:uppercase;font-size:13px;background:var(--paper-dim);color:#8A8577;cursor:pointer;border:none;}
      .auth-tab.active{background:var(--panel);color:var(--ink);box-shadow:inset 0 -3px 0 var(--vermilion);}
      .auth-body{padding:26px 28px 30px;}
      .field{margin-bottom:14px;}
      .field label{display:block;font-family:var(--font-mono);font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6C6656;margin-bottom:6px;}
      .field input, .field select, .field textarea{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:2px;background:var(--paper);font-family:var(--font-body);font-size:14px;color:var(--ink);outline:none;}
      .field input:focus, .field select:focus, .field textarea:focus{border-color:var(--indigo);box-shadow:0 0 0 3px rgba(35,43,77,.12);}
      .row2{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
      .pw-wrap{position:relative;}
      .pw-wrap button{position:absolute;right:8px;top:8px;background:none;border:none;cursor:pointer;color:#9B9584;}
      .check-row{display:flex;align-items:center;gap:8px;font-size:13px;margin:10px 0;color:#4A4638;}
      .btn{font-family:var(--font-display);letter-spacing:.05em;text-transform:uppercase;font-size:13px;padding:12px 18px;border-radius:2px;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;justify-content:center;}
      .btn-primary{background:var(--vermilion);color:#fff;width:100%;}
      .btn-primary:hover{background:#A5341B;}
      .btn-ghost{background:transparent;color:var(--indigo);border:1px solid var(--indigo);}
      .btn-ghost:hover{background:var(--indigo);color:#fff;}
      .btn-mini{font-family:var(--font-mono);font-size:12px;padding:6px 10px;border-radius:2px;border:1px solid var(--line);background:#fff;cursor:pointer;}
      .btn-mini:hover{border-color:var(--indigo);}
      .auth-error{background:var(--vermilion-soft);color:#7A2A16;border:1px solid var(--vermilion);padding:9px 12px;border-radius:2px;font-size:13px;margin-bottom:14px;}
      .auth-foot{padding:16px 28px 24px;font-family:var(--font-mono);font-size:11.5px;color:#8A8577;border-top:1px solid var(--line);line-height:1.5;}
      .app-shell.logged-in{display:flex;flex-direction:column;}
      .topbar{display:flex;align-items:center;justify-content:space-between;background:var(--indigo-dark);color:#EFE9DB;padding:14px 24px;position:sticky;top:0;z-index:20;}
      .topbar-brand{display:flex;align-items:center;gap:10px;font-family:var(--font-display);letter-spacing:.1em;text-transform:uppercase;font-size:16px;}
      .topbar-brand .dot{width:8px;height:8px;background:var(--vermilion);border-radius:50%;}
      .topbar-user{display:flex;align-items:center;gap:14px;font-family:var(--font-mono);font-size:12.5px;color:#C7CCE6;}
      .topbar-user b{color:#fff;}
      .icon-btn{background:none;border:1px solid #3A4270;color:#EFE9DB;padding:7px 10px;border-radius:2px;cursor:pointer;display:flex;align-items:center;gap:6px;font-family:var(--font-mono);font-size:12px;}
      .icon-btn:hover{background:#3A4270;}
      .layout{display:flex;flex:1;min-height:0;}
      .sidebar{width:220px;flex-shrink:0;background:var(--indigo);color:#DADFF2;padding:18px 0;}
      .side-item{display:flex;align-items:center;gap:12px;padding:12px 22px;cursor:pointer;font-size:13.5px;border-left:3px solid transparent;font-family:var(--font-body);}
      .side-item .num{font-family:var(--font-mono);font-size:11px;color:#8890BC;width:18px;}
      .side-item:hover{background:var(--indigo-soft);}
      .side-item.active{background:var(--indigo-soft);border-left-color:var(--vermilion);color:#fff;}
      .side-item.active .num{color:var(--vermilion);}
      .side-divider{border-top:1px solid #333B63;margin:12px 22px;}
      .content{flex:1;padding:28px 32px 60px;min-width:0;}
      .page-head{margin-bottom:22px;}
      .page-eyebrow{font-family:var(--font-mono);font-size:11.5px;letter-spacing:.2em;text-transform:uppercase;color:var(--vermilion);margin-bottom:4px;}
      .page-title{font-family:var(--font-display);font-size:26px;text-transform:uppercase;letter-spacing:.03em;}
      .page-desc{color:#66604F;font-size:13.5px;margin-top:6px;max-width:640px;}
      .grid{display:grid;gap:16px;}
      .grid-3{grid-template-columns:repeat(3,1fr);}
      .grid-2{grid-template-columns:repeat(2,1fr);}
      @media (max-width:900px){.grid-3{grid-template-columns:1fr;} .grid-2{grid-template-columns:1fr;} .row2{grid-template-columns:1fr;}}
      .card{background:var(--panel);border:1px solid var(--line);border-radius:2px;padding:18px 20px;}
      .card-eyebrow{font-family:var(--font-mono);font-size:10.5px;letter-spacing:.15em;text-transform:uppercase;color:#9B9584;margin-bottom:6px;}
      .card-title{font-family:var(--font-display);font-size:15px;text-transform:uppercase;letter-spacing:.03em;margin-bottom:10px;}
      .pill{display:inline-block;font-family:var(--font-mono);font-size:11px;padding:3px 9px;border-radius:20px;letter-spacing:.03em;}
      .pill-ok{background:var(--moss-soft);color:#2E4A31;}
      .pill-warn{background:var(--gold-soft);color:#6B5220;}
      .pill-bad{background:var(--vermilion-soft);color:#7A2A16;}
      .pill-neutral{background:var(--paper-dim);color:#5A5545;}
      .empty{font-family:var(--font-mono);font-size:12.5px;color:#9B9584;padding:14px 0;}
      table{width:100%;border-collapse:collapse;font-size:13.5px;}
      th{text-align:left;font-family:var(--font-mono);font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#8A8577;padding:8px 10px;border-bottom:1px solid var(--line);}
      td{padding:10px;border-bottom:1px solid #EEE9DC;}
      tr:last-child td{border-bottom:none;}
      .list-item{padding:12px 0;border-bottom:1px solid #EEE9DC;}
      .list-item:last-child{border-bottom:none;}
      .li-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}
      .li-title{font-weight:600;font-size:14px;}
      .li-meta{font-family:var(--font-mono);font-size:11.5px;color:#9B9584;margin-top:2px;}
      .li-body{font-size:13.5px;color:#4A4638;margin-top:6px;line-height:1.5;}
      .form-panel{background:var(--panel);border:1px solid var(--line);border-radius:2px;padding:20px;margin-bottom:22px;}
      .form-title{font-family:var(--font-display);font-size:14px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:14px;}
      .area-toggle{display:flex;gap:10px;margin-bottom:14px;}
      .area-opt{flex:1;border:1px solid var(--line);padding:14px;border-radius:2px;cursor:pointer;text-align:center;font-size:13px;}
      .area-opt.active{border-color:var(--vermilion);background:var(--vermilion-soft);color:#7A2A16;}
      .area-opt svg{margin-bottom:6px;}
      .toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:var(--indigo-dark);color:#fff;padding:12px 20px;border-radius:2px;font-size:13px;font-family:var(--font-mono);box-shadow:0 10px 30px rgba(0,0,0,.3);z-index:50;}
      .stat-num{font-family:var(--font-mono);font-size:26px;font-weight:600;}
      .stat-label{font-size:12px;color:#66604F;margin-top:2px;}
      @media (max-width:820px){
        .layout{flex-direction:column;}
        .sidebar{width:100%;display:flex;overflow-x:auto;padding:10px 8px;gap:2px;}
        .side-item{white-space:nowrap;border-left:none;border-bottom:3px solid transparent;padding:10px 14px;}
        .side-item.active{border-left:none;border-bottom-color:var(--vermilion);}
        .side-divider{display:none;}
        .content{padding:20px;}
        .topbar-user span:not(.icon-btn){display:none;}
      }
    `}</style>
  );
}

/* ------------------------------------------------------------------ */
/*  Auth screen                                                        */
/* ------------------------------------------------------------------ */
function AuthScreen({ users, onRegister, onLogin, authMode, setAuthMode, authError }) {
  const [showPw, setShowPw] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [depto, setDepto] = useState("1");
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [wantsAdmin, setWantsAdmin] = useState(false);
  const [adminCode, setAdminCode] = useState("");
  const [localErr, setLocalErr] = useState("");
  const deptos = Array.from({ length: TOTAL_DEPTOS }, (_, i) => String(i + 1));

  return (
    <div className="auth-wrap">
      <div className="plaque">
        <div className="plaque-head">
          <div className="plaque-eyebrow">Panel de acceso · residentes</div>
          <div className="plaque-title">Tokio 616</div>
          <div className="plaque-sub">Administración del condominio · 43 departamentos</div>
        </div>
        <div className="auth-tabs">
          <button className={`auth-tab ${authMode === "login" ? "active" : ""}`} onClick={() => setAuthMode("login")}>Iniciar sesión</button>
          <button className={`auth-tab ${authMode === "register" ? "active" : ""}`} onClick={() => setAuthMode("register")}>Crear cuenta</button>
        </div>
        <div className="auth-body">
          {(authError || localErr) && <div className="auth-error">{authError || localErr}</div>}
          {authMode === "login" ? (
            <>
              <div className="field"><label>Correo electrónico</label><input type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="tu@correo.com" /></div>
              <div className="field">
                <label>Contraseña</label>
                <div className="pw-wrap">
                  <input type={showPw ? "text" : "password"} value={loginPw} onChange={(e) => setLoginPw(e.target.value)} placeholder="••••••••" />
                  <button type="button" onClick={() => setShowPw((s) => !s)}>{showPw ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                </div>
              </div>
              <button className="btn btn-primary" onClick={() => onLogin(loginEmail, loginPw)}><Lock size={14} /> Ingresar</button>
            </>
          ) : (
            <>
              <div className="row2">
                <div className="field"><label>Departamento</label><select value={depto} onChange={(e) => setDepto(e.target.value)}>{deptos.map((d) => <option key={d} value={d}>Depto {d}</option>)}</select></div>
                <div className="field"><label>Teléfono (opcional)</label><input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="55 0000 0000" /></div>
              </div>
              <div className="field"><label>Nombre completo</label><input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre y apellido" /></div>
              <div className="field"><label>Correo electrónico</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" /></div>
              <div className="row2">
                <div className="field"><label>Contraseña</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" /></div>
                <div className="field"><label>Confirmar contraseña</label><input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repite la contraseña" /></div>
              </div>
              <label className="check-row"><input type="checkbox" checked={wantsAdmin} onChange={(e) => setWantsAdmin(e.target.checked)} /> Soy parte de la administración</label>
              {wantsAdmin && (
                <div className="field"><label>Código de administrador</label><input value={adminCode} onChange={(e) => setAdminCode(e.target.value)} placeholder="Código proporcionado por la mesa directiva" /></div>
              )}
              <button className="btn btn-primary" onClick={() => {
                setLocalErr("");
                if (!nombre.trim() || !email.trim() || !password) { setLocalErr("Completa nombre, correo y contraseña."); return; }
                if (password.length < 6) { setLocalErr("La contraseña debe tener al menos 6 caracteres."); return; }
                if (password !== confirm) { setLocalErr("Las contraseñas no coinciden."); return; }
                onRegister({ depto, nombre: nombre.trim(), email: email.trim(), telefono: telefono.trim(), password, wantsAdmin, adminCode });
              }}><Home size={14} /> Crear mi cuenta de depto {depto}</button>
            </>
          )}
        </div>
        <div className="auth-foot">
          {users.length}/{TOTAL_DEPTOS} departamentos con al menos una cuenta registrada. Tus datos se guardan en la
          base de datos del condominio y son visibles para el resto de los residentes y la administración (nombre,
          depto, pagos, reservas y reportes); tu contraseña se guarda cifrada.
        </div>
      </div>
    </div>
  );
}

function TopBar({ user, onLogout }) {
  return (
    <div className="topbar">
      <div className="topbar-brand"><span className="dot" /> Tokio 616</div>
      <div className="topbar-user">
        <span>Depto <b>{user.depto}</b> · {user.nombre.split(" ")[0]}{user.is_admin ? " · Admin" : ""}</span>
        <button className="icon-btn" onClick={onLogout}><LogOut size={14} /> Salir</button>
      </div>
    </div>
  );
}

function Sidebar({ tab, setTab, isAdmin }) {
  const items = [
    { id: "resumen", label: "Resumen", icon: Home, num: "01" },
    { id: "pagos", label: "Mantenimiento", icon: CreditCard, num: "02" },
    { id: "reservas", label: "Reservaciones", icon: CalendarDays, num: "03" },
    { id: "avisos", label: "Avisos", icon: Megaphone, num: "04" },
    { id: "reportes", label: "Reportes", icon: Wrench, num: "05" },
    { id: "directorio", label: "Directorio", icon: Users, num: "06" },
    { id: "perfil", label: "Mi perfil", icon: UserCircle, num: "07" },
  ];
  return (
    <nav className="sidebar">
      {items.map((it) => (
        <div key={it.id} className={`side-item ${tab === it.id ? "active" : ""}`} onClick={() => setTab(it.id)}>
          <span className="num">{it.num}</span><it.icon size={16} /> {it.label}
        </div>
      ))}
      {isAdmin && (
        <>
          <div className="side-divider" />
          <div className={`side-item ${tab === "admin" ? "active" : ""}`} onClick={() => setTab("admin")}>
            <span className="num">08</span><ShieldCheck size={16} /> Administración
          </div>
        </>
      )}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/*  Resumen                                                             */
/* ------------------------------------------------------------------ */
function Resumen({ user, payments, reservations, announcements, reports, cuota }) {
  const now = new Date();
  const monthKey = `${YEAR}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const myPago = payments.find((p) => p.depto === user.depto && p.mes === monthKey);
  const status = myPago?.status || "pendiente";

  const myUpcoming = reservations
    .filter((r) => r.depto === user.depto && r.fecha >= today())
    .sort((a, b) => a.fecha.localeCompare(b.fecha))[0];

  const myOpenReports = reports.filter((r) => r.depto === user.depto && r.estado !== "Resuelto").length;

  return (
    <div>
      <div className="page-head">
        <div className="page-eyebrow">Depto {user.depto} · {YEAR}</div>
        <h2 className="page-title">Resumen</h2>
        <p className="page-desc">Estado general de tu cuenta, próximas reservaciones y últimos avisos del condominio.</p>
      </div>
      <div className="grid grid-3" style={{ marginBottom: 20 }}>
        <Card eyebrow={MESES[now.getMonth()] + " " + YEAR} title="Cuota de mantenimiento">
          <Pill tone={status === "pagado" ? "ok" : status === "por-confirmar" ? "warn" : "bad"}>
            {status === "pagado" ? "Pagado" : status === "por-confirmar" ? "Por confirmar" : "Pendiente"}
          </Pill>
          <div className="stat-num" style={{ marginTop: 10 }}>{money(cuota)}</div>
          <div className="stat-label">cuota mensual vigente</div>
        </Card>
        <Card eyebrow="Áreas comunes" title="Próxima reservación">
          {myUpcoming ? (
            <><div className="li-title">{AREAS.find((a) => a.id === myUpcoming.area)?.label}</div><div className="li-meta">{fmtDate(myUpcoming.fecha)}</div></>
          ) : (<Empty text="No tienes reservaciones próximas. Reserva el salón o el asador desde el menú." />)}
        </Card>
        <Card eyebrow="Mantenimiento de áreas comunes" title="Reportes de tu depto">
          <div className="stat-num">{myOpenReports}</div>
          <div className="stat-label">reporte(s) abiertos</div>
        </Card>
      </div>
      <Card eyebrow="Comunicados" title="Avisos recientes">
        {announcements.length === 0 ? (<Empty text="La administración aún no ha publicado avisos." />) : (
          announcements.slice(0, 3).map((a) => (
            <div className="list-item" key={a.id}>
              <div className="li-head"><span className="li-title">{a.titulo}</span><span className="li-meta">{fmtDate(a.fecha)}</span></div>
              <div className="li-body">{a.cuerpo}</div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Pagos                                                               */
/* ------------------------------------------------------------------ */
function Pagos({ user, payments, reload, cuota, flash }) {
  const myPayments = payments.filter((p) => p.depto === user.depto);
  const getStatus = (key) => myPayments.find((p) => p.mes === key)?.status || "pendiente";

  const registrarPago = async (mes) => {
    const { error } = await supabase.from("pagos").upsert(
      { depto: user.depto, mes, status: "por-confirmar", fecha: today() },
      { onConflict: "depto,mes" }
    );
    if (error) { flash("No se pudo registrar el pago"); return; }
    await reload();
    flash("Pago registrado, en espera de confirmación");
  };

  const pendientes = MESES.filter((_, i) => getStatus(`${YEAR}-${String(i + 1).padStart(2, "0")}`) === "pendiente").length;

  return (
    <div>
      <div className="page-head">
        <div className="page-eyebrow">Depto {user.depto}</div>
        <h2 className="page-title">Mantenimiento</h2>
        <p className="page-desc">Cuota mensual: <b>{money(cuota)}</b>. Registra tu pago y la administración lo confirmará. Adeudo actual: <b>{money(pendientes * cuota)}</b> ({pendientes} mes(es)).</p>
      </div>
      <Card>
        <table>
          <thead><tr><th>Mes</th><th>Estado</th><th>Fecha</th><th></th></tr></thead>
          <tbody>
            {MESES.map((m, i) => {
              const key = `${YEAR}-${String(i + 1).padStart(2, "0")}`;
              const status = getStatus(key);
              const rec = myPayments.find((p) => p.mes === key);
              return (
                <tr key={key}>
                  <td>{m} {YEAR}</td>
                  <td><Pill tone={status === "pagado" ? "ok" : status === "por-confirmar" ? "warn" : "bad"}>{status === "pagado" ? "Pagado" : status === "por-confirmar" ? "Por confirmar" : "Pendiente"}</Pill></td>
                  <td style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}>{rec?.fecha ? fmtDate(rec.fecha) : "—"}</td>
                  <td>
                    {status === "pendiente" && <button className="btn-mini" onClick={() => registrarPago(key)}>Registrar pago</button>}
                    {status === "por-confirmar" && <span className="li-meta">Esperando confirmación</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Reservas                                                            */
/* ------------------------------------------------------------------ */
function Reservas({ user, reservations, reload, flash }) {
  const [area, setArea] = useState("salon");
  const [fecha, setFecha] = useState("");
  const upcoming = reservations.filter((r) => r.fecha >= today()).sort((a, b) => a.fecha.localeCompare(b.fecha));

  const crear = async () => {
    if (!fecha) { flash("Elige una fecha para reservar"); return; }
    const { error } = await supabase.from("reservaciones").insert([{ area, fecha, depto: user.depto, nombre: user.nombre }]);
    if (error) { flash(error.code === "23505" ? "Esa área ya está reservada ese día" : "No se pudo reservar"); return; }
    setFecha("");
    await reload();
    flash("Reservación confirmada");
  };

  const cancelar = async (id) => {
    await supabase.from("reservaciones").delete().eq("id", id);
    await reload();
    flash("Reservación cancelada");
  };

  return (
    <div>
      <div className="page-head">
        <div className="page-eyebrow">Áreas comunes</div>
        <h2 className="page-title">Reservaciones</h2>
        <p className="page-desc">Reserva el salón de eventos o la zona de asador por día completo. Solo un depto puede usar cada área por fecha.</p>
      </div>
      <div className="form-panel">
        <div className="form-title">Nueva reservación</div>
        <div className="area-toggle">
          {AREAS.map((a) => (
            <div key={a.id} className={`area-opt ${area === a.id ? "active" : ""}`} onClick={() => setArea(a.id)}>
              <a.icon size={20} /><div>{a.label}</div>
            </div>
          ))}
        </div>
        <div className="row2">
          <div className="field"><label>Fecha</label><input type="date" min={today()} value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
          <div className="field" style={{ display: "flex", alignItems: "flex-end" }}>
            <button className="btn btn-primary" style={{ width: "100%" }} onClick={crear}><Plus size={14} /> Reservar</button>
          </div>
        </div>
      </div>
      <Card title="Próximas reservaciones del condominio">
        {upcoming.length === 0 ? (<Empty text="No hay reservaciones próximas. Sé el primero en apartar el salón o el asador." />) : (
          upcoming.map((r) => (
            <div className="list-item" key={r.id}>
              <div className="li-head"><span className="li-title">{AREAS.find((a) => a.id === r.area)?.label} — Depto {r.depto}</span><span className="li-meta">{fmtDate(r.fecha)}</span></div>
              <div className="li-body" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{r.nombre}</span>
                {r.depto === user.depto && <button className="btn-mini" onClick={() => cancelar(r.id)}><Trash2 size={12} /> Cancelar</button>}
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Avisos                                                              */
/* ------------------------------------------------------------------ */
function Avisos({ user, announcements, reload, flash }) {
  const [titulo, setTitulo] = useState("");
  const [cuerpo, setCuerpo] = useState("");
  const publicar = async () => {
    if (!titulo.trim() || !cuerpo.trim()) { flash("Escribe un título y un mensaje"); return; }
    await supabase.from("avisos").insert([{ titulo: titulo.trim(), cuerpo: cuerpo.trim(), autor: user.nombre }]);
    setTitulo(""); setCuerpo("");
    await reload();
    flash("Aviso publicado");
  };
  return (
    <div>
      <div className="page-head">
        <div className="page-eyebrow">Comunicados</div>
        <h2 className="page-title">Avisos</h2>
        <p className="page-desc">Comunicados oficiales de la administración para los 43 departamentos.</p>
      </div>
      {user.is_admin && (
        <div className="form-panel">
          <div className="form-title">Publicar aviso</div>
          <div className="field"><label>Título</label><input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Corte de agua programado" /></div>
          <div className="field"><label>Mensaje</label><textarea rows={3} value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} placeholder="Detalles para los residentes..." /></div>
          <button className="btn btn-primary" onClick={publicar}><Megaphone size={14} /> Publicar</button>
        </div>
      )}
      <Card>
        {announcements.length === 0 ? (<Empty text="Aún no hay avisos publicados." />) : (
          announcements.map((a) => (
            <div className="list-item" key={a.id}>
              <div className="li-head"><span className="li-title">{a.titulo}</span><span className="li-meta">{fmtDate(a.fecha)}</span></div>
              <div className="li-body">{a.cuerpo}</div>
              <div className="li-meta" style={{ marginTop: 6 }}>— {a.autor}, administración</div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Reportes                                                            */
/* ------------------------------------------------------------------ */
function Reportes({ user, reports, reload, flash }) {
  const [ubicacion, setUbicacion] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const crear = async () => {
    if (!ubicacion.trim() || !descripcion.trim()) { flash("Describe la falla y su ubicación"); return; }
    await supabase.from("reportes").insert([{ depto: user.depto, nombre: user.nombre, ubicacion: ubicacion.trim(), descripcion: descripcion.trim(), estado: "Pendiente" }]);
    setUbicacion(""); setDescripcion("");
    await reload();
    flash("Reporte enviado a mantenimiento");
  };
  const cambiarEstado = async (id, estado) => {
    await supabase.from("reportes").update({ estado }).eq("id", id);
    await reload();
  };
  const toneFor = (e) => (e === "Resuelto" ? "ok" : e === "En proceso" ? "warn" : "bad");
  return (
    <div>
      <div className="page-head">
        <div className="page-eyebrow">Áreas comunes</div>
        <h2 className="page-title">Reportes de mantenimiento</h2>
        <p className="page-desc">Reporta fallas en elevadores, alumbrado, jardín, alberca u otras áreas comunes.</p>
      </div>
      <div className="form-panel">
        <div className="form-title">Nuevo reporte</div>
        <div className="field"><label>Ubicación / área</label><input value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} placeholder="Elevador B, planta baja" /></div>
        <div className="field"><label>Descripción</label><textarea rows={3} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Describe qué está fallando..." /></div>
        <button className="btn btn-primary" onClick={crear}><Wrench size={14} /> Enviar reporte</button>
      </div>
      <Card>
        {reports.length === 0 ? (<Empty text="No hay reportes registrados." />) : (
          reports.map((r) => (
            <div className="list-item" key={r.id}>
              <div className="li-head"><span className="li-title">{r.ubicacion} — Depto {r.depto}</span><span className="li-meta">{fmtDate(r.fecha)}</span></div>
              <div className="li-body">{r.descripcion}</div>
              <div className="li-head" style={{ marginTop: 8 }}>
                <Pill tone={toneFor(r.estado)}>{r.estado}</Pill>
                {user.is_admin && (
                  <select value={r.estado} onChange={(e) => cambiarEstado(r.id, e.target.value)} style={{ fontFamily: "var(--font-mono)", fontSize: 12, padding: "4px 6px" }}>
                    <option>Pendiente</option><option>En proceso</option><option>Resuelto</option>
                  </select>
                )}
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Directorio                                                          */
/* ------------------------------------------------------------------ */
function Directorio({ users }) {
  const sorted = [...users].sort((a, b) => Number(a.depto) - Number(b.depto));
  return (
    <div>
      <div className="page-head">
        <div className="page-eyebrow">{users.length} residente(s) registrados</div>
        <h2 className="page-title">Directorio</h2>
        <p className="page-desc">Vecinos con cuenta activa en la plataforma. El contacto solo se muestra si el residente decidió compartirlo.</p>
      </div>
      <Card>
        {sorted.length === 0 ? (<Empty text="Aún no hay residentes registrados." />) : (
          <table>
            <thead><tr><th>Depto</th><th>Nombre</th><th>Contacto</th></tr></thead>
            <tbody>
              {sorted.map((u) => (
                <tr key={u.id}>
                  <td style={{ fontFamily: "var(--font-mono)" }}>{u.depto}</td>
                  <td>{u.nombre}{u.is_admin ? " · Admin" : ""}</td>
                  <td className="li-meta">{u.share_contact ? (<>{u.email}{u.telefono ? ` · ${u.telefono}` : ""}</>) : "Privado"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Perfil                                                              */
/* ------------------------------------------------------------------ */
function Perfil({ user, setCurrentUser, reload, flash }) {
  const [nombre, setNombre] = useState(user.nombre);
  const [telefono, setTelefono] = useState(user.telefono || "");
  const [shareContact, setShareContact] = useState(user.share_contact);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");

  const guardar = async () => {
    const { data, error } = await supabase
      .from("usuarios")
      .update({ nombre: nombre.trim() || user.nombre, telefono: telefono.trim(), share_contact: shareContact })
      .eq("id", user.id).select().single();
    if (error) { flash("No se pudo guardar"); return; }
    setCurrentUser(data);
    await reload();
    flash("Perfil actualizado");
  };

  const cambiarPw = async () => {
    const curHash = await hashPassword(curPw);
    if (curHash !== user.password_hash) { flash("La contraseña actual no coincide"); return; }
    if (newPw.length < 6) { flash("La nueva contraseña debe tener al menos 6 caracteres"); return; }
    const newHash = await hashPassword(newPw);
    const { data, error } = await supabase.from("usuarios").update({ password_hash: newHash }).eq("id", user.id).select().single();
    if (error) { flash("No se pudo actualizar"); return; }
    setCurrentUser(data);
    setCurPw(""); setNewPw("");
    flash("Contraseña actualizada");
  };

  return (
    <div>
      <div className="page-head">
        <div className="page-eyebrow">Depto {user.depto}</div>
        <h2 className="page-title">Mi perfil</h2>
        <p className="page-desc">Actualiza tus datos de contacto y tu contraseña.</p>
      </div>
      <div className="grid grid-2">
        <Card title="Datos personales">
          <div className="field"><label>Nombre completo</label><input value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
          <div className="field"><label>Correo (no editable)</label><input value={user.email} disabled style={{ opacity: .6 }} /></div>
          <div className="field"><label>Teléfono</label><input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="55 0000 0000" /></div>
          <label className="check-row"><input type="checkbox" checked={shareContact} onChange={(e) => setShareContact(e.target.checked)} /> Mostrar mi correo y teléfono en el directorio de vecinos</label>
          <button className="btn btn-ghost" onClick={guardar}><Check size={14} /> Guardar cambios</button>
        </Card>
        <Card title="Seguridad">
          <div className="field"><label>Contraseña actual</label><input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} /></div>
          <div className="field"><label>Nueva contraseña</label><input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} /></div>
          <button className="btn btn-ghost" onClick={cambiarPw}><Lock size={14} /> Actualizar contraseña</button>
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Admin                                                               */
/* ------------------------------------------------------------------ */
function Admin({ users, payments, reservations, cuota, reload, flash }) {
  const [cuotaInput, setCuotaInput] = useState(cuota);
  const pendientesConfirmar = payments.filter((p) => p.status === "por-confirmar");

  const confirmarPago = async (depto, mes, aprobar) => {
    await supabase.from("pagos").upsert({ depto, mes, status: aprobar ? "pagado" : "pendiente", fecha: today() }, { onConflict: "depto,mes" });
    await reload();
    flash(aprobar ? "Pago confirmado" : "Pago rechazado");
  };

  const guardarCuota = async () => {
    await supabase.from("config").update({ valor: String(Number(cuotaInput) || cuota) }).eq("clave", "cuota_mensual");
    await reload();
    flash("Cuota actualizada");
  };

  const cancelarReserva = async (id) => {
    await supabase.from("reservaciones").delete().eq("id", id);
    await reload();
    flash("Reservación eliminada");
  };

  return (
    <div>
      <div className="page-head">
        <div className="page-eyebrow">Solo administración</div>
        <h2 className="page-title">Panel de administración</h2>
        <p className="page-desc">Confirma pagos, ajusta la cuota y gestiona las reservaciones de todo el condominio.</p>
      </div>
      <div className="grid grid-3" style={{ marginBottom: 18 }}>
        <Card title="Cuota mensual">
          <div className="field"><input type="number" value={cuotaInput} onChange={(e) => setCuotaInput(e.target.value)} /></div>
          <button className="btn-mini" onClick={guardarCuota}>Guardar</button>
        </Card>
        <Card title="Residentes registrados">
          <div className="stat-num">{users.length}/{TOTAL_DEPTOS}</div>
          <div className="stat-label">departamentos con cuenta</div>
        </Card>
        <Card title="Pagos por confirmar">
          <div className="stat-num">{pendientesConfirmar.length}</div>
          <div className="stat-label">en espera de revisión</div>
        </Card>
      </div>
      <Card title="Confirmar pagos" className="card" style={{ marginBottom: 18 }}>
        {pendientesConfirmar.length === 0 ? (<Empty text="No hay pagos esperando confirmación." />) : (
          pendientesConfirmar.map((p, i) => (
            <div className="list-item" key={i}>
              <div className="li-head">
                <span className="li-title">Depto {p.depto} — {p.mes}</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className="btn-mini" onClick={() => confirmarPago(p.depto, p.mes, true)}><Check size={12} /> Confirmar</button>
                  <button className="btn-mini" onClick={() => confirmarPago(p.depto, p.mes, false)}><X size={12} /> Rechazar</button>
                </div>
              </div>
            </div>
          ))
        )}
      </Card>
      <Card title="Todas las reservaciones futuras">
        {reservations.filter((r) => r.fecha >= today()).length === 0 ? (<Empty text="No hay reservaciones próximas." />) : (
          reservations.filter((r) => r.fecha >= today()).sort((a, b) => a.fecha.localeCompare(b.fecha)).map((r) => (
            <div className="list-item" key={r.id}>
              <div className="li-head"><span className="li-title">{AREAS.find((a) => a.id === r.area)?.label} — Depto {r.depto}</span><span className="li-meta">{fmtDate(r.fecha)}</span></div>
              <div className="li-body" style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{r.nombre}</span>
                <button className="btn-mini" onClick={() => cancelarReserva(r.id)}><Trash2 size={12} /> Eliminar</button>
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
