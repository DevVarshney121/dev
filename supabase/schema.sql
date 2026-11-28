-- =====================================================================
-- THE ELITE STAY PG & HOSTEL - WEBSITE CMS DATABASE SCHEMA (SUPABASE)
-- =====================================================================
-- Note: Ye file sirf reference/documentation ke liye hai.
-- Tables Supabase project "the-elite-stay" me already create ho chuki hain.
-- Aapki purani PG management tables (profiles, payments, etc.) bilkul alag hain.
-- =====================================================================

-- 1. Admin Login & Password Reset Security Table (Private - Sirf Server Access)
CREATE TABLE IF NOT EXISTS public.cms_admin_auth (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  password_hash text NOT NULL,
  dob_hash text NOT NULL,
  session_version integer NOT NULL DEFAULT 1,
  admin_theme text NOT NULL DEFAULT 'dark-gold',
  failed_login_attempts integer NOT NULL DEFAULT 0,
  login_locked_until timestamptz,
  failed_reset_attempts integer NOT NULL DEFAULT 0,
  reset_locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Website Pages Content Table (Har page ka JSON data yahan store hota hai)
CREATE TABLE IF NOT EXISTS public.cms_pages (
  page_key text PRIMARY KEY,        -- Example: 'home', 'about', 'rooms', etc.
  title text NOT NULL,
  content jsonb NOT NULL,           -- Is page ke saare sections aur cards
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Uploaded Images & Videos Table (Admin Dashboard se upload hui files ka record)
CREATE TABLE IF NOT EXISTS public.cms_media_assets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  page_key text NOT NULL DEFAULT 'home',
  section_key text NOT NULL DEFAULT 'general',
  file_name text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  public_url text NOT NULL,
  mime_type text,
  file_size bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Supabase Storage Bucket: "website-media" (Public read, Admin-only upload/delete)
