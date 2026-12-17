// SlayerSMP store - needs only Node.js, no npm install
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DATA = path.join(__dirname, "data.json");
const AUTH = path.join(__dirname, "admin.json");
const PUB = path.join(__dirname, "public");
const sessions = new Map();

const read = f => JSON.parse(fs.readFileSync(f, "utf8"));
const write = (f, d) => {
  fs.writeFileSync(f + ".tmp", JSON.stringify(d, null, 2));
  fs.renameSync(f + ".tmp", f);
};
const hash = (p, salt) => crypto.scryptSync(p, salt, 32).toString("hex");

function send(res, code, body, type = "application/json", extra = {}) {
  res.writeHead(code, { "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store", ...extra });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}

function body(req) {
  return new Promise((ok, no) => {
    let s = "";
    req.on("data", c => { s += c; if (s.length > 200000) { no(new Error("Data bahut bada hai")); req.destroy(); } });
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { no(new Error("Galat data")); } });
  });
}

const token = req => (req.headers.cookie || "").match(/sid=([a-f0-9]+)/)?.[1];
const loggedIn = req => sessions.get(token(req)) > Date.now();

function login(res) {
  const t = crypto.randomBytes(24).toString("hex");
  sessions.set(t, Date.now() + 8 * 3600e3);
  send(res, 200, { ok: true }, "application/json", { "Set-Cookie": `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800` });
}

function clean(d) {
  const s = (v, n = 200) => String(v ?? "").slice(0, n);
  if (!d || !Array.isArray(d.ranks)) throw new Error("Ranks missing");
  return {
    name: s(d.name, 40), tagline: s(d.tagline), ip: s(d.ip, 80),
    discord: s(d.discord), buyNote: s(d.buyNote, 600), currency: s(d.currency, 5),
    ranks: d.ranks.slice(0, 30).map(r => ({
      name: s(r.name, 30), price: Math.max(0, Number(r.price) || 0),
      color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : "#55ff55",
      duration: s(r.duration, 30), popular: !!r.popular,
      perks: (Array.isArray(r.perks) ? r.perks : []).map(p => s(p, 100).trim()).filter(Boolean).slice(0, 30)
    }))
  };
}

const PAGES = { "/": "index.html", "/admin": "admin.html", "/style.css": "style.css" };

http.createServer(async (req, res) => {
  try {
    const url = req.url.split("?")[0];
    if (req.method === "GET") {
      if (PAGES[url]) {
        const type = url.endsWith(".css") ? "text/css" : "text/html";
        return send(res, 200, fs.readFileSync(path.join(PUB, PAGES[url])), type);
      }
      if (url === "/api/store") return send(res, 200, read(DATA));
      if (url === "/api/me") return send(res, 200, { setup: !fs.existsSync(AUTH), loggedIn: loggedIn(req) });
    }
    if (req.method === "POST") {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) return send(res, 415, { error: "JSON chahiye" });
      const b = await body(req);
      const pass = String(b.password || "");
      if (url === "/api/setup") {
        if (fs.existsSync(AUTH)) return send(res, 403, { error: "Password pehle se set hai" });
        if (pass.length < 6) return send(res, 400, { error: "Kam se kam 6 characters" });
        const salt = crypto.randomBytes(16).toString("hex");
        write(AUTH, { salt, hash: hash(pass, salt) });
        return login(res);
      }
      if (url === "/api/login") {
        const a = fs.existsSync(AUTH) && read(AUTH);
        if (a && hash(pass, a.salt) === a.hash) return login(res);
        await new Promise(r => setTimeout(r, 1000));
        return send(res, 401, { error: "Galat password" });
      }
      if (!loggedIn(req)) return send(res, 401, { error: "Pehle login karo" });
      if (url === "/api/store") { write(DATA, clean(b)); return send(res, 200, { ok: true }); }
      if (url === "/api/logout") { sessions.delete(token(req)); return send(res, 200, { ok: true }); }
    }
    send(res, 404, { error: "Not found" });
  } catch (e) {
    if (!res.headersSent) send(res, 400, { error: e.message });
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Store:  http://localhost:${PORT}\nAdmin:  http://localhost:${PORT}/admin`);
});
