// ============================================================================
// LOCAL TEST SERVER: scripts/dev-server.js
// ============================================================================
// Is script ko local computer par website + backend + /admin test karne ke
// liye use karte hain (`npm run dev`). Live server par Vercel khud ye kaam
// vercel.json aur api/*.js ke zariye automatically handle karta hai.
// ============================================================================

const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".ico": "image/x-icon",
};

// Vercel-style helper methods res.status().json() aur res.send() provide karna
function enhanceResponse(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (obj) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(obj));
  };
  return res;
}

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; font-src 'self' https://cdnjs.cloudflare.com data:; img-src 'self' https: data: blob:; media-src 'self' https: data: blob:; connect-src 'self' https://jcsmsvccjfsjsnvwiffy.supabase.co https://formspree.io https://*.formspree.io https://cdnjs.cloudflare.com; frame-src 'self' https://maps.google.com https://www.google.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self' https://formspree.io https://*.formspree.io",
  );
  enhanceResponse(res);
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  let reqPath = decodeURIComponent(urlObj.pathname);

  // 1. API Routes (/api/health, /api/auth, /api/home, /api/media)
  if (reqPath.startsWith("/api/")) {
    const apiName = reqPath.replace(/^\/api\//, "").replace(/\/$/, "");
    const apiFile = path.join(ROOT_DIR, "api", `${apiName}.js`);
    if (/^[a-z0-9_-]+$/i.test(apiName) && fs.existsSync(apiFile) && !apiName.startsWith("_")) {
      try {
        delete require.cache[require.resolve(apiFile)];
        const handler = require(apiFile);
        return await handler(req, res);
      } catch (err) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        return res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    }
    res.statusCode = 404;
    return res.end(JSON.stringify({ ok: false, error: "API route not found" }));
  }

  // 2. Clean URL Rewrites (/admin -> /admin/index.html)
  if (reqPath === "/admin" || reqPath === "/admin/") {
    reqPath = "/admin/index.html";
  } else if (reqPath === "/") {
    reqPath = "/index.html";
  }

  // 3. Static file serve karna (Security check: ROOT_DIR ke bahar na jaye)
  const safeRel = reqPath.replace(/^\/+/, "");
  const fullPath = path.resolve(ROOT_DIR, safeRel);
  if (fullPath !== ROOT_DIR && !fullPath.startsWith(ROOT_DIR + path.sep)) {
    res.statusCode = 403;
    return res.end("Forbidden");
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.statusCode = 404;
      return res.end("Not Found");
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-store");
    fs.createReadStream(fullPath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`Elite Stay server running at http://localhost:${PORT}`);
  console.log(`Admin Panel URL: http://localhost:${PORT}/admin`);
});
