/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - HOME PAGE DYNAMIC LOADER (js/home-cms.js)
 * ============================================================================
 * Ye script Home page (index.html) khulte hi backend (/api/home) se latest
 * database data fetch karti hai aur sabhi 12 sections ko bina design kharab
 * kiye live update kar deti hai.
 * ============================================================================ */

(function () {
  "use strict";

  // Sirf Home page (index.html) par chalega
  if (!document.body.classList.contains("page-home")) return;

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
    if (/^javascript:/i.test(clean)) return fallback;
    return clean;
  }

  function applyHomeContent(data) {
    if (!data || typeof data !== "object") return;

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

      if (eyebrow && h.eyebrow !== undefined) eyebrow.textContent = h.eyebrow;
      if (h1 && (h.titlePrefix !== undefined || h.titleHighlight !== undefined)) {
        h1.innerHTML = `${esc(h.titlePrefix ?? "Welcome to ")}<span>${esc(h.titleHighlight ?? "")}</span>`;
      }
      if (sub && h.subtitle !== undefined) sub.textContent = h.subtitle;
      if (primaryBtn) {
        if (h.primaryBtnText) primaryBtn.textContent = h.primaryBtnText;
        if (h.primaryBtnUrl) primaryBtn.setAttribute("href", safeUrl(h.primaryBtnUrl));
      }
      if (secondaryBtn) {
        if (h.secondaryBtnText) secondaryBtn.textContent = h.secondaryBtnText;
        if (h.secondaryBtnUrl) secondaryBtn.setAttribute("href", safeUrl(h.secondaryBtnUrl));
      }
      if (points && Array.isArray(h.points)) {
        points.innerHTML = h.points.map((pt) => `<span>${esc(pt)}</span>`).join("");
      }
      if (photoWrap && photoImg) {
        if (h.image) {
          photoWrap.style.display = "";
          photoImg.src = safeUrl(h.image);
          photoImg.alt = h.imageAlt || "The Elite Stay PG & Hostel";
        } else {
          photoWrap.style.display = "none";
        }
      }
    }

    // ------------------------------------------------------------------------
    // 2. STATS STRIP
    // ------------------------------------------------------------------------
    const statsGrid = document.querySelector(".stats-wrap .stats");
    if (statsGrid && Array.isArray(data.stats)) {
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
    // 3. ROOM CARDS
    // ------------------------------------------------------------------------
    const roomsGrid = document.querySelector(".rooms-grid");
    const roomsSectionEl = roomsGrid?.closest("section");
    if (roomsSectionEl && roomsGrid && data.roomsSection) {
      const rs = data.roomsSection;
      const head = roomsSectionEl.querySelector(".section-head");
      if (head) {
        const eb = head.querySelector(".eyebrow");
        const h2 = head.querySelector("h2");
        const p = head.querySelector("p");
        const link = head.querySelector("a.text-link");
        if (eb && rs.eyebrow !== undefined) eb.textContent = rs.eyebrow;
        if (h2 && rs.title !== undefined) h2.textContent = rs.title;
        if (p && rs.subtitle !== undefined) p.textContent = rs.subtitle;
        if (link) {
          if (rs.viewAllText) link.textContent = rs.viewAllText;
          if (rs.viewAllUrl) link.setAttribute("href", safeUrl(rs.viewAllUrl));
        }
      }

      if (Array.isArray(rs.cards)) {
        roomsGrid.innerHTML = rs.cards
          .map((card) => {
            const badgeHtml =
              card.showBadge !== false && card.badge
                ? ` <span class="badge-demo">${esc(card.badge)}</span>`
                : "";
            const featuresHtml = (card.features || [])
              .map((f) => `<span>${esc(f)}</span>`)
              .join("");
            const imgHtml = card.image
              ? `<div class="card-image"><img src="${esc(safeUrl(card.image))}" alt="${esc(card.title)}" loading="lazy" data-cms-managed="1"></div>`
              : "";
            return `<article class="card" data-room-card="${esc(card.filterKey || "4")}">
              ${imgHtml}
              <div class="card-body">
                <h3>${esc(card.title)}</h3>
                <div class="price">${esc(card.price)}<small> ${esc(card.priceUnit || "/ month")}${badgeHtml}</small></div>
                <div class="features">${featuresHtml}</div>
                <div class="room-card-actions">
                  <button class="btn" type="button" data-room-submit="${esc(card.title)}" data-room-price="${esc(card.price)}">${esc(card.submitText || "Submit")}</button>
                  <button class="btn btn-outline" type="button" data-room-details="${esc(card.title)}">${esc(card.detailsText || "View Details →")}</button>
                </div>
              </div>
            </article>`;
          })
          .join("");
      }

      const noteEl = roomsSectionEl.querySelector("p.muted");
      if (noteEl && rs.disclaimer !== undefined) {
        noteEl.textContent = rs.disclaimer;
      }
    }

    // ------------------------------------------------------------------------
    // 4. FACILITIES PREVIEW CARDS
    // ------------------------------------------------------------------------
    const facGrid = document.querySelector(".four-grid");
    const facSectionEl = facGrid?.closest("section");
    if (facSectionEl && facGrid && data.facilitiesSection) {
      const fs = data.facilitiesSection;
      const head = facSectionEl.querySelector(".section-head");
      if (head) {
        const eb = head.querySelector(".eyebrow");
        const h2 = head.querySelector("h2");
        const link = head.querySelector("a.text-link");
        if (eb && fs.eyebrow !== undefined) eb.textContent = fs.eyebrow;
        if (h2 && fs.title !== undefined) h2.textContent = fs.title;
        if (link) {
          if (fs.viewAllText) link.textContent = fs.viewAllText;
          if (fs.viewAllUrl) link.setAttribute("href", safeUrl(fs.viewAllUrl));
        }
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
      const eb = aboutSectionEl.querySelector(".eyebrow");
      const h2 = aboutSectionEl.querySelector("h2");
      const desc = aboutSectionEl.querySelector("p.muted");
      const list = aboutSectionEl.querySelector("ul.check-list");
      const btn = aboutSectionEl.querySelector("a.btn");

      if (eb && ab.eyebrow !== undefined) eb.textContent = ab.eyebrow;
      if (h2 && ab.title !== undefined) h2.textContent = ab.title;
      if (desc && ab.description !== undefined) desc.textContent = ab.description;
      if (list && Array.isArray(ab.bullets)) {
        list.innerHTML = ab.bullets.map((b) => `<li>${esc(b)}</li>`).join("");
      }
      if (btn) {
        if (ab.buttonText) btn.textContent = ab.buttonText;
        if (ab.buttonUrl) btn.setAttribute("href", safeUrl(ab.buttonUrl));
      }
      if (collage && Array.isArray(ab.images)) {
        collage.innerHTML = ab.images
          .filter((img) => img.src)
          .map((img) => `<img src="${esc(safeUrl(img.src))}" alt="${esc(img.alt || "")}" loading="lazy">`)
          .join("");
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
        const eb = head.querySelector(".eyebrow");
        const h2 = head.querySelector("h2");
        const p = head.querySelector("p");
        const link = head.querySelector("a.text-link");
        if (eb && gs.eyebrow !== undefined) eb.textContent = gs.eyebrow;
        if (h2 && gs.title !== undefined) h2.textContent = gs.title;
        if (p && gs.subtitle !== undefined) p.textContent = gs.subtitle;
        if (link) {
          if (gs.viewAllText) link.textContent = gs.viewAllText;
          if (gs.viewAllUrl) link.setAttribute("href", safeUrl(gs.viewAllUrl));
        }
      }
      if (Array.isArray(gs.images)) {
        galleryStrip.innerHTML = gs.images
          .filter((img) => img.src)
          .map((img) => `<img src="${esc(safeUrl(img.src))}" alt="${esc(img.alt || "")}" loading="lazy">`)
          .join("");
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
        const eb = head.querySelector(".eyebrow");
        const h2 = head.querySelector("h2");
        const p = head.querySelector("p");
        const link = head.querySelector("a.text-link");
        if (eb && cs.eyebrow !== undefined) eb.textContent = cs.eyebrow;
        if (h2 && cs.title !== undefined) h2.textContent = cs.title;
        if (p && cs.subtitle !== undefined) p.textContent = cs.subtitle;
        if (link) {
          if (cs.viewAllText) link.textContent = cs.viewAllText;
          if (cs.viewAllUrl) link.setAttribute("href", safeUrl(cs.viewAllUrl));
        }
      }
      if (Array.isArray(cs.images)) {
        residentStrip.innerHTML = cs.images
          .filter((img) => img.src)
          .map((img) => `<img src="${esc(safeUrl(img.src))}" alt="${esc(img.alt || "")}" loading="lazy">`)
          .join("");
      }
    }

    // ------------------------------------------------------------------------
    // 8. FOOD & DINING
    // ------------------------------------------------------------------------
    const foodGrid = document.querySelector(".food-grid");
    const foodSectionEl = foodGrid?.closest("section");
    if (foodSectionEl && data.foodSection) {
      const fd = data.foodSection;
      const eb = foodSectionEl.querySelector(".eyebrow");
      const h2 = foodSectionEl.querySelector("h2");
      const desc = foodSectionEl.querySelector("p.muted");
      const pills = foodSectionEl.querySelector(".feature-pills");
      const btn = foodSectionEl.querySelector("a.btn");

      if (eb && fd.eyebrow !== undefined) eb.textContent = fd.eyebrow;
      if (h2 && fd.title !== undefined) h2.textContent = fd.title;
      if (desc && fd.description !== undefined) desc.textContent = fd.description;
      if (pills && Array.isArray(fd.pills)) {
        pills.innerHTML = fd.pills.map((pl) => `<span class="pill">${esc(pl)}</span>`).join("");
      }
      if (btn) {
        if (fd.buttonText) btn.textContent = fd.buttonText;
        if (fd.buttonUrl) btn.setAttribute("href", safeUrl(fd.buttonUrl));
      }
      if (Array.isArray(fd.cards)) {
        foodGrid.innerHTML = fd.cards
          .map(
            (card) => `<div class="food-card">
              ${card.src ? `<img src="${esc(safeUrl(card.src))}" alt="${esc(card.alt || card.title || "")}" loading="lazy">` : ""}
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
        const eb = head.querySelector(".eyebrow");
        const h2 = head.querySelector("h2");
        const link = head.querySelector("a.text-link");
        if (eb && fq.eyebrow !== undefined) eb.textContent = fq.eyebrow;
        if (h2 && fq.title !== undefined) h2.textContent = fq.title;
        if (link) {
          if (fq.linkText) link.textContent = fq.linkText;
          if (fq.linkUrl) link.setAttribute("href", safeUrl(fq.linkUrl));
        }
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
      const eb = findUsSectionEl.querySelector(".eyebrow");
      const h2 = findUsSectionEl.querySelector("h2");
      const addr = findUsSectionEl.querySelector("p.muted");
      const btn = findUsSectionEl.querySelector("a[data-directions]");

      if (eb && fu.eyebrow !== undefined) eb.textContent = fu.eyebrow;
      if (h2 && fu.title !== undefined) h2.textContent = fu.title;
      if (addr && fu.address !== undefined) addr.textContent = fu.address;
      if (fu.lat && fu.lng) {
        const mapSrc = `https://maps.google.com/maps?q=${encodeURIComponent(fu.lat)},${encodeURIComponent(fu.lng)}&z=17&output=embed`;
        const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fu.lat)},${encodeURIComponent(fu.lng)}`;
        mapFrame.src = mapSrc;
        if (btn) btn.setAttribute("href", dirUrl);
      }
      if (btn && fu.buttonText) btn.textContent = fu.buttonText;
    }

    // ------------------------------------------------------------------------
    // 11. NEARBY HIGHLIGHTS
    // ------------------------------------------------------------------------
    const nearbySec = document.querySelector(".nearby-home-reference-section");
    if (nearbySec && data.nearbySection) {
      const ns = data.nearbySection;
      const eb = nearbySec.querySelector(".eyebrow");
      const h2 = nearbySec.querySelector("h2");
      const p = nearbySec.querySelector(".nearby-hero-head p.muted");
      const grid = nearbySec.querySelector(".nearby-home-reference-grid");

      if (eb && ns.eyebrow !== undefined) eb.textContent = ns.eyebrow;
      if (h2 && ns.title !== undefined) h2.textContent = ns.title;
      if (p && ns.subtitle !== undefined) p.textContent = ns.subtitle;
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
      const eb = ctaBox.querySelector(".eyebrow");
      const h2 = ctaBox.querySelector("h2");
      const p = ctaBox.querySelector("p");
      const btn = ctaBox.querySelector("a.btn-light");

      if (eb && ct.eyebrow !== undefined) eb.textContent = ct.eyebrow;
      if (h2 && ct.title !== undefined) h2.textContent = ct.title;
      if (p && ct.subtitle !== undefined) p.textContent = ct.subtitle;
      if (btn) {
        if (ct.buttonText) btn.textContent = ct.buttonText;
        if (ct.buttonUrl) btn.setAttribute("href", safeUrl(ct.buttonUrl));
      }
    }
  }

  // Fetch live Home content from /api/home (no-store taaki hamesha fresh aaye)
  async function loadLiveHome() {
    try {
      const res = await fetch(`/api/home?_t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json && json.ok && json.content) {
        applyHomeContent(json.content);
      }
    } catch {
      // Fallback: agar network slow ya offline ho toh existing HTML default dikhta rahega
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadLiveHome);
  } else {
    loadLiveHome();
  }
})();
