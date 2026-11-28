// ============================================================================
// API ROUTE: /api/home
// ============================================================================
// Home Page ka saara dynamic data read aur save karta hai:
//   GET  /api/home -> Public (index.html aur Admin Dashboard dono use karte hain)
//   POST /api/home -> Admin-only (Dashboard se save kiya gaya section/page update)
// ============================================================================

const { callEdgeFunction, readJsonBody, sendJson } = require("./_lib/cms-proxy");

module.exports = async function handler(req, res) {
  try {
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
    return sendJson(res, 500, { ok: false, error: err.message || "Home API error." });
  }
};
