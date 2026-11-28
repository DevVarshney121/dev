/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - ABOUT PAGE DYNAMIC LOADER (js/about-cms.js)
 * ============================================================================
 * Ye script About page (about.html) par /api/page?key=about se live content
 * apply karti hai aur purani image/text flash hone se bachati hai.
 * ============================================================================ */

(function () {
  "use strict";

  if (!document.body.classList.contains("page-about")) return;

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

  function applyAboutContent(data) {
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

    // 2. OUR STORY SPLIT
    const storyCollage = document.querySelector(".photo-collage");
    const storySection = storyCollage?.closest("section");
    if (storySection && data.storySection) {
      const st = data.storySection;
      const textCol = storyCollage.parentElement?.firstElementChild;
      if (textCol) {
        setTextOrHide(textCol.querySelector(".eyebrow"), st.eyebrow);
        setTextOrHide(textCol.querySelector("h2"), st.title);
        if (Array.isArray(st.paragraphs)) {
          textCol.querySelectorAll("p.muted").forEach((p) => p.remove());
          const btn = textCol.querySelector("a.btn");
          st.paragraphs.forEach((para) => {
            if (!String(para || "").trim()) return;
            const pEl = document.createElement("p");
            pEl.className = "muted";
            pEl.textContent = para;
            if (btn) textCol.insertBefore(pEl, btn);
            else textCol.appendChild(pEl);
          });
        }
        setButtonOrHide(textCol.querySelector("a.btn"), st.buttonText, st.buttonUrl);
      }
      if (Array.isArray(st.images)) {
        const imgs = st.images.filter((i) => String(i.src || "").trim());
        storyCollage.innerHTML = imgs
          .map((i) => `<img src="${esc(safeUrl(i.src))}" alt="${esc(i.alt || "")}" loading="lazy">`)
          .join("");
        toggleHidden(storyCollage, imgs.length === 0);
      }
    }

    // 3. ROOMS SECTION HEADER (Room cards themselves sync via js/home-cms.js)
    const roomsGrid = document.querySelector(".rooms-grid");
    const roomsSection = roomsGrid?.closest("section");
    if (roomsSection && data.roomsHeaderSection) {
      const rh = data.roomsHeaderSection;
      const head = roomsSection.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), rh.eyebrow);
        setTextOrHide(head.querySelector("h2"), rh.title);
        setButtonOrHide(head.querySelector("a.text-link"), rh.viewAllText, rh.viewAllUrl);
      }
      setTextOrHide(roomsSection.querySelector("p.muted"), rh.disclaimer);
    }

    // 4. OUR APPROACH (3 Amenity Cards)
    const approachGrid = document.querySelector(".section:not(.about-audience) .three-grid");
    const approachSection = approachGrid?.closest("section");
    if (approachSection && approachGrid && data.approachSection) {
      const ap = data.approachSection;
      setTextOrHide(approachSection.querySelector(".eyebrow"), ap.eyebrow);
      setTextOrHide(approachSection.querySelector("h2"), ap.title);
      if (Array.isArray(ap.cards)) {
        approachGrid.innerHTML = ap.cards
          .map(
            (c) => `<div class="card amenity">
              <div class="amenity-icon">${esc(c.icon)}</div>
              <h3>${esc(c.title)}</h3>
              <p>${esc(c.description)}</p>
            </div>`,
          )
          .join("");
      }
    }

    // 5. MADE FOR YOUR ROUTINE (3 Audience Cards)
    const routineSec = document.querySelector(".about-audience");
    if (routineSec && data.routineSection) {
      const rt = data.routineSection;
      setTextOrHide(routineSec.querySelector(".eyebrow"), rt.eyebrow);
      setTextOrHide(routineSec.querySelector("h2"), rt.title);
      setTextOrHide(routineSec.querySelector(".section-head p.muted"), rt.subtitle);
      const grid = routineSec.querySelector(".three-grid");
      if (grid && Array.isArray(rt.cards)) {
        grid.innerHTML = rt.cards
          .map(
            (c) => `<article class="card about-info-card">
              <div class="about-info-icon">${esc(c.icon)}</div>
              <h3>${esc(c.title)}</h3>
              <p>${esc(c.description)}</p>
              ${String(c.linkText || "").trim() ? `<a class="text-link" href="${esc(safeUrl(c.linkUrl))}">${esc(c.linkText)}</a>` : ""}
            </article>`,
          )
          .join("");
      }
    }

    // 6. THINK BEYOND THE ROOM (Experience Checklist)
    const expSec = document.querySelector(".about-experience");
    if (expSec && data.experienceSection) {
      const ex = data.experienceSection;
      const photoBox = expSec.querySelector(".about-experience-photo");
      const imgEl = photoBox?.querySelector("img");
      const noteEl = photoBox?.querySelector(".photo-note");
      if (photoBox && imgEl) {
        if (String(ex.image || "").trim()) {
          toggleHidden(photoBox, false);
          imgEl.src = safeUrl(ex.image);
          imgEl.alt = ex.imageAlt || "Room inspiration";
        } else {
          toggleHidden(photoBox, true);
        }
      }
      setTextOrHide(noteEl, ex.photoNote);
      setTextOrHide(expSec.querySelector(".eyebrow"), ex.eyebrow);
      setTextOrHide(expSec.querySelector("h2"), ex.title);
      setTextOrHide(expSec.querySelector("p.muted"), ex.subtitle);
      setButtonOrHide(expSec.querySelector("a.btn"), ex.buttonText, ex.buttonUrl);
      const list = expSec.querySelector(".about-check-list");
      if (list && Array.isArray(ex.items)) {
        list.innerHTML = ex.items
          .map(
            (it) => `<div><span>✓</span><div><strong>${esc(it.title)}</strong><p>${esc(it.description)}</p></div></div>`,
          )
          .join("");
      }
    }

    // 7. SIMPLE STEPS BEFORE MOVE IN
    const processSec = document.querySelector(".about-process");
    if (processSec && data.processSection) {
      const pr = data.processSection;
      setTextOrHide(processSec.querySelector(".eyebrow"), pr.eyebrow);
      setTextOrHide(processSec.querySelector("h2"), pr.title);
      setTextOrHide(processSec.querySelector(".section-head p.muted"), pr.subtitle);
      const stepsWrap = processSec.querySelector(".about-steps");
      if (stepsWrap && Array.isArray(pr.steps)) {
        stepsWrap.innerHTML = pr.steps
          .map(
            (st, idx) => `<article class="card">
              <span class="step-number">${esc(st.stepNumber || String(idx + 1).padStart(2, "0"))}</span>
              <h3>${esc(st.title)}</h3>
              <p>${esc(st.description)}</p>
            </article>`,
          )
          .join("");
      }
    }

    // 8. AROUND THE NEIGHBOURHOOD
    const neighSec = document.querySelector(".about-location-benefits");
    if (neighSec && data.neighbourhoodSection) {
      const nb = data.neighbourhoodSection;
      setTextOrHide(neighSec.querySelector(".eyebrow"), nb.eyebrow);
      setTextOrHide(neighSec.querySelector("h2"), nb.title);
      setTextOrHide(neighSec.querySelector("p.muted"), nb.description);
      const dirBtn = neighSec.querySelector("a[data-directions]");
      if (dirBtn && nb.lat && nb.lng) {
        dirBtn.setAttribute(
          "href",
          `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(nb.lat)},${encodeURIComponent(nb.lng)}`,
        );
      }
      setButtonOrHide(dirBtn, nb.buttonText);

      const list = neighSec.querySelector(".about-nearby-list");
      if (list && Array.isArray(nb.items)) {
        list.innerHTML = nb.items
          .map(
            (it) => `<div><span>${esc(it.icon)}</span><div><strong>${esc(it.title)}</strong><p>${esc(it.description)}</p></div></div>`,
          )
          .join("");
      }
      const mapArt = neighSec.querySelector(".about-map-art");
      if (mapArt) {
        setTextOrHide(mapArt.querySelector(".map-pin"), nb.mapPinIcon);
        setTextOrHide(mapArt.querySelector("strong"), nb.mapCardTitle);
        setTextOrHide(mapArt.querySelector("span"), nb.mapCardAddress);
        setTextOrHide(mapArt.querySelector("small"), nb.mapCardSubtext);
      }
    }

    // 9. ABOUT FAQs
    const faqSec = document.querySelector(".about-faq");
    if (faqSec && data.faqSection) {
      const fq = data.faqSection;
      setTextOrHide(faqSec.querySelector(".eyebrow"), fq.eyebrow);
      setTextOrHide(faqSec.querySelector("h2"), fq.title);
      setTextOrHide(faqSec.querySelector(".section-head p.muted"), fq.subtitle);
      const grid = faqSec.querySelector(".about-faq-grid");
      if (grid && Array.isArray(fq.items)) {
        grid.innerHTML = fq.items
          .map(
            (it) => `<details class="about-faq-item">
              <summary>${esc(it.question)}</summary>
              <p>${esc(it.answer)}</p>
            </details>`,
          )
          .join("");
      }
    }

    // 10. LIFE & SPACES GALLERY STRIP
    const galleryStrip = document.querySelector(".gallery-strip");
    const stripSec = galleryStrip?.closest("section");
    if (stripSec && galleryStrip && data.galleryStripSection) {
      const gs = data.galleryStripSection;
      const head = stripSec.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), gs.eyebrow);
        setTextOrHide(head.querySelector("h2"), gs.title);
        setTextOrHide(head.querySelector("p"), gs.subtitle);
        setButtonOrHide(head.querySelector("a.text-link"), gs.viewAllText, gs.viewAllUrl);
      }
      if (Array.isArray(gs.images)) {
        const imgs = gs.images.filter((i) => String(i.src || "").trim());
        galleryStrip.innerHTML = imgs
          .map((i) => `<img src="${esc(safeUrl(i.src))}" alt="${esc(i.alt || "")}" loading="lazy">`)
          .join("");
        toggleHidden(galleryStrip, imgs.length === 0);
      }
    }

    // 11. OUR LOCATION MAP
    const mapFrame = document.querySelector("iframe[data-map]");
    const locSec = mapFrame?.closest("section");
    if (locSec && data.locationSection) {
      const lc = data.locationSection;
      setTextOrHide(locSec.querySelector(".eyebrow"), lc.eyebrow);
      setTextOrHide(locSec.querySelector("h2"), lc.title);
      setTextOrHide(locSec.querySelector("p.muted"), lc.address);
      const btn = locSec.querySelector("a[data-directions]");
      if (lc.lat && lc.lng) {
        mapFrame.src = `https://maps.google.com/maps?q=${encodeURIComponent(lc.lat)},${encodeURIComponent(lc.lng)}&z=17&output=embed`;
        if (btn) {
          btn.setAttribute(
            "href",
            `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(lc.lat)},${encodeURIComponent(lc.lng)}`,
          );
        }
      }
      setButtonOrHide(btn, lc.buttonText);
    }

    // 12. BOTTOM CTA BANNER
    const ctaBox = document.querySelector(".cta");
    if (ctaBox && data.ctaSection) {
      const ct = data.ctaSection;
      setTextOrHide(ctaBox.querySelector(".eyebrow"), ct.eyebrow);
      setTextOrHide(ctaBox.querySelector("h2"), ct.title);
      setTextOrHide(ctaBox.querySelector("p"), ct.subtitle);
      setButtonOrHide(ctaBox.querySelector("a.btn-light"), ct.buttonText, ct.buttonUrl);
    }
  }

  function readPageCache(key) {
    try {
      const raw = localStorage.getItem("elite_cms_cache_" + key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writePageCache(key, payload) {
    try {
      if (payload && payload.content) {
        localStorage.setItem(
          "elite_cms_cache_" + key,
          JSON.stringify({ content: payload.content, updatedAt: payload.updatedAt || null }),
        );
      }
    } catch {}
  }

  async function loadLiveAbout() {
    const cachedAbout = readPageCache("about");
    const cachedHome = readPageCache("home");
    const cachedAboutStr = cachedAbout?.content ? JSON.stringify(cachedAbout.content) : "";
    if (cachedAbout?.content) {
      applyAboutContent(cachedAbout.content);
      if (cachedHome?.content) {
        document.documentElement.classList.remove("cms-hydrating");
      }
    }

    try {
      // Wait for both About data and Home room-cards data so page reveals cleanly in one frame
      const [aboutJson] = await Promise.all([
        window.__aboutCmsFetch
          ? window.__aboutCmsFetch
          : fetch(`/api/page?key=about&_t=${Date.now()}`, { cache: "no-store" }).then((r) =>
              r.ok ? r.json() : null,
            ),
        window.__homeCmsFetch || Promise.resolve(null),
      ]);
      if (aboutJson && aboutJson.ok && aboutJson.content) {
        writePageCache("about", aboutJson);
        if (JSON.stringify(aboutJson.content) !== cachedAboutStr) {
          applyAboutContent(aboutJson.content);
        }
      }
    } catch {
      // Fallback keeps cached or static HTML
    } finally {
      document.documentElement.classList.remove("cms-hydrating");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadLiveAbout);
  } else {
    loadLiveAbout();
  }
})();
