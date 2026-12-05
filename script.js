/* ==========================================================
   MUNTAHA RAHMAN — site script
   Path routing with legacy hash compatibility, JSON-driven rendering, modal with shop variants.
   No random tilt/float; structured reveal animation only.
   ========================================================== */

const state = {
  site: null,
  artworks: [],
  journal: [],
  activeRoute: "home",
  activeCategory: "all",
  currentRoute: null,
  renderedCategory: null,
  activeArtworkId: null,
  activeImageIndex: 0,
  modalNavigation: null,
  worksNotice: "",
  previewTimer: null,
  previewPointer: null,
  previewTarget: null,
  lastRenderedUrl: "",
  initialRouteLoad: true,
};

const ROUTES = new Set(["home", "work", "diary", "contact"]);
const CATEGORIES = [
  { slug: "paintings", label: "Paintings", tags: ["painting"], coverId: "speakeasy" },
  { slug: "photography", label: "Photography", tags: ["photography"], coverId: "spark-my-heart" },
  { slug: "sculpture", label: "Ceramics & Sculpture", tags: ["sculpture", "ceramics"], coverId: "ma005a-sculpture-03" },
  { slug: "design", label: "Graphic Design", tags: ["design", "typography", "graphic design"], coverId: "buldak-spicy-ramen" },
  { slug: "paper", label: "Drawing & Gouache", tags: ["paper", "drawing", "gouache"], coverId: "untitled-gouache" },
];
const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((category) => [category.slug, category]));

const $  = (sel, scope = document) => scope.querySelector(sel);
const $$ = (sel, scope = document) => Array.from(scope.querySelectorAll(sel));

const escapeHtml = (v = "") =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const money = (v) => {
  if (v === null || v === undefined || v === "") return "Inquire";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
};

const rootAsset = (value) => value && !value.startsWith("/") ? "/" + value : value;

async function loadJson(path) {
  const r = await fetch(rootAsset(path), { cache: "no-store" });
  if (!r.ok) throw new Error(`Could not load ${path}`);
  return r.json();
}

const studioEmail = () => state.site?.contact?.email || "muntaharaiba@gmail.com";
const printsVisible = () => state.site?.commerce?.showPrints === true;

const mailtoUrl = ({ subject, body }) =>
  `mailto:${encodeURIComponent(studioEmail())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

function artworkUrl(id) {
  return new URL(`/artwork/${encodeURIComponent(id)}`, window.location.origin).toString();
}

/* ---------- Routing ---------- */
function decodeRouteSegment(value) {
  try { return decodeURIComponent(value); } catch { return null; }
}

function parseRoute() {
  const fragment = window.location.hash;
  const oldRoute = /^#(?:\/|(?:home|top|about|work|works|shop|diary|contact)(?:\/|$))/.test(fragment);
  const raw = (oldRoute ? fragment.slice(1) : window.location.pathname).replace(/^\/+/, "").trim();
  const parts = raw ? raw.split("/").filter(Boolean) : [];
  if (!parts.length || ["top", "about"].includes(parts[0])) return { view: "home", canonical: "/" };
  const first = parts[0];
  if (first === "diary") return { view: "home", canonical: "/" };
  if (first === "contact") {
    return parts.length === 1 ? { view: first, canonical: `/${first}` } : { view: first, canonical: `/${first}`, notice: "That address is incomplete; showing this page instead." };
  }
  if (first === "shop") return { view: "work", category: "all", canonical: "/works/all", legacy: true };
  if (first === "work") {
    if (parts.length === 1) return { view: "work", category: "all", canonical: "/works/all", legacy: true };
    const id = decodeRouteSegment(parts[1]);
    return id ? { view: "work", category: "all", artworkId: id, canonical: `/works/all/art/${encodeURIComponent(id)}`, legacy: true } : { view: "work", category: "all", canonical: "/works/all", notice: "That artwork link is malformed; showing all works." };
  }
  if (first !== "works") return { view: "home", canonical: "/" };
  if (parts.length === 1) return { view: "work", category: null, canonical: "/works" };
  const category = parts[1] === "all" || CATEGORY_BY_SLUG.has(parts[1]) ? parts[1] : null;
  if (!category) return { view: "work", category: null, canonical: "/works", notice: "That category is unavailable. Browse all works or choose a category." };
  if (parts.length === 2) return { view: "work", category, canonical: `/works/${category}` };
  if (parts.length === 4 && parts[2] === "art") {
    const artworkId = decodeRouteSegment(parts[3]);
    return artworkId ? { view: "work", category, artworkId, canonical: `/works/${category}/art/${encodeURIComponent(artworkId)}` } : { view: "work", category, canonical: `/works/${category}`, notice: "That artwork link is malformed; showing its gallery." };
  }
  return { view: "work", category, canonical: `/works/${category}`, notice: "That artwork address is incomplete; showing its gallery." };
}

function setRouteUrl(route, method = "replaceState", extraState = {}) {
  const url = new URL(route.replace(/^#/, ""), window.location.origin);
  history[method]({ ...(history.state || {}), ...extraState }, "", url);
}

function closeDialogUI() {
  const dialog = $("#art-dialog");
  if (dialog?.open) dialog.close();
  state.activeArtworkId = null;
  state.modalNavigation = null;
}

function showRoute({ preserveScroll = false } = {}) {
  const previousRoute = state.currentRoute;
  let route = parseRoute();
  // The historical source is now supporting material, not a standalone artwork.
  if (route.artworkId === "ma005a-the-eleventh-hour-04") route = { view: "work", category: "design", canonical: "/works/design" };
  if (route.artworkId && state.artworks.length) {
    const art = state.artworks.find((item) => item.id === route.artworkId);
    const matches = art && (route.category === "all" || artworksForCategory(route.category).some((item) => item.id === art.id));
    if (!matches) route = { ...route, artworkId: null, canonical: `/works/${route.category}`, notice: art ? "That artwork is not in this category. Showing the category gallery." : "That artwork is unavailable. Showing its gallery." };
  }
  if (route.legacy || route.canonical !== window.location.pathname || /^#(?:\/|(?:home|top|about|work|works|shop|diary|contact)(?:\/|$))/.test(window.location.hash)) setRouteUrl(route.canonical, "replaceState");
  if (route.view === "work" && route.category === null) {
    state.activeRoute = "work";
    state.currentRoute = route;
    document.body.dataset.route = "work";
    $$("[data-view]").forEach((view) => { view.hidden = view.dataset.view !== "work"; });
    $("[data-works-landing]").hidden = false;
    $("[data-works-gallery]").hidden = true;
    cancelPreviewTimer();
    state.previewPointer = null;
    setPreview(null);
    closeDialogUI();
    setNotice(route.notice || "");
    updateActivePrimaryLinks("work");
    closeMobileNav();
    requestAnimationFrame(applyReveal);
    state.lastRenderedUrl = window.location.href;
    if (!preserveScroll) window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  if (route.view === "work") {
    cancelPreviewTimer();
    const category = route.category || "all";
    const changedGallery = previousRoute?.view !== "work" || previousRoute?.category !== category;
    const sameArtwork = previousRoute?.artworkId && previousRoute.artworkId === route.artworkId;
    state.activeRoute = "work";
    state.activeCategory = category;
    state.currentRoute = route;
    document.body.dataset.route = "work";
    $$("[data-view]").forEach((view) => { view.hidden = view.dataset.view !== "work"; });
    $("[data-works-landing]").hidden = true;
    $("[data-works-gallery]").hidden = false;
    if (state.renderedCategory !== category) {
      renderWorkGrid(category);
      state.renderedCategory = category;
    }
    setNotice(route.notice || "");
    updateGalleryNavigation(category);
    layoutCatalog();
    updateActivePrimaryLinks("work");
    closeMobileNav();
    if (route.artworkId) {
      if (history.state?.maArtworkOpen && history.state.maParentHash === "/" && previousRoute?.view === "home") {
        state.activeRoute = "home";
        state.currentRoute = { view: "home", artworkId: route.artworkId };
        $$("[data-view]").forEach((view) => { view.hidden = view.dataset.view !== "home"; });
        openArtwork(route.artworkId, { updateHash: false, openedInApp: true, parentHash: "/" });
        state.lastRenderedUrl = window.location.href;
        return;
      }
      if (!sameArtwork || !$("#art-dialog")?.open) openArtwork(route.artworkId, { updateHash: false, openedInApp: !state.initialRouteLoad && Boolean(previousRoute?.view && history.state?.maArtworkOpen === true), parentHash: !state.initialRouteLoad && previousRoute?.view === "work" ? `/works/${state.activeCategory}` : "/works/all" });
    } else closeDialogUI();
    requestAnimationFrame(applyReveal);
    if (!preserveScroll && changedGallery) focusGalleryHeading();
    state.lastRenderedUrl = window.location.href;
    return;
  }
  state.activeRoute = route.view;
  state.currentRoute = route;
  document.body.dataset.route = route.view;
  $$("[data-view]").forEach((view) => { view.hidden = view.dataset.view !== route.view; });
  closeDialogUI();
  updateActivePrimaryLinks(route.view);
  closeMobileNav();
  if (!preserveScroll && previousRoute?.view !== route.view) window.scrollTo({ top: 0, behavior: "instant" });
  requestAnimationFrame(applyReveal);
  state.lastRenderedUrl = window.location.href;
}

function closeMobileNav() {
  $(".site-nav")?.classList.remove("is-open");
  $(".nav-toggle")?.setAttribute("aria-expanded", "false");
}

function updateActivePrimaryLinks(route) {
  $$("[data-route-link]").forEach((link) => {
    const active = link.dataset.routeLink === route;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function focusGalleryHeading() {
  const heading = $("#gallery-title");
  if (!heading) return;
  const header = $(".site-header");
  const top = heading.getBoundingClientRect().top + window.scrollY - (header?.offsetHeight || 0) - 12;
  window.scrollTo({ top, behavior: "instant" });
  heading.setAttribute("tabindex", "-1");
  heading.focus({ preventScroll: true });
}

function setupNav() {
  const toggle = $(".nav-toggle");
  const nav = $(".site-nav");
  const closeNav = closeMobileNav;
  const syncHeaderHeight = () => document.documentElement.style.setProperty("--site-header-height", `${$(".site-header")?.offsetHeight || 0}px`);
  syncHeaderHeight();
  window.addEventListener("resize", syncHeaderHeight, { passive: true });
  toggle?.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(isOpen));
  });
  // Close menu when a link inside is clicked
  $$(".site-nav a").forEach((a) => a.addEventListener("click", closeNav));
  // Close on outside tap
  document.addEventListener("click", (e) => {
    if (!nav?.classList.contains("is-open")) return;
    if (nav.contains(e.target) || toggle?.contains(e.target)) return;
    closeNav();
  });
  // Close on Escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav?.classList.contains("is-open")) closeNav();
  });
  // Render ordinary in-site navigation synchronously; hash/history events remain
  // responsible for address-bar changes and Back/Forward traversal.
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href^="/"]');
    if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
    const url = new URL(link.href, window.location.origin);
    if (url.origin !== window.location.origin || !/^\/(?:$|works(?:\/|$)|contact(?:\/|$))/.test(url.pathname)) return;
    event.preventDefault();
    if (window.location.pathname !== url.pathname || window.location.hash) history.pushState(null, "", url);
    showRoute();
  });
  window.addEventListener("hashchange", () => {
    if (/^#(?:\/|(?:home|top|about|work|works|shop|diary|contact)(?:\/|$))/.test(window.location.hash) && state.lastRenderedUrl !== window.location.href) showRoute();
  });
  window.addEventListener("popstate", () => {
    if (state.lastRenderedUrl !== window.location.href) showRoute({ preserveScroll: true });
  });
  showRoute();
}

/* ---------- Site content (header, about, hero) ---------- */
function applySiteContent() {
  const { site, landing, about, contact, analytics } = state.site;

  document.title = site.title;
  $("meta[name='description']")?.setAttribute("content", site.description);
  $("meta[property='og:title']")?.setAttribute("content", site.title);
  $("meta[property='og:description']")?.setAttribute("content", site.description);
  $("link[rel='canonical']")?.setAttribute("href", site.url);
  $("#year").textContent = String(new Date().getFullYear());

  // About copy
  const aboutEl = $("[data-about-copy]");
  if (aboutEl) {
    const paragraphs = (about.paragraphs || []).map((t) => `<p>${escapeHtml(t)}</p>`).join("");
    aboutEl.outerHTML = paragraphs;
  }
  // Facts as definition list
  const factsEl = $("[data-about-facts]");
  if (factsEl) {
    factsEl.innerHTML = (about.facts || [])
      .map((f) => `<div class="about-fact"><dt>${escapeHtml(f.label)}</dt><dd>${escapeHtml(f.value)}</dd></div>`)
      .join("");
  }

  // Instagram
  const igLink = $("[data-ig-link]");
  if (igLink && landing.instagramUrl) igLink.href = landing.instagramUrl;
  const igLabel = $("[data-ig-label]");
  if (igLabel && landing.instagramLabel) igLabel.textContent = landing.instagramLabel;

  // Contact
  const printOption = $("[data-print-inquiry]");
  if (printOption) printOption.hidden = printOption.disabled = !printsVisible();
  const noteEl = $("[data-contact-note]");
  if (noteEl) {
    if (contact.note) {
      noteEl.textContent = contact.note;
      noteEl.hidden = false;
    } else {
      noteEl.hidden = true;
    }
  }
  const emailEl = $("[data-contact-email]");
  if (emailEl) {
    emailEl.href = `mailto:${contact.email}`;
    emailEl.textContent = contact.email;
  }

  // Hero — featured artwork on landing
  applyHero();

  // SEO JSON-LD
  $("#structured-data").textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Person",
    name: site.artistName,
    url: site.url,
    jobTitle: "Artist",
    address: { "@type": "PostalAddress", addressLocality: "New York", addressRegion: "NY", addressCountry: "US" },
    sameAs: (state.site.social || []).filter(Boolean),
  }, null, 2);

  // Optional analytics
  if (analytics?.googleMeasurementId && !analytics.googleMeasurementId.includes("XXXX")) {
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analytics.googleMeasurementId)}`;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", analytics.googleMeasurementId);
  }
}

function applyHero() {
  const featuredId = state.site?.landing?.featuredArtworkId;
  const about = state.site?.about;
  const portrait = state.site?.landing?.heroMode === "portrait" && about?.portraitImage;
  const art =
    state.artworks.find((a) => a.id === featuredId) ||
    state.artworks.find((a) => a.featured) ||
    state.artworks[0];
  if (!art) return;
  const img = $("[data-hero-img]");
  if (img) {
    img.style.aspectRatio = portrait ? "auto" : (art.aspectRatio || "auto");
    img.src = rootAsset(portrait ? about.portraitImage : art.image);
    img.alt = portrait ? (about.portraitAlt || "Artist at a gallery exhibition") : (art.alt || art.title);
  }
  const title = $("[data-hero-title]");
  if (title) title.textContent = portrait ? state.site.site.artistName : art.title;
  const eyebrow = $("[data-hero-eyebrow]");
  if (eyebrow) eyebrow.textContent = portrait ? "Artist" : "Featured";
  const meta = $("[data-hero-meta]");
  if (meta) meta.textContent = portrait ? `With ${art.title}` : [art.year, art.medium, art.dimensions].filter(Boolean).join(" · ");
  const cta = $("[data-hero-cta]");
  if (cta) {
    // Always open the artwork modal — predictable UX. Keep href as fallback.
    cta.href = "/works/all/art/" + encodeURIComponent(art.id);
    cta.dataset.heroArtId = art.id;
    cta.textContent = "View artwork →";
    cta.addEventListener("click", (e) => {
      e.preventDefault();
      openArtwork(art.id);
    });
  }
}

/* ---------- Work catalog ---------- */
function normalizeTag(value) { return String(value || "").trim().toLowerCase(); }

function artworksForCategory(slug) {
  if (slug === "all") return state.artworks;
  const category = CATEGORY_BY_SLUG.get(slug);
  if (!category) return [];
  const matches = new Set(category.tags.map(normalizeTag));
  const items = state.artworks.filter((art) => (art.tags || []).some((tag) => matches.has(normalizeTag(tag))));
  if (slug === "sculpture") {
    const featured = items.findIndex((art) => art.id === "ma005a-sculpture-03");
    if (featured > 0) items.unshift(items.splice(featured, 1)[0]);
  }
  return items;
}

function setNotice(message) {
  state.worksNotice = message;
  const notice = $("#works-notice");
  if (!notice) return;
  notice.textContent = message;
  notice.hidden = !message;
}

function categoryCount(category) { return artworksForCategory(category.slug).length; }

function renderWorksLanding() {
  const rail = $(".works-rail");
  if (!rail) return;
  $$("[data-category-slug]", rail).forEach((tile) => {
    const category = CATEGORY_BY_SLUG.get(tile.dataset.categorySlug);
    const count = categoryCount(category);
    const artworks = artworksForCategory(category.slug);
    const cover = state.artworks.find((art) => art.id === category.coverId && artworks.some((item) => item.id === art.id)) || artworks[0];
    tile.classList.toggle("is-empty", count === 0);
    const title = tile.querySelector("[data-tile-art-title]");
    if (title) title.textContent = cover?.title || "Collection in preparation";
    if (cover) {
      const image = tile.querySelector("[data-tile-image]");
      const candidates = artworks.filter((art) => art.imageMd || art.image);
      const preferred = candidates.findIndex((art) => art.id === cover.id);
      const img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      let candidateIndex = preferred;
      img.onerror = () => {
        candidateIndex += 1;
        if (candidateIndex < candidates.length) img.src = rootAsset(candidates[candidateIndex].imageMd || candidates[candidateIndex].image);
      };
      img.src = rootAsset(cover.imageMd || cover.image);
      image.replaceChildren(img);
      tile.setAttribute("aria-label", `${category.label}, ${count} ${count === 1 ? "work" : "works"}${cover ? `; preview ${cover.title}` : ""}`);
    } else {
      const image = tile.querySelector("[data-tile-image]");
      if (image) image.replaceChildren(Object.assign(document.createElement("span"), { className: "works-empty-title", textContent: "Forthcoming" }));
      tile.setAttribute("aria-label", `${category.label}, collection forthcoming`);
    }
  });

}

function updateGalleryNavigation(category) {
  const label = category === "all" ? "All works" : CATEGORY_BY_SLUG.get(category)?.label || "All works";
  const items = artworksForCategory(category);
  const heading = $("#gallery-title");
  if (heading) heading.textContent = label;
  $$("[data-gallery-category]").forEach((link) => {
    const active = link.dataset.galleryCategory === category;
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const empty = $(`[data-empty-gallery]`);
  if (empty) empty.hidden = items.length > 0;
  const grid = $("#work-grid");
  if (grid) grid.hidden = items.length === 0;
  if (items.length) requestAnimationFrame(() => {
    const nav = $(".category-nav");
    const active = $("[data-gallery-category][aria-current='page']");
    if (nav && active) nav.scrollTo({ left: Math.max(0, active.offsetLeft - nav.offsetLeft - 16), behavior: "instant" });
  });
}

function setPreview(tile) {
  $$(".works-tile").forEach((item) => item.classList.toggle("is-preview", item === tile));
}

function cancelPreviewTimer() {
  if (state.previewTimer) clearTimeout(state.previewTimer);
  state.previewTimer = null;
  state.previewTarget = null;
}

function setupWorksPreview() {
  const rail = $(".works-rail");
  if (!rail) return;
  const desktop = matchMedia("(min-width: 901px) and (hover: hover) and (pointer: fine)");
  const wide = matchMedia("(min-width: 901px)");
  const resizeCanvas = () => {
    if (!wide.matches || !rail.clientWidth) return;
    const style = getComputedStyle(rail);
    const growth = parseFloat(style.getPropertyValue("--reveal-grow")) || 2.35;
    const gap = parseFloat(style.columnGap) || 0;
    const count = rail.querySelectorAll(".works-tile").length;
    if (!count) return;
    const available = Math.max(0, rail.clientWidth - gap * (count - 1));
    rail.style.setProperty("--expanded-width", (available * growth / (growth + count - 1)) + "px");
  };
  rail.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || !desktop.matches) return;
    const previous = state.previewPointer;
    // Ignore pointer events caused by moving panel boundaries under a stationary mouse.
    if (previous && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 2) return;
    state.previewPointer = { x: event.clientX, y: event.clientY };
    const tile = event.target.closest(".works-tile");
    if (!tile || tile.classList.contains("is-preview")) { cancelPreviewTimer(); return; }
    if (state.previewTarget === tile) return;
    cancelPreviewTimer();
    const target = tile;
    state.previewTarget = target;
    state.previewTimer = setTimeout(() => {
      const point = state.previewPointer;
      if (state.previewTarget === target && point && document.elementFromPoint(point.x, point.y)?.closest(".works-tile") === target) setPreview(target);
      state.previewTimer = null;
      state.previewTarget = null;
    }, 75);
  });
  const resetPreview = () => {
    cancelPreviewTimer();
    state.previewPointer = null;
    setPreview(null);
  };
  resizeCanvas();
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(resizeCanvas).observe(rail);
  window.addEventListener("resize", resizeCanvas);
  desktop.addEventListener("change", resetPreview);
  wide.addEventListener("change", () => { resetPreview(); resizeCanvas(); });
  rail.addEventListener("pointerleave", resetPreview);
  rail.addEventListener("pointercancel", resetPreview);
  rail.addEventListener("focusin", (event) => {
    const tile = event.target.closest(".works-tile");
    if (wide.matches && tile && tile.matches(":focus-visible")) { cancelPreviewTimer(); setPreview(tile); }
  });
  rail.addEventListener("focusout", (event) => {
    if (!rail.contains(event.relatedTarget)) resetPreview();
  });
  rail.addEventListener("click", (event) => {
    if (event.pointerType === "touch" || event.pointerType === "pen") resetPreview();
  });
}

function classifyCard(art) {
  // Decide grid span based on featured + aspect
  if (art.featured) return "is-featured";
  if (art.tags?.includes("paper") || art.tags?.includes("series")) return "";
  return "";
}

function getArtworkSeries(art) {
  if (art?.series?.id) return art.series;
  // Preserve legacy Chārjon relationships without rewriting existing catalog records.
  if (art?.id?.startsWith("charjon-")) {
    return { id: "charjon", name: "Chārjon series", order: Number(art.id.replace("charjon-", "")), total: 4 };
  }
  return null;
}

function buildArtworkCard(art) {
  const ratio = art.aspectRatio || "4 / 5";
  const cls = classifyCard(art);
  const src = rootAsset(art.imageMd || art.image);
  const year = art.year ? `<span class="catalog-meta-year">${escapeHtml(art.year)}</span>` : "";
  const details = [art.medium, art.dimensions].filter(Boolean).map(escapeHtml).join(" · ");
  const detailLine = details ? `<span class="catalog-meta-sub">${details}</span>` : "";
  return `
    <button type="button" class="catalog-card ${cls}" data-art-id="${escapeHtml(art.id)}" aria-label="Open ${escapeHtml(art.title)} details">
      <div class="catalog-image-wrap" style="aspect-ratio: ${ratio};">
        <img src="${escapeHtml(src)}" alt="${escapeHtml(art.alt || art.title)}" loading="eager" decoding="async" />
        <div class="catalog-overlay" aria-hidden="true"></div>
      </div>
      <div class="catalog-meta">
        <span class="catalog-meta-title">${escapeHtml(art.title)}</span>
        ${year}
        ${detailLine}
        ${printsVisible() && (art.products || []).length ? '<span class="catalog-tag is-prints">Prints — coming soon</span>' : ''}
      </div>
    </button>
  `;
}

// MA-021: pack each card into the shortest column, in catalog/keyboard order.
let catalogObserver;
let catalogFrame = 0;
function shortestColumnPositions(heights, columns, gap) {
  const ends = Array(columns).fill(0);
  const positions = heights.map((height) => {
    const column = ends.indexOf(Math.min(...ends));
    const top = ends[column];
    ends[column] += height + gap;
    return { column, top };
  });
  return { positions, height: heights.length ? Math.max(...ends) - gap : 0 };
}

function layoutCatalog() {
  const grid = $("#work-grid");
  if (!grid || !grid.clientWidth) return;
  const cards = Array.from(grid.querySelectorAll(".catalog-card"));
  const style = getComputedStyle(grid);
  const columns = Math.max(1, Number(style.getPropertyValue("--catalog-columns")) || 1);
  const gap = parseFloat(style.columnGap) || 0;
  const paddingTop = parseFloat(style.paddingTop) || 0;
  const paddingBottom = parseFloat(style.paddingBottom) || 0;
  const paddingLeft = parseFloat(style.paddingLeft) || 0;
  const paddingRight = parseFloat(style.paddingRight) || 0;
  // Small curated galleries use ordinary left-to-right rows.
  const useMasonry = ["paintings", "photography", "all"].includes(state.activeCategory);
  if (!useMasonry || columns === 1 || !cards.length) {
    grid.classList.remove("is-masonry");
    grid.style.removeProperty("height");
    cards.forEach((card) => {
      card.style.removeProperty("width");
      card.style.removeProperty("left");
      card.style.removeProperty("top");
    });
    return;
  }
  const width = (grid.clientWidth - paddingLeft - paddingRight - gap * (columns - 1)) / columns;
  if (width <= 0) return;
  // Set widths before measuring natural card heights, including wrapped metadata.
  grid.classList.add("is-masonry");
  cards.forEach((card) => { card.style.width = `${width}px`; });
  const { positions, height } = shortestColumnPositions(cards.map((card) => card.getBoundingClientRect().height), columns, gap);
  cards.forEach((card, index) => {
    const { column, top } = positions[index];
    card.style.left = `${paddingLeft + column * (width + gap)}px`;
    card.style.top = `${paddingTop + top}px`;
  });
  grid.style.height = `${Math.ceil(paddingTop + height + paddingBottom)}px`;
}

function scheduleCatalogLayout() {
  if (catalogFrame) return;
  catalogFrame = requestAnimationFrame(() => {
    catalogFrame = 0;
    layoutCatalog();
  });
}

function observeCatalog(grid) {
  catalogObserver?.disconnect();
  if (typeof ResizeObserver !== "undefined") {
    catalogObserver = new ResizeObserver(scheduleCatalogLayout);
    catalogObserver.observe(grid);
    grid.querySelectorAll(".catalog-card").forEach((card) => catalogObserver.observe(card));
  }
  document.fonts?.ready.then(scheduleCatalogLayout);
  layoutCatalog();
}

function renderWorkGrid(category = state.activeCategory) {
  const grid = $("#work-grid");
  if (!grid) return;
  const items = artworksForCategory(category);
  grid.innerHTML = items.map(buildArtworkCard).join("");
  observeCatalog(grid);
  $$("[data-art-id]", grid).forEach((button) => button.addEventListener("click", () => openArtwork(button.dataset.artId, { opener: button })));
  applyReveal();
}

/* ---------- Studio Diary (paused — coming-soon view rendered statically) ---------- */

/* ---------- Modal: artwork details (inquiry only — print sales paused) ---------- */
function buildShopBlock(art) {
  const inquiryTitle = [art.title, art.year ? `(${art.year})` : ""].filter(Boolean).join(" ");
  const inquiryDetails = [art.medium, art.dimensions].filter(Boolean).join(" — ");
  const inquireOriginalHref = mailtoUrl({
    subject: `Original artwork inquiry: ${art.title}`,
    body: `Hi Muntaha,\n\nI'm interested in the original work:\n• ${inquiryTitle}${inquiryDetails ? `\n• ${inquiryDetails}` : ""}\n\nPlease send details.\n\nThanks,`,
  });
  const inquirePrintHref = mailtoUrl({
    subject: `Print inquiry: ${art.title}`,
    body: `Hi Muntaha,\n\nI'd like to be in touch about a print of:\n• ${inquiryTitle}\n\nPlease let me know when prints become available, and any sizing/pricing details you can share now.\n\nThanks,`,
  });

  const originalRow =
    art.original?.saleMode === "inquiry-only"
      ? `<div class="shop-row">
           <div>
             <div class="shop-row-label">Original artwork</div>
             <div class="shop-row-sub"><em>By inquiry</em></div>
           </div>
           <a class="btn btn-accent btn-sm" href="${escapeHtml(inquireOriginalHref)}">Inquire</a>
         </div>`
      : "";

  const printsRow = printsVisible() && (art.products || []).length
    ? `<div class="shop-row">
         <div>
           <div class="shop-row-label">Prints</div>
           <div class="shop-row-sub"><em>Coming soon</em></div>
         </div>
         <a class="btn btn-ghost btn-sm" href="${escapeHtml(inquirePrintHref)}">Inquire</a>
       </div>`
    : "";

  if (!originalRow && !printsRow) return "";

  return `
    <section class="dialog-shop" aria-labelledby="dialog-shop-heading">
      <h3 id="dialog-shop-heading">Acquire</h3>
      ${originalRow}
      ${printsRow}
    </section>
  `;
}

function renderDialogStage(art) {
  const images = art.images?.length ? art.images : [{ src: art.image, alt: art.alt, caption: art.title }];
  const active = images[state.activeImageIndex] || images[0];
  const stage = $("[data-dialog-stage]");
  const thumbs = $("[data-dialog-thumbs]");
  if (!stage || !thumbs) return;
  stage.innerHTML = `<img src="${escapeHtml(rootAsset(active.src))}" alt="${escapeHtml(active.alt || art.alt || art.title)}" />`;
  const labeled = Boolean(art.illustrationCredit);
  thumbs.classList.toggle("has-labeled-thumbs", labeled);
  if (images.length <= 1) {
    thumbs.style.display = "none";
  } else {
    thumbs.style.display = "";
    thumbs.innerHTML = images
      .map(
        (img, i) =>
          `<button type="button" data-thumb="${i}" aria-pressed="${i === state.activeImageIndex}" aria-label="Show ${escapeHtml(img.caption || `image ${i + 1}`)}">
             <img src="${escapeHtml(rootAsset(img.thumb || img.src))}" alt="" />
             ${labeled ? `<span>${escapeHtml(img.caption || `Image ${i + 1}`)}</span>` : ""}
           </button>`
      )
      .join("");
    $$("[data-thumb]", thumbs).forEach((b) =>
      b.addEventListener("click", () => {
        state.activeImageIndex = Number(b.dataset.thumb);
        renderDialogStage(art);
        thumbs.querySelector(`[data-thumb="${state.activeImageIndex}"]`)?.focus({ preventScroll: true });
      })
    );
  }
}

function buildSeriesNav(art) {
  const series = getArtworkSeries(art);
  if (!series) return "";
  const related = state.artworks
    .filter((item) => getArtworkSeries(item)?.id === series.id && (series.id === "the-eleventh-hour" || item.id !== art.id))
    .sort((a, b) => getArtworkSeries(a).order - getArtworkSeries(b).order);
  if (!related.length) return "";
  return `
    <section class="dialog-series" aria-labelledby="dialog-series-heading">
      <h3 id="dialog-series-heading">${escapeHtml(series.name)}</h3>
      <div class="series-nav">
        ${related
          .map((item) => {
            const itemSeries = getArtworkSeries(item);
            const label = itemSeries.label || (itemSeries.id === "charjon" ? String(itemSeries.order) : String(itemSeries.order).padStart(2, "0"));
            if (item.id === art.id) return `<button type="button" aria-current="true" disabled>${escapeHtml(label)}</button>`;
            return `<button type="button" data-series-art="${escapeHtml(item.id)}" aria-label="Open ${escapeHtml(series.name)} work ${escapeHtml(label)}">${escapeHtml(label)}</button>`;
          })
          .join("")}
      </div>
    </section>
  `;
}

function openArtwork(id, options = {}) {
  const { updateHash = true, opener = null, openedInApp = false, related = false } = options;
  const art = state.artworks.find((a) => a.id === id);
  if (!art) return;
  state.activeArtworkId = id;
  state.activeImageIndex = 0;
  if (updateHash) {
    const parentHash = related && state.modalNavigation?.parentHash ? state.modalNavigation.parentHash : state.activeRoute === "work" ? `/works/${state.activeCategory}` : (window.location.pathname || "/");
    const contextCategory = state.activeRoute === "work" ? state.activeCategory : "all";
    const detailHash = `/works/${contextCategory}/art/${encodeURIComponent(id)}`;
    const replacingDetail = related && Boolean(parseRoute().artworkId);
    const remainsInAppHistory = related ? Boolean(state.modalNavigation?.openedInApp) : true;
    setRouteUrl(detailHash, replacingDetail ? "replaceState" : "pushState", {
      maArtworkOpen: remainsInAppHistory,
      maParentHash: parentHash,
      maOpener: opener?.dataset?.artId || null,
    });
    state.modalNavigation = { openedInApp: remainsInAppHistory, parentHash, opener: opener || state.modalNavigation?.opener || null };
    state.lastRenderedUrl = window.location.href;
  } else {
    state.modalNavigation = {
      openedInApp,
      parentHash: options.parentHash || (openedInApp ? history.state?.maParentHash || (state.activeRoute === "work" ? `/works/${state.activeCategory}` : "/works/all") : "/works/all"),
      opener: null,
    };
  }

  const metaRows = [["Year", art.year], ["Medium", art.medium], ["Dimensions", art.dimensions], ["Technique", art.technique], ["Project", art.project]]
    .filter(([, value]) => value)
    .map(([label, value]) => `<div class="dialog-meta-row"><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`)
    .join("");
  const metadata = metaRows ? `<dl class="dialog-meta">${metaRows}</dl>` : "";
  const rawStatement = typeof art.thesis === "string" ? art.thesis.trim() : "";
  const statement = /^(?:paste exact artist-approved|exact artist-approved short caption pending)/i.test(rawStatement) ? "" : rawStatement;
  const statementBlock = statement ? `<div class="dialog-thesis"><h3>Thesis</h3><p>${escapeHtml(statement)}</p></div>` : "";
  const projectBlock = art.projectContext ? `<div class="dialog-thesis"><h3>Project</h3><p>${escapeHtml(art.projectContext)}</p></div>` : "";
  const credit = art.illustrationCredit;
  const sourceLink = credit?.url?.startsWith("https://") ? `<p><a href="${escapeHtml(credit.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(credit.label || "View original source")}</a></p>` : "";
  const creditBlock = credit?.text ? `<section class="dialog-credit"><h3>Illustration credit</h3><p>${escapeHtml(credit.text)}</p>${sourceLink}</section>` : "";
  $("#dialog-content").innerHTML = `
    <div class="dialog-layout">
      <div class="dialog-gallery">
        <div class="dialog-stage" data-dialog-stage></div>
        <div class="dialog-thumbs" data-dialog-thumbs></div>
      </div>
      <div class="dialog-copy">
        <p class="eyebrow">${escapeHtml(art.collection || "Artwork")}</p>
        <div class="dialog-title-row">
          <h2 id="dialog-title" tabindex="-1">${escapeHtml(art.title)}</h2>
          <div class="dialog-share-wrap">
            <button class="dialog-share-btn" type="button" data-share-art="${escapeHtml(art.id)}" aria-label="Share ${escapeHtml(art.title)}">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7.5 12.5 16.5 7.5M7.5 11.5l9 5M18 8.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5ZM6 14.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5ZM18 20.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5Z"/>
              </svg>
              <span>Share</span>
            </button>
            <span class="share-note" data-share-note role="status" aria-live="polite"></span>
          </div>
        </div>
        ${metadata}
        ${buildSeriesNav(art)}
        ${projectBlock}
        ${statementBlock}
        ${creditBlock}
        ${buildShopBlock(art)}
      </div>
    </div>
  `;
  renderDialogStage(art);
  const dialog = $("#art-dialog");
  $("[data-share-art]")?.addEventListener("click", () => shareArtwork(art));
  $$("[data-series-art]").forEach((button) =>
    button.addEventListener("click", () => openArtwork(button.dataset.seriesArt, { related: true }))
  );
  if (!dialog.open && dialog.showModal) dialog.showModal();
  else if (!dialog.open) dialog.setAttribute("open", "");
  if (related) $("#dialog-title")?.focus({ preventScroll: true });
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const input = document.createElement("textarea");
  input.value = text;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.appendChild(input);
  input.select();
  document.execCommand("copy");
  input.remove();
}

let shareNoteTimer = null;
function setShareNote(message) {
  const note = $("[data-share-note]");
  if (!note) return;
  note.textContent = message;
  if (shareNoteTimer) clearTimeout(shareNoteTimer);
  shareNoteTimer = setTimeout(() => {
    note.textContent = "";
  }, 1800);
}

async function copyArtworkLink(id) {
  try {
    await copyText(artworkUrl(id));
    setShareNote("Link copied");
  } catch {
    setShareNote("Copy failed");
  }
}

async function shareArtwork(art) {
  const url = artworkUrl(art.id);
  const data = {
    title: `${art.title} — Muntaha Rahman`,
    text: `${art.title} by Muntaha Rahman`,
    url,
  };
  try {
    if (navigator.share) {
      await navigator.share(data);
    } else {
      await copyText(url);
      setShareNote("Link copied");
    }
  } catch (err) {
    if (err?.name !== "AbortError") setShareNote("Share canceled");
  }
}

function setupDialog() {
  const dialog = $("#art-dialog");
  const closeDialog = () => {
    const navigation = state.modalNavigation;
    if (navigation?.openedInApp && history.state?.maArtworkOpen) {
      history.back();
      return;
    }
    const parentHash = navigation?.parentHash || "/works/all";
    setRouteUrl(parentHash, "replaceState", { maArtworkOpen: false });
    closeDialogUI();
    showRoute();
    focusGalleryHeading();
  };
  $(".dialog-close")?.addEventListener("click", closeDialog);
  dialog?.addEventListener("cancel", (event) => { event.preventDefault(); closeDialog(); });
  // Click backdrop to close
  dialog?.addEventListener("click", (e) => {
    if (e.target === dialog) {
      closeDialog();
    }
  });
}

/* ---------- Contact form ---------- */
function setupContactForm() {
  const form = $("#contact-form");
  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const subject = `${data.get("type")} — muntaha.art inquiry`;
    const body = `Name: ${data.get("name")}\nEmail: ${data.get("email")}\nInquiry type: ${data.get("type")}\n\n${data.get("message")}`;
    window.location.href = mailtoUrl({ subject, body });
    $("#form-note").textContent = "Opening your email app. If nothing opens, please copy this and send it manually.";
  });
}

/* ---------- Reveal: structured fade + 8px rise (NO rotation, NO float) ---------- */
function applyReveal() {
  const items = $$(".catalog-card, .diary-entry, .about-band > *, .hero-figure");
  if (!("IntersectionObserver" in window)) {
    items.forEach((it) => it.classList.add("reveal", "is-in"));
    return;
  }
  if (!window.__revealObserver) {
    window.__revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          window.__revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  }
  items.forEach((it, i) => {
    if (it.classList.contains("is-in")) return;
    it.classList.add("reveal");
    it.style.setProperty("--reveal-delay", `${(i % 8) * 50}ms`);
    window.__revealObserver.observe(it);
  });
}

/* ---------- Boot ---------- */
async function init() {
  setupNav();
  window.addEventListener("resize", scheduleCatalogLayout, { passive: true });
  setupDialog();
  setupContactForm();
  try {
    const [s, a, j] = await Promise.all([
      loadJson("content/site.json"),
      loadJson("content/artworks.json"),
      loadJson("content/journal.json"),
    ]);
    state.site = s;
    state.artworks = Array.isArray(a) ? a : a.items || [];
    state.journal = Array.isArray(j) ? j : j.items || [];
    state.renderedCategory = null;
    renderWorksLanding();
    setupWorksPreview();
    applySiteContent();
    showRoute();
    state.initialRouteLoad = false;
  } catch (err) {
    document.body.insertAdjacentHTML(
      "afterbegin",
      `<div class="error-box" role="alert"><strong>Unable to load the portfolio.</strong><br>Please refresh the page and try again. If the problem continues, <a href="mailto:muntaharaiba@gmail.com">contact the artist</a>.</div>`
    );
    console.error(err);
  }
}

init();
