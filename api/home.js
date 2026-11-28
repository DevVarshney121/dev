// ============================================================================
// API ROUTE: /api/home
// ============================================================================
// Home Page ka saara dynamic data read aur save karta hai:
//   GET  /api/home -> Public (index.html aur Admin Dashboard dono use karte hain)
//   POST /api/home -> Admin-only (Same-origin CSRF check + signed admin session)
// ============================================================================

const {
  callEdgeFunction,
  readJsonBody,
  sendJson,
  verifySameOriginRequest,
} = require("./_lib/cms-proxy");

module.exports = async function handler(req, res) {
  try {
    if (!verifySameOriginRequest(req, res)) return;

    if (req.method === "GET") {
      const result = await callEdgeFunction("home", { method: "GET", req });
      return sendJson(res, result.status, result.data);
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await callEdgeFunction("home", {
        method: "POST",
        req,
        jsonBody: body,
      });
      return sendJson(res, result.status, result.data);
    }

    return sendJson(res, 405, { ok: false, error: "Method not allowed." });
  } catch (err) {
    if (err?.status === 413) {
      return sendJson(res, 413, { ok: false, error: "Payload too large." });
    }
    console.error("[api/home] Error:", err);
    return sendJson(res, 500, { ok: false, error: "Unable to process Home content request." });
  }
};
