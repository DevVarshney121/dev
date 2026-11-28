// ============================================================================
// API ROUTE: GET /api/health
// ============================================================================
// Check karta hai ki backend server aur Supabase database properly connected hain.
// ============================================================================

const { callEdgeFunction, sendJson } = require("./_lib/cms-proxy");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { ok: false, error: "Method not allowed." });
  }
  try {
    const result = await callEdgeFunction("health", { method: "GET", req });
    return sendJson(res, result.status, result.data);
  } catch (err) {
    console.error("[api/health] Error:", err);
    return sendJson(res, 500, { ok: false, error: "Health check unavailable." });
  }
};
