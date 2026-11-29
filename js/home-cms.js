/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - HOME PAGE DYNAMIC LOADER (js/home-cms.js)
 * ============================================================================
 * Ye script Home page (index.html) par /api/home se live data apply karti hai
 * aur zero-flicker rakhti hai (old/deleted text ya photo reload par nahi dikhta).
 * ============================================================================ */

(function () {
  "use strict";

  const isHomePage = document.body.classList.contains("page-home");
  const hasRoomsSync =
    isHomePage ||
    document.body.classList.contains("page-about") ||
    document.body.classList.contains("page-rooms");
  if (!hasRoomsSync) return;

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

  // Helper: text update kare aur agar empty ("") ho toh element ko hide kare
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

  // Shared Room Cards Sync (Home, About, aur Rooms sabhi pages par same cards)
  function startSharedRoomRotators(cardElements, cardImageLists) {
    if (Array.isArray(window.__cmsRoomRotationTimers)) {
      window.__cmsRoomRotationTimers.forEach((id) => clearInterval(id));
    }
    window.__cmsRoomRotationTimers = [];

    cardElements.forEach((cardEl, idx) => {
      const images = cardImageLists[idx];
      if (!Array.isArray(images) || images.length < 2) return;
      let currentIdx = 0;

      const timer = setInterval(() => {
        const liveImg = cardEl.querySelector(".card-image img");
        if (!liveImg || !document.body.contains(liveImg)) {
          clearInterval(timer);
          return;
        }
        const nextIdx = (currentIdx + 1) % images.length;
        const nextSrc = images[nextIdx];
        const preloader = new Image();
        preloader.src = nextSrc;

        liveImg.classList.add("room-image-fade");
        setTimeout(() => {
          if (!document.body.contains(liveImg)) return;
          liveImg.src = nextSrc;
          liveImg.classList.remove("room-image-fade");
          currentIdx = nextIdx;
        }, 180);
      }, 4500);

      window.__cmsRoomRotationTimers.push(timer);
    });
  }

  function applySharedRoomCards(data) {
    const roomsGrid = document.querySelector(".rooms-grid");
    const roomsSectionEl = roomsGrid?.closest("section");
    if (!roomsSectionEl || !roomsGrid || !data?.roomsSection) return;

    const rs = data.roomsSection;
    if (isHomePage) {
      const head = roomsSectionEl.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), rs.eyebrow);
        setTextOrHide(head.querySelector("h2"), rs.title);
        setTextOrHide(head.querySelector("p"), rs.subtitle);
        setButtonOrHide(head.querySelector("a.text-link"), rs.viewAllText, rs.viewAllUrl);
      }
      setTextOrHide(roomsSectionEl.querySelector("p.muted"), rs.disclaimer);
    }

    if (Array.isArray(rs.cards)) {
      const cardImageLists = [];
      roomsGrid.innerHTML = rs.cards
        .map((card) => {
          const hasPrice = Boolean(String(card.price || "").trim());
          const badgeHtml =
            card.showBadge !== false && String(card.badge || "").trim()
              ? ` <span class="badge-demo">${esc(card.badge)}</span>`
              : "";
          const unitHtml =
            hasPrice && String(card.priceUnit || "").trim()
              ? ` ${esc(card.priceUnit)}`
              : "";
          const priceHtml =
            hasPrice || badgeHtml
              ? `<div class="price">${esc(card.price || "")}<small>${unitHtml}${badgeHtml}</small></div>`
              : "";
          const featuresHtml = (card.features || [])
            .map((f) => `<span>${esc(f)}</span>`)
            .join("");

          const rawImages = [
            card.image,
            ...(Array.isArray(card.extraImages) ? card.extraImages : []),
          ];
          const cardImages = Array.from(
            new Set(
              rawImages
                .map((src) => safeUrl(src, ""))
                .filter((src) => src && src !== "#"),
            ),
          );
          cardImageLists.push(cardImages);

          const coverImg = cardImages[0] || "";
          const hasImg = Boolean(coverImg);
          const videoSrc = String(card.videoUrl || "").trim();
          const videoBadgeHtml = videoSrc
            ? `<button type="button" class="room-video-badge" data-room-video="${esc(safeUrl(videoSrc))}" data-room-video-title="${esc(card.title)}"><i class="fa-solid fa-play" aria-hidden="true"></i> Tour Video</button>`
            : "";
          const mediaInnerHtml = hasImg
            ? `<img src="${esc(coverImg)}" alt="${esc(card.title)}" loading="lazy" data-cms-managed="1">${videoBadgeHtml}`
            : videoSrc
              ? `<video class="card-video-thumb" muted playsinline preload="metadata" src="${esc(safeUrl(videoSrc))}"></video>${videoBadgeHtml}`
              : "";
          const imgHtml = hasImg || videoSrc ? `<div class="card-image">${mediaInnerHtml}</div>` : "";
          return `<article class="card" data-room-card="${esc(card.filterKey || "4")}">
            ${imgHtml}
            <div class="card-body">
              <h3>${esc(card.title)}</h3>
              ${priceHtml}
              <div class="features">${featuresHtml}</div>
              <div class="room-card-actions">
                ${String(card.submitText ?? "Submit").trim() ? `<button class="btn" type="button" data-room-submit="${esc(card.title)}" data-room-price="${esc(card.price || "")}">${esc(card.submitText || "Submit")}</button>` : ""}
                ${String(card.detailsText ?? "View Details →").trim() ? `<button class="btn btn-outline" type="button" data-room-details="${esc(card.title)}">${esc(card.detailsText || "View Details →")}</button>` : ""}
              </div>
            </div>
          </article>`;
        })
        .join("");

      startSharedRoomRotators([...roomsGrid.querySelectorAll("[data-room-card]")], cardImageLists);

      // Rooms page par active filter re-apply aur compare table price sync
      const activeFilter = document.querySelector("[data-room-filter].active")?.dataset.roomFilter;
      if (activeFilter && activeFilter !== "all") {
        roomsGrid.querySelectorAll("[data-room-card]").forEach((card) => {
          card.hidden = card.dataset.roomCard !== activeFilter;
        });
      }
      const compareRow = document.querySelector(".property-compare-table tbody tr:first-child");
      if (compareRow) {
        const tds = compareRow.querySelectorAll("td");
        ["4", "3", "2", "1"].forEach((key, idx) => {
          const matched = rs.cards.find((c) => String(c.filterKey) === key);
          if (matched && tds[idx]) {
            tds[idx].textContent = matched.price || "On Request";
          }
        });
      }
    }
  }

  function applyHomeContent(data) {
    if (!data || typeof data !== "object") return;
    applySharedRoomCards(data);
    if (!isHomePage) return;

    // ------------------------------------------------------------------------
    // 1. HERO BANNER
    // ------------------------------------------------------------------------
    const hero = document.querySelector("section.hero");
    if (hero && data.hero) {
      const h = data.hero;
      const eyebrow = hero.querySelector(".eyebrow");
      const h1 = hero.querySelector("h1");
      const sub = hero.querySelector("p");
      const primaryBtn = hero.querySelector(".hero-actions a.btn-light");
      const secondaryBtn = hero.querySelector(".hero-actions a.btn-outline");
      const points = hero.querySelector(".hero-points");
      const photoWrap = hero.querySelector(".hero-photo");
      const photoImg = photoWrap?.querySelector("img");

      setTextOrHide(eyebrow, h.eyebrow);
      if (h1 && (h.titlePrefix !== undefined || h.titleHighlight !== undefined)) {
        const prefix = String(h.titlePrefix ?? "");
        const highlight = String(h.titleHighlight ?? "");
        const needsSpace =
          prefix.trim() &&
          highlight.trim() &&
          !/\s$/.test(prefix) &&
          !/^\s/.test(highlight);
        const spacer = needsSpace ? " " : "";
        h1.innerHTML = `${esc(prefix)}${spacer}${highlight ? `<span>${esc(highlight)}</span>` : ""}`;
        toggleHidden(h1, !(prefix.trim() || highlight.trim()));
      }
      setTextOrHide(sub, h.subtitle);
      setButtonOrHide(primaryBtn, h.primaryBtnText, h.primaryBtnUrl);
      setButtonOrHide(secondaryBtn, h.secondaryBtnText, h.secondaryBtnUrl);

      if (points && Array.isArray(h.points)) {
        points.innerHTML = h.points.map((pt) => `<span>${esc(pt)}</span>`).join("");
        toggleHidden(points, h.points.length === 0);
      }
      if (photoWrap && photoImg) {
        if (String(h.image || "").trim()) {
          photoWrap.hidden = false;
          photoWrap.style.display = "";
          photoImg.src = safeUrl(h.image);
          photoImg.alt = h.imageAlt || "The Elite Stay PG & Hostel";
        } else {
          photoWrap.hidden = true;
          photoWrap.style.display = "none";
        }
      }
    }

    // ------------------------------------------------------------------------
    // 2. STATS STRIP
    // ------------------------------------------------------------------------
    const statsWrap = document.querySelector(".stats-wrap");
    const statsGrid = statsWrap?.querySelector(".stats");
    if (statsGrid && Array.isArray(data.stats)) {
      toggleHidden(statsWrap, data.stats.length === 0);
      statsGrid.innerHTML = data.stats
        .map(
          (item) => `<div class="stat">
            <div class="stat-icon">${esc(item.icon)}</div>
            <div><strong>${esc(item.title)}</strong><span>${esc(item.subtitle)}</span></div>
          </div>`,
        )
        .join("");
    }

    // ------------------------------------------------------------------------
    // 3. ROOM CARDS (Already hydrated by applySharedRoomCards above)
    // ------------------------------------------------------------------------

    // ------------------------------------------------------------------------
    // 4. FACILITIES PREVIEW CARDS
    // ------------------------------------------------------------------------
    const facGrid = document.querySelector(".four-grid");
    const facSectionEl = facGrid?.closest("section");
    if (facSectionEl && facGrid && data.facilitiesSection) {
      const fs = data.facilitiesSection;
      const head = facSectionEl.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), fs.eyebrow);
        setTextOrHide(head.querySelector("h2"), fs.title);
        setButtonOrHide(head.querySelector("a.text-link"), fs.viewAllText, fs.viewAllUrl);
      }
      if (Array.isArray(fs.cards)) {
        facGrid.innerHTML = fs.cards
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

    // ------------------------------------------------------------------------
    // 5. ABOUT SPLIT SECTION
    // ------------------------------------------------------------------------
    const collage = document.querySelector(".photo-collage");
    const aboutSectionEl = collage?.closest("section");
    if (aboutSectionEl && data.aboutSection) {
      const ab = data.aboutSection;
      setTextOrHide(aboutSectionEl.querySelector(".eyebrow"), ab.eyebrow);
      setTextOrHide(aboutSectionEl.querySelector("h2"), ab.title);
      setTextOrHide(aboutSectionEl.querySelector("p.muted"), ab.description);
      const list = aboutSectionEl.querySelector("ul.check-list");
      if (list && Array.isArray(ab.bullets)) {
        list.innerHTML = ab.bullets.map((b) => `<li>${esc(b)}</li>`).join("");
        toggleHidden(list, ab.bullets.length === 0);
      }
      setButtonOrHide(aboutSectionEl.querySelector("a.btn"), ab.buttonText, ab.buttonUrl);
      if (collage && Array.isArray(ab.images)) {
        const imgs = ab.images.filter((img) => String(img.src || "").trim());
        collage.innerHTML = imgs
          .map((img) => `<img src="${esc(safeUrl(img.src))}" alt="${esc(img.alt || "")}" loading="lazy">`)
          .join("");
        toggleHidden(collage, imgs.length === 0);
      }
    }

    // ------------------------------------------------------------------------
    // 6. GLIMPSE GALLERY STRIP
    // ------------------------------------------------------------------------
    const galleryStrip = document.querySelector(".gallery-strip");
    const glimpseSectionEl = galleryStrip?.closest("section");
    if (glimpseSectionEl && data.glimpseSection) {
      const gs = data.glimpseSection;
      const head = glimpseSectionEl.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), gs.eyebrow);
        setTextOrHide(head.querySelector("h2"), gs.title);
        setTextOrHide(head.querySelector("p"), gs.subtitle);
        setButtonOrHide(head.querySelector("a.text-link"), gs.viewAllText, gs.viewAllUrl);
      }
      if (Array.isArray(gs.images)) {
        const imgs = gs.images.filter((img) => String(img.src || "").trim());
        galleryStrip.innerHTML = imgs
          .map((img) => `<img src="${esc(safeUrl(img.src))}" alt="${esc(img.alt || "")}" loading="lazy">`)
          .join("");
        toggleHidden(galleryStrip, imgs.length === 0);
      }
    }

    // ------------------------------------------------------------------------
    // 7. COMMUNITY STRIP
    // ------------------------------------------------------------------------
    const residentStrip = document.querySelector(".resident-strip");
    const commSectionEl = residentStrip?.closest("section");
    if (commSectionEl && data.communitySection) {
      const cs = data.communitySection;
      const head = commSectionEl.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), cs.eyebrow);
        setTextOrHide(head.querySelector("h2"), cs.title);
        setTextOrHide(head.querySelector("p"), cs.subtitle);
        setButtonOrHide(head.querySelector("a.text-link"), cs.viewAllText, cs.viewAllUrl);
      }
      if (Array.isArray(cs.images)) {
        const imgs = cs.images.filter((img) => String(img.src || "").trim());
        residentStrip.innerHTML = imgs
          .map((img) => `<img src="${esc(safeUrl(img.src))}" alt="${esc(img.alt || "")}" loading="lazy">`)
          .join("");
        toggleHidden(residentStrip, imgs.length === 0);
      }
    }

    // ------------------------------------------------------------------------
    // 8. FOOD & DINING
    // ------------------------------------------------------------------------
    const foodGrid = document.querySelector(".food-grid");
    const foodSectionEl = foodGrid?.closest("section");
    if (foodSectionEl && data.foodSection) {
      const fd = data.foodSection;
      setTextOrHide(foodSectionEl.querySelector(".eyebrow"), fd.eyebrow);
      setTextOrHide(foodSectionEl.querySelector("h2"), fd.title);
      setTextOrHide(foodSectionEl.querySelector("p.muted"), fd.description);
      const pills = foodSectionEl.querySelector(".feature-pills");
      if (pills && Array.isArray(fd.pills)) {
        pills.innerHTML = fd.pills.map((pl) => `<span class="pill">${esc(pl)}</span>`).join("");
        toggleHidden(pills, fd.pills.length === 0);
      }
      setButtonOrHide(foodSectionEl.querySelector("a.btn"), fd.buttonText, fd.buttonUrl);
      if (Array.isArray(fd.cards)) {
        foodGrid.innerHTML = fd.cards
          .map(
            (card) => `<div class="food-card">
              ${String(card.src || "").trim() ? `<img src="${esc(safeUrl(card.src))}" alt="${esc(card.alt || card.title || "")}" loading="lazy">` : ""}
              <strong>${esc(card.title)}</strong>
            </div>`,
          )
          .join("");
      }
    }

    // ------------------------------------------------------------------------
    // 9. FAQs SECTION
    // ------------------------------------------------------------------------
    const faqList = document.querySelector(".faq-list");
    const faqSectionEl = faqList?.closest("section");
    if (faqSectionEl && data.faqSection) {
      const fq = data.faqSection;
      const head = faqSectionEl.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), fq.eyebrow);
        setTextOrHide(head.querySelector("h2"), fq.title);
        setButtonOrHide(head.querySelector("a.text-link"), fq.linkText, fq.linkUrl);
      }
      if (Array.isArray(fq.items)) {
        faqList.innerHTML = fq.items
          .map(
            (item) => `<div class="faq-item">
              <button class="faq-question" aria-expanded="false">${esc(item.question)}<span>＋</span></button>
              <div class="faq-answer">${esc(item.answer)}</div>
            </div>`,
          )
          .join("");
      }
    }

    // ------------------------------------------------------------------------
    // 10. FIND US MAP
    // ------------------------------------------------------------------------
    const mapFrame = document.querySelector("iframe[data-map]");
    const findUsSectionEl = mapFrame?.closest("section");
    if (findUsSectionEl && data.findUsSection) {
      const fu = data.findUsSection;
      setTextOrHide(findUsSectionEl.querySelector(".eyebrow"), fu.eyebrow);
      setTextOrHide(findUsSectionEl.querySelector("h2"), fu.title);
      setTextOrHide(findUsSectionEl.querySelector("p.muted"), fu.address);
      const btn = findUsSectionEl.querySelector("a[data-directions]");
      if (fu.lat && fu.lng) {
        const mapSrc = `https://maps.google.com/maps?q=${encodeURIComponent(fu.lat)},${encodeURIComponent(fu.lng)}&z=17&output=embed`;
        const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fu.lat)},${encodeURIComponent(fu.lng)}`;
        mapFrame.src = mapSrc;
        if (btn) btn.setAttribute("href", dirUrl);
      }
      setButtonOrHide(btn, fu.buttonText);
    }

    // ------------------------------------------------------------------------
    // 11. NEARBY HIGHLIGHTS
    // ------------------------------------------------------------------------
    const nearbySec = document.querySelector(".nearby-home-reference-section");
    if (nearbySec && data.nearbySection) {
      const ns = data.nearbySection;
      setTextOrHide(nearbySec.querySelector(".eyebrow"), ns.eyebrow);
      setTextOrHide(nearbySec.querySelector("h2"), ns.title);
      setTextOrHide(nearbySec.querySelector(".nearby-hero-head p.muted"), ns.subtitle);
      const grid = nearbySec.querySelector(".nearby-home-reference-grid");
      if (grid && Array.isArray(ns.cards)) {
        grid.innerHTML = ns.cards
          .map(
            (card) => `<article class="nearby-card" data-category="${esc(card.category || "market")}">
              <div class="nearby-card-top">
                <div class="nearby-icon"><i class="fa-solid ${esc(card.icon || "fa-bag-shopping")}" aria-hidden="true"></i></div>
                <div class="nearby-card-main">
                  <span class="nearby-category">${esc(card.categoryLabel || "Nearby")}</span>
                  <h3>${esc(card.name)}</h3>
                </div>
              </div>
              <div class="nearby-meta">
                <span class="nearby-distance"><i class="fa-solid fa-location-dot" aria-hidden="true"></i>${esc(card.distance)}</span>
                <span class="nearby-mode">${esc(card.mode)}</span>
              </div>
              <p class="nearby-description">${esc(card.description)}</p>
              <div class="nearby-card-footer">
                <span class="nearby-origin">${esc(card.originText || "From Beta 1 Gate No. 1")}</span>
                <a class="nearby-directions" href="${esc(safeUrl(card.directionsUrl))}" target="_blank" rel="noopener noreferrer">Directions →</a>
              </div>
            </article>`,
          )
          .join("");
      }
    }

    // ------------------------------------------------------------------------
    // 12. BOTTOM CTA BANNER
    // ------------------------------------------------------------------------
    const ctaBox = document.querySelector(".cta");
    if (ctaBox && data.ctaSection) {
      const ct = data.ctaSection;
      setTextOrHide(ctaBox.querySelector(".eyebrow"), ct.eyebrow);
      setTextOrHide(ctaBox.querySelector("h2"), ct.title);
      setTextOrHide(ctaBox.querySelector("p"), ct.subtitle);
      setButtonOrHide(ctaBox.querySelector("a.btn-light"), ct.buttonText, ct.buttonUrl);
    }
  }

  function readHomeCache() {
    try {
      const raw = localStorage.getItem("elite_cms_cache_home");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeHomeCache(payload) {
    try {
      if (payload && payload.content) {
        localStorage.setItem(
          "elite_cms_cache_home",
          JSON.stringify({ content: payload.content, updatedAt: payload.updatedAt || null }),
        );
      }
    } catch {}
  }

  async function loadLiveHome() {
    const cached = readHomeCache();
    const cachedStr = cached?.content ? JSON.stringify(cached.content) : "";
    if (cached?.content) {
      applyHomeContent(cached.content);
      if (
        !document.body.classList.contains("page-about") &&
        !document.body.classList.contains("page-rooms")
      ) {
        document.documentElement.classList.remove("cms-hydrating");
      }
    }

    try {
      const json = window.__homeCmsFetch
        ? await window.__homeCmsFetch
        : await fetch(`/api/home?_t=${Date.now()}`, { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : null,
          );
      if (json && json.ok && json.content) {
        writeHomeCache(json);
        if (JSON.stringify(json.content) !== cachedStr) {
          applyHomeContent(json.content);
        }
      }
    } catch {
      // Offline / network fallback keeps cached or default HTML
    } finally {
      if (
        !document.body.classList.contains("page-about") &&
        !document.body.classList.contains("page-rooms")
      ) {
        document.documentElement.classList.remove("cms-hydrating");
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadLiveHome);
  } else {
    loadLiveHome();
  }
})();
