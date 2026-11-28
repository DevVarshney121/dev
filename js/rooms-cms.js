/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - ROOMS PAGE DYNAMIC LOADER (js/rooms-cms.js)
 * ============================================================================
 * Ye script Rooms page (rooms.html) par /api/page?key=rooms se live content
 * apply karti hai. Room cards aur table rent khud js/home-cms.js se sync hote hain.
 * ============================================================================ */

(function () {
  "use strict";

  if (!document.body.classList.contains("page-rooms")) return;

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

  function applyRoomsContent(data, homeData) {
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

    // 2. ROOMS HEADER & DISCLAIMER (Room cards sync via js/home-cms.js)
    const roomsGrid = document.querySelector(".rooms-grid");
    const roomsSec = roomsGrid?.closest("section");
    if (roomsSec && data.roomsHeaderSection) {
      const rh = data.roomsHeaderSection;
      const head = roomsSec.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), rh.eyebrow);
        setTextOrHide(head.querySelector("h2"), rh.title);
        setTextOrHide(head.querySelector("p"), rh.subtitle);
      }
      setTextOrHide(roomsSec.querySelector("p.muted"), rh.disclaimer);
    }

    // 3. ROOM GALLERY STRIP
    const galleryStrip = document.querySelector(".gallery-strip");
    const gallerySec = galleryStrip?.closest("section");
    if (gallerySec && galleryStrip && data.galleryStripSection) {
      const gs = data.galleryStripSection;
      const head = gallerySec.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), gs.eyebrow);
        setTextOrHide(head.querySelector("h2"), gs.title);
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

    // 4. THINGS TO CHECK QUICK CARDS (4 Amenity Cards)
    const fourGrid = document.querySelector(".four-grid");
    const quickSec = fourGrid?.closest("section");
    if (quickSec && fourGrid && data.checkFeaturesSection) {
      const cf = data.checkFeaturesSection;
      setTextOrHide(quickSec.querySelector(".eyebrow"), cf.eyebrow);
      setTextOrHide(quickSec.querySelector("h2"), cf.title);
      if (Array.isArray(cf.cards)) {
        fourGrid.innerHTML = cf.cards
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

    // 5. ROOM BREAKDOWN
    const bdSec = document.querySelector(".property-breakdown-section");
    if (bdSec && data.breakdownSection) {
      const bd = data.breakdownSection;
      setTextOrHide(bdSec.querySelector(".eyebrow"), bd.eyebrow);
      setTextOrHide(bdSec.querySelector("h2"), bd.title);
      const grid = bdSec.querySelector(".property-breakdown-grid");
      if (grid && Array.isArray(bd.cards)) {
        grid.innerHTML = bd.cards
          .map(
            (c) => `<article class="property-breakdown-card">
              <div class="property-breakdown-icon">${esc(c.icon)}</div>
              <h3>${esc(c.title)}</h3>
              <ul>${(c.items || []).map((it) => `<li>${esc(it)}</li>`).join("")}</ul>
            </article>`,
          )
          .join("");
      }
    }

    // 6. COMPARE SHARING OPTIONS TABLE
    const cmpSec = document.querySelector(".property-compare-section");
    if (cmpSec && data.compareSection) {
      const cm = data.compareSection;
      setTextOrHide(cmpSec.querySelector(".eyebrow"), cm.eyebrow);
      setTextOrHide(cmpSec.querySelector("h2"), cm.title);
      setTextOrHide(cmpSec.querySelector("p.muted"), cm.subtitle);
      const table = cmpSec.querySelector(".property-compare-table");
      if (table) {
        if (Array.isArray(cm.columns)) {
          const thead = table.querySelector("thead");
          if (thead) {
            thead.innerHTML = `<tr><th>Feature</th>${cm.columns
              .map((col) => `<th>${esc(col.title)}<br><span>${esc(col.badge)}</span></th>`)
              .join("")}</tr>`;
          }
        }
        if (Array.isArray(cm.rows)) {
          const tbody = table.querySelector("tbody");
          const liveCards = Array.isArray(homeData?.roomsSection?.cards) ? homeData.roomsSection.cards : [];
          if (tbody) {
            tbody.innerHTML = cm.rows
              .map((row, idx) => {
                let c4 = row.col4;
                let c3 = row.col3;
                let c2 = row.col2;
                let c1 = row.col1;
                // Keep first row (Monthly Rent) auto-synced with live room card prices if available
                if (idx === 0 && liveCards.length) {
                  const findPrice = (k, fallback) => {
                    const m = liveCards.find((c) => String(c.filterKey) === k);
                    return m ? (m.price || "On Request") : fallback;
                  };
                  c4 = findPrice("4", c4);
                  c3 = findPrice("3", c3);
                  c2 = findPrice("2", c2);
                  c1 = findPrice("1", c1);
                }
                return `<tr><th>${esc(row.feature)}</th><td>${esc(c4)}</td><td>${esc(c3)}</td><td>${esc(c2)}</td><td>${esc(c1)}</td></tr>`;
              })
              .join("");
          }
        }
      }
    }

    // 7. EVERYTHING INSIDE YOUR ROOM
    const insideSec = document.querySelector(".property-room-features-section");
    if (insideSec && data.insideRoomSection) {
      const ir = data.insideRoomSection;
      setTextOrHide(insideSec.querySelector(".eyebrow"), ir.eyebrow);
      setTextOrHide(insideSec.querySelector("h2"), ir.title);
      setTextOrHide(insideSec.querySelector("p.muted"), ir.subtitle);
      const grid = insideSec.querySelector(".property-feature-grid");
      if (grid && Array.isArray(ir.cards)) {
        grid.innerHTML = ir.cards
          .map(
            (c) => `<article class="property-feature-card">
              <div class="property-feature-icon">${esc(c.icon)}</div>
              <h3>${esc(c.title)}</h3>
              <p>${esc(c.description)}</p>
            </article>`,
          )
          .join("");
      }
    }

    // 8. INCLUDED VS CONFIRM CHECKLISTS
    const chkSec = document.querySelector(".property-check-section");
    if (chkSec && data.checklistSection) {
      const ck = data.checklistSection;
      setTextOrHide(chkSec.querySelector(".eyebrow"), ck.eyebrow);
      setTextOrHide(chkSec.querySelector("h2"), ck.title);
      const grid = chkSec.querySelector(".property-check-grid");
      if (grid) {
        const renderList = (items) =>
          (items || [])
            .map((it) => `<li><strong>${esc(it.label)}</strong> ${esc(it.detail)}</li>`)
            .join("");
        grid.innerHTML = `<div class="property-check-card">
            <div class="property-check-heading"><span class="property-check-icon included">✓</span>
              <div><h3>${esc(ck.includedTitle)}</h3><p>${esc(ck.includedSubtitle)}</p></div>
            </div>
            <ul>${renderList(ck.includedItems)}</ul>
          </div>
          <div class="property-check-card">
            <div class="property-check-heading"><span class="property-check-icon confirm">i</span>
              <div><h3>${esc(ck.confirmTitle)}</h3><p>${esc(ck.confirmSubtitle)}</p></div>
            </div>
            <ul>${renderList(ck.confirmItems)}</ul>
          </div>`;
      }
    }

    // 9. BOTTOM CTA BANNER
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

  async function loadLiveRooms() {
    const cachedRooms = readPageCache("rooms");
    const cachedHome = readPageCache("home");
    const cachedRoomsStr = cachedRooms?.content ? JSON.stringify(cachedRooms.content) : "";
    const cachedHomeStr = cachedHome?.content ? JSON.stringify(cachedHome.content) : "";
    if (cachedRooms?.content) {
      applyRoomsContent(cachedRooms.content, cachedHome?.content || null);
      if (cachedHome?.content) {
        document.documentElement.classList.remove("cms-hydrating");
      }
    }

    try {
      const [roomsJson, homeJson] = await Promise.all([
        window.__roomsCmsFetch
          ? window.__roomsCmsFetch
          : fetch(`/api/page?key=rooms&_t=${Date.now()}`, { cache: "no-store" }).then((r) =>
              r.ok ? r.json() : null,
            ),
        window.__homeCmsFetch || Promise.resolve(null),
      ]);
      if (roomsJson && roomsJson.ok && roomsJson.content) {
        writePageCache("rooms", roomsJson);
        const freshRoomsStr = JSON.stringify(roomsJson.content);
        const freshHomeStr = homeJson?.content ? JSON.stringify(homeJson.content) : "";
        if (freshRoomsStr !== cachedRoomsStr || freshHomeStr !== cachedHomeStr) {
          applyRoomsContent(roomsJson.content, homeJson?.content || cachedHome?.content || null);
        }
      }
    } catch {
      // Fallback keeps cached or static HTML
    } finally {
      document.documentElement.classList.remove("cms-hydrating");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadLiveRooms);
  } else {
    loadLiveRooms();
  }
})();
