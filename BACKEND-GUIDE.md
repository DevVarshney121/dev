# The Elite Stay PG & Hostel — Backend & Admin Panel Guide

Ye guide isliye banayi gayi hai taaki aapko (bina coding knowledge ke bhi) hamesha pata rahe ki kaun sa folder/file kya kaam karta hai.

---

## Folder Structure (Kahan Kya Hai?)

- `admin/` — Poora Admin Dashboard (`/admin` URL aur Footer me `User` link se khulta hai)
  - `admin/index.html` — Login screen, Forgot Password screen, Dashboard layout
  - `admin/css/admin.css` — Dark Navy + Gold theme aur mobile layout
  - `admin/js/admin.js` — Login, Password Reset, Photo Upload, aur Home Page ke 12 sections ka editor
- `api/` — Vercel Backend API routes
  - `api/_lib/cms-proxy.js` — Supabase Edge Function se connect aur login cookie handle karta hai
  - `api/auth.js` — Login, Logout, Forgot Password (DOB check), Change Password
  - `api/home.js` — Home page ka data database se lana aur save karna
  - `api/page.js` — Sabhi pages (`home`, `about`, etc.) ka content read/save karna
  - `api/media.js` — Photos Supabase Storage (`website-media`) me upload aur delete karna
  - `api/health.js` — Check karta hai ki backend & database connected hain
- `js/home-cms.js` — Home page aur Room cards ko sabhi pages par live update karta hai
- `js/about-cms.js` — `about.html` khulte hi `/api/page?key=about` se live data update karta hai
- `js/rooms-cms.js` — `rooms.html` khulte hi `/api/page?key=rooms` se live data update karta hai
- `js/facilities-cms.js` — `facilities.html` khulte hi `/api/page?key=facilities` se live data update karta hai
- `js/gallery-cms.js` — `gallery.html` khulte hi `/api/page?key=gallery` se live photos aur categories update karta hai
- `js/contact-cms.js` — `contact.html` khulte hi `/api/page?key=contact` se live details, map aur FAQs update karta hai
- `js/main.js` — Mobile nav, FAQs, filters, lightbox aur `property.html` (Property Details page) ko live CMS se update karta hai
- `supabase/` — Database reference files
  - `supabase/schema.sql` — Database tables (`cms_admin_auth`, `cms_pages`, `cms_media_assets`) ki list
  - `supabase/functions/website-cms/index.ts` — Supabase cloud par chalne wala backend logic
- `scripts/dev-server.js` — Local computer par test karne ke liye (`npm run dev`)
- `vercel.json` — Vercel ko batata hai ki `/admin` kholne par `/admin/index.html` dikhana hai

---

## Admin Login & Password Reset Details

- **Admin Panel kholne ke 2 tarike:**
  1. Website URL ke aage `/admin` lagayein (e.g. `https://yoursite.vercel.app/admin`)
  2. Website ke sabse niche **Footer -> Quick Links** me **`User`** par click karein
- **Forgot Password:** Login screen par **"Forgot Password?"** par click karke apna Date of Birth (`DD-MM-YYYY`) enter karne par turant naya password set kar sakte hain.
- **Change Password:** Dashboard me **Settings** tab se kabhi bhi password badal sakte hain.

---

## Local Computer par Test Kaise Karein?

1. Folder me terminal kholein aur run karein:
   ```bash
   npm run dev
   ```
2. Browser me kholein:
   - Website Home: `http://localhost:3000/`
   - Admin Panel: `http://localhost:3000/admin`
