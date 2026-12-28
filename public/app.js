const ZURICH = { lat: 47.3769, lng: 8.5417, label: "Zurich" };

const COUNTRY_META = {
  CH: { flag: "🇨🇭", name: "Switzerland" },
  DE: { flag: "🇩🇪", name: "Germany" },
  AT: { flag: "🇦🇹", name: "Austria" },
  IT: { flag: "🇮🇹", name: "Italy" },
};

const VIBE_LABEL = {
  quiet: "Quiet / Serene",
  balanced: "Balanced Classic",
  family: "Family / Slides",
};

const state = {
  allBaths: [],
  filtered: [],
  selectedId: null,
  origin: { ...ZURICH },
  userPos: null,
  search: "",
  country: "ALL",
  minRating: 0,
  maxPrice: 0,
  features: new Set(),
  vibe: null,
  sort: "rating",
  sheetOpen: false,
};

let map = null;
let markerLayer = null;
let userMarker = null;
const markersById = new Map();

// Haversine distance in km
function distKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function approxDriveTime(km) {
  // Road factor ~1.28x straight-line, avg 72 km/h across Swiss/Alpine roads
  const mins = Math.max(10, Math.round(((km * 1.28) / 72) * 60));
  if (mins < 60) return `~${mins} min drive`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m >= 5 ? `~${h}h ${m}m drive` : `~${h}h drive`;
}

function ratingTier(rating) {
  if (rating === null || rating === undefined) return "tier-na";
  if (rating >= 4.6) return "tier-top";
  if (rating >= 4.4) return "tier-great";
  if (rating >= 4.0) return "tier-good";
  return "tier-mixed";
}

function formatPriceShort(b) {
  if (b.priceChf === null || b.priceChf === undefined) return "Check site";
  if (b.priceLocal) return `~CHF ${b.priceChf}`;
  return `CHF ${b.priceChf}`;
}

function formatPriceDetail(b) {
  if (b.priceChf === null || b.priceChf === undefined) return "Check site";
  if (b.priceLocal) return `~CHF ${b.priceChf} (${b.priceLocal})`;
  return `CHF ${b.priceChf}`;
}

function formatReviews(n) {
  if (!n) return "";
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initMap() {
  map = L.map("map", {
    zoomControl: false,
    minZoom: 6,
    maxZoom: 18,
  }).setView([46.88, 8.35], 8);

  L.control.zoom({ position: "bottomleft" }).addTo(map);

  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(map);

  markerLayer = L.layerGroup().addTo(map);

  map.on("click", () => {
    if (window.innerWidth <= 820 && state.selectedId) {
      closeDetail();
    }
  });
}

function countActiveFilters() {
  let n = 0;
  if (state.search.trim()) n++;
  if (state.country !== "ALL") n++;
  if (state.minRating > 0) n++;
  if (state.maxPrice > 0) n++;
  n += state.features.size;
  if (state.vibe) n++;
  return n;
}

function applyFiltersAndSort() {
  const q = state.search.trim().toLowerCase();

  let list = state.allBaths.filter((b) => {
    if (state.country !== "ALL" && b.country !== state.country) return false;
    if (state.minRating > 0 && (b.rating === null || b.rating < state.minRating)) return false;
    if (state.maxPrice > 0 && (b.priceChf === null || b.priceChf > state.maxPrice)) return false;
    if (state.vibe && b.vibe !== state.vibe) return false;
    for (const f of state.features) {
      if (!b[f]) return false;
    }
    if (q) {
      const hay = `${b.name} ${b.town} ${b.region} ${b.country} ${b.waterType} ${b.worthVisiting} ${(b.highlights || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Compute distance from current origin
  list = list.map((b) => ({
    ...b,
    _distKm: distKm(state.origin.lat, state.origin.lng, b.lat, b.lng),
  }));

  list.sort((a, b) => {
    if (state.sort === "rating") {
      const ra = a.rating ?? -1;
      const rb = b.rating ?? -1;
      if (rb !== ra) return rb - ra;
      return (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
    }
    if (state.sort === "value") {
      const pa = a.priceChf ?? 999;
      const pb = b.priceChf ?? 999;
      if (pa !== pb) return pa - pb;
      return (b.rating ?? -1) - (a.rating ?? -1);
    }
    if (state.sort === "reviews") {
      return (b.reviewCount ?? -1) - (a.reviewCount ?? -1);
    }
    if (state.sort === "distance") {
      return a._distKm - b._distKm;
    }
    return 0;
  });

  state.filtered = list;
  renderMarkers();
  renderList();
  renderStatus();

  // If selected bath was filtered out, clear detail
  if (state.selectedId && !list.some((b) => b.id === state.selectedId)) {
    closeDetail();
  } else if (state.selectedId) {
    renderDetail(list.find((b) => b.id === state.selectedId));
  }
}

function renderMarkers() {
  markerLayer.clearLayers();
  markersById.clear();

  for (const b of state.filtered) {
    const tier = ratingTier(b.rating);
    const label = b.rating !== null ? `${b.rating.toFixed(1)} ★` : (b.priceChf ? `${b.priceChf} Fr` : "Spa");
    const isBorder = b.country !== "CH";
    const isSelected = b.id === state.selectedId;

    const html = `<div class="bath-marker ${tier}${isBorder ? " border-country" : ""}${isSelected ? " selected" : ""}"><span>${label}</span>${isBorder ? `<span class="cc-tag">${b.country}</span>` : ""}</div>`;

    const marker = L.marker([b.lat, b.lng], {
      icon: L.divIcon({
        className: "bath-marker-wrap",
        html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      }),
      zIndexOffset: isSelected ? 1000 : Math.round((b.rating ?? 3.5) * 100),
    });

    const ttHtml = `
      <div class="tt-title">${esc(b.name)}</div>
      <div class="tt-meta">${COUNTRY_META[b.country]?.flag || ""} ${esc(b.town)} (${esc(b.region)}) · ${b.rating !== null ? `${b.rating.toFixed(1)}★` : "Unrated"} · ${formatPriceShort(b)}</div>
      <div class="tt-why">${esc(b.worthVisiting.slice(0, 110))}${b.worthVisiting.length > 110 ? "…" : ""}</div>
    `;
    marker.bindTooltip(ttHtml, {
      direction: "top",
      offset: [0, -14],
      className: "bath-tooltip",
      opacity: 1,
    });

    marker.on("click", (e) => {
      L.DomEvent.stopPropagation(e);
      selectBath(b.id, { pan: true });
    });

    marker.addTo(markerLayer);
    markersById.set(b.id, marker);
  }
}

function renderList() {
  const listEl = document.getElementById("listView");
  const summaryEl = document.getElementById("sheetSummary");

  const chCount = state.filtered.filter((b) => b.country === "CH").length;
  const borderCount = state.filtered.length - chCount;
  summaryEl.textContent =
    state.filtered.length === state.allBaths.length
      ? `${state.filtered.length} thermal baths (${chCount} CH + ${borderCount} border)`
      : `${state.filtered.length} of ${state.allBaths.length} baths shown`;

  if (state.filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <p>No thermal baths match your current filters.</p>
        <button id="emptyResetBtn" class="btn-pill" type="button">Reset filters</button>
      </div>
    `;
    document.getElementById("emptyResetBtn")?.addEventListener("click", resetFilters);
    return;
  }

  listEl.innerHTML = state.filtered
    .map((b) => {
      const tier = ratingTier(b.rating);
      const cc = COUNTRY_META[b.country];
      const active = b.id === state.selectedId ? " active" : "";
      const ratingText = b.rating !== null ? `${b.rating.toFixed(1)} ★` : "New";
      return `
        <button class="bath-card${active}" type="button" data-id="${esc(b.id)}" role="listitem">
          <div>
            <div class="bc-title">${esc(b.name)}</div>
            <div class="bc-sub">${cc?.flag || ""} ${esc(b.town)} · ${esc(b.region)} · ${esc(b.waterTempC)}</div>
          </div>
          <div class="bc-right">
            <span class="rating-pill ${tier}">${ratingText}</span>
            <span class="bc-price">${formatPriceShort(b)}</span>
            <span class="bc-dist">${Math.round(b._distKm)} km</span>
          </div>
          <div class="bc-why">${esc(b.worthVisiting)}</div>
        </button>
      `;
    })
    .join("");

  listEl.querySelectorAll(".bath-card").forEach((el) => {
    el.addEventListener("click", () => selectBath(el.dataset.id, { pan: true }));
  });
}

function renderDetail(b) {
  const detailEl = document.getElementById("detailView");
  const listEl = document.getElementById("listView");
  const sheet = document.getElementById("sheet");
  if (!b) return;

  const tier = ratingTier(b.rating);
  const cc = COUNTRY_META[b.country];
  const reviewsLabel =
    b.rating !== null
      ? b.reviewCount
        ? `${b.reviewCount.toLocaleString("en-US")} Google reviews`
        : "Verified Google rating"
      : "Rating not listed — check official site";

  const tags = [
    ...(b.highlights || []),
    b.outdoorPool ? "Outdoor pool" : null,
    b.mountainView ? "Mountain view" : null,
    b.sauna ? "Sauna" : null,
  ].filter(Boolean);
  const uniqueTags = [...new Set(tags)].slice(0, 5);

  detailEl.innerHTML = `
    <div class="detail-top">
      <button id="backToListBtn" class="back-btn" type="button">← All baths</button>
      <span class="region-badge">${cc?.flag || ""} ${esc(b.region)}</span>
    </div>

    <div class="detail-header">
      <h2>${esc(b.name)}</h2>
      <p class="detail-town">${esc(b.town)}, ${esc(cc?.name || b.country)}</p>
    </div>

    <div class="detail-rating-row">
      <span class="big-rating ${tier}">${b.rating !== null ? `${b.rating.toFixed(1)} ★` : "Unrated"}</span>
      <span class="review-count">${esc(reviewsLabel)}</span>
    </div>

    <div class="worth-box">
      <div class="worth-label">Why visit</div>
      <p>${esc(b.worthVisiting)}</p>
    </div>

    <div class="stat-grid">
      <div class="stat-cell">
        <div class="stat-label">Entry Price</div>
        <div class="stat-value">${esc(formatPriceDetail(b))}</div>
        <div class="stat-sub">${esc(b.priceNote || "")}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-label">Water Temp</div>
        <div class="stat-value">${esc(b.waterTempC)}</div>
        <div class="stat-sub">${b.naturalThermal ? "Natural source" : "Heated wellness"}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-label">Water Type</div>
        <div class="stat-value">${esc(b.waterType)}</div>
        <div class="stat-sub">${b.sauna ? "Sauna available" : "Bath focused"}</div>
      </div>
      <div class="stat-cell">
        <div class="stat-label">Vibe</div>
        <div class="stat-value">${esc(VIBE_LABEL[b.vibe] || b.vibe)}</div>
        <div class="stat-sub">${b.architecture ? "Iconic architecture" : (b.outdoorPool ? "Outdoor & indoor" : "Indoor bath")}</div>
      </div>
    </div>

    <ul class="highlights">
      ${uniqueTags.map((t) => `<li>${esc(t)}</li>`).join("")}
    </ul>

    <div class="drive-bar">
      <span>From ${esc(state.origin.label)}</span>
      <strong>${Math.round(b._distKm)} km · ${approxDriveTime(b._distKm)}</strong>
    </div>

    <div class="detail-actions">
      <a class="cta cta-primary" href="${esc(b.url)}" target="_blank" rel="noopener">Official Website ↗</a>
      <a class="cta cta-secondary" href="${esc(b.mapsUrl)}" target="_blank" rel="noopener">Google Maps ↗</a>
    </div>
  `;

  listEl.classList.add("hidden");
  detailEl.classList.remove("hidden");
  sheet.classList.add("detail-open");
  sheet.classList.add("open");

  document.getElementById("backToListBtn")?.addEventListener("click", closeDetail);
}

function selectBath(id, opts = { pan: false }) {
  state.selectedId = id;
  const bath = state.filtered.find((b) => b.id === id);
  if (!bath) return;
  renderMarkers();
  renderDetail(bath);
  if (opts.pan && map) {
    const targetZoom = Math.max(map.getZoom(), 10);
    map.setView([bath.lat, bath.lng], targetZoom, { animate: true });
  }
}

function closeDetail() {
  state.selectedId = null;
  document.getElementById("detailView").classList.add("hidden");
  document.getElementById("listView").classList.remove("hidden");
  const sheet = document.getElementById("sheet");
  sheet.classList.remove("detail-open");
  if (window.innerWidth <= 820 && !state.sheetOpen) {
    sheet.classList.remove("open");
  }
  renderMarkers();
  renderList();
}

function renderStatus() {
  const n = countActiveFilters();
  const badge = document.getElementById("filterBadge");
  const resetBtn = document.getElementById("resetFiltersBtn");
  const statusEl = document.getElementById("statusText");

  if (n > 0) {
    badge.textContent = String(n);
    badge.classList.remove("hidden");
    resetBtn.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
    resetBtn.classList.add("hidden");
  }

  const chCount = state.filtered.filter((b) => b.country === "CH").length;
  const borderCount = state.filtered.length - chCount;
  statusEl.textContent = `Showing ${state.filtered.length} baths (${chCount} Switzerland · ${borderCount} DE/AT/IT border) · Ratings: Google · EUR converted at 0.94 CHF`;
  document.getElementById("originLabel").textContent = `Distances from ${state.origin.label}`;
}

function resetFilters() {
  state.search = "";
  state.country = "ALL";
  state.minRating = 0;
  state.maxPrice = 0;
  state.features.clear();
  state.vibe = null;

  document.getElementById("searchInput").value = "";
  document.getElementById("clearSearchBtn").classList.add("hidden");

  document.querySelectorAll("[data-country]").forEach((el) => el.classList.toggle("on", el.dataset.country === "ALL"));
  document.querySelectorAll("[data-rating]").forEach((el) => el.classList.toggle("on", el.dataset.rating === "0"));
  document.querySelectorAll("[data-maxprice]").forEach((el) => el.classList.toggle("on", el.dataset.maxprice === "0"));
  document.querySelectorAll("[data-feature], [data-vibe]").forEach((el) => el.classList.remove("on"));

  applyFiltersAndSort();
}

function wireEvents() {
  const searchInput = document.getElementById("searchInput");
  const clearBtn = document.getElementById("clearSearchBtn");
  searchInput.addEventListener("input", () => {
    state.search = searchInput.value;
    clearBtn.classList.toggle("hidden", !state.search);
    applyFiltersAndSort();
  });
  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    state.search = "";
    clearBtn.classList.add("hidden");
    applyFiltersAndSort();
    searchInput.focus();
  });

  document.querySelectorAll("[data-country]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.country = btn.dataset.country;
      document.querySelectorAll("[data-country]").forEach((b) => b.classList.toggle("on", b === btn));
      applyFiltersAndSort();
    });
  });

  document.querySelectorAll("[data-rating]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.minRating = parseFloat(btn.dataset.rating);
      document.querySelectorAll("[data-rating]").forEach((b) => b.classList.toggle("on", b === btn));
      applyFiltersAndSort();
    });
  });

  document.querySelectorAll("[data-maxprice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.maxPrice = parseInt(btn.dataset.maxprice, 10);
      document.querySelectorAll("[data-maxprice]").forEach((b) => b.classList.toggle("on", b === btn));
      applyFiltersAndSort();
    });
  });

  document.querySelectorAll("[data-feature]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.feature;
      if (state.features.has(f)) {
        state.features.delete(f);
        btn.classList.remove("on");
      } else {
        state.features.add(f);
        btn.classList.add("on");
      }
      applyFiltersAndSort();
    });
  });

  document.querySelectorAll("[data-vibe]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = btn.dataset.vibe;
      if (state.vibe === v) {
        state.vibe = null;
        btn.classList.remove("on");
      } else {
        state.vibe = v;
        document.querySelectorAll("[data-vibe]").forEach((b) => b.classList.toggle("on", b === btn));
      }
      applyFiltersAndSort();
    });
  });

  document.getElementById("resetFiltersBtn").addEventListener("click", resetFilters);

  document.getElementById("sortSelect").addEventListener("change", (e) => {
    state.sort = e.target.value;
    applyFiltersAndSort();
  });

  document.getElementById("sheetToggleBtn").addEventListener("click", () => {
    if (window.innerWidth > 820) return;
    const sheet = document.getElementById("sheet");
    if (state.selectedId) {
      closeDetail();
      return;
    }
    state.sheetOpen = !state.sheetOpen;
    sheet.classList.toggle("open", state.sheetOpen);
  });

  const mobileFilterBtn = document.getElementById("mobileFilterBtn");
  const filterBar = document.getElementById("filterBar");
  mobileFilterBtn.addEventListener("click", () => {
    const open = filterBar.classList.toggle("mobile-open");
    mobileFilterBtn.setAttribute("aria-expanded", String(open));
    setTimeout(() => map?.invalidateSize(), 60);
  });

  const locateBtn = document.getElementById("locateBtn");
  locateBtn.addEventListener("click", () => {
    if (!navigator.geolocation) return;
    locateBtn.textContent = "Locating…";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        state.userPos = { lat, lng };
        state.origin = { lat, lng, label: "your location" };
        state.sort = "distance";
        document.getElementById("sortSelect").value = "distance";
        locateBtn.innerHTML = '<span aria-hidden="true">◎</span> Near me';
        locateBtn.classList.add("on");
        if (userMarker) userMarker.remove();
        userMarker = L.circleMarker([lat, lng], {
          radius: 8,
          color: "#0e252a",
          fillColor: "#38bdf8",
          fillOpacity: 1,
          weight: 2.5,
        }).addTo(map);
        map.setView([lat, lng], 10);
        applyFiltersAndSort();
      },
      () => {
        locateBtn.innerHTML = '<span aria-hidden="true">◎</span> Near me';
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  });
}

async function boot() {
  initMap();
  wireEvents();
  try {
    const resp = await fetch("/data/baths.json");
    const json = await resp.json();
    state.allBaths = json.baths || [];
    applyFiltersAndSort();
  } catch (err) {
    document.getElementById("sheetSummary").textContent = "Failed to load baths data.";
    console.error(err);
  }
}

boot();
