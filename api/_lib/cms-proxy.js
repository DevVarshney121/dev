// ============================================================================
// SHARED BACKEND HELPER: api/_lib/cms-proxy.js
// ============================================================================
// Ye helper file aapke saare /api/* routes ko Supabase Edge Function
// ("website-cms") se connect karti hai aur secure admin login cookie,
// CSRF same-origin verification, size caps aur rate limiting handle karti hai.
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
const MAX_JSON_BYTES = 1024 * 1024; // 1 MB
const MAX_MEDIA_BYTES = Math.floor(4.5 * 1024 * 1024); // 4.5 MB (Vercel limit)

const ipRateBuckets = new Map();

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

// CSRF Protection: State-changing requests (POST/PUT/DELETE) sirf same-origin se allow karna
function normalizeLocalHost(host) {
  return String(host || "").toLowerCase().replace(/^127\.0\.0\.1(:|$)/, "localhost$1");
}

function verifySameOriginRequest(req, res) {
  const method = String(req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const fetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (fetchSite === "cross-site") {
    sendJson(res, 403, { ok: false, error: "Cross-site request blocked." });
    return false;
  }

  const expectedHost = normalizeLocalHost(req.headers["x-forwarded-host"] || req.headers.host);
  const originHeader = String(req.headers.origin || req.headers.referer || "").trim();
  if (originHeader && expectedHost) {
    try {
      const originHost = normalizeLocalHost(new URL(originHeader).host);
      if (originHost !== expectedHost) {
        sendJson(res, 403, { ok: false, error: "Origin mismatch blocked." });
        return false;
      }
    } catch {
      sendJson(res, 403, { ok: false, error: "Invalid request origin." });
      return false;
    }
  }
  return true;
}

// Per-IP Sliding-Window Rate Limiter (Brute-force / spam protection)
function checkRateLimit(req, bucketName, limit = 25, windowMs = 10 * 60 * 1000) {
  const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const ip = fwd || req.socket?.remoteAddress || "unknown";
  const key = `${bucketName}:${ip}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  if (ipRateBuckets.size > 1000) {
    ipRateBuckets.clear();
  }

  const timestamps = (ipRateBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (timestamps.length >= limit) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    ipRateBuckets.set(key, timestamps);
    return { allowed: false, retryAfterSeconds };
  }
  timestamps.push(now);
  ipRateBuckets.set(key, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}

// Request ka raw body buffer size-limit ke sath read karna
function readRawBuffer(req, maxBytes = MAX_MEDIA_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;

    req.on("data", (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        const err = new Error("Payload exceeds allowed limit.");
        err.status = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!aborted) resolve(Buffer.concat(chunks));
    });
    req.on("error", (err) => {
      if (!aborted) reject(err);
    });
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
    data = { ok: response.ok, message: "Invalid upstream response." };
  }
  return { status: response.status, data };
}

// Standard JSON response helper (No caching + security headers)
function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.end(JSON.stringify(data));
}

// Vercel parsed req.body ya raw stream me se JSON object nikalna (1 MB cap)
async function readJsonBody(req, maxBytes = MAX_JSON_BYTES) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string") {
    if (Buffer.byteLength(req.body, "utf8") > maxBytes) {
      const err = new Error("Payload exceeds allowed limit.");
      err.status = 413;
      throw err;
    }
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  const buf = await readRawBuffer(req, maxBytes);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    return {};
  }
}

module.exports = {
  MAX_JSON_BYTES,
  MAX_MEDIA_BYTES,
  callEdgeFunction,
  checkRateLimit,
  clearSessionCookie,
  getCookie,
  readJsonBody,
  readRawBuffer,
  sendJson,
  setSessionCookie,
  verifySameOriginRequest,
};
