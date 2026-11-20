const express = require("express");
const crypto = require("crypto");
const path = require("path");
const Database = require("better-sqlite3");

// ---------- Config ----------
const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "referrals.db");
// Change this! Better: run  DOCTOR_PASSWORD="yourpass" node server.js
const DOCTOR_PASSWORD = process.env.DOCTOR_PASSWORD || "doctor123";
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const SESSION_MS = 8 * 60 * 60 * 1000; // 8 hours

const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(), payment=(), usb=()");
  if (req.path.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "50kb" }));
app.use(express.static(path.join(__dirname, "public")));

// ---------- Database ----------
const db = new Database(DB_PATH);
db.exec(`CREATE TABLE IF NOT EXISTS referrals (
  ref TEXT PRIMARY KEY,
  created_at TEXT,
  age INTEGER, sex TEXT, area TEXT, duration TEXT,
  signs TEXT, history TEXT, answers TEXT,
  tier TEXT, specialist TEXT, room_url TEXT
)`);
// Safe migrations for older databases (ignored if the column already exists)
for (const col of [
  "status TEXT DEFAULT 'waiting'",
  "doctor_notes TEXT DEFAULT ''",
  "updated_at TEXT",
  "patient_token_hash TEXT DEFAULT ''",
]) {
  try { db.exec(`ALTER TABLE referrals ADD COLUMN ${col}`); } catch (_) {}
}
db.exec("UPDATE referrals SET status = 'waiting' WHERE status IS NULL");

// ---------- Allowed values (server-side validation) ----------
const AREAS = ["Face / Neck", "Scalp", "Back / Torso", "Arms / Hands", "Legs / Feet", "Nailbed"];
const SEXES = ["Female", "Male", "Prefer not to say"];
const DURATIONS = ["< 2 weeks", "2–8 weeks", "2–6 months", "> 6 months"];
const SIGNS = ["asym", "color", "diam", "evo", "sym"];
const HISTORY = ["Severe sunburns or high UV exposure", "Personal or family history of skin cancer"];
const STATUSES = ["waiting", "in_consult", "completed"];

const SPECIALIST = {
  urgent: "Surgical Oncologist / Dermato-Oncologist",
  mod: "Board-Certified Dermatologist",
  low: "Board-Certified Dermatologist",
};

function triage(signs) {
  const n = signs.length;
  const red = signs.includes("evo") || signs.includes("sym");
  if ((red && n > 2) || n >= 4) return "urgent";
  if (n >= 1) return "mod";
  return "low";
}

// ---------- Doctor auth (signed cookie, no extra packages) ----------
const sign = (v) => crypto.createHmac("sha256", SECRET).update(v).digest("hex");

function makeToken() {
  const exp = String(Date.now() + SESSION_MS);
  return exp + "." + sign(exp);
}
function validToken(token) {
  if (!token) return false;
  const [exp, mac] = token.split(".");
  if (!exp || !mac) return false;
  const good = sign(exp);
  if (mac.length !== good.length) return false;
  return crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good)) && Number(exp) > Date.now();
}
function getCookie(req, name) {
  const hit = (req.headers.cookie || "")
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + "="));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}
function requireDoctor(req, res, next) {
  if (validToken(getCookie(req, "doc_session"))) return next();
  res.status(401).json({ error: "Not logged in" });
}

// Basic brute-force protection: 5 failed logins per 5 minutes per IP
const failed = new Map();
function tooManyAttempts(ip) {
  const rec = failed.get(ip);
  if (!rec || Date.now() > rec.reset) return false;
  return rec.n >= 5;
}
function noteFailure(ip) {
  const rec = failed.get(ip);
  if (!rec || Date.now() > rec.reset) failed.set(ip, { n: 1, reset: Date.now() + 5 * 60 * 1000 });
  else rec.n++;
}
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

app.post("/api/login", (req, res) => {
  const ip = req.ip;
  if (tooManyAttempts(ip)) return res.status(429).json({ error: "Too many attempts. Try again in a few minutes." });
  const ok = crypto.timingSafeEqual(sha(req.body?.password ?? ""), sha(DOCTOR_PASSWORD));
  if (!ok) {
    noteFailure(ip);
    return res.status(401).json({ error: "Wrong password" });
  }
  const secureCookie = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `doc_session=${encodeURIComponent(makeToken())}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secureCookie}`
  );
  res.json({ ok: true });
});

app.post("/api/logout", (req, res) => {
  const secureCookie = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `doc_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`);
  res.json({ ok: true });
});

app.get("/api/me", requireDoctor, (req, res) => res.json({ ok: true }));

// ---------- Patient routes (public) ----------
function cleanList(arr, allowed) {
  if (!Array.isArray(arr)) return null;
  const out = [...new Set(arr)];
  return out.every((x) => allowed.includes(x)) ? out : null;
}

app.post("/api/referrals", (req, res) => {
  const b = req.body || {};
  const age = Number(b.age);
  const signs = cleanList(b.signs ?? [], SIGNS);
  const history = cleanList(b.history ?? [], HISTORY);

  if (!Number.isInteger(age) || age < 1 || age > 120) return res.status(400).json({ error: "Invalid age" });
  if (!SEXES.includes(b.sex)) return res.status(400).json({ error: "Invalid sex" });
  if (!AREAS.includes(b.area)) return res.status(400).json({ error: "Invalid body area" });
  if (!DURATIONS.includes(b.duration)) return res.status(400).json({ error: "Invalid duration" });
  if (!signs) return res.status(400).json({ error: "Invalid lesion features" });
  if (!history) return res.status(400).json({ error: "Invalid risk history" });
  if (b.answers !== undefined && (!Array.isArray(b.answers) || b.answers.length > 3)) {
    return res.status(400).json({ error: "Invalid supplementary answers" });
  }

  const answers = (b.answers || []).map((x) => {
    if (!x || typeof x !== "object" || Array.isArray(x)) return null;
    if (typeof x.q !== "string" || typeof x.a !== "string") return null;
    if (x.q.length > 300 || x.a.length > 500) return null;
    return { q: x.q.trim(), a: x.a.trim() };
  });
  if (answers.some((x) => !x)) return res.status(400).json({ error: "Invalid supplementary answers" });

  const ref = "REF-" + crypto.randomInt(100000, 1000000);
  const accessCode = crypto.randomBytes(32).toString("base64url");
  const accessCodeHash = crypto.createHash("sha256").update(accessCode).digest("hex");
  const tier = triage(signs);
  const roomUrl = "https://meet.jit.si/DermaConsult-" + crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO referrals
      (ref, created_at, age, sex, area, duration, signs, history, answers, tier, specialist, room_url, status, doctor_notes, updated_at, patient_token_hash)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'waiting', '', ?, ?)`
  ).run(
    ref, now, age, b.sex, b.area, b.duration,
    JSON.stringify(signs), JSON.stringify(history), JSON.stringify(answers),
    tier, SPECIALIST[tier], roomUrl, now, accessCodeHash
  );

  res.status(201).json({ ref, accessCode });
});

// Public tracking deliberately reveals only administrative status and submission date.
app.get("/api/referrals/:ref/status", (req, res) => {
  if (!/^REF-\d{6}$/.test(req.params.ref)) return res.status(400).json({ error: "Bad reference" });
  const row = db.prepare("SELECT ref, status, created_at AS createdAt FROM referrals WHERE ref = ?").get(req.params.ref);
  if (!row) return res.status(404).json({ error: "Not found" });
  res.json(row);
});

app.post("/api/referrals/:ref/consultation", (req, res) => {
  if (!/^REF-\d{6}$/.test(req.params.ref)) return res.status(400).json({ error: "Bad reference" });
  const accessCode = req.body?.accessCode;
  if (typeof accessCode !== "string" || accessCode.length !== 43) {
    return res.status(403).json({ error: "Reference and access code do not match" });
  }

  const row = db.prepare(`SELECT status, specialist, room_url, patient_token_hash
    FROM referrals WHERE ref = ?`).get(req.params.ref);
  const suppliedHash = crypto.createHash("sha256").update(accessCode).digest();
  const storedHash = Buffer.from(row?.patient_token_hash || "", "hex");
  const matches = storedHash.length === suppliedHash.length && crypto.timingSafeEqual(storedHash, suppliedHash);
  if (!row || !matches) return res.status(403).json({ error: "Reference and access code do not match" });

  res.json({
    status: row.status,
    specialist: row.specialist,
    appointmentInstructions: "Join only when your care team has confirmed your consultation time.",
    roomUrl: row.room_url,
  });
});

// ---------- Doctor routes (login required) ----------
app.get("/api/stats", requireDoctor, (req, res) => {
  const s = db.prepare(`SELECT
      COUNT(*) AS total,
      COALESCE(SUM(status = 'waiting'), 0) AS waiting,
      COALESCE(SUM(tier = 'urgent' AND status != 'completed'), 0) AS urgent_open,
      COALESCE(SUM(status = 'completed'), 0) AS completed
    FROM referrals`).get();
  res.json(s);
});

app.get("/api/referrals", requireDoctor, (req, res) => {
  const status = STATUSES.includes(req.query.status) ? req.query.status : null;
  const rows = db.prepare(`SELECT ref, created_at, age, sex, area, tier, status FROM referrals
    ${status ? "WHERE status = ?" : ""}
    ORDER BY (status = 'completed'),
             CASE tier WHEN 'urgent' THEN 0 WHEN 'mod' THEN 1 ELSE 2 END,
             created_at ASC`).all(...(status ? [status] : []));
  res.json(rows);
});

app.get("/api/referrals/:ref", requireDoctor, (req, res) => {
  const row = db.prepare("SELECT * FROM referrals WHERE ref = ?").get(req.params.ref);
  if (!row) return res.status(404).json({ error: "Not found" });
  const { patient_token_hash, ...referral } = row;
  res.json({
    ...referral,
    signs: JSON.parse(row.signs || "[]"),
    history: JSON.parse(row.history || "[]"),
    answers: JSON.parse(row.answers || "[]"),
  });
});

app.patch("/api/referrals/:ref", requireDoctor, (req, res) => {
  const row = db.prepare("SELECT status, doctor_notes FROM referrals WHERE ref = ?").get(req.params.ref);
  if (!row) return res.status(404).json({ error: "Not found" });
  const { status, doctor_notes } = req.body || {};
  if (status !== undefined && !STATUSES.includes(status)) return res.status(400).json({ error: "Invalid status" });
  const newStatus = status ?? row.status;
  const newNotes = doctor_notes === undefined ? row.doctor_notes : String(doctor_notes).slice(0, 2000);
  db.prepare("UPDATE referrals SET status = ?, doctor_notes = ?, updated_at = ? WHERE ref = ?")
    .run(newStatus, newNotes, new Date().toISOString(), req.params.ref);
  res.json({ ok: true, status: newStatus });
});

app.listen(PORT, () => {
  console.log(`Running at http://localhost:${PORT}`);
  console.log(`Doctor dashboard: http://localhost:${PORT}/doctor.html`);
  if (!process.env.DOCTOR_PASSWORD) console.log("Using the default demo password. Set DOCTOR_PASSWORD to change it.");
});