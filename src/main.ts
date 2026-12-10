import "leaflet/dist/leaflet.css";
import "./style.css";
import L from "leaflet";
import { ZONES, type Place, type Zone } from "./data";
import {
  cachedPlaces, fetchPlaces, savedCode, checkCode, forgetCode, savePlace, deletePlace,
  uploadPhoto, makeId, fetchRoute, type Route,
} from "./store";

type Tab = "accueil" | "carte" | "journee" | "lieux";
/** Filtre de la carte : une zone, toutes, ou « nord » (Médine + route de Badr, depuis l'accueil) */
type Filter = "all" | "nord" | Zone;

const BASE = import.meta.env.BASE_URL;
const VERSION = "Version 11 · 10 déc.";
const VISITS_KEY = "ziyarat-visites";
const PLAN_KEY = "ziyarat-journee";
const INSTALL_KEY = "ziyarat-install-vu";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const ls = {
  get<T>(k: string, d: T): T {
    try {
      const v = localStorage.getItem(k);
      return v ? (JSON.parse(v) as T) : d;
    } catch {
      return d;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

// ------------------------------------------------------------ Icônes (traits)
const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  list: '<path d="M4 5h16M4 12h16M4 19h10"/>',
  day: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 15l2.5 2.5L16 13"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  check: '<path d="M5 12l4 4L19 6"/>',
  checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  go: '<path d="M3 11l18-8-8 18-2-8z"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  locate: '<path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  wand: '<path d="M4 20L16 8M14 4v3M19 9h-3M18 4l-2 2M9 3v2M3 9h2"/>',
  photo: '<rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M21 17l-5-5-9 8"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
};
const ico = (k: keyof typeof ICON) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

// ------------------------------------------------------------ Hauteur réelle de l'écran (iPhone, appli installée)
// En mode « écran d'accueil », iOS arrête la page avant la barre du bas (hauteur de la barre d'état en moins) :
// on donne à l'appli la hauteur physique de l'écran pour que les onglets touchent le bas.
{
  const iosApp =
    /iphone|ipod/i.test(navigator.userAgent) &&
    ((navigator as Navigator & { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches);
  const fit = () => {
    const portrait = window.innerHeight >= window.innerWidth;
    const h = iosApp && portrait ? Math.max(screen.height, window.innerHeight) : window.innerHeight;
    document.documentElement.style.setProperty("--app-h", `${h}px`);
    // iPhone avec trait en bas (écran haut) : on garde 34 px sous les onglets, même si iOS annonce 0
    const homeInd = iosApp && portrait && screen.height >= 812 && h > window.innerHeight;
    document.documentElement.style.setProperty("--home-ind", homeInd ? "30px" : "0px");
  };
  fit();
  // iOS donne parfois les bonnes dimensions un peu après le lancement : on recalcule
  window.addEventListener("load", fit);
  [300, 1000].forEach((ms) => setTimeout(fit, ms));
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && setTimeout(fit, 100));
  window.addEventListener("resize", fit);
  window.addEventListener("orientationchange", () => setTimeout(fit, 300));
}

// ------------------------------------------------------------ État
let places: Place[] = cachedPlaces();
const byId = (id: string) => places.find((p) => p.id === id);
let visited: Record<string, 1> = ls.get(VISITS_KEY, {});
const saveVisits = () => ls.set(VISITS_KEY, visited);

interface Plan { stops: string[]; arrived: Record<string, number> }
let plan: Plan = ls.get<Plan>(PLAN_KEY, { stops: [], arrived: {} });
const savePlan = () => ls.set(PLAN_KEY, plan);
const planStops = () => plan.stops.map(byId).filter((p): p is Place => !!p);
const nextStop = () => planStops().find((p) => !plan.arrived[p.id]) || null;

let editMode = !!savedCode();
let tab: Tab = "accueil";
let filter: Filter = "all";
let mapQuery = "";
let listQuery = "";
let selected: string | null = null;
let current: Place | null = null;
let me: { lat: number; lon: number } | null = null;
let watchId: number | null = null;
let mapReady = false;

const num = (p: Place) => places.indexOf(p) + 1;
const has = (p: Place, q: string) => !q || (p.n + " " + p.area + " " + p.st.join(" ")).toLowerCase().includes(q);
const inFilter = (p: Place) => filter === "all" || (filter === "nord" ? p.zone !== "mecque" : p.zone === filter);
const filterTitle = () => (filter === "all" ? "Tous les lieux" : filter === "nord" ? "Médine et route de Badr" : ZONES[filter]);
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

const NO_PHOTO = `<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="300" fill="#2b3a4a"/><circle cx="310" cy="70" r="26" fill="#efe4cf" opacity=".9"/><circle cx="321" cy="62" r="24" fill="#2b3a4a"/><path d="M0 300 L0 210 L70 160 L120 185 L190 95 L260 170 L310 140 L400 205 L400 300Z" fill="#1d2833"/><path d="M190 95 L215 125 L200 128 L230 165 L190 150Z" fill="#33475a"/><ellipse cx="200" cy="168" rx="16" ry="10" fill="#0e151c"/><text x="200" y="262" text-anchor="middle" fill="#efe4cf" opacity=".85" font-family="Inter,sans-serif" font-size="16">Pas encore de photo</text></svg>`;
const imgUrl = (img: string) => (/^https?:/.test(img) ? img : BASE + img);
const pic = (p: Place, lazy = true) =>
  p.img ? `<img src="${esc(imgUrl(p.img))}" alt="${esc(p.cap || p.n)}"${lazy ? ' loading="lazy"' : ""}>` : NO_PHOTO;

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const fmtKm = (d: number) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d < 10 ? d.toFixed(1).replace(".", ",") : Math.round(d)} km`);
const fmtMin = (m: number) => (m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, "0")}`);
const dist = (p: Place) => (me ? `à ${fmtKm(km(me, p))}` : "");
const subLine = (p: Place) => {
  const parts = [ZONES[p.zone]];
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
  toastTimer = window.setTimeout(() => e.classList.remove("on"), 2400);
}

// ------------------------------------------------------------ Squelette
$("#app").innerHTML = `
<section class="view" id="view-accueil" aria-label="Accueil">
  <div class="hero">
    <img src="${BASE}photos/hira.jpg" alt="Vue de La Mecque depuis la grotte Hira">
    <div class="hero-top"><span class="pill-dark">Guide de ziyarat</span><button class="round" id="homeSearch" aria-label="Rechercher un lieu">${ico("search")}</button></div>
    <div class="hero-txt"><h1>Médine &amp; La Mecque</h1></div>
  </div>
  <div class="sec" id="homeDay"></div>
  <div class="sec" id="installSec" hidden></div>
  <div class="sec">
    <div class="sec-h"><h2>Zones</h2></div>
    <div class="zones">
      <button class="zone" data-zone="nord"><img src="${BASE}photos/hamza.jpg" alt=""><span><b>Médine</b><small id="zNord"></small></span></button>
      <button class="zone" data-zone="mecque"><img src="${BASE}photos/houdaybiyyah.jpg" alt=""><span><b>La Mecque</b><small id="zMecque"></small></span></button>
    </div>
  </div>
  <div class="sec">
    <div class="sec-h"><h2 id="nextT"></h2><a href="#lieux" id="seeAll"></a></div>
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

<section class="view" id="view-journee" aria-label="Ma journée" hidden></section>

<section class="view" id="view-lieux" aria-label="Lieux" hidden>
  <div class="list-head">
    <div class="lh-row"><h1 id="lieuxT"></h1><button class="ghost" id="editBtn"></button></div>
    <div class="edit-bar" id="editBar" hidden><span>${ico("edit")}Mode édition</span><button class="pri-sm" id="addBtn">${ico("plus")}Ajouter un lieu</button></div>
    <label class="search">${ico("search")}<input id="listQ" type="search" placeholder="Chercher un lieu, un nom…" aria-label="Chercher un lieu"></label>
  </div>
  <div class="sec" id="lieuxList" style="padding-top:0"></div>
</section>

<nav class="tabs" aria-label="Navigation">
  <a href="#accueil" data-tab="accueil">${ico("home")}Accueil</a>
  <a href="#carte" data-tab="carte">${ico("map")}Carte</a>
  <a href="#journee" data-tab="journee">${ico("day")}Ma journée</a>
  <a href="#lieux" data-tab="lieux">${ico("list")}Lieux</a>
</nav>

<article class="overlay" id="fiche" role="dialog" aria-modal="true" aria-labelledby="fTitle">
  <div class="f-photo" id="fPhoto"></div>
  <div class="f-body">
    <div class="step-banner" id="fStep" hidden></div>
    <div class="f-tags"><span class="tag" id="fZone"></span><small id="fNum"></small></div>
    <div class="f-title"><h1 id="fTitle"></h1><span class="ar" id="fAr" lang="ar" dir="rtl"></span></div>
    <div class="f-meta" id="fMeta"></div>
    <div class="f-acts">
      <a class="go" id="fGo" target="_blank" rel="noopener">${ico("go")}Y aller</a>
      <button class="visit" id="fVisit" aria-pressed="false">${ico("checkc")}<span>Visité</span></button>
    </div>
    <button class="btn2 f-plan" id="fPlan"></button>
    <div class="f-edit" id="fEdit" hidden>
      <button class="btn2" id="fModif">${ico("edit")}Modifier ce lieu</button>
      <button class="btn2 danger" id="fDel">${ico("trash")}Supprimer</button>
    </div>
    <div class="seg" role="tablist" aria-label="Contenu">
      <button role="tab" id="segH" aria-selected="true">Histoire</button>
      <button role="tab" id="segA" aria-selected="false">Accès et GPS</button>
    </div>
    <div class="story" id="fStory" role="tabpanel"></div>
    <div class="acces" id="fAcces" role="tabpanel" hidden></div>
    <div class="f-next" id="fNextStep" hidden></div>
    <div class="f-nav"><button id="fPrev"></button><button id="fNext"></button></div>
  </div>
</article>

<section class="overlay" id="planner" role="dialog" aria-modal="true" aria-labelledby="plT">
  <header class="ov-head"><button class="round flat" id="plClose" aria-label="Fermer">${ico("close")}</button><h1 id="plT">Ma journée</h1><span></span></header>
  <p class="ov-intro">Choisis les lieux à visiter aujourd'hui. Tu pourras changer l'ordre ensuite.</p>
  <div class="sec" id="plList" style="padding-top:0"></div>
  <div class="ov-foot"><button class="go" id="plOk"></button></div>
</section>

<section class="overlay" id="form" role="dialog" aria-modal="true" aria-labelledby="fmT">
  <header class="ov-head"><button class="round flat" id="fmClose" aria-label="Fermer">${ico("close")}</button><h1 id="fmT"></h1><span></span></header>
  <form id="fm" class="fm" novalidate>
    <div class="fm-photo" id="fmPhoto"></div>
    <div class="fm-row2">
      <label class="btn2 file">${ico("photo")}<span id="fmPhotoLbl">Ajouter une photo</span><input type="file" id="fmFile" accept="image/*"></label>
      <button type="button" class="btn2" id="fmNoPhoto" hidden>${ico("trash")}Retirer</button>
    </div>
    <label class="fld"><span>Légende de la photo</span><input id="fmCap" maxlength="120" placeholder="Ex. Mosquée d'Al-Houdaybiyyah"></label>
    <label class="fld"><span>Nom du lieu *</span><input id="fmN" required maxlength="80" placeholder="Ex. Mont Ouhoud"></label>
    <label class="fld"><span>Nom en arabe</span><input id="fmAr" dir="rtl" lang="ar" maxlength="80" placeholder="جبل أحد"></label>
    <label class="fld"><span>Zone *</span><select id="fmZone">${(Object.keys(ZONES) as Zone[]).map((z) => `<option value="${z}">${ZONES[z]}</option>`).join("")}</select></label>
    <label class="fld"><span>Où se trouve-t-il ? *</span><input id="fmArea" maxlength="140" placeholder="Ex. Médine — au nord de la ville"></label>
    <div class="fld"><span>Position *</span>
      <div class="fm-map" id="fmMap"></div>
      <p class="hint">Touche la carte pour placer le lieu, ou utilise ta position.</p>
      <div class="fm-row2">
        <label class="fld sm"><span>Latitude</span><input id="fmLat" inputmode="decimal" placeholder="24.5031"></label>
        <label class="fld sm"><span>Longitude</span><input id="fmLon" inputmode="decimal" placeholder="39.6119"></label>
      </div>
      <button type="button" class="btn2" id="fmHere">${ico("locate")}Utiliser ma position</button>
      <label class="chk"><input type="checkbox" id="fmApprox"> Position approximative (à vérifier sur place)</label>
    </div>
    <label class="fld"><span>Histoire *</span><textarea id="fmSt" rows="9" placeholder="Raconte ce qui s'est passé ici. Laisse une ligne vide entre deux paragraphes."></textarea></label>
    <p class="fm-err" id="fmErr" hidden></p>
    <div class="ov-foot in"><button type="submit" class="go" id="fmOk">Enregistrer</button></div>
  </form>
</section>

<div class="dlg-back" id="dlg" hidden><div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlgT">
  <h2 id="dlgT"></h2><p id="dlgP"></p><input id="dlgIn" hidden>
  <div class="dlg-btns"><button class="btn2" id="dlgNo">Annuler</button><button class="go" id="dlgYes"></button></div>
</div></div>
<div id="toast" role="status"></div>
`;

// ------------------------------------------------------------ Boîte de dialogue maison (pas d'alert/confirm)
function ask(o: { title: string; text: string; ok: string; input?: string; danger?: boolean }): Promise<string | null> {
  return new Promise((resolve) => {
    const d = $("#dlg"), inp = $<HTMLInputElement>("#dlgIn"), yes = $("#dlgYes"), no = $("#dlgNo");
    $("#dlgT").textContent = o.title;
    $("#dlgP").textContent = o.text;
    yes.textContent = o.ok;
    yes.classList.toggle("danger", !!o.danger);
    inp.hidden = !o.input;
    inp.value = "";
    if (o.input) {
      inp.placeholder = o.input;
      inp.type = "password";
      inp.inputMode = "numeric";
    }
    d.hidden = false;
    (o.input ? inp : yes).focus();
    const done = (v: string | null) => {
      d.hidden = true;
      yes.onclick = no.onclick = null;
      inp.onkeydown = null;
      resolve(v);
    };
    yes.onclick = () => done(o.input ? inp.value.trim() : "ok");
    no.onclick = () => done(null);
    inp.onkeydown = (e) => {
      if (e.key === "Enter") done(inp.value.trim());
    };
  });
}

// ------------------------------------------------------------ Lignes de lieux (accueil + liste)
const rowHtml = (p: Place) => `
  <button class="row-lieu${visited[p.id] ? " vis" : ""}" data-open="${esc(p.id)}">
    <span class="thumb">${pic(p)}<span class="n">${num(p)}</span></span>
    <span class="t"><b>${esc(p.n)}</b><small>${subLine(p)}</small></span>
    <span class="ar" lang="ar">${esc(p.ar)}</span>
    ${ico("chev")}
  </button>`;

function renderHome() {
  const total = places.length;
  $("#zNord").textContent = `${plural(places.filter((p) => p.zone !== "mecque").length, "lieu", "lieux")} · route de Badr`;
  $("#zMecque").textContent = plural(places.filter((p) => p.zone === "mecque").length, "lieu", "lieux");
  $("#seeAll").textContent = `Voir les ${total} lieux`;

  // Carte « Ma journée »
  const stops = planStops();
  const box = $("#homeDay");
  if (!stops.length) {
    box.innerHTML = `<div class="day-card empty">
      <div class="ic">${ico("day")}</div>
      <div class="t"><b>Prépare ta journée</b><small>Choisis les lieux à visiter, on trace l'itinéraire.</small></div>
      <a class="pri-sm" href="#planifier">Créer</a></div>`;
  } else {
    const done = stops.filter((p) => plan.arrived[p.id]).length;
    const nx = nextStop();
    box.innerHTML = `<a class="day-card" href="#journee">
      <div class="ic">${ico("day")}</div>
      <div class="t"><div class="row"><b>Ma journée</b><em>${done} / ${stops.length}</em></div>
      <div class="track"><i style="width:${(done / stops.length) * 100}%"></i></div>
      <small>${nx ? `Prochaine étape : ${esc(nx.n)}` : "Journée terminée, bravo !"}</small></div>
      ${ico("chev")}</a>`;
  }

  let picks: Place[];
  if (me) {
    $("#nextT").textContent = "Le plus proche";
    picks = [...places].sort((a, b) => km(me!, a) - km(me!, b)).slice(0, 2);
  } else {
    const todo = places.filter((p) => !visited[p.id]);
    $("#nextT").textContent = todo.length ? "À voir" : "Tous les lieux sont visités";
    picks = (todo.length ? todo : places).slice(0, 2);
  }
  $("#nextList").innerHTML = picks.map(rowHtml).join("");
}

function renderList() {
  const n = places.filter((p) => visited[p.id]).length;
  $("#lieuxT").textContent = `Les ${places.length} lieux`;
  $("#editBtn").innerHTML = editMode ? `${ico("check")}Terminer` : `${ico("lock")}Gérer`;
  $("#editBar").hidden = !editMode;
  const groups = (Object.keys(ZONES) as Zone[])
    .map((z) => ({ t: ZONES[z], items: places.filter((p) => p.zone === z && has(p, listQuery)) }))
    .filter((g) => g.items.length);
  const html = groups.map((g) => `<div class="group-t">${g.t}</div>${g.items.map(rowHtml).join("")}`).join("");
  $("#lieuxList").innerHTML =
    (n ? `<p class="visits">${plural(n, "lieu visité", "lieux visités")} sur ${places.length}</p>` : "") +
    (html || `<div class="empty">Aucun lieu ne correspond à « ${esc(listQuery)} ».</div>`);
}

// ------------------------------------------------------------ Fonds de carte (sans clé d'API, bascule auto)
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const BASEMAPS: { url: string; opt: L.TileLayerOptions }[] = [
  { url: "https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png", opt: { subdomains: "abc", maxZoom: 19, attribution: OSM_ATTR + " France" } },
  { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", opt: { maxZoom: 19, attribution: OSM_ATTR } },
  { url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", opt: { subdomains: "abc", maxZoom: 17, attribution: OSM_ATTR + ", OpenTopoMap" } },
];
let baseIdx = 0;
let anyTile = false;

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

/** Ajoute un fond à une carte, avec bascule sur le suivant après 6 erreurs d'affilée */
function addBasemap(m: L.Map, onTile?: () => void) {
  let layer: L.TileLayer | null = null;
  const use = (i: number) => {
    baseIdx = i;
    if (layer) m.removeLayer(layer);
    let fails = 0;
    const l = L.tileLayer(BASEMAPS[i].url, BASEMAPS[i].opt).addTo(m);
    l.on("tileload", (e: L.TileEvent) => {
      fails = 0;
      anyTile = true;
      onTile?.();
      keepTile((e.tile as HTMLImageElement).src);
    });
    l.on("tileerror", () => {
      fails++;
      if (fails >= 6 && navigator.onLine && layer === l) use((i + 1) % BASEMAPS.length);
    });
    layer = l;
  };
  use(baseIdx);
}

// ------------------------------------------------------------ Carte principale
const map = L.map("map", { zoomControl: false, attributionControl: false });
L.control.attribution({ position: "topright", prefix: false }).addTo(map);
addBasemap(map, () => ($("#mapAlert").hidden = true));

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
function rebuildMarkers() {
  markers.forEach((m) => m.remove());
  markers.clear();
  for (const p of places) {
    const m = L.marker([p.lat, p.lon], { icon: pinIcon(p), title: p.n, keyboard: true }).addTo(map);
    m.on("click", () => selectPlace(p.id, true));
    markers.set(p.id, m);
  }
  refreshPins();
}
function refreshPins() {
  places.forEach((p) => {
    const m = markers.get(p.id);
    if (!m) return;
    m.setIcon(pinIcon(p));
    m.setZIndexOffset(selected === p.id ? 1000 : 0);
  });
}

function fitFilter(animate = true) {
  const pts = places.filter(inFilter).map((p) => L.latLng(p.lat, p.lon));
  if (filter === "medine") pts.push(L.latLng(24.4672, 39.6112)); // Mosquée du Prophète, pour se repérer
  if (!pts.length) return;
  map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [40, 150], paddingBottomRight: [40, 270], maxZoom: 15, animate });
}

function renderSheet() {
  const list = places.filter((p) => inFilter(p) && has(p, mapQuery));
  $("#sheetT").textContent = filterTitle();
  $("#sheetN").textContent = plural(list.length, "lieu", "lieux");
  $("#cards").innerHTML = list.length
    ? list
        .map(
          (p) => `<button class="mcard${selected === p.id ? " sel" : ""}${visited[p.id] ? " vis" : ""}" data-card="${esc(p.id)}">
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
  else mapReady = false;
}

function selectPlace(id: string, fromMap = false) {
  if (selected === id && fromMap) return openPlace(id);
  selected = id;
  const p = byId(id);
  if (!p) return;
  if (!inFilter(p)) filter = "all";
  refreshPins();
  renderSheet();
  document.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  if (!fromMap) map.panTo([p.lat, p.lon]);
}

let meMarker: L.Marker | null = null;
const meIcon = () => L.divIcon({ html: '<div class="me"></div>', className: "", iconSize: [18, 18], iconAnchor: [9, 9] });
function setMe(lat: number, lon: number) {
  me = { lat, lon };
  if (!meMarker) meMarker = L.marker([lat, lon], { icon: meIcon(), interactive: false, zIndexOffset: 2000 }).addTo(map);
  else meMarker.setLatLng([lat, lon]);
  dayMe?.setLatLng([lat, lon]);
  renderSheet();
  renderHome();
  renderList();
  if (current) fillFiche(current);
}
function startLocate(quiet = false) {
  if (watchId !== null) return;
  if (!("geolocation" in navigator)) {
    if (!quiet) toast("La localisation n'est pas disponible sur ce téléphone.");
    return;
  }
  $("#locBtn").setAttribute("aria-pressed", "true");
  let first = true;
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      setMe(pos.coords.latitude, pos.coords.longitude);
      if (first && !quiet && tab === "carte") map.setView([pos.coords.latitude, pos.coords.longitude], Math.max(map.getZoom(), 12));
      first = false;
    },
    () => {
      if (!quiet) toast("Localisation refusée : autorise-la dans les réglages du navigateur.");
      stopLocate();
    },
    { enableHighAccuracy: true, maximumAge: 15000 }
  );
}
function stopLocate() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  $("#locBtn").setAttribute("aria-pressed", "false");
}
function toggleLocate() {
  if (watchId !== null) {
    stopLocate();
    me = null;
    meMarker?.remove();
    meMarker = null;
    renderSheet();
    renderHome();
    renderList();
  } else startLocate();
}

// ------------------------------------------------------------ Ma journée
const gmap = (p: Place) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
const amap = (p: Place) => `https://maps.apple.com/?daddr=${p.lat},${p.lon}&q=${encodeURIComponent(p.n)}`;
/** Guidage Google Maps de toutes les étapes restantes (depuis ta position) */
function gmapTrip(stops: Place[]) {
  const last = stops[stops.length - 1];
  const way = stops.slice(0, -1).slice(0, 9).map((p) => `${p.lat},${p.lon}`).join("|");
  return `https://www.google.com/maps/dir/?api=1&destination=${last.lat},${last.lon}${way ? `&waypoints=${encodeURIComponent(way)}` : ""}&travelmode=driving`;
}

let dayMap: L.Map | null = null;
let dayLayer: L.LayerGroup | null = null;
let dayMe: L.Marker | null = null;
let dayRoute: Route | null = null;
let dayRouteKey = "";
let dayEdit = false;

function renderDay() {
  const v = $("#view-journee");
  const stops = planStops();
  if (!stops.length) {
    dayMap?.remove();
    dayMap = null;
    dayMe = null;
    v.innerHTML = `<div class="list-head"><h1>Ma journée</h1></div>
      <div class="day-empty">
        <div class="big-ic">${ico("day")}</div>
        <h2>Aucune visite prévue</h2>
        <p>Choisis les lieux que tu veux voir aujourd'hui : l'appli trace l'itinéraire entre eux et t'accompagne étape par étape.</p>
        <a class="go" href="#planifier">${ico("plus")}Choisir les lieux</a>
      </div>`;
    return;
  }
  const done = stops.filter((p) => plan.arrived[p.id]).length;
  const nx = nextStop();
  const remaining = stops.filter((p) => !plan.arrived[p.id]);
  const total = dayRoute ? `${fmtKm(dayRoute.km)} · ${fmtMin(dayRoute.min)} de route` : stops.length > 1 ? "calcul de l'itinéraire…" : "";
  v.innerHTML = `
    <div class="day-map"><div id="dayMap"></div></div>
    <div class="day-body">
      <div class="day-h">
        <div><h1>Ma journée</h1><p>${plural(stops.length, "étape", "étapes")}${total ? ` · ${total}` : ""}</p></div>
        <button class="ghost" id="dayEditBtn">${dayEdit ? `${ico("check")}OK` : `${ico("edit")}Modifier`}</button>
      </div>
      <div class="track big"><i style="width:${(done / stops.length) * 100}%"></i></div>
      ${remaining.length ? `<a class="go" href="${gmapTrip(remaining)}" target="_blank" rel="noopener">${ico("go")}Lancer le guidage${remaining.length > 1 ? ` (${remaining.length} étapes)` : ""}</a>` : `<div class="done-card">${ico("checkc")}<div><b>Journée terminée</b><span>Toutes les étapes sont faites.</span></div></div>`}
      ${dayEdit ? `<div class="day-tools"><a class="btn2" href="#planifier">${ico("plus")}Ajouter ou retirer des lieux</a><button class="btn2" id="dayOpt">${ico("wand")}Ordre le plus court</button><button class="btn2 danger" id="dayReset">${ico("trash")}Vider la journée</button></div>` : ""}
      <ol class="steps">
        ${stops
          .map((p, i) => {
            const st = plan.arrived[p.id] ? "done" : nx && nx.id === p.id ? "now" : "next";
            const leg = i > 0 ? dayRoute?.legs[i - 1] : null;
            const legTxt = i > 0 ? (leg ? `${fmtKm(leg.km)} · ${fmtMin(leg.min)}` : fmtKm(km(stops[i - 1], p)) + " à vol d'oiseau") : me ? `${dist(p)} de toi` : "Départ";
            return `<li class="step ${st}">
              <div class="rail"><span class="dot">${st === "done" ? ico("check") : i + 1}</span></div>
              <div class="card">
                <small class="leg">${esc(legTxt)}</small>
                <button class="step-main" data-open="${esc(p.id)}">
                  <span class="thumb">${pic(p)}</span>
                  <span class="t"><b>${esc(p.n)}</b><small>${st === "done" ? `Arrivé à ${new Date(plan.arrived[p.id]).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}` : esc(p.area)}</small></span>
                  ${dayEdit ? "" : ico("chev")}
                </button>
                ${dayEdit ? `<div class="step-edit"><button class="round sm" data-up="${i}" aria-label="Monter" ${i === 0 ? "disabled" : ""}>${ico("up")}</button><button class="round sm" data-down="${i}" aria-label="Descendre" ${i === stops.length - 1 ? "disabled" : ""}>${ico("down")}</button><button class="round sm" data-rm="${esc(p.id)}" aria-label="Retirer">${ico("close")}</button></div>` : ""}
                ${!dayEdit && st === "now" ? `<div class="step-acts"><button class="go sm" data-arrive="${esc(p.id)}">${ico("flag")}Je suis arrivé</button><a class="btn2 sm" href="${gmap(p)}" target="_blank" rel="noopener">${ico("go")}Itinéraire</a></div>` : ""}
                ${!dayEdit && st === "done" ? `<button class="undo" data-undo="${esc(p.id)}">Annuler l'arrivée</button>` : ""}
              </div>
            </li>`;
          })
          .join("")}
      </ol>
    </div>`;
  drawDayMap(stops);
  loadDayRoute(stops);
}

function drawDayMap(stops: Place[]) {
  const el = document.getElementById("dayMap");
  if (!el) return;
  if (dayMap) {
    dayMap.stop();
    dayMap.remove();
  }
  dayMap = L.map(el, { zoomControl: false, attributionControl: false, scrollWheelZoom: false });
  L.control.attribution({ position: "bottomright", prefix: false }).addTo(dayMap);
  addBasemap(dayMap);
  dayLayer = L.layerGroup().addTo(dayMap);
  const nx = nextStop();
  if (dayRoute) {
    L.polyline(dayRoute.coords, { color: "#0e3b30", weight: 5, opacity: 0.85 }).addTo(dayLayer);
  } else if (stops.length > 1) {
    L.polyline(stops.map((p) => [p.lat, p.lon] as [number, number]), { color: "#0e3b30", weight: 3, opacity: 0.6, dashArray: "6 8" }).addTo(dayLayer);
  }
  stops.forEach((p, i) => {
    const st = plan.arrived[p.id] ? "vis" : nx && nx.id === p.id ? "sel" : "";
    L.marker([p.lat, p.lon], {
      icon: L.divIcon({ html: `<div class="pin ${st}"><b>${st === "vis" ? "✓" : i + 1}</b></div>`, className: "", iconSize: [34, 34], iconAnchor: [17, 17] }),
      zIndexOffset: st === "sel" ? 1000 : 0,
    })
      .on("click", () => openPlace(p.id))
      .addTo(dayLayer!);
  });
  dayMe = me ? L.marker([me.lat, me.lon], { icon: meIcon(), interactive: false, zIndexOffset: 2000 }).addTo(dayMap) : null;
  const b = L.latLngBounds(stops.map((p) => L.latLng(p.lat, p.lon)));
  const m = dayMap;
  requestAnimationFrame(() => {
    if (m !== dayMap) return; // carte déjà redessinée entre-temps
    m.invalidateSize();
    if (stops.length === 1) m.setView(b.getCenter(), 14, { animate: false });
    else m.fitBounds(b, { padding: [36, 36], maxZoom: 15, animate: false });
  });
}

async function loadDayRoute(stops: Place[]) {
  const key = stops.map((p) => `${p.id}@${p.lat},${p.lon}`).join(">");
  if (key === dayRouteKey) return;
  dayRouteKey = key;
  dayRoute = null;
  if (stops.length < 2) return;
  const r = await fetchRoute(stops);
  if (key !== dayRouteKey || !r) return;
  dayRoute = r;
  if (tab === "journee") renderDay();
}

function arrive(id: string) {
  plan.arrived[id] = Date.now();
  visited[id] = 1;
  savePlan();
  saveVisits();
  renderAllLight();
  openPlace(id, true, true);
}

/** Ordre le plus court (voisin le plus proche), en partant de ta position ou de la 1re étape */
function optimizeOrder() {
  const todo = planStops().filter((p) => !plan.arrived[p.id]);
  const doneIds = plan.stops.filter((id) => plan.arrived[id]);
  if (todo.length < 2) return;
  const out: Place[] = [];
  let from: { lat: number; lon: number } = me || todo[0];
  const pool = [...todo];
  while (pool.length) {
    pool.sort((a, b) => km(from, a) - km(from, b));
    const p = pool.shift()!;
    out.push(p);
    from = p;
  }
  plan.stops = [...doneIds, ...out.map((p) => p.id)];
  savePlan();
}

// ------------------------------------------------------------ Choix des lieux de la journée
let plSel: string[] = [];
function openPlanner() {
  plSel = [...plan.stops].filter((id) => byId(id));
  renderPlanner();
  openOverlay("planner");
}
function renderPlanner() {
  const groups = (Object.keys(ZONES) as Zone[])
    .map((z) => ({ t: ZONES[z], items: places.filter((p) => p.zone === z) }))
    .filter((g) => g.items.length);
  $("#plList").innerHTML = groups
    .map(
      (g) => `<div class="group-t">${g.t}</div>${g.items
        .map((p) => {
          const k = plSel.indexOf(p.id);
          return `<button class="row-lieu pick${k >= 0 ? " on" : ""}" data-pick="${esc(p.id)}" aria-pressed="${k >= 0}">
            <span class="thumb">${pic(p)}</span>
            <span class="t"><b>${esc(p.n)}</b><small>${subLine(p)}</small></span>
            <span class="tick">${k >= 0 ? k + 1 : ""}</span></button>`;
        })
        .join("")}`
    )
    .join("");
  const b = $<HTMLButtonElement>("#plOk");
  b.textContent = plSel.length ? `Valider ma journée (${plural(plSel.length, "lieu", "lieux")})` : "Choisis au moins un lieu";
  b.disabled = !plSel.length;
}

// ------------------------------------------------------------ Fiche
function fillFiche(p: Place) {
  const d = dist(p);
  $("#fMeta").innerHTML = `${d ? `<span>${ico("pin")}${d}</span>` : ""}<span>${esc(p.area)}</span>`;
  const v = !!visited[p.id];
  const b = $("#fVisit");
  b.setAttribute("aria-pressed", String(v));
  b.querySelector("span")!.textContent = v ? "Visité" : "À visiter";
  const inPlan = plan.stops.includes(p.id);
  $("#fPlan").innerHTML = inPlan ? `${ico("check")}Dans ma journée` : `${ico("plus")}Ajouter à ma journée`;
  $("#fPlan").classList.toggle("on", inPlan);
  $("#fEdit").hidden = !editMode;
}

function showFicheTab(t: "histoire" | "acces") {
  $("#segH").setAttribute("aria-selected", String(t === "histoire"));
  $("#segA").setAttribute("aria-selected", String(t === "acces"));
  $("#fStory").hidden = t !== "histoire";
  $("#fAcces").hidden = t !== "acces";
}

function openPlace(id: string, push = true, arrived = false) {
  const p = byId(id);
  if (!p) return;
  current = p;
  $("#fPhoto").innerHTML = `${pic(p, false)}<div class="f-top"><button class="round" id="fBack" aria-label="Retour">${ico("back")}</button>${p.cap ? `<span class="pill-dark">${esc(p.cap)}</span>` : ""}</div>`;
  $("#fBack").addEventListener("click", closeOverlayFromUser);
  $("#fZone").textContent = ZONES[p.zone];
  $("#fNum").textContent = `Lieu ${num(p)} sur ${places.length}`;
  $("#fTitle").textContent = p.n;
  $("#fAr").textContent = p.ar;
  ($("#fGo") as HTMLAnchorElement).href = gmap(p);
  fillFiche(p);
  $("#fStory").innerHTML = p.st.length ? p.st.map((t) => `<p>${esc(t)}</p>`).join("") : `<p class="muted">Pas encore d'histoire pour ce lieu.</p>`;
  $("#fAcces").innerHTML = `
    <dl><dt>Lieu</dt><dd>${esc(p.area)}</dd><dt>GPS</dt><dd>${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</dd></dl>
    ${p.approx ? '<p class="warn">Position approximative : à vérifier sur place.</p>' : ""}
    <a class="btn2" href="${gmap(p)}" target="_blank" rel="noopener">${ico("go")}Itinéraire Google Maps</a>
    <a class="btn2" href="${amap(p)}" target="_blank" rel="noopener">${ico("map")}Ouvrir dans Plans</a>
    <button class="btn2" id="fCopy">${ico("copy")}Copier les coordonnées</button>
    <button class="btn2" id="fOnMap">${ico("pin")}Voir sur la carte de l'appli</button>`;
  showFicheTab("histoire");

  // Étape de la journée : bandeau + bouton « étape suivante »
  const stops = planStops();
  const si = stops.findIndex((s) => s.id === p.id);
  const stepB = $("#fStep"), nextB = $("#fNextStep");
  if (si >= 0) {
    stepB.hidden = false;
    stepB.innerHTML = plan.arrived[p.id]
      ? `${ico("flag")}<span>${arrived ? "Bienvenue ! " : ""}Étape ${si + 1} sur ${stops.length} de ta journée</span>`
      : `${ico("day")}<span>Étape ${si + 1} sur ${stops.length} de ta journée</span>`;
    const nx = nextStop();
    if (plan.arrived[p.id] && nx) {
      nextB.hidden = false;
      nextB.innerHTML = `<small>Étape suivante</small><b>${esc(nx.n)}</b><div class="step-acts"><a class="go sm" href="${gmap(nx)}" target="_blank" rel="noopener">${ico("go")}Y aller</a><a class="btn2 sm" href="#journee">Voir ma journée</a></div>`;
    } else if (plan.arrived[p.id] && !nx) {
      nextB.hidden = false;
      nextB.innerHTML = `<small>C'était la dernière étape</small><b>Journée terminée</b><div class="step-acts"><a class="btn2 sm" href="#journee">Voir ma journée</a></div>`;
    } else nextB.hidden = true;
  } else {
    stepB.hidden = true;
    nextB.hidden = true;
  }

  const i = places.indexOf(p), prev = places[(i + places.length - 1) % places.length], next = places[(i + 1) % places.length];
  const bp = $("#fPrev"), bn = $("#fNext");
  bp.textContent = `← ${prev.n}`;
  bp.dataset.go = prev.id;
  bn.textContent = `${next.n} →`;
  bn.dataset.go = next.id;
  $("#fiche").scrollTop = 0;
  openOverlay("fiche", push ? p.id : null);
}

// ------------------------------------------------------------ Formulaire : ajouter / modifier un lieu
let fmEditing: Place | null = null;
let fmFile: File | null = null;
let fmImg = "";
let fmMap: L.Map | null = null;
let fmPin: L.Marker | null = null;

function openForm(p: Place | null) {
  if (!editMode) return;
  fmEditing = p;
  fmFile = null;
  fmImg = p?.img || "";
  $("#fmT").textContent = p ? "Modifier le lieu" : "Nouveau lieu";
  $<HTMLInputElement>("#fmN").value = p?.n || "";
  $<HTMLInputElement>("#fmAr").value = p?.ar || "";
  $<HTMLSelectElement>("#fmZone").value = p?.zone || "medine";
  $<HTMLInputElement>("#fmArea").value = p?.area || "";
  $<HTMLInputElement>("#fmLat").value = p ? String(p.lat) : "";
  $<HTMLInputElement>("#fmLon").value = p ? String(p.lon) : "";
  $<HTMLInputElement>("#fmApprox").checked = !!p?.approx;
  $<HTMLInputElement>("#fmCap").value = p?.cap || "";
  $<HTMLTextAreaElement>("#fmSt").value = (p?.st || []).join("\n\n");
  $<HTMLInputElement>("#fmFile").value = "";
  $("#fmErr").hidden = true;
  showFormPhoto();
  openOverlay("form", p ? `modifier-${p.id}` : "nouveau-lieu");
  $("#form").scrollTop = 0;
  requestAnimationFrame(() => initFormMap());
}
function showFormPhoto() {
  const hasImg = !!(fmFile || fmImg);
  const src = fmFile ? URL.createObjectURL(fmFile) : fmImg ? imgUrl(fmImg) : "";
  $("#fmPhoto").innerHTML = hasImg ? `<img src="${esc(src)}" alt="Photo du lieu">` : `<div class="ph-empty">${ico("photo")}<span>Pas encore de photo</span></div>`;
  $("#fmPhotoLbl").textContent = hasImg ? "Changer la photo" : "Ajouter une photo";
  $("#fmNoPhoto").hidden = !hasImg;
}
function initFormMap() {
  const lat = parseFloat($<HTMLInputElement>("#fmLat").value), lon = parseFloat($<HTMLInputElement>("#fmLon").value);
  const hasPos = isFinite(lat) && isFinite(lon);
  if (!fmMap) {
    fmMap = L.map("fmMap", { zoomControl: true, attributionControl: false });
    addBasemap(fmMap);
    fmMap.on("click", (e: L.LeafletMouseEvent) => setFormPos(e.latlng.lat, e.latlng.lng, false));
  }
  fmMap.invalidateSize();
  if (hasPos) {
    setFormPos(lat, lon, true);
    fmMap.setView([lat, lon], 14);
  } else {
    fmPin?.remove();
    fmPin = null;
    const z = $<HTMLSelectElement>("#fmZone").value as Zone;
    const ref = places.filter((p) => p.zone === z);
    if (ref.length) fmMap.fitBounds(L.latLngBounds(ref.map((p) => L.latLng(p.lat, p.lon))), { padding: [30, 30], maxZoom: 13 });
    else fmMap.setView([22.9, 39.4], 6);
  }
}
function setFormPos(lat: number, lon: number, keepInputs: boolean) {
  if (!keepInputs) {
    $<HTMLInputElement>("#fmLat").value = lat.toFixed(5);
    $<HTMLInputElement>("#fmLon").value = lon.toFixed(5);
  }
  if (!fmMap) return;
  const icon = L.divIcon({ html: '<div class="pin sel"><b>+</b></div>', className: "", iconSize: [34, 34], iconAnchor: [17, 17] });
  if (!fmPin) {
    fmPin = L.marker([lat, lon], { icon, draggable: true }).addTo(fmMap);
    fmPin.on("dragend", () => {
      const ll = fmPin!.getLatLng();
      setFormPos(ll.lat, ll.lng, false);
    });
  } else fmPin.setLatLng([lat, lon]);
}

async function submitForm(e: Event) {
  e.preventDefault();
  const err = $("#fmErr");
  const n = $<HTMLInputElement>("#fmN").value.trim();
  const area = $<HTMLInputElement>("#fmArea").value.trim();
  const lat = parseFloat($<HTMLInputElement>("#fmLat").value.replace(",", "."));
  const lon = parseFloat($<HTMLInputElement>("#fmLon").value.replace(",", "."));
  const st = $<HTMLTextAreaElement>("#fmSt")
    .value.split(/\n\s*\n/)
    .map((s) => s.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
  const miss: string[] = [];
  if (!n) miss.push("le nom");
  if (!area) miss.push("où il se trouve");
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) miss.push("la position");
  if (!st.length) miss.push("l'histoire");
  if (miss.length) {
    err.textContent = `Il manque ${miss.join(", ")}.`;
    err.hidden = false;
    err.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  err.hidden = true;
  const btn = $<HTMLButtonElement>("#fmOk");
  btn.disabled = true;
  btn.textContent = "Enregistrement…";
  try {
    const id = fmEditing?.id || makeId(n);
    let img = fmImg;
    if (fmFile) {
      btn.textContent = "Envoi de la photo…";
      img = await uploadPhoto(fmFile, id);
    }
    const saved = await savePlace({
      id, n, ar: $<HTMLInputElement>("#fmAr").value.trim(), zone: $<HTMLSelectElement>("#fmZone").value as Zone, area,
      lat, lon, img, cap: $<HTMLInputElement>("#fmCap").value.trim(), st, approx: $<HTMLInputElement>("#fmApprox").checked,
      ordre: fmEditing?.ordre,
    });
    const i = places.findIndex((p) => p.id === saved.id);
    if (i >= 0) places[i] = saved;
    else places.push(saved);
    const wasEdit = !!fmEditing;
    renderAll();
    toast(wasEdit ? "Lieu modifié" : "Lieu ajouté");
    pushed = false;
    location.replace("#" + saved.id); // la fiche remplace le formulaire
    refresh();
  } catch (x) {
    const msg = (x as Error).message || "";
    const bad = /code incorrect/i.test(msg);
    if (bad) {
      editMode = false;
      forgetCode();
      renderList();
    }
    err.textContent = bad ? "Le code d'accès n'est plus valable : réactive le mode édition." : `Enregistrement impossible : ${msg || "vérifie ta connexion"}.`;
    err.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = "Enregistrer";
  }
}

async function removePlace(p: Place) {
  const ok = await ask({ title: `Supprimer « ${p.n} » ?`, text: "Le lieu disparaîtra pour tout le monde. Cette action est définitive.", ok: "Supprimer", danger: true });
  if (!ok) return;
  try {
    await deletePlace(p.id);
    places = places.filter((x) => x.id !== p.id);
    plan.stops = plan.stops.filter((id) => id !== p.id);
    savePlan();
    pushed = false;
    location.replace("#lieux");
    renderAll();
    toast("Lieu supprimé");
  } catch (x) {
    toast(`Suppression impossible : ${(x as Error).message}`);
  }
}

async function toggleEdit() {
  if (editMode) {
    editMode = false;
    forgetCode();
    renderList();
    toast("Mode édition fermé");
    return;
  }
  const code = await ask({ title: "Mode édition", text: "Entre le code d'accès pour ajouter ou modifier des lieux.", ok: "Valider", input: "Code d'accès" });
  if (!code) return;
  try {
    if (await checkCode(code)) {
      editMode = true;
      renderList();
      toast("Mode édition activé");
    } else toast("Code incorrect");
  } catch {
    toast("Impossible de vérifier le code : vérifie ta connexion.");
  }
}

// ------------------------------------------------------------ Navigation (hash) et calques
type Ov = "fiche" | "planner" | "form";
let openOv: Ov | null = null;
let pushed = false;
function openOverlay(o: Ov, hash?: string | null) {
  (["fiche", "planner", "form"] as Ov[]).forEach((k) => $(`#${k}`).classList.toggle("open", k === o));
  openOv = o;
  if (o !== "fiche") current = null;
  if (hash && location.hash !== "#" + hash) {
    pushed = true;
    location.hash = hash;
  }
}
function closeOverlays() {
  (["fiche", "planner", "form"] as Ov[]).forEach((k) => $(`#${k}`).classList.remove("open"));
  openOv = null;
  current = null;
}
function closeOverlayFromUser() {
  if (pushed) {
    pushed = false;
    history.back();
  } else location.hash = tab;
}

function showTab(t: Tab) {
  tab = t;
  (["accueil", "carte", "journee", "lieux"] as Tab[]).forEach((k) => ($(`#view-${k}`).hidden = k !== t));
  document.querySelectorAll<HTMLAnchorElement>(".tabs a").forEach((a) =>
    a.dataset.tab === t ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")
  );
  if (t === "carte") {
    map.invalidateSize();
    if (!mapReady) {
      mapReady = true;
      fitFilter(false);
    }
    setTimeout(() => map.invalidateSize(), 250);
    setTimeout(() => {
      if (anyTile || tab !== "carte") return;
      const a = $("#mapAlert");
      a.textContent = navigator.onLine
        ? "Le fond de carte ne se charge pas sur ce téléphone. Les lieux et l'itinéraire marchent quand même."
        : "Pas de connexion : le fond de carte n'est visible que pour les zones déjà affichées.";
      a.hidden = false;
    }, 7000);
  }
  if (t === "journee") {
    renderDay();
    if (planStops().length) startLocate(true);
  }
}
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === "accueil" || h === "carte" || h === "journee" || h === "lieux") {
    closeOverlays();
    showTab(h);
  } else if (h === "planifier") {
    openPlanner();
  } else if (h === "nouveau-lieu") {
    if (editMode) openForm(null);
    else location.replace("#lieux");
  } else if (h.startsWith("modifier-")) {
    const p = byId(h.slice(9));
    if (p && editMode) openForm(p);
    else location.replace("#lieux");
  } else if (h && byId(h)) {
    openPlace(h, false);
  } else {
    closeOverlays();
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
    showInstall('Installe le guide pour l\'ouvrir même sans connexion. <button class="pri-sm" id="instBtn">Installer</button>');
    $("#instBtn").addEventListener("click", async () => {
      await prompt.prompt();
      $("#installSec").hidden = true;
    });
  });
}

// ------------------------------------------------------------ Événements
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  const ar = t.closest<HTMLElement>("[data-arrive]");
  if (ar) return arrive(ar.dataset.arrive!);
  const open = t.closest<HTMLElement>("[data-open]");
  if (open) return openPlace(open.dataset.open!);
  const un = t.closest<HTMLElement>("[data-undo]");
  if (un) {
    delete plan.arrived[un.dataset.undo!];
    savePlan();
    return renderAllLight();
  }
  const up = t.closest<HTMLElement>("[data-up]"), dn = t.closest<HTMLElement>("[data-down]"), rm = t.closest<HTMLElement>("[data-rm]");
  if (up || dn) {
    const ids = planStops().map((p) => p.id);
    const i = Number(up ? up.dataset.up : dn!.dataset.down), j = up ? i - 1 : i + 1;
    if (j >= 0 && j < ids.length) {
      [ids[i], ids[j]] = [ids[j], ids[i]];
      plan.stops = ids;
      savePlan();
      renderAllLight();
    }
    return;
  }
  if (rm) {
    plan.stops = plan.stops.filter((id) => id !== rm.dataset.rm);
    delete plan.arrived[rm.dataset.rm!];
    savePlan();
    return renderAllLight();
  }
  const pick = t.closest<HTMLElement>("[data-pick]");
  if (pick) {
    const id = pick.dataset.pick!;
    plSel = plSel.includes(id) ? plSel.filter((x) => x !== id) : [...plSel, id];
    return renderPlanner();
  }
  if (t.closest("#dayEditBtn")) {
    dayEdit = !dayEdit;
    return renderDay();
  }
  if (t.closest("#dayOpt")) {
    optimizeOrder();
    toast("Ordre optimisé");
    return renderAllLight();
  }
  if (t.closest("#dayReset")) {
    ask({ title: "Vider ma journée ?", text: "Les étapes prévues seront retirées. Les lieux déjà visités restent marqués.", ok: "Vider", danger: true }).then((ok) => {
      if (!ok) return;
      plan = { stops: [], arrived: {} };
      dayEdit = false;
      savePlan();
      renderAllLight();
    });
  }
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
  selected = c.dataset.card!;
  refreshPins();
  openPlace(c.dataset.card!);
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
$("#editBtn").addEventListener("click", toggleEdit);
$("#addBtn").addEventListener("click", () => openForm(null));

// Fiche
$("#segH").addEventListener("click", () => showFicheTab("histoire"));
$("#segA").addEventListener("click", () => showFicheTab("acces"));
$("#fVisit").addEventListener("click", () => {
  if (!current) return;
  if (visited[current.id]) delete visited[current.id];
  else {
    visited[current.id] = 1;
    toast("Marqué comme visité");
  }
  saveVisits();
  renderAllLight();
});
$("#fPlan").addEventListener("click", () => {
  if (!current) return;
  const id = current.id;
  if (plan.stops.includes(id)) {
    plan.stops = plan.stops.filter((x) => x !== id);
    delete plan.arrived[id];
    toast("Retiré de ta journée");
  } else {
    plan.stops.push(id);
    toast(`Ajouté à ta journée (étape ${plan.stops.length})`);
  }
  savePlan();
  renderAllLight();
});
$("#fModif").addEventListener("click", () => current && openForm(current));
$("#fDel").addEventListener("click", () => current && removePlace(current));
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

// Planificateur
$("#plClose").addEventListener("click", closeOverlayFromUser);
$("#plOk").addEventListener("click", () => {
  const kept = plan.stops.filter((id) => plSel.includes(id));
  const added = plSel.filter((id) => !kept.includes(id));
  plan.stops = [...kept, ...added];
  Object.keys(plan.arrived).forEach((id) => {
    if (!plan.stops.includes(id)) delete plan.arrived[id];
  });
  if (!kept.length && plan.stops.length > 1) optimizeOrder();
  savePlan();
  renderAllLight();
  pushed = false;
  location.replace("#journee");
});

// Formulaire
$("#fmClose").addEventListener("click", closeOverlayFromUser);
$("#fm").addEventListener("submit", submitForm);
$<HTMLInputElement>("#fmFile").addEventListener("change", (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  fmFile = f;
  showFormPhoto();
});
$("#fmNoPhoto").addEventListener("click", () => {
  fmFile = null;
  fmImg = "";
  $<HTMLInputElement>("#fmFile").value = "";
  showFormPhoto();
});
$("#fmHere").addEventListener("click", () => {
  if (!("geolocation" in navigator)) return toast("La localisation n'est pas disponible.");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      setFormPos(pos.coords.latitude, pos.coords.longitude, false);
      fmMap?.setView([pos.coords.latitude, pos.coords.longitude], 16);
    },
    () => toast("Localisation refusée."),
    { enableHighAccuracy: true, timeout: 15000 }
  );
});
["#fmLat", "#fmLon"].forEach((s) =>
  $(s).addEventListener("change", () => {
    const lat = parseFloat($<HTMLInputElement>("#fmLat").value.replace(",", "."));
    const lon = parseFloat($<HTMLInputElement>("#fmLon").value.replace(",", "."));
    if (isFinite(lat) && isFinite(lon)) {
      setFormPos(lat, lon, true);
      fmMap?.setView([lat, lon], 14);
    }
  })
);

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("#dlg").hidden) return $("#dlgNo").click();
  if (openOv) closeOverlayFromUser();
});

// ------------------------------------------------------------ Rendu global et synchro
/** Rendu sans reconstruire les points de la carte (changement d'état local) */
function renderAllLight() {
  renderHome();
  renderList();
  renderSheet();
  refreshPins();
  if (tab === "journee") renderDay();
  if (current && openOv === "fiche") fillFiche(current);
}
/** Rendu complet (la liste des lieux a changé) */
function renderAll() {
  rebuildMarkers();
  dayRouteKey = "";
  renderAllLight();
  if (openOv === "planner") renderPlanner();
}
async function refresh() {
  const fresh = await fetchPlaces();
  if (!fresh) return;
  const sig = (l: Place[]) => JSON.stringify(l.map((p) => [p.id, p.n, p.lat, p.lon, p.img, p.st, p.zone, p.ar, p.area, p.cap, p.approx]));
  const changed = sig(places) !== sig(fresh);
  places = fresh;
  if (changed) {
    renderAll();
    if (current && openOv === "fiche" && byId(current.id)) openPlace(current.id, false);
  }
}

// ------------------------------------------------------------ Démarrage
rebuildMarkers();
renderAllLight();
route();
refresh();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refresh();
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {});
    // Dès la 1re visite, on met en cache les fichiers déjà chargés (JS, CSS, polices) pour le mode hors ligne.
    navigator.serviceWorker.ready.then(async () => {
      try {
        const cache = await caches.open("ziyarat-v11");
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin) || u.includes("fonts.g"));
        await Promise.all([location.href.split("#")[0], ...urls].map((u) => cache.add(u).catch(() => {})));
      } catch {}
    });
  });
}
