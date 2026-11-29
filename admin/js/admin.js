/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - ADMIN DASHBOARD SCRIPT (admin/js/admin.js)
 * ============================================================================
 * Code ko 6 simple parts me divide kiya gaya hai taaki padhna aur samajhna
 * aasan ho:
 *   1. Helpers & Toast Notifications
 *   2. Login, Logout, Forgot Password (DOB), Theme Switcher & Change Password
 *   3. Navigation, Mobile Drawer & Section Search
 *   4. Image Compression, Upload & Delete (/api/media)
 *   5. Shared Reusable Page Editor Engine (Home + About + Future Pages)
 *   6. Home Page & About Page Section Definitions
 * ============================================================================ */

(function () {
  "use strict";

  // Global state: yahan har active page ka database data store hota hai
  const pagesState = {
    home: null,
    about: null,
    rooms: null,
    facilities: null,
    gallery: null,
    contact: null,
  };
  let activeNavView = "overview";
  const sectionFilterByPage = { home: "all", about: "all", rooms: "all", facilities: "all", gallery: "all", contact: "all", property: "all" };
  const collapsedSections = new Set();

  // ==========================================================================
  // 1. HELPERS & NOTIFICATIONS
  // ==========================================================================
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function previewSrc(src) {
    const clean = String(src || "").trim();
    if (!clean) return "";
    const schemeCheck = clean.replace(/[\u0000-\u0020]+/g, "");
    if (/^(javascript|vbscript):|^data:(text\/html|image\/svg\+xml)/i.test(schemeCheck)) return "";
    if (/^(https?:|data:|blob:|\/)/i.test(clean)) return clean;
    return "/" + clean.replace(/^\.?\//, "");
  }

  function slugify(text) {
    return String(text || "room")
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");
  }

  function showToast(message, type = "success") {
    const container = $("#toastContainer");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i class="fa-solid ${type === "error" ? "fa-circle-exclamation" : "fa-circle-check"}"></i><span>${esc(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  function readSiteCmsCache(pageKey) {
    try {
      const raw = localStorage.getItem("elite_cms_cache_" + pageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeSiteCmsCache(pageKey, content, updatedAt) {
    try {
      if (content) {
        localStorage.setItem(
          "elite_cms_cache_" + pageKey,
          JSON.stringify({ content, updatedAt: updatedAt || null }),
        );
      }
    } catch {}
  }

  function setLoggedInHint(isLoggedIn) {
    try {
      if (isLoggedIn) localStorage.setItem("elite_admin_logged_in", "1");
      else localStorage.removeItem("elite_admin_logged_in");
    } catch {}
  }

  const lastServerJson = { home: "", about: "", rooms: "", facilities: "", gallery: "", contact: "" };

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      if (res.status === 401 && !url.includes("action=login") && !url.includes("forgot-password")) {
        setLoggedInHint(false);
        if (authScreen && dashboardShell) showAuthScreen();
      }
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  // ==========================================================================
  // 2. AUTHENTICATION, THEME SWITCHER & PASSWORD SETTINGS
  // ==========================================================================
  const authScreen = $("#authScreen");
  const dashboardShell = $("#dashboardShell");
  const loginForm = $("#loginForm");
  const forgotForm = $("#forgotForm");

  $$("[data-toggle-pw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.togglePw);
      if (!target) return;
      const isHidden = target.type === "password";
      target.type = isHidden ? "text" : "password";
      btn.innerHTML = `<i class="fa-solid ${isHidden ? "fa-eye-slash" : "fa-eye"}"></i>`;
    });
  });

  $("#showForgotBtn")?.addEventListener("click", () => {
    loginForm.hidden = true;
    forgotForm.hidden = false;
    $("#loginError").hidden = true;
    $("#forgotError").hidden = true;
    $("#forgotDob").focus();
  });

  $("#backToLoginBtn")?.addEventListener("click", () => {
    forgotForm.hidden = true;
    loginForm.hidden = false;
    $("#forgotError").hidden = true;
  });

  function applyAdminTheme(theme) {
    const clean = theme === "light-blue" ? "light-blue" : "dark-gold";
    document.documentElement.setAttribute("data-theme", clean);
    localStorage.setItem("elite_admin_theme", clean);
    const selectEl = $("#themeSelect");
    if (selectEl) selectEl.value = clean;
  }

  $("#themeSelect")?.addEventListener("change", async (e) => {
    const nextTheme = e.target.value === "light-blue" ? "light-blue" : "dark-gold";
    applyAdminTheme(nextTheme);
    try {
      await apiJson("/api/auth?action=theme", {
        method: "POST",
        body: JSON.stringify({ theme: nextTheme }),
      });
      showToast("Theme updated!");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  function hydrateDashboardFromCache() {
    ["home", "about", "rooms", "facilities", "gallery", "contact"].forEach((pageKey) => {
      if (pagesState[pageKey]) return;
      const cached = readSiteCmsCache(pageKey);
      if (cached?.content) {
        lastServerJson[pageKey] = JSON.stringify(cached.content);
        pagesState[pageKey] = JSON.parse(lastServerJson[pageKey]);
        if (pageKey === "home") updateOverviewStats(cached.updatedAt);
        renderPageEditor(pageKey);
      }
    });
    if (pagesState.rooms) renderPageEditor("property");
  }

  async function initApp() {
    applyAdminTheme(localStorage.getItem("elite_admin_theme") || "dark-gold");
    const hasPreauth = document.documentElement.classList.contains("admin-preauth");
    let savedView = "overview";
    try {
      savedView = sessionStorage.getItem("elite_admin_active_tab") || "overview";
    } catch {}

    if (hasPreauth) {
      authScreen.hidden = true;
      dashboardShell.hidden = false;
      document.documentElement.classList.remove("admin-preauth");
      switchView(savedView);
      hydrateDashboardFromCache();

      const [session] = await Promise.all([
        apiJson("/api/auth?action=session", { method: "GET" }).catch(() => null),
        loadPageData("home", true),
        loadPageData("about", true),
        loadPageData("rooms", true),
        loadPageData("facilities", true),
        loadPageData("gallery", true),
        loadPageData("contact", true),
        loadInquiries(true),
        checkSystemHealth(),
      ]);
      if (session?.theme) applyAdminTheme(session.theme);
      if (session && session.ok && session.authenticated === false) {
        setLoggedInHint(false);
        showAuthScreen();
      } else if (session?.authenticated) {
        setLoggedInHint(true);
      }
      return;
    }

    try {
      const session = await apiJson("/api/auth?action=session", { method: "GET" });
      if (session.theme) applyAdminTheme(session.theme);
      if (session.authenticated) {
        setLoggedInHint(true);
        await openDashboard(savedView);
      } else {
        setLoggedInHint(false);
        showAuthScreen();
      }
    } catch {
      showAuthScreen();
    }
  }

  function showAuthScreen() {
    document.documentElement.classList.remove("admin-preauth");
    authScreen.hidden = false;
    dashboardShell.hidden = true;
  }

  async function openDashboard(initialView = "overview") {
    setLoggedInHint(true);
    document.documentElement.classList.remove("admin-preauth");
    authScreen.hidden = true;
    dashboardShell.hidden = false;
    switchView(initialView);
    hydrateDashboardFromCache();
    await Promise.all([
      loadPageData("home", true),
      loadPageData("about", true),
      loadPageData("rooms", true),
      loadPageData("facilities", true),
      loadPageData("gallery", true),
      loadPageData("contact", true),
      loadInquiries(true),
      checkSystemHealth(),
    ]);
  }

  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("#loginError");
    const okEl = $("#loginSuccess");
    const btn = $("#loginBtn");
    errEl.hidden = true;
    okEl.hidden = true;
    btn.disabled = true;

    try {
      const password = $("#loginPassword").value;
      const loginRes = await apiJson("/api/auth?action=login", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      if (loginRes.theme) applyAdminTheme(loginRes.theme);
      $("#loginPassword").value = "";
      try {
        sessionStorage.setItem("elite_admin_active_tab", "overview");
      } catch {}
      await openDashboard("overview");
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  forgotForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("#forgotError");
    const btn = $("#forgotSubmitBtn");
    errEl.hidden = true;

    const dob = $("#forgotDob").value.trim();
    const newPassword = $("#forgotNewPw").value;
    const confirmPw = $("#forgotConfirmPw").value;

    if (newPassword !== confirmPw) {
      errEl.textContent = "New Password aur Confirm Password match nahi kar rahe.";
      errEl.hidden = false;
      return;
    }

    btn.disabled = true;
    try {
      const res = await apiJson("/api/auth?action=forgot-password", {
        method: "POST",
        body: JSON.stringify({ dob, newPassword }),
      });
      setLoggedInHint(false);
      forgotForm.reset();
      forgotForm.hidden = true;
      loginForm.hidden = false;
      const okEl = $("#loginSuccess");
      okEl.textContent = res.message || "Password reset! Ab naye password se login karein.";
      okEl.hidden = false;
      $("#loginPassword").focus();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  $("#logoutBtn")?.addEventListener("click", async () => {
    setLoggedInHint(false);
    try {
      sessionStorage.removeItem("elite_admin_active_tab");
    } catch {}
    await apiJson("/api/auth?action=logout", { method: "POST" }).catch(() => {});
    showAuthScreen();
    showToast("Logged out successfully.");
  });

  $("#changePwForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const currentPassword = $("#curPw").value;
    const newPassword = $("#newPw").value;
    const confirmPassword = $("#confirmNewPw").value;

    if (newPassword !== confirmPassword) {
      showToast("New password and confirm password do not match.", "error");
      return;
    }
    const btn = $("#changePwBtn");
    btn.disabled = true;
    try {
      await apiJson("/api/auth?action=change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      $("#changePwForm").reset();
      showToast("Admin password updated successfully!");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  async function checkSystemHealth() {
    const badge = $("#healthDbBadge");
    if (!badge) return;
    try {
      const res = await apiJson("/api/health", { method: "GET" });
      badge.textContent = res.ok ? "Connected (Supabase)" : "Issue";
      badge.className = "badge-ok";
    } catch (err) {
      badge.textContent = "Error: " + err.message;
      badge.className = "badge-err";
    }
  }
  $("#checkHealthBtn")?.addEventListener("click", checkSystemHealth);

  // ==========================================================================
  // 3. NAVIGATION, MOBILE DRAWER & SECTION SEARCH
  // ==========================================================================
  const UPCOMING_LABELS = {
    contact: "Contact & Inquiries Management",
  };

  function switchView(navKey) {
    activeNavView = navKey;
    try {
      sessionStorage.setItem("elite_admin_active_tab", navKey);
    } catch {}
    $$(".nav-item").forEach((el) => el.classList.toggle("active", el.dataset.nav === navKey));
    $$(".mb-item").forEach((el) => el.classList.toggle("active", el.dataset.nav === navKey));

    $("#sidebar")?.classList.remove("open");
    $("#sidebarOverlay").hidden = true;
    $$(".view-panel").forEach((p) => (p.hidden = true));

    if (navKey === "overview") {
      $("#view-overview").hidden = false;
    } else if (navKey === "home") {
      $("#view-home").hidden = false;
    } else if (navKey === "about") {
      $("#view-about").hidden = false;
    } else if (navKey === "rooms") {
      $("#view-rooms").hidden = false;
    } else if (navKey === "property") {
      $("#view-property").hidden = false;
      renderPageEditor("property");
    } else if (navKey === "facilities") {
      $("#view-facilities").hidden = false;
    } else if (navKey === "gallery") {
      $("#view-gallery").hidden = false;
    } else if (navKey === "contact") {
      $("#view-contact").hidden = false;
    } else if (navKey === "inquiries") {
      $("#view-inquiries").hidden = false;
      loadInquiries(true);
    } else if (navKey === "settings") {
      $("#view-settings").hidden = false;
    } else {
      $("#upcomingTitle").textContent = UPCOMING_LABELS[navKey] || "Coming Next";
      $("#view-upcoming").hidden = false;
    }
  }

  $$("[data-nav], [data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.nav || btn.dataset.jump;
      if (key) switchView(key);
    });
  });

  $("#mobileMenuBtn")?.addEventListener("click", () => {
    $("#sidebar").classList.add("open");
    $("#sidebarOverlay").hidden = false;
  });
  $("#sidebarOverlay")?.addEventListener("click", () => {
    $("#sidebar").classList.remove("open");
    $("#sidebarOverlay").hidden = true;
  });

  $("#sectionSearch")?.addEventListener("input", (e) => {
    const query = e.target.value.trim().toLowerCase();
    if (activeNavView === "inquiries") {
      inquiryQuery = query;
      const inqInput = $("#inquirySearchInput");
      if (inqInput && inqInput.value !== e.target.value) inqInput.value = e.target.value;
      renderInquiries();
      return;
    }
    const targetPage =
      ["about", "rooms", "facilities", "gallery", "contact", "property"].includes(activeNavView) ? activeNavView : "home";
    if (query) {
      if (targetPage === "home" && activeNavView !== "home") switchView("home");
      sectionFilterByPage[targetPage] = "all";
      const pillsRoot = pageConfigs[targetPage]?.pills();
      $$(".pill-btn", pillsRoot).forEach((b) =>
        b.classList.toggle("active", b.dataset.secFilter === "all"),
      );
    }
    const secRoot = pageConfigs[targetPage]?.container();
    $$(".editor-section", secRoot).forEach((sec) => {
      const text = (sec.dataset.secTitle + " " + sec.dataset.secKey).toLowerCase();
      sec.hidden = Boolean(query) && !text.includes(query);
    });
  });

  // ==========================================================================
  // 4. IMAGE OPTIMIZATION & CLOUD UPLOAD (/api/media)
  // ==========================================================================
  async function optimizeImageIfNeeded(file) {
    if (!file || !file.type.startsWith("image/") || file.type === "image/svg+xml" || file.type === "image/gif") {
      return file;
    }
    if (file.size <= 1.2 * 1024 * 1024) return file;

    return new Promise((resolve) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const maxSide = 1600;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            const safeName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
            resolve(new File([blob], safeName, { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.86,
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      };
      img.src = objUrl;
    });
  }

  async function uploadImageFile(file, pageKey, sectionKey) {
    const readyFile = await optimizeImageIfNeeded(file);
    if (readyFile.size > 4.2 * 1024 * 1024) {
      throw new Error("File 4.2 MB se badi hai — kripya chhoti file chunein ya link paste karein.");
    }
    const fd = new FormData();
    fd.append("file", readyFile);
    fd.append("pageKey", pageKey || "home");
    fd.append("sectionKey", sectionKey || "general");

    const res = await fetch("/api/media", {
      method: "POST",
      credentials: "same-origin",
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Image upload failed.");
    }
    return data.asset.public_url;
  }

  async function deleteSupabaseImageIfCloud(publicUrl) {
    if (!publicUrl || !publicUrl.includes("/website-media/")) return;
    await fetch("/api/media", {
      method: "DELETE",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicUrl }),
    }).catch(() => {});
  }

  // ==========================================================================
  // 5. SHARED PAGE EDITOR ENGINE (HOME + ABOUT + FUTURE PAGES)
  // ==========================================================================
  const pageConfigs = {
    home: {
      container: () => $("#homeSectionsContainer"),
      pills: () => $("#homeSectionPills"),
      saveAllBtn: () => $("#saveAllHomeBtn"),
      label: "Home",
      buildSections: buildHomeSections,
    },
    about: {
      container: () => $("#aboutSectionsContainer"),
      pills: () => $("#aboutSectionPills"),
      saveAllBtn: () => $("#saveAllAboutBtn"),
      label: "About",
      buildSections: buildAboutSections,
    },
    rooms: {
      container: () => $("#roomsSectionsContainer"),
      pills: () => $("#roomsSectionPills"),
      saveAllBtn: () => $("#saveAllRoomsBtn"),
      label: "Rooms",
      buildSections: buildRoomsSections,
    },
    facilities: {
      container: () => $("#facilitiesSectionsContainer"),
      pills: () => $("#facilitiesSectionPills"),
      saveAllBtn: () => $("#saveAllFacilitiesBtn"),
      label: "Facilities",
      buildSections: buildFacilitiesSections,
    },
    gallery: {
      container: () => $("#gallerySectionsContainer"),
      pills: () => $("#gallerySectionPills"),
      saveAllBtn: () => $("#saveAllGalleryBtn"),
      label: "Gallery",
      buildSections: buildGallerySections,
    },
    contact: {
      container: () => $("#contactSectionsContainer"),
      pills: () => $("#contactSectionPills"),
      saveAllBtn: () => $("#saveAllContactBtn"),
      label: "Contact",
      buildSections: buildContactSections,
    },
    property: {
      container: () => $("#propertySectionsContainer"),
      pills: () => $("#propertySectionPills"),
      saveAllBtn: () => $("#saveAllPropertyBtn"),
      label: "Property Page",
      buildSections: buildPropertySections,
    },
  };

  async function loadPageData(pageKey, skipIfUnchanged = false) {
    try {
      const res = await apiJson(`/api/page?key=${encodeURIComponent(pageKey)}`, { method: "GET" });
      const freshStr = JSON.stringify(res.content || {});
      writeSiteCmsCache(pageKey, res.content, res.updatedAt);
      if (pageKey === "home") updateOverviewStats(res.updatedAt);
      if (skipIfUnchanged && lastServerJson[pageKey] === freshStr && pagesState[pageKey]) {
        return;
      }
      lastServerJson[pageKey] = freshStr;
      pagesState[pageKey] = res.content;
      renderPageEditor(pageKey);
      if (pageKey === "home") {
        if (pagesState.about) renderPageEditor("about");
        if (pagesState.rooms) renderPageEditor("rooms");
        if (pagesState.rooms) renderPageEditor("property");
      } else if (pageKey === "rooms") {
        renderPageEditor("property");
      }
    } catch (err) {
      if (!pagesState[pageKey]) {
        showToast(`Failed to load ${pageKey} content: ${err.message}`, "error");
      }
    }
  }

  function updateOverviewStats(updatedAt) {
    const homeData = pagesState.home;
    if (!homeData) return;
    const roomsCount = (homeData.roomsSection?.cards || []).length;
    const photosCount =
      1 +
      (homeData.aboutSection?.images || []).length +
      (homeData.glimpseSection?.images || []).length +
      (homeData.communitySection?.images || []).length +
      (homeData.foodSection?.cards || []).length +
      roomsCount;
    const faqsAndNearby =
      (homeData.faqSection?.items || []).length +
      (homeData.nearbySection?.cards || []).length;

    $("#statHomeSections").textContent = "35";
    $("#statRoomCount").textContent = String(roomsCount);
    $("#statPhotoCount").textContent = String(photosCount);
    $("#statFaqCount").textContent = String(faqsAndNearby);

    if (updatedAt) {
      $("#lastUpdatedLabel").textContent = "Last saved: " + new Date(updatedAt).toLocaleString();
    }
  }

  function getAt(pageKey, path) {
    return path.split(".").reduce((acc, k) => (acc != null ? acc[k] : undefined), pagesState[pageKey]);
  }

  function setAt(pageKey, path, val) {
    const keys = path.split(".");
    let cur = pagesState[pageKey];
    if (!cur) return;
    for (let i = 0; i < keys.length - 1; i++) {
      if (cur[keys[i]] == null) cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = val;
  }

  function syncDerivedTextFields(pageKey, fromTextToArray) {
    const data = pagesState[pageKey];
    if (!data) return;

    if (pageKey === "home") {
      if (!fromTextToArray) {
        if (data.hero) data.hero.pointsText = (data.hero.points || []).join(", ");
        if (data.aboutSection) data.aboutSection.bulletsText = (data.aboutSection.bullets || []).join("\n");
        if (data.foodSection) data.foodSection.pillsText = (data.foodSection.pills || []).join(", ");
        (data.roomsSection?.cards || []).forEach((r) => {
          r.featuresText = (r.features || []).join(", ");
        });
      } else {
        if (data.hero && typeof data.hero.pointsText === "string") {
          data.hero.points = data.hero.pointsText.split(",").map((s) => s.trim()).filter(Boolean);
        }
        if (data.aboutSection && typeof data.aboutSection.bulletsText === "string") {
          data.aboutSection.bullets = data.aboutSection.bulletsText.split("\n").map((s) => s.trim()).filter(Boolean);
        }
        if (data.foodSection && typeof data.foodSection.pillsText === "string") {
          data.foodSection.pills = data.foodSection.pillsText.split(",").map((s) => s.trim()).filter(Boolean);
        }
        (data.roomsSection?.cards || []).forEach((r) => {
          if (typeof r.featuresText === "string") {
            r.features = r.featuresText.split(",").map((s) => s.trim()).filter(Boolean);
          }
          r.slug = slugify(r.title);
        });
      }
    } else if (pageKey === "about") {
      if (!fromTextToArray) {
        if (data.hero) data.hero.pointsText = (data.hero.points || []).join(", ");
        if (data.storySection) data.storySection.paragraphsText = (data.storySection.paragraphs || []).join("\n\n");
      } else {
        if (data.hero && typeof data.hero.pointsText === "string") {
          data.hero.points = data.hero.pointsText.split(",").map((s) => s.trim()).filter(Boolean);
        }
        if (data.storySection && typeof data.storySection.paragraphsText === "string") {
          data.storySection.paragraphs = data.storySection.paragraphsText
            .split(/\n\s*\n/)
            .map((s) => s.trim())
            .filter(Boolean);
        }
      }
    } else if (pageKey === "rooms") {
      if (!fromTextToArray) {
        if (data.hero) data.hero.pointsText = (data.hero.points || []).join(", ");
        if (data.roomDetailsSection) {
          data.roomDetailsSection.amenitiesText = (data.roomDetailsSection.amenities || []).join("\n");
        }
        (data.breakdownSection?.cards || []).forEach((c) => {
          c.itemsText = (c.items || []).join("\n");
        });
      } else {
        if (data.hero && typeof data.hero.pointsText === "string") {
          data.hero.points = data.hero.pointsText.split(",").map((s) => s.trim()).filter(Boolean);
        }
        if (data.roomDetailsSection && typeof data.roomDetailsSection.amenitiesText === "string") {
          data.roomDetailsSection.amenities = data.roomDetailsSection.amenitiesText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean);
        }
        (data.roomDetailsSection?.rooms || []).forEach((r) => {
          if (r.name) r.slug = slugify(r.name);
        });
        (data.breakdownSection?.cards || []).forEach((c) => {
          if (typeof c.itemsText === "string") {
            c.items = c.itemsText.split("\n").map((s) => s.trim()).filter(Boolean);
          }
        });
      }
    } else if (pageKey === "facilities") {
      if (!fromTextToArray) {
        if (data.hero) data.hero.pointsText = (data.hero.points || []).join(", ");
      } else {
        if (data.hero && typeof data.hero.pointsText === "string") {
          data.hero.points = data.hero.pointsText.split(",").map((s) => s.trim()).filter(Boolean);
        }
        (data.comfortsSection?.chips || []).forEach((chip) => {
          if (!chip.key && chip.title) chip.key = slugify(chip.title);
        });
      }
    } else if (pageKey === "gallery") {
      if (!fromTextToArray) {
        if (data.hero) data.hero.pointsText = (data.hero.points || []).join(", ");
      } else {
        if (data.hero && typeof data.hero.pointsText === "string") {
          data.hero.points = data.hero.pointsText.split(",").map((s) => s.trim()).filter(Boolean);
        }
        (data.gallerySection?.categories || []).forEach((cat) => {
          if (!cat.key && cat.label) cat.key = slugify(cat.label);
        });
      }
    } else if (pageKey === "contact") {
      if (!fromTextToArray) {
        if (data.hero) data.hero.pointsText = (data.hero.points || []).join(", ");
      } else {
        if (data.hero && typeof data.hero.pointsText === "string") {
          data.hero.points = data.hero.pointsText.split(",").map((s) => s.trim()).filter(Boolean);
        }
      }
    }
  }

  function flushDomInputsIntoState(pageKey) {
    const container = pageConfigs[pageKey]?.container();
    if (!container) return;
    if (pageKey !== "property" && !pagesState[pageKey]) return;
    if (pageKey === "property" && !pagesState.rooms && !pagesState.home) return;
    let touchedHome = pageKey === "home";
    let touchedRooms = pageKey === "rooms";
    $$("[data-bind]", container).forEach((el) => {
      const target = el.closest("[data-target-page]")?.dataset.targetPage || pageKey;
      if (target === "home") touchedHome = true;
      if (target === "rooms") touchedRooms = true;
      setAt(target, el.dataset.bind, el.value);
    });
    $$("[data-bind-bool]", container).forEach((el) => {
      const target = el.closest("[data-target-page]")?.dataset.targetPage || pageKey;
      if (target === "home") touchedHome = true;
      if (target === "rooms") touchedRooms = true;
      setAt(target, el.dataset.bindBool, el.value === "true");
    });
    if (pageKey !== "property") syncDerivedTextFields(pageKey, true);
    if (touchedHome && pageKey !== "home") syncDerivedTextFields("home", true);
    if (touchedRooms && pageKey !== "rooms") syncDerivedTextFields("rooms", true);
  }

  function syncRoomVideoState(fromPage) {
    const cards = pagesState.home?.roomsSection?.cards;
    const details = pagesState.rooms?.roomDetailsSection?.rooms;
    if (!Array.isArray(cards) || !Array.isArray(details)) return false;
    let changed = false;
    const findMatchedDetail = (card) => {
      const cSlug = card.slug || slugify(card.title);
      let d = details.find((item) => (item.slug || slugify(item.name)) === cSlug);
      if (!d && card.id && /^room-[1-4]$/.test(card.id)) {
        const num = card.id.split("-")[1];
        d = details.find((item) => item.slug === `${num}-seater-room`);
      }
      if (!d && card.filterKey && ["1", "2", "3", "4"].includes(String(card.filterKey))) {
        const sameFilterCards = cards.filter((c) => String(c.filterKey) === String(card.filterKey));
        if (sameFilterCards.length === 1) {
          d = details.find((item) => item.slug === `${card.filterKey}-seater-room`);
        }
      }
      return d || null;
    };

    if (fromPage === "home") {
      cards.forEach((card) => {
        if (card.videoUrl === undefined) return;
        const d = findMatchedDetail(card);
        if (d && (d.videoUrl || "") !== (card.videoUrl || "")) {
          d.videoUrl = card.videoUrl || "";
          changed = true;
        }
      });
    } else if (fromPage === "rooms") {
      cards.forEach((card) => {
        const d = findMatchedDetail(card);
        if (d && d.videoUrl !== undefined && (card.videoUrl || "") !== (d.videoUrl || "")) {
          card.videoUrl = d.videoUrl || "";
          changed = true;
        }
      });
    }
    return changed;
  }

  function refreshAllRoomLinkedTabs() {
    if (pagesState.home) renderPageEditor("home");
    if (pagesState.about) renderPageEditor("about");
    if (pagesState.rooms) {
      renderPageEditor("rooms");
      renderPageEditor("property");
    }
  }

  async function savePageSection(pageKey, sectionKey, btnEl, opts = {}) {
    if (!pagesState[pageKey]) return;
    const flushFrom = opts.flushFromPage || pageKey;
    flushDomInputsIntoState(flushFrom);
    const orig = btnEl ? btnEl.innerHTML : "";
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;
    }
    try {
      const res = await apiJson(`/api/page?key=${encodeURIComponent(pageKey)}`, {
        method: "POST",
        body: JSON.stringify({
          sectionKey,
          sectionData: pagesState[pageKey][sectionKey],
        }),
      });
      lastServerJson[pageKey] = JSON.stringify(res.content || {});
      pagesState[pageKey] = res.content;
      writeSiteCmsCache(pageKey, res.content, res.updatedAt);

      if (pageKey === "home") {
        updateOverviewStats(res.updatedAt);
        if (sectionKey === "roomsSection") {
          if (syncRoomVideoState("home") && pagesState.rooms?.roomDetailsSection) {
            const syncRes = await apiJson(`/api/page?key=rooms`, {
              method: "POST",
              body: JSON.stringify({
                sectionKey: "roomDetailsSection",
                sectionData: pagesState.rooms.roomDetailsSection,
              }),
            });
            lastServerJson.rooms = JSON.stringify(syncRes.content || {});
            pagesState.rooms = syncRes.content;
            writeSiteCmsCache("rooms", syncRes.content, syncRes.updatedAt);
          }
          refreshAllRoomLinkedTabs();
        }
      } else if (pageKey === "rooms") {
        if (sectionKey === "roomDetailsSection" && syncRoomVideoState("rooms") && pagesState.home?.roomsSection) {
          const homeSync = await apiJson(`/api/page?key=home`, {
            method: "POST",
            body: JSON.stringify({
              sectionKey: "roomsSection",
              sectionData: pagesState.home.roomsSection,
            }),
          });
          lastServerJson.home = JSON.stringify(homeSync.content || {});
          pagesState.home = homeSync.content;
          writeSiteCmsCache("home", homeSync.content, homeSync.updatedAt);
          updateOverviewStats(homeSync.updatedAt);
        }
        refreshAllRoomLinkedTabs();
      } else if (flushFrom !== pageKey && pagesState[flushFrom]) {
        renderPageEditor(flushFrom);
      }
      showToast(`Saved & updated on live ${pageConfigs[pageKey].label} page!`);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = orig;
      }
    }
  }

  async function saveAllPage(pageKey, btnEl) {
    if (pageKey === "property") {
      if (!pagesState.rooms) return;
      flushDomInputsIntoState("property");
      syncRoomVideoState("home");
      const orig = btnEl ? btnEl.innerHTML : "";
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving All...`;
      }
      try {
        const [roomsRes, homeRes] = await Promise.all([
          apiJson(`/api/page?key=rooms`, {
            method: "POST",
            body: JSON.stringify({ content: pagesState.rooms }),
          }),
          pagesState.home?.roomsSection
            ? apiJson(`/api/page?key=home`, {
                method: "POST",
                body: JSON.stringify({
                  sectionKey: "roomsSection",
                  sectionData: pagesState.home.roomsSection,
                }),
              })
            : Promise.resolve(null),
        ]);
        lastServerJson.rooms = JSON.stringify(roomsRes.content || {});
        pagesState.rooms = roomsRes.content;
        writeSiteCmsCache("rooms", roomsRes.content, roomsRes.updatedAt);
        if (homeRes) {
          lastServerJson.home = JSON.stringify(homeRes.content || {});
          pagesState.home = homeRes.content;
          writeSiteCmsCache("home", homeRes.content, homeRes.updatedAt);
          updateOverviewStats(homeRes.updatedAt);
        }
        refreshAllRoomLinkedTabs();
        showToast("All Property Page sections saved & live!");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        if (btnEl) {
          btnEl.disabled = false;
          btnEl.innerHTML = orig;
        }
      }
      return;
    }

    if (!pagesState[pageKey]) return;
    flushDomInputsIntoState(pageKey);
    if (pageKey === "home" || pageKey === "about") syncRoomVideoState("home");
    else if (pageKey === "rooms") syncRoomVideoState("home");
    const orig = btnEl ? btnEl.innerHTML : "";
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving All...`;
    }
    try {
      const res = await apiJson(`/api/page?key=${encodeURIComponent(pageKey)}`, {
        method: "POST",
        body: JSON.stringify({ content: pagesState[pageKey] }),
      });
      lastServerJson[pageKey] = JSON.stringify(res.content || {});
      pagesState[pageKey] = res.content;
      writeSiteCmsCache(pageKey, res.content, res.updatedAt);
      if ((pageKey === "rooms" || pageKey === "about") && pagesState.home?.roomsSection) {
        const homeRes = await apiJson(`/api/page?key=home`, {
          method: "POST",
          body: JSON.stringify({
            sectionKey: "roomsSection",
            sectionData: pagesState.home.roomsSection,
          }),
        });
        lastServerJson.home = JSON.stringify(homeRes.content || {});
        pagesState.home = homeRes.content;
        writeSiteCmsCache("home", homeRes.content, homeRes.updatedAt);
        updateOverviewStats(homeRes.updatedAt);
        refreshAllRoomLinkedTabs();
      } else if (pageKey === "home") {
        if (pagesState.rooms?.roomDetailsSection) {
          const rSync = await apiJson(`/api/page?key=rooms`, {
            method: "POST",
            body: JSON.stringify({
              sectionKey: "roomDetailsSection",
              sectionData: pagesState.rooms.roomDetailsSection,
            }),
          });
          lastServerJson.rooms = JSON.stringify(rSync.content || {});
          pagesState.rooms = rSync.content;
          writeSiteCmsCache("rooms", rSync.content, rSync.updatedAt);
        }
        updateOverviewStats(res.updatedAt);
        refreshAllRoomLinkedTabs();
      }
      showToast(`All ${pageConfigs[pageKey].label} sections saved & live!`);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = orig;
      }
    }
  }

  // Reusable HTML Field Builders (Parameterized by pageKey)
  function textField(pageKey, label, path, full = false, placeholder = "") {
    return `<div class="field-group ${full ? "full" : ""}">
      <label>${esc(label)}</label>
      <input type="text" data-bind="${esc(path)}" value="${esc(getAt(pageKey, path) ?? "")}" placeholder="${esc(placeholder)}">
    </div>`;
  }

  function selectField(pageKey, label, path, options, full = false) {
    const cur = String(getAt(pageKey, path) ?? "");
    const hasCur = options.some((opt) => String(opt.value) === cur);
    const list = hasCur || !cur ? options : [...options, { value: cur, label: cur }];
    return `<div class="field-group ${full ? "full" : ""}">
      <label>${esc(label)}</label>
      <select data-bind="${esc(path)}">
        ${list.map((opt) => `<option value="${esc(opt.value)}" ${String(opt.value) === cur ? "selected" : ""}>${esc(opt.label)}</option>`).join("")}
      </select>
    </div>`;
  }

  function textareaField(pageKey, label, path, full = true) {
    return `<div class="field-group ${full ? "full" : ""}">
      <label>${esc(label)}</label>
      <textarea data-bind="${esc(path)}">${esc(getAt(pageKey, path) ?? "")}</textarea>
    </div>`;
  }

  function imageUploadField(pageKey, label, path, sectionKey, full = true) {
    const currentUrl = getAt(pageKey, path) || "";
    const resolved = previewSrc(currentUrl);
    return `<div class="field-group ${full ? "full" : ""}">
      <label>${esc(label)}</label>
      <div class="image-upload-row">
        ${resolved
          ? `<img class="img-preview" src="${esc(resolved)}" alt="Preview">`
          : `<div class="img-empty-box">No image</div>`}
        <div class="img-controls">
          <input type="text" data-bind="${esc(path)}" value="${esc(currentUrl)}" placeholder="Image URL or upload below">
          <div class="img-btn-row">
            <label class="btn-sm" style="cursor:pointer">
              <i class="fa-solid fa-cloud-arrow-up"></i> Upload / Change Image
              <input type="file" accept="image/*" hidden data-upload-path="${esc(path)}" data-upload-sec="${esc(sectionKey)}">
            </label>
            <button type="button" class="btn-danger-sm" data-clear-img="${esc(path)}">
              <i class="fa-solid fa-trash"></i> Remove Image
            </button>
          </div>
        </div>
      </div>
    </div>`;
  }

  function videoUploadField(pageKey, label, path, sectionKey, full = true) {
    const currentUrl = getAt(pageKey, path) || "";
    const resolved = previewSrc(currentUrl);
    return `<div class="field-group ${full ? "full" : ""}">
      <label>${esc(label)}</label>
      <div class="image-upload-row">
        ${resolved ? `<video class="img-preview" muted playsinline preload="metadata" src="${esc(resolved)}"></video>` : `<div class="img-empty-box"><i class="fa-solid fa-video"></i></div>`}
        <div class="img-controls">
          <input type="text" data-bind="${esc(path)}" value="${esc(currentUrl)}" placeholder="Video URL or upload MP4/WebM (< 4.2 MB)">
          <div class="img-btn-row">
            <label class="btn-sm" style="cursor:pointer">
              <i class="fa-solid fa-cloud-arrow-up"></i> Upload Video
              <input type="file" accept="video/*" hidden data-upload-path="${esc(path)}" data-upload-sec="${esc(sectionKey)}">
            </label>
            <button type="button" class="btn-danger-sm" data-clear-img="${esc(path)}">
              <i class="fa-solid fa-trash"></i> Remove Video
            </button>
          </div>
        </div>
      </div>
    </div>`;
  }

  function sectionWrapper(pageKey, num, key, title, subtitle, innerHtml, targetPage = "") {
    const collapseId = `${pageKey}:${key}`;
    const isCollapsed = collapsedSections.has(collapseId);
    const targetAttr = targetPage ? `data-target-page="${esc(targetPage)}"` : "";
    return `<article class="editor-section ${isCollapsed ? "collapsed" : ""}" data-sec-key="${esc(key)}" data-sec-title="${esc(title)}" ${targetAttr}>
      <div class="editor-sec-head">
        <div class="editor-sec-title">
          <span class="sec-num">${num}</span>
          <div>
            <h3>${esc(title)}</h3>
            <small>${esc(subtitle)}</small>
          </div>
        </div>
        <div class="editor-sec-actions">
          <button type="button" class="btn-sm" data-toggle-sec="${esc(key)}">
            <i class="fa-solid ${isCollapsed ? "fa-chevron-down" : "fa-chevron-up"}"></i> ${isCollapsed ? "Expand" : "Collapse"}
          </button>
          <button type="button" class="btn-gold" data-save-sec="${esc(key)}">
            <i class="fa-solid fa-floppy-disk"></i> Save Section
          </button>
        </div>
      </div>
      <div class="editor-sec-body">${innerHtml}</div>
    </article>`;
  }

  function itemToolbar(listPath, idx, total) {
    return `<div class="item-card-tools">
      ${idx > 0 ? `<button type="button" class="btn-sm" data-move-up="${esc(listPath)}" data-idx="${idx}" title="Move Up">↑</button>` : ""}
      ${idx < total - 1 ? `<button type="button" class="btn-sm" data-move-down="${esc(listPath)}" data-idx="${idx}" title="Move Down">↓</button>` : ""}
      <button type="button" class="btn-danger-sm" data-remove-item="${esc(listPath)}" data-idx="${idx}">
        <i class="fa-solid fa-trash"></i> Delete
      </button>
    </div>`;
  }

  function applySectionVisibility(pageKey) {
    const container = pageConfigs[pageKey]?.container();
    if (!container) return;
    const filter = sectionFilterByPage[pageKey] || "all";
    $$(".editor-section", container).forEach((sec) => {
      sec.hidden = filter !== "all" && sec.dataset.secKey !== filter;
    });
  }

  function renderPageEditor(pageKey) {
    const cfg = pageConfigs[pageKey];
    const container = cfg?.container();
    const data = pageKey === "property" ? pagesState.rooms : pagesState[pageKey];
    if (!cfg || !container || !data) return;

    if (pageKey === "property" || pageKey === "about" || pageKey === "rooms") {
      if (pageKey === "property") syncDerivedTextFields("rooms", false);
      else syncDerivedTextFields(pageKey, false);
      if (pagesState.home) syncDerivedTextFields("home", false);
    } else {
      syncDerivedTextFields(pageKey, false);
    }
    container.innerHTML = cfg.buildSections(data).join("");
    applySectionVisibility(pageKey);
  }

  const ITEM_TEMPLATES = {
    stat: () => ({ icon: "✦", title: "New Highlight", subtitle: "Short detail" }),
    room: () => ({
      id: "room-" + Date.now(),
      slug: "new-room",
      filterKey: "4",
      title: "New Room Option",
      image: "images/3 Seater Room.jpeg",
      extraImages: [],
      videoUrl: "",
      price: "₹10,000",
      priceUnit: "/ month",
      badge: "Available",
      showBadge: true,
      features: ["♧ Furnished", "❄ AC", "⌁ Wi-Fi"],
      submitText: "Submit",
      detailsText: "View Details →",
    }),
    facility: () => ({ icon: "✦", title: "New Facility", description: "Describe this facility." }),
    photo: () => ({ src: "images/PG Exterior.png", alt: "The Elite Stay PG & Hostel" }),
    foodCard: () => ({ src: "images/lunch.png", alt: "Meal photo", title: "Fresh Meal" }),
    faq: () => ({ question: "New Question?", answer: "Write clear answer here." }),
    nearby: () => ({
      category: "market",
      categoryLabel: "Markets & Malls",
      icon: "fa-location-dot",
      name: "New Nearby Place",
      distance: "1.0 km · 5 min",
      mode: "Auto / Walk",
      description: "Nearby landmark description",
      originText: "From Beta 1 Gate No. 1",
      directionsUrl: "https://www.google.com/maps/dir/?api=1&origin=Beta%201%20Greater%20Noida&destination=Greater%20Noida",
    }),
    routineCard: () => ({
      icon: "✦",
      title: "New Resident Group",
      description: "Describe how this stay fits their routine.",
      linkText: "Explore Rooms →",
      linkUrl: "rooms.html",
    }),
    checklistItem: () => ({ title: "New Check Point", description: "Important detail to verify before move-in." }),
    processStep: () => ({ stepNumber: "05", title: "New Step", description: "Describe this move-in step." }),
    neighbourhoodItem: () => ({ icon: "⌖", title: "New Area Benefit", description: "Short description about location." }),
    roomDetail: () => ({
      slug: "new-room",
      name: "New Room",
      type: "Shared room",
      furnishing: "Fully Furnished",
      cooling: "AC",
      washroom: "Attached Washroom",
      preference: "Balcony / Non-Balcony",
      description: "Comfortable furnished accommodation with essential facilities.",
      videoUrl: "",
    }),
    breakdownCard: () => ({ icon: "✦", title: "New Category", items: ["Feature item 1", "Feature item 2"] }),
    compareRow: () => ({ feature: "New Feature", col4: "Included", col3: "Included", col2: "Included", col1: "Included" }),
    checklistPair: () => ({ label: "New Item:", detail: "Details about this point." }),
    facilityPhotoCard: () => ({ image: "images/PG Exterior.png", title: "New Facility", description: "Describe this facility." }),
    serviceCard: () => ({ icon: "fa-solid fa-star", title: "New Service Standard", description: "Describe this hygiene or service promise." }),
    comfortChip: () => ({ key: "amenity-" + Date.now(), title: "New Amenity", description: "Describe how this supports daily resident stay." }),
    galleryCat: () => ({ key: "cat-" + Date.now(), label: "New Category" }),
    galleryItem: () => ({ category: "exterior", type: "image", caption: "New PG Photo", src: "images/PG Exterior.png", alt: "The Elite Stay PG & Hostel" }),
    galleryVideoItem: () => ({ category: "hostel-video", type: "video", caption: "Hostel Tour Video", src: "images/hostel-video-1.mp4", alt: "Hostel Tour Video" }),
    contactCard: () => ({ icon: "☎", title: "New Contact", value: "Add phone, email or info" }),
    quickInquiryCard: () => ({ image: "images/3 Seater Room.jpeg", title: "New Inquiry Option", description: "Explain how residents can inquire.", buttonText: "Inquire →", buttonUrl: "#contact-form" }),
    overviewPara: () => ({ heading: "New Section Point:", text: "Describe room comfort, storage or amenities for residents." }),
  };

  // Wire shared events for any configured page (Home, About, Rooms, etc.)
  function wirePageEditor(pageKey) {
    const cfg = pageConfigs[pageKey];
    const container = cfg.container();
    const pills = cfg.pills();
    const saveAllBtn = cfg.saveAllBtn();

    const targetOf = (el) => el?.closest("[data-target-page]")?.dataset.targetPage || pageKey;
    const refreshAffected = (target) => {
      renderPageEditor(pageKey);
      if (target !== pageKey && pagesState[target]) renderPageEditor(target);
      if (target === "home" && pageKey !== "rooms" && pagesState.rooms) renderPageEditor("rooms");
    };

    pills?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-sec-filter]");
      if (!btn) return;
      sectionFilterByPage[pageKey] = btn.dataset.secFilter;
      $$(".pill-btn", pills).forEach((b) => b.classList.toggle("active", b === btn));
      applySectionVisibility(pageKey);
    });

    saveAllBtn?.addEventListener("click", () => saveAllPage(pageKey, saveAllBtn));

    container?.addEventListener("input", (e) => {
      const bindPath = e.target.dataset.bind;
      if (bindPath) {
        const target = targetOf(e.target);
        setAt(target, bindPath, e.target.value);
        syncDerivedTextFields(target, true);
        const row = e.target.closest(".image-upload-row");
        const preview = row?.querySelector(".img-preview");
        const resolved = previewSrc(e.target.value);
        if (preview && resolved) preview.src = resolved;
      }
    });

    container?.addEventListener("change", async (e) => {
      if (e.target.dataset.bindBool) {
        const target = targetOf(e.target);
        setAt(target, e.target.dataset.bindBool, e.target.value === "true");
        return;
      }
      if (e.target.dataset.bind) {
        const target = targetOf(e.target);
        const bindPath = e.target.dataset.bind;
        setAt(target, bindPath, e.target.value);
        syncDerivedTextFields(target, true);
        if (target === "gallery" && /^gallerySection\.items\.\d+\.(type|category)$/.test(bindPath)) {
          const itemIdxMatch = /^gallerySection\.items\.(\d+)\.category$/.exec(bindPath);
          if (itemIdxMatch && e.target.value === "hostel-video") {
            setAt(target, `gallerySection.items.${itemIdxMatch[1]}.type`, "video");
          }
          renderPageEditor(pageKey);
        }
        return;
      }

      const uploadPath = e.target.dataset.uploadPath;
      if (uploadPath && e.target.files?.[0]) {
        const target = targetOf(e.target);
        const file = e.target.files[0];
        const secKey = e.target.dataset.uploadSec || "general";
        const oldUrl = getAt(target, uploadPath);
        const labelEl = e.target.closest("label");
        const origHtml = labelEl.innerHTML;

        try {
          labelEl.style.pointerEvents = "none";
          labelEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Uploading...`;
          const newUrl = await uploadImageFile(file, target, secKey);
          setAt(target, uploadPath, newUrl);
          if (oldUrl && oldUrl !== newUrl) deleteSupabaseImageIfCloud(oldUrl);
          refreshAffected(target);
          showToast("Uploaded! Ab 'Save Section' click karein.");
        } catch (err) {
          showToast(err.message, "error");
          labelEl.innerHTML = origHtml;
          labelEl.style.pointerEvents = "";
        }
      }
    });

    container?.addEventListener("click", async (e) => {
      const toggleBtn = e.target.closest("[data-toggle-sec]");
      if (toggleBtn) {
        const k = `${pageKey}:${toggleBtn.dataset.toggleSec}`;
        if (collapsedSections.has(k)) collapsedSections.delete(k);
        else collapsedSections.add(k);
        renderPageEditor(pageKey);
        return;
      }

      const saveBtn = e.target.closest("[data-save-sec]");
      if (saveBtn) {
        const target = targetOf(saveBtn);
        await savePageSection(target, saveBtn.dataset.saveSec, saveBtn, { flushFromPage: pageKey });
        return;
      }

      const clearBtn = e.target.closest("[data-clear-img]");
      if (clearBtn) {
        const target = targetOf(clearBtn);
        const path = clearBtn.dataset.clearImg;
        const oldUrl = getAt(target, path);
        if (!confirm("Kya aap is media file ko remove karna chahte hain?")) return;
        await deleteSupabaseImageIfCloud(oldUrl);
        setAt(target, path, "");
        refreshAffected(target);
        showToast("Removed. 'Save Section' click karke confirm karein.");
        return;
      }

      const addExtraBtn = e.target.closest("[data-add-extra-img]");
      if (addExtraBtn) {
        const target = targetOf(addExtraBtn);
        const rIdx = Number(addExtraBtn.dataset.addExtraImg);
        const card = pagesState[target]?.roomsSection?.cards?.[rIdx];
        if (card) {
          if (!Array.isArray(card.extraImages)) card.extraImages = [];
          card.extraImages.push("images/3 Seater Room.jpeg");
          refreshAffected(target);
          showToast("Detail photo slot added! Upload image aur 'Save Section' click karein.");
        }
        return;
      }

      const remExtraBtn = e.target.closest("[data-remove-extra-img]");
      if (remExtraBtn) {
        const target = targetOf(remExtraBtn);
        const rIdx = Number(remExtraBtn.dataset.removeExtraImg);
        const exIdx = Number(remExtraBtn.dataset.extraIdx);
        const card = pagesState[target]?.roomsSection?.cards?.[rIdx];
        if (card && Array.isArray(card.extraImages) && card.extraImages[exIdx] !== undefined) {
          if (!confirm("Is detail photo ko delete karna chahte hain?")) return;
          const oldUrl = card.extraImages[exIdx];
          await deleteSupabaseImageIfCloud(oldUrl);
          card.extraImages.splice(exIdx, 1);
          refreshAffected(target);
          showToast("Detail photo removed! 'Save Section' click karke confirm karein.");
        }
        return;
      }

      const addBtn = e.target.closest("[data-add-item]");
      if (addBtn) {
        const target = targetOf(addBtn);
        const listPath = addBtn.dataset.addItem;
        const tpl = ITEM_TEMPLATES[addBtn.dataset.template];
        const arr = getAt(target, listPath);
        if (Array.isArray(arr) && tpl) {
          arr.push(tpl());
          refreshAffected(target);
          showToast("New item added! Details fill karke 'Save Section' click karein.");
        }
        return;
      }

      const remBtn = e.target.closest("[data-remove-item]");
      if (remBtn) {
        const target = targetOf(remBtn);
        const listPath = remBtn.dataset.removeItem;
        const idx = Number(remBtn.dataset.idx);
        const arr = getAt(target, listPath);
        if (Array.isArray(arr) && arr[idx] !== undefined) {
          if (!confirm("Kya aap is item/card ko delete karna chahte hain?")) return;
          const removed = arr[idx];
          if (removed?.image) deleteSupabaseImageIfCloud(removed.image);
          if (removed?.src) deleteSupabaseImageIfCloud(removed.src);
          arr.splice(idx, 1);
          refreshAffected(target);
          showToast("Item deleted! 'Save Section' click karke live update karein.");
        }
        return;
      }

      const upBtn = e.target.closest("[data-move-up]");
      if (upBtn) {
        const target = targetOf(upBtn);
        const arr = getAt(target, upBtn.dataset.moveUp);
        const idx = Number(upBtn.dataset.idx);
        if (Array.isArray(arr) && idx > 0) {
          [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
          refreshAffected(target);
        }
        return;
      }

      const downBtn = e.target.closest("[data-move-down]");
      if (downBtn) {
        const target = targetOf(downBtn);
        const arr = getAt(target, downBtn.dataset.moveDown);
        const idx = Number(downBtn.dataset.idx);
        if (Array.isArray(arr) && idx < arr.length - 1) {
          [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
          refreshAffected(target);
        }
      }
    });
  }

  // ==========================================================================
  // 6. HOME PAGE & ABOUT PAGE SECTION DEFINITIONS
  // ==========================================================================
  // Shared helper used by both Home and Rooms tabs so Room Cards stay 100% synced
  function buildSharedRoomCardsBody(homeData) {
    const p = "home";
    return `<div class="form-2col">
      ${textField(p, "Eyebrow", "roomsSection.eyebrow")}
      ${textField(p, "Section Title", "roomsSection.title")}
      ${textField(p, "Subtitle", "roomsSection.subtitle")}
      ${textField(p, "View All Link Text", "roomsSection.viewAllText")}
      ${textField(p, "View All Link URL", "roomsSection.viewAllUrl")}
      ${textField(p, "Bottom Price Note", "roomsSection.disclaimer")}
    </div>
    <div class="sub-heading-row">
      <h4>Room Cards (${(homeData.roomsSection?.cards || []).length})</h4>
      <button type="button" class="btn-outline-gold" data-add-item="roomsSection.cards" data-template="room">+ Add Room Card</button>
    </div>
    <div class="items-list">
      ${(homeData.roomsSection?.cards || []).map((room, i, arr) => `<div class="item-card">
        <div class="item-card-head"><strong>${esc(room.title || `Room #${i + 1}`)}</strong>${itemToolbar("roomsSection.cards", i, arr.length)}</div>
        <div class="form-2col">
          ${textField(p, "Room Title", `roomsSection.cards.${i}.title`)}
          ${textField(p, "Monthly Price", `roomsSection.cards.${i}.price`)}
          ${textField(p, "Price Unit", `roomsSection.cards.${i}.priceUnit`)}
          ${textField(p, "Badge Text", `roomsSection.cards.${i}.badge`)}
          <div class="field-group">
            <label>Show Badge?</label>
            <select data-bind-bool="roomsSection.cards.${i}.showBadge">
              <option value="true" ${room.showBadge !== false ? "selected" : ""}>Yes (Show)</option>
              <option value="false" ${room.showBadge === false ? "selected" : ""}>No (Hide)</option>
            </select>
          </div>
          ${textField(p, "Seater Key (4 / 3 / 2 / 1)", `roomsSection.cards.${i}.filterKey`)}
          ${textField(p, "Feature Tags (comma separated)", `roomsSection.cards.${i}.featuresText`, true)}
          ${textField(p, "Primary Button Text", `roomsSection.cards.${i}.submitText`)}
          ${textField(p, "Details Button Text", `roomsSection.cards.${i}.detailsText`)}
          ${imageUploadField(p, "Room Card Cover Image (Home, About, Rooms, Details)", `roomsSection.cards.${i}.image`, "rooms")}
          <div class="field-group full">
            <div class="sub-heading-row" style="margin-top:6px">
              <h4>Detail Page Gallery Photos (${(room.extraImages || []).length})</h4>
              <button type="button" class="btn-outline-gold" data-add-extra-img="${i}">+ Add Detail Photo</button>
            </div>
            <div class="items-list">
              ${(room.extraImages || []).map((exSrc, exIdx) => `<div class="image-upload-row">
                ${previewSrc(exSrc) ? `<img class="img-preview" src="${esc(previewSrc(exSrc))}" alt="Detail ${exIdx + 1}">` : `<div class="img-empty-box">No image</div>`}
                <div class="img-controls">
                  <input type="text" data-bind="roomsSection.cards.${i}.extraImages.${exIdx}" value="${esc(exSrc)}" placeholder="Detail image URL">
                  <div class="img-btn-row">
                    <label class="btn-sm" style="cursor:pointer">
                      <i class="fa-solid fa-cloud-arrow-up"></i> Upload / Change
                      <input type="file" accept="image/*" hidden data-upload-path="roomsSection.cards.${i}.extraImages.${exIdx}" data-upload-sec="rooms">
                    </label>
                    <button type="button" class="btn-danger-sm" data-remove-extra-img="${i}" data-extra-idx="${exIdx}">
                      <i class="fa-solid fa-trash"></i> Delete Photo
                    </button>
                  </div>
                </div>
              </div>`).join("")}
            </div>
          </div>
          ${videoUploadField(p, "Room Tour Video (MP4 — Home, About, Rooms, Property)", `roomsSection.cards.${i}.videoUrl`, "videos")}
        </div>
      </div>`).join("")}
    </div>`;
  }

  function buildHomeSections(data) {
    const p = "home";
    return [
      sectionWrapper(
        p, 1, "hero", "Hero Banner",
        "Sabse upar wala blue welcome banner, buttons aur main photo",
        `<div class="form-2col">
          ${textField(p, "Eyebrow Label", "hero.eyebrow")}
          ${textField(p, "Heading Prefix (White)", "hero.titlePrefix")}
          ${textField(p, "Heading Highlight", "hero.titleHighlight")}
          ${textField(p, "Image Alt Text", "hero.imageAlt")}
          ${textareaField(p, "Hero Description", "hero.subtitle")}
          ${textField(p, "Primary Button Text", "hero.primaryBtnText")}
          ${textField(p, "Primary Button Link", "hero.primaryBtnUrl")}
          ${textField(p, "Secondary Button Text", "hero.secondaryBtnText")}
          ${textField(p, "Secondary Button Link", "hero.secondaryBtnUrl")}
          ${textField(p, "Bottom Highlights (comma separated)", "hero.pointsText", true)}
          ${imageUploadField(p, "Hero Right Photo", "hero.image", "hero")}
        </div>`,
      ),
      sectionWrapper(
        p, 2, "stats", "Stats Strip (4 Highlight Cards)",
        "Hero banner ke niche stat cards add/edit/delete karein",
        `<div class="sub-heading-row">
          <h4>Stat Cards (${(data.stats || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="stats" data-template="stat">+ Add Stat Card</button>
        </div>
        <div class="items-list">
          ${(data.stats || []).map((item, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Stat #${i + 1}: ${esc(item.title || "Card")}</strong>${itemToolbar("stats", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Icon / Symbol", `stats.${i}.icon`)}
              ${textField(p, "Main Title", `stats.${i}.title`)}
              ${textField(p, "Subtitle", `stats.${i}.subtitle`, true)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 3, "roomsSection", "Room Cards & Videos (Synced Across All Pages)",
        "Yahan photo, gallery photos ya video change karne par Home, About, Rooms aur Property sabhi pages par update hota hai",
        buildSharedRoomCardsBody(data),
      ),
      sectionWrapper(
        p, 4, "facilitiesSection", "Facilities Preview Cards",
        "Everyday Comforts, All in One Place",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "facilitiesSection.eyebrow")}
          ${textField(p, "Section Title", "facilitiesSection.title")}
          ${textField(p, "Link Text", "facilitiesSection.viewAllText")}
          ${textField(p, "Link URL", "facilitiesSection.viewAllUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Facility Cards (${(data.facilitiesSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="facilitiesSection.cards" data-template="facility">+ Add Facility Card</button>
        </div>
        <div class="items-list">
          ${(data.facilitiesSection?.cards || []).map((card, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Facility #${i + 1}: ${esc(card.title)}</strong>${itemToolbar("facilitiesSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Icon", `facilitiesSection.cards.${i}.icon`)}
              ${textField(p, "Title", `facilitiesSection.cards.${i}.title`)}
              ${textField(p, "Short Description", `facilitiesSection.cards.${i}.description`, true)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 5, "aboutSection", "About Section (More Than a Room, It’s a Home)",
        "Home page par About intro text, checklist bullets aur collage photos",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "aboutSection.eyebrow")}
          ${textField(p, "Title", "aboutSection.title")}
          ${textareaField(p, "Description", "aboutSection.description")}
          ${textField(p, "Button Text", "aboutSection.buttonText")}
          ${textField(p, "Button Link", "aboutSection.buttonUrl")}
          ${textareaField(p, "Checklist Bullets (one per line)", "aboutSection.bulletsText")}
        </div>
        <div class="sub-heading-row">
          <h4>Collage Photos (${(data.aboutSection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="aboutSection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(data.aboutSection?.images || []).map((img, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Photo #${i + 1}</strong>${itemToolbar("aboutSection.images", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Photo Caption / Alt", `aboutSection.images.${i}.alt`, true)}
              ${imageUploadField(p, "Image", `aboutSection.images.${i}.src`, "about")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 6, "glimpseSection", "Glimpse Gallery Strip",
        "A Glimpse of The Elite Stay PG & Hostel",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "glimpseSection.eyebrow")}
          ${textField(p, "Title", "glimpseSection.title")}
          ${textField(p, "Subtitle", "glimpseSection.subtitle", true)}
          ${textField(p, "Link Text", "glimpseSection.viewAllText")}
          ${textField(p, "Link URL", "glimpseSection.viewAllUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Gallery Strip Photos (${(data.glimpseSection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="glimpseSection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(data.glimpseSection?.images || []).map((img, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Glimpse Photo #${i + 1}</strong>${itemToolbar("glimpseSection.images", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Caption / Alt", `glimpseSection.images.${i}.alt`, true)}
              ${imageUploadField(p, "Image", `glimpseSection.images.${i}.src`, "glimpse")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 7, "communitySection", "Life & Community Strip",
        "Space to Study, Relax and Connect",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "communitySection.eyebrow")}
          ${textField(p, "Title", "communitySection.title")}
          ${textField(p, "Subtitle", "communitySection.subtitle", true)}
          ${textField(p, "Link Text", "communitySection.viewAllText")}
          ${textField(p, "Link URL", "communitySection.viewAllUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Community Photos (${(data.communitySection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="communitySection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(data.communitySection?.images || []).map((img, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Community Photo #${i + 1}</strong>${itemToolbar("communitySection.images", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Caption / Alt", `communitySection.images.${i}.alt`, true)}
              ${imageUploadField(p, "Image", `communitySection.images.${i}.src`, "community")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 8, "foodSection", "Food & Dining",
        "Meal description, pills aur food cards",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "foodSection.eyebrow")}
          ${textField(p, "Title", "foodSection.title")}
          ${textareaField(p, "Description", "foodSection.description")}
          ${textField(p, "Meal Pills (comma separated)", "foodSection.pillsText", true)}
          ${textField(p, "Button Text", "foodSection.buttonText")}
          ${textField(p, "Button Link", "foodSection.buttonUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Food Cards (${(data.foodSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="foodSection.cards" data-template="foodCard">+ Add Food Card</button>
        </div>
        <div class="items-list">
          ${(data.foodSection?.cards || []).map((card, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Food Card #${i + 1}: ${esc(card.title)}</strong>${itemToolbar("foodSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Card Title", `foodSection.cards.${i}.title`)}
              ${textField(p, "Image Alt", `foodSection.cards.${i}.alt`)}
              ${imageUploadField(p, "Food Photo", `foodSection.cards.${i}.src`, "food")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 9, "faqSection", "FAQs (Frequently Asked Questions)",
        "Questions aur answers add, edit ya delete karein",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "faqSection.eyebrow")}
          ${textField(p, "Title", "faqSection.title")}
          ${textField(p, "Right Link Text", "faqSection.linkText")}
          ${textField(p, "Right Link URL", "faqSection.linkUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Questions (${(data.faqSection?.items || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="faqSection.items" data-template="faq">+ Add FAQ</button>
        </div>
        <div class="items-list">
          ${(data.faqSection?.items || []).map((faq, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>FAQ #${i + 1}</strong>${itemToolbar("faqSection.items", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Question", `faqSection.items.${i}.question`, true)}
              ${textareaField(p, "Answer", `faqSection.items.${i}.answer`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 10, "findUsSection", "Find Us & Map",
        "Beta 1 address aur Google Maps coordinates",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "findUsSection.eyebrow")}
          ${textField(p, "Title", "findUsSection.title")}
          ${textareaField(p, "Full Address", "findUsSection.address")}
          ${textField(p, "Button Text", "findUsSection.buttonText")}
          ${textField(p, "Map Latitude", "findUsSection.lat")}
          ${textField(p, "Map Longitude", "findUsSection.lng")}
        </div>`,
      ),
      sectionWrapper(
        p, 11, "nearbySection", "Nearby Highlights Cards",
        "Home page par dikhne wale nearby colleges, metro, markets cards",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "nearbySection.eyebrow")}
          ${textField(p, "Title", "nearbySection.title")}
          ${textareaField(p, "Subtitle", "nearbySection.subtitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Nearby Cards (${(data.nearbySection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="nearbySection.cards" data-template="nearby">+ Add Nearby Card</button>
        </div>
        <div class="items-list">
          ${(data.nearbySection?.cards || []).map((loc, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Nearby #${i + 1}: ${esc(loc.name)}</strong>${itemToolbar("nearbySection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Place Name", `nearbySection.cards.${i}.name`)}
              ${textField(p, "Category Label", `nearbySection.cards.${i}.categoryLabel`)}
              ${textField(p, "Distance & Time", `nearbySection.cards.${i}.distance`)}
              ${textField(p, "Travel Mode", `nearbySection.cards.${i}.mode`)}
              ${textField(p, "Description", `nearbySection.cards.${i}.description`, true)}
              ${textField(p, "Origin Label", `nearbySection.cards.${i}.originText`)}
              ${textField(p, "FontAwesome Icon Class", `nearbySection.cards.${i}.icon`)}
              ${textField(p, "Google Maps Directions URL", `nearbySection.cards.${i}.directionsUrl`, true)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 12, "ctaSection", "Bottom Call-to-Action Banner",
        "Footer se pehle wala blue 'Ready to find your place' banner",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "ctaSection.eyebrow")}
          ${textField(p, "Title", "ctaSection.title")}
          ${textareaField(p, "Subtitle", "ctaSection.subtitle")}
          ${textField(p, "Button Text", "ctaSection.buttonText")}
          ${textField(p, "Button URL", "ctaSection.buttonUrl")}
        </div>`,
      ),
    ];
  }

  function buildAboutSections(data) {
    const p = "about";
    return [
      sectionWrapper(
        p, 1, "hero", "About Hero Banner",
        "About page ka top blue banner, buttons aur photo",
        `<div class="form-2col">
          ${textField(p, "Eyebrow Label", "hero.eyebrow")}
          ${textField(p, "Heading Prefix", "hero.titlePrefix")}
          ${textField(p, "Heading Highlight", "hero.titleHighlight")}
          ${textField(p, "Image Alt Text", "hero.imageAlt")}
          ${textareaField(p, "Hero Description", "hero.subtitle")}
          ${textField(p, "Primary Button Text", "hero.primaryBtnText")}
          ${textField(p, "Primary Button Link", "hero.primaryBtnUrl")}
          ${textField(p, "Secondary Button Text", "hero.secondaryBtnText")}
          ${textField(p, "Secondary Button Link", "hero.secondaryBtnUrl")}
          ${textField(p, "Bottom Highlights (comma separated)", "hero.pointsText", true)}
          ${imageUploadField(p, "Hero Right Photo", "hero.image", "hero")}
        </div>`,
      ),
      sectionWrapper(
        p, 2, "storySection", "Our Story Split",
        "About story paragraphs aur right side collage photos",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "storySection.eyebrow")}
          ${textField(p, "Heading", "storySection.title")}
          ${textareaField(p, "Story Paragraphs (blank line se alag karein)", "storySection.paragraphsText")}
          ${textField(p, "Button Text", "storySection.buttonText")}
          ${textField(p, "Button Link", "storySection.buttonUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Story Collage Photos (${(data.storySection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="storySection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(data.storySection?.images || []).map((img, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Story Photo #${i + 1}</strong>${itemToolbar("storySection.images", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Photo Caption / Alt", `storySection.images.${i}.alt`, true)}
              ${imageUploadField(p, "Image", `storySection.images.${i}.src`, "story")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 3, "roomsHeaderSection", "Rooms Section Header",
        "About page par Room Cards ke upar ki heading aur bottom price note",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "roomsHeaderSection.eyebrow")}
          ${textField(p, "Section Title", "roomsHeaderSection.title")}
          ${textField(p, "Link Text", "roomsHeaderSection.viewAllText")}
          ${textField(p, "Link URL", "roomsHeaderSection.viewAllUrl")}
          ${textField(p, "Bottom Price Note", "roomsHeaderSection.disclaimer", true)}
        </div>`,
      ),
      sectionWrapper(
        p, 4, "roomsSection", "Room Cards & Videos (Synced Across All Pages)",
        "Yahan photo, gallery photos ya video change karne par Home, About, Rooms aur Property sabhi pages par update hota hai",
        buildSharedRoomCardsBody(pagesState.home || { roomsSection: { cards: [] } }),
        "home",
      ),
      sectionWrapper(
        p, 5, "approachSection", "Our Approach (What Matters)",
        "Comfort, Convenience, Clear Communication cards",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "approachSection.eyebrow")}
          ${textField(p, "Section Title", "approachSection.title")}
        </div>
        <div class="sub-heading-row">
          <h4>Approach Cards (${(data.approachSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="approachSection.cards" data-template="facility">+ Add Card</button>
        </div>
        <div class="items-list">
          ${(data.approachSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Card #${i + 1}: ${esc(c.title)}</strong>${itemToolbar("approachSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Icon", `approachSection.cards.${i}.icon`)}
              ${textField(p, "Title", `approachSection.cards.${i}.title`)}
              ${textareaField(p, "Description", `approachSection.cards.${i}.description`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 6, "routineSection", "Made For Your Routine",
        "For Students, For Working Professionals, Room Preferences cards",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "routineSection.eyebrow")}
          ${textField(p, "Section Title", "routineSection.title")}
          ${textField(p, "Subtitle", "routineSection.subtitle", true)}
        </div>
        <div class="sub-heading-row">
          <h4>Routine Cards (${(data.routineSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="routineSection.cards" data-template="routineCard">+ Add Routine Card</button>
        </div>
        <div class="items-list">
          ${(data.routineSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>${esc(c.title || `Card #${i + 1}`)}</strong>${itemToolbar("routineSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Icon / Emoji", `routineSection.cards.${i}.icon`)}
              ${textField(p, "Title", `routineSection.cards.${i}.title`)}
              ${textareaField(p, "Description", `routineSection.cards.${i}.description`)}
              ${textField(p, "Link Text", `routineSection.cards.${i}.linkText`)}
              ${textField(p, "Link URL", `routineSection.cards.${i}.linkUrl`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 7, "experienceSection", "Think Beyond The Room",
        "Left photo aur right side daily living checklist items",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "experienceSection.eyebrow")}
          ${textField(p, "Title", "experienceSection.title")}
          ${textareaField(p, "Subtitle", "experienceSection.subtitle")}
          ${textField(p, "Photo Caption Note", "experienceSection.photoNote")}
          ${textField(p, "Image Alt", "experienceSection.imageAlt")}
          ${textField(p, "Button Text", "experienceSection.buttonText")}
          ${textField(p, "Button Link", "experienceSection.buttonUrl")}
          ${imageUploadField(p, "Section Photo", "experienceSection.image", "experience")}
        </div>
        <div class="sub-heading-row">
          <h4>Checklist Items (${(data.experienceSection?.items || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="experienceSection.items" data-template="checklistItem">+ Add Checklist Item</button>
        </div>
        <div class="items-list">
          ${(data.experienceSection?.items || []).map((it, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Item #${i + 1}: ${esc(it.title)}</strong>${itemToolbar("experienceSection.items", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Title", `experienceSection.items.${i}.title`, true)}
              ${textareaField(p, "Description", `experienceSection.items.${i}.description`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 8, "processSection", "Simple Steps Before Move In",
        "01 Choose a Room, 02 Ask Questions, 03 Visit, 04 Confirm Terms",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "processSection.eyebrow")}
          ${textField(p, "Title", "processSection.title")}
          ${textField(p, "Subtitle", "processSection.subtitle", true)}
        </div>
        <div class="sub-heading-row">
          <h4>Process Steps (${(data.processSection?.steps || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="processSection.steps" data-template="processStep">+ Add Step</button>
        </div>
        <div class="items-list">
          ${(data.processSection?.steps || []).map((st, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Step ${esc(st.stepNumber || i + 1)}: ${esc(st.title)}</strong>${itemToolbar("processSection.steps", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Step Number (e.g. 01)", `processSection.steps.${i}.stepNumber`)}
              ${textField(p, "Title", `processSection.steps.${i}.title`)}
              ${textareaField(p, "Description", `processSection.steps.${i}.description`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 9, "neighbourhoodSection", "Around The Neighbourhood",
        "Beta 1 location highlights aur right side map badge card",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "neighbourhoodSection.eyebrow")}
          ${textField(p, "Title", "neighbourhoodSection.title")}
          ${textareaField(p, "Description", "neighbourhoodSection.description")}
          ${textField(p, "Button Text", "neighbourhoodSection.buttonText")}
          ${textField(p, "Map Latitude", "neighbourhoodSection.lat")}
          ${textField(p, "Map Longitude", "neighbourhoodSection.lng")}
          ${textField(p, "Map Card Title", "neighbourhoodSection.mapCardTitle")}
          ${textField(p, "Map Card Area", "neighbourhoodSection.mapCardAddress")}
          ${textField(p, "Map Card Subtext", "neighbourhoodSection.mapCardSubtext")}
          ${textField(p, "Map Pin Icon", "neighbourhoodSection.mapPinIcon")}
        </div>
        <div class="sub-heading-row">
          <h4>Neighbourhood Points (${(data.neighbourhoodSection?.items || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="neighbourhoodSection.items" data-template="neighbourhoodItem">+ Add Point</button>
        </div>
        <div class="items-list">
          ${(data.neighbourhoodSection?.items || []).map((it, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Point #${i + 1}: ${esc(it.title)}</strong>${itemToolbar("neighbourhoodSection.items", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Icon", `neighbourhoodSection.items.${i}.icon`)}
              ${textField(p, "Title", `neighbourhoodSection.items.${i}.title`)}
              ${textareaField(p, "Description", `neighbourhoodSection.items.${i}.description`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 10, "faqSection", "Before You Book FAQs",
        "About page ke Frequently Asked Questions add/edit/delete karein",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "faqSection.eyebrow")}
          ${textField(p, "Title", "faqSection.title")}
          ${textField(p, "Subtitle", "faqSection.subtitle", true)}
        </div>
        <div class="sub-heading-row">
          <h4>Questions (${(data.faqSection?.items || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="faqSection.items" data-template="faq">+ Add FAQ</button>
        </div>
        <div class="items-list">
          ${(data.faqSection?.items || []).map((faq, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>FAQ #${i + 1}</strong>${itemToolbar("faqSection.items", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Question", `faqSection.items.${i}.question`, true)}
              ${textareaField(p, "Answer", `faqSection.items.${i}.answer`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 11, "galleryStripSection", "Life & Spaces Photo Strip",
        "A Look at the Living Experience — 5 photos strip",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "galleryStripSection.eyebrow")}
          ${textField(p, "Title", "galleryStripSection.title")}
          ${textField(p, "Subtitle", "galleryStripSection.subtitle", true)}
          ${textField(p, "Link Text", "galleryStripSection.viewAllText")}
          ${textField(p, "Link URL", "galleryStripSection.viewAllUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Gallery Photos (${(data.galleryStripSection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="galleryStripSection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(data.galleryStripSection?.images || []).map((img, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Photo #${i + 1}</strong>${itemToolbar("galleryStripSection.images", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Caption / Alt", `galleryStripSection.images.${i}.alt`, true)}
              ${imageUploadField(p, "Image", `galleryStripSection.images.${i}.src`, "gallery")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 12, "locationSection", "Our Location Map",
        "Address text aur embedded Google Map",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "locationSection.eyebrow")}
          ${textField(p, "Title", "locationSection.title")}
          ${textareaField(p, "Address", "locationSection.address")}
          ${textField(p, "Button Text", "locationSection.buttonText")}
          ${textField(p, "Map Latitude", "locationSection.lat")}
          ${textField(p, "Map Longitude", "locationSection.lng")}
        </div>`,
      ),
      sectionWrapper(
        p, 13, "ctaSection", "Bottom Call-to-Action Banner",
        "Footer se pehle wala blue banner",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "ctaSection.eyebrow")}
          ${textField(p, "Title", "ctaSection.title")}
          ${textareaField(p, "Subtitle", "ctaSection.subtitle")}
          ${textField(p, "Button Text", "ctaSection.buttonText")}
          ${textField(p, "Button URL", "ctaSection.buttonUrl")}
        </div>`,
      ),
    ];
  }

  function buildRoomDetailsEditorBody(p, data) {
    return `<div class="form-2col">
      ${textareaField(p, "Property Amenities List (one per line)", "roomDetailsSection.amenitiesText")}
    </div>
    <div class="sub-heading-row">
      <h4>Room Detail Profiles (${(data.roomDetailsSection?.rooms || []).length})</h4>
      <button type="button" class="btn-outline-gold" data-add-item="roomDetailsSection.rooms" data-template="roomDetail">+ Add Room Detail</button>
    </div>
    <div class="items-list">
      ${(data.roomDetailsSection?.rooms || []).map((rm, i, arr) => `<div class="item-card">
        <div class="item-card-head"><strong>${esc(rm.name || `Room #${i + 1}`)} (${esc(rm.slug)})</strong>${itemToolbar("roomDetailsSection.rooms", i, arr.length)}</div>
        <div class="form-2col">
          ${textField(p, "Room Name (Matches Card Title)", `roomDetailsSection.rooms.${i}.name`)}
          ${textField(p, "Room Type", `roomDetailsSection.rooms.${i}.type`)}
          ${textField(p, "Furnishing", `roomDetailsSection.rooms.${i}.furnishing`)}
          ${textField(p, "Cooling", `roomDetailsSection.rooms.${i}.cooling`)}
          ${textField(p, "Washroom", `roomDetailsSection.rooms.${i}.washroom`)}
          ${textField(p, "Preference", `roomDetailsSection.rooms.${i}.preference`)}
          ${textareaField(p, "Room Summary Description", `roomDetailsSection.rooms.${i}.description`)}
          ${videoUploadField(p, "Room Tour Video (MP4)", `roomDetailsSection.rooms.${i}.videoUrl`, "videos")}
        </div>
      </div>`).join("")}
    </div>`;
  }

  function buildRoomsSections(data) {
    const p = "rooms";
    const sharedHome = pagesState.home || { roomsSection: { cards: [] } };
    syncDerivedTextFields("home", false);
    return [
      sectionWrapper(
        p, 1, "hero", "Rooms Hero Banner",
        "Rooms page ka top blue banner, buttons aur photo",
        `<div class="form-2col">
          ${textField(p, "Eyebrow Label", "hero.eyebrow")}
          ${textField(p, "Heading Prefix", "hero.titlePrefix")}
          ${textField(p, "Heading Highlight", "hero.titleHighlight")}
          ${textField(p, "Image Alt Text", "hero.imageAlt")}
          ${textareaField(p, "Hero Description", "hero.subtitle")}
          ${textField(p, "Primary Button Text", "hero.primaryBtnText")}
          ${textField(p, "Primary Button Link", "hero.primaryBtnUrl")}
          ${textField(p, "Secondary Button Text", "hero.secondaryBtnText")}
          ${textField(p, "Secondary Button Link", "hero.secondaryBtnUrl")}
          ${textField(p, "Bottom Highlights (comma separated)", "hero.pointsText", true)}
          ${imageUploadField(p, "Hero Right Photo", "hero.image", "hero")}
        </div>`,
      ),
      sectionWrapper(
        p, 2, "roomsHeaderSection", "Rooms Page Header & Disclaimer",
        "Rooms page par filter tabs ke upar ki heading aur niche ka disclaimer note",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "roomsHeaderSection.eyebrow")}
          ${textField(p, "Section Title", "roomsHeaderSection.title")}
          ${textareaField(p, "Subtitle", "roomsHeaderSection.subtitle")}
          ${textareaField(p, "Bottom Disclaimer Note", "roomsHeaderSection.disclaimer")}
        </div>`,
      ),
      sectionWrapper(
        p, 3, "roomsSection", "Room Cards & Videos (Synced Across All Pages)",
        "Yahan photo, gallery photos ya video change karne par Home, About, Rooms aur Property sabhi pages par update hota hai",
        buildSharedRoomCardsBody(sharedHome),
        "home",
      ),
      sectionWrapper(
        p, 4, "roomDetailsSection", "Room Details Page & Tour Videos (property.html)",
        "View Details kholne par dikhne wali extra details, amenities aur room-tour video",
        buildRoomDetailsEditorBody(p, data),
      ),
      sectionWrapper(
        p, 5, "galleryStripSection", "Room Gallery Strip",
        "Take a Look at Our Room Inspiration — 5 photos strip",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "galleryStripSection.eyebrow")}
          ${textField(p, "Title", "galleryStripSection.title")}
          ${textField(p, "Link Text", "galleryStripSection.viewAllText")}
          ${textField(p, "Link URL", "galleryStripSection.viewAllUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Gallery Photos (${(data.galleryStripSection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="galleryStripSection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(data.galleryStripSection?.images || []).map((img, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Photo #${i + 1}</strong>${itemToolbar("galleryStripSection.images", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Caption / Alt", `galleryStripSection.images.${i}.alt`, true)}
              ${imageUploadField(p, "Image", `galleryStripSection.images.${i}.src`, "gallery")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 6, "checkFeaturesSection", "Quick Feature Checks (4 Cards)",
        "Bed & Storage, Study Setup, AC, Connectivity",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "checkFeaturesSection.eyebrow")}
          ${textField(p, "Section Title", "checkFeaturesSection.title")}
        </div>
        <div class="sub-heading-row">
          <h4>Quick Check Cards (${(data.checkFeaturesSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="checkFeaturesSection.cards" data-template="facility">+ Add Card</button>
        </div>
        <div class="items-list">
          ${(data.checkFeaturesSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Card #${i + 1}: ${esc(c.title)}</strong>${itemToolbar("checkFeaturesSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Icon", `checkFeaturesSection.cards.${i}.icon`)}
              ${textField(p, "Title", `checkFeaturesSection.cards.${i}.title`)}
              ${textField(p, "Short Description", `checkFeaturesSection.cards.${i}.description`, true)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 7, "breakdownSection", "Room Breakdown Cards",
        "Bed & Personal Storage, Study & Comfort, Washroom & Utilities",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "breakdownSection.eyebrow")}
          ${textField(p, "Section Title", "breakdownSection.title")}
        </div>
        <div class="sub-heading-row">
          <h4>Breakdown Cards (${(data.breakdownSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="breakdownSection.cards" data-template="breakdownCard">+ Add Breakdown Card</button>
        </div>
        <div class="items-list">
          ${(data.breakdownSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>${esc(c.title)}</strong>${itemToolbar("breakdownSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Icon", `breakdownSection.cards.${i}.icon`)}
              ${textField(p, "Title", `breakdownSection.cards.${i}.title`)}
              ${textareaField(p, "Bullet Points (one per line)", `breakdownSection.cards.${i}.itemsText`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 8, "compareSection", "Compare Sharing Options Table",
        "4 Seater vs 3 Seater vs 2 Seater vs 1 Seater comparison table",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "compareSection.eyebrow")}
          ${textField(p, "Section Title", "compareSection.title")}
          ${textareaField(p, "Subtitle", "compareSection.subtitle")}
        </div>
        <div class="sub-heading-row"><h4>Table Columns (4 / 3 / 2 / 1 Seater)</h4></div>
        <div class="items-list">
          ${(data.compareSection?.columns || []).map((col, i) => `<div class="item-card">
            <div class="form-2col">
              ${textField(p, `Column #${i + 1} Title`, `compareSection.columns.${i}.title`)}
              ${textField(p, `Column #${i + 1} Badge`, `compareSection.columns.${i}.badge`)}
            </div>
          </div>`).join("")}
        </div>
        <div class="sub-heading-row">
          <h4>Comparison Rows (${(data.compareSection?.rows || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="compareSection.rows" data-template="compareRow">+ Add Row</button>
        </div>
        <div class="items-list">
          ${(data.compareSection?.rows || []).map((row, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Row #${i + 1}: ${esc(row.feature)}</strong>${itemToolbar("compareSection.rows", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Feature Name", `compareSection.rows.${i}.feature`, true)}
              ${textField(p, "4 Seater Value", `compareSection.rows.${i}.col4`)}
              ${textField(p, "3 Seater Value", `compareSection.rows.${i}.col3`)}
              ${textField(p, "2 Seater Value", `compareSection.rows.${i}.col2`)}
              ${textField(p, "1 Seater Value", `compareSection.rows.${i}.col1`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 9, "insideRoomSection", "Everything Inside Your Room (8 Cards)",
        "Bed & Mattress, Almirah, Study Setup, AC, Geyser, Wi-Fi, Housekeeping, Security",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "insideRoomSection.eyebrow")}
          ${textField(p, "Section Title", "insideRoomSection.title")}
          ${textareaField(p, "Subtitle", "insideRoomSection.subtitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Feature Cards (${(data.insideRoomSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="insideRoomSection.cards" data-template="facility">+ Add Feature Card</button>
        </div>
        <div class="items-list">
          ${(data.insideRoomSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Feature #${i + 1}: ${esc(c.title)}</strong>${itemToolbar("insideRoomSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Icon", `insideRoomSection.cards.${i}.icon`)}
              ${textField(p, "Title", `insideRoomSection.cards.${i}.title`)}
              ${textareaField(p, "Description", `insideRoomSection.cards.${i}.description`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 10, "checklistSection", "Included vs Confirm Checklists",
        "Do side-by-side checklist cards: Included in Stay & Confirm Before Booking",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "checklistSection.eyebrow")}
          ${textField(p, "Section Title", "checklistSection.title")}
          ${textField(p, "Left Card Title", "checklistSection.includedTitle")}
          ${textField(p, "Left Card Subtitle", "checklistSection.includedSubtitle")}
          ${textField(p, "Right Card Title", "checklistSection.confirmTitle")}
          ${textField(p, "Right Card Subtitle", "checklistSection.confirmSubtitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Included Items (${(data.checklistSection?.includedItems || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="checklistSection.includedItems" data-template="checklistPair">+ Add Included Item</button>
        </div>
        <div class="items-list">
          ${(data.checklistSection?.includedItems || []).map((it, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Included #${i + 1}</strong>${itemToolbar("checklistSection.includedItems", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Bold Label", `checklistSection.includedItems.${i}.label`)}
              ${textField(p, "Detail", `checklistSection.includedItems.${i}.detail`)}
            </div>
          </div>`).join("")}
        </div>
        <div class="sub-heading-row">
          <h4>Confirm Before Booking Items (${(data.checklistSection?.confirmItems || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="checklistSection.confirmItems" data-template="checklistPair">+ Add Confirm Item</button>
        </div>
        <div class="items-list">
          ${(data.checklistSection?.confirmItems || []).map((it, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Confirm #${i + 1}</strong>${itemToolbar("checklistSection.confirmItems", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Bold Label", `checklistSection.confirmItems.${i}.label`)}
              ${textField(p, "Detail", `checklistSection.confirmItems.${i}.detail`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 11, "ctaSection", "Bottom Call-to-Action Banner",
        "Footer se pehle wala blue banner",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "ctaSection.eyebrow")}
          ${textField(p, "Title", "ctaSection.title")}
          ${textareaField(p, "Subtitle", "ctaSection.subtitle")}
          ${textField(p, "Button Text", "ctaSection.buttonText")}
          ${textField(p, "Button URL", "ctaSection.buttonUrl")}
        </div>`,
      ),
    ];
  }

  // ==========================================================================
  // 6D. FACILITIES PAGE SECTIONS
  // ==========================================================================
  function buildFacilitiesSections(data) {
    const p = "facilities";
    return [
      sectionWrapper(
        p, 1, "hero", "Facilities Hero Banner",
        "Facilities page ka top blue banner, buttons aur photo",
        `<div class="form-2col">
          ${textField(p, "Eyebrow Label", "hero.eyebrow")}
          ${textField(p, "Heading Prefix", "hero.titlePrefix")}
          ${textField(p, "Heading Highlight", "hero.titleHighlight")}
          ${textField(p, "Image Alt Text", "hero.imageAlt")}
          ${textareaField(p, "Hero Description", "hero.subtitle")}
          ${textField(p, "Primary Button Text", "hero.primaryBtnText")}
          ${textField(p, "Primary Button Link", "hero.primaryBtnUrl")}
          ${textField(p, "Secondary Button Text", "hero.secondaryBtnText")}
          ${textField(p, "Secondary Button Link", "hero.secondaryBtnUrl")}
          ${textField(p, "Bottom Highlights (comma separated)", "hero.pointsText", true)}
          ${imageUploadField(p, "Hero Right Photo", "hero.image", "hero")}
        </div>`,
      ),
      sectionWrapper(
        p, 2, "keyFacilitiesSection", "Key Facilities Grid Cards",
        "12+ photo cards (AC, Food, Water, Washing Machine, Security, Parking etc.)",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "keyFacilitiesSection.eyebrow")}
          ${textField(p, "Title", "keyFacilitiesSection.title")}
          ${textareaField(p, "Subtitle", "keyFacilitiesSection.subtitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Facility Photo Cards (${(data.keyFacilitiesSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="keyFacilitiesSection.cards" data-template="facilityPhotoCard">+ Add Facility Card</button>
        </div>
        <div class="items-list">
          ${(data.keyFacilitiesSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Facility #${i + 1}: ${esc(c.title)}</strong>${itemToolbar("keyFacilitiesSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Card Title", `keyFacilitiesSection.cards.${i}.title`)}
              ${textField(p, "Description", `keyFacilitiesSection.cards.${i}.description`)}
              ${imageUploadField(p, "Card Photo", `keyFacilitiesSection.cards.${i}.image`, "facilities")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 3, "foodMenuSection", "Rotational Food Menu & Tiffin Service",
        "Breakfast, Lunch, Dinner rotation items aur Morning Tiffin card",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "foodMenuSection.eyebrow")}
          ${textField(p, "Title", "foodMenuSection.title")}
          ${textareaField(p, "Menu Note / Subtitle", "foodMenuSection.subtitle")}
          ${textField(p, "Breakfast Heading", "foodMenuSection.breakfastLabel")}
          ${textareaField(p, "Breakfast Items", "foodMenuSection.breakfastText")}
          ${textField(p, "Lunch Heading", "foodMenuSection.lunchLabel")}
          ${textareaField(p, "Lunch Items", "foodMenuSection.lunchText")}
          ${textField(p, "Dinner Heading", "foodMenuSection.dinnerLabel")}
          ${textareaField(p, "Dinner Items", "foodMenuSection.dinnerText")}
          ${textField(p, "Tiffin Card Icon (FontAwesome)", "foodMenuSection.tiffinIcon")}
          ${textField(p, "Tiffin Card Title", "foodMenuSection.tiffinTitle")}
          ${textareaField(p, "Tiffin Card Description", "foodMenuSection.tiffinDescription")}
          ${textField(p, "Tiffin Button Text", "foodMenuSection.tiffinButtonText")}
          ${textField(p, "Tiffin WhatsApp / Link URL", "foodMenuSection.tiffinButtonUrl")}
        </div>`,
      ),
      sectionWrapper(
        p, 4, "serviceSection", "Service Standards & Hygiene Promise",
        "Daily Housekeeping, Quick Maintenance aur 24x7 Power/Water cards",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "serviceSection.eyebrow")}
          ${textField(p, "Title", "serviceSection.title")}
          ${textareaField(p, "Subtitle", "serviceSection.subtitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Service Cards (${(data.serviceSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="serviceSection.cards" data-template="serviceCard">+ Add Service Card</button>
        </div>
        <div class="items-list">
          ${(data.serviceSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Service #${i + 1}: ${esc(c.title)}</strong>${itemToolbar("serviceSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "FontAwesome Icon Class", `serviceSection.cards.${i}.icon`)}
              ${textField(p, "Card Title", `serviceSection.cards.${i}.title`)}
              ${textareaField(p, "Description", `serviceSection.cards.${i}.description`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 5, "comfortsSection", "Additional Comforts (Clickable Chips)",
        "Wi-Fi, Power Backup, CCTV, Fridge, Lift, Washing Machine clickable chips",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "comfortsSection.eyebrow")}
          ${textField(p, "Title", "comfortsSection.title")}
          ${textareaField(p, "Subtitle", "comfortsSection.subtitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Amenity Chips (${(data.comfortsSection?.chips || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="comfortsSection.chips" data-template="comfortChip">+ Add Amenity Chip</button>
        </div>
        <div class="items-list">
          ${(data.comfortsSection?.chips || []).map((ch, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Chip #${i + 1}: ${esc(ch.title)}</strong>${itemToolbar("comfortsSection.chips", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Chip Title (Button Text)", `comfortsSection.chips.${i}.title`)}
              ${textareaField(p, "Detail Shown When Clicked", `comfortsSection.chips.${i}.description`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 6, "ctaSection", "Bottom Call-to-Action Banner",
        "Footer se pehle wala blue banner",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "ctaSection.eyebrow")}
          ${textField(p, "Title", "ctaSection.title")}
          ${textareaField(p, "Subtitle", "ctaSection.subtitle")}
          ${textField(p, "Button Text", "ctaSection.buttonText")}
          ${textField(p, "Button URL", "ctaSection.buttonUrl")}
        </div>`,
      ),
    ];
  }

  // ==========================================================================
  // 6E. GALLERY PAGE SECTIONS
  // ==========================================================================
  function buildGallerySections(data) {
    const p = "gallery";
    const cats = (data.gallerySection?.categories || [])
      .filter((c) => String(c.key || "").toLowerCase() !== "all")
      .map((c) => ({ value: c.key, label: c.label }));
    if (!cats.some((c) => String(c.value).toLowerCase() === "hostel-video")) {
      cats.push({ value: "hostel-video", label: "Hostel Video" });
    }
    const catOptions = cats.length
      ? cats
      : [
          { value: "exterior", label: "Exterior" },
          { value: "rooms", label: "Rooms" },
          { value: "facilities", label: "Facilities" },
          { value: "food", label: "Food" },
          { value: "residents", label: "Our Residents" },
          { value: "common", label: "Common Areas" },
          { value: "events", label: "Events" },
          { value: "hostel-video", label: "Hostel Video" },
        ];

    return [
      sectionWrapper(
        p, 1, "hero", "Gallery Hero Banner",
        "Gallery page ka top blue banner, buttons aur photo",
        `<div class="form-2col">
          ${textField(p, "Eyebrow Label", "hero.eyebrow")}
          ${textField(p, "Heading Prefix", "hero.titlePrefix")}
          ${textField(p, "Heading Highlight", "hero.titleHighlight")}
          ${textField(p, "Image Alt Text", "hero.imageAlt")}
          ${textareaField(p, "Hero Description", "hero.subtitle")}
          ${textField(p, "Primary Button Text", "hero.primaryBtnText")}
          ${textField(p, "Primary Button Link", "hero.primaryBtnUrl")}
          ${textField(p, "Secondary Button Text", "hero.secondaryBtnText")}
          ${textField(p, "Secondary Button Link", "hero.secondaryBtnUrl")}
          ${textField(p, "Bottom Highlights (comma separated)", "hero.pointsText", true)}
          ${imageUploadField(p, "Hero Right Photo", "hero.image", "hero")}
        </div>`,
      ),
      sectionWrapper(
        p, 2, "gallerySection", "Photo Gallery & Category Filter Tabs",
        "Sabhi categories aur gallery photos ko yahan se add, delete, reorder ya upload karein",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "gallerySection.eyebrow")}
          ${textField(p, "Title", "gallerySection.title")}
          ${textareaField(p, "Subtitle", "gallerySection.subtitle")}
          ${textareaField(p, "Bottom Photo Note", "gallerySection.note")}
        </div>
        <div class="sub-heading-row">
          <h4>Filter Category Tabs (${(data.gallerySection?.categories || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="gallerySection.categories" data-template="galleryCat">+ Add Category Tab</button>
        </div>
        <div class="items-list">
          ${(data.gallerySection?.categories || []).map((cat, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Tab #${i + 1}: ${esc(cat.label)}</strong>${itemToolbar("gallerySection.categories", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Tab Button Label", `gallerySection.categories.${i}.label`)}
              ${textField(p, "Category Key (slug e.g. exterior, rooms)", `gallerySection.categories.${i}.key`)}
            </div>
          </div>`).join("")}
        </div>
        <div class="sub-heading-row" style="margin-top:18px">
          <h4>Gallery Photos &amp; Hostel Videos (${(data.gallerySection?.items || []).length})</h4>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn-outline-gold" data-add-item="gallerySection.items" data-template="galleryItem">+ Add Gallery Photo</button>
            <button type="button" class="btn-outline-gold" data-add-item="gallerySection.items" data-template="galleryVideoItem"><i class="fa-solid fa-video"></i> + Add Hostel Video</button>
          </div>
        </div>
        <div class="items-list">
          ${(data.gallerySection?.items || []).map((it, i, arr) => {
            const isVideoItem =
              it.type === "video" ||
              String(it.category || "").toLowerCase() === "hostel-video" ||
              /\.(mp4|webm|mov)(\?|$)/i.test(String(it.src || ""));
            return `<div class="item-card">
              <div class="item-card-head"><strong>${isVideoItem ? "Video" : "Photo"} #${i + 1}: ${esc(it.caption || it.alt)}</strong>${itemToolbar("gallerySection.items", i, arr.length)}</div>
              <div class="form-2col">
                ${selectField(p, "Category", `gallerySection.items.${i}.category`, catOptions)}
                ${selectField(p, "Media Type", `gallerySection.items.${i}.type`, [{ value: "image", label: "Photo (Image)" }, { value: "video", label: "Hostel Video (MP4/WebM)" }])}
                ${textField(p, isVideoItem ? "Video Title / Caption" : "Photo Caption / Label", `gallerySection.items.${i}.caption`)}
                ${textField(p, isVideoItem ? "Video Alt / Description" : "Image Alt Text", `gallerySection.items.${i}.alt`)}
                ${isVideoItem
                  ? videoUploadField(p, "Hostel Video (MP4 / WebM / MOV < 4.2 MB)", `gallerySection.items.${i}.src`, "videos")
                  : imageUploadField(p, "Gallery Photo", `gallerySection.items.${i}.src`, "gallery")}
              </div>
            </div>`;
          }).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 3, "residentsSection", "Life & Community Strip",
        "Spaces to Connect and Grow section aur 3+ photos",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "residentsSection.eyebrow")}
          ${textField(p, "Title", "residentsSection.title")}
          ${textareaField(p, "Subtitle", "residentsSection.subtitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Community Photos (${(data.residentsSection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="residentsSection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(data.residentsSection?.images || []).map((img, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Photo #${i + 1}</strong>${itemToolbar("residentsSection.images", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Photo Caption / Alt", `residentsSection.images.${i}.alt`, true)}
              ${imageUploadField(p, "Image", `residentsSection.images.${i}.src`, "residents")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 4, "ctaSection", "Bottom Call-to-Action Banner",
        "Footer se pehle wala blue banner",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "ctaSection.eyebrow")}
          ${textField(p, "Title", "ctaSection.title")}
          ${textareaField(p, "Subtitle", "ctaSection.subtitle")}
          ${textField(p, "Button Text", "ctaSection.buttonText")}
          ${textField(p, "Button URL", "ctaSection.buttonUrl")}
        </div>`,
      ),
    ];
  }

  // ==========================================================================
  // 6F. CONTACT PAGE SECTIONS
  // ==========================================================================
  function buildContactSections(data) {
    const p = "contact";
    return [
      sectionWrapper(
        p, 1, "hero", "Contact Hero Banner",
        "Contact page ka top blue banner, buttons aur photo",
        `<div class="form-2col">
          ${textField(p, "Eyebrow Label", "hero.eyebrow")}
          ${textField(p, "Heading Prefix", "hero.titlePrefix")}
          ${textField(p, "Heading Highlight", "hero.titleHighlight")}
          ${textField(p, "Image Alt Text", "hero.imageAlt")}
          ${textareaField(p, "Hero Description", "hero.subtitle")}
          ${textField(p, "Primary Button Text", "hero.primaryBtnText")}
          ${textField(p, "Primary Button Link", "hero.primaryBtnUrl")}
          ${textField(p, "Secondary Button Text", "hero.secondaryBtnText")}
          ${textField(p, "Secondary Button Link", "hero.secondaryBtnUrl")}
          ${textField(p, "Bottom Highlights (comma separated)", "hero.pointsText", true)}
          ${imageUploadField(p, "Hero Right Photo", "hero.image", "hero")}
        </div>`,
      ),
      sectionWrapper(
        p, 2, "contactCardsSection", "Quick Contact Cards (Call, Email, Visit, WhatsApp)",
        "Page ke upar dikhne wale 4 contact info cards",
        `<div class="sub-heading-row">
          <h4>Contact Cards (${(data.contactCardsSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="contactCardsSection.cards" data-template="contactCard">+ Add Contact Card</button>
        </div>
        <div class="items-list">
          ${(data.contactCardsSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Card #${i + 1}: ${esc(c.title)}</strong>${itemToolbar("contactCardsSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Symbol / Icon", `contactCardsSection.cards.${i}.icon`)}
              ${textField(p, "Card Title", `contactCardsSection.cards.${i}.title`)}
              ${textField(p, "Value (Phone / Email / Location)", `contactCardsSection.cards.${i}.value`, true)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 3, "formLocationSection", "Inquiry Form Headings & Google Location Map",
        "Form labels, buttons aur Beta 1 map address / coordinates",
        `<div class="form-2col">
          ${textField(p, "Form Eyebrow", "formLocationSection.formEyebrow")}
          ${textField(p, "Form Title", "formLocationSection.formTitle")}
          ${textareaField(p, "Form Subtitle", "formLocationSection.formSubtitle")}
          ${textField(p, "WhatsApp Button Text", "formLocationSection.whatsappBtnText")}
          ${textField(p, "Submit Button Text", "formLocationSection.submitBtnText")}
          ${textField(p, "Location Eyebrow", "formLocationSection.locationEyebrow")}
          ${textField(p, "Location Title", "formLocationSection.locationTitle")}
          ${textareaField(p, "Location Description", "formLocationSection.locationSubtitle")}
          ${textField(p, "Address Card Title", "formLocationSection.addressCardTitle")}
          ${textField(p, "Directions Button Text", "formLocationSection.directionsBtnText")}
          ${textareaField(p, "Full PG Address", "formLocationSection.address")}
          ${textField(p, "Map Latitude", "formLocationSection.lat")}
          ${textField(p, "Map Longitude", "formLocationSection.lng")}
        </div>`,
      ),
      sectionWrapper(
        p, 4, "nearbyHeaderSection", "Nearby Locations Header & Note",
        "Colleges, Metro aur Markets filter grid ke upar aur niche ka text",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "nearbyHeaderSection.eyebrow")}
          ${textField(p, "Title", "nearbyHeaderSection.title")}
          ${textareaField(p, "Subtitle", "nearbyHeaderSection.subtitle")}
          ${textField(p, "Bottom Note Bold Title", "nearbyHeaderSection.noteTitle")}
          ${textField(p, "Map Link Text", "nearbyHeaderSection.mapLinkText")}
          ${textareaField(p, "Bottom Commute Note", "nearbyHeaderSection.noteText")}
        </div>`,
      ),
      sectionWrapper(
        p, 5, "quickInquiriesSection", "Quick Inquiries Cards",
        "Room Availability, Pricing & Facilities aur General Inquiry cards",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "quickInquiriesSection.eyebrow")}
          ${textField(p, "Section Title", "quickInquiriesSection.title")}
        </div>
        <div class="sub-heading-row">
          <h4>Inquiry Cards (${(data.quickInquiriesSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="quickInquiriesSection.cards" data-template="quickInquiryCard">+ Add Inquiry Card</button>
        </div>
        <div class="items-list">
          ${(data.quickInquiriesSection?.cards || []).map((c, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Card #${i + 1}: ${esc(c.title)}</strong>${itemToolbar("quickInquiriesSection.cards", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Card Title", `quickInquiriesSection.cards.${i}.title`)}
              ${textField(p, "Button Text", `quickInquiriesSection.cards.${i}.buttonText`)}
              ${textField(p, "Button Link", `quickInquiriesSection.cards.${i}.buttonUrl`, true)}
              ${textareaField(p, "Description", `quickInquiriesSection.cards.${i}.description`)}
              ${imageUploadField(p, "Card Photo", `quickInquiriesSection.cards.${i}.image`, "contact")}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 6, "faqSection", "Contact Page FAQs",
        "Contact page ke niche wale Questions & Answers",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "faqSection.eyebrow")}
          ${textField(p, "Title", "faqSection.title")}
        </div>
        <div class="sub-heading-row">
          <h4>FAQ Questions (${(data.faqSection?.items || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="faqSection.items" data-template="faq">+ Add FAQ</button>
        </div>
        <div class="items-list">
          ${(data.faqSection?.items || []).map((f, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>FAQ #${i + 1}</strong>${itemToolbar("faqSection.items", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(p, "Question", `faqSection.items.${i}.question`, true)}
              ${textareaField(p, "Answer", `faqSection.items.${i}.answer`)}
            </div>
          </div>`).join("")}
        </div>`,
      ),
      sectionWrapper(
        p, 7, "ctaSection", "Bottom Call-to-Action Banner",
        "Footer se pehle wala blue banner",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "ctaSection.eyebrow")}
          ${textField(p, "Title", "ctaSection.title")}
          ${textareaField(p, "Subtitle", "ctaSection.subtitle")}
          ${textField(p, "Button Text", "ctaSection.buttonText")}
          ${textField(p, "Button URL", "ctaSection.buttonUrl")}
        </div>`,
      ),
    ];
  }

  // ==========================================================================
  // 6G. PROPERTY DETAILS PAGE (property.html)
  // ==========================================================================
  function buildPropertySections(data) {
    const r = "rooms";
    const sharedHome = pagesState.home || { roomsSection: { cards: [] } };
    return [
      sectionWrapper(
        "property", 1, "propertySummarySection", "Summary Card Labels & Room Tour Header",
        "Property page ke right sidebar card, buttons aur Video section ke headings",
        `<div class="form-2col">
          ${textField(r, "Summary Card Eyebrow", "propertySummarySection.eyebrow")}
          ${textField(r, "Location Label", "propertySummarySection.locationText")}
          ${textField(r, "Enquiry Button Text", "propertySummarySection.bookBtnText")}
          ${textField(r, "Location Button Text", "propertySummarySection.mapBtnText")}
          ${textField(r, "Room Tour Eyebrow", "propertySummarySection.tourEyebrow")}
          ${textareaField(r, "Room Tour Description", "propertySummarySection.tourSubtitle")}
        </div>`,
        "rooms",
      ),
      sectionWrapper(
        "property", 2, "roomsSection", "Room Cards & Videos (Synced Across All Pages)",
        "Yahan photo, gallery photos ya video change karne par Home, About, Rooms aur Property sabhi pages par update hota hai",
        buildSharedRoomCardsBody(sharedHome),
        "home",
      ),
      sectionWrapper(
        "property", 3, "roomDetailsSection", "Per-Room Specs, Tour Videos & Amenities",
        "Har room ke specification rows, room tour MP4 video aur 12 amenities",
        buildRoomDetailsEditorBody(r, data),
        "rooms",
      ),
      sectionWrapper(
        "property", 4, "propertyOverviewSection", "Overview Section & Amenities Headings",
        "Overview section ({{room}} likhne par current room ka naam automatic aayega) aur paragraphs",
        `<div class="form-2col">
          ${textField(r, "Overview Eyebrow", "propertyOverviewSection.overviewEyebrow")}
          ${textField(r, "Overview Heading", "propertyOverviewSection.overviewTitle")}
          ${textareaField(r, "Overview Intro ({{room}} auto replaces room name)", "propertyOverviewSection.overviewIntro")}
          ${textField(r, "Amenities Section Eyebrow", "propertyOverviewSection.amenitiesEyebrow")}
          ${textField(r, "Amenities Section Title", "propertyOverviewSection.amenitiesTitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Overview Paragraphs (${(data.propertyOverviewSection?.paragraphs || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="propertyOverviewSection.paragraphs" data-template="overviewPara">+ Add Paragraph</button>
        </div>
        <div class="items-list">
          ${(data.propertyOverviewSection?.paragraphs || []).map((pr, i, arr) => `<div class="item-card">
            <div class="item-card-head"><strong>Paragraph #${i + 1}: ${esc(pr.heading)}</strong>${itemToolbar("propertyOverviewSection.paragraphs", i, arr.length)}</div>
            <div class="form-2col">
              ${textField(r, "Bold Heading", `propertyOverviewSection.paragraphs.${i}.heading`, true)}
              ${textareaField(r, "Paragraph Content", `propertyOverviewSection.paragraphs.${i}.text`)}
            </div>
          </div>`).join("")}
        </div>`,
        "rooms",
      ),
      sectionWrapper(
        "property", 5, "propertyCtaSection", "Location Heading, Mid Enquiry & Other Rooms",
        "Map heading (lat/lng Home -> Find Us Map se sync hota hai), Enquiry card aur Explore Other Rooms headings",
        `<div class="form-2col">
          ${textField(r, "Location Eyebrow", "propertyCtaSection.locationEyebrow")}
          ${textField(r, "Location Heading", "propertyCtaSection.locationTitle")}
          ${textField(r, "Enquiry Box Eyebrow", "propertyCtaSection.enquiryEyebrow")}
          ${textField(r, "Enquiry Box Title", "propertyCtaSection.enquiryTitle")}
          ${textareaField(r, "Enquiry Box Subtitle", "propertyCtaSection.enquirySubtitle")}
          ${textField(r, "Enquiry Box Button Text", "propertyCtaSection.enquiryBtnText")}
          ${textField(r, "Other Rooms Eyebrow", "propertyCtaSection.otherEyebrow")}
          ${textField(r, "Other Rooms Title", "propertyCtaSection.otherTitle")}
          ${textareaField(r, "Other Rooms Subtitle", "propertyCtaSection.otherSubtitle")}
          ${textField(r, "Other Room Card Summary Line", "propertyCtaSection.otherCardSummary", true)}
        </div>`,
        "rooms",
      ),
    ];
  }

  // ==========================================================================
  // 7. FORM ENQUIRIES & USER SUBMISSIONS (/api/inquiries)
  // ==========================================================================
  let inquiriesState = [];
  let inquiryFilter = "all";
  let inquiryQuery = "";

  function formatInquiryDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return String(iso);
    }
  }

  function normalizeWaDigits(phone) {
    const digits = String(phone || "").replace(/\D+/g, "");
    if (!digits) return "";
    return digits.length === 10 ? `91${digits}` : digits;
  }

  function safeTelHref(phone) {
    const cleaned = String(phone || "").replace(/[^0-9+]/g, "");
    return cleaned ? `tel:${cleaned}` : "#";
  }

  function updateInquiryBadges(items) {
    const total = items.length;
    const newCount = items.filter((i) => i.status === "new").length;
    const contactedCount = items.filter((i) => i.status === "contacted").length;
    const closedCount = items.filter((i) => i.status === "closed").length;

    const navBadge = $("#navInquiryBadge");
    if (navBadge) {
      navBadge.textContent = String(newCount);
      navBadge.hidden = newCount === 0;
    }
    const ovBadge = $("#overviewInquiryCount");
    if (ovBadge) ovBadge.textContent = `${newCount} New`;

    if ($("#inqStatTotal")) $("#inqStatTotal").textContent = String(total);
    if ($("#inqStatNew")) $("#inqStatNew").textContent = String(newCount);
    if ($("#inqStatContacted")) $("#inqStatContacted").textContent = String(contactedCount);
    if ($("#inqStatClosed")) $("#inqStatClosed").textContent = String(closedCount);
  }

  function renderInquiries() {
    const listEl = $("#inquiriesList");
    if (!listEl) return;

    const filtered = inquiriesState.filter((item) => {
      if (inquiryFilter !== "all" && item.status !== inquiryFilter) return false;
      if (inquiryQuery) {
        const hay = [
          item.name,
          item.phone,
          item.email,
          item.room_type,
          item.source,
          item.page_url,
          item.message,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(inquiryQuery)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state">${
        inquiriesState.length === 0
          ? "Abhi tak koi form submission nahi aaya hai. Jaise hi koi visitor Contact Form ya Room Enquiry form fill karega, details yahan dikhengi."
          : "Selected filter ya search se koi enquiry match nahi hui."
      }</div>`;
      return;
    }

    const statusLabels = { new: "New", contacted: "Contacted", closed: "Closed" };
    listEl.innerHTML = filtered
      .map((item) => {
        const waDigits = normalizeWaDigits(item.phone);
        const waUrl = waDigits
          ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
              `Hello ${item.name || ""}, thank you for your enquiry at The Elite Stay PG & Hostel regarding ${item.room_type || "accommodation"}.`,
            )}`
          : "";
        const statusCls = `status-${esc(item.status || "new")}`;
        const channelLabel = item.channel === "whatsapp" ? "WhatsApp Click" : "Web Form";
        const metaRows = [
          item.phone
            ? `<div class="inq-meta-item"><span>Mobile Number</span><a href="${esc(safeTelHref(item.phone))}">${esc(item.phone)}</a></div>`
            : "",
          item.email
            ? `<div class="inq-meta-item"><span>Email</span><a href="mailto:${esc(item.email)}">${esc(item.email)}</a></div>`
            : "",
          item.room_type
            ? `<div class="inq-meta-item"><span>Interested Room</span><strong>${esc(item.room_type)}${item.room_price ? ` (${esc(item.room_price)})` : ""}</strong></div>`
            : "",
          item.move_date
            ? `<div class="inq-meta-item"><span>Move-in Date</span><strong>${esc(item.move_date)}</strong></div>`
            : "",
          item.occupants
            ? `<div class="inq-meta-item"><span>Occupants</span><strong>${esc(item.occupants)}</strong></div>`
            : "",
          item.room_preference || item.washroom_preference
            ? `<div class="inq-meta-item"><span>Preferences</span><strong>${esc([item.room_preference, item.washroom_preference].filter(Boolean).join(" • "))}</strong></div>`
            : "",
          item.page_url
            ? `<div class="inq-meta-item"><span>Submitted From Page</span><strong>${esc(item.page_url)}</strong></div>`
            : "",
        ]
          .filter(Boolean)
          .join("");

        return `<article class="inquiry-card ${item.status === "new" ? "is-new" : ""}" data-inq-id="${esc(item.id)}">
          <div class="inq-head">
            <div class="inq-title-wrap">
              <strong>${esc(item.name || "Visitor")}</strong>
              <span class="inq-time">${esc(formatInquiryDate(item.created_at))}</span>
            </div>
            <div class="inq-badges">
              <span class="inq-badge source">${esc(item.source || "Form")}</span>
              <span class="inq-badge ${item.channel === "whatsapp" ? "channel-whatsapp" : ""}">${esc(channelLabel)}</span>
              <span class="inq-badge ${statusCls}">${esc(statusLabels[item.status] || "New")}</span>
            </div>
          </div>
          <div class="inq-meta-grid">${metaRows}</div>
          ${item.message ? `<div class="inq-message">${esc(item.message)}</div>` : ""}
          <div class="inq-actions">
            <div class="inq-action-btns">
              ${item.phone ? `<a class="btn-sm" href="${esc(safeTelHref(item.phone))}"><i class="fa-solid fa-phone"></i> Call</a>` : ""}
              ${waUrl ? `<a class="btn-sm" href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> WhatsApp Reply</a>` : ""}
              <select class="inq-status-select" data-inq-status="${esc(item.id)}" aria-label="Change enquiry status">
                <option value="new" ${item.status === "new" ? "selected" : ""}>Status: New</option>
                <option value="contacted" ${item.status === "contacted" ? "selected" : ""}>Status: Contacted</option>
                <option value="closed" ${item.status === "closed" ? "selected" : ""}>Status: Closed</option>
              </select>
            </div>
            <button type="button" class="btn-danger-sm" data-inq-delete="${esc(item.id)}">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </div>
        </article>`;
      })
      .join("");
  }

  async function loadInquiries(silent = false) {
    try {
      const res = await apiJson("/api/inquiries", { method: "GET" });
      inquiriesState = Array.isArray(res.items) ? res.items : [];
      updateInquiryBadges(inquiriesState);
      renderInquiries();
    } catch (err) {
      if (!silent) showToast(err.message || "Unable to load enquiries.", "error");
    }
  }

  $("#refreshInquiriesBtn")?.addEventListener("click", async () => {
    const btn = $("#refreshInquiriesBtn");
    if (btn) btn.disabled = true;
    await loadInquiries(false);
    showToast("Enquiries refreshed!");
    if (btn) btn.disabled = false;
  });

  $("#inquiryStatusPills")?.addEventListener("click", (e) => {
    const pill = e.target.closest("[data-inq-filter]");
    if (!pill) return;
    inquiryFilter = pill.dataset.inqFilter || "all";
    $$("[data-inq-filter]").forEach((b) =>
      b.classList.toggle("active", b.dataset.inqFilter === inquiryFilter),
    );
    renderInquiries();
  });

  $("#inquirySearchInput")?.addEventListener("input", (e) => {
    inquiryQuery = e.target.value.trim().toLowerCase();
    renderInquiries();
  });

  $("#inquiriesList")?.addEventListener("change", async (e) => {
    const sel = e.target.closest("[data-inq-status]");
    if (!sel) return;
    const id = Number(sel.dataset.inqStatus);
    const nextStatus = sel.value;
    const target = inquiriesState.find((i) => Number(i.id) === id);
    const prevStatus = target?.status || "new";
    if (target) target.status = nextStatus;
    updateInquiryBadges(inquiriesState);
    renderInquiries();

    try {
      await apiJson("/api/inquiries", {
        method: "PATCH",
        body: JSON.stringify({ id, status: nextStatus }),
      });
      showToast("Enquiry status updated!");
    } catch (err) {
      if (target) target.status = prevStatus;
      updateInquiryBadges(inquiriesState);
      renderInquiries();
      showToast(err.message || "Status update failed.", "error");
    }
  });

  $("#inquiriesList")?.addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-inq-delete]");
    if (!delBtn) return;
    const id = Number(delBtn.dataset.inqDelete);
    if (!window.confirm("Kya aap is form enquiry ko permanently delete karna chahte hain?")) return;

    delBtn.disabled = true;
    try {
      await apiJson(`/api/inquiries?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        body: JSON.stringify({ id }),
      });
      inquiriesState = inquiriesState.filter((i) => Number(i.id) !== id);
      updateInquiryBadges(inquiriesState);
      renderInquiries();
      showToast("Enquiry deleted.");
    } catch (err) {
      delBtn.disabled = false;
      showToast(err.message || "Delete failed.", "error");
    }
  });

  // Wire all active page editors and boot the app
  wirePageEditor("home");
  wirePageEditor("about");
  wirePageEditor("rooms");
  wirePageEditor("facilities");
  wirePageEditor("gallery");
  wirePageEditor("contact");
  wirePageEditor("property");
  initApp();
})();
