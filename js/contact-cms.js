/* ============================================================================
 * THE ELITE STAY PG & HOSTEL - CONTACT PAGE DYNAMIC LOADER (js/contact-cms.js)
 * ============================================================================
 * Ye script Contact page (contact.html) par /api/page?key=contact se live
 * contact cards, location map, form headings, FAQs aur CTA update karti hai.
 * ============================================================================ */

(function () {
  "use strict";

  if (!document.body.classList.contains("page-contact")) return;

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

  function applyContactContent(data) {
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

    // 2. TOP 4 CONTACT INFO CARDS (Call, Email, Visit, WhatsApp)
    const contactGrid = document.querySelector("body.page-contact .four-grid");
    if (contactGrid && Array.isArray(data.contactCardsSection?.cards)) {
      contactGrid.innerHTML = data.contactCardsSection.cards
        .map(
          (card) => `<div class="card amenity">
            <div class="amenity-icon">${esc(card.icon || "✦")}</div>
            <h3>${esc(card.title)}</h3>
            <p>${esc(card.value)}</p>
          </div>`,
        )
        .join("");
    }

    // 3. CONTACT FORM & LOCATION MAP (#contact-form & #location)
    const formSec = document.querySelector("#contact-form");
    if (formSec && data.formLocationSection) {
      const fl = data.formLocationSection;
      const formCard = formSec.querySelector(".form-card");
      if (formCard) {
        setTextOrHide(formCard.querySelector(".eyebrow"), fl.formEyebrow);
        setTextOrHide(formCard.querySelector("h2"), fl.formTitle);
        setTextOrHide(formCard.querySelector("p.muted"), fl.formSubtitle);
        setButtonOrHide(formCard.querySelector("[data-send-whatsapp]"), fl.whatsappBtnText);
        setButtonOrHide(formCard.querySelector("[data-submit-demo]"), fl.submitBtnText);
      }
      const locWrap = formSec.querySelector("#location");
      if (locWrap) {
        setTextOrHide(locWrap.querySelector(".eyebrow"), fl.locationEyebrow);
        setTextOrHide(locWrap.querySelector("h2"), fl.locationTitle);
        setTextOrHide(locWrap.querySelector("p.muted"), fl.locationSubtitle);
        setTextOrHide(locWrap.querySelector(".location-card strong"), fl.addressCardTitle);
        setTextOrHide(locWrap.querySelector("[data-address]"), fl.address);

        const dirBtn = locWrap.querySelector("a[data-directions]");
        const mapEl = locWrap.querySelector("iframe[data-map]");
        if (fl.lat && fl.lng) {
          if (mapEl) {
            mapEl.src = `https://maps.google.com/maps?q=${encodeURIComponent(fl.lat)},${encodeURIComponent(fl.lng)}&z=17&output=embed`;
          }
          if (dirBtn) {
            dirBtn.setAttribute(
              "href",
              `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fl.lat)},${encodeURIComponent(fl.lng)}`,
            );
          }
        }
        setButtonOrHide(dirBtn, fl.directionsBtnText);
      }
    }

    // 4. NEARBY HEADER & COMMUTE NOTE (#nearby-locations)
    const nearbySec = document.querySelector("#nearby-locations");
    if (nearbySec && data.nearbyHeaderSection) {
      const nh = data.nearbyHeaderSection;
      const head = nearbySec.querySelector(".nearby-hero-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), nh.eyebrow);
        setTextOrHide(head.querySelector("h2"), nh.title);
        setTextOrHide(head.querySelector("p.muted"), nh.subtitle);
      }
      const note = nearbySec.querySelector(".nearby-note");
      if (note) {
        const noteP = note.querySelector("p");
        if (noteP && (nh.noteTitle !== undefined || nh.noteText !== undefined)) {
          noteP.innerHTML = `<strong>${esc(nh.noteTitle || "")}</strong> ${esc(nh.noteText || "")}`;
        }
        setButtonOrHide(note.querySelector("[data-nearby-map]"), nh.mapLinkText);
      }
    }

    // 5. QUICK INQUIRIES (3-GRID CARDS)
    const threeGrid = document.querySelector("body.page-contact .three-grid");
    const quickSec = threeGrid?.closest("section");
    if (quickSec && data.quickInquiriesSection) {
      const qi = data.quickInquiriesSection;
      const head = quickSec.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), qi.eyebrow);
        setTextOrHide(head.querySelector("h2"), qi.title);
      }
      if (Array.isArray(qi.cards)) {
        threeGrid.innerHTML = qi.cards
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
                ${
                  String(card.buttonText || "").trim()
                    ? `<p style="margin-top:14px"><a class="btn btn-outline" href="${esc(safeUrl(card.buttonUrl || "#contact-form"))}">${esc(card.buttonText)}</a></p>`
                    : ""
                }
              </div>
            </article>`,
          )
          .join("");
      }
    }

    // 6. FAQS
    const faqList = document.querySelector(".faq-list");
    const faqSec = faqList?.closest("section");
    if (faqSec && data.faqSection) {
      const fq = data.faqSection;
      const head = faqSec.querySelector(".section-head");
      if (head) {
        setTextOrHide(head.querySelector(".eyebrow"), fq.eyebrow);
        setTextOrHide(head.querySelector("h2"), fq.title);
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

    // 7. BOTTOM CTA BANNER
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
      const raw = localStorage.getItem("elite_cms_cache_contact");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writePageCache(payload) {
    try {
      if (payload && payload.content) {
        localStorage.setItem(
          "elite_cms_cache_contact",
          JSON.stringify({ content: payload.content, updatedAt: payload.updatedAt || null }),
        );
      }
    } catch {}
  }

  async function loadLiveContact() {
    const cached = readPageCache();
    const cachedStr = cached?.content ? JSON.stringify(cached.content) : "";
    if (cached?.content) {
      applyContactContent(cached.content);
      document.documentElement.classList.remove("cms-hydrating");
    }

    try {
      const json = window.__contactCmsFetch
        ? await window.__contactCmsFetch
        : await fetch(`/api/page?key=contact&_t=${Date.now()}`, { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : null,
          );
      if (json && json.ok && json.content) {
        writePageCache(json);
        if (JSON.stringify(json.content) !== cachedStr) {
          applyContactContent(json.content);
        }
      }
    } catch {
      // Fallback keeps cached or static HTML
    } finally {
      document.documentElement.classList.remove("cms-hydrating");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadLiveContact);
  } else {
    loadLiveContact();
  }
})();
