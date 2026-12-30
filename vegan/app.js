const DIET_ORDER = ["vegan", "plant", "friendly"];

const state = {
  data: null,
  query: "",
  diet: "all",
  category: "all",
  area: "all",
  activeId: null,
};

let map;
let markerLayer;
const markersBySpot = new Map();
let lastBounds = [];

const els = {
  verified: document.getElementById("verified"),
  search: document.getElementById("search"),
  dietChips: document.getElementById("diet-chips"),
  categoryChips: document.getElementById("category-chips"),
  areaChips: document.getElementById("area-chips"),
  picks: document.getElementById("picks"),
  pickRow: document.getElementById("pick-row"),
  results: document.getElementById("results"),
  resultCount: document.getElementById("result-count"),
  closedList: document.getElementById("closed-list"),
  sourceLine: document.getElementById("source-line"),
  mapToggle: document.getElementById("map-toggle"),
  mapPanel: document.getElementById("map-panel"),
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function excerpt(text, max = 150) {
  if (!text) return "";
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 80 ? lastSpace : max).trim()}…`;
}

// Omitting origin makes Google Maps start from the user's current location.
function directionsUrl(spot, location) {
  const destination = location
    ? `${spot.name} ${location.address}, ${location.city || "Omaha"}, NE`
    : `${spot.name} Omaha NE`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

function directionsLinks(spot) {
  const locations = spot.locations || [];
  if (locations.length <= 1) {
    return `<a href="${escapeHtml(directionsUrl(spot, locations[0]))}" rel="noopener noreferrer">Directions</a>`;
  }
  const links = locations
    .map((location) => `<a href="${escapeHtml(directionsUrl(spot, location))}" rel="noopener noreferrer">${escapeHtml(location.label || location.address)}</a>`)
    .join("");
  return `<span class="directions-group"><span>Directions to</span>${links}</span>`;
}

function matchesQuery(spot, query) {
  if (!query) return true;
  const haystack = [
    spot.name,
    spot.detail,
    spot.neighborhood,
    spot.area,
    spot.category,
    spot.style,
    spot.locationSummary,
    spot.dietLabel,
    spot.address,
    ...(spot.locations || []).flatMap((loc) => [loc.label, loc.address]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function visibleSpots() {
  return state.data.spots.filter((spot) => {
    if (state.diet !== "all" && spot.diet !== state.diet) return false;
    if (state.category !== "all" && spot.category !== state.category) return false;
    if (state.area !== "all" && spot.area !== state.area) return false;
    return matchesQuery(spot, state.query);
  });
}

function chipButton(label, value, current, group) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chip";
  button.textContent = label;
  button.dataset.group = group;
  button.dataset.value = value;
  button.setAttribute("aria-pressed", String(current === value));
  return button;
}

function renderChips() {
  const { metadata } = state.data;
  const { dietLabels } = metadata;
  els.dietChips.replaceChildren(
    chipButton("All", "all", state.diet, "diet"),
    ...DIET_ORDER.map((key) => chipButton(dietLabels[key], key, state.diet, "diet"))
  );
  els.categoryChips.replaceChildren(
    chipButton("All", "all", state.category, "category"),
    ...metadata.categories.map((label) => chipButton(label, label, state.category, "category"))
  );
  els.areaChips.replaceChildren(
    chipButton("All", "all", state.area, "area"),
    ...metadata.areas.map((label) => chipButton(label, label, state.area, "area"))
  );
}

function renderPicks() {
  const picks = state.data.spots.filter((spot) => spot.topPick);
  els.pickRow.replaceChildren(
    ...picks.map((spot) => {
      const link = document.createElement("a");
      link.className = "pick";
      link.href = `#spot-${spot.id}`;
      link.innerHTML = `<strong>${escapeHtml(spot.name)}</strong><span>${escapeHtml(spot.topPick)}</span>`;
      link.addEventListener("click", () => {
        state.activeId = spot.id;
      });
      return link;
    })
  );
  els.picks.hidden = picks.length === 0;
}

function renderClosed() {
  els.closedList.replaceChildren(
    ...state.data.closedSpots.map((spot) => {
      const item = document.createElement("li");
      item.innerHTML = `<strong>${escapeHtml(spot.name)}</strong> · ${escapeHtml(spot.area)}. ${escapeHtml(spot.note)}`;
      return item;
    })
  );
}

function renderSources() {
  const { metadata } = state.data;
  const verified = new Date(`${metadata.verifiedAsOf}T12:00:00`);
  const verifiedLabel = verified.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  els.verified.textContent = `${metadata.totalOpenSpots} open spots, verified as of ${verifiedLabel}.`;
  const links = metadata.sources.map((source) => `<a href="${escapeHtml(source.url)}">${escapeHtml(source.name)}</a>`);
  const sources = links.length > 1 ? `${links.slice(0, -1).join(", ")} and ${links.at(-1)}` : links.join("");
  els.sourceLine.innerHTML = `Started from ${sources}, then checked against current menus.`;
}

function noteHtml(spot) {
  const short = excerpt(spot.detail);
  const noteId = `note-${escapeHtml(spot.id)}`;
  const note = `<p class="note" id="${noteId}">${escapeHtml(short)}</p>`;
  if (short === spot.detail) return note;
  return `${note}<button type="button" class="note-toggle" aria-expanded="false" aria-controls="${noteId}">Full note</button>`;
}

function setNoteExpanded(card, expanded) {
  const toggle = card.querySelector(".note-toggle");
  if (!toggle) return;
  const spot = state.data.spots.find((item) => item.id === card.dataset.id);
  card.querySelector(".note").textContent = expanded ? spot.detail : excerpt(spot.detail);
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.textContent = expanded ? "Show less" : "Full note";
}

function cardHtml(spot) {
  return `
    <article class="card${state.activeId === spot.id ? " is-active" : ""}" id="spot-${escapeHtml(spot.id)}" data-id="${escapeHtml(spot.id)}">
      <div class="card-top">
        <h3><button type="button" data-focus="${escapeHtml(spot.id)}">${escapeHtml(spot.name)}</button></h3>
        <span class="badge ${escapeHtml(spot.diet)}">${escapeHtml(spot.dietLabel)}</span>
      </div>
      <p class="meta">${escapeHtml(spot.category)} · ${spot.area === "Lincoln" && !spot.locationSummary.includes("Lincoln") ? "Lincoln · " : ""}${escapeHtml(spot.locationSummary)}</p>
      ${spot.topPick ? `<p class="pick-note">${escapeHtml(spot.topPick)}</p>` : ""}
      ${noteHtml(spot)}
      <div class="card-actions">
        <a href="${escapeHtml(spot.url)}" rel="noopener noreferrer">Website</a>
        ${directionsLinks(spot)}
      </div>
    </article>
  `;
}

function renderResults() {
  const spots = visibleSpots();
  const total = state.data.spots.length;
  els.resultCount.textContent =
    spots.length === total ? `${total} spots` : `${spots.length} of ${total} spots`;

  if (!spots.length) {
    els.results.innerHTML = `<p class="empty">No matches. Try a broader search or clear a filter.</p>`;
  } else {
    els.results.innerHTML = spots.map(cardHtml).join("");
  }
  renderMap(spots);
}

function pinIcon(diet) {
  return L.divIcon({
    className: "",
    html: `<div class="pin ${diet}"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 16],
    popupAnchor: [0, -14],
  });
}

function ensureMap() {
  if (map) return;
  map = L.map("map", { scrollWheelZoom: false });
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);
  map.setView([41.2565, -95.9345], 12);
}

function refreshMapView() {
  if (!map) return;
  map.invalidateSize();
  if (lastBounds.length) {
    map.fitBounds(lastBounds, { padding: [28, 28], maxZoom: 14 });
  } else {
    map.setView([41.2565, -95.9345], 12);
  }
}

function renderMap(spots) {
  ensureMap();
  markerLayer.clearLayers();
  markersBySpot.clear();
  const bounds = [];

  spots.forEach((spot) => {
    const markers = [];
    (spot.locations || []).forEach((location) => {
      if (typeof location.lat !== "number" || typeof location.lng !== "number") return;
      const marker = L.marker([location.lat, location.lng], { icon: pinIcon(spot.diet) });
      marker.bindPopup(
        `<strong>${escapeHtml(spot.name)}</strong><br>${location.label ? `${escapeHtml(location.label)} · ` : ""}${escapeHtml(location.address)}<br><a href="${escapeHtml(directionsUrl(spot, location))}" rel="noopener noreferrer">Directions</a>`
      );
      marker.on("click", () => focusSpot(spot.id, false));
      marker.addTo(markerLayer);
      markers.push(marker);
      bounds.push([location.lat, location.lng]);
    });
    markersBySpot.set(spot.id, markers);
  });

  lastBounds = bounds;
  requestAnimationFrame(() => refreshMapView());
}

function focusSpot(id, panMap) {
  state.activeId = id;
  document.querySelectorAll(".card").forEach((card) => {
    card.classList.toggle("is-active", card.dataset.id === id);
  });
  const card = document.getElementById(`spot-${id}`);
  if (card) {
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    setNoteExpanded(card, true);
  }
  if (panMap) {
    const markers = markersBySpot.get(id) || [];
    if (markers.length === 1) {
      map.setView(markers[0].getLatLng(), Math.max(map.getZoom(), 14));
      markers[0].openPopup();
    } else if (markers.length > 1) {
      const group = L.featureGroup(markers);
      map.fitBounds(group.getBounds(), { padding: [36, 36], maxZoom: 14 });
      markers[0].openPopup();
    }
  }
}

function applyFilters() {
  renderChips();
  renderResults();
}

function readFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const query = (params.get("q") || "").trim();
  const diet = params.get("diet");
  const category = params.get("category");
  const area = params.get("area");
  const { metadata } = state.data;

  els.search.value = query;
  state.query = query.toLowerCase();

  if (diet && (diet === "all" || DIET_ORDER.includes(diet))) {
    state.diet = diet;
  }
  if (category && (category === "all" || metadata.categories.includes(category))) {
    state.category = category;
  }
  if (area && (area === "all" || metadata.areas.includes(area))) {
    state.area = area;
  }

  return Boolean(query || (diet && diet !== "all") || (category && category !== "all") || (area && area !== "all"));
}

function onChipClick(event) {
  const button = event.target.closest(".chip");
  if (!button) return;
  state[button.dataset.group] = button.dataset.value;
  applyFilters();
}

async function init() {
  const response = await fetch("spots.json?v=8");
  if (!response.ok) throw new Error("Could not load spots.json");
  state.data = await response.json();

  const openedWithFilters = readFiltersFromUrl();
  renderSources();
  renderPicks();
  renderClosed();
  applyFilters();
  if (openedWithFilters) {
    document.querySelector(".controls")?.scrollIntoView({ block: "start" });
  }

  els.search.addEventListener("input", () => {
    state.query = els.search.value.trim().toLowerCase();
    renderResults();
  });
  els.dietChips.addEventListener("click", onChipClick);
  els.categoryChips.addEventListener("click", onChipClick);
  els.areaChips.addEventListener("click", onChipClick);

  els.results.addEventListener("click", (event) => {
    const focus = event.target.closest("[data-focus]");
    const card = event.target.closest(".card");
    if (focus) {
      focusSpot(focus.dataset.focus, true);
      return;
    }
    const toggle = event.target.closest(".note-toggle");
    if (toggle) {
      setNoteExpanded(card, toggle.getAttribute("aria-expanded") !== "true");
      return;
    }
    const readingExpandedNote = event.target.closest(".note") && card.querySelector('.note-toggle[aria-expanded="true"]');
    if (card && !event.target.closest("a") && !readingExpandedNote) {
      focusSpot(card.dataset.id, true);
    }
  });

  els.mapToggle.addEventListener("click", () => {
    const open = els.mapPanel.classList.toggle("is-open");
    els.mapToggle.setAttribute("aria-expanded", String(open));
    els.mapToggle.textContent = open ? "Hide map" : "Show map";
    if (open) requestAnimationFrame(() => refreshMapView());
  });
}

init().catch((error) => {
  els.verified.textContent = "The spot list could not be loaded.";
  els.results.innerHTML = `<p class="empty">${error.message}</p>`;
});
