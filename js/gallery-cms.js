/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - GALLERY PAGE DYNAMIC LOADER (js/gallery-cms.js)
 * ============================================================================
 * Ye script Gallery page (gallery.html) par /api/page?key=gallery se live photos,
 * category tabs, life & community strip aur banners dynamically update karti hai.
 * ============================================================================ */

(function () {
  "use strict";

  if (!document.body.classList.contains("page-gallery")) return;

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

  function applyGalleryContent(data) {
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

    // 2. PHOTO GALLERY SECTION
    const grid = document.querySelector(".gallery-grid");
    const galSec = grid?.closest("section");
    if (galSec && data.gallerySection) {
      const gs = data.gallerySection;
      const head = galSec.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), gs.eyebrow);
        setTextOrHide(head.querySelector("h2"), gs.title);
        setTextOrHide(head.querySelector("p"), gs.subtitle);
      }

      const filtersEl = galSec.querySelector(".filters");
      const activeFilter =
        filtersEl?.querySelector(".filter-btn.active")?.dataset.galleryFilter || "all";

      if (filtersEl && Array.isArray(gs.categories)) {
        filtersEl.innerHTML = gs.categories
          .map((cat) => {
            const k = String(cat.key || "all").toLowerCase().trim();
            const isAct = k === activeFilter ? " active" : "";
            return `<button class="filter-btn${isAct}" data-gallery-filter="${esc(k)}">${esc(cat.label)}</button>`;
          })
          .join("");
        if (!filtersEl.querySelector(".filter-btn.active") && filtersEl.firstElementChild) {
          filtersEl.firstElementChild.classList.add("active");
        }
      }

      if (Array.isArray(gs.items)) {
        const currentFilter =
          filtersEl?.querySelector(".filter-btn.active")?.dataset.galleryFilter || "all";
        grid.innerHTML = gs.items
          .filter((item) => String(item.src || "").trim())
          .map((item) => {
            const cat = String(item.category || "exterior").toLowerCase().trim();
            const isHidden = currentFilter !== "all" && cat !== currentFilter;
            const srcStr = String(item.src || "").trim();
            const isVideo =
              item.type === "video" ||
              cat === "hostel-video" ||
              /\.(mp4|webm|mov)(\?|$)/i.test(srcStr);
            const caption = item.caption || item.alt || (isVideo ? "Hostel Video" : "PG Photo");
            const safeMedia = safeUrl(srcStr, "");
            if (!safeMedia || safeMedia === "#") return "";

            if (isVideo) {
              return `<article class="gallery-item" data-gallery-category="${esc(cat)}" data-lightbox data-media-type="video" data-video-src="${esc(safeMedia)}" data-caption="${esc(caption)}"${isHidden ? " hidden" : ""}>
                <video class="gallery-video-thumb" muted playsinline preload="metadata" src="${esc(safeMedia)}#t=0.5"></video>
                <span class="gallery-video-pill"><i class="fa-solid fa-play" aria-hidden="true"></i> Video</span>
                <span class="gallery-label">${esc(caption)}</span>
              </article>`;
            }

            return `<article class="gallery-item" data-gallery-category="${esc(cat)}" data-lightbox data-caption="${esc(caption)}"${isHidden ? " hidden" : ""}>
              <img src="${esc(safeMedia)}" alt="${esc(item.alt || caption)}" loading="lazy">
              <span class="gallery-label">${esc(caption)}</span>
            </article>`;
          })
          .join("");
      }

      setTextOrHide(galSec.querySelector("p.muted"), gs.note);
    }

    // 3. LIFE & COMMUNITY (#residents)
    const resSec = document.querySelector("#residents");
    if (resSec && data.residentsSection) {
      const rs = data.residentsSection;
      const head = resSec.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), rs.eyebrow);
        setTextOrHide(head.querySelector("h2"), rs.title);
        setTextOrHide(head.querySelector("p"), rs.subtitle);
      }
      const strip = resSec.querySelector(".resident-strip");
      if (strip && Array.isArray(rs.images)) {
        const imgs = rs.images.filter((im) => String(im.src || "").trim());
        strip.innerHTML = imgs
          .map(
            (im) =>
              `<img src="${esc(safeUrl(im.src))}" alt="${esc(im.alt || "Community photo")}" loading="lazy">`,
          )
          .join("");
        toggleHidden(strip, imgs.length === 0);
      }
    }

    // 4. BOTTOM CTA BANNER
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
      const raw = localStorage.getItem("elite_cms_cache_gallery");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writePageCache(payload) {
    try {
      if (payload && payload.content) {
        localStorage.setItem(
          "elite_cms_cache_gallery",
          JSON.stringify({ content: payload.content, updatedAt: payload.updatedAt || null }),
        );
      }
    } catch {}
  }

  async function loadLiveGallery() {
    const cached = readPageCache();
    const cachedStr = cached?.content ? JSON.stringify(cached.content) : "";
    if (cached?.content) {
      applyGalleryContent(cached.content);
      document.documentElement.classList.remove("cms-hydrating");
    }

    try {
      const json = window.__galleryCmsFetch
        ? await window.__galleryCmsFetch
        : await fetch(`/api/page?key=gallery&_t=${Date.now()}`, { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : null,
          );
      if (json && json.ok && json.content) {
        writePageCache(json);
        if (JSON.stringify(json.content) !== cachedStr) {
          applyGalleryContent(json.content);
        }
      }
    } catch {
      // Fallback keeps cached or static HTML
    } finally {
      document.documentElement.classList.remove("cms-hydrating");
    }
  }

  loadLiveGallery();
})();
