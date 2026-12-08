import "leaflet/dist/leaflet.css";
import "./style.css";
import L from "leaflet";
import { PLACES, ZONES, type Place, type Zone } from "./data";

type View = "all" | Zone;

const PHOTO_BASE = import.meta.env.BASE_URL;
const VISITS_KEY = "ziyarat-visites";
const INSTALL_KEY = "ziyarat-install-vu";
const TOTAL = PLACES.length;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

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

let view: View = "all";
let query = "";
let current: Place | null = null;
let me: { lat: number; lon: number } | null = null;
let watchId: number | null = null;

const num = (p: Place) => PLACES.indexOf(p) + 1;
const matches = (p: Place) => !query || (p.n + " " + p.area + " " + p.st.join(" ")).toLowerCase().includes(query);
const inView = (p: Place) => view === "all" || p.zone === view;

// ------------------------------------------------------------ Squelette
const app = $("#app");
app.innerHTML = `
  <header class="top"><div class="in">
    <div><h1>Ziyarat · Médine et La Mecque</h1><p>Les lieux à visiter, leur histoire et le chemin pour y aller.</p></div>
    <div class="prog" aria-live="polite"><span id="progTxt"></span><span class="bar"><i id="progBar"></i></span></div>
  </div></header>
  <div class="install" id="install" hidden></div>
  <section class="mapband" aria-label="Carte">
    <div class="chips" role="group" aria-label="Zone">
      <button class="chip" data-v="all" aria-pressed="true">Tous les lieux</button>
      ${(Object.keys(ZONES) as Zone[]).map((z) => `<button class="chip" data-v="${z}" aria-pressed="false">${ZONES[z]}</button>`).join("")}
      <button class="chip loc" id="locBtn" aria-pressed="false">Me localiser</button>
    </div>
    <div class="fig"><div id="map" aria-label="Carte des lieux"></div></div>
    <p class="note">Touche un numéro pour ouvrir la fiche. « Itinéraire » ouvre Google Maps ou Plans pour le guidage.</p>
  </section>
  <section class="list" aria-label="Lieux">
    <div class="lhead"><h2 id="lt"></h2><input class="search" id="q" type="search" placeholder="Chercher un lieu, un nom…" aria-label="Chercher un lieu"></div>
    <div class="grid" id="grid"></div>
  </section>
  <div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sTitle">
    <div class="sbar"><button class="btn" id="sClose">← Retour</button><button class="btn" id="sMap">Voir sur la carte</button></div>
    <div class="shero" id="sHero"></div>
    <div class="sbody">
      <h2 id="sTitle"></h2>
      <div class="ar" id="sAr" lang="ar" dir="rtl" style="text-align:left"></div>
      <div class="where" id="sWhere"></div>
      <div class="sacts" id="sActs"></div>
      <div class="story" id="sStory"></div>
      <label class="vt"><input type="checkbox" id="sVis"> J'ai visité ce lieu</label>
      <div class="pn"><button class="btn" id="sPrev"></button><button class="btn" id="sNext"></button></div>
    </div>
  </div>
  <div id="toast" role="status"></div>
`;

// ------------------------------------------------------------ Outils
const gmap = (p: Place) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
const amap = (p: Place) => `https://maps.apple.com/?daddr=${p.lat},${p.lon}&q=${encodeURIComponent(p.n)}`;

const NO_PHOTO = `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="300" fill="#2b3a4a"/><circle cx="310" cy="70" r="26" fill="#efe4cf" opacity=".9"/><circle cx="321" cy="62" r="24" fill="#2b3a4a"/><path d="M0 300 L0 210 L70 160 L120 185 L190 95 L260 170 L310 140 L400 205 L400 300Z" fill="#1d2833"/><path d="M190 95 L215 125 L200 128 L230 165 L190 150Z" fill="#33475a"/><ellipse cx="200" cy="168" rx="16" ry="10" fill="#0e151c"/><text x="200" y="270" text-anchor="middle" fill="#efe4cf" opacity=".8" font-family="Inter,sans-serif" font-size="15">Pas encore de photo</text></svg>`;
const pic = (p: Place) =>
  p.img ? `<img src="${PHOTO_BASE}${p.img}" alt="${esc(p.cap || p.n)}" loading="lazy">` : NO_PHOTO;

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const distTxt = (p: Place) => {
  if (!me) return "";
  const d = km(me, p);
  return d < 1 ? `à ${Math.round(d * 1000)} m` : `à ${d < 10 ? d.toFixed(1).replace(".", ",") : Math.round(d)} km`;
};

let toastTimer = 0;
function toast(t: string) {
  const e = $("#toast");
  e.textContent = t;
  e.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => e.classList.remove("on"), 2000);
}

// ------------------------------------------------------------ Carte
const map = L.map("map", { zoomControl: true, attributionControl: true, tap: true } as L.MapOptions);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

const markers = new Map<string, L.Marker>();
function pinIcon(p: Place) {
  const cls = ["pin", p.side, visited[p.id] ? "vis" : "", matches(p) ? "" : "dim"].join(" ");
  const html = `<div class="${cls}"><b>${num(p)}</b><span>${esc(p.n)}</span></div>`;
  // Le point (b) doit tomber pile sur la coordonnée : on ancre au centre du rond.
  const w = 30 + 6 + p.n.length * 7.6;
  const ax = (p.side === "l" ? w - 15 : 15) - (p.dx || 0);
  return L.divIcon({ html, className: "", iconSize: [w, 30], iconAnchor: [ax, 15 - (p.dy || 0)] });
}
for (const p of PLACES) {
  const m = L.marker([p.lat, p.lon], { icon: pinIcon(p), title: p.n, keyboard: true, riseOnHover: true }).addTo(map);
  m.on("click", () => openPlace(p.id));
  markers.set(p.id, m);
}
const refreshPins = () => PLACES.forEach((p) => markers.get(p.id)!.setIcon(pinIcon(p)));

function fitView(animate = true) {
  const pts = PLACES.filter(inView).map((p) => L.latLng(p.lat, p.lon));
  if (view === "medine") {
    // Un seul lieu à Médine : on cadre aussi la Mosquée du Prophète pour se repérer.
    pts.push(L.latLng(24.4672, 39.6112));
  }
  map.fitBounds(L.latLngBounds(pts), { padding: [Math.min(140, map.getSize().x * 0.3), 50], maxZoom: 15, animate });
}

let meMarker: L.Marker | null = null;
function setMe(lat: number, lon: number) {
  me = { lat, lon };
  if (!meMarker) {
    meMarker = L.marker([lat, lon], { icon: L.divIcon({ html: '<div class="me"></div>', className: "", iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: false, zIndexOffset: 1000 }).addTo(map);
  } else meMarker.setLatLng([lat, lon]);
  renderList();
  if (current) fillWhere(current);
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

// ------------------------------------------------------------ Liste
function renderList() {
  const list = PLACES.filter((p) => inView(p) && matches(p));
  $("#lt").textContent = view === "all" ? `Les ${TOTAL} lieux` : `${ZONES[view]} · ${list.length} ${list.length > 1 ? "lieux" : "lieu"}`;
  $("#grid").innerHTML = list.length
    ? list
        .map(
          (p) => `<article class="card${visited[p.id] ? " vis" : ""}">
      <div class="ph">${pic(p)}<span class="num">${num(p)}</span>${visited[p.id] ? '<span class="tag">Visité</span>' : ""}</div>
      <div class="cb"><h3>${esc(p.n)}</h3><div class="ar" lang="ar">${p.ar}</div>${me ? `<div class="dist">${distTxt(p)}</div>` : ""}
        <p>${esc(p.st[0])}</p>
        <div class="acts"><button class="btn pri" data-open="${p.id}">Lire l'histoire</button><a class="btn" href="${gmap(p)}" target="_blank" rel="noopener">Itinéraire</a></div>
      </div></article>`
        )
        .join("")
    : `<div class="empty">Aucun lieu ne correspond à « ${esc(query)} ».</div>`;
}

function renderProgress() {
  const n = PLACES.filter((p) => visited[p.id]).length;
  $("#progTxt").textContent = `${n} ${n > 1 ? "lieux visités" : "lieu visité"} sur ${TOTAL}`;
  $("#progBar").style.width = `${(n / TOTAL) * 100}%`;
}

function setView(v: View, animate = true) {
  view = v;
  document.querySelectorAll<HTMLButtonElement>(".chip[data-v]").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.v === v)));
  fitView(animate);
  renderList();
}

// ------------------------------------------------------------ Fiche
let lastFocus: HTMLElement | null = null;
function fillWhere(p: Place) {
  const d = distTxt(p);
  $("#sWhere").innerHTML = `<span><b>${esc(p.area)}</b></span><span>GPS <b>${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}</b>${p.approx ? " (approximatif)" : ""}</span>${d ? `<span class="dist">${d}</span>` : ""}`;
}
function openPlace(id: string, push = true) {
  const p = PLACES.find((x) => x.id === id);
  if (!p) return;
  current = p;
  if (!lastFocus) lastFocus = document.activeElement as HTMLElement;
  $("#sHero").innerHTML = pic(p);
  $("#sTitle").textContent = `${num(p)}. ${p.n}`;
  $("#sAr").textContent = p.ar;
  fillWhere(p);
  $("#sActs").innerHTML = `<a class="btn pri" href="${gmap(p)}" target="_blank" rel="noopener">Itinéraire Google Maps</a><a class="btn" href="${amap(p)}" target="_blank" rel="noopener">Ouvrir dans Plans</a><button class="btn" id="cp">Copier les coordonnées</button>`;
  $("#sStory").innerHTML = p.st.map((t) => `<p>${esc(t)}</p>`).join("");
  $<HTMLInputElement>("#sVis").checked = !!visited[p.id];
  const i = PLACES.indexOf(p), prev = PLACES[(i + TOTAL - 1) % TOTAL], next = PLACES[(i + 1) % TOTAL];
  const bp = $("#sPrev"), bn = $("#sNext");
  bp.textContent = `← ${prev.n}`; bp.dataset.go = prev.id;
  bn.textContent = `${next.n} →`; bn.dataset.go = next.id;
  const sh = $("#sheet");
  sh.classList.add("open");
  sh.scrollTop = 0;
  document.body.style.overflow = "hidden";
  $("#sClose").focus({ preventScroll: true });
  if (push && location.hash !== "#" + id) location.hash = id;
}
function closePlace() {
  $("#sheet").classList.remove("open");
  document.body.style.overflow = "";
  current = null;
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  lastFocus?.focus?.({ preventScroll: true });
  lastFocus = null;
}

// ------------------------------------------------------------ Installation sur l'écran d'accueil
let deferredPrompt: (Event & { prompt: () => Promise<void> }) | null = null;
const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
function showInstall(html: string) {
  try {
    if (localStorage.getItem(INSTALL_KEY)) return;
  } catch {}
  const box = $("#install");
  box.innerHTML = `<div class="box"><p>${html}</p><button class="x" aria-label="Fermer">×</button></div>`;
  box.hidden = false;
  box.querySelector(".x")!.addEventListener("click", () => {
    box.hidden = true;
    try { localStorage.setItem(INSTALL_KEY, "1"); } catch {}
  });
}
if (!standalone) {
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
    showInstall("Pour l'avoir comme une appli : touche <b>Partager</b> puis <b>Sur l'écran d'accueil</b>. Elle marchera aussi sans connexion.");
  }
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as typeof deferredPrompt;
    showInstall('Installe le guide sur ton téléphone pour l\'ouvrir même sans connexion. <button class="btn pri" id="instBtn" style="margin-left:6px;min-height:36px">Installer</button>');
    $("#instBtn")?.addEventListener("click", async () => {
      await deferredPrompt?.prompt();
      deferredPrompt = null;
      $("#install").hidden = true;
    });
  });
}

// ------------------------------------------------------------ Événements
document.querySelectorAll<HTMLButtonElement>(".chip[data-v]").forEach((c) => c.addEventListener("click", () => setView(c.dataset.v as View)));
$("#locBtn").addEventListener("click", toggleLocate);
$("#grid").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-open]");
  if (b) openPlace(b.dataset.open!);
});
$<HTMLInputElement>("#q").addEventListener("input", (e) => {
  query = (e.target as HTMLInputElement).value.trim().toLowerCase();
  refreshPins();
  renderList();
});
$("#sClose").addEventListener("click", closePlace);
$("#sMap").addEventListener("click", () => {
  const p = current!;
  closePlace();
  setView(p.zone, false);
  map.setView([p.lat, p.lon], Math.max(map.getZoom(), 14));
  $(".fig").scrollIntoView({ behavior: "smooth", block: "center" });
});
$("#sPrev").addEventListener("click", (e) => openPlace((e.currentTarget as HTMLElement).dataset.go!));
$("#sNext").addEventListener("click", (e) => openPlace((e.currentTarget as HTMLElement).dataset.go!));
$("#sActs").addEventListener("click", async (e) => {
  if ((e.target as HTMLElement).id !== "cp" || !current) return;
  const t = `${current.lat.toFixed(5)}, ${current.lon.toFixed(5)}`;
  try {
    await navigator.clipboard.writeText(t);
    toast(`Coordonnées copiées : ${t}`);
  } catch {
    toast(t);
  }
});
$<HTMLInputElement>("#sVis").addEventListener("change", (e) => {
  if (!current) return;
  if ((e.target as HTMLInputElement).checked) visited[current.id] = 1;
  else delete visited[current.id];
  saveVisits();
  renderProgress();
  refreshPins();
  renderList();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && current) closePlace();
});
window.addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  if (h && PLACES.some((p) => p.id === h)) openPlace(h, false);
  else if (current) closePlace();
});

// ------------------------------------------------------------ Démarrage
setView("all", false);
renderProgress();
const h0 = location.hash.slice(1);
if (h0 && PLACES.some((p) => p.id === h0)) openPlace(h0, false);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
    // Dès la 1re visite, on met en cache les fichiers déjà chargés (JS, CSS, polices) pour le mode hors ligne.
    navigator.serviceWorker.ready.then(async () => {
      try {
        const cache = await caches.open("ziyarat-v1");
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin) || u.includes("fonts.g"));
        await Promise.all([location.href.split("#")[0], ...urls].map((u) => cache.add(u).catch(() => {})));
      } catch {}
    });
  });
}
