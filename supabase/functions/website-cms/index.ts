// ============================================================================
// THE ELITE STAY PG & HOSTEL - SUPABASE EDGE FUNCTION ("website-cms")
// ============================================================================
// Ye Edge Function aapke backend ka main engine hai. Ye Supabase cloud par
// chalta hai aur niche diye gaye saare kaam safely handle karta hai:
//   1. Admin Login (PBKDF2-SHA256 verification + 5-attempt Brute-force lock)
//   2. Forgot Password (DOB verification -> New password + session invalidation)
//   3. Change Password (Dashboard Settings se password badalna)
//   4. Website Pages Read & Save (Section-by-section aur full update + validation)
//   5. Hardened Media Upload & Delete (Magic-byte verify, UUID filename, Supabase Storage)
//   6. Structured Security Audit Logging (Server-side only)
// ============================================================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MEDIA_BUCKET = "website-media";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const MAX_CONTENT_JSON_BYTES = 512 * 1024; // 512 KB cap per page save
const ALLOWED_PAGE_KEYS = new Set(["home", "about", "rooms", "facilities", "gallery", "contact"]);
const ALLOWED_INQUIRY_STATUSES = new Set(["new", "contacted", "closed"]);

function cleanInquiryText(value: unknown, maxLen: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLen);
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Admin client: sirf server-side chalta hai, browser ko kabhi nahi milta
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ----------------------------------------------------------------------------
// Helper: Server-side security audit logger (Never logs secrets or passwords)
// ----------------------------------------------------------------------------
function auditLog(event: string, meta: Record<string, unknown> = {}) {
  console.info(
    JSON.stringify({
      audit: event,
      ts: new Date().toISOString(),
      ...meta,
    }),
  );
}

// ----------------------------------------------------------------------------
// Helper: JSON response (No caching, nosniff, server-to-server proxy only)
// ----------------------------------------------------------------------------
function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ----------------------------------------------------------------------------
// Helper: Constant-time byte comparison (Prevents timing attacks)
// ----------------------------------------------------------------------------
function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

// ----------------------------------------------------------------------------
// Helper: PBKDF2-SHA256 Password & DOB Hashing / Verification
// Format: pbkdf2_sha256$<iterations>$<saltHex>$<hashHex>
// ----------------------------------------------------------------------------
async function hashSecret(plainText: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 100000;
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(plainText),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return `pbkdf2_sha256$${iterations}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifySecret(plainText: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10000) return false;
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);

  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(plainText),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    expected.length * 8,
  );
  return constantTimeEqual(new Uint8Array(bits), expected);
}

// ----------------------------------------------------------------------------
// Helper: HMAC-SHA256 Admin Session Token (Signed with server-only secret)
// ----------------------------------------------------------------------------
async function getSessionCryptoKey(): Promise<CryptoKey> {
  const rawSecret = await crypto.subtle.digest(
    "SHA-256",
    textEncoder.encode(`${SUPABASE_SERVICE_ROLE_KEY}|elite-stay-admin-session-v1`),
  );
  return crypto.subtle.importKey(
    "raw",
    rawSecret,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function createSessionToken(sessionVersion: number): Promise<string> {
  const payload = {
    role: "admin",
    sv: sessionVersion,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = toBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await getSessionCryptoKey();
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, textEncoder.encode(payloadB64)),
  );
  return `${payloadB64}.${toBase64Url(sig)}`;
}

async function verifySessionToken(
  token: string | null,
  expectedSessionVersion: number,
): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  try {
    const key = await getSessionCryptoKey();
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign("HMAC", key, textEncoder.encode(payloadB64)),
    );
    const providedSig = fromBase64Url(sigB64);
    if (!constantTimeEqual(expectedSig, providedSig)) return false;

    const payload = JSON.parse(textDecoder.decode(fromBase64Url(payloadB64)));
    const now = Math.floor(Date.now() / 1000);
    return (
      payload?.role === "admin" &&
      typeof payload?.exp === "number" &&
      payload.exp > now &&
      payload?.sv === expectedSessionVersion
    );
  } catch {
    return false;
  }
}

// ----------------------------------------------------------------------------
// Helper: Date of Birth Normalization
// ----------------------------------------------------------------------------
function normalizeDob(raw: string): string {
  const trimmed = String(raw || "").trim();
  const ymd = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(trimmed);
  if (ymd) return `${ymd[3]}-${ymd[2]}-${ymd[1]}`;
  const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(trimmed);
  if (dmy) return `${dmy[1]}-${dmy[2]}-${dmy[3]}`;
  return trimmed;
}

// ----------------------------------------------------------------------------
// Helper: Load admin auth row & verify admin session header
// ----------------------------------------------------------------------------
async function getAuthRow() {
  const { data, error } = await supabaseAdmin
    .from("cms_admin_auth")
    .select("*")
    .eq("id", 1)
    .single();
  if (error || !data) throw new Error("Admin auth record missing in database.");
  return data;
}

async function requireAdmin(req: Request): Promise<{ ok: true; authRow: any } | { ok: false; res: Response }> {
  const token = req.headers.get("x-admin-session");
  const authRow = await getAuthRow();
  const valid = await verifySessionToken(token, authRow.session_version);
  if (!valid) {
    return {
      ok: false,
      res: jsonResponse({ ok: false, error: "Unauthorized. Please log in again." }, 401),
    };
  }
  return { ok: true, authRow };
}

function sanitizeSegment(name: string, fallback = "general"): string {
  const clean = String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return clean || fallback;
}

// ----------------------------------------------------------------------------
// Helper: Magic-byte verification for images & videos (blocks SVG/HTML/executables)
// ----------------------------------------------------------------------------
function detectVerifiedMedia(
  bytes: Uint8Array,
  declaredMime: string,
): { mime: string; ext: string } | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: ".png" };
  }

  // GIF: GIF87a / GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mime: "image/gif", ext: ".gif" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: ".webp" };
  }

  // WebM / Matroska: 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { mime: "video/webm", ext: ".webm" };
  }

  // MP4 / QuickTime MOV: ....ftyp
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const isQtBrand =
      (bytes[8] === 0x71 && bytes[9] === 0x74) ||
      declaredMime.toLowerCase() === "video/quicktime";
    return isQtBrand
      ? { mime: "video/quicktime", ext: ".mov" }
      : { mime: "video/mp4", ext: ".mp4" };
  }

  return null;
}

// ============================================================================
// MAIN REQUEST ROUTER
// ============================================================================
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405);
  }

  try {
    const url = new URL(req.url);
    const route = (url.searchParams.get("route") || "health").toLowerCase();

    // 1. HEALTH CHECK
    if (req.method === "GET" && route === "health") {
      const { error } = await supabaseAdmin
        .from("cms_pages")
        .select("page_key")
        .eq("page_key", "home")
        .maybeSingle();
      if (error) {
        console.error("[website-cms] health DB error:", error.message);
        return jsonResponse({ ok: false, error: "Database health check failed." }, 500);
      }
      return jsonResponse({ ok: true, service: "elite-stay-cms", status: "connected" });
    }

    // 2. SESSION CHECK
    if (req.method === "GET" && route === "session") {
      const authRow = await getAuthRow();
      const token = req.headers.get("x-admin-session");
      const authenticated = await verifySessionToken(token, authRow.session_version);
      return jsonResponse({
        ok: true,
        authenticated,
        theme: authRow.admin_theme || "dark-gold",
      });
    }

    // 2B. UPDATE ADMIN THEME (dark-gold | light-blue)
    if (req.method === "POST" && route === "theme") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const body = await req.json().catch(() => ({}));
      const theme = body?.theme === "light-blue" ? "light-blue" : "dark-gold";
      const { error } = await supabaseAdmin
        .from("cms_admin_auth")
        .update({ admin_theme: theme, updated_at: new Date().toISOString() })
        .eq("id", 1);

      if (error) {
        console.error("[website-cms] theme update error:", error.message);
        return jsonResponse({ ok: false, error: "Unable to save theme." }, 500);
      }
      auditLog("admin_theme_changed", { theme });
      return jsonResponse({ ok: true, theme });
    }

    // 3. ADMIN LOGIN
    if (req.method === "POST" && route === "login") {
      const body = await req.json().catch(() => ({}));
      const password = String(body?.password || "");
      if (!password) {
        return jsonResponse({ ok: false, error: "Please enter password." }, 400);
      }

      const authRow = await getAuthRow();
      const now = Date.now();
      if (authRow.login_locked_until && new Date(authRow.login_locked_until).getTime() > now) {
        const minsLeft = Math.ceil((new Date(authRow.login_locked_until).getTime() - now) / 60000);
        return jsonResponse(
          { ok: false, error: `Too many wrong attempts. Try again in ${minsLeft} minute(s).` },
          429,
        );
      }

      const matched = await verifySecret(password, authRow.password_hash);
      if (!matched) {
        const nextFails = (authRow.failed_login_attempts || 0) + 1;
        const shouldLock = nextFails >= MAX_FAILED_ATTEMPTS;
        await supabaseAdmin
          .from("cms_admin_auth")
          .update({
            failed_login_attempts: shouldLock ? 0 : nextFails,
            login_locked_until: shouldLock
              ? new Date(now + LOCK_MINUTES * 60000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", 1);

        auditLog(shouldLock ? "admin_login_locked" : "admin_login_failed", {
          attemptsLeft: shouldLock ? 0 : MAX_FAILED_ATTEMPTS - nextFails,
        });

        return jsonResponse(
          {
            ok: false,
            error: shouldLock
              ? `Too many wrong attempts. Locked for ${LOCK_MINUTES} minutes.`
              : `Incorrect password. (${MAX_FAILED_ATTEMPTS - nextFails} attempts left)`,
          },
          401,
        );
      }

      await supabaseAdmin
        .from("cms_admin_auth")
        .update({
          failed_login_attempts: 0,
          login_locked_until: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);

      const token = await createSessionToken(authRow.session_version);
      auditLog("admin_login_success");
      return jsonResponse({ ok: true, token, theme: authRow.admin_theme || "dark-gold" });
    }

    // 4. FORGOT PASSWORD (Verify Date of Birth -> Set New Password)
    if (req.method === "POST" && route === "forgot-password") {
      const body = await req.json().catch(() => ({}));
      const dobInput = normalizeDob(String(body?.dob || ""));
      const newPassword = String(body?.newPassword || "");

      if (!dobInput) {
        return jsonResponse({ ok: false, error: "Please enter your Date of Birth (DD-MM-YYYY)." }, 400);
      }
      if (newPassword.length < 6) {
        return jsonResponse(
          { ok: false, error: "New password must be at least 6 characters long." },
          400,
        );
      }

      const authRow = await getAuthRow();
      const now = Date.now();
      if (authRow.reset_locked_until && new Date(authRow.reset_locked_until).getTime() > now) {
        const minsLeft = Math.ceil((new Date(authRow.reset_locked_until).getTime() - now) / 60000);
        return jsonResponse(
          { ok: false, error: `Too many wrong DOB attempts. Try again in ${minsLeft} minute(s).` },
          429,
        );
      }

      const dobMatched = await verifySecret(dobInput, authRow.dob_hash);
      if (!dobMatched) {
        const nextFails = (authRow.failed_reset_attempts || 0) + 1;
        const shouldLock = nextFails >= MAX_FAILED_ATTEMPTS;
        await supabaseAdmin
          .from("cms_admin_auth")
          .update({
            failed_reset_attempts: shouldLock ? 0 : nextFails,
            reset_locked_until: shouldLock
              ? new Date(now + LOCK_MINUTES * 60000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", 1);

        auditLog("admin_password_reset_failed", { locked: shouldLock });

        return jsonResponse(
          {
            ok: false,
            error: shouldLock
              ? `Too many wrong DOB attempts. Locked for ${LOCK_MINUTES} minutes.`
              : `Date of Birth does not match. (${MAX_FAILED_ATTEMPTS - nextFails} attempts left)`,
          },
          401,
        );
      }

      const newHash = await hashSecret(newPassword);
      const nextSessionVersion = (authRow.session_version || 1) + 1;
      await supabaseAdmin
        .from("cms_admin_auth")
        .update({
          password_hash: newHash,
          session_version: nextSessionVersion,
          failed_reset_attempts: 0,
          reset_locked_until: null,
          failed_login_attempts: 0,
          login_locked_until: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);

      auditLog("admin_password_reset");
      return jsonResponse({ ok: true, message: "Password reset successful! You can now log in." });
    }

    // 5. CHANGE PASSWORD (Inside Dashboard Settings)
    if (req.method === "POST" && route === "change-password") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const body = await req.json().catch(() => ({}));
      const currentPassword = String(body?.currentPassword || "");
      const newPassword = String(body?.newPassword || "");

      if (!currentPassword || !newPassword) {
        return jsonResponse({ ok: false, error: "Current and new password are required." }, 400);
      }
      if (newPassword.length < 6) {
        return jsonResponse(
          { ok: false, error: "New password must be at least 6 characters long." },
          400,
        );
      }

      const matched = await verifySecret(currentPassword, check.authRow.password_hash);
      if (!matched) {
        auditLog("admin_password_change_failed");
        return jsonResponse({ ok: false, error: "Current password is incorrect." }, 401);
      }

      const newHash = await hashSecret(newPassword);
      const nextSessionVersion = (check.authRow.session_version || 1) + 1;
      await supabaseAdmin
        .from("cms_admin_auth")
        .update({
          password_hash: newHash,
          session_version: nextSessionVersion,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);

      const newToken = await createSessionToken(nextSessionVersion);
      auditLog("admin_password_changed");
      return jsonResponse({
        ok: true,
        token: newToken,
        message: "Password updated successfully!",
      });
    }

    // 6. GET WEBSITE PAGE CONTENT (Public - supports route=home or route=page&key=about)
    if (req.method === "GET" && (route === "home" || route === "page")) {
      const pageKey = route === "home"
        ? "home"
        : String(url.searchParams.get("key") || "home").toLowerCase().trim();
      if (!ALLOWED_PAGE_KEYS.has(pageKey)) {
        return jsonResponse({ ok: false, error: "Invalid page key." }, 400);
      }

      const { data, error } = await supabaseAdmin
        .from("cms_pages")
        .select("page_key, title, content, updated_at")
        .eq("page_key", pageKey)
        .single();
      if (error || !data) {
        return jsonResponse({ ok: false, error: "Page content not found." }, 404);
      }
      return jsonResponse({
        ok: true,
        page: data.page_key,
        title: data.title,
        content: data.content,
        updatedAt: data.updated_at,
      });
    }

    // 7. SAVE WEBSITE PAGE CONTENT (Admin-only - supports full content or single section merge)
    if (req.method === "POST" && (route === "home" || route === "page")) {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const pageKey = route === "home"
        ? "home"
        : String(url.searchParams.get("key") || "home").toLowerCase().trim();
      if (!ALLOWED_PAGE_KEYS.has(pageKey)) {
        return jsonResponse({ ok: false, error: "Invalid page key." }, 400);
      }

      const rawText = await req.text();
      if (rawText.length > MAX_CONTENT_JSON_BYTES) {
        return jsonResponse({ ok: false, error: "Content payload too large." }, 413);
      }

      let body: Record<string, any> = {};
      try {
        body = JSON.parse(rawText || "{}");
      } catch {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400);
      }

      const sectionKey = typeof body?.sectionKey === "string" ? body.sectionKey.trim() : "";
      if (sectionKey && !/^[a-zA-Z0-9_]{1,64}$/.test(sectionKey)) {
        return jsonResponse({ ok: false, error: "Invalid section key." }, 400);
      }

      const { data: existingRow, error: fetchErr } = await supabaseAdmin
        .from("cms_pages")
        .select("content")
        .eq("page_key", pageKey)
        .single();
      if (fetchErr || !existingRow) {
        return jsonResponse({ ok: false, error: "Existing page content not found." }, 404);
      }

      let nextContent = existingRow.content || {};
      if (sectionKey) {
        if (body?.sectionData === undefined || body?.sectionData === null) {
          return jsonResponse({ ok: false, error: "Missing sectionData for section update." }, 400);
        }
        nextContent = {
          ...nextContent,
          [sectionKey]: body.sectionData,
        };
      } else if (body?.content && typeof body.content === "object" && !Array.isArray(body.content)) {
        nextContent = body.content;
      } else {
        return jsonResponse({ ok: false, error: "Invalid request payload." }, 400);
      }

      const nowIso = new Date().toISOString();
      const { data: updatedRow, error: updateErr } = await supabaseAdmin
        .from("cms_pages")
        .update({ content: nextContent, updated_at: nowIso })
        .eq("page_key", pageKey)
        .select("content, updated_at")
        .single();

      if (updateErr) {
        console.error("[website-cms] page update error:", updateErr.message);
        return jsonResponse({ ok: false, error: "Failed to save page changes." }, 500);
      }

      auditLog("cms_page_updated", { pageKey, sectionKey: sectionKey || "FULL_PAGE" });
      return jsonResponse({
        ok: true,
        page: pageKey,
        content: updatedRow.content,
        updatedAt: updatedRow.updated_at,
      });
    }

    // 8. LIST UPLOADED MEDIA (Admin-only)
    if (req.method === "GET" && route === "media") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const pageFilter = String(url.searchParams.get("page") || "home").toLowerCase().trim();
      if (!ALLOWED_PAGE_KEYS.has(pageFilter)) {
        return jsonResponse({ ok: false, error: "Invalid page filter." }, 400);
      }
      const { data, error } = await supabaseAdmin
        .from("cms_media_assets")
        .select("id, page_key, section_key, file_name, storage_path, public_url, mime_type, file_size, created_at")
        .eq("page_key", pageFilter)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        console.error("[website-cms] list media error:", error.message);
        return jsonResponse({ ok: false, error: "Unable to list media." }, 500);
      }
      return jsonResponse({ ok: true, items: data || [] });
    }

    // 9. UPLOAD IMAGE / VIDEO FILE (Admin-only - magic-byte + cryptographic UUID path)
    if (req.method === "POST" && route === "media") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const formData = await req.formData();
      const file = formData.get("file");
      const rawPageKey = String(formData.get("pageKey") || "home").toLowerCase().trim();
      const pageKey = ALLOWED_PAGE_KEYS.has(rawPageKey) ? rawPageKey : "home";
      const sectionKey = sanitizeSegment(String(formData.get("sectionKey") || "general"));

      if (!(file instanceof File)) {
        return jsonResponse({ ok: false, error: "No valid media file provided." }, 400);
      }
      if (file.size === 0 || file.size > 10 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: "File size must be between 1 byte and 10 MB." }, 400);
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      const verified = detectVerifiedMedia(bytes, file.type || "");
      if (!verified) {
        auditLog("media_upload_rejected", { pageKey, sectionKey, declaredType: file.type || "unknown" });
        return jsonResponse(
          { ok: false, error: "Only verified JPG, PNG, WebP, GIF, MP4, WebM or MOV files are allowed." },
          400,
        );
      }

      const safeFileName = `${crypto.randomUUID()}${verified.ext}`;
      const storagePath = `${pageKey}/${sectionKey}/${safeFileName}`;

      const { error: uploadErr } = await supabaseAdmin.storage
        .from(MEDIA_BUCKET)
        .upload(storagePath, bytes, {
          contentType: verified.mime,
          upsert: false,
        });

      if (uploadErr) {
        console.error("[website-cms] storage upload error:", uploadErr.message);
        return jsonResponse({ ok: false, error: "Media upload failed." }, 500);
      }

      const { data: pub } = supabaseAdmin.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);
      const publicUrl = pub.publicUrl;

      const { data: assetRow, error: dbErr } = await supabaseAdmin
        .from("cms_media_assets")
        .insert({
          page_key: pageKey,
          section_key: sectionKey,
          file_name: safeFileName,
          storage_path: storagePath,
          public_url: publicUrl,
          mime_type: verified.mime,
          file_size: file.size,
        })
        .select("*")
        .single();

      if (dbErr) {
        console.error("[website-cms] asset insert error:", dbErr.message);
        return jsonResponse({ ok: false, error: "Unable to record uploaded asset." }, 500);
      }

      auditLog("media_uploaded", { pageKey, sectionKey, mime: verified.mime, size: file.size });
      return jsonResponse({ ok: true, asset: assetRow });
    }

    // 10. DELETE UPLOADED MEDIA FILE (Admin-only - verified path pattern)
    if (req.method === "DELETE" && route === "media") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const body = await req.json().catch(() => ({}));
      const storagePath = String(body?.storagePath || url.searchParams.get("storagePath") || "").trim();
      const publicUrl = String(body?.publicUrl || "").trim();

      let targetPath = storagePath;
      if (!targetPath && publicUrl.includes(`/${MEDIA_BUCKET}/`)) {
        targetPath = decodeURIComponent(publicUrl.split(`/${MEDIA_BUCKET}/`)[1] || "").split("?")[0];
      }
      if (
        !targetPath ||
        targetPath.includes("..") ||
        !/^[a-z0-9_-]+\/[a-z0-9_-]+\/[a-z0-9._-]+$/i.test(targetPath)
      ) {
        return jsonResponse({ ok: false, error: "Invalid storage path or public URL." }, 400);
      }

      const { error: removeErr } = await supabaseAdmin.storage
        .from(MEDIA_BUCKET)
        .remove([targetPath]);
      if (removeErr) {
        console.error("[website-cms] storage remove error:", removeErr.message);
        return jsonResponse({ ok: false, error: "Unable to remove storage file." }, 500);
      }

      await supabaseAdmin.from("cms_media_assets").delete().eq("storage_path", targetPath);
      auditLog("media_deleted", { storagePath: targetPath });
      return jsonResponse({ ok: true, deletedPath: targetPath });
    }

    // 11. SUBMIT WEBSITE ENQUIRY FORM (Public - validated & stored safely for Admin)
    if (req.method === "POST" && route === "inquiry") {
      const body = await req.json().catch(() => ({}));
      const name = cleanInquiryText(body?.name, 120);
      const phone = cleanInquiryText(body?.phone, 25);

      if (!name) {
        return jsonResponse({ ok: false, error: "Please enter your full name." }, 400);
      }
      if (!/^[0-9+()\s-]{6,25}$/.test(phone)) {
        return jsonResponse({ ok: false, error: "Please enter a valid mobile number." }, 400);
      }

      const rawChannel = cleanInquiryText(body?.channel, 20).toLowerCase();
      const channel = rawChannel === "whatsapp" ? "whatsapp" : "web";
      const source = cleanInquiryText(body?.source, 60) || "Contact Form";
      const pageUrl = cleanInquiryText(body?.pageUrl, 240);
      const email = cleanInquiryText(body?.email, 160);
      const roomType = cleanInquiryText(body?.roomType, 120);
      const roomPrice = cleanInquiryText(body?.roomPrice, 80);
      const moveDate = cleanInquiryText(body?.moveDate, 40);
      const occupants = cleanInquiryText(body?.occupants, 20);
      const roomPreference = cleanInquiryText(body?.roomPreference, 80);
      const washroomPreference = cleanInquiryText(body?.washroomPreference, 80);
      const message = cleanInquiryText(body?.message, 2000);

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("cms_inquiries")
        .insert({
          source,
          channel,
          page_url: pageUrl,
          name,
          phone,
          email,
          room_type: roomType,
          room_price: roomPrice,
          move_date: moveDate,
          occupants,
          room_preference: roomPreference,
          washroom_preference: washroomPreference,
          message,
          status: "new",
        })
        .select("id, created_at")
        .single();

      if (insertErr) {
        console.error("[website-cms] inquiry insert error:", insertErr.message);
        return jsonResponse({ ok: false, error: "Unable to save your enquiry right now." }, 500);
      }

      auditLog("inquiry_submitted", { source, channel });
      return jsonResponse({ ok: true, id: inserted?.id, createdAt: inserted?.created_at });
    }

    // 12. LIST FORM ENQUIRIES (Admin-only)
    if (req.method === "GET" && route === "inquiries") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const statusFilter = String(url.searchParams.get("status") || "all").toLowerCase().trim();
      let query = supabaseAdmin
        .from("cms_inquiries")
        .select("id, source, channel, page_url, name, phone, email, room_type, room_price, move_date, occupants, room_preference, washroom_preference, message, status, created_at")
        .order("created_at", { ascending: false })
        .limit(200);

      if (statusFilter !== "all" && ALLOWED_INQUIRY_STATUSES.has(statusFilter)) {
        query = query.eq("status", statusFilter);
      }

      const [listRes, countRes] = await Promise.all([
        query,
        supabaseAdmin
          .from("cms_inquiries")
          .select("id", { count: "exact", head: true })
          .eq("status", "new"),
      ]);

      if (listRes.error) {
        console.error("[website-cms] list inquiries error:", listRes.error.message);
        return jsonResponse({ ok: false, error: "Unable to load form enquiries." }, 500);
      }

      return jsonResponse({
        ok: true,
        items: listRes.data || [],
        newCount: countRes.count || 0,
      });
    }

    // 13. UPDATE ENQUIRY STATUS (Admin-only)
    if (req.method === "PATCH" && route === "inquiries") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const body = await req.json().catch(() => ({}));
      const id = Number(body?.id);
      const nextStatus = String(body?.status || "").toLowerCase().trim();

      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ ok: false, error: "Invalid enquiry ID." }, 400);
      }
      if (!ALLOWED_INQUIRY_STATUSES.has(nextStatus)) {
        return jsonResponse({ ok: false, error: "Invalid enquiry status." }, 400);
      }

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from("cms_inquiries")
        .update({ status: nextStatus })
        .eq("id", id)
        .select("id, status")
        .single();

      if (updateErr || !updated) {
        console.error("[website-cms] inquiry status error:", updateErr?.message);
        return jsonResponse({ ok: false, error: "Unable to update enquiry status." }, 500);
      }

      auditLog("inquiry_status_updated", { id, status: nextStatus });
      return jsonResponse({ ok: true, item: updated });
    }

    // 14. DELETE ENQUIRY (Admin-only)
    if (req.method === "DELETE" && route === "inquiries") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const body = await req.json().catch(() => ({}));
      const id = Number(body?.id || url.searchParams.get("id"));
      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ ok: false, error: "Invalid enquiry ID." }, 400);
      }

      const { error: delErr } = await supabaseAdmin
        .from("cms_inquiries")
        .delete()
        .eq("id", id);

      if (delErr) {
        console.error("[website-cms] inquiry delete error:", delErr.message);
        return jsonResponse({ ok: false, error: "Unable to delete enquiry." }, 500);
      }

      auditLog("inquiry_deleted", { id });
      return jsonResponse({ ok: true, deletedId: id });
    }

    return jsonResponse({ ok: false, error: "Unknown route." }, 404);
  } catch (err: any) {
    console.error("[website-cms] Unhandled exception:", err?.message || err);
    return jsonResponse({ ok: false, error: "Internal server error." }, 500);
  }
});
