// Données partagées : lieux dans Supabase (projet de l'appli gdc, tables ziyarat_*), comme l'appli rappels.
// Lecture libre ; ajout / modification / suppression via des fonctions qui vérifient le code d'accès.
import { PLACES as BUNDLED, type Place, type Zone } from "./data";

export const SUPABASE_URL = "https://mqeiqlqwmktrrgjzrshz.supabase.co";
const SUPABASE_KEY = "sb_publishable_0mt-3rvdmw0FUYRd8CZuUg_qyTkU0Ey";
const HEADERS = { apikey: SUPABASE_KEY, "Content-Type": "application/json" };
const BUCKET = "ziyarat-photos";
const CACHE_KEY = "ziyarat-lieux-cache";
const CODE_KEY = "ziyarat-code";

interface Row {
  id: string; n: string; ar: string; zone: Zone; area: string; lat: number; lon: number;
  img: string; cap: string | null; st: string[]; approx: boolean; ordre: number;
}

const fromRow = (r: Row): Place => ({
  id: r.id, n: r.n, ar: r.ar || "", zone: r.zone, area: r.area || "", lat: r.lat, lon: r.lon,
  img: r.img || "", cap: r.cap || undefined, st: Array.isArray(r.st) ? r.st : [],
  approx: r.approx ? 1 : undefined, ordre: r.ordre,
  // réglages d'affichage des lieux d'origine (décalage des deux puits qui se touchent)
  ...pick(BUNDLED.find((b) => b.id === r.id)),
});
function pick(b?: Place) {
  return b ? { side: b.side, dx: b.dx, dy: b.dy } : { side: "r" as const };
}

/** Lieux connus tout de suite (dernière copie gardée sur le téléphone, sinon ceux livrés avec l'appli) */
export function cachedPlaces(): Place[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Row[];
      if (Array.isArray(list) && list.length) return list.map(fromRow);
    }
  } catch {}
  return BUNDLED.map((p, i) => ({ ...p, ordre: i + 1 }));
}

/** Lieux à jour depuis Supabase (null si pas de réseau) */
export async function fetchPlaces(): Promise<Place[] | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/ziyarat_lieux?select=*&order=ordre,created_at`, { headers: HEADERS, cache: "no-store" });
    if (!res.ok) return null;
    const rows = (await res.json()) as Row[];
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(rows));
    } catch {}
    return rows.map(fromRow);
  } catch {
    return null;
  }
}

async function rpc<T>(fn: string, args: object): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: HEADERS, body: JSON.stringify(args) });
  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try {
      const j = await res.json();
      if (j?.message) msg = j.message;
    } catch {}
    throw new Error(msg);
  }
  const txt = await res.text();
  return (txt ? JSON.parse(txt) : null) as T;
}

// ------------------------------------------------------------ Code d'accès (mode édition)
export const savedCode = () => {
  try {
    return localStorage.getItem(CODE_KEY) || "";
  } catch {
    return "";
  }
};
export async function checkCode(code: string): Promise<boolean> {
  const ok = await rpc<boolean>("ziyarat_check_code", { p_code: code });
  if (ok) {
    try {
      localStorage.setItem(CODE_KEY, code);
    } catch {}
  }
  return !!ok;
}
export function forgetCode() {
  try {
    localStorage.removeItem(CODE_KEY);
  } catch {}
}

// ------------------------------------------------------------ Écriture
export interface PlaceInput {
  id: string; n: string; ar: string; zone: Zone; area: string; lat: number; lon: number;
  img: string; cap: string; st: string[]; approx: boolean; ordre?: number;
}
export async function savePlace(p: PlaceInput): Promise<Place> {
  const row = await rpc<Row>("ziyarat_save_lieu", { p_code: savedCode(), p_lieu: p });
  return fromRow(row);
}
export async function deletePlace(id: string): Promise<void> {
  await rpc("ziyarat_delete_lieu", { p_code: savedCode(), p_id: id });
}

/** Réduit la photo (1600 px max, JPEG) puis l'envoie ; renvoie son adresse publique */
export async function uploadPhoto(file: File, id: string): Promise<string> {
  const blob = await shrink(file);
  const path = `${id}-${Date.now().toString(36)}.jpg`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "image/jpeg", "x-upsert": "false" },
    body: blob,
  });
  if (!res.ok) throw new Error("La photo n'a pas pu être envoyée.");
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}

async function shrink(file: File): Promise<Blob> {
  const max = 1600;
  let bmp: ImageBitmap | HTMLImageElement;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  } catch {
    bmp = await new Promise<HTMLImageElement>((ok, ko) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = ko;
      im.src = URL.createObjectURL(file);
    });
  }
  const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement("canvas");
  c.width = Math.round(w0 * k);
  c.height = Math.round(h0 * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Photo illisible"))), "image/jpeg", 0.82));
}

/** Identifiant lisible à partir du nom (ex. « Mont Ouhoud » → mont-ouhoud-k3f) */
export function makeId(name: string) {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "lieu";
  return `${base}-${Math.random().toString(36).slice(2, 5)}`;
}

// ------------------------------------------------------------ Itinéraire routier (OSRM, service public de démonstration)
export interface Route { coords: [number, number][]; km: number; min: number; legs: { km: number; min: number }[] }
export async function fetchRoute(pts: { lat: number; lon: number }[]): Promise<Route | null> {
  if (pts.length < 2) return null;
  const key = "ziyarat-route:" + pts.map((p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(";");
  try {
    const hit = localStorage.getItem(key);
    if (hit) return JSON.parse(hit);
  } catch {}
  try {
    const path = pts.map((p) => `${p.lon},${p.lat}`).join(";");
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`);
    if (!res.ok) return null;
    const j = await res.json();
    const r = j.routes?.[0];
    if (!r) return null;
    const out: Route = {
      coords: r.geometry.coordinates.map((c: [number, number]) => [c[1], c[0]]),
      km: r.distance / 1000,
      min: r.duration / 60,
      legs: r.legs.map((l: { distance: number; duration: number }) => ({ km: l.distance / 1000, min: l.duration / 60 })),
    };
    try {
      localStorage.setItem(key, JSON.stringify(out));
    } catch {}
    return out;
  } catch {
    return null;
  }
}
