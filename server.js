// server.js
require('dotenv').config();
const express = require("express");
const axios = require("axios");
const net = require("net");
const fs = require("fs");
const bodyParser = require("body-parser");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// ── Telegram bot — configured via environment variables only ──
const TelegramBot = require("node-telegram-bot-api");
const tgToken  = process.env.TELEGRAM_TOKEN  || "";
const tgChatId = process.env.TELEGRAM_CHAT_ID || "";
let tgBot    = null;

function initBot() {
  try {
    if (tgToken) {
      tgBot = new TelegramBot(tgToken, { polling: false });
      console.log("✅ Telegram bot initialised");
    } else {
      tgBot = null;
    }
  } catch (e) {
    tgBot = null;
    console.error("⚠️  Telegram bot init failed:", e.message);
  }
}

async function sendTelegram(msg) {
  if (!tgBot || !tgChatId) return;
  try {
    await tgBot.sendMessage(tgChatId, msg, { parse_mode: "HTML" });
  } catch (e) {
    console.error("⚠️  Telegram send error:", e.message);
  }
}

initBot();

// In-memory storage
let sites = [];
let stats = {};
let prevStatus = {}; // track previous status for transition alerts

// VPS in-memory storage
let vpsList = [];
let vpsStats = {};
let vpsPrevStatus = {};

// Check a single site
async function checkSite(site) {
  const start = Date.now();
  const time = new Date().toLocaleTimeString();
  stats[site].total++;

  try {
    const res = await axios.get(site, { timeout: 8000 });
    const ms = Date.now() - start;

    // Transition: was DOWN or UNKNOWN → now UP (recovery alert)
    if (prevStatus[site] === "DOWN") {
      sendTelegram(`🟢 <b>RECOVERED</b>\n${site}\nResponse: ${ms}ms`);
    }

    prevStatus[site]           = "UP";
    stats[site].lastStatus     = "UP";
    stats[site].lastResponse   = `${ms}ms`;

    fs.appendFileSync("logs.txt", `[${time}] ${site} UP (${ms}ms)\n`);
  } catch (err) {
    stats[site].failures++;

    // Transition: was UP or first failure → now DOWN (alert)
    if (prevStatus[site] !== "DOWN") {
      sendTelegram(`🔴 <b>SITE DOWN</b>\n${site}\nDetected at ${time}`);
    }

    prevStatus[site]           = "DOWN";
    stats[site].lastStatus     = "DOWN";
    stats[site].lastResponse   = "N/A";

    fs.appendFileSync("logs.txt", `[${time}] ${site} DOWN\n`);
  }
}

// Check a single VPS via TCP port 22 (SSH)
async function checkVPS(ip) {
  const start = Date.now();
  const time = new Date().toLocaleTimeString();
  vpsStats[ip].total++;

  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(8000);

    socket.on("connect", () => {
      const ms = Date.now() - start;
      vpsStats[ip].lastStatus = "ONLINE";
      vpsStats[ip].lastResponse = `${ms}ms`;

      // Detect recovery
      if (vpsStats[ip].wasDown) {
        vpsStats[ip].wasDown = false;
        fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH RECOVERED\n`);
      }

      fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH ONLINE (${ms}ms)\n`);
      socket.destroy();
      resolve();
    });

    socket.on("timeout", () => {
      vpsStats[ip].failures++;
      vpsStats[ip].lastStatus = "OFFLINE";
      vpsStats[ip].lastResponse = "Timeout";
      vpsStats[ip].wasDown = true;
      fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH OFFLINE (timeout)\n`);
      socket.destroy();
      resolve();
    });

    socket.on("error", () => {
      vpsStats[ip].failures++;
      vpsStats[ip].lastStatus = "OFFLINE";
      vpsStats[ip].lastResponse = "Refused";
      vpsStats[ip].wasDown = true;
      fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH OFFLINE (error)\n`);
      socket.destroy();
      resolve();
    });

    socket.connect(22, ip);
  });
}

// Run checks every 10 seconds
setInterval(() => {
  sites.forEach(site => checkSite(site));
  vpsList.forEach(ip => checkVPS(ip));
}, 10000);

// Dashboard
app.get("/", (req, res) => {
  let cards = "";

  for (let site of sites) {
    const s = stats[site];
    const uptime = s.total
      ? (((s.total - s.failures) / s.total) * 100).toFixed(2)
      : "0.00";

    const statusClass =
      s.lastStatus === "UP"
        ? "up"
        : s.lastStatus === "DOWN"
        ? "down"
        : "unknown";

    cards += `
      <div class="card">
        <div class="badge">🌐 HTTP</div>
        <div class="url">${site}</div>
        <div class="status ${statusClass}">${s.lastStatus}</div>
        <div class="meta">Last Response: ${s.lastResponse}</div>
        <div class="meta">Checks: ${s.total}</div>
        <div class="meta">Failures: ${s.failures}</div>
        <div class="meta">Uptime: ${uptime}%</div>
      </div>
    `;
  }

  // VPS SSH cards
  for (let ip of vpsList) {
    const v = vpsStats[ip];
    const uptime = v.total
      ? (((v.total - v.failures) / v.total) * 100).toFixed(2)
      : "0.00";

    const statusClass =
      v.lastStatus === "ONLINE"
        ? "up"
        : v.lastStatus === "OFFLINE"
        ? "down"
        : "unknown";

    cards += `
      <div class="card vps-card">
        <div class="badge vps-badge">🖥️ VPS SSH</div>
        <div class="url">${ip}</div>
        <div class="status ${statusClass}">${v.lastStatus}</div>
        <div class="meta">Port: 22 (SSH)</div>
        <div class="meta">Last Response: ${v.lastResponse}</div>
        <div class="meta">Checks: ${v.total}</div>
        <div class="meta">Failures: ${v.failures}</div>
        <div class="meta">Uptime: ${uptime}%</div>
      </div>
    `;
  }

  const html = `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>PingWatch — Uptime Monitor</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

      :root {
        --bg:        #060b14;
        --surface:   #0d1626;
        --card:      #111d31;
        --card-ho:   #152240;
        --border:    rgba(255,255,255,0.06);
        --accent:    #3b82f6;
        --accent-g:  linear-gradient(135deg,#3b82f6,#8b5cf6);
        --purple:    #a855f7;
        --purple-g:  linear-gradient(135deg,#8b5cf6,#d946ef);
        --green:     #22c55e;
        --red:       #ef4444;
        --yellow:    #f59e0b;
        --text:      #e2e8f0;
        --muted:     #64748b;
        --radius:    14px;
      }

      html { scroll-behavior: smooth; }

      body {
        font-family: 'Inter', sans-serif;
        background: var(--bg);
        color: var(--text);
        min-height: 100vh;
        padding: 0;
      }

      /* ── Navbar ── */
      .navbar {
        position: sticky;
        top: 0;
        z-index: 100;
        background: rgba(6,11,20,0.85);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border-bottom: 1px solid var(--border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 28px;
        height: 62px;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 10px;
        font-weight: 800;
        font-size: 1.15rem;
        letter-spacing: -0.3px;
      }
      .brand-dot {
        width: 10px; height: 10px;
        border-radius: 50%;
        background: var(--accent);
        box-shadow: 0 0 8px var(--accent);
        animation: pulse 2.4s ease-in-out infinite;
      }
      @keyframes pulse {
        0%,100% { opacity:1; transform:scale(1); }
        50%      { opacity:.5; transform:scale(1.35); }
      }
      .refresh-badge {
        font-size: 0.72rem;
        color: var(--muted);
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border);
        border-radius: 20px;
        padding: 4px 12px;
        letter-spacing: .3px;
      }

      /* ── Hero ── */
      .hero {
        text-align: center;
        padding: 54px 20px 36px;
        background: radial-gradient(ellipse 70% 55% at 50% 0%, rgba(59,130,246,0.09) 0%, transparent 70%);
      }
      .hero h1 {
        font-size: clamp(1.8rem, 4vw, 2.6rem);
        font-weight: 800;
        letter-spacing: -0.8px;
        background: linear-gradient(135deg, #e2e8f0 30%, #94a3b8);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        margin-bottom: 10px;
      }
      .hero p {
        color: var(--muted);
        font-size: .95rem;
        margin-bottom: 32px;
      }

      /* ── Add-site form ── */
      .form-wrap {
        display: flex;
        justify-content: center;
      }
      .form-wrap form {
        display: flex;
        gap: 10px;
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: 50px;
        padding: 8px 8px 8px 20px;
        max-width: 560px;
        width: 100%;
        box-shadow: 0 4px 32px rgba(0,0,0,0.35);
      }
      input[type="text"], input[name="site"], input[name="ip"] {
        flex: 1;
        background: transparent;
        border: none;
        outline: none;
        color: var(--text);
        font-family: 'Inter', sans-serif;
        font-size: .92rem;
        min-width: 0;
      }
      input::placeholder { color: var(--muted); }
      .form-wrap button[type="submit"] {
        background: var(--accent-g);
        color: #fff;
        border: none;
        border-radius: 40px;
        padding: 9px 22px;
        font-family: 'Inter', sans-serif;
        font-size: .88rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: opacity .2s, transform .15s;
      }
      .form-wrap button[type="submit"]:hover { opacity: .88; transform: scale(1.03); }
      .form-wrap button[type="submit"]:active { transform: scale(.97); }

      /* ── Main container ── */
      .container {
        max-width: 1200px;
        margin: 0 auto;
        padding: 0 20px 60px;
      }

      /* ── Section header ── */
      .section-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin: 40px 0 18px;
      }
      .section-title {
        font-size: .8rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 1.4px;
        color: var(--muted);
      }
      .count-pill {
        font-size: .75rem;
        font-weight: 600;
        color: var(--accent);
        background: rgba(59,130,246,0.1);
        border: 1px solid rgba(59,130,246,0.2);
        border-radius: 20px;
        padding: 2px 10px;
      }

      /* ── Grid ── */
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
        gap: 18px;
      }

      /* ── Card ── */
      .card {
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        padding: 20px 22px;
        transition: transform .2s, box-shadow .2s, border-color .2s, background .2s;
        animation: fadeUp .35s ease both;
        position: relative;
        overflow: hidden;
      }
      @keyframes fadeUp {
        from { opacity:0; transform:translateY(14px); }
        to   { opacity:1; transform:translateY(0); }
      }
      .card::before {
        content:'';
        position:absolute;
        inset:0;
        border-radius: var(--radius);
        opacity:0;
        transition: opacity .25s;
        background: radial-gradient(ellipse at top left, rgba(59,130,246,0.06), transparent 70%);
        pointer-events:none;
      }
      .card:hover { transform: translateY(-3px); box-shadow: 0 16px 48px rgba(0,0,0,0.45); border-color: rgba(255,255,255,0.1); background: var(--card-ho); }
      .card:hover::before { opacity:1; }

      /* status accent strip */
      .card[data-status="up"]      { border-left: 3px solid var(--green); }
      .card[data-status="down"]    { border-left: 3px solid var(--red); }
      .card[data-status="unknown"] { border-left: 3px solid var(--yellow); }

      /* ── Card header ── */
      .card-header {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        margin-bottom: 18px;
      }
      .site-icon { font-size: 1.3rem; margin-top: 2px; flex-shrink:0; }
      .site-info { min-width:0; flex:1; }
      .url {
        font-size: .82rem;
        font-weight: 600;
        color: #94a3b8;
        word-break: break-all;
        margin-bottom: 6px;
        line-height: 1.4;
      }

      /* ── Badge ── */
      .badge {
        display: inline-block;
        font-size: .68rem;
        font-weight: 700;
        letter-spacing: .8px;
        text-transform: uppercase;
        border-radius: 20px;
        padding: 3px 10px;
      }
      .badge-up      { background: rgba(34,197,94,0.12);  color: var(--green); border:1px solid rgba(34,197,94,0.25); }
      .badge-down    { background: rgba(239,68,68,0.12);  color: var(--red);   border:1px solid rgba(239,68,68,0.25); }
      .badge-unknown { background: rgba(245,158,11,0.12); color: var(--yellow);border:1px solid rgba(245,158,11,0.25); }

      /* ── Delete button ── */
      .btn-delete {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 8px;
        border: 1px solid rgba(239,68,68,0.2);
        background: rgba(239,68,68,0.07);
        color: #ef4444;
        cursor: pointer;
        transition: background .18s, border-color .18s, transform .15s;
        padding: 0;
        margin-left: auto;
      }
      .btn-delete:hover  { background: rgba(239,68,68,0.18); border-color: rgba(239,68,68,0.45); transform: scale(1.08); }
      .btn-delete:active { transform: scale(.93); }

      .badge {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: bold;
        margin-bottom: 8px;
        background: rgba(34,197,94,0.15);
        color: #22c55e;
        letter-spacing: 0.5px;
      }

      .vps-badge {
        background: rgba(168,85,247,0.15);
        color: #a855f7;
      }

      .vps-card {
        border-left: 3px solid #a855f7;
      }

      .meta { font-size: 14px; opacity: 0.9; }
      footer { text-align: center; margin-top: 25px; font-size: 12px; opacity: 0.6; }
    </style>
  </head>
  <body>

    <div style="display:flex; justify-content:center; gap:15px; flex-wrap:wrap; margin-bottom:25px;">
      <form method="POST" action="/add-site" style="display:flex; gap:10px; margin:0;">
        <input name="site" placeholder="https://example.com" required />
        <button type="submit">🌐 Add Site</button>
      </form>
      <form method="POST" action="/add-vps" style="display:flex; gap:10px; margin:0;">
        <input name="ip" placeholder="123.45.67.89 (VPS IP)" required />
        <button type="submit" style="background:#a855f7;">🖥️ Add VPS</button>
      </form>
    </div>

    <div class="grid">
      ${cards || "<p style='text-align:center'>No sites or VPS added yet.</p>"}
    </div>

    <footer>Auto-refresh every 10 seconds &bull; Sites checked via HTTP &bull; VPS checked via SSH port 22</footer>
  </body>
  </html>
  `;


  res.send(html);
});

// Add site
app.post("/add-site", (req, res) => {
  const raw = req.body.site.trim();
  const url = raw.startsWith("http") ? raw : `https://${raw}`;

  if (!sites.includes(url)) {
    sites.push(url);
    stats[url] = {
      total: 0,
      failures: 0,
      lastStatus: "UNKNOWN",
      lastResponse: "N/A",
    };
    prevStatus[url] = "UNKNOWN";

    // Immediate first check
    checkSite(url);
  }

  res.redirect("/");
});

// Add VPS
app.post("/add-vps", (req, res) => {
  const ip = req.body.ip.trim();

  if (!vpsList.includes(ip)) {
    vpsList.push(ip);
    vpsStats[ip] = {
      total: 0,
      failures: 0,
      lastStatus: "UNKNOWN",
      lastResponse: "N/A",
      wasDown: false,
    };

    // Immediate first check
    checkVPS(ip);
  }

  res.redirect("/");
});

// Health route (important for Render)
app.get("/health", (req, res) => res.send("OK"));

app.listen(PORT, () => {
  console.log(`🌐 Running on port ${PORT}`);
});

