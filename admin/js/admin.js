/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - ADMIN DASHBOARD SCRIPT (admin/js/admin.js)
 * ============================================================================
 * Code ko 5 simple parts me divide kiya gaya hai taaki padhna aur samajhna
 * aasan ho:
 *   1. Helpers & Toast Notifications
 *   2. Login, Logout, Forgot Password (DOB) & Change Password
 *   3. Navigation, Search & Dashboard Overview Stats
 *   4. Image Compression, Upload & Delete (/api/media)
 *   5. Home Page 12 Sections Editor (Add, Edit, Delete, Reorder, Save)
 * ============================================================================ */

(function () {
  "use strict";

  // Global state: yahan loaded Home data store hota hai
  let homeData = null;
  let activeSectionFilter = "all";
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

  // Relative path ("images/foo.png") ko /admin page par preview dikhane ke liye
  function previewSrc(src) {
    const clean = String(src || "").trim();
    if (!clean) return "";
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
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  // ==========================================================================
  // 2. AUTHENTICATION (LOGIN, FORGOT PASSWORD VIA DOB, CHANGE PASSWORD)
  // ==========================================================================
  const authScreen = $("#authScreen");
  const dashboardShell = $("#dashboardShell");
  const loginForm = $("#loginForm");
  const forgotForm = $("#forgotForm");

  // Eye toggle for all password fields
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

  async function initApp() {
    applyAdminTheme(localStorage.getItem("elite_admin_theme") || "dark-gold");
    try {
      const session = await apiJson("/api/auth?action=session", { method: "GET" });
      if (session.theme) applyAdminTheme(session.theme);
      if (session.authenticated) {
        await openDashboard();
      } else {
        showAuthScreen();
      }
    } catch {
      showAuthScreen();
    }
  }

  function showAuthScreen() {
    authScreen.hidden = false;
    dashboardShell.hidden = true;
  }

  async function openDashboard() {
    authScreen.hidden = true;
    dashboardShell.hidden = false;
    await Promise.all([loadHomeData(), checkSystemHealth()]);
  }

  // Login Submit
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
      await openDashboard();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  // Forgot Password Submit (Verify DOB -> Set New Password)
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

  // Logout
  $("#logoutBtn")?.addEventListener("click", async () => {
    await apiJson("/api/auth?action=logout", { method: "POST" }).catch(() => {});
    showAuthScreen();
    showToast("Logged out successfully.");
  });

  // Change Password (Settings)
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
  // 3. NAVIGATION, MOBILE DRAWER & SEARCH
  // ==========================================================================
  const UPCOMING_LABELS = {
    about: "About Page Management",
    rooms: "Rooms & Property Details Management",
    facilities: "Facilities & Weekly Menu Management",
    gallery: "Gallery Management",
    contact: "Contact & Inquiries Management",
  };

  function switchView(navKey) {
    // Highlight sidebar & mobile bottom bar
    $$(".nav-item").forEach((el) => el.classList.toggle("active", el.dataset.nav === navKey));
    $$(".mb-item").forEach((el) => el.classList.toggle("active", el.dataset.nav === navKey));

    // Close mobile sidebar drawer if open
    $("#sidebar")?.classList.remove("open");
    $("#sidebarOverlay").hidden = true;

    // Hide all panels
    $$(".view-panel").forEach((p) => (p.hidden = true));

    if (navKey === "overview") {
      $("#view-overview").hidden = false;
    } else if (navKey === "home") {
      $("#view-home").hidden = false;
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

  // Search box filters Home sections & jumps to Home view automatically
  $("#sectionSearch")?.addEventListener("input", (e) => {
    const query = e.target.value.trim().toLowerCase();
    if (query) {
      switchView("home");
      activeSectionFilter = "all";
      $$("#homeSectionPills .pill-btn").forEach((b) =>
        b.classList.toggle("active", b.dataset.secFilter === "all"),
      );
    }
    $$(".editor-section").forEach((sec) => {
      const text = (sec.dataset.secTitle + " " + sec.dataset.secKey).toLowerCase();
      sec.hidden = Boolean(query) && !text.includes(query);
    });
  });

  // Section Filter Pills
  $("#homeSectionPills")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sec-filter]");
    if (!btn) return;
    activeSectionFilter = btn.dataset.secFilter;
    $$("#homeSectionPills .pill-btn").forEach((b) => b.classList.toggle("active", b === btn));
    applySectionVisibility();
  });

  function applySectionVisibility() {
    $$(".editor-section").forEach((sec) => {
      sec.hidden =
        activeSectionFilter !== "all" && sec.dataset.secKey !== activeSectionFilter;
    });
  }

  // ==========================================================================
  // 4. IMAGE OPTIMIZATION & CLOUD UPLOAD (/api/media)
  // ==========================================================================
  // Badi phone photos (>1600px ya >1.2MB) ko automatically crisp HD JPEG me
  // optimize karta hai taaki website fast khule aur upload hamesha pass ho.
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
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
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

  async function uploadImageFile(file, sectionKey) {
    const readyFile = await optimizeImageIfNeeded(file);
    const fd = new FormData();
    fd.append("file", readyFile);
    fd.append("pageKey", "home");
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
  // 5. HOME PAGE DATA LOAD, RENDER & SAVE
  // ==========================================================================
  async function loadHomeData() {
    try {
      const res = await apiJson("/api/home", { method: "GET" });
      homeData = res.content;
      updateOverviewStats(res.updatedAt);
      renderHomeEditor();
    } catch (err) {
      showToast("Failed to load Home content: " + err.message, "error");
    }
  }

  function updateOverviewStats(updatedAt) {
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

    $("#statHomeSections").textContent = "12";
    $("#statRoomCount").textContent = String(roomsCount);
    $("#statPhotoCount").textContent = String(photosCount);
    $("#statFaqCount").textContent = String(faqsAndNearby);

    if (updatedAt) {
      const dt = new Date(updatedAt);
      $("#lastUpdatedLabel").textContent = "Last saved: " + dt.toLocaleString();
    }
  }

  // Save se pehle DOM inputs se latest values homeData me sync karna
  function flushDomInputsIntoState() {
    if (!homeData) return;
    $$("[data-bind]", $("#homeSectionsContainer")).forEach((el) => {
      setAt(el.dataset.bind, el.value);
    });
    $$("[data-bind-bool]", $("#homeSectionsContainer")).forEach((el) => {
      setAt(el.dataset.bindBool, el.value === "true");
    });
    syncDerivedTextFields(true);
  }

  async function saveSection(sectionKey, btnEl) {
    if (!homeData) return;
    flushDomInputsIntoState();
    const orig = btnEl ? btnEl.innerHTML : "";
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving...`;
    }
    try {
      const res = await apiJson("/api/home", {
        method: "POST",
        body: JSON.stringify({
          sectionKey,
          sectionData: homeData[sectionKey],
        }),
      });
      homeData = res.content;
      updateOverviewStats(res.updatedAt);
      showToast("Saved & updated on live Home page!");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = orig;
      }
    }
  }

  $("#saveAllHomeBtn")?.addEventListener("click", async () => {
    if (!homeData) return;
    flushDomInputsIntoState();
    const btn = $("#saveAllHomeBtn");
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Saving All...`;
    try {
      const res = await apiJson("/api/home", {
        method: "POST",
        body: JSON.stringify({ content: homeData }),
      });
      homeData = res.content;
      updateOverviewStats(res.updatedAt);
      showToast("All Home page sections saved & live!");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  // --------------------------------------------------------------------------
  // Generic Nested Property Getter / Setter (e.g. "hero.eyebrow")
  // --------------------------------------------------------------------------
  function getAt(path) {
    return path.split(".").reduce((acc, k) => (acc != null ? acc[k] : undefined), homeData);
  }
  function setAt(path, val) {
    const keys = path.split(".");
    let cur = homeData;
    for (let i = 0; i < keys.length - 1; i++) {
      if (cur[keys[i]] == null) cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = val;
  }

  // Reusable HTML Field Builders
  function textField(label, path, full = false, placeholder = "") {
    return `<div class="field-group ${full ? "full" : ""}">
      <label>${esc(label)}</label>
      <input type="text" data-bind="${esc(path)}" value="${esc(getAt(path) ?? "")}" placeholder="${esc(placeholder)}">
    </div>`;
  }

  function textareaField(label, path, full = true) {
    return `<div class="field-group ${full ? "full" : ""}">
      <label>${esc(label)}</label>
      <textarea data-bind="${esc(path)}">${esc(getAt(path) ?? "")}</textarea>
    </div>`;
  }

  function imageUploadField(label, path, sectionKey, full = true) {
    const currentUrl = getAt(path) || "";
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

  function sectionWrapper(num, key, title, subtitle, innerHtml) {
    const isCollapsed = collapsedSections.has(key);
    return `<article class="editor-section ${isCollapsed ? "collapsed" : ""}" data-sec-key="${esc(key)}" data-sec-title="${esc(title)}">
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

  // Helper: array <-> comma/line-separated inputs sync
  function syncDerivedTextFields(fromTextToArray) {
    if (!homeData) return;
    if (!fromTextToArray) {
      if (homeData.hero) {
        homeData.hero.pointsText = (homeData.hero.points || []).join(", ");
      }
      if (homeData.aboutSection) {
        homeData.aboutSection.bulletsText = (homeData.aboutSection.bullets || []).join("\n");
      }
      if (homeData.foodSection) {
        homeData.foodSection.pillsText = (homeData.foodSection.pills || []).join(", ");
      }
      (homeData.roomsSection?.cards || []).forEach((r) => {
        r.featuresText = (r.features || []).join(", ");
      });
    } else {
      if (homeData.hero && typeof homeData.hero.pointsText === "string") {
        homeData.hero.points = homeData.hero.pointsText.split(",").map((s) => s.trim()).filter(Boolean);
      }
      if (homeData.aboutSection && typeof homeData.aboutSection.bulletsText === "string") {
        homeData.aboutSection.bullets = homeData.aboutSection.bulletsText.split("\n").map((s) => s.trim()).filter(Boolean);
      }
      if (homeData.foodSection && typeof homeData.foodSection.pillsText === "string") {
        homeData.foodSection.pills = homeData.foodSection.pillsText.split(",").map((s) => s.trim()).filter(Boolean);
      }
      (homeData.roomsSection?.cards || []).forEach((r) => {
        if (typeof r.featuresText === "string") {
          r.features = r.featuresText.split(",").map((s) => s.trim()).filter(Boolean);
        }
        r.slug = slugify(r.title);
      });
    }
  }

  // --------------------------------------------------------------------------
  // Render All 12 Home Page Sections
  // --------------------------------------------------------------------------
  function renderHomeEditor() {
    const container = $("#homeSectionsContainer");
    if (!homeData || !container) return;
    syncDerivedTextFields(false);
    const sectionsHtml = [
      sectionWrapper(
        1,
        "hero",
        "Hero Banner",
        "Sabse upar wala blue welcome banner, buttons aur main photo",
        `<div class="form-2col">
          ${textField("Eyebrow Label", "hero.eyebrow")}
          ${textField("Heading Prefix (White)", "hero.titlePrefix")}
          ${textField("Heading Highlight", "hero.titleHighlight")}
          ${textField("Image Alt Text", "hero.imageAlt")}
          ${textareaField("Hero Description", "hero.subtitle")}
          ${textField("Primary Button Text", "hero.primaryBtnText")}
          ${textField("Primary Button Link", "hero.primaryBtnUrl")}
          ${textField("Secondary Button Text", "hero.secondaryBtnText")}
          ${textField("Secondary Button Link", "hero.secondaryBtnUrl")}
          ${textField("Bottom Highlights (comma separated)", "hero.pointsText", true)}
          ${imageUploadField("Hero Right Photo", "hero.image", "hero")}
        </div>`,
      ),
      sectionWrapper(
        2,
        "stats",
        "Stats Strip (4 Highlight Cards)",
        "Hero banner ke niche stat cards add/edit/delete karein",
        `<div class="sub-heading-row">
          <h4>Stat Cards (${(homeData.stats || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="stats" data-template="stat">+ Add Stat Card</button>
        </div>
        <div class="items-list">
          ${(homeData.stats || [])
            .map(
              (item, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>Stat #${i + 1}: ${esc(item.title || "Card")}</strong>
                  ${itemToolbar("stats", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Icon / Symbol", `stats.${i}.icon`)}
                  ${textField("Main Title", `stats.${i}.title`)}
                  ${textField("Subtitle", `stats.${i}.subtitle`, true)}
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        3,
        "roomsSection",
        "Room Cards (Choose a Room That Fits You)",
        "Home page ke room cards: photo upload/change, price, tags add/edit/delete karein",
        `<div class="form-2col">
          ${textField("Eyebrow", "roomsSection.eyebrow")}
          ${textField("Section Title", "roomsSection.title")}
          ${textField("Subtitle", "roomsSection.subtitle")}
          ${textField("View All Link Text", "roomsSection.viewAllText")}
          ${textField("View All Link URL", "roomsSection.viewAllUrl")}
          ${textField("Bottom Price Note", "roomsSection.disclaimer")}
        </div>
        <div class="sub-heading-row">
          <h4>Room Cards (${(homeData.roomsSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="roomsSection.cards" data-template="room">+ Add Room Card</button>
        </div>
        <div class="items-list">
          ${(homeData.roomsSection?.cards || [])
            .map(
              (room, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>${esc(room.title || `Room #${i + 1}`)}</strong>
                  ${itemToolbar("roomsSection.cards", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Room Title", `roomsSection.cards.${i}.title`)}
                  ${textField("Monthly Price", `roomsSection.cards.${i}.price`)}
                  ${textField("Price Unit", `roomsSection.cards.${i}.priceUnit`)}
                  ${textField("Badge Text (e.g. Demo price)", `roomsSection.cards.${i}.badge`)}
                  <div class="field-group">
                    <label>Show Badge?</label>
                    <select data-bind-bool="roomsSection.cards.${i}.showBadge">
                      <option value="true" ${room.showBadge !== false ? "selected" : ""}>Yes (Show)</option>
                      <option value="false" ${room.showBadge === false ? "selected" : ""}>No (Hide)</option>
                    </select>
                  </div>
                  ${textField("Seater Key (4 / 3 / 2 / 1)", `roomsSection.cards.${i}.filterKey`)}
                  ${textField("Feature Tags (comma separated)", `roomsSection.cards.${i}.featuresText`, true)}
                  ${textField("Primary Button Text", `roomsSection.cards.${i}.submitText`)}
                  ${textField("Details Button Text", `roomsSection.cards.${i}.detailsText`)}
                  ${imageUploadField("Room Card Cover Image (Home, About, Rooms, Details)", `roomsSection.cards.${i}.image`, "rooms")}
                  <div class="field-group full">
                    <div class="sub-heading-row" style="margin-top:6px">
                      <h4>Detail Page Gallery Photos (${(room.extraImages || []).length})</h4>
                      <button type="button" class="btn-outline-gold" data-add-extra-img="${i}">+ Add Detail Photo</button>
                    </div>
                    <div class="items-list">
                      ${(room.extraImages || [])
                        .map(
                          (exSrc, exIdx) => `<div class="image-upload-row">
                            ${previewSrc(exSrc)
                              ? `<img class="img-preview" src="${esc(previewSrc(exSrc))}" alt="Detail photo ${exIdx + 1}">`
                              : `<div class="img-empty-box">No image</div>`}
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
                          </div>`,
                        )
                        .join("")}
                    </div>
                  </div>
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        4,
        "facilitiesSection",
        "Facilities Preview Cards",
        "Everyday Comforts, All in One Place",
        `<div class="form-2col">
          ${textField("Eyebrow", "facilitiesSection.eyebrow")}
          ${textField("Section Title", "facilitiesSection.title")}
          ${textField("Link Text", "facilitiesSection.viewAllText")}
          ${textField("Link URL", "facilitiesSection.viewAllUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Facility Cards (${(homeData.facilitiesSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="facilitiesSection.cards" data-template="facility">+ Add Facility Card</button>
        </div>
        <div class="items-list">
          ${(homeData.facilitiesSection?.cards || [])
            .map(
              (card, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>Facility #${i + 1}: ${esc(card.title)}</strong>
                  ${itemToolbar("facilitiesSection.cards", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Icon", `facilitiesSection.cards.${i}.icon`)}
                  ${textField("Title", `facilitiesSection.cards.${i}.title`)}
                  ${textField("Short Description", `facilitiesSection.cards.${i}.description`, true)}
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        5,
        "aboutSection",
        "About Section (More Than a Room, It’s a Home)",
        "Home page par About intro text, checklist bullets aur collage photos",
        `<div class="form-2col">
          ${textField("Eyebrow", "aboutSection.eyebrow")}
          ${textField("Title", "aboutSection.title")}
          ${textareaField("Description", "aboutSection.description")}
          ${textField("Button Text", "aboutSection.buttonText")}
          ${textField("Button Link", "aboutSection.buttonUrl")}
          ${textareaField("Checklist Bullets (one per line)", "aboutSection.bulletsText")}
        </div>
        <div class="sub-heading-row">
          <h4>Collage Photos (${(homeData.aboutSection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="aboutSection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(homeData.aboutSection?.images || [])
            .map(
              (img, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>Photo #${i + 1}</strong>
                  ${itemToolbar("aboutSection.images", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Photo Caption / Alt", `aboutSection.images.${i}.alt`, true)}
                  ${imageUploadField("Image", `aboutSection.images.${i}.src`, "about")}
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        6,
        "glimpseSection",
        "Glimpse Gallery Strip",
        "A Glimpse of The Elite Stay PG & Hostel",
        `<div class="form-2col">
          ${textField("Eyebrow", "glimpseSection.eyebrow")}
          ${textField("Title", "glimpseSection.title")}
          ${textField("Subtitle", "glimpseSection.subtitle", true)}
          ${textField("Link Text", "glimpseSection.viewAllText")}
          ${textField("Link URL", "glimpseSection.viewAllUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Gallery Strip Photos (${(homeData.glimpseSection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="glimpseSection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(homeData.glimpseSection?.images || [])
            .map(
              (img, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>Glimpse Photo #${i + 1}</strong>
                  ${itemToolbar("glimpseSection.images", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Caption / Alt", `glimpseSection.images.${i}.alt`, true)}
                  ${imageUploadField("Image", `glimpseSection.images.${i}.src`, "glimpse")}
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        7,
        "communitySection",
        "Life & Community Strip",
        "Space to Study, Relax and Connect",
        `<div class="form-2col">
          ${textField("Eyebrow", "communitySection.eyebrow")}
          ${textField("Title", "communitySection.title")}
          ${textField("Subtitle", "communitySection.subtitle", true)}
          ${textField("Link Text", "communitySection.viewAllText")}
          ${textField("Link URL", "communitySection.viewAllUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Community Photos (${(homeData.communitySection?.images || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="communitySection.images" data-template="photo">+ Add Photo</button>
        </div>
        <div class="items-list">
          ${(homeData.communitySection?.images || [])
            .map(
              (img, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>Community Photo #${i + 1}</strong>
                  ${itemToolbar("communitySection.images", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Caption / Alt", `communitySection.images.${i}.alt`, true)}
                  ${imageUploadField("Image", `communitySection.images.${i}.src`, "community")}
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        8,
        "foodSection",
        "Food & Dining",
        "Meal description, pills aur food cards",
        `<div class="form-2col">
          ${textField("Eyebrow", "foodSection.eyebrow")}
          ${textField("Title", "foodSection.title")}
          ${textareaField("Description", "foodSection.description")}
          ${textField("Meal Pills (comma separated)", "foodSection.pillsText", true)}
          ${textField("Button Text", "foodSection.buttonText")}
          ${textField("Button Link", "foodSection.buttonUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Food Cards (${(homeData.foodSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="foodSection.cards" data-template="foodCard">+ Add Food Card</button>
        </div>
        <div class="items-list">
          ${(homeData.foodSection?.cards || [])
            .map(
              (card, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>Food Card #${i + 1}: ${esc(card.title)}</strong>
                  ${itemToolbar("foodSection.cards", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Card Title", `foodSection.cards.${i}.title`)}
                  ${textField("Image Alt", `foodSection.cards.${i}.alt`)}
                  ${imageUploadField("Food Photo", `foodSection.cards.${i}.src`, "food")}
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        9,
        "faqSection",
        "FAQs (Frequently Asked Questions)",
        "Questions aur answers add, edit ya delete karein",
        `<div class="form-2col">
          ${textField("Eyebrow", "faqSection.eyebrow")}
          ${textField("Title", "faqSection.title")}
          ${textField("Right Link Text", "faqSection.linkText")}
          ${textField("Right Link URL", "faqSection.linkUrl")}
        </div>
        <div class="sub-heading-row">
          <h4>Questions (${(homeData.faqSection?.items || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="faqSection.items" data-template="faq">+ Add FAQ</button>
        </div>
        <div class="items-list">
          ${(homeData.faqSection?.items || [])
            .map(
              (faq, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>FAQ #${i + 1}</strong>
                  ${itemToolbar("faqSection.items", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Question", `faqSection.items.${i}.question`, true)}
                  ${textareaField("Answer", `faqSection.items.${i}.answer`)}
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        10,
        "findUsSection",
        "Find Us & Map",
        "Beta 1 address aur Google Maps coordinates",
        `<div class="form-2col">
          ${textField("Eyebrow", "findUsSection.eyebrow")}
          ${textField("Title", "findUsSection.title")}
          ${textareaField("Full Address", "findUsSection.address")}
          ${textField("Button Text", "findUsSection.buttonText")}
          ${textField("Map Latitude", "findUsSection.lat")}
          ${textField("Map Longitude", "findUsSection.lng")}
        </div>`,
      ),
      sectionWrapper(
        11,
        "nearbySection",
        "Nearby Highlights Cards",
        "Home page par dikhne wale nearby colleges, metro, markets cards",
        `<div class="form-2col">
          ${textField("Eyebrow", "nearbySection.eyebrow")}
          ${textField("Title", "nearbySection.title")}
          ${textareaField("Subtitle", "nearbySection.subtitle")}
        </div>
        <div class="sub-heading-row">
          <h4>Nearby Cards (${(homeData.nearbySection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="nearbySection.cards" data-template="nearby">+ Add Nearby Card</button>
        </div>
        <div class="items-list">
          ${(homeData.nearbySection?.cards || [])
            .map(
              (loc, i, arr) => `<div class="item-card">
                <div class="item-card-head">
                  <strong>Nearby #${i + 1}: ${esc(loc.name)}</strong>
                  ${itemToolbar("nearbySection.cards", i, arr.length)}
                </div>
                <div class="form-2col">
                  ${textField("Place Name", `nearbySection.cards.${i}.name`)}
                  ${textField("Category Label", `nearbySection.cards.${i}.categoryLabel`)}
                  ${textField("Distance & Time", `nearbySection.cards.${i}.distance`)}
                  ${textField("Travel Mode", `nearbySection.cards.${i}.mode`)}
                  ${textField("Description", `nearbySection.cards.${i}.description`, true)}
                  ${textField("Origin Label", `nearbySection.cards.${i}.originText`)}
                  ${textField("FontAwesome Icon Class", `nearbySection.cards.${i}.icon`)}
                  ${textField("Google Maps Directions URL", `nearbySection.cards.${i}.directionsUrl`, true)}
                </div>
              </div>`,
            )
            .join("")}
        </div>`,
      ),
      sectionWrapper(
        12,
        "ctaSection",
        "Bottom Call-to-Action Banner",
        "Footer se pehle wala blue 'Ready to find your place' banner",
        `<div class="form-2col">
          ${textField("Eyebrow", "ctaSection.eyebrow")}
          ${textField("Title", "ctaSection.title")}
          ${textareaField("Subtitle", "ctaSection.subtitle")}
          ${textField("Button Text", "ctaSection.buttonText")}
          ${textField("Button URL", "ctaSection.buttonUrl")}
        </div>`,
      ),
    ];

    container.innerHTML = sectionsHtml.join("");
    applySectionVisibility();
  }

  // Templates for "+ Add ..." buttons
  const ITEM_TEMPLATES = {
    stat: () => ({ icon: "✦", title: "New Highlight", subtitle: "Short detail" }),
    room: () => ({
      id: "room-" + Date.now(),
      slug: "new-room",
      filterKey: "4",
      title: "New Room Option",
      image: "images/3 Seater Room.jpeg",
      extraImages: [],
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
  };

  // Event Delegation inside #homeSectionsContainer
  const container = $("#homeSectionsContainer");

  container?.addEventListener("input", (e) => {
    const bindPath = e.target.dataset.bind;
    if (bindPath) {
      setAt(bindPath, e.target.value);
      syncDerivedTextFields(true);
      // Update image thumbnail live if URL typed manually
      const row = e.target.closest(".image-upload-row");
      const preview = row?.querySelector(".img-preview");
      const resolved = previewSrc(e.target.value);
      if (preview && resolved) preview.src = resolved;
    }
  });

  container?.addEventListener("change", async (e) => {
    // Boolean Select
    if (e.target.dataset.bindBool) {
      setAt(e.target.dataset.bindBool, e.target.value === "true");
      return;
    }

    // Image Upload Input
    const uploadPath = e.target.dataset.uploadPath;
    if (uploadPath && e.target.files?.[0]) {
      const file = e.target.files[0];
      const secKey = e.target.dataset.uploadSec || "general";
      const oldUrl = getAt(uploadPath);
      const labelEl = e.target.closest("label");
      const origHtml = labelEl.innerHTML;

      try {
        labelEl.style.pointerEvents = "none";
        labelEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Uploading...`;
        const newUrl = await uploadImageFile(file, secKey);
        setAt(uploadPath, newUrl);
        if (oldUrl && oldUrl !== newUrl) {
          deleteSupabaseImageIfCloud(oldUrl);
        }
        renderHomeEditor();
        showToast("Image uploaded! Ab 'Save Section' click karein.");
      } catch (err) {
        showToast(err.message, "error");
        labelEl.innerHTML = origHtml;
        labelEl.style.pointerEvents = "";
      }
    }
  });

  container?.addEventListener("click", async (e) => {
    // Collapse / Expand Section
    const toggleBtn = e.target.closest("[data-toggle-sec]");
    if (toggleBtn) {
      const k = toggleBtn.dataset.toggleSec;
      if (collapsedSections.has(k)) collapsedSections.delete(k);
      else collapsedSections.add(k);
      renderHomeEditor();
      return;
    }

    // Save Single Section
    const saveBtn = e.target.closest("[data-save-sec]");
    if (saveBtn) {
      syncDerivedTextFields(true);
      await saveSection(saveBtn.dataset.saveSec, saveBtn);
      return;
    }

    // Clear / Remove Image
    const clearBtn = e.target.closest("[data-clear-img]");
    if (clearBtn) {
      const path = clearBtn.dataset.clearImg;
      const oldUrl = getAt(path);
      if (!confirm("Is image ko remove karna chahte hain?")) return;
      await deleteSupabaseImageIfCloud(oldUrl);
      setAt(path, "");
      renderHomeEditor();
      showToast("Image removed. 'Save Section' click karke confirm karein.");
      return;
    }

    // Add / Remove Extra Room Detail Gallery Photo
    const addExtraBtn = e.target.closest("[data-add-extra-img]");
    if (addExtraBtn) {
      const rIdx = Number(addExtraBtn.dataset.addExtraImg);
      const card = homeData.roomsSection?.cards?.[rIdx];
      if (card) {
        if (!Array.isArray(card.extraImages)) card.extraImages = [];
        card.extraImages.push("images/3 Seater Room.jpeg");
        renderHomeEditor();
        showToast("Detail photo slot added! Upload image aur 'Save Section' click karein.");
      }
      return;
    }

    const remExtraBtn = e.target.closest("[data-remove-extra-img]");
    if (remExtraBtn) {
      const rIdx = Number(remExtraBtn.dataset.removeExtraImg);
      const exIdx = Number(remExtraBtn.dataset.extraIdx);
      const card = homeData.roomsSection?.cards?.[rIdx];
      if (card && Array.isArray(card.extraImages) && card.extraImages[exIdx] !== undefined) {
        if (!confirm("Is detail photo ko delete karna chahte hain?")) return;
        const oldUrl = card.extraImages[exIdx];
        await deleteSupabaseImageIfCloud(oldUrl);
        card.extraImages.splice(exIdx, 1);
        renderHomeEditor();
        showToast("Detail photo removed! 'Save Section' click karke confirm karein.");
      }
      return;
    }

    // Add Item
    const addBtn = e.target.closest("[data-add-item]");
    if (addBtn) {
      const listPath = addBtn.dataset.addItem;
      const tpl = ITEM_TEMPLATES[addBtn.dataset.template];
      const arr = getAt(listPath);
      if (Array.isArray(arr) && tpl) {
        arr.push(tpl());
        renderHomeEditor();
        showToast("New item added! Details fill karke 'Save Section' click karein.");
      }
      return;
    }

    // Remove Item
    const remBtn = e.target.closest("[data-remove-item]");
    if (remBtn) {
      const listPath = remBtn.dataset.removeItem;
      const idx = Number(remBtn.dataset.idx);
      const arr = getAt(listPath);
      if (Array.isArray(arr) && arr[idx] !== undefined) {
        if (!confirm("Kya aap is item/card ko delete karna chahte hain?")) return;
        const removed = arr[idx];
        if (removed?.image) deleteSupabaseImageIfCloud(removed.image);
        if (removed?.src) deleteSupabaseImageIfCloud(removed.src);
        arr.splice(idx, 1);
        renderHomeEditor();
        showToast("Item deleted! 'Save Section' click karke live update karein.");
      }
      return;
    }

    // Move Up / Down
    const upBtn = e.target.closest("[data-move-up]");
    if (upBtn) {
      const arr = getAt(upBtn.dataset.moveUp);
      const idx = Number(upBtn.dataset.idx);
      if (Array.isArray(arr) && idx > 0) {
        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
        renderHomeEditor();
      }
      return;
    }

    const downBtn = e.target.closest("[data-move-down]");
    if (downBtn) {
      const arr = getAt(downBtn.dataset.moveDown);
      const idx = Number(downBtn.dataset.idx);
      if (Array.isArray(arr) && idx < arr.length - 1) {
        [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
        renderHomeEditor();
      }
    }
  });

  // Start app
  initApp();
})();
