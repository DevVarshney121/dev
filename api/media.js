// ============================================================================
// API ROUTE: /api/media
// ============================================================================
// Website ke photos/videos upload, list aur delete karne ka admin endpoint:
//   GET    /api/media?page=home -> Uploaded images list karta hai (Admin only)
//   POST   /api/media           -> Nayi image Supabase Storage me upload karta hai
//   DELETE /api/media           -> Image Supabase Storage se delete karta hai
// ============================================================================

const {
  callEdgeFunction,
  readJsonBody,
  readRawBuffer,
  sendJson,
} = require("./_lib/cms-proxy");

async function handler(req, res) {
  try {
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
      const rawBuffer = await readRawBuffer(req);
      const contentType = req.headers["content-type"] || "application/octet-stream";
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
    return sendJson(res, 500, { ok: false, error: err.message || "Media API error." });
  }
}

// Multipart image stream kharab na ho isliye Vercel default bodyParser off rakhte hain
handler.config = {
  api: {
    bodyParser: false,
  },
};

module.exports = handler;
