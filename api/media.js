// ============================================================================
// API ROUTE: /api/media
// ============================================================================
// Website ke photos/videos upload, list aur delete karne ka admin endpoint:
//   GET    /api/media?page=home -> Uploaded assets list (Admin only)
//   POST   /api/media           -> Image/video upload (4.5 MB cap + magic-byte verify on Edge)
//   DELETE /api/media           -> Asset delete (Admin only)
// ============================================================================

const {
  MAX_MEDIA_BYTES,
  callEdgeFunction,
  readJsonBody,
  readRawBuffer,
  sendJson,
  verifySameOriginRequest,
} = require("./_lib/cms-proxy");

async function handler(req, res) {
  try {
    if (!verifySameOriginRequest(req, res)) return;

    if (req.method === "GET") {
      const urlObj = new URL(req.url, "http://localhost");
      const page = urlObj.searchParams.get("page") || "home";
      const result = await callEdgeFunction("media", {
        method: "GET",
        req,
        query: `page=${encodeURIComponent(page)}`,
      });
      return sendJson(res, result.status, result.data);
    }

    if (req.method === "POST") {
      const rawBuffer = await readRawBuffer(req, MAX_MEDIA_BYTES);
      const contentType = req.headers["content-type"] || "application/octet-stream";
      if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
        return sendJson(res, 400, { ok: false, error: "Multipart form upload required." });
      }
      const result = await callEdgeFunction("media", {
        method: "POST",
        req,
        rawBody: rawBuffer,
        contentType,
      });
      return sendJson(res, result.status, result.data);
    }

    if (req.method === "DELETE") {
      const body = await readJsonBody(req);
      const result = await callEdgeFunction("media", {
        method: "DELETE",
        req,
        jsonBody: body,
      });
      return sendJson(res, result.status, result.data);
    }

    return sendJson(res, 405, { ok: false, error: "Method not allowed." });
  } catch (err) {
    if (err?.status === 413) {
      return sendJson(res, 413, { ok: false, error: "File size exceeds 4.5 MB limit." });
    }
    console.error("[api/media] Error:", err);
    return sendJson(res, 500, { ok: false, error: "Media request failed. Please try again." });
  }
}

handler.config = {
  api: {
    bodyParser: false,
  },
};

module.exports = handler;
