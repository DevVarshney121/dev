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
  };
  let activeNavView = "overview";
  const sectionFilterByPage = { home: "all", about: "all" };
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
    await Promise.all([loadPageData("home"), loadPageData("about"), checkSystemHealth()]);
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
      await openDashboard();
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
    rooms: "Rooms & Property Details Management",
    facilities: "Facilities & Weekly Menu Management",
    gallery: "Gallery Management",
    contact: "Contact & Inquiries Management",
  };

  function switchView(navKey) {
    activeNavView = navKey;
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
    const targetPage = activeNavView === "about" ? "about" : "home";
    if (query) {
      if (activeNavView !== "about") switchView("home");
      sectionFilterByPage[targetPage] = "all";
      const pillsRoot = targetPage === "about" ? $("#aboutSectionPills") : $("#homeSectionPills");
      $$(".pill-btn", pillsRoot).forEach((b) =>
        b.classList.toggle("active", b.dataset.secFilter === "all"),
      );
    }
    const secRoot = targetPage === "about" ? $("#aboutSectionsContainer") : $("#homeSectionsContainer");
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
  };

  async function loadPageData(pageKey) {
    try {
      const res = await apiJson(`/api/page?key=${encodeURIComponent(pageKey)}`, { method: "GET" });
      pagesState[pageKey] = res.content;
      if (pageKey === "home") updateOverviewStats(res.updatedAt);
      renderPageEditor(pageKey);
    } catch (err) {
      showToast(`Failed to load ${pageKey} content: ${err.message}`, "error");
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

    $("#statHomeSections").textContent = "24";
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
    }
  }

  function flushDomInputsIntoState(pageKey) {
    const container = pageConfigs[pageKey]?.container();
    if (!pagesState[pageKey] || !container) return;
    $$("[data-bind]", container).forEach((el) => {
      setAt(pageKey, el.dataset.bind, el.value);
    });
    $$("[data-bind-bool]", container).forEach((el) => {
      setAt(pageKey, el.dataset.bindBool, el.value === "true");
    });
    syncDerivedTextFields(pageKey, true);
  }

  async function savePageSection(pageKey, sectionKey, btnEl) {
    if (!pagesState[pageKey]) return;
    flushDomInputsIntoState(pageKey);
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
      pagesState[pageKey] = res.content;
      if (pageKey === "home") updateOverviewStats(res.updatedAt);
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
    if (!pagesState[pageKey]) return;
    flushDomInputsIntoState(pageKey);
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
      pagesState[pageKey] = res.content;
      if (pageKey === "home") updateOverviewStats(res.updatedAt);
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

  function sectionWrapper(pageKey, num, key, title, subtitle, innerHtml) {
    const collapseId = `${pageKey}:${key}`;
    const isCollapsed = collapsedSections.has(collapseId);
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
    const data = pagesState[pageKey];
    if (!cfg || !container || !data) return;

    syncDerivedTextFields(pageKey, false);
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
  };

  // Wire shared events for any configured page (Home, About, etc.)
  function wirePageEditor(pageKey) {
    const cfg = pageConfigs[pageKey];
    const container = cfg.container();
    const pills = cfg.pills();
    const saveAllBtn = cfg.saveAllBtn();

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
        setAt(pageKey, bindPath, e.target.value);
        syncDerivedTextFields(pageKey, true);
        const row = e.target.closest(".image-upload-row");
        const preview = row?.querySelector(".img-preview");
        const resolved = previewSrc(e.target.value);
        if (preview && resolved) preview.src = resolved;
      }
    });

    container?.addEventListener("change", async (e) => {
      if (e.target.dataset.bindBool) {
        setAt(pageKey, e.target.dataset.bindBool, e.target.value === "true");
        return;
      }

      const uploadPath = e.target.dataset.uploadPath;
      if (uploadPath && e.target.files?.[0]) {
        const file = e.target.files[0];
        const secKey = e.target.dataset.uploadSec || "general";
        const oldUrl = getAt(pageKey, uploadPath);
        const labelEl = e.target.closest("label");
        const origHtml = labelEl.innerHTML;

        try {
          labelEl.style.pointerEvents = "none";
          labelEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Uploading...`;
          const newUrl = await uploadImageFile(file, pageKey, secKey);
          setAt(pageKey, uploadPath, newUrl);
          if (oldUrl && oldUrl !== newUrl) deleteSupabaseImageIfCloud(oldUrl);
          renderPageEditor(pageKey);
          showToast("Image uploaded! Ab 'Save Section' click karein.");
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
        await savePageSection(pageKey, saveBtn.dataset.saveSec, saveBtn);
        return;
      }

      const clearBtn = e.target.closest("[data-clear-img]");
      if (clearBtn) {
        const path = clearBtn.dataset.clearImg;
        const oldUrl = getAt(pageKey, path);
        if (!confirm("Is image ko remove karna chahte hain?")) return;
        await deleteSupabaseImageIfCloud(oldUrl);
        setAt(pageKey, path, "");
        renderPageEditor(pageKey);
        showToast("Image removed. 'Save Section' click karke confirm karein.");
        return;
      }

      const addExtraBtn = e.target.closest("[data-add-extra-img]");
      if (addExtraBtn) {
        const rIdx = Number(addExtraBtn.dataset.addExtraImg);
        const card = pagesState[pageKey]?.roomsSection?.cards?.[rIdx];
        if (card) {
          if (!Array.isArray(card.extraImages)) card.extraImages = [];
          card.extraImages.push("images/3 Seater Room.jpeg");
          renderPageEditor(pageKey);
          showToast("Detail photo slot added! Upload image aur 'Save Section' click karein.");
        }
        return;
      }

      const remExtraBtn = e.target.closest("[data-remove-extra-img]");
      if (remExtraBtn) {
        const rIdx = Number(remExtraBtn.dataset.removeExtraImg);
        const exIdx = Number(remExtraBtn.dataset.extraIdx);
        const card = pagesState[pageKey]?.roomsSection?.cards?.[rIdx];
        if (card && Array.isArray(card.extraImages) && card.extraImages[exIdx] !== undefined) {
          if (!confirm("Is detail photo ko delete karna chahte hain?")) return;
          const oldUrl = card.extraImages[exIdx];
          await deleteSupabaseImageIfCloud(oldUrl);
          card.extraImages.splice(exIdx, 1);
          renderPageEditor(pageKey);
          showToast("Detail photo removed! 'Save Section' click karke confirm karein.");
        }
        return;
      }

      const addBtn = e.target.closest("[data-add-item]");
      if (addBtn) {
        const listPath = addBtn.dataset.addItem;
        const tpl = ITEM_TEMPLATES[addBtn.dataset.template];
        const arr = getAt(pageKey, listPath);
        if (Array.isArray(arr) && tpl) {
          arr.push(tpl());
          renderPageEditor(pageKey);
          showToast("New item added! Details fill karke 'Save Section' click karein.");
        }
        return;
      }

      const remBtn = e.target.closest("[data-remove-item]");
      if (remBtn) {
        const listPath = remBtn.dataset.removeItem;
        const idx = Number(remBtn.dataset.idx);
        const arr = getAt(pageKey, listPath);
        if (Array.isArray(arr) && arr[idx] !== undefined) {
          if (!confirm("Kya aap is item/card ko delete karna chahte hain?")) return;
          const removed = arr[idx];
          if (removed?.image) deleteSupabaseImageIfCloud(removed.image);
          if (removed?.src) deleteSupabaseImageIfCloud(removed.src);
          arr.splice(idx, 1);
          renderPageEditor(pageKey);
          showToast("Item deleted! 'Save Section' click karke live update karein.");
        }
        return;
      }

      const upBtn = e.target.closest("[data-move-up]");
      if (upBtn) {
        const arr = getAt(pageKey, upBtn.dataset.moveUp);
        const idx = Number(upBtn.dataset.idx);
        if (Array.isArray(arr) && idx > 0) {
          [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
          renderPageEditor(pageKey);
        }
        return;
      }

      const downBtn = e.target.closest("[data-move-down]");
      if (downBtn) {
        const arr = getAt(pageKey, downBtn.dataset.moveDown);
        const idx = Number(downBtn.dataset.idx);
        if (Array.isArray(arr) && idx < arr.length - 1) {
          [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
          renderPageEditor(pageKey);
        }
      }
    });
  }

  // ==========================================================================
  // 6. HOME PAGE & ABOUT PAGE SECTION DEFINITIONS
  // ==========================================================================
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
        p, 3, "roomsSection", "Room Cards (Synced Across All Pages)",
        "Yahan kiye changes Home, About, Rooms aur View Details sabhi pages par update hote hain",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "roomsSection.eyebrow")}
          ${textField(p, "Section Title", "roomsSection.title")}
          ${textField(p, "Subtitle", "roomsSection.subtitle")}
          ${textField(p, "View All Link Text", "roomsSection.viewAllText")}
          ${textField(p, "View All Link URL", "roomsSection.viewAllUrl")}
          ${textField(p, "Bottom Price Note", "roomsSection.disclaimer")}
        </div>
        <div class="sub-heading-row">
          <h4>Room Cards (${(data.roomsSection?.cards || []).length})</h4>
          <button type="button" class="btn-outline-gold" data-add-item="roomsSection.cards" data-template="room">+ Add Room Card</button>
        </div>
        <div class="items-list">
          ${(data.roomsSection?.cards || []).map((room, i, arr) => `<div class="item-card">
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
            </div>
          </div>`).join("")}
        </div>`,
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
        "Note: Room cards khud Home -> 3. Room Cards se sabhi pages par automatic sync hote hain",
        `<div class="form-2col">
          ${textField(p, "Eyebrow", "roomsHeaderSection.eyebrow")}
          ${textField(p, "Section Title", "roomsHeaderSection.title")}
          ${textField(p, "Link Text", "roomsHeaderSection.viewAllText")}
          ${textField(p, "Link URL", "roomsHeaderSection.viewAllUrl")}
          ${textField(p, "Bottom Price Note", "roomsHeaderSection.disclaimer", true)}
        </div>`,
      ),
      sectionWrapper(
        p, 4, "approachSection", "Our Approach (What Matters)",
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
        p, 5, "routineSection", "Made For Your Routine",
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
        p, 6, "experienceSection", "Think Beyond The Room",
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
        p, 7, "processSection", "Simple Steps Before Move In",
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
        p, 8, "neighbourhoodSection", "Around The Neighbourhood",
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
        p, 9, "faqSection", "Before You Book FAQs",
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
        p, 10, "galleryStripSection", "Life & Spaces Photo Strip",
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
        p, 11, "locationSection", "Our Location Map",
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
        p, 12, "ctaSection", "Bottom Call-to-Action Banner",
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

  // Wire both active page editors and boot the app
  wirePageEditor("home");
  wirePageEditor("about");
  initApp();
})();
