/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - FACILITIES PAGE DYNAMIC LOADER (js/facilities-cms.js)
 * ============================================================================
 * Ye script Facilities page (facilities.html) par /api/page?key=facilities se
 * live content apply karti hai aur localStorage cache se reload par 0ms dikhati hai.
 * ============================================================================ */

(function () {
  "use strict";

  if (!document.body.classList.contains("page-facilities")) return;

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url, fallback = "#") {
    const clean = String(url || "").trim();
    if (!clean) return fallback;
    const schemeCheck = clean.replace(/[\u0000-\u0020]+/g, "");
    if (/^(javascript|vbscript):|^data:(text\/html|image\/svg\+xml)/i.test(schemeCheck)) return fallback;
    return clean;
  }

  function toggleHidden(el, shouldHide) {
    if (!el) return;
    el.hidden = shouldHide;
    el.style.display = shouldHide ? "none" : "";
  }

  function setTextOrHide(el, value) {
    if (!el || value === undefined) return;
    const str = String(value);
    el.textContent = str;
    toggleHidden(el, !str.trim());
  }

  function setButtonOrHide(btn, textVal, urlVal) {
    if (!btn) return;
    if (textVal !== undefined) {
      const str = String(textVal);
      btn.textContent = str;
      toggleHidden(btn, !str.trim());
    }
    if (urlVal !== undefined && String(urlVal).trim()) {
      btn.setAttribute("href", safeUrl(urlVal));
    }
  }

  function applyFacilitiesContent(data) {
    if (!data || typeof data !== "object") return;

    // 1. HERO BANNER
    const hero = document.querySelector("section.hero");
    if (hero && data.hero) {
      const h = data.hero;
      setTextOrHide(hero.querySelector(".eyebrow"), h.eyebrow);
      const h1 = hero.querySelector("h1");
      if (h1 && (h.titlePrefix !== undefined || h.titleHighlight !== undefined)) {
        const prefix = String(h.titlePrefix ?? "");
        const highlight = String(h.titleHighlight ?? "");
        const spacer =
          prefix.trim() && highlight.trim() && !/\s$/.test(prefix) && !/^\s/.test(highlight)
            ? " "
            : "";
        h1.innerHTML = `${esc(prefix)}${spacer}${highlight ? `<span>${esc(highlight)}</span>` : ""}`;
        toggleHidden(h1, !(prefix.trim() || highlight.trim()));
      }
      setTextOrHide(hero.querySelector("p"), h.subtitle);
      setButtonOrHide(hero.querySelector(".hero-actions a.btn-light"), h.primaryBtnText, h.primaryBtnUrl);
      setButtonOrHide(hero.querySelector(".hero-actions a.btn-outline"), h.secondaryBtnText, h.secondaryBtnUrl);
      const points = hero.querySelector(".hero-points");
      if (points && Array.isArray(h.points)) {
        points.innerHTML = h.points.map((pt) => `<span>${esc(pt)}</span>`).join("");
        toggleHidden(points, h.points.length === 0);
      }
      const photoWrap = hero.querySelector(".hero-photo");
      const photoImg = photoWrap?.querySelector("img");
      if (photoWrap && photoImg) {
        if (String(h.image || "").trim()) {
          toggleHidden(photoWrap, false);
          photoImg.src = safeUrl(h.image);
          photoImg.alt = h.imageAlt || "The Elite Stay PG & Hostel";
        } else {
          toggleHidden(photoWrap, true);
        }
      }
    }

    // 2. KEY FACILITIES GRID
    const fourGrid = document.querySelector(".four-grid");
    const keySec = fourGrid?.closest("section");
    if (keySec && data.keyFacilitiesSection) {
      const kf = data.keyFacilitiesSection;
      const head = keySec.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), kf.eyebrow);
        setTextOrHide(head.querySelector("h2"), kf.title);
        setTextOrHide(head.querySelector("p"), kf.subtitle);
      }
      if (Array.isArray(kf.cards)) {
        fourGrid.innerHTML = kf.cards
          .map(
            (card) => `<article class="card">
              ${
                String(card.image || "").trim()
                  ? `<div class="card-image"><img src="${esc(safeUrl(card.image))}" alt="${esc(card.title)}" loading="lazy"></div>`
                  : ""
              }
              <div class="card-body">
                <h3>${esc(card.title)}</h3>
                <p>${esc(card.description)}</p>
              </div>
            </article>`,
          )
          .join("");
      }
    }

    // 3. ROTATIONAL FOOD MENU & TIFFIN SERVICE
    const menuCard = document.querySelector("#food .facility-menu-card");
    if (menuCard && data.foodMenuSection) {
      const fm = data.foodMenuSection;
      const head = menuCard.querySelector(".facility-menu-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), fm.eyebrow);
        setTextOrHide(head.querySelector("h2"), fm.title);
        setTextOrHide(head.querySelector("p"), fm.subtitle);
      }
      const bMeal = menuCard.querySelector(".menu-meal.breakfast");
      if (bMeal) {
        setTextOrHide(bMeal.querySelector("span"), fm.breakfastLabel);
        setTextOrHide(bMeal.querySelector("[data-menu-breakfast]"), fm.breakfastText);
      }
      const lMeal = menuCard.querySelector(".menu-meal.lunch");
      if (lMeal) {
        setTextOrHide(lMeal.querySelector("span"), fm.lunchLabel);
        setTextOrHide(lMeal.querySelector("[data-menu-lunch]"), fm.lunchText);
      }
      const dMeal = menuCard.querySelector(".menu-meal.dinner");
      if (dMeal) {
        setTextOrHide(dMeal.querySelector("span"), fm.dinnerLabel);
        setTextOrHide(dMeal.querySelector("[data-menu-dinner]"), fm.dinnerText);
      }
      const tiffin = menuCard.querySelector(".tiffin-service");
      if (tiffin) {
        const iconEl = tiffin.querySelector(".tiffin-icon i");
        if (iconEl && fm.tiffinIcon) iconEl.className = fm.tiffinIcon;
        setTextOrHide(tiffin.querySelector("h3"), fm.tiffinTitle);
        setTextOrHide(tiffin.querySelector("p"), fm.tiffinDescription);
        setButtonOrHide(tiffin.querySelector("a.btn"), fm.tiffinButtonText, fm.tiffinButtonUrl);
      }
    }

    // 4. SERVICE STANDARDS
    const svcSec = document.querySelector(".facility-service-section");
    if (svcSec && data.serviceSection) {
      const sv = data.serviceSection;
      setTextOrHide(svcSec.querySelector(".eyebrow"), sv.eyebrow);
      setTextOrHide(svcSec.querySelector("h2"), sv.title);
      setTextOrHide(svcSec.querySelector(".section-head p"), sv.subtitle);
      const grid = svcSec.querySelector(".service-standard-grid");
      if (grid && Array.isArray(sv.cards)) {
        grid.innerHTML = sv.cards
          .map(
            (card) => `<article class="service-standard-card">
              <div class="service-standard-icon"><i class="${esc(card.icon || "fa-solid fa-star")}" aria-hidden="true"></i></div>
              <h3>${esc(card.title)}</h3>
              <p>${esc(card.description)}</p>
            </article>`,
          )
          .join("");
      }
    }

    // 5. ADDITIONAL COMFORTS (INTERACTIVE CHIPS)
    const comfSec = document.querySelector(".facility-comforts-section");
    if (comfSec && data.comfortsSection) {
      const cf = data.comfortsSection;
      setTextOrHide(comfSec.querySelector(".eyebrow"), cf.eyebrow);
      setTextOrHide(comfSec.querySelector("h2"), cf.title);
      setTextOrHide(comfSec.querySelector(".section-head p"), cf.subtitle);
      const chipsWrap = comfSec.querySelector(".facility-amenity-chips");
      if (chipsWrap && Array.isArray(cf.chips)) {
        const prevKey =
          chipsWrap.querySelector(".facility-amenity-chip.active")?.dataset.amenity || "";
        const activeIdx = Math.max(
          0,
          cf.chips.findIndex((c) => (c.key || c.title) === prevKey),
        );
        chipsWrap.innerHTML = cf.chips
          .map((chip, idx) => {
            const key = chip.key || String(chip.title || "chip").toLowerCase().replace(/\s+/g, "-");
            const activeClass = idx === activeIdx ? " active" : "";
            return `<button type="button" class="facility-amenity-chip${activeClass}" data-amenity="${esc(key)}" data-amenity-title="${esc(chip.title)}" data-amenity-desc="${esc(chip.description)}">${esc(chip.title)}</button>`;
          })
          .join("");
        const currentChip = cf.chips[activeIdx];
        const titleEl = comfSec.querySelector("[data-amenity-title]");
        const descEl = comfSec.querySelector("[data-amenity-description]");
        if (currentChip && titleEl && descEl) {
          titleEl.textContent = `${currentChip.title}:`;
          descEl.textContent = currentChip.description || "";
        }
      }
    }

    // 6. BOTTOM CTA BANNER
    const ctaBox = document.querySelector(".cta");
    if (ctaBox && data.ctaSection) {
      const ct = data.ctaSection;
      setTextOrHide(ctaBox.querySelector(".eyebrow"), ct.eyebrow);
      setTextOrHide(ctaBox.querySelector("h2"), ct.title);
      setTextOrHide(ctaBox.querySelector("p"), ct.subtitle);
      setButtonOrHide(ctaBox.querySelector("a.btn-light"), ct.buttonText, ct.buttonUrl);
    }
  }

  function readPageCache() {
    try {
      const raw = localStorage.getItem("elite_cms_cache_facilities");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writePageCache(payload) {
    try {
      if (payload && payload.content) {
        localStorage.setItem(
          "elite_cms_cache_facilities",
          JSON.stringify({ content: payload.content, updatedAt: payload.updatedAt || null }),
        );
      }
    } catch {}
  }

  async function loadLiveFacilities() {
    const cached = readPageCache();
    const cachedStr = cached?.content ? JSON.stringify(cached.content) : "";
    if (cached?.content) {
      applyFacilitiesContent(cached.content);
      document.documentElement.classList.remove("cms-hydrating");
    }

    try {
      const json = window.__facilitiesCmsFetch
        ? await window.__facilitiesCmsFetch
        : await fetch(`/api/page?key=facilities&_t=${Date.now()}`, { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : null,
          );
      if (json && json.ok && json.content) {
        writePageCache(json);
        if (JSON.stringify(json.content) !== cachedStr) {
          applyFacilitiesContent(json.content);
        }
      }
    } catch {
      // Fallback keeps cached or static HTML
    } finally {
      document.documentElement.classList.remove("cms-hydrating");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadLiveFacilities);
  } else {
    loadLiveFacilities();
  }
})();
