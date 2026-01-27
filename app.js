const storage = {
  get(key, fallback) {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },
};

const defaultPeople = [
  { id: crypto.randomUUID(), name: "Daniel", gear: [] },
  { id: crypto.randomUUID(), name: "Stian", gear: [] },
  { id: crypto.randomUUID(), name: "Håvard", gear: [] },
  { id: crypto.randomUUID(), name: "Torgrim", gear: [] },
];

const state = {
  trips: storage.get("trips", []),
  profiles: storage.get("profiles", defaultPeople),
  activeTripId: null,
  activeProfileId: null,
  map: null,
  routeLayer: null,
  profileData: null,
  profileSelection: null,
};

const elements = {
  navButtons: document.querySelectorAll(".nav-button"),
  sections: document.querySelectorAll(".section"),
  tripForm: document.getElementById("trip-form"),
  tripList: document.getElementById("trip-list"),
  tripTitle: document.getElementById("trip-title"),
  tripMeta: document.getElementById("trip-meta"),
  deleteTrip: document.getElementById("delete-trip"),
  tabs: document.querySelectorAll(".tab"),
  tabPanels: document.querySelectorAll(".tab-panel"),
  map: document.getElementById("map"),
  gpxUpload: document.getElementById("gpx-upload"),
  profileCanvas: document.getElementById("profile"),
  snapFlat: document.getElementById("snap-flat"),
  suggestPortages: document.getElementById("suggest-portages"),
  portageStats: document.getElementById("portage-stats"),
  portageList: document.getElementById("portage-list"),
  participantOptions: document.getElementById("participant-options"),
  participantList: document.getElementById("participant-list"),
  packingTabs: document.getElementById("packing-tabs"),
  packingPanel: document.getElementById("packing-panel"),
  weightSummary: document.getElementById("weight-summary"),
  weatherLat: document.getElementById("weather-lat"),
  weatherLon: document.getElementById("weather-lon"),
  fetchWeather: document.getElementById("fetch-weather"),
  weatherOutput: document.getElementById("weather-output"),
  tripNotes: document.getElementById("trip-notes"),
  profileList: document.getElementById("profile-list"),
  addPerson: document.getElementById("add-person"),
  profileTitle: document.getElementById("profile-title"),
  profileEditor: document.getElementById("profile-editor"),
};

function initNavigation() {
  elements.navButtons.forEach((button) => {
    button.addEventListener("click", () => {
      elements.navButtons.forEach((btn) => btn.classList.remove("is-active"));
      button.classList.add("is-active");
      const sectionId = button.dataset.section;
      elements.sections.forEach((section) => {
        section.classList.toggle("is-visible", section.id === sectionId);
      });
    });
  });

  elements.tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      elements.tabs.forEach((btn) => btn.classList.remove("is-active"));
      tab.classList.add("is-active");
      const tabId = tab.dataset.tab;
      elements.tabPanels.forEach((panel) => {
        panel.classList.toggle("is-visible", panel.id === tabId);
      });
    });
  });
}

function saveTrips() {
  storage.set("trips", state.trips);
}

function saveProfiles() {
  storage.set("profiles", state.profiles);
}

function initDatePicker() {
  const dateInput = document.getElementById("date-range");
  flatpickr(dateInput, {
    mode: "range",
    dateFormat: "Y-m-d",
    onChange: (dates) => {
      const daysInput = elements.tripForm.querySelector("input[name='days']");
      const nightsInput = elements.tripForm.querySelector("input[name='nights']");
      if (dates.length === 2) {
        const diff = Math.round((dates[1] - dates[0]) / (1000 * 60 * 60 * 24)) + 1;
        daysInput.value = diff;
        nightsInput.value = Math.max(0, diff - 1);
      }
    },
  });
}

function addTrip(event) {
  event.preventDefault();
  const data = new FormData(elements.tripForm);
  const title = data.get("title");
  const area = data.get("area");
  const dateRange = data.get("dateRange");
  const dates = dateRange.split(" to ");
  const days = Number(data.get("days"));
  const nights = Number(data.get("nights"));

  const trip = {
    id: crypto.randomUUID(),
    title,
    area,
    startDate: dates[0] || "",
    endDate: dates[1] || dates[0] || "",
    days,
    nights,
    participants: [],
    notes: "",
    gpx: null,
    packing: {},
    weather: [],
  };

  state.trips.unshift(trip);
  saveTrips();
  renderTrips();
  selectTrip(trip.id);
  elements.tripForm.reset();
}

function renderTrips() {
  elements.tripList.innerHTML = "";
  if (state.trips.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No trips yet. Create one to begin.";
    elements.tripList.appendChild(empty);
    return;
  }

  state.trips.forEach((trip) => {
    const item = document.createElement("li");
    const info = document.createElement("div");
    info.innerHTML = `<strong>${trip.title}</strong><br /><span class="muted small">${trip.area} · ${trip.days || 0} days</span>`;
    const button = document.createElement("button");
    button.textContent = "Open";
    button.className = "ghost";
    button.addEventListener("click", () => selectTrip(trip.id));
    item.append(info, button);
    elements.tripList.appendChild(item);
  });
}

function selectTrip(id) {
  const trip = state.trips.find((item) => item.id === id);
  if (!trip) return;
  state.activeTripId = id;
  elements.tripTitle.textContent = trip.title;
  elements.tripMeta.textContent = `${trip.area} · ${trip.startDate} → ${trip.endDate} · ${trip.days || 0} days / ${trip.nights || 0} nights`;
  elements.tripNotes.value = trip.notes || "";
  elements.weatherLat.value = trip.weatherLat || "";
  elements.weatherLon.value = trip.weatherLon || "";
  renderParticipants();
  renderPacking();
  renderWeight();
  renderWeather();
  renderMap(trip.gpx);
  renderProfile(trip.gpx);
}

function deleteTrip() {
  if (!state.activeTripId) return;
  state.trips = state.trips.filter((trip) => trip.id !== state.activeTripId);
  saveTrips();
  state.activeTripId = null;
  elements.tripTitle.textContent = "Select a trip";
  elements.tripMeta.textContent = "";
  elements.tripNotes.value = "";
  renderTrips();
  renderParticipants();
  renderPacking();
  renderWeight();
  renderWeather();
  renderMap(null);
  renderProfile(null);
}

function getActiveTrip() {
  return state.trips.find((trip) => trip.id === state.activeTripId);
}

function initMap() {
  state.map = L.map(elements.map).setView([60.1, 8.5], 6);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(state.map);
}

function renderMap(gpxData) {
  if (!state.map) return;
  if (state.routeLayer) {
    state.map.removeLayer(state.routeLayer);
    state.routeLayer = null;
  }
  if (!gpxData || !gpxData.points?.length) return;
  const latlngs = gpxData.points.map((point) => [point.lat, point.lon]);
  state.routeLayer = L.polyline(latlngs, { color: "#38bdf8", weight: 4 }).addTo(state.map);
  state.map.fitBounds(state.routeLayer.getBounds(), { padding: [24, 24] });
}

function handleGpxUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (loadEvent) => {
    const xml = new DOMParser().parseFromString(loadEvent.target.result, "text/xml");
    const points = Array.from(xml.getElementsByTagName("trkpt")).map((node) => {
      return {
        lat: Number(node.getAttribute("lat")),
        lon: Number(node.getAttribute("lon")),
        ele: Number(node.getElementsByTagName("ele")[0]?.textContent || 0),
      };
    });

    const gpx = buildProfile(points);
    const trip = getActiveTrip();
    if (!trip) return;
    trip.gpx = gpx;
    saveTrips();
    renderMap(trip.gpx);
    renderProfile(trip.gpx);
  };
  reader.readAsText(file);
}

function buildProfile(points) {
  if (!points.length) return null;
  const distances = [0];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    distances.push(distances[i - 1] + haversine(prev, curr));
  }
  const smoothed = smooth(points.map((p) => p.ele), 5);
  return { points, distances, elevation: smoothed, selection: null };
}

function smooth(values, windowSize) {
  return values.map((value, index) => {
    const start = Math.max(0, index - windowSize);
    const end = Math.min(values.length, index + windowSize + 1);
    const slice = values.slice(start, end);
    const avg = slice.reduce((sum, item) => sum + item, 0) / slice.length;
    return avg;
  });
}

function haversine(a, b) {
  const toRad = (val) => (val * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function renderProfile(gpxData) {
  const canvas = elements.profileCanvas;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!gpxData || !gpxData.points?.length) {
    elements.portageStats.textContent = "Upload a GPX to see analysis.";
    elements.portageList.innerHTML = "";
    return;
  }

  const { elevation, distances } = gpxData;
  const min = Math.min(...elevation);
  const max = Math.max(...elevation);
  const maxDistance = distances[distances.length - 1] || 1;

  ctx.strokeStyle = "#0f172a";
  ctx.beginPath();
  elevation.forEach((value, index) => {
    const x = (distances[index] / maxDistance) * canvas.width;
    const y = canvas.height - ((value - min) / (max - min || 1)) * (canvas.height - 20) - 10;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  if (gpxData.selection) {
    drawSelection(ctx, canvas, gpxData, min, max);
  }

  attachProfileInteractions(canvas, gpxData);
  updatePortageStats(gpxData);
}

function drawSelection(ctx, canvas, gpxData, min, max) {
  const { selection, distances, elevation } = gpxData;
  if (!selection) return;
  const maxDistance = distances[distances.length - 1] || 1;
  const startX = (distances[selection.start] / maxDistance) * canvas.width;
  const endX = (distances[selection.end] / maxDistance) * canvas.width;
  ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
  ctx.fillRect(startX, 0, endX - startX, canvas.height);
  ctx.strokeStyle = "#38bdf8";
  ctx.beginPath();
  for (let i = selection.start; i <= selection.end; i += 1) {
    const x = (distances[i] / maxDistance) * canvas.width;
    const y = canvas.height - ((elevation[i] - min) / (max - min || 1)) * (canvas.height - 20) - 10;
    if (i === selection.start) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function attachProfileInteractions(canvas, gpxData) {
  if (canvas.dataset.bound) return;
  canvas.dataset.bound = "true";

  let isDragging = false;
  let startIndex = 0;

  const handlePointer = (event) => {
    if (!gpxData.distances?.length) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const ratio = x / rect.width;
    const distance = ratio * (gpxData.distances[gpxData.distances.length - 1] || 1);
    let index = gpxData.distances.findIndex((d) => d >= distance);
    if (index === -1) index = gpxData.distances.length - 1;
    return index;
  };

  canvas.addEventListener("pointerdown", (event) => {
    const index = handlePointer(event);
    if (index === undefined) return;
    isDragging = true;
    startIndex = index;
    gpxData.selection = { start: index, end: index };
    renderProfile(gpxData);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!isDragging) return;
    const index = handlePointer(event);
    if (index === undefined) return;
    gpxData.selection.end = index;
    normalizeSelection(gpxData.selection);
    renderProfile(gpxData);
  });

  canvas.addEventListener("pointerup", () => {
    if (!isDragging) return;
    isDragging = false;
    normalizeSelection(gpxData.selection);
    renderProfile(gpxData);
  });

  canvas.addEventListener("pointerleave", () => {
    if (isDragging) {
      isDragging = false;
      normalizeSelection(gpxData.selection);
      renderProfile(gpxData);
    }
  });
}

function normalizeSelection(selection) {
  if (!selection) return;
  if (selection.start > selection.end) {
    [selection.start, selection.end] = [selection.end, selection.start];
  }
}

function updatePortageStats(gpxData) {
  const stats = elements.portageStats;
  stats.innerHTML = "";
  if (!gpxData || !gpxData.selection) {
    stats.textContent = "Drag on the profile to mark a portage segment.";
    return;
  }
  const segment = gpxData.selection;
  const distance = gpxData.distances[segment.end] - gpxData.distances[segment.start];
  const elevationStart = gpxData.elevation[segment.start];
  const elevationEnd = gpxData.elevation[segment.end];
  const diff = elevationEnd - elevationStart;
  const slopes = [];
  let ascent = 0;
  let descent = 0;
  for (let i = segment.start + 1; i <= segment.end; i += 1) {
    const delta = gpxData.elevation[i] - gpxData.elevation[i - 1];
    const d = gpxData.distances[i] - gpxData.distances[i - 1];
    if (d > 0) slopes.push((delta / (d * 1000)) * 100);
    if (delta > 0) ascent += delta;
    if (delta < 0) descent += Math.abs(delta);
  }
  const avgSlope = slopes.length ? slopes.reduce((sum, s) => sum + s, 0) / slopes.length : 0;
  const maxSlope = slopes.length ? Math.max(...slopes.map((s) => Math.abs(s))) : 0;

  stats.innerHTML = `
    <div><strong>Distance:</strong> ${distance.toFixed(2)} km</div>
    <div><strong>Elevation Δ:</strong> ${diff.toFixed(0)} m</div>
    <div><strong>Total ascent:</strong> ${ascent.toFixed(0)} m</div>
    <div><strong>Total descent:</strong> ${descent.toFixed(0)} m</div>
    <div><strong>Avg slope:</strong> ${avgSlope.toFixed(2)}%</div>
    <div><strong>Max slope:</strong> ${maxSlope.toFixed(2)}%</div>
  `;
}

function snapToFlatSections() {
  const trip = getActiveTrip();
  if (!trip?.gpx) return;
  const { gpx } = trip;
  const slopes = computeSlopes(gpx);
  const flatThreshold = 1.5;
  const flatIndices = slopes.map((s) => Math.abs(s) <= flatThreshold);
  const selection = gpx.selection;
  if (!selection) return;

  const snapStart = findNearestFlat(selection.start, flatIndices, -1);
  const snapEnd = findNearestFlat(selection.end, flatIndices, 1);
  if (snapStart !== null && snapEnd !== null) {
    gpx.selection = { start: snapStart, end: snapEnd };
    saveTrips();
    renderProfile(gpx);
  }
}

function findNearestFlat(index, flatIndices, direction) {
  let i = index;
  while (i >= 0 && i < flatIndices.length) {
    if (flatIndices[i]) return i;
    i += direction;
  }
  return null;
}

function computeSlopes(gpx) {
  const slopes = [];
  for (let i = 1; i < gpx.elevation.length; i += 1) {
    const delta = gpx.elevation[i] - gpx.elevation[i - 1];
    const d = gpx.distances[i] - gpx.distances[i - 1];
    slopes.push(d > 0 ? (delta / (d * 1000)) * 100 : 0);
  }
  return slopes;
}

function suggestPortages() {
  const trip = getActiveTrip();
  if (!trip?.gpx) return;
  const slopes = computeSlopes(trip.gpx);
  const flatThreshold = 1.2;
  const segments = [];
  let start = null;
  slopes.forEach((slope, index) => {
    if (Math.abs(slope) <= flatThreshold) {
      if (start === null) start = index;
    } else if (start !== null) {
      if (index - start > 5) segments.push({ start, end: index });
      start = null;
    }
  });
  if (start !== null) {
    segments.push({ start, end: slopes.length - 1 });
  }

  elements.portageList.innerHTML = "";
  segments.slice(0, 6).forEach((segment, idx) => {
    const distance = trip.gpx.distances[segment.end] - trip.gpx.distances[segment.start];
    const item = document.createElement("li");
    item.innerHTML = `<strong>Suggestion ${idx + 1}</strong> · ${distance.toFixed(2)} km`;
    item.addEventListener("click", () => {
      trip.gpx.selection = { start: segment.start, end: segment.end };
      saveTrips();
      renderProfile(trip.gpx);
    });
    elements.portageList.appendChild(item);
  });
}

function renderParticipants() {
  const trip = getActiveTrip();
  elements.participantOptions.innerHTML = "";
  elements.participantList.innerHTML = "";
  if (!trip) return;

  state.profiles.forEach((person) => {
    const pill = document.createElement("button");
    pill.textContent = person.name;
    pill.className = "pill";
    const isActive = trip.participants.includes(person.id);
    pill.classList.toggle("is-active", isActive);
    pill.addEventListener("click", () => toggleParticipant(person));
    elements.participantOptions.appendChild(pill);
  });

  trip.participants.forEach((personId) => {
    const person = state.profiles.find((item) => item.id === personId);
    if (!person) return;
    const item = document.createElement("li");
    item.textContent = person.name;
    elements.participantList.appendChild(item);
  });
}

function toggleParticipant(person) {
  const trip = getActiveTrip();
  if (!trip) return;
  const exists = trip.participants.includes(person.id);
  if (exists) {
    trip.participants = trip.participants.filter((id) => id !== person.id);
    delete trip.packing[person.id];
  } else {
    trip.participants.push(person.id);
    trip.packing[person.id] = person.gear.map((item) => ({
      ...item,
      packed: false,
    }));
  }
  saveTrips();
  renderParticipants();
  renderPacking();
  renderWeight();
}

function renderPacking() {
  const trip = getActiveTrip();
  elements.packingTabs.innerHTML = "";
  elements.packingPanel.innerHTML = "";
  if (!trip) return;

  trip.participants.forEach((personId, index) => {
    const person = state.profiles.find((item) => item.id === personId);
    if (!person) return;
    const tab = document.createElement("button");
    tab.className = `tab ${index === 0 ? "is-active" : ""}`;
    tab.textContent = person.name;
    tab.addEventListener("click", () => renderPackingPanel(personId));
    elements.packingTabs.appendChild(tab);
  });

  if (trip.participants.length) {
    renderPackingPanel(trip.participants[0]);
  } else {
    elements.packingPanel.innerHTML = "<p class='muted'>Select participants to build packing lists.</p>";
  }
}

function renderPackingPanel(personId) {
  const trip = getActiveTrip();
  const person = state.profiles.find((item) => item.id === personId);
  if (!trip || !person) return;

  const items = trip.packing[personId] || [];
  const panel = document.createElement("div");
  panel.innerHTML = `
    <div class="card inset">
      <div class="trip-header">
        <h3>${person.name}'s pack</h3>
        <button class="ghost" data-action="add">Add item</button>
      </div>
      <table class="table">
        <thead>
          <tr>
            <th>Category</th>
            <th>Item</th>
            <th>Qty</th>
            <th>Weight (g)</th>
            <th>Per-day</th>
            <th>Included</th>
            <th>Packed</th>
            <th></th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>
  `;

  const tbody = panel.querySelector("tbody");
  items.forEach((item, index) => {
    tbody.appendChild(buildGearRow(item, personId, index));
  });

  panel.querySelector("[data-action='add']").addEventListener("click", () => {
    items.push(createGearItem());
    trip.packing[personId] = items;
    saveTrips();
    renderPackingPanel(personId);
    renderWeight();
  });

  elements.packingPanel.innerHTML = "";
  elements.packingPanel.appendChild(panel);
  activateTab(personId);
}

function activateTab(personId) {
  const tabs = elements.packingTabs.querySelectorAll(".tab");
  tabs.forEach((tab) => {
    tab.classList.toggle("is-active", tab.textContent === getPersonName(personId));
  });
}

function getPersonName(id) {
  return state.profiles.find((item) => item.id === id)?.name || "";
}

function buildGearRow(item, personId, index) {
  const template = document.getElementById("gear-row-template");
  const row = template.content.cloneNode(true);
  const tr = row.querySelector("tr");

  tr.querySelectorAll("input").forEach((input) => {
    const field = input.dataset.field;
    if (input.type === "checkbox") {
      input.checked = Boolean(item[field]);
    } else {
      input.value = item[field] ?? "";
    }

    input.addEventListener("change", () => {
      updateGearItem(personId, index, field, input.type === "checkbox" ? input.checked : input.value);
    });
  });

  tr.querySelector("button[data-action='remove']").addEventListener("click", () => {
    const trip = getActiveTrip();
    if (!trip) return;
    trip.packing[personId].splice(index, 1);
    saveTrips();
    renderPackingPanel(personId);
    renderWeight();
  });

  return tr;
}

function updateGearItem(personId, index, field, value) {
  const trip = getActiveTrip();
  if (!trip) return;
  const items = trip.packing[personId] || [];
  if (!items[index]) return;
  items[index][field] = field === "quantity" || field === "weight" ? Number(value) : value;
  saveTrips();
  renderWeight();
}

function createGearItem() {
  return {
    category: "",
    name: "",
    quantity: 1,
    weight: 0,
    perDay: false,
    included: true,
    packed: false,
  };
}

function renderWeight() {
  const trip = getActiveTrip();
  elements.weightSummary.innerHTML = "";
  if (!trip) return;
  if (!trip.weightSettings) trip.weightSettings = {};

  trip.participants.forEach((personId) => {
    const items = trip.packing[personId] || [];
    const days = trip.days || 1;
    const breakdown = {};
    let baseWeight = 0;
    let perDayWeight = 0;

    items.forEach((item) => {
      if (!item.included) return;
      const weight = (Number(item.weight) || 0) * (Number(item.quantity) || 1);
      if (item.perDay) perDayWeight += weight;
      else baseWeight += weight;
      const category = item.category || "Other";
      breakdown[category] = (breakdown[category] || 0) + (item.perDay ? weight * days : weight);
    });

    const settings = trip.weightSettings[personId] || {
      foodPerDay: perDayWeight,
      waterLiters: 2,
    };

    const foodPerDay = Number(settings.foodPerDay) || 0;
    const waterLiters = Number(settings.waterLiters) || 0;
    const totalKg = baseWeight / 1000 + waterLiters + (foodPerDay * days) / 1000;

    const card = document.createElement("div");
    card.className = "weight-card";
    card.innerHTML = `
      <h3>${getPersonName(personId)}</h3>
      <p><strong>Base weight:</strong> ${(baseWeight / 1000).toFixed(2)} kg</p>
      <label class="small">Food per day (g)\n        <input type="number" data-field="foodPerDay" value="${foodPerDay.toFixed(0)}" />\n      </label>
      <label class="small">Water (liters)\n        <input type="number" step="0.1" data-field="waterLiters" value="${waterLiters.toFixed(1)}" />\n      </label>
      <p><strong>Total pack:</strong> ${totalKg.toFixed(2)} kg</p>
      <div class="stats">
        ${Object.entries(breakdown)
          .map(([category, weight]) => `<div>${category}: ${(weight / 1000).toFixed(2)} kg</div>`)
          .join("")}
      </div>
    `;
    card.querySelectorAll("input").forEach((input) => {
      input.addEventListener("change", () => {
        const field = input.dataset.field;
        trip.weightSettings[personId] = {
          ...settings,
          [field]: Number(input.value),
        };
        saveTrips();
        renderWeight();
      });
    });
    elements.weightSummary.appendChild(card);
  });
}

function renderWeather() {
  const trip = getActiveTrip();
  elements.weatherOutput.innerHTML = "";
  if (!trip || !trip.weather || trip.weather.length === 0) {
    elements.weatherOutput.innerHTML = "<p class='muted'>No forecast loaded.</p>";
    return;
  }

  trip.weather.forEach((day) => {
    const item = document.createElement("div");
    item.className = "weight-card";
    item.innerHTML = `
      <strong>${day.date}</strong>
      <div class="muted">${day.summary}</div>
      <div>Min: ${day.minTemp}°C · Max: ${day.maxTemp}°C</div>
      <div>Wind: ${day.wind} m/s · Precip: ${day.precip} mm</div>
    `;
    elements.weatherOutput.appendChild(item);
  });
}

async function fetchWeather() {
  const trip = getActiveTrip();
  if (!trip) return;
  const lat = Number(elements.weatherLat.value);
  const lon = Number(elements.weatherLon.value);
  if (!lat || !lon) return;

  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`;
  const response = await fetch(url, {
    headers: {
      "User-Agent": "PackraftDashboard/1.0 https://example.com",
    },
  });
  const data = await response.json();
  const timeseries = data.properties.timeseries.slice(0, 72);
  const daily = {};

  timeseries.forEach((entry) => {
    const date = entry.time.split("T")[0];
    const details = entry.data.instant.details;
    const summary = entry.data.next_6_hours?.summary?.symbol_code || "";
    const precip = entry.data.next_6_hours?.details?.precipitation_amount || 0;

    if (!daily[date]) {
      daily[date] = {
        temps: [],
        wind: [],
        precip: [],
        summary: summary.replaceAll("_", " "),
      };
    }
    daily[date].temps.push(details.air_temperature);
    daily[date].wind.push(details.wind_speed);
    daily[date].precip.push(precip);
  });

  trip.weather = Object.entries(daily).map(([date, values]) => {
    return {
      date,
      minTemp: Math.min(...values.temps).toFixed(1),
      maxTemp: Math.max(...values.temps).toFixed(1),
      wind: (values.wind.reduce((sum, v) => sum + v, 0) / values.wind.length).toFixed(1),
      precip: values.precip.reduce((sum, v) => sum + v, 0).toFixed(1),
      summary: values.summary,
    };
  });

  trip.weatherLat = lat;
  trip.weatherLon = lon;
  saveTrips();
  renderWeather();
}

function renderProfiles() {
  elements.profileList.innerHTML = "";
  state.profiles.forEach((person) => {
    const card = document.createElement("div");
    card.className = "profile-card";
    card.innerHTML = `<strong>${person.name}</strong>`;
    const actions = document.createElement("div");
    const edit = document.createElement("button");
    edit.className = "ghost";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => selectProfile(person.id));
    const remove = document.createElement("button");
    remove.className = "ghost";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => deleteProfile(person.id));
    actions.append(edit, remove);
    card.appendChild(actions);
    elements.profileList.appendChild(card);
  });
}

function selectProfile(id) {
  const person = state.profiles.find((item) => item.id === id);
  if (!person) return;
  state.activeProfileId = id;
  elements.profileTitle.textContent = person.name;
  elements.profileEditor.innerHTML = buildProfileEditor(person);
  bindProfileEditor(person);
}

function buildProfileEditor(person) {
  return `
    <label>
      Name
      <input type="text" id="profile-name" value="${person.name}" />
    </label>
    <div class="profile-actions">
      <label class="file-input">
        Import CSV/Excel
        <input type="file" id="profile-import" accept=".csv,.txt" />
      </label>
      <button class="ghost" id="profile-export">Export CSV</button>
    </div>
    <table class="table">
      <thead>
        <tr>
          <th>Category</th>
          <th>Item</th>
          <th>Qty</th>
          <th>Weight (g)</th>
          <th>Per-day</th>
          <th>Included</th>
          <th></th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
    <button class="ghost" id="profile-add-item">Add gear item</button>
  `;
}

function bindProfileEditor(person) {
  const nameInput = document.getElementById("profile-name");
  nameInput.addEventListener("input", () => {
    person.name = nameInput.value;
    saveProfiles();
    renderProfiles();
    renderParticipants();
    renderPacking();
    renderWeight();
  });

  const tbody = elements.profileEditor.querySelector("tbody");
  person.gear.forEach((item, index) => {
    tbody.appendChild(buildProfileRow(item, person, index));
  });

  document.getElementById("profile-add-item").addEventListener("click", () => {
    person.gear.push(createProfileItem());
    saveProfiles();
    selectProfile(person.id);
  });

  document.getElementById("profile-export").addEventListener("click", () => {
    exportProfile(person);
  });

  const importInput = document.getElementById("profile-import");
  importInput.addEventListener("change", (event) => importProfile(event, person));
}

function buildProfileRow(item, person, index) {
  const template = document.getElementById("profile-gear-template");
  const row = template.content.cloneNode(true);
  const tr = row.querySelector("tr");

  tr.querySelectorAll("input").forEach((input) => {
    const field = input.dataset.field;
    if (input.type === "checkbox") {
      input.checked = Boolean(item[field]);
    } else {
      input.value = item[field] ?? "";
    }

    input.addEventListener("change", () => {
      item[field] = field === "quantity" || field === "weight" ? Number(input.value) : input.type === "checkbox" ? input.checked : input.value;
      saveProfiles();
    });
  });

  tr.querySelector("button[data-action='remove']").addEventListener("click", () => {
    person.gear.splice(index, 1);
    saveProfiles();
    selectProfile(person.id);
  });

  return tr;
}

function createProfileItem() {
  return {
    category: "",
    name: "",
    quantity: 1,
    weight: 0,
    perDay: false,
    included: true,
  };
}

function addPerson() {
  const name = prompt("Name for new profile?");
  if (!name) return;
  state.profiles.push({ id: crypto.randomUUID(), name, gear: [] });
  saveProfiles();
  renderProfiles();
}

function deleteProfile(id) {
  state.profiles = state.profiles.filter((person) => person.id !== id);
  saveProfiles();
  renderProfiles();
  if (state.activeProfileId === id) {
    elements.profileEditor.innerHTML = "";
    elements.profileTitle.textContent = "Select a profile";
  }
}

function exportProfile(person) {
  const rows = ["Category,Name,Quantity,Weight,PerDay,Included"];
  person.gear.forEach((item) => {
    rows.push(
      [
        item.category,
        item.name,
        item.quantity,
        item.weight,
        item.perDay,
        item.included,
      ].join(",")
    );
  });
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${person.name}-gear.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function importProfile(event, person) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (loadEvent) => {
    const text = loadEvent.target.result;
    const lines = text.trim().split(/\r?\n/).slice(1).filter((line) => line.trim());
    const gear = lines.map((line) => {
      const [category, name, quantity, weight, perDay, included] = line.split(",");
      return {
        category: category || "",
        name: name || "",
        quantity: Number(quantity) || 1,
        weight: Number(weight) || 0,
        perDay: perDay === "true",
        included: included !== "false",
      };
    });
    person.gear = gear;
    saveProfiles();
    selectProfile(person.id);
  };
  reader.readAsText(file);
}

function handleNotes() {
  const trip = getActiveTrip();
  if (!trip) return;
  trip.notes = elements.tripNotes.value;
  saveTrips();
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js");
  }
}

initNavigation();
initDatePicker();
initMap();
renderTrips();
renderProfiles();
registerServiceWorker();

if (state.trips.length) {
  selectTrip(state.trips[0].id);
}

// Event listeners

elements.tripForm.addEventListener("submit", addTrip);
elements.deleteTrip.addEventListener("click", deleteTrip);
elements.gpxUpload.addEventListener("change", handleGpxUpload);
elements.snapFlat.addEventListener("click", snapToFlatSections);
elements.suggestPortages.addEventListener("click", suggestPortages);
elements.fetchWeather.addEventListener("click", fetchWeather);
elements.tripNotes.addEventListener("input", handleNotes);
elements.addPerson.addEventListener("click", addPerson);
