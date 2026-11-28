// ============================================================================
// API ROUTE: /api/auth
// ============================================================================
// Admin authentication handle karta hai:
//   GET  /api/auth?action=session          -> Check karta hai login active hai ya nahi
//   POST /api/auth?action=login            -> Password verify karke login cookie set karta hai
//   POST /api/auth?action=logout           -> Admin session cookie clear karta hai
//   POST /api/auth?action=forgot-password  -> Date of Birth (05-06-2005) se password reset
//   POST /api/auth?action=change-password  -> Settings me current password se naya password
// ============================================================================

const {
  callEdgeFunction,
  clearSessionCookie,
  readJsonBody,
  sendJson,
  setSessionCookie,
} = require("./_lib/cms-proxy");

module.exports = async function handler(req, res) {
  try {
    const urlObj = new URL(req.url, "http://localhost");
    const action = (urlObj.searchParams.get("action") || "session").toLowerCase();

    // 1. Check Session
    if (req.method === "GET" && action === "session") {
      const result = await callEdgeFunction("session", { method: "GET", req });
      return sendJson(res, result.status, result.data);
    }

    // 2. Logout
    if (req.method === "POST" && action === "logout") {
      clearSessionCookie(req, res);
      return sendJson(res, 200, { ok: true, message: "Logged out." });
    }

    // 3. Login
    if (req.method === "POST" && action === "login") {
      const body = await readJsonBody(req);
      const result = await callEdgeFunction("login", {
        method: "POST",
        req,
        jsonBody: body,
      });
      if (result.status === 200 && result.data?.token) {
        setSessionCookie(req, res, result.data.token);
        return sendJson(res, 200, { ok: true, authenticated: true, theme: result.data.theme || "dark-gold" });
      }
      return sendJson(res, result.status, result.data);
    }

    // 3B. Save Dashboard Theme (dark-gold | light-blue)
    if (req.method === "POST" && action === "theme") {
      const body = await readJsonBody(req);
      const result = await callEdgeFunction("theme", {
        method: "POST",
        req,
        jsonBody: body,
      });
      return sendJson(res, result.status, result.data);
    }

    // 4. Forgot Password (DOB Verification)
    if (req.method === "POST" && action === "forgot-password") {
      const body = await readJsonBody(req);
      const result = await callEdgeFunction("forgot-password", {
        method: "POST",
        req,
        jsonBody: body,
      });
      if (result.status === 200) {
        clearSessionCookie(req, res);
      }
      return sendJson(res, result.status, result.data);
    }

    // 5. Change Password (Inside Dashboard)
    if (req.method === "POST" && action === "change-password") {
      const body = await readJsonBody(req);
      const result = await callEdgeFunction("change-password", {
        method: "POST",
        req,
        jsonBody: body,
      });
      if (result.status === 200 && result.data?.token) {
        setSessionCookie(req, res, result.data.token);
        return sendJson(res, 200, { ok: true, message: result.data.message });
      }
      return sendJson(res, result.status, result.data);
    }

    return sendJson(res, 405, { ok: false, error: "Method or action not allowed." });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message || "Auth API error." });
  }
};
