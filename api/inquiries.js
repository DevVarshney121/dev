// ============================================================================
// API ROUTE: /api/inquiries
// ============================================================================
// Admin Dashboard ke sidebar "Enquiries" tab ke liye form submissions manage karta hai:
//   GET    /api/inquiries         -> Saari form enquiries list (Admin only)
//   PATCH  /api/inquiries         -> Status update: new / contacted / closed (Admin only)
//   DELETE /api/inquiries         -> Enquiry delete kare (Admin only)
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

    const urlObj = new URL(req.url, "http://localhost");
    const status = urlObj.searchParams.get("status") || "";
    const id = urlObj.searchParams.get("id") || "";

    if (req.method === "GET") {
      const query = status ? `status=${encodeURIComponent(status)}` : "";
      const result = await callEdgeFunction("inquiries", {
        method: "GET",
        req,
        query,
      });
      return sendJson(res, result.status, result.data);
    }

    if (req.method === "PATCH") {
      const body = await readJsonBody(req, 16 * 1024);
      const result = await callEdgeFunction("inquiries", {
        method: "PATCH",
        req,
        jsonBody: body,
      });
      return sendJson(res, result.status, result.data);
    }

    if (req.method === "DELETE") {
      const body = await readJsonBody(req, 16 * 1024);
      const query = id ? `id=${encodeURIComponent(id)}` : "";
      const result = await callEdgeFunction("inquiries", {
        method: "DELETE",
        req,
        query,
        jsonBody: body,
      });
      return sendJson(res, result.status, result.data);
    }

    return sendJson(res, 405, { ok: false, error: "Method not allowed." });
  } catch (err) {
    if (err?.status === 413) {
      return sendJson(res, 413, { ok: false, error: "Payload too large." });
    }
    console.error("[api/inquiries] Error:", err);
    return sendJson(res, 500, { ok: false, error: "Unable to process enquiries request." });
  }
};
