// ============================================================================
// SHARED BACKEND HELPER: api/_lib/cms-proxy.js
// ============================================================================
// Ye helper file aapke saare /api/* routes ko Supabase Edge Function
// ("website-cms") se connect karti hai aur secure admin login cookie handle
// karti hai. Note: Is file me koi bhi private password ya secret key nahi hai.
// ============================================================================

const SUPABASE_EDGE_URL =
  process.env.SUPABASE_CMS_FUNCTION_URL ||
  "https://jcsmsvccjfsjsnvwiffy.supabase.co/functions/v1/website-cms";

// Public anon key sirf Edge Function gateway reach karne ke liye hai.
// Admin authorization backend Edge Function ke andar signed session se hoti hai.
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impjc21zdmNjamZzanNudndpZmZ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3MTcyNzksImV4cCI6MjExMTI5MzI3OX0.FTaoH8OjXkBLHrU_mcPGHlTRg1Kwm9JI4RZxyU2WE7M";

const SESSION_COOKIE_NAME = "elite_admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

// Browser ke cookies me se hamari admin session cookie nikalna
function getCookie(req, name) {
  const raw = req.headers.cookie || "";
  if (!raw) return "";
  const pairs = raw.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return "";
}

// HTTPS par "Secure" flag lagana (localhost http par bhi kaam kare isliye auto check)
function isHttpsRequest(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  return proto === "https" || Boolean(req.socket && req.socket.encrypted);
}

// Login successful hone par secure HttpOnly cookie set karna
function setSessionCookie(req, res, token) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isHttpsRequest(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

// Logout hone par cookie delete karna
function clearSessionCookie(req, res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isHttpsRequest(req)) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

// Request ka raw body buffer read karna (JSON aur Image upload dono ke liye)
function readRawBuffer(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Edge Function ko call karne ka common function
async function callEdgeFunction(route, options = {}) {
  const {
    method = "GET",
    req = null,
    jsonBody = undefined,
    rawBody = undefined,
    contentType = undefined,
    query = "",
  } = options;

  const targetUrl = `${SUPABASE_EDGE_URL}?route=${encodeURIComponent(route)}${query ? "&" + query : ""}`;
  const headers = {
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
  };

  if (req) {
    const sessionToken = getCookie(req, SESSION_COOKIE_NAME);
    if (sessionToken) headers["x-admin-session"] = sessionToken;
  }

  const fetchOpts = { method, headers };

  if (rawBody !== undefined) {
    if (contentType) headers["Content-Type"] = contentType;
    fetchOpts.body = rawBody;
  } else if (jsonBody !== undefined) {
    headers["Content-Type"] = "application/json";
    fetchOpts.body = JSON.stringify(jsonBody);
  }

  const response = await fetch(targetUrl, fetchOpts);
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { ok: response.ok, message: text };
  }
  return { status: response.status, data };
}

// Standard JSON response helper (No caching)
function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.end(JSON.stringify(data));
}

// Vercel parsed req.body ya raw stream me se JSON object nikalna
async function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  const buf = await readRawBuffer(req);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    return {};
  }
}

module.exports = {
  callEdgeFunction,
  clearSessionCookie,
  getCookie,
  readJsonBody,
  readRawBuffer,
  sendJson,
  setSessionCookie,
};
