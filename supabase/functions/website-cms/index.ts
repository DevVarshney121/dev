// ============================================================================
// THE ELITE STAY PG & HOSTEL - SUPABASE EDGE FUNCTION ("website-cms")
// ============================================================================
// Ye Edge Function aapke backend ka main engine hai. Ye Supabase cloud par
// chalta hai aur niche diye gaye saare kaam safely handle karta hai:
//   1. Admin Login (Password verification + Brute-force lock)
//   2. Forgot Password (Date of Birth verification -> New password save)
//   3. Change Password (Dashboard Settings se password badalna)
//   4. Home Page Content Read & Save (Section-by-section aur full update)
//   5. Image Upload & Delete (Supabase Storage bucket: "website-media")
// ============================================================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MEDIA_BUCKET = "website-media";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Admin client: sirf server-side chalta hai, browser ko kabhi nahi milta
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ----------------------------------------------------------------------------
// Helper: JSON response (No caching so live edits reflect immediately)
// ----------------------------------------------------------------------------
function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, content-type, x-admin-session",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    },
  });
}

// ----------------------------------------------------------------------------
// Helper: Constant-time string/byte comparison (Prevents timing attacks)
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
// Accepts "05-06-2005", "05/06/2005", or "2005-06-05" -> normalizes to "05-06-2005"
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

function sanitizeFileName(name: string): string {
  return String(name || "image")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "upload";
}

// ============================================================================
// MAIN REQUEST ROUTER
// ============================================================================
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return jsonResponse({ ok: true });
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
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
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

      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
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
      return jsonResponse({
        ok: true,
        token: newToken,
        message: "Password updated successfully!",
      });
    }

    const ALLOWED_PAGE_KEYS = new Set(["home", "about", "rooms", "facilities", "gallery", "contact"]);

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
        return jsonResponse({ ok: false, error: error?.message || "Page content not found." }, 404);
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

      const body = await req.json().catch(() => ({}));
      const sectionKey = typeof body?.sectionKey === "string" ? body.sectionKey.trim() : "";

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
      } else if (body?.content && typeof body.content === "object") {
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
        return jsonResponse({ ok: false, error: updateErr.message }, 500);
      }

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

      const pageFilter = url.searchParams.get("page") || "home";
      const { data, error } = await supabaseAdmin
        .from("cms_media_assets")
        .select("*")
        .eq("page_key", pageFilter)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      return jsonResponse({ ok: true, items: data || [] });
    }

    // 9. UPLOAD IMAGE / MEDIA FILE (Admin-only)
    if (req.method === "POST" && route === "media") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const formData = await req.formData();
      const file = formData.get("file");
      const pageKey = sanitizeFileName(String(formData.get("pageKey") || "home"));
      const sectionKey = sanitizeFileName(String(formData.get("sectionKey") || "general"));

      if (!(file instanceof File)) {
        return jsonResponse({ ok: false, error: "No image file provided." }, 400);
      }
      if (file.size > 10 * 1024 * 1024) {
        return jsonResponse({ ok: false, error: "File size must be under 10 MB." }, 400);
      }

      const cleanName = sanitizeFileName(file.name || "photo.jpg");
      const storagePath = `${pageKey}/${sectionKey}/${Date.now()}-${cleanName}`;
      const bytes = new Uint8Array(await file.arrayBuffer());

      const { error: uploadErr } = await supabaseAdmin.storage
        .from(MEDIA_BUCKET)
        .upload(storagePath, bytes, {
          contentType: file.type || "image/jpeg",
          upsert: false,
        });

      if (uploadErr) {
        return jsonResponse({ ok: false, error: uploadErr.message }, 500);
      }

      const { data: pub } = supabaseAdmin.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);
      const publicUrl = pub.publicUrl;

      const { data: assetRow, error: dbErr } = await supabaseAdmin
        .from("cms_media_assets")
        .insert({
          page_key: pageKey,
          section_key: sectionKey,
          file_name: cleanName,
          storage_path: storagePath,
          public_url: publicUrl,
          mime_type: file.type || "image/jpeg",
          file_size: file.size,
        })
        .select("*")
        .single();

      if (dbErr) {
        return jsonResponse({ ok: false, error: dbErr.message }, 500);
      }

      return jsonResponse({ ok: true, asset: assetRow });
    }

    // 10. DELETE UPLOADED MEDIA FILE (Admin-only)
    if (req.method === "DELETE" && route === "media") {
      const check = await requireAdmin(req);
      if (!check.ok) return check.res;

      const body = await req.json().catch(() => ({}));
      const storagePath = String(body?.storagePath || url.searchParams.get("storagePath") || "").trim();
      const publicUrl = String(body?.publicUrl || "").trim();

      let targetPath = storagePath;
      if (!targetPath && publicUrl.includes(`/${MEDIA_BUCKET}/`)) {
        targetPath = publicUrl.split(`/${MEDIA_BUCKET}/`)[1] || "";
      }
      if (!targetPath) {
        return jsonResponse({ ok: false, error: "Missing storagePath or publicUrl." }, 400);
      }

      const { error: removeErr } = await supabaseAdmin.storage
        .from(MEDIA_BUCKET)
        .remove([targetPath]);
      if (removeErr) {
        return jsonResponse({ ok: false, error: removeErr.message }, 500);
      }

      await supabaseAdmin.from("cms_media_assets").delete().eq("storage_path", targetPath);
      return jsonResponse({ ok: true, deletedPath: targetPath });
    }

    return jsonResponse({ ok: false, error: "Unknown route." }, 404);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || "Server error." }, 500);
  }
});
