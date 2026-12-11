// Persistent Storage Cache & Scoreboard Sync for TankCity
// - Caches user-supplied .nes ROM in IndexedDB
// - Strictly excludes cheated runs from scoreboard
// - Tracks and displays score date & time (updated_at ISO 8601)

const DB_NAME = "TankCityDB";
const STORE_NAME = "roms";
const KEY_NAME = "tc_player_name";
const KEY_SCORES = "tc_scoreboard";
const KEY_KEYS = "tc_keybindings";
const KEY_LAYOUT = "tc_layout";

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("No IndexedDB"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheRom(bytes) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(bytes, "last_rom");
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = rej; });
  } catch { /* ignore */ }
}

export async function loadCachedRom() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get("last_rom");
    return await new Promise((res, rej) => { req.onsuccess = () => res(req.result || null); req.onerror = rej; });
  } catch {
    return null;
  }
}

export async function clearCachedRom() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete("last_rom");
  } catch { /* ignore */ }
}

export function getPlayerName() {
  try { return localStorage.getItem(KEY_NAME) || ""; } catch { return ""; }
}

export function setPlayerName(name) {
  try { localStorage.setItem(KEY_NAME, name.trim().slice(0, 12).toUpperCase()); } catch { /* ignore */ }
}

function readJsonList(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonList(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* ignore */ }
}

function mergeScores(...lists) {
  const map = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.name || item.cheated) continue;
      const name = String(item.name).trim().slice(0, 12).toUpperCase();
      const score = Number(item.score) || 0;
      const stage = Math.max(1, Number(item.stage) || 1);
      const updated_at = item.updated_at || null;
      if (!name || score <= 0) continue;
      const prev = map.get(name);
      if (!prev || score > prev.score) {
        map.set(name, { name, score, stage, updated_at: updated_at || prev?.updated_at || null });
      } else if (prev && score === prev.score && updated_at && !prev.updated_at) {
        prev.updated_at = updated_at;
      }
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}

export function getScoreboard() {
  return mergeScores(readJsonList(KEY_SCORES));
}

export async function fetchGlobalScores() {
  return { online: false, scores: getScoreboard() };
}

export function recordScore(name, score, stage, cheated = false, _onUpdate = null) {
  if (cheated) return getScoreboard();
  const cleanName = (name || "").trim().slice(0, 12).toUpperCase();
  if (!cleanName || score <= 0) return getScoreboard();

  const nowIso = new Date().toISOString();
  const entry = { name: cleanName, score, stage: Math.max(1, stage || 1), updated_at: nowIso };
  const top = mergeScores(getScoreboard(), [entry]);
  writeJsonList(KEY_SCORES, top);
  return top;
}

export function getSavedKeybindings() {
  try {
    const raw = localStorage.getItem(KEY_KEYS);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveKeybindings(map, layout) {
  try {
    localStorage.setItem(KEY_KEYS, JSON.stringify(map));
    localStorage.setItem(KEY_LAYOUT, layout);
  } catch { /* ignore */ }
}

export function getSavedLayout() {
  try { return localStorage.getItem(KEY_LAYOUT) || "AZERTY"; } catch { return "AZERTY"; }
}
