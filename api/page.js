// ============================================================================
// API ROUTE: /api/page?key=home|about|rooms|facilities|gallery|contact
// ============================================================================
// Website ke kisi bhi page ka dynamic content read aur save karta hai:
//   GET  /api/page?key=about -> Public
//   POST /api/page?key=about -> Admin-only (Same-origin CSRF check + admin session)
// ============================================================================

const {
  callEdgeFunction,
  readJsonBody,
  sendJson,
  verifySameOriginRequest,
} = require("./_lib/cms-proxy");

const ALLOWED_KEYS = new Set(["home", "about", "rooms", "facilities", "gallery", "contact"]);

module.exports = async function handler(req, res) {
  try {
    if (!verifySameOriginRequest(req, res)) return;

    const urlObj = new URL(req.url, "http://localhost");
    const pageKey = (urlObj.searchParams.get("key") || "home").toLowerCase().trim();

    if (!ALLOWED_KEYS.has(pageKey)) {
      return sendJson(res, 400, { ok: false, error: "Invalid page key." });
    }

    if (req.method === "GET") {
      const result = await callEdgeFunction("page", {
        method: "GET",
        req,
        query: `key=${encodeURIComponent(pageKey)}`,
      });
      return sendJson(res, result.status, result.data);
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await callEdgeFunction("page", {
        method: "POST",
        req,
        query: `key=${encodeURIComponent(pageKey)}`,
        jsonBody: body,
      });
      return sendJson(res, result.status, result.data);
    }

    return sendJson(res, 405, { ok: false, error: "Method not allowed." });
  } catch (err) {
    if (err?.status === 413) {
      return sendJson(res, 413, { ok: false, error: "Payload too large." });
    }
    console.error("[api/page] Error:", err);
    return sendJson(res, 500, { ok: false, error: "Unable to process page content request." });
  }
};
