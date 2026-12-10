import "leaflet/dist/leaflet.css";
import "./style.css";
import L from "leaflet";
import { PLACES, ZONES, type Place, type Zone } from "./data";

type Tab = "accueil" | "carte" | "lieux";
/** Filtre de la carte : une zone, toutes, ou « nord » (Médine + route de Badr, depuis l'accueil) */
type Filter = "all" | "nord" | Zone;

const BASE = import.meta.env.BASE_URL;
const VISITS_KEY = "ziyarat-visites";
const INSTALL_KEY = "ziyarat-install-vu";
const TOTAL = PLACES.length;
const VERSION = "Version 8 · 10 déc.";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

// ------------------------------------------------------------ Icônes (traits)
const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  list: '<path d="M4 5h16M4 12h16M4 19h10"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  check: '<path d="M5 12l4 4L19 6"/>',
  checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  go: '<path d="M3 11l18-8-8 18-2-8z"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  locate: '<path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
};
const ico = (k: keyof typeof ICON) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

// ------------------------------------------------------------ État
let visited: Record<string, 1> = {};
try {
  visited = JSON.parse(localStorage.getItem(VISITS_KEY) || "{}");
} catch {}
const saveVisits = () => {
  try {
    localStorage.setItem(VISITS_KEY, JSON.stringify(visited));
  } catch {}
};

let tab: Tab = "accueil";
let filter: Filter = "all";
let mapQuery = "";
let listQuery = "";
let selected: string | null = null;
let current: Place | null = null;
let ficheTab: "histoire" | "acces" = "histoire";
let me: { lat: number; lon: number } | null = null;
let watchId: number | null = null;
let mapReady = false;

const num = (p: Place) => PLACES.indexOf(p) + 1;
const has = (p: Place, q: string) => !q || (p.n + " " + p.area + " " + p.st.join(" ")).toLowerCase().includes(q);
const inFilter = (p: Place) => filter === "all" || (filter === "nord" ? p.zone !== "mecque" : p.zone === filter);
const filterTitle = () => (filter === "all" ? "Tous les lieux" : filter === "nord" ? "Médine et route de Badr" : ZONES[filter]);
const zoneLabel = (z: Zone) => ZONES[z];

const NO_PHOTO = `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="300" fill="#2b3a4a"/><circle cx="310" cy="70" r="26" fill="#efe4cf" opacity=".9"/><circle cx="321" cy="62" r="24" fill="#2b3a4a"/><path d="M0 300 L0 210 L70 160 L120 185 L190 95 L260 170 L310 140 L400 205 L400 300Z" fill="#1d2833"/><path d="M190 95 L215 125 L200 128 L230 165 L190 150Z" fill="#33475a"/><ellipse cx="200" cy="168" rx="16" ry="10" fill="#0e151c"/><text x="200" y="262" text-anchor="middle" fill="#efe4cf" opacity=".85" font-family="Inter,sans-serif" font-size="16">Pas encore de photo</text></svg>`;
const pic = (p: Place, lazy = true) =>
  p.img ? `<img src="${BASE}${p.img}" alt="${esc(p.cap || p.n)}"${lazy ? ' loading="lazy"' : ""}>` : NO_PHOTO;

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const dist = (p: Place) => {
  if (!me) return "";
  const d = km(me, p);
  return d < 1 ? `à ${Math.round(d * 1000)} m` : `à ${d < 10 ? d.toFixed(1).replace(".", ",") : Math.round(d)} km`;
};
const subLine = (p: Place) => {
  const parts = [zoneLabel(p.zone)];
  const d = dist(p);
  if (d) parts.push(d);
  return esc(parts.join(" · ")) + (visited[p.id] ? ' · <span class="ok">visité</span>' : "");
};

let toastTimer = 0;
function toast(t: string) {
  const e = $("#toast");
  e.textContent = t;
  e.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => e.classList.remove("on"), 2200);
}

// ------------------------------------------------------------ Squelette
const zonePhoto = (id: string) => BASE + PLACES.find((p) => p.id === id)!.img;
const nordCount = PLACES.filter((p) => p.zone !== "mecque").length;
const mecqueCount = PLACES.filter((p) => p.zone === "mecque").length;

$("#app").innerHTML = `
<section class="view" id="view-accueil" aria-label="Accueil">
  <div class="hero">
    <img src="${zonePhoto("hira")}" alt="Vue de La Mecque depuis la grotte Hira">
    <div class="hero-top"><span class="pill-dark">Guide de ziyarat</span><button class="round" id="homeSearch" aria-label="Rechercher un lieu">${ico("search")}</button></div>
    <div class="hero-txt"><h1>Médine &amp; La Mecque</h1><p>${TOTAL} lieux, leur histoire et le chemin pour y aller</p></div>
  </div>
  <div class="sec"><div class="progress">
    <div class="ic">${ico("check")}</div>
    <div style="flex:1"><div class="row"><span>Votre parcours</span><b id="progN"></b></div><div class="track"><i id="progBar"></i></div></div>
  </div></div>
  <div class="sec" id="installSec" hidden></div>
  <div class="sec">
    <div class="sec-h"><h2>Zones</h2></div>
    <div class="zones">
      <button class="zone" data-zone="nord"><img src="${zonePhoto("hamza")}" alt=""><span><b>Médine</b><small>${nordCount} lieux · route de Badr</small></span></button>
      <button class="zone" data-zone="mecque"><img src="${zonePhoto("houdaybiyyah")}" alt=""><span><b>La Mecque</b><small>${mecqueCount} lieux</small></span></button>
    </div>
  </div>
  <div class="sec">
    <div class="sec-h"><h2 id="nextT"></h2><a href="#lieux">Voir les ${TOTAL} lieux</a></div>
    <div id="nextList"></div>
  </div>
  <p class="version">${VERSION}</p>
</section>

<section class="view" id="view-carte" aria-label="Carte" hidden>
  <div id="map"></div>
  <div class="map-top">
    <label class="search">${ico("search")}<input id="mapQ" type="search" placeholder="Chercher un lieu" aria-label="Chercher un lieu sur la carte"></label>
    <div class="chips" role="group" aria-label="Zone">
      <button class="chip" data-f="all">Tous</button>
      ${(Object.keys(ZONES) as Zone[]).map((z) => `<button class="chip" data-f="${z}">${ZONES[z]}</button>`).join("")}
    </div>
  </div>
  <div class="map-alert" id="mapAlert" hidden></div>
  <button class="locate" id="locBtn" aria-label="Me localiser" aria-pressed="false">${ico("locate")}</button>
  <div class="sheet">
    <div class="grip"></div>
    <div class="sheet-h"><h2 id="sheetT"></h2><span id="sheetN"></span></div>
    <div class="cards" id="cards"></div>
  </div>
</section>

<section class="view" id="view-lieux" aria-label="Lieux" hidden>
  <div class="list-head">
    <h1>Les ${TOTAL} lieux</h1>
    <label class="search">${ico("search")}<input id="listQ" type="search" placeholder="Chercher un lieu, un nom…" aria-label="Chercher un lieu"></label>
  </div>
  <div class="sec" id="lieuxList" style="padding-top:0"></div>
</section>

<nav class="tabs" aria-label="Navigation">
  <a href="#accueil" data-tab="accueil">${ico("home")}Accueil</a>
  <a href="#carte" data-tab="carte">${ico("map")}Carte</a>
  <a href="#lieux" data-tab="lieux">${ico("list")}Lieux</a>
</nav>

<article class="fiche" id="fiche" role="dialog" aria-modal="true" aria-labelledby="fTitle">
  <div class="f-photo" id="fPhoto"></div>
  <div class="f-body">
    <div class="f-tags"><span class="tag" id="fZone"></span><small id="fNum"></small></div>
    <div class="f-title"><h1 id="fTitle"></h1><span class="ar" id="fAr" lang="ar" dir="rtl"></span></div>
    <div class="f-meta" id="fMeta"></div>
    <div class="f-acts">
      <a class="go" id="fGo" target="_blank" rel="noopener">${ico("go")}Y aller</a>
      <button class="visit" id="fVisit" aria-pressed="false">${ico("checkc")}<span>Visité</span></button>
    </div>
    <div class="seg" role="tablist" aria-label="Contenu">
      <button role="tab" id="segH" aria-selected="true">Histoire</button>
      <button role="tab" id="segA" aria-selected="false">Accès et GPS</button>
    </div>
    <div class="story" id="fStory" role="tabpanel"></div>
    <div class="acces" id="fAcces" role="tabpanel" hidden></div>
    <div class="f-nav"><button id="fPrev"></button><button id="fNext"></button></div>
  </div>
</article>
<div id="toast" role="status"></div>
`;

// ------------------------------------------------------------ Lignes de lieux (accueil + liste)
const rowHtml = (p: Place) => `
  <button class="row-lieu${visited[p.id] ? " vis" : ""}" data-open="${p.id}">
    <span class="thumb">${pic(p)}<span class="n">${num(p)}</span></span>
    <span class="t"><b>${esc(p.n)}</b><small>${subLine(p)}</small></span>
    <span class="ar" lang="ar">${p.ar}</span>
    ${ico("chev")}
  </button>`;

function renderHome() {
  const n = PLACES.filter((p) => visited[p.id]).length;
  $("#progN").textContent = `${n} / ${TOTAL}`;
  $("#progBar").style.width = `${(n / TOTAL) * 100}%`;
  let picks: Place[];
  if (me) {
    $("#nextT").textContent = "Le plus proche";
    picks = [...PLACES].sort((a, b) => km(me!, a) - km(me!, b)).slice(0, 2);
  } else {
    const todo = PLACES.filter((p) => !visited[p.id]);
    $("#nextT").textContent = todo.length ? "À voir ensuite" : "Parcours terminé";
    picks = (todo.length ? todo : PLACES).slice(0, 2);
  }
  $("#nextList").innerHTML = picks.map(rowHtml).join("");
}

function renderList() {
  const groups: { t: string; items: Place[] }[] = [
    { t: "Médine", items: PLACES.filter((p) => p.zone === "medine") },
    { t: "Route de Badr", items: PLACES.filter((p) => p.zone === "badr") },
    { t: "La Mecque", items: PLACES.filter((p) => p.zone === "mecque") },
  ].map((g) => ({ ...g, items: g.items.filter((p) => has(p, listQuery)) }));
  const html = groups
    .filter((g) => g.items.length)
    .map((g) => `<div class="group-t">${g.t}</div>${g.items.map(rowHtml).join("")}`)
    .join("");
  $("#lieuxList").innerHTML = html || `<div class="empty">Aucun lieu ne correspond à « ${esc(listQuery)} ».</div>`;
}

// ------------------------------------------------------------ Carte
const map = L.map("map", { zoomControl: false, attributionControl: false });
L.control.attribution({ position: "topright", prefix: false }).addTo(map);
// Fonds de carte sans clé d'API (CARTO et Esri en demandent une maintenant).
// Si le premier ne charge pas sur le téléphone, on bascule tout seul sur le suivant.
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const BASEMAPS: { url: string; opt: L.TileLayerOptions }[] = [
  { url: "https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png", opt: { subdomains: "abc", maxZoom: 19, attribution: OSM_ATTR + " France" } },
  { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", opt: { maxZoom: 19, attribution: OSM_ATTR } },
  { url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", opt: { subdomains: "abc", maxZoom: 17, attribution: OSM_ATTR + ", OpenTopoMap" } },
];
/** Met de côté les morceaux de carte affichés, pour les revoir sans réseau (le service worker les sert hors ligne) */
const TILE_CACHE = "ziyarat-tuiles-v4";
const tileQueue: string[] = [];
let tileBusy = false, tilesKept = 0;
function keepTile(url: string) {
  if (!("caches" in window) || !url.startsWith("https://")) return;
  tileQueue.push(url);
  if (tileBusy) return;
  tileBusy = true;
  (async () => {
    try {
      const cache = await caches.open(TILE_CACHE);
      while (tileQueue.length) {
        const u = tileQueue.shift()!;
        if (await cache.match(u)) continue;
        try {
          cache.put(u, await fetch(u, { mode: "no-cors" }));
          if (++tilesKept % 200 === 0) navigator.serviceWorker?.controller?.postMessage("trim-tiles");
        } catch {}
      }
    } catch {}
    tileBusy = false;
  })();
}
let baseIdx = 0;
let anyTile = false;
let baseLayer: L.TileLayer | null = null;
function useBasemap(i: number) {
  baseIdx = i;
  if (baseLayer) map.removeLayer(baseLayer);
  let fails = 0; // erreurs d'affilée
  const layer = L.tileLayer(BASEMAPS[i].url, BASEMAPS[i].opt).addTo(map);
  layer.on("tileload", (e: L.TileEvent) => {
    fails = 0;
    anyTile = true;
    $("#mapAlert").hidden = true;
    keepTile((e.tile as HTMLImageElement).src);
  });
  layer.on("tileerror", () => {
    fails++;
    // Le serveur ne répond plus (en panne ou il nous bloque) : on passe au suivant, et on boucle
    if (fails >= 6 && navigator.onLine && baseIdx === i) useBasemap((i + 1) % BASEMAPS.length);
  });
  baseLayer = layer;
}
useBasemap(0);

const markers = new Map<string, L.Marker>();
function pinIcon(p: Place) {
  const cls = ["pin", visited[p.id] ? "vis" : "", selected === p.id ? "sel" : "", inFilter(p) && has(p, mapQuery) ? "" : "dim"].join(" ");
  const w = 34 + 12 + p.n.length * 8;
  return L.divIcon({
    html: `<div class="${cls}"><b>${num(p)}</b><span>${esc(p.n)}</span></div>`,
    className: "",
    iconSize: [w, 34],
    iconAnchor: [17 - (p.dx || 0), 17 - (p.dy || 0)],
  });
}
for (const p of PLACES) {
  const m = L.marker([p.lat, p.lon], { icon: pinIcon(p), title: p.n, keyboard: true }).addTo(map);
  m.on("click", () => selectPlace(p.id, true));
  markers.set(p.id, m);
}
const refreshPins = () =>
  PLACES.forEach((p) => {
    const m = markers.get(p.id)!;
    m.setIcon(pinIcon(p));
    m.setZIndexOffset(selected === p.id ? 1000 : 0);
  });

/** Marge du bas = hauteur du panneau, pour que les points ne passent pas dessous */
function fitFilter(animate = true) {
  const pts = PLACES.filter(inFilter).map((p) => L.latLng(p.lat, p.lon));
  if (filter === "medine") pts.push(L.latLng(24.4672, 39.6112)); // Mosquée du Prophète, pour se repérer
  map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [40, 150], paddingBottomRight: [40, 270], maxZoom: 15, animate });
}

function renderSheet() {
  const list = PLACES.filter((p) => inFilter(p) && has(p, mapQuery));
  $("#sheetT").textContent = filterTitle();
  $("#sheetN").textContent = `${list.length} ${list.length > 1 ? "lieux" : "lieu"}`;
  $("#cards").innerHTML = list.length
    ? list
        .map(
          (p) => `<button class="mcard${selected === p.id ? " sel" : ""}${visited[p.id] ? " vis" : ""}" data-card="${p.id}">
        <div class="ph">${pic(p)}</div>
        <div class="nm"><i>${num(p)}</i><b>${esc(p.n)}</b></div>
        <small>${subLine(p)}</small></button>`
        )
        .join("")
    : `<div class="empty" style="padding:20px 0;width:100%">Aucun lieu trouvé.</div>`;
  document.querySelectorAll<HTMLButtonElement>(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.f === filter)));
}

function setFilter(f: Filter, animate = true) {
  filter = f;
  selected = null;
  refreshPins();
  renderSheet();
  if (tab === "carte") fitFilter(animate);
  else mapReady = false; // on cadrera quand la carte sera visible
}

function selectPlace(id: string, fromMap = false) {
  if (selected === id && fromMap) return openPlace(id);
  selected = id;
  const p = PLACES.find((x) => x.id === id)!;
  if (!inFilter(p)) filter = "all";
  refreshPins();
  renderSheet();
  const card = document.querySelector<HTMLElement>(`[data-card="${id}"]`);
  card?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  if (!fromMap) map.panTo([p.lat, p.lon]);
}

let meMarker: L.Marker | null = null;
function setMe(lat: number, lon: number) {
  me = { lat, lon };
  if (!meMarker) {
    meMarker = L.marker([lat, lon], {
      icon: L.divIcon({ html: '<div class="me"></div>', className: "", iconSize: [18, 18], iconAnchor: [9, 9] }),
      interactive: false,
      zIndexOffset: 2000,
    }).addTo(map);
  } else meMarker.setLatLng([lat, lon]);
  renderSheet();
  renderHome();
  renderList();
  if (current) fillFiche(current);
}
function toggleLocate() {
  const btn = $("#locBtn");
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
    me = null;
    meMarker?.remove();
    meMarker = null;
    btn.setAttribute("aria-pressed", "false");
    renderSheet();
    renderHome();
    renderList();
    return;
  }
  if (!("geolocation" in navigator)) return toast("La localisation n'est pas disponible sur ce téléphone.");
  btn.setAttribute("aria-pressed", "true");
  let first = true;
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      setMe(pos.coords.latitude, pos.coords.longitude);
      if (first) {
        first = false;
        map.setView([pos.coords.latitude, pos.coords.longitude], Math.max(map.getZoom(), 12));
      }
    },
    () => {
      toast("Localisation refusée : autorise-la dans les réglages du navigateur.");
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
      btn.setAttribute("aria-pressed", "false");
    },
    { enableHighAccuracy: true, maximumAge: 15000 }
  );
}

// ------------------------------------------------------------ Fiche
const gmap = (p: Place) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
const amap = (p: Place) => `https://maps.apple.com/?daddr=${p.lat},${p.lon}&q=${encodeURIComponent(p.n)}`;

function fillFiche(p: Place) {
  const d = dist(p);
  $("#fMeta").innerHTML = `${d ? `<span>${ico("pin")}${d}</span>` : ""}<span>${esc(p.area)}</span>`;
  const v = !!visited[p.id];
  const b = $("#fVisit");
  b.setAttribute("aria-pressed", String(v));
  b.querySelector("span")!.textContent = v ? "Visité" : "À visiter";
}

function showFicheTab(t: "histoire" | "acces") {
  ficheTab = t;
  $("#segH").setAttribute("aria-selected", String(t === "histoire"));
  $("#segA").setAttribute("aria-selected", String(t === "acces"));
  $("#fStory").hidden = t !== "histoire";
  $("#fAcces").hidden = t !== "acces";
}

function openPlace(id: string, push = true) {
  const p = PLACES.find((x) => x.id === id);
  if (!p) return;
  current = p;
  $("#fPhoto").innerHTML = `${pic(p, false)}<div class="f-top"><button class="round" id="fBack" aria-label="Retour">${ico("back")}</button>${p.cap ? `<span class="pill-dark">${esc(p.cap)}</span>` : ""}</div>`;
  $("#fBack").addEventListener("click", closeFromUser);
  $("#fZone").textContent = zoneLabel(p.zone);
  $("#fNum").textContent = `Lieu ${num(p)} sur ${TOTAL}`;
  $("#fTitle").textContent = p.n;
  $("#fAr").textContent = p.ar;
  ($("#fGo") as HTMLAnchorElement).href = gmap(p);
  fillFiche(p);
  $("#fStory").innerHTML = p.st.map((t) => `<p>${esc(t)}</p>`).join("");
  $("#fAcces").innerHTML = `
    <dl><dt>Lieu</dt><dd>${esc(p.area)}</dd><dt>GPS</dt><dd>${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</dd></dl>
    ${p.approx ? '<p class="warn">Position approximative : à vérifier sur place.</p>' : ""}
    <a class="btn2" href="${gmap(p)}" target="_blank" rel="noopener">${ico("go")}Itinéraire Google Maps</a>
    <a class="btn2" href="${amap(p)}" target="_blank" rel="noopener">${ico("map")}Ouvrir dans Plans</a>
    <button class="btn2" id="fCopy">${ico("copy")}Copier les coordonnées</button>
    <button class="btn2" id="fOnMap">${ico("pin")}Voir sur la carte de l'appli</button>`;
  showFicheTab("histoire");
  const i = PLACES.indexOf(p), prev = PLACES[(i + TOTAL - 1) % TOTAL], next = PLACES[(i + 1) % TOTAL];
  const bp = $("#fPrev"), bn = $("#fNext");
  bp.textContent = `← ${prev.n}`;
  bp.dataset.go = prev.id;
  bn.textContent = `${next.n} →`;
  bn.dataset.go = next.id;
  const f = $("#fiche");
  f.classList.add("open");
  f.scrollTop = 0;
  if (push && location.hash !== "#" + id) {
    pushed = true;
    location.hash = id;
  }
}
/** Retour : on revient dans l'historique si la fiche a été ouverte depuis l'appli, sinon vers l'onglet en cours */
let pushed = false;
function closeFromUser() {
  if (pushed) {
    pushed = false;
    history.back();
  } else location.hash = tab;
}
function closePlace() {
  $("#fiche").classList.remove("open");
  current = null;
}

// ------------------------------------------------------------ Navigation (hash)
function showTab(t: Tab) {
  tab = t;
  (["accueil", "carte", "lieux"] as Tab[]).forEach((k) => ($(`#view-${k}`).hidden = k !== t));
  document.querySelectorAll<HTMLAnchorElement>(".tabs a").forEach((a) =>
    a.dataset.tab === t ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")
  );
  if (t === "carte") {
    map.invalidateSize();
    if (!mapReady) {
      mapReady = true;
      fitFilter(false);
    }
    // iOS calcule parfois la taille un peu après : on revérifie
    setTimeout(() => map.invalidateSize(), 250);
    // Si aucun morceau de carte n'arrive, on le dit au lieu de laisser un fond vide
    setTimeout(() => {
      if (anyTile || tab !== "carte") return;
      const a = $("#mapAlert");
      a.textContent = navigator.onLine
        ? "Le fond de carte ne se charge pas sur ce téléphone. Les lieux et l'itinéraire marchent quand même."
        : "Pas de connexion : le fond de carte n'est visible que pour les zones déjà affichées.";
      a.hidden = false;
    }, 7000);
  }
}
function route() {
  const h = location.hash.slice(1);
  if (h === "accueil" || h === "carte" || h === "lieux") {
    closePlace();
    showTab(h);
  } else if (h && PLACES.some((p) => p.id === h)) {
    openPlace(h, false);
  } else {
    closePlace();
    showTab(tab);
  }
}
window.addEventListener("hashchange", route);

// ------------------------------------------------------------ Installation sur l'écran d'accueil
const standalone =
  matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
function showInstall(html: string) {
  try {
    if (localStorage.getItem(INSTALL_KEY)) return;
  } catch {}
  const sec = $("#installSec");
  sec.innerHTML = `<div class="install"><p>${html}</p><button class="x" aria-label="Fermer">×</button></div>`;
  sec.hidden = false;
  sec.querySelector(".x")!.addEventListener("click", () => {
    sec.hidden = true;
    try {
      localStorage.setItem(INSTALL_KEY, "1");
    } catch {}
  });
}
if (!standalone) {
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
    showInstall("Pour l'avoir comme une appli : <b>Partager</b> puis <b>Sur l'écran d'accueil</b>. Elle marchera aussi sans connexion.");
  }
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    const prompt = e as Event & { prompt: () => Promise<void> };
    showInstall('Installe le guide pour l\'ouvrir même sans connexion. <button class="chip" id="instBtn" style="background:var(--green);color:#fff;margin-left:4px">Installer</button>');
    $("#instBtn").addEventListener("click", async () => {
      await prompt.prompt();
      $("#installSec").hidden = true;
    });
  });
}

// ------------------------------------------------------------ Événements
document.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-open]");
  if (el) openPlace(el.dataset.open!);
});
document.querySelectorAll<HTMLButtonElement>(".zone").forEach((z) =>
  z.addEventListener("click", () => {
    setFilter(z.dataset.zone as Filter, false);
    location.hash = "carte";
  })
);
$("#homeSearch").addEventListener("click", () => {
  location.hash = "lieux";
  setTimeout(() => $<HTMLInputElement>("#listQ").focus(), 50);
});
document.querySelectorAll<HTMLButtonElement>(".chip[data-f]").forEach((c) => c.addEventListener("click", () => setFilter(c.dataset.f as Filter)));
$("#cards").addEventListener("click", (e) => {
  const c = (e.target as HTMLElement).closest<HTMLElement>("[data-card]");
  if (!c) return;
  if (selected === c.dataset.card) openPlace(c.dataset.card!);
  else {
    selectPlace(c.dataset.card!);
    openPlace(c.dataset.card!);
  }
});
$("#locBtn").addEventListener("click", toggleLocate);
$<HTMLInputElement>("#mapQ").addEventListener("input", (e) => {
  mapQuery = (e.target as HTMLInputElement).value.trim().toLowerCase();
  refreshPins();
  renderSheet();
});
$<HTMLInputElement>("#listQ").addEventListener("input", (e) => {
  listQuery = (e.target as HTMLInputElement).value.trim().toLowerCase();
  renderList();
});
$("#segH").addEventListener("click", () => showFicheTab("histoire"));
$("#segA").addEventListener("click", () => showFicheTab("acces"));
$("#fVisit").addEventListener("click", () => {
  if (!current) return;
  if (visited[current.id]) delete visited[current.id];
  else {
    visited[current.id] = 1;
    toast("Ajouté à votre parcours");
  }
  saveVisits();
  fillFiche(current);
  renderHome();
  renderList();
  renderSheet();
  refreshPins();
});
$("#fPrev").addEventListener("click", (e) => openPlace((e.currentTarget as HTMLElement).dataset.go!));
$("#fNext").addEventListener("click", (e) => openPlace((e.currentTarget as HTMLElement).dataset.go!));
$("#fAcces").addEventListener("click", async (e) => {
  const t = (e.target as HTMLElement).closest("button");
  if (!t || !current) return;
  if (t.id === "fCopy") {
    const txt = `${current.lat.toFixed(5)}, ${current.lon.toFixed(5)}`;
    try {
      await navigator.clipboard.writeText(txt);
      toast(`Coordonnées copiées : ${txt}`);
    } catch {
      toast(txt);
    }
  } else if (t.id === "fOnMap") {
    const p = current;
    filter = p.zone;
    location.hash = "carte";
    setTimeout(() => {
      selected = p.id;
      refreshPins();
      renderSheet();
      map.setView([p.lat, p.lon], 14);
    }, 60);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && current) closeFromUser();
});

// ------------------------------------------------------------ Démarrage
renderHome();
renderList();
renderSheet();
route();
void ficheTab;

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {});
    // Dès la 1re visite, on met en cache les fichiers déjà chargés (JS, CSS, polices) pour le mode hors ligne.
    navigator.serviceWorker.ready.then(async () => {
      try {
        const cache = await caches.open("ziyarat-v8");
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin) || u.includes("fonts.g"));
        await Promise.all([location.href.split("#")[0], ...urls].map((u) => cache.add(u).catch(() => {})));
      } catch {}
    });
  });
}
