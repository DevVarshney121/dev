// ============================================================================
// API ROUTE: POST /api/inquiry
// ============================================================================
// Website par kisi bhi form (Contact Form, Room Enquiry Popup, WhatsApp Form)
// ko fill karne par uski detail Admin Dashboard ke liye database me save karta hai.
// CSRF same-origin check + per-IP rate limit + 32 KB payload cap enforced hai.
// ============================================================================

const {
  callEdgeFunction,
  checkRateLimit,
  readJsonBody,
  sendJson,
  verifySameOriginRequest,
} = require("./_lib/cms-proxy");

module.exports = async function handler(req, res) {
  try {
    if (!verifySameOriginRequest(req, res)) return;

    if (req.method !== "POST") {
      return sendJson(res, 405, { ok: false, error: "Method not allowed." });
    }

    const rl = checkRateLimit(req, "inquiry", 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      res.setHeader("Retry-After", String(rl.retryAfterSeconds));
      return sendJson(res, 429, {
        ok: false,
        error: "Too many enquiry submissions. Please wait a few minutes and try again.",
      });
    }

    const body = await readJsonBody(req, 32 * 1024);
    const result = await callEdgeFunction("inquiry", {
      method: "POST",
      req,
      jsonBody: body,
    });
    return sendJson(res, result.status, result.data);
  } catch (err) {
    if (err?.status === 413) {
      return sendJson(res, 413, { ok: false, error: "Enquiry payload too large." });
    }
    console.error("[api/inquiry] Error:", err);
    return sendJson(res, 500, { ok: false, error: "Unable to save enquiry right now." });
  }
};
