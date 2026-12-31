// index.js
const axios = require("axios");
const express = require("express");
const net = require("net");
const readline = require("readline");
const fs = require("fs");

// Optional Telegram
const TelegramBot = require("node-telegram-bot-api");
const TELEGRAM_TOKEN = ""; // Add your bot token
const TELEGRAM_CHAT_ID = ""; // Add your chat ID
let bot;
if (TELEGRAM_TOKEN) {
  bot = new TelegramBot(TELEGRAM_TOKEN, { polling: false });
}

// CLI input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

rl.question("Enter website URLs (comma separated): ", (siteInput) => {

  const sites = siteInput.split(",").map(s =>
    s.trim().startsWith("http") ? s.trim() : "https://" + s.trim()
  ).filter(s => s !== "https://");

  rl.question("Enter VPS IPs to monitor SSH (comma separated, or press Enter to skip): ", (vpsInput) => {

  const vpsList = vpsInput.trim()
    ? vpsInput.split(",").map(s => s.trim()).filter(Boolean)
    : [];

  console.log("\nMonitoring started every 10 seconds...\n");

  // Stats objects
  const stats = {};
  sites.forEach(site => {
    stats[site] = {
      total: 0,
      failures: 0,
      lastStatus: "UNKNOWN"
    };
  });

  const vpsStats = {};
  vpsList.forEach(ip => {
    vpsStats[ip] = {
      total: 0,
      failures: 0,
<<<<<<< HEAD
      lastStatus: "UNKNOWN",
      wasDown: false
=======
      lastStatus: "UNKNOWN"
>>>>>>> 21289ff0daa66190b2c379e09d706b6d7c26e395
    };
  });

  // Function to check a single site
  async function checkSite(site) {
    const start = Date.now();
    const time = new Date().toLocaleTimeString();

    stats[site].total++;

    try {
      const res = await axios.get(site, { timeout: 5000 });
      const ms = Date.now() - start;

      if (stats[site].lastStatus === "DOWN") {
        console.log(`\x1b[32m🟢 RECOVERED: ${site}\x1b[0m`);
        if (bot) bot.sendMessage(TELEGRAM_CHAT_ID, `🟢 RECOVERED: ${site}`);
      }

      stats[site].lastStatus = "UP";
      console.log(`[${time}] ${site} ✅ UP (${res.status}) - ${ms}ms`);
      fs.appendFileSync("logs.txt", `[${time}] ${site} UP\n`);

    } catch (err) {
      stats[site].failures++;

      if (stats[site].lastStatus === "UP" || stats[site].lastStatus === "UNKNOWN") {
        console.log(`\x1b[31m🚨 DOWN: ${site}\x1b[0m`);
        if (bot) bot.sendMessage(TELEGRAM_CHAT_ID, `🚨 DOWN: ${site}`);
      }

      stats[site].lastStatus = "DOWN";
      console.log(`[${time}] ${site} ❌ DOWN`);
      fs.appendFileSync("logs.txt", `[${time}] ${site} DOWN\n`);
    }

    // Show uptime %
    const uptime = ((stats[site].total - stats[site].failures) / stats[site].total * 100).toFixed(2);
    console.log(`Uptime: ${uptime}%\n`);
  }

<<<<<<< HEAD
  // Function to check a VPS via TCP port 22
  async function checkVPS(ip) {
=======
  // Function to check a single VPS via TCP port 22
  function checkVPS(ip) {
>>>>>>> 21289ff0daa66190b2c379e09d706b6d7c26e395
    const start = Date.now();
    const time = new Date().toLocaleTimeString();
    vpsStats[ip].total++;

    return new Promise((resolve) => {
      const socket = new net.Socket();
<<<<<<< HEAD
      socket.setTimeout(8000);

      socket.on("connect", () => {
        const ms = Date.now() - start;

        if (vpsStats[ip].lastStatus === "OFFLINE" || vpsStats[ip].wasDown) {
          console.log(`🟢 VPS RECOVERED: ${ip} SSH back online`);
          if (bot) bot.sendMessage(TELEGRAM_CHAT_ID, `🟢 VPS RECOVERED: ${ip} SSH back online`);
          vpsStats[ip].wasDown = false;
        }

        vpsStats[ip].lastStatus = "ONLINE";
        console.log(`[${time}] VPS ${ip} ✅ SSH ONLINE - ${ms}ms`);
        fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH ONLINE (${ms}ms)\n`);

        const uptime = ((vpsStats[ip].total - vpsStats[ip].failures) / vpsStats[ip].total * 100).toFixed(2);
        console.log(`VPS Uptime: ${uptime}%\n`);

        socket.destroy();
        resolve();
      });

      socket.on("timeout", () => {
        vpsStats[ip].failures++;

        if (vpsStats[ip].lastStatus === "ONLINE" || vpsStats[ip].lastStatus === "UNKNOWN") {
          console.log(`🚨 VPS DOWN: ${ip} SSH unreachable (timeout)`);
          if (bot) bot.sendMessage(TELEGRAM_CHAT_ID, `🚨 VPS DOWN: ${ip} SSH unreachable`);
        }

        vpsStats[ip].lastStatus = "OFFLINE";
        vpsStats[ip].wasDown = true;
        console.log(`[${time}] VPS ${ip} ❌ SSH OFFLINE (timeout)`);
        fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH OFFLINE (timeout)\n`);

        const uptime = ((vpsStats[ip].total - vpsStats[ip].failures) / vpsStats[ip].total * 100).toFixed(2);
        console.log(`VPS Uptime: ${uptime}%\n`);

        socket.destroy();
        resolve();
      });

      socket.on("error", () => {
        vpsStats[ip].failures++;

        if (vpsStats[ip].lastStatus === "ONLINE" || vpsStats[ip].lastStatus === "UNKNOWN") {
          console.log(`🚨 VPS DOWN: ${ip} SSH connection refused`);
          if (bot) bot.sendMessage(TELEGRAM_CHAT_ID, `🚨 VPS DOWN: ${ip} SSH refused`);
        }

        vpsStats[ip].lastStatus = "OFFLINE";
        vpsStats[ip].wasDown = true;
        console.log(`[${time}] VPS ${ip} ❌ SSH OFFLINE (error)`);
        fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH OFFLINE (error)\n`);

        const uptime = ((vpsStats[ip].total - vpsStats[ip].failures) / vpsStats[ip].total * 100).toFixed(2);
        console.log(`VPS Uptime: ${uptime}%\n`);

        socket.destroy();
        resolve();
      });

=======
      let settled = false;

      function finish(status) {
        if (settled) return;
        settled = true;
        socket.destroy();
        const ms = Date.now() - start;

        if (status === "ONLINE") {
          if (vpsStats[ip].lastStatus === "OFFLINE") {
            console.log(`\x1b[32m🟢 VPS RECOVERED: ${ip}\x1b[0m`);
            if (bot) bot.sendMessage(TELEGRAM_CHAT_ID, `🟢 VPS RECOVERED: ${ip} (SSH)`);
          }
          vpsStats[ip].lastStatus = "ONLINE";
          console.log(`[${time}] 🖥️  ${ip} ✅ SSH ONLINE (${ms}ms)`);
          fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH ONLINE (${ms}ms)\n`);
        } else {
          vpsStats[ip].failures++;
          if (vpsStats[ip].lastStatus !== "OFFLINE") {
            console.log(`\x1b[31m🚨 VPS SSH DOWN: ${ip}\x1b[0m`);
            if (bot) bot.sendMessage(TELEGRAM_CHAT_ID, `🚨 VPS SSH DOWN: ${ip}`);
          }
          vpsStats[ip].lastStatus = "OFFLINE";
          console.log(`[${time}] 🖥️  ${ip} ❌ SSH OFFLINE`);
          fs.appendFileSync("logs.txt", `[${time}] VPS ${ip} SSH OFFLINE\n`);
        }

        const uptime = ((vpsStats[ip].total - vpsStats[ip].failures) / vpsStats[ip].total * 100).toFixed(2);
        console.log(`VPS Uptime: ${uptime}%\n`);
        resolve();
      }

      socket.setTimeout(8000);
      socket.on("connect", () => finish("ONLINE"));
      socket.on("timeout", () => finish("OFFLINE"));
      socket.on("error", () => finish("OFFLINE"));
>>>>>>> 21289ff0daa66190b2c379e09d706b6d7c26e395
      socket.connect(22, ip);
    });
  }

  // Run every 10 seconds
  setInterval(() => {
    sites.forEach(site => checkSite(site));
    vpsList.forEach(ip => checkVPS(ip));
  }, 10000);

  // First run immediately
  sites.forEach(site => checkSite(site));
  vpsList.forEach(ip => checkVPS(ip));

  // Web dashboard
  const app = express();
  app.get("/", (req, res) => {
    let html = "<h1>Uptime Monitor Dashboard</h1>";

    // Site stats
    for (let site in stats) {
      const uptime = ((stats[site].total - stats[site].failures) / stats[site].total * 100 || 0).toFixed(2);
      html += `
        <h3>🌐 ${site}</h3>
        <p>Status: ${stats[site].lastStatus}</p>
        <p>Total Checks: ${stats[site].total}</p>
        <p>Failures: ${stats[site].failures}</p>
        <p>Uptime: ${uptime}%</p>
        <hr>
      `;
    }

<<<<<<< HEAD
    // VPS stats
    for (let ip in vpsStats) {
      const uptime = ((vpsStats[ip].total - vpsStats[ip].failures) / vpsStats[ip].total * 100 || 0).toFixed(2);
      html += `
        <h3>🖥️ VPS ${ip} (SSH:22)</h3>
        <p>Status: ${vpsStats[ip].lastStatus}</p>
        <p>Total Checks: ${vpsStats[ip].total}</p>
        <p>Failures: ${vpsStats[ip].failures}</p>
        <p>Uptime: ${uptime}%</p>
        <hr>
      `;
=======
    if (vpsList.length > 0) {
      html += "<h2>🖥️ VPS / SSH Monitors</h2>";
      for (let ip in vpsStats) {
        const uptime = ((vpsStats[ip].total - vpsStats[ip].failures) / vpsStats[ip].total * 100 || 0).toFixed(2);
        html += `
          <h3>🖥️ ${ip} (SSH :22)</h3>
          <p>Status: ${vpsStats[ip].lastStatus}</p>
          <p>Total Checks: ${vpsStats[ip].total}</p>
          <p>Failures: ${vpsStats[ip].failures}</p>
          <p>Uptime: ${uptime}%</p>
          <hr>
        `;
      }
>>>>>>> 21289ff0daa66190b2c379e09d706b6d7c26e395
    }

    res.send(html);
  });

  app.listen(3000, () => {
    console.log("\x1b[36m🌐 Dashboard running at http://localhost:3000\x1b[0m");
  });

<<<<<<< HEAD
  }); // end VPS question
}); // end site question
=======
  }); // end VPS prompt
}); // end site prompt
>>>>>>> 21289ff0daa66190b2c379e09d706b6d7c26e395
