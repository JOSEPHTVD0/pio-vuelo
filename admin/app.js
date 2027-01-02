import { PIO_ADMIN_FIREBASE } from './firebase-config.js';
import { MASTER_CATALOG, refreshMaster, drawItem } from './catalog-master.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  sendPasswordResetEmail,
  connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore,
  collection,
  getDocs,
  getDoc,
  doc,
  setDoc,
  updateDoc,
  deleteField,
  deleteDoc,
  query,
  orderBy,
  limit,
  where,
  onSnapshot,
  runTransaction,
  connectFirestoreEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import {
  getDatabase,
  ref,
  set,
  push,
  get,
  remove,
  update,
  onValue,
  connectDatabaseEmulator,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

const app = initializeApp(PIO_ADMIN_FIREBASE.config);
const auth = getAuth(app);
const db = getFirestore(app);
const rtdb = getDatabase(app);

// Modo emulador local (tools/test-server.js con PIO_EMULATORS=1): el panel
// nunca toca producción salvo que PIO_ADMIN_FIREBASE.emulators exista, lo
// que solo ocurre cuando ese servidor de pruebas sirve esta configuración.
if (PIO_ADMIN_FIREBASE.emulators) {
  const emu = PIO_ADMIN_FIREBASE.emulators;
  try {
    if (emu.auth) connectAuthEmulator(auth, emu.auth, { disableWarnings: true });
  } catch (e) {
    /* ya conectado */
  }
  try {
    if (emu.firestore) {
      const hp = String(emu.firestore).split(':');
      connectFirestoreEmulator(db, hp[0], Number(hp[1] || 8080));
    }
  } catch (e) {
    /* ya conectado */
  }
  try {
    if (emu.database) {
      const hp = String(emu.database).split(':');
      connectDatabaseEmulator(rtdb, hp[0], Number(hp[1] || 9000));
    }
  } catch (e) {
    /* ya conectado */
  }
}

const $ = (id) => document.getElementById(id);
let me = null;
let role = '';
let currentPlayer = null;
let currentSection = 'players';

function toast(msg, bad = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (bad ? ' err' : '');
  el.textContent = msg;
  $('toastWrap').appendChild(el);
  setTimeout(() => el.remove(), 3800);
}
function esc(s) {
  return String(s == null ? '' : s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}
function fmt(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return isNaN(d.getTime()) ? String(ts) : d.toLocaleString();
}
// datetime-local <-> ms epoch, para que el admin no tenga que escribir epochs a mano
function msToLocalInput(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return (
    d.getFullYear() +
    '-' +
    pad(d.getMonth() + 1) +
    '-' +
    pad(d.getDate()) +
    'T' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  );
}
function localInputToMs(str) {
  if (!str) return 0;
  const t = new Date(str).getTime();
  return Number.isFinite(t) ? t : 0;
}
function confirmAsk(title, body) {
  $('modalTitle').textContent = title;
  $('modalBody').textContent = body;
  $('modal').classList.remove('hidden');
  return new Promise((resolve) => {
    const done = (ok) => {
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      resolve(ok);
    };
    $('modalOk').onclick = () => done(true);
    $('modalCancel').onclick = () => done(false);
  });
}

/* ---------- Selector múltiple de recompensas (catálogo enorme) ----------
   Un solo componente reutilizable para Eventos y Pases: el admin elige
   tantos objetos como quiera (skins, sombreros, estelas, herramientas o
   recompensas genéricas de monedas/XP) y los combina en una sola llamada.
   openRewardPicker(selecciónInicial, onConfirm) abre el modal; onConfirm
   recibe el array final [{type,id,qty}] cuando el admin confirma. */
function rewardCatalogFor(tab) {
  return MASTER_CATALOG[tab] || [];
}
// Los canvas no viajan en innerHTML: se deja un hueco y se dibuja después.
function artSlot(type, id, w, h) {
  return `<canvas data-art="${type}|${esc(id)}|${w}|${h}" width="${w}" height="${h}"></canvas>`;
}
const artSeen =
  typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((list) =>
        list.forEach((e) => {
          if (!e.isIntersecting) return;
          artSeen.unobserve(e.target);
          paintArt(e.target);
        }),
      )
    : null;
function paintArt(cv) {
  const [type, id, w, h] = cv.dataset.art.split('|');
  const def = artDef(type, id);
  if (def) drawItem(cv, type, def, Number(w), Number(h));
}
function artDef(type, id) {
  const D = window.DAT;
  const list = { skin: D.SKINS, hat: D.HATS, fx: D.EFFECTS, tool: D.TOOLS, map: D.MAPS, decor: D.DECOR, egg: D.EGGS }[type] || [];
  return list.find((o) => o.id === id || o.key === id) || null;
}
// Pinta los huecos en cuanto aparecen en pantalla (hay más de 300 artículos).
new MutationObserver((muts) => {
  muts.forEach((m) =>
    m.addedNodes.forEach((n) => {
      if (n.nodeType !== 1) return;
      const list = n.matches('[data-art]') ? [n] : n.querySelectorAll('[data-art]');
      list.forEach((cv) => (artSeen ? artSeen.observe(cv) : paintArt(cv)));
    }),
  );
}).observe(document.body, { childList: true, subtree: true });
function itemChip(r, extra = '') {
  const def = findCatalogDef(r.type, r.id);
  const art = def ? (r.type === 'tool' ? def.icon + ' ' : artSlot(r.type, r.id, 40, 28)) : '🎁 ';
  return `<span class="reward-chip">${art}${esc(def ? def.name : r.id)}${extra}</span>`;
}
const qtyText = (r) => (r.type === 'tool' && r.qty > 1 ? ' x' + r.qty : '');
// Un exclusivo nunca se mezcla con lo normal: cada lista va en tres grupos.
const ITEM_GROUPS = [
  ['🔒 Exclusivos reservados: solo salen si tú los habilitas', 'excl', (o) => o.reserved],
  ['💎 Exclusivos de pases y eventos', 'excl', (o) => o.special && !o.reserved],
  ['🛒 Normales', 'sale', (o) => !o.special],
];
const groupedItems = (items, cell) =>
  ITEM_GROUPS.map(([title, cls, test]) => {
    const list = items.filter(test);
    return list.length ? `<div class="item-sec ${cls}">${title} · ${list.length}</div>` + list.map(cell).join('') : '';
  }).join('');
const exclusiveTag = (o, price) =>
  o.exclusive ? (o.reserved ? '🔒 Reservado' : o.origin) : (o.special ? '🟢 En la tienda · ' : '') + num(price) + ' 🪙';
// Botones Todo / Exclusivos / Normales.
function wireSeg(id, onPick, start = '') {
  const btns = $(id).querySelectorAll('[data-kind]');
  btns.forEach((b) => {
    b.onclick = () => {
      btns.forEach((x) => x.classList.toggle('active', x === b));
      onPick(b.dataset.kind);
    };
  });
  btns.forEach((x) => x.classList.toggle('active', x.dataset.kind === start));
}

/* Cambios del catálogo aplicados también aquí, en vivo: lo que se ve en el
   panel (nombre, colores, exclusividad, objetos nuevos) es lo que ve el juego. */
const LIVE_CATALOG = ['skins', 'hats', 'effects', 'maps', 'tools', 'eggs', 'decor'];
const catDocs = {};
let catUnsubs = [];
function applyPanelCatalog() {
  const all = {};
  LIVE_CATALOG.forEach((t) => {
    all[t] = {};
    Object.entries(catDocs[t] || {}).forEach(([id, v]) => {
      const e = window.DAT.catalogEntry(t, v, id);
      all[t][e.id] = e;
    });
  });
  window.DAT.applyAdminCatalog(all);
  refreshMaster();
}
function watchCatalog() {
  catUnsubs.forEach((u) => u());
  catUnsubs = LIVE_CATALOG.map((t) =>
    onSnapshot(
      collection(db, 'catalog', t, 'items'),
      (snap) => {
        catDocs[t] = {};
        snap.docs.forEach((d) => (catDocs[t][d.id] = d.data()));
        applyPanelCatalog();
        if (currentSection === 'catalog' && $('catType').value === t && !catalogBusy) loadCatalog(true);
        if (currentSection === 'exclusives' && exType === t) renderExclusives();
      },
      () => {},
    ),
  );
}
// Busca la definición (nombre/ícono) de una recompensa elegida, por su type+id.
function findCatalogDef(type, id) {
  const key = type === 'hat' ? 'hats' : type === 'tool' ? 'tools' : type === 'fx' ? 'fx' : 'skins';
  return (MASTER_CATALOG[key] || []).find((o) => o.id === id) || null;
}
function openRewardPicker(initial, onConfirm) {
  let selection = (initial || []).map((r) => ({
    type: r.type,
    id: r.id,
    qty: r.qty || 1,
  }));
  let tab = 'skins';
  let q = '';
  let kind = '';
  const modal = $('rewardModal');
  wireSeg('rewardKind', (k) => {
    kind = k;
    renderList();
  });
  const listEl = $('rewardList');
  const selEl = $('rewardSelected');
  function isSel(type, id) {
    return selection.some((s) => s.type === type && s.id === id);
  }
  function toggle(type, id, btn) {
    const i = selection.findIndex((s) => s.type === type && s.id === id);
    if (i === -1) selection.push({ type, id, qty: 1 });
    else selection.splice(i, 1);
    btn.classList.toggle('on', i === -1); // sin redibujar: la lista no salta
    renderSelected();
  }
  function renderSelected() {
    if (!selection.length) {
      selEl.innerHTML = '<span class="muted">Nada seleccionado todavía</span>';
      return;
    }
    selEl.innerHTML = selection
      .map((s, i) => {
        const qtyBox =
          s.type === 'tool'
            ? `<input type="number" min="1" max="20" value="${s.qty || 1}" class="rw-qty" data-rw-qty="${i}">`
            : '';
        return itemChip(s, `${qtyBox}<button type="button" data-rw-rm="${i}">✕</button>`);
      })
      .join('');
    selEl.querySelectorAll('[data-rw-rm]').forEach((b) => {
      b.onclick = () => {
        selection.splice(Number(b.dataset.rwRm), 1);
        renderList();
        renderSelected();
      };
    });
    selEl.querySelectorAll('[data-rw-qty]').forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.rwQty);
        selection[idx].qty = Math.max(1, Math.min(20, num(inp.value, 1)));
      };
    });
  }
  function renderList() {
    const items = rewardCatalogFor(tab).filter(
      (o) =>
        (!q || o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q)) &&
        (!kind || (kind === 'excl') === o.special),
    );
    const cell = (o) =>
      `<button type="button" class="reward-opt${o.special ? ' excl' : ''}${isSel(o.type, o.id) ? ' on' : ''}" data-rw-pick="${o.type}|${esc(o.id)}"><span class="item-art">${artSlot(o.type, o.id, 96, 64)}</span>${esc(o.name)}<small>${esc(exclusiveTag(o, o.def.price))}</small></button>`;
    listEl.innerHTML =
      groupedItems(items, cell) || '<span class="muted">Sin resultados</span>';
    listEl.querySelectorAll('[data-rw-pick]').forEach((b) => {
      b.onclick = () => {
        const [type, id] = b.dataset.rwPick.split('|');
        toggle(type, id, b);
      };
    });
  }
  $('rewardTabs')
    .querySelectorAll('[data-rw-tab]')
    .forEach((b) => {
      b.onclick = () => {
        tab = b.dataset.rwTab;
        $('rewardTabs')
          .querySelectorAll('[data-rw-tab]')
          .forEach((x) => x.classList.toggle('active', x === b));
        renderList();
      };
    });
  $('rewardSearch').value = '';
  $('rewardSearch').oninput = () => {
    q = $('rewardSearch').value.trim().toLowerCase();
    renderList();
  };
  tab = 'skins';
  $('rewardTabs')
    .querySelectorAll('[data-rw-tab]')
    .forEach((x) => x.classList.toggle('active', x.dataset.rwTab === 'skins'));
  renderList();
  renderSelected();
  modal.classList.remove('hidden');
  const close = () => modal.classList.add('hidden');
  $('rewardCancel').onclick = () => {
    close();
  };
  $('rewardOk').onclick = () => {
    close();
    onConfirm(selection.slice());
  };
}
function rewardChipsHtml(rewards) {
  if (!Array.isArray(rewards) || !rewards.length) return '';
  return rewards
    .map((r) => {
      const def = findCatalogDef(r.type, r.id);
      if (!def) return '';
      return ' ' + itemChip(r, qtyText(r));
    })
    .join('');
}

async function audit(action, targetType, targetId, summary, details = '', severity = 'info') {
  if (!me) return;
  if (action === 'configuracion') {
    formDirty = false;
    configSavedAt = Date.now();
  }
  try {
    await setDoc(doc(collection(db, 'adminAudit')), {
      at: Date.now(),
      actorUid: me.uid,
      actorEmail: me.email || '',
      actorRole: role,
      action,
      targetType,
      targetId: String(targetId || ''),
      summary: String(summary || ''),
      details: String(details || ''),
      severity,
    });
  } catch (e) {
    if (role !== 'support') toast('No se pudo registrar la auditoría: ' + e.message, true);
  }
}

/* ---------- Utilidades de progreso (accounts/{uid}.save) ---------- */
function blankSave(name) {
  return {
    v: 1,
    coins: 0,
    coinsEarned: 0,
    parts: 0,
    level: 1,
    xp: 0,
    stats: {
      best: 0,
      flights: 0,
      pipes: 0,
      dist: 0,
      timePlayed: 0,
      coinsGot: 0,
    },
    items: {},
    toolUp: {},
    toolMode: {},
    toolDur: {},
    dailyC: { date: '', best: 0, played: false },
    dailyH: {},
    maxCombo: 0,
    achieved: [],
    skin: 'classic',
    skinsOwned: [{ id: 'classic' }],
    hat: null,
    hatsOwned: [],
    fx: 'fx-none',
    fxOwned: [{ id: 'fx-none' }],
    map: 'day',
    mapsOwned: [{ id: 'day' }],
    set: {
      sfx: true,
      music: true,
      vib: true,
      diff: 'normal',
      gfx: 'auto',
      mode: 'free',
    },
    tutorialDone: true,
    registrationPrompted: true,
    history: [],
    dailyM: { date: '', claimed: [] },
    weeklyM: { week: '', claimed: [] },
    specialM: { claimed: [] },
    passClaimed: [],
    passSeason: '',
    passPremiumSeason: '',
    passPremiumClaimed: [],
    seasonClaimed: [],
    dailyStreak: 0,
    firstRun: false,
    profile: { id: '', name: name || 'Jugador', created: Date.now() },
    players: [],
    runs: [],
    matchLog: [],
    shields: 0,
    nest: {
      decor: {
        bg: 'bg-cielo',
        floor: 'fl-pasto',
        poster: 'po-estrella',
        rug: 'rug-nada',
        plant: 'pl-nada',
        light: 'li-nada',
        prop: 'pr-nada',
      },
      decorOwned: ['bg-cielo', 'fl-pasto', 'po-estrella', 'rug-nada', 'pl-nada', 'li-nada', 'pr-nada'],
      eggs: [],
    },
  };
}
async function loadSave(uid) {
  const snap = await getDoc(doc(db, 'accounts', uid));
  if (!snap.exists()) return { data: blankSave(''), exists: false, meta: null };
  const d = snap.data();
  try {
    return { data: JSON.parse(d.save || '{}'), exists: true, meta: d };
  } catch (_) {
    return { data: blankSave(''), exists: true, meta: d, broken: true };
  }
}
async function writeSave(uid, save, meta, extra) {
  const uidDoc = meta && meta.uid === uid ? meta.uid : uid;
  await setDoc(
    doc(db, 'accounts', uid),
    {
      uid: uidDoc,
      username: String(save.profile?.name || save.username || meta?.username || 'Jugador').slice(
        0,
        16,
      ),
      nameKey: String(meta?.nameKey || (save.profile?.name || 'jugador').toLowerCase()),
      save: JSON.stringify(save),
      saveLevel: Math.max(1, Math.min(999, num(save.level, 1))),
      saveBest: Math.max(
        0,
        Math.min(10000000, num(save.stats?.best != null ? save.stats.best : save.best, 0)),
      ),
      saveFlights: Math.max(
        0,
        Math.min(
          100000000,
          num(save.stats?.flights != null ? save.stats.flights : save.flights, 0),
        ),
      ),
      saveAt: Date.now(),
      updatedAt: Date.now(),
      schema: 1,
      ...(extra || {}),
    },
    { merge: true },
  );
}
// Marca la cuenta como reiniciada por el panel: el cliente (js/cloud.js ->
// bootAccount/login) lo trata como una orden directa y aplica el progreso en
// blanco sin comparar nada ni preguntarle al jugador. Sin esto, el dispositivo
// del jugador conserva su progreso viejo en caché y, al no coincidir con la
// copia reiniciada, el juego le pregunta "¿qué progreso usar?" cada vez que
// abre la partida: si alguna vez elige "este dispositivo" el reinicio se
// deshace solo, y mientras tanto parece quedarse en un bucle de carga.
function resetMarker() {
  return { resetAt: Date.now() };
}
// Diferencias entre dos guardados, en el formato que entiende el juego
// (SAVE.applyPanelOps): '+' suma, '=' fija, 'a'/'r' añade/quita de una lista y
// 'x' borra. El juego las aplica sobre su progreso, sin perder lo jugado.
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const listKey = (e) => (e && typeof e === 'object' ? 'i:' + e.id : 'v:' + e);
const isKeyed = (l) => l.every((e) => (isObj(e) ? e.id != null : true));
function diffSave(a, b, path, out, exact) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.forEach((k) => {
    if (!path.length && (k === 'panelOps' || k === 'panelDone' || k === 'panelName')) return;
    const p = path.concat(k);
    const x = a[k];
    const y = b[k];
    if (JSON.stringify(x) === JSON.stringify(y)) return;
    if (y === undefined) out.push(['x', p]);
    else if (typeof y === 'number' && !exact) out.push(['+', p, y - num(x)]);
    else if (Array.isArray(y) && isKeyed(y) && isKeyed(Array.isArray(x) ? x : [])) {
      const old = Array.isArray(x) ? x : [];
      const had = new Set(old.map(listKey));
      const has = new Set(y.map(listKey));
      const add = y.filter((e) => !had.has(listKey(e)));
      const del = old.filter((e) => !has.has(listKey(e)));
      if (del.length) out.push(['r', p, del]);
      if (add.length) out.push(['a', p, add]);
    } else if (isObj(y)) diffSave(isObj(x) ? x : {}, y, p, out, exact);
    else out.push(['=', p, y]);
  });
}
// opts.exact: los números se fijan tal cual en vez de sumarse a lo jugado.
async function patchSave(uid, label, fn, opts) {
  const cur = await loadSave(uid);
  const before = JSON.parse(JSON.stringify(cur.data));
  const next = fn(cur.data);
  if (!next || typeof next !== 'object') throw new Error('La copia de progreso no es válida');
  const d = [];
  diffSave(before, next, [], d, opts && opts.exact);
  if (d.length) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    next.panelOps = (Array.isArray(next.panelOps) ? next.panelOps : []).concat([{ id, d }]).slice(-50);
    next.panelDone = (Array.isArray(next.panelDone) ? next.panelDone : []).concat([id]).slice(-200);
  }
  await writeSave(uid, next, cur.meta);
  await audit(label, 'account', uid, 'Modificó la copia de progreso');
  return next;
}
function syncProfileSummary(uid, patch) {
  return updateDoc(doc(db, 'players', uid), {
    ...patch,
    updatedAt: Date.now(),
  }).catch(() => null);
}
function logTool(text) {
  const el = $('toolsLog');
  if (!el) return;
  el.value = '[' + new Date().toLocaleTimeString() + '] ' + text + '\n' + el.value;
}
function sortDocs(docs, key, desc = true) {
  return docs.slice().sort((a, b) => {
    const d = desc ? -1 : 1;
    return (num(a[key]) - num(b[key])) * d;
  });
}
function dateStr(d) {
  return d.toISOString().slice(0, 10);
}

function showOnly(id) {
  $('login').classList.add('hidden');
  $('denied').classList.add('hidden');
  $('app').classList.add('hidden');
  if (id) $(id).classList.remove('hidden');
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginError').classList.add('hidden');
  $('loginBtn').disabled = true;
  try {
    await signInWithEmailAndPassword(auth, $('loginEmail').value.trim(), $('loginPass').value);
  } catch (err) {
    $('loginError').textContent = err.message || 'No se pudo iniciar sesión';
    $('loginError').classList.remove('hidden');
  } finally {
    $('loginBtn').disabled = false;
  }
});
$('logoutBtn').onclick = () => signOut(auth);
$('deniedOut').onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    showOnly('login');
    me = null;
    role = '';
    catUnsubs.forEach((u) => u());
    catUnsubs = [];
    return;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    const data = snap.exists() ? snap.data() : null;
    if (!data || data.active !== true) {
      me = user;
      $('deniedUid').textContent = 'UID: ' + user.uid;
      showOnly('denied');
      return;
    }
    me = user;
    role = data.role || 'support';
    $('whoEmail').textContent = user.email || user.uid;
    $('whoRole').textContent = role.toUpperCase();
    await loadMyPerms();
    showOnly('app');
    watchCatalog();
    refreshAll();
  } catch (e) {
    toast('Error verificando permisos: ' + e.message, true);
  }
});

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentSection = btn.dataset.section;
    const titles = {
      control: 'Centro de control',
      mproom: 'Salas en vivo',
      mpcfg: 'Arena y modos online',
      calendar: 'Calendario de eventos',
      alerts: 'Alertas automáticas',
      reports: 'Reportes de jugadores',
      support: 'Centro de soporte',
      templates: 'Plantillas de mensajes y eventos',
      sales: 'Ranking de ventas',
      uicfg: 'Interfaz y secciones',
      bcast: 'Mensajes masivos',
      guide: 'Guía: qué puedo editar',
      players: 'Jugadores',
      maint: 'Mantenimiento y control total',
      analytics: 'Analíticas y estadísticas',
      rankings: 'Rankings y récords',
      economy: 'Economía y recompensas',
      events: 'Eventos',
      tourneys: 'Torneos',
      news: 'Novedades y avisos',
      coupons: 'Cupones',
      seasons: 'Pases y temporada',
      challenges: 'Desafíos diarios',
      catalog: 'Catálogo',
      exclusives: 'Artículos exclusivos',
      sanctions: 'Sanciones',
      config: 'Avisos y configuración',
      audit: 'Auditoría y roles',
      tools: 'Herramientas',
      account: 'Mi cuenta',
    };
    $('sectionTitle').textContent = titles[currentSection] || '';
    document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'));
    $('view-' + currentSection).classList.remove('hidden');
    loadSection();
  };
});
$('refreshBtn').onclick = () => {
  refreshAll();
  toast('Datos actualizados');
};
if ($('navFilter')) {
  $('navFilter').addEventListener('input', () => {
    const q = $('navFilter').value.trim().toLowerCase();
    // Oculta también las etiquetas de grupo (Jugadores, Contenido…) cuando
    // ningún botón de ese grupo coincide con la búsqueda, para no dejar
    // encabezados sueltos sin nada debajo en el menú deslizable.
    const nodes = Array.from(document.querySelectorAll('nav > *'));
    let groupLabel = null;
    let groupHasMatch = false;
    const showGroup = () => {
      if (groupLabel) groupLabel.style.display = groupHasMatch ? '' : 'none';
    };
    nodes.forEach((el) => {
      if (el.classList.contains('nav-group-label')) {
        showGroup();
        groupLabel = el;
        groupHasMatch = false;
        return;
      }
      if (!el.classList.contains('nav-btn')) return;
      const match = !q || el.textContent.toLowerCase().includes(q);
      el.style.display = match ? '' : 'none';
      if (match) groupHasMatch = true;
    });
    showGroup();
  });
}

function refreshAll() {
  loadDashboard();
  loadSection();
}
/* ---------- Tiempo real: la sección abierta se actualiza sola ---------- */
const LIVE_SOURCES = {
  reports: [['rtdb', 'reports']],
  support: [['rtdb', 'support']],
  mproom: [['rtdb', 'rooms']],
  events: [['fs', 'adminEvents']],
  tourneys: [['doc', 'config/tournaments']],
  news: [['fs', 'announcements']],
  coupons: [['fs', 'coupons']],
  sanctions: [['fs', 'adminSanctions']],
  challenges: [['fs', 'dailyChallenges']],
  seasons: [['fs', 'seasons']],
  audit: [['fs', 'adminAudit'], ['fs', 'admins']],
  economy: [['doc', 'config/app']],
  maint: [['doc', 'config/app']],
  config: [['doc', 'config/app']],
  uicfg: [['doc', 'config/app']],
  mpcfg: [['doc', 'config/app']],
};
// Con cambios a medio escribir no se recarga el formulario desde la nube.
let formDirty = false;
let configSavedAt = 0; // el eco de lo que uno mismo guarda no recarga el formulario
document.addEventListener('input', () => (formDirty = true), true);
document.addEventListener('change', () => (formDirty = true), true);
let liveUnsubs = [];
let liveTimer = null;
function stopLive() {
  liveUnsubs.forEach((u) => {
    try {
      u();
    } catch (e) {}
  });
  liveUnsubs = [];
  if (liveTimer) clearTimeout(liveTimer);
  liveTimer = null;
}
function startLive(section) {
  stopLive();
  formDirty = false;
  const src = LIVE_SOURCES[section];
  const isForm = !!src && src.some((x) => x[0] === 'doc');
  if (!src || typeof onSnapshot !== 'function') return;
  const fire = () => {
    if (liveTimer) return;
    liveTimer = setTimeout(() => {
      liveTimer = null;
      if (currentSection !== section || document.hidden) return;
      if (isForm && (formDirty || Date.now() - configSavedAt < 4000)) return;
      // no pisar lo que el equipo está escribiendo
      const ae = document.activeElement;
      const view = $('view-' + section);
      if (ae && view && view.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      loadDashboard();
      loadSection(true);
    }, 1200);
  };
  src.forEach(([kind, path]) => {
    let first = true;
    const onChange = () => {
      if (first) {
        first = false;
        return;
      }
      fire();
    };
    try {
      if (kind === 'fs') liveUnsubs.push(onSnapshot(collection(db, path), onChange, () => {}));
      else if (kind === 'doc') liveUnsubs.push(onSnapshot(doc(db, path), onChange, () => {}));
      else liveUnsubs.push(onValue(ref(rtdb, path), onChange, () => {}));
    } catch (e) {}
  });
}

// Un formulario no se puede tocar hasta que llegan sus valores de la nube: si
// no, con mala señal la carga pisaría lo escrito, o se guardarían los valores
// de fábrica encima de los reales. Si la carga falla, sigue bloqueado.
const formLoads = new Map();
async function guardForm(section, load) {
  const view = $('view-' + section);
  const turn = (formLoads.get(section) || 0) + 1;
  formLoads.set(section, turn);
  view.inert = true;
  const ok = await load();
  if (formLoads.get(section) !== turn) return;
  if (ok) view.inert = false;
  else toast('No se cargaron los ajustes. Revisa la conexión y vuelve a abrir la sección.', true);
}

function loadSection(fromLive) {
  stopAutoTimers();
  const form = (load) => (fromLive ? load() : guardForm(currentSection, load));
  if (!fromLive) startLive(currentSection);
  if (!sectionAllowed(currentSection)) {
    toast('No tienes permiso para esta sección', true);
    currentSection = 'players';
    document.querySelector('.nav-btn[data-section="players"]')?.click();
    return;
  }
  if (currentSection === 'calendar') loadCalendar();
  // Secciones estáticas: no cargan datos.
  if (currentSection === 'guide' || currentSection === 'bcast') return;
  if (currentSection === 'control') loadControl();
  if (currentSection === 'mproom') loadMpRooms();
  if (currentSection === 'mpcfg') form(loadMpCfg);
  if (currentSection === 'uicfg') form(loadUiCfg);
  if (currentSection === 'audit') paintPerms();
  if (currentSection === 'alerts') loadAlerts();
  if (currentSection === 'reports') loadReports();
  if (currentSection === 'support') loadSupport();
  if (currentSection === 'templates') loadTemplates();
  if (currentSection === 'sales') loadSales();
  if (currentSection === 'players') loadPlayers($('playerSearch').value.trim());
  if (currentSection === 'maint') form(loadConfig);
  if (currentSection === 'analytics') loadAnalytics();
  if (currentSection === 'rankings') loadRankings();
  if (currentSection === 'economy') form(loadConfig);
  if (currentSection === 'events') {
    loadEvents();
    form(loadConfig);
  }
  if (currentSection === 'tourneys') loadTourneys();
  if (currentSection === 'news') loadNews();
  if (currentSection === 'coupons') loadCoupons();
  if (currentSection === 'seasons') loadSeasons();
  if (currentSection === 'challenges') loadChallenges();
  if (currentSection === 'catalog') loadCatalog();
  if (currentSection === 'exclusives') renderExclusives();
  if (currentSection === 'sanctions') loadSanctions();
  if (currentSection === 'config') {
    form(loadConfig);
    loadConfigView();
  }
  if (currentSection === 'audit') {
    loadAdmins();
    loadAudit();
  }
  if (currentSection === 'tools') loadToolsInfo();
  if (currentSection === 'account' && me) $('resetEmail').value = me.email || '';
}

async function loadDashboard() {
  try {
    const [players, entries, admins, logs, events, sanctions, challenges, bans] = await Promise.all(
      [
        getDocs(collection(db, 'players')),
        getDocs(collection(db, 'leaderboards/global/entries')),
        getDocs(collection(db, 'admins')),
        getDocs(collection(db, 'adminAudit')),
        getDocs(collection(db, 'adminEvents')),
        getDocs(collection(db, 'adminSanctions')).catch(() => ({ docs: [] })),
        getDocs(collection(db, 'dailyChallenges')),
        get(ref(rtdb, 'bans')).catch(() => ({ val: () => null })),
      ],
    );
    const now = Date.now();
    const activeEvents = events.docs.filter((d) => evStatus({ id: d.id, ...d.data() }).k === 'live').length;
    const activeSanctions = sanctions.docs.filter((d) => {
      const s = d.data();
      return !s.until || num(s.until) >= now;
    }).length;
    const banMap = bans.val() || {};
    $('statPlayers').textContent = players.size;
    $('statEntries').textContent = entries.size;
    $('statEvents').textContent = activeEvents;
    $('statSanctions').textContent = activeSanctions;
    $('statAdmins').textContent = admins.size;
    $('statAudit').textContent = logs.size;
    $('statChallenges').textContent = challenges.docs.filter(
      (d) => d.data().active !== false,
    ).length;
    $('statBanned').textContent = Object.keys(banMap).filter(
      (k) => banMap[k] && banMap[k].active,
    ).length;
    $('backendPill').textContent = 'Firebase conectado';
  } catch (e) {
    $('backendPill').textContent = 'Sin acceso a Firebase';
    toast(e.message, true);
  }
}

// Hora de la última actividad de un jugador: puede venir como Timestamp de
// Firestore (serverTimestamp, tiene .toMillis()) o como número crudo
// (Date.now(), que es lo que escriben algunas herramientas del panel).
function toMillis(v) {
  if (v && typeof v.toMillis === 'function') return v.toMillis();
  return num(v, 0);
}
/* ====================== Gráficas de jugadores ======================
   Entradas por día: leaderboards/d_AAAA-MM-DD/entries (las escribe el juego,
   js/cloud.js → pingDay). Altas, vuelos y nivel: players. */
const DAY_MS = 86400000;
const PC_BLUE = '#338ced';
const PC_ORANGE = '#e76624';
const pcDay = (ms) => {
  const d = new Date(ms);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
let pcRangeDays = 14;
let pcPlayers = []; // [{uid, born, seen, flights, level}]
const pcHist = {}; // día → Map(uid → vuelos), del historial de vuelos
let pcHistDays = 0; // hasta dónde se completó
let pcRun = 0;

/* Columnas apiladas: cats [{label, full}], series [{name, color, vals}]. */
function pcColumns(box, cats, series, label) {
  box.pcAgain = () => pcColumns(box, cats, series, label);
  box.pcWidth = box.clientWidth;
  const W = Math.max(260, box.clientWidth || 720); // 1 unidad = 1 px: el texto no cambia de tamaño
  const H = 210;
  const L = 34;
  const B = 24;
  const T = 16;
  const totals = cats.map((_, i) => series.reduce((n, s) => n + s.vals[i], 0));
  const top = Math.max(1, ...totals);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 50000].find((s) => top / s <= 4) || Math.ceil(top / 4);
  const max = Math.ceil(top / step) * step;
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const band = (W - L) / cats.length;
  const w = Math.min(24, band * 0.66);
  const peak = totals.indexOf(Math.max(...totals));
  const every = Math.ceil(cats.length / Math.max(3, Math.floor((W - L) / 70)));
  let g = '';
  for (let v = 0; v <= max; v += step) g += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="pc-grid-l"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v.toLocaleString('es')}</text>`;
  cats.forEach((c, i) => {
    const x = L + band * i + (band - w) / 2;
    let base = 0;
    const live = series.filter((s) => s.vals[i] > 0);
    live.forEach((s, k) => {
      const y0 = y(base) - (k ? 2 : 0); // separación de 2 px entre tramos
      const y1 = y(base + s.vals[i]);
      const h = Math.max(1, y0 - y1);
      const r = k === live.length - 1 ? Math.min(4, h) : 0;
      g += `<path fill="${s.color}" d="M${x},${y0}V${y0 - h + r}Q${x},${y0 - h} ${x + r},${y0 - h}H${x + w - r}Q${x + w},${y0 - h} ${x + w},${y0 - h + r}V${y0}Z"/>`;
      base += s.vals[i];
    });
    if (totals[i] && (i === peak || i === cats.length - 1)) g += `<text class="pc-v" x="${x + w / 2}" y="${y(totals[i]) - 5}" text-anchor="middle">${totals[i].toLocaleString('es')}</text>`;
    if (i % every === 0) g += `<text x="${x + w / 2}" y="${H - 7}" text-anchor="middle">${esc(c.label)}</text>`;
    g += `<rect class="pc-hit" data-i="${i}" tabindex="0" role="img" aria-label="${esc(c.full + ': ' + series.map((s) => s.name + ' ' + s.vals[i]).join(', '))}" x="${L + band * i}" y="0" width="${band}" height="${H - B}"/>`;
  });
  const legend = series.length > 1 ? '<div class="pc-legend">' + series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('') + '</div>' : '';
  box.innerHTML =
    `${legend}<div class="pc-plot"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(label)}">${g}</svg><div class="pc-tip hidden"></div></div>` +
    `<details class="pc-table"><summary>Ver como tabla</summary><div class="table-wrap"><table><thead><tr><th></th>${series.map((s) => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${cats.map((c, i) => `<tr><td>${esc(c.full)}</td>${series.map((s) => `<td>${s.vals[i].toLocaleString('es')}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  const tip = box.querySelector('.pc-tip');
  const show = (e) => {
    const r = e.target.closest('.pc-hit');
    if (!r) return tip.classList.add('hidden');
    const i = Number(r.dataset.i);
    tip.innerHTML = `<b>${esc(cats[i].full)}</b>` + series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}: <b>${s.vals[i].toLocaleString('es')}</b></span>`).join('');
    tip.classList.remove('hidden');
    const at = ((L + band * (i + 0.5)) / W) * 100;
    tip.style.left = Math.max(14, Math.min(86, at)) + '%';
  };
  const plot = box.querySelector('.pc-plot');
  ['pointermove', 'pointerdown', 'focusin'].forEach((t) => plot.addEventListener(t, show));
  ['pointerleave', 'focusout'].forEach((t) => plot.addEventListener(t, () => tip.classList.add('hidden')));
}
let pcResizeT = 0;
window.addEventListener('resize', () => {
  clearTimeout(pcResizeT);
  pcResizeT = setTimeout(() => [$('pcDays'), $('pcLevels')].forEach((b) => b.clientWidth && b.firstChild && b.pcAgain && b.clientWidth !== b.pcWidth && b.pcAgain()), 150);
});
// Barras horizontales con su valor al final: rows [{name, v, text, note}].
function pcBars(box, rows, max) {
  box.innerHTML = rows
    .map((r) => `<div class="pc-row" title="${esc(r.note || '')}"><span>${esc(r.name)}</span><div><i style="width:${max ? Math.max(r.v ? 1.5 : 0, (r.v / max) * 100) : 0}%"></i></div><b>${esc(r.text)}</b>${r.note ? `<small>${esc(r.note)}</small>` : ''}</div>`)
    .join('');
}
async function loadPlayerCharts(docs) {
  const run = ++pcRun;
  if (docs)
    pcPlayers = docs.map((d) => {
      const p = d.data() || {};
      return { uid: d.id, born: toMillis(p.createdAt), seen: toMillis(p.updatedAt), flights: num(p.flights), level: num(p.level, 1) };
    });
  const now = Date.now();
  const days = [];
  for (let i = pcRangeDays - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push({ key: pcDay(d.getTime()), ms: d.getTime() });
  }
  const logs = await Promise.all(days.map((d) => getDocs(collection(db, 'leaderboards', 'd_' + d.key, 'entries')).then((s) => s.docs, () => [])));
  if (run !== pcRun) return; // se eligió otro periodo mientras cargaba
  const born = new Map(pcPlayers.map((p) => [p.uid, p.born ? pcDay(p.born) : '']));
  const active = days.map((d, i) => {
    const set = new Set(logs[i].map((x) => x.id));
    (pcHist[d.key] || new Map()).forEach((_, uid) => set.add(uid));
    born.forEach((b, uid) => b === d.key && set.add(uid));
    return set;
  });
  const cats = days.map((d) => ({ label: new Date(d.ms).toLocaleDateString('es', { day: 'numeric', month: 'short' }), full: new Date(d.ms).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }) }));
  const fresh = active.map((s, i) => [...s].filter((u) => born.get(u) === days[i].key).length);
  pcColumns($('pcDays'), cats, [
    { name: 'Volvieron', color: PC_BLUE, vals: active.map((s, i) => s.size - fresh[i]) },
    { name: 'Nuevos', color: PC_ORANGE, vals: fresh },
  ], 'Jugadores por día');
  // Desde qué día hay registro completo de entradas.
  const logged = logs.findIndex((l) => l.length);
  const from = pcHistDays >= pcRangeDays ? 0 : logged;
  $('pcDaysNote').textContent =
    (from > 0 ? 'El registro de entradas empieza el ' + cats[from].label + '. Antes solo se ven los jugadores nuevos.' : from < 0 ? 'Aún no hay entradas registradas: se cuentan desde que los jugadores instalan esta versión.' : 'Personas distintas que entraron cada día.');

  const today = days.length - 1;
  const back = [1, 3, 7].map((n) => {
    let all = 0;
    let came = 0;
    days.forEach((d, i) => {
      const at = i + n;
      if (from < 0 || at < from || at >= today) return; // hoy no ha terminado
      born.forEach((b, uid) => {
        if (b !== d.key) return;
        all++;
        if (active[at].has(uid)) came++;
      });
    });
    return { name: n === 1 ? 'Al día siguiente' : 'A los ' + n + ' días', v: all ? (came / all) * 100 : 0, text: all ? Math.round((came / all) * 100) + ' %' : '—', note: all ? came + ' de ' + all + ' nuevos' : 'Todavía sin datos suficientes' };
  });
  const old = pcPlayers.filter((p) => p.born && now - p.born > DAY_MS);
  const again = old.filter((p) => pcDay(p.seen) > pcDay(p.born)).length;
  back.push({ name: 'Algún otro día', v: old.length ? (again / old.length) * 100 : 0, text: old.length ? Math.round((again / old.length) * 100) + ' %' : '—', note: again + ' de ' + old.length + ' desde el principio' });
  pcBars($('pcReturn'), back, 100);

  const total = pcPlayers.length;
  const steps = [['Entraron', 0], ['1 vuelo', 1], ['5 vuelos', 5], ['10 vuelos', 10], ['25 vuelos', 25], ['50 vuelos', 50]].map(([name, n]) => ({ name, v: pcPlayers.filter((p) => p.flights >= n).length }));
  let worst = 0;
  steps.forEach((s, i) => {
    s.text = s.v.toLocaleString('es');
    s.note = total ? Math.round((s.v / total) * 100) + ' % del total' : '';
    s.lost = i && steps[i - 1].v ? 1 - s.v / steps[i - 1].v : 0;
    if (s.lost > steps[worst].lost) worst = i;
  });
  pcBars($('pcFunnel'), steps, total);
  $('pcFunnelNote').textContent = worst ? `La mayor pérdida está entre «${steps[worst - 1].name}» y «${steps[worst].name}»: se queda por el camino el ${Math.round(steps[worst].lost * 100)} %.` : 'Cuántos jugadores llegan a cada número de vuelos.';

  const gone = pcPlayers.filter((p) => p.seen && now - p.seen > 7 * DAY_MS);
  const buckets = [[1, 1], [2, 2], [3, 3], [4, 4], [5, 6], [7, 9], [10, 14], [15, 24], [25, 999]];
  const name = ([a, b]) => (a === b ? 'Nv. ' + a : b === 999 ? 'Nv. ' + a + '+' : 'Nv. ' + a + '-' + b);
  $('pcLevelsNote').textContent = gone.length ? gone.length + (gone.length === 1 ? ' jugador lleva' : ' jugadores llevan') + ' más de 7 días sin entrar. Este es su último nivel.' : 'Nadie lleva más de 7 días sin entrar.';
  if (gone.length) pcColumns($('pcLevels'), buckets.map((b) => ({ label: name(b), full: name(b) })), [{ name: 'Jugadores', color: PC_BLUE, vals: buckets.map(([a, b]) => gone.filter((p) => p.level >= a && p.level <= b).length) }], 'Último nivel de los jugadores que no vuelven');
  else $('pcLevels').innerHTML = '';
}
$('pcRange').onclick = (c) => {
  const b = c.target.closest('[data-days]');
  if (!b) return;
  pcRangeDays = Number(b.dataset.days);
  $('pcRange').querySelectorAll('.btn').forEach((x) => x.classList.toggle('active', x === b));
  loadPlayerCharts().catch((e) => toast(e.message, true));
};
$('pcHistory').onclick = async () => {
  const since = Date.now() - pcRangeDays * DAY_MS;
  const list = pcPlayers.filter((p) => p.seen >= since);
  if (!list.length) return toast('No hay jugadores con actividad en este periodo', true);
  if (!(await confirmAsk('Completar con vuelos anteriores', `Se leerán hasta 200 vuelos de cada uno de los ${list.length} jugadores activos en los últimos ${pcRangeDays} días. Cada vuelo leído cuenta en tu cuota de Firebase.`))) return;
  $('pcHistory').disabled = true;
  try {
    for (let i = 0; i < list.length; i += 10) {
      $('pcHistoryNote').textContent = `Leyendo ${Math.min(i + 10, list.length)} de ${list.length} jugadores…`;
      await Promise.all(
        list.slice(i, i + 10).map(async (p) => {
          const snap = await getDocs(query(collection(db, 'players', p.uid, 'runs'), where('createdAt', '>=', new Date(since)), orderBy('createdAt', 'desc'), limit(200)));
          const mine = {};
          snap.docs.forEach((d) => {
            const k = pcDay(toMillis(d.data().createdAt));
            mine[k] = (mine[k] || 0) + 1;
          });
          Object.keys(mine).forEach((k) => (pcHist[k] = pcHist[k] || new Map()).set(p.uid, mine[k]));
        }),
      );
    }
    pcHistDays = Math.max(pcHistDays, pcRangeDays);
    await loadPlayerCharts();
    $('pcHistoryNote').textContent = 'Listo: los días anteriores cuentan a quienes volaron al menos una vez.';
  } catch (e) {
    toast(e.message, true);
  }
  $('pcHistory').disabled = false;
};

const ANALYTICS_CATALOG_TYPES = [
  'skins',
  'hats',
  'effects',
  'maps',
  'tools',
  'eggs',
  'decor',
  'achievements',
  'missions',
  'difficulties',
];
// Todo lo que se ve aquí se calcula al vuelo a partir de las mismas
// colecciones que ya usan el resto de secciones (jugadores, catálogo,
// eventos, sanciones): no hay ninguna colección nueva ni se escribe nada.
async function loadAnalytics() {
  try {
    const now = Date.now();
    const DAY = 86400000;
    const playersSnap = await getDocs(collection(db, 'players'));
    let active24 = 0,
      active7 = 0,
      active30 = 0,
      sumLevel = 0,
      sumBest = 0,
      sumCoins = 0,
      sumParts = 0,
      sumShields = 0;
    const total = playersSnap.size;
    loadPlayerCharts(playersSnap.docs).catch((e) => toast(e.message, true));
    playersSnap.forEach((d) => {
      const p = d.data() || {};
      const age = now - toMillis(p.updatedAt);
      if (age >= 0 && age <= DAY) active24++;
      if (age >= 0 && age <= 7 * DAY) active7++;
      if (age >= 0 && age <= 30 * DAY) active30++;
      sumLevel += num(p.level, 1);
      sumBest += num(p.best);
      sumCoins += num(p.coins);
      sumParts += num(p.parts);
      sumShields += num(p.shields);
    });
    $('anTotal').textContent = total;
    $('an24h').textContent = active24;
    $('an7d').textContent = active7;
    $('an30d').textContent = active30;
    $('anAvgLevel').textContent = total ? (sumLevel / total).toFixed(1) : '0';
    $('anAvgBest').textContent = total ? Math.round(sumBest / total) : '0';
    $('anCoins').textContent = sumCoins.toLocaleString('es');
    $('anParts').textContent = sumParts.toLocaleString('es');
    $('anShields').textContent = sumShields.toLocaleString('es');
    $('anCoinsAvg').textContent = total ? Math.round(sumCoins / total).toLocaleString('es') : '0';

    const purchasedItems = [];
    let totalRevenue = 0;
    const catRows = await Promise.all(
      ANALYTICS_CATALOG_TYPES.map(async (type) => {
        const snap = await getDocs(collection(db, 'catalog', type, 'items')).catch(() => ({
          docs: [],
        }));
        let activeN = 0,
          inactiveN = 0,
          priceSum = 0,
          priceN = 0;
        snap.docs.forEach((d) => {
          const v = d.data() || {};
          if (v.enabled === false) inactiveN++;
          else activeN++;
          if (typeof v.price === 'number') {
            priceSum += v.price;
            priceN++;
          }
          const purchases = num(v.purchases);
          if (purchases > 0) {
            const revenue = num(v.revenue);
            totalRevenue += revenue;
            purchasedItems.push({
              type,
              id: v.id || d.id,
              name: v.name || v.id || d.id,
              purchases,
              revenue,
            });
          }
        });
        return {
          type,
          total: snap.docs.length,
          active: activeN,
          inactive: inactiveN,
          avgPrice: priceN ? Math.round(priceSum / priceN) : null,
        };
      }),
    );
    $('anCatalogTable').querySelector('tbody').innerHTML =
      catRows
        .map(
          (r) =>
            `<tr><td>${esc(r.type)}</td><td>${r.total}</td><td>${r.active}</td><td>${r.inactive}</td><td>${r.avgPrice == null ? '—' : r.avgPrice + ' 🪙'}</td></tr>`,
        )
        .join('') || '<tr><td colspan="5" class="muted">Sin datos</td></tr>';

    $('anRevenue').textContent = totalRevenue.toLocaleString('es') + ' 🪙';
    purchasedItems.sort((a, b) => b.purchases - a.purchases);
    lastPurchasedItems = purchasedItems;
    $('anPurchasesTable').querySelector('tbody').innerHTML =
      purchasedItems
        .slice(0, 10)
        .map(
          (r) =>
            `<tr><td>${esc(r.name)}</td><td>${esc(r.type)}</td><td>${r.purchases}</td><td>${r.revenue.toLocaleString('es')} 🪙</td></tr>`,
        )
        .join('') ||
      '<tr><td colspan="4" class="muted">Todavía no hay compras registradas (se cuentan desde que un objeto pasó al menos una vez por el catálogo del panel)</td></tr>';

    const eventsSnap = await getDocs(collection(db, 'adminEvents'));
    const cgEvents = eventsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((e) => e.communityGoal && Array.isArray(e.communityGoal.tiers));
    const cgRows = await Promise.all(
      cgEvents.map(async (e) => {
        const snap = await getDoc(doc(db, 'adminEvents', e.id, 'community', 'counter')).catch(
          () => null,
        );
        const progress = snap && snap.exists() ? num(snap.data().progress) : 0;
        const live = evStatus(e).k === 'live';
        return {
          name: e.name || e.id,
          progress,
          metric: e.communityGoal.metric,
          tiers: e.communityGoal.tiers.length,
          live,
        };
      }),
    );
    cgRows.sort((a, b) => b.progress - a.progress);
    $('anEventsTable').querySelector('tbody').innerHTML =
      cgRows
        .map(
          (r) =>
            `<tr><td>${esc(r.name)}</td><td>${r.progress.toLocaleString('es')}</td><td>${esc(r.metric)}</td><td>${r.tiers}</td><td>${r.live ? '<span class="pill">Activo</span>' : 'Inactivo'}</td></tr>`,
        )
        .join('') ||
      '<tr><td colspan="5" class="muted">Ningún evento tiene meta comunitaria</td></tr>';

    const sanSnap = await getDocs(collection(db, 'adminSanctions')).catch(() => ({ docs: [] }));
    const byType = {};
    sanSnap.docs.forEach((d) => {
      const s = d.data() || {};
      if (s.until && num(s.until) < now) return; // expirada
      const t = s.type || 'aviso';
      byType[t] = (byType[t] || 0) + 1;
    });
    const sanTypeLabels = {
      aviso: 'Aviso',
      silencio: 'Silencio',
      suspension: 'Suspensión',
    };
    const sanKeys = Object.keys(sanTypeLabels).concat(
      Object.keys(byType).filter((k) => !sanTypeLabels[k]),
    );
    $('anSanctionsTable').querySelector('tbody').innerHTML =
      sanKeys
        .filter((k) => byType[k])
        .map((k) => `<tr><td>${esc(sanTypeLabels[k] || k)}</td><td>${byType[k]}</td></tr>`)
        .join('') || '<tr><td colspan="2" class="muted">Sin sanciones activas</td></tr>';
  } catch (e) {
    toast(e.message, true);
  }
}
$('anExportCsv').onclick = () => {
  if (!lastPurchasedItems.length) {
    toast('Todavía no hay compras registradas para exportar', true);
    return;
  }
  const esc_csv = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  const header = ['objeto', 'tipo', 'id', 'veces_comprado', 'ingreso_virtual'];
  const lines = [header.join(',')].concat(
    lastPurchasedItems.map((r) =>
      [esc_csv(r.name), esc_csv(r.type), esc_csv(r.id), r.purchases, r.revenue].join(','),
    ),
  );
  download('pio-vuelo-compras.csv', lines.join('\n'), 'text/csv');
  toast('CSV descargado');
};

let playersSort = { key: 'best', desc: true };
let playersLastFilter = '';
let playersSelected = new Set();
let playersLastRows = [];
function updatePlBulkBar() {
  if (!$('plSelCount')) return;
  $('plSelCount').textContent = playersSelected.size + ' seleccionados';
}
async function loadPlayers(filter = playersLastFilter) {
  playersLastFilter = filter;
  try {
    const snap = await getDocs(collection(db, 'players'));
    const f = filter.toLowerCase();
    const rows = [];
    snap.forEach((d) => {
      const p = d.data();
      if (
        f &&
        !String(p.uid || '')
          .toLowerCase()
          .includes(f) &&
        !String(p.name || '')
          .toLowerCase()
          .includes(f)
      )
        return;
      rows.push({ uid: d.id, ...p });
    });
    const { key, desc } = playersSort;
    let sortedRows;
    if (key === 'name') {
      sortedRows = rows.sort((a, b) => {
        const c = String(a.name || '').localeCompare(String(b.name || ''));
        return desc ? -c : c;
      });
    } else {
      sortedRows = sortDocs(rows, key, desc);
    }
    rows.length = 0;
    rows.push(...sortedRows);
    // Una selección no se pierde al reordenar/filtrar: solo se olvida de
    // los uid que ya no están en el resultado actual (mismo patrón que
    // catSelected en el catálogo).
    playersSelected = new Set(
      [...playersSelected].filter((uid) => rows.some((p) => p.uid === uid)),
    );
    playersLastRows = rows;
    if ($('plSelAll'))
      $('plSelAll').checked = rows.length > 0 && rows.every((p) => playersSelected.has(p.uid));
    updatePlBulkBar();
    const body = $('playersTable').querySelector('tbody');
    body.innerHTML =
      rows
        .map(
          (p) => `<tr data-uid="${esc(p.uid)}">
      <td><input type="checkbox" class="pl-row-sel" data-uid="${esc(p.uid)}" ${playersSelected.has(p.uid) ? 'checked' : ''}></td>
      <td><b>${esc(p.name || 'Jugador')}</b>${p.banned ? ' <span class="pill" style="background:#5c1e2b;border-color:#a93a4d">Baneado</span>' : ''}</td>
      <td class="mono">${esc(p.uid)}</td><td>${num(p.level, 1)}</td><td>${num(p.coins)}</td>
      <td>${num(p.best)}</td><td>${num(p.flights)}</td><td><button class="btn small">Editar</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="8" class="muted">Sin jugadores</td></tr>';
    body.querySelectorAll('tr[data-uid]').forEach((tr) => {
      tr.onclick = () => openPlayer(rows.find((p) => p.uid === tr.dataset.uid));
    });
    body.querySelectorAll('.pl-row-sel').forEach((cb) => {
      cb.onclick = (e) => e.stopPropagation();
      cb.onchange = () => {
        if (cb.checked) playersSelected.add(cb.dataset.uid);
        else playersSelected.delete(cb.dataset.uid);
        if ($('plSelAll')) $('plSelAll').checked = rows.every((p) => playersSelected.has(p.uid));
        updatePlBulkBar();
      };
    });
    $('playersTable')
      .querySelectorAll('th[data-sort-key]')
      .forEach((th) => {
        const active = th.dataset.sortKey === key;
        th.textContent =
          th.dataset.sortKey === 'name'
            ? 'Jugador'
            : th.dataset.sortKey === 'level'
              ? 'Nivel'
              : th.dataset.sortKey === 'coins'
                ? 'Monedas'
                : th.dataset.sortKey === 'best'
                  ? 'Récord'
                  : 'Vuelos';
        if (active) th.textContent += desc ? ' ▼' : ' ▲';
      });
  } catch (e) {
    toast('No se pudieron cargar jugadores: ' + e.message, true);
  }
}
$('playersTable')
  .querySelectorAll('th[data-sort-key]')
  .forEach((th) => {
    th.onclick = () => {
      const key = th.dataset.sortKey;
      if (playersSort.key === key) playersSort.desc = !playersSort.desc;
      else playersSort = { key, desc: key !== 'name' };
      loadPlayers();
    };
  });
$('playerSearchBtn').onclick = () => loadPlayers($('playerSearch').value.trim());
$('playerSearch').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') loadPlayers(e.target.value.trim());
});
if ($('plSelAll'))
  $('plSelAll').onchange = () => {
    if ($('plSelAll').checked) playersLastRows.forEach((p) => playersSelected.add(p.uid));
    else playersLastRows.forEach((p) => playersSelected.delete(p.uid));
    loadPlayers();
  };
/* Selección múltiple en la tabla de Jugadores: banear o eliminar varias
   cuentas de una vez, reutilizando exactamente la misma escritura que ya
   hacen playerBan/playerDelete uno a uno, en un bucle con un solo audit
   final (mismo patrón que catBulkSelected). */
if ($('plBulkBan'))
  $('plBulkBan').onclick = async () => {
    const uids = [...playersSelected];
    if (!uids.length) {
      toast('Selecciona al menos un jugador', true);
      return;
    }
    if (
      !(await confirmAsk(
        'Banear jugadores seleccionados',
        `Se marcarán ${uids.length} jugador(es) como baneados.`,
      ))
    )
      return;
    try {
      let n = 0;
      for (const uid of uids) {
        await updateDoc(doc(db, 'players', uid), {
          banned: true,
          bannedAt: Date.now(),
          updatedAt: Date.now(),
        })
          .then(() => n++)
          .catch(() => null);
        await set(ref(rtdb, 'bans/' + uid), {
          uid,
          active: true,
          at: Date.now(),
          reason: 'Panel de administración (selección múltiple)',
          by: me.uid,
        }).catch(() => null);
      }
      await audit(
        'bulk_ban',
        'player',
        'multiple',
        `Selección múltiple: baneó ${n} jugador(es)`,
        '',
        'warn',
      );
      toast(`${n} jugador(es) baneados`);
      playersSelected = new Set();
      loadPlayers();
    } catch (e) {
      toast(e.message, true);
    }
  };
if ($('plBulkDelete'))
  $('plBulkDelete').onclick = async () => {
    if (role !== 'superadmin') {
      toast('Solo un superadmin puede eliminar jugadores', true);
      return;
    }
    const uids = [...playersSelected];
    if (!uids.length) {
      toast('Selecciona al menos un jugador', true);
      return;
    }
    if (
      !(await confirmAsk(
        'Eliminar jugadores seleccionados',
        `Se borrarán ${uids.length} cuenta(s) por completo (perfil, ranking y copia de progreso). Esta acción no se puede deshacer.`,
      ))
    )
      return;
    try {
      let n = 0;
      for (const uid of uids) {
        try {
          await Promise.all([
            deleteDoc(doc(db, 'players', uid)),
            deleteDoc(doc(db, 'leaderboards/global/entries', uid)).catch(() => null),
            deleteDoc(doc(db, 'accounts', uid)).catch(() => null),
            remove(ref(rtdb, 'bans/' + uid)).catch(() => null),
            remove(ref(rtdb, 'entitlements/' + uid)).catch(() => null),
            remove(ref(rtdb, 'leaderboard_live/global/' + uid)).catch(() => null),
          ]);
          const runs = await getDocs(collection(db, 'players', uid, 'runs')).catch(() => null);
          if (runs) for (const d of runs.docs) await deleteDoc(d.ref).catch(() => null);
          n++;
        } catch (e2) {
          /* sigue con los demás aunque uno falle */
        }
      }
      await audit(
        'bulk_eliminar_jugador',
        'player',
        'multiple',
        `Selección múltiple: eliminó ${n} jugador(es)`,
        '',
        'warn',
      );
      toast(`${n} jugador(es) eliminados`);
      if (currentPlayer && uids.includes(currentPlayer.uid)) {
        $('playerEditor').classList.add('hidden');
        currentPlayer = null;
      }
      playersSelected = new Set();
      loadPlayers();
    } catch (e) {
      toast(e.message, true);
    }
  };
if ($('plBulkResetProgress'))
  $('plBulkResetProgress').onclick = async () => {
    if (role !== 'superadmin') {
      toast('Solo un superadmin puede reiniciar progresos', true);
      return;
    }
    const uids = [...playersSelected];
    if (!uids.length) {
      toast('Selecciona al menos un jugador', true);
      return;
    }
    if (
      !(await confirmAsk(
        'Reiniciar progreso de seleccionados',
        `Se borrará todo el progreso (monedas, nivel, objetos, pase y estadísticas) de ${uids.length} cuenta(s). La cuenta sigue existiendo, pero vuelve al estado inicial. Esta acción no se puede deshacer.`,
      ))
    )
      return;
    try {
      let n = 0;
      for (const uid of uids) {
        try {
          const row = playersLastRows.find((p) => p.uid === uid);
          const name = (row && row.name) || 'Jugador';
          await writeSave(uid, blankSave(name), (await loadSave(uid)).meta, resetMarker());
          await syncProfileSummary(uid, {
            level: 1,
            xp: 0,
            coins: 0,
            parts: 0,
            shields: 0,
            best: 0,
            flights: 0,
            pipes: 0,
            distance: 0,
          });
          n++;
        } catch (e2) {
          /* sigue con los demás aunque uno falle */
        }
      }
      await audit(
        'bulk_reiniciar_progreso',
        'account',
        'multiple',
        `Selección múltiple: reinició el progreso de ${n} jugador(es)`,
        '',
        'warn',
      );
      toast(`Progreso reiniciado de ${n} jugador(es)`);
      playersSelected = new Set();
      loadPlayers($('playerSearch').value.trim());
    } catch (e) {
      toast(e.message, true);
    }
  };

function openPlayer(p) {
  if (!p) return;
  currentPlayer = p;
  $('playerEditor').classList.remove('hidden');
  $('editUid').textContent = p.uid;
  const vals = {
    edName: p.name || 'Jugador',
    edLevel: num(p.level, 1),
    edXp: num(p.xp),
    edCoins: num(p.coins),
    edParts: num(p.parts),
    edShields: num(p.shields),
    edBest: num(p.best),
    edFlights: num(p.flights),
    edPipes: num(p.pipes || p.pipesDone),
    edDistance: num(p.distance),
    edSkin: p.skin || p.equipped?.skin || '',
    edHat: p.hat || p.equipped?.hat || '',
    edFx: p.fx || p.equipped?.fx || '',
    edMap: p.map || p.equipped?.map || '',
  };
  Object.entries(vals).forEach(([id, v]) => {
    $(id).value = v;
  });
  $('progUid').textContent = p.uid;
  $('itemGrantUid').textContent = p.uid;
  itemGrantPending = [];
  renderItemGrantSelected();
  if ($('itemRevokeUid')) $('itemRevokeUid').textContent = p.uid;
  itemRevokePending = [];
  renderItemRevokeSelected();
  $('runsWrap').classList.add('hidden');
  $('rawSave').value = '';
  $('rawSave').classList.add('hidden');
  $('rawSaveBtn').classList.add('hidden');
  $('playerEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('playerSave').onclick = async () => {
  if (!currentPlayer) return;
  const patch = {
    name: $('edName').value.trim().slice(0, 16) || 'Jugador',
    level: Math.max(1, Math.min(999, num($('edLevel').value, 1))),
    xp: Math.max(0, num($('edXp').value)),
    coins: Math.max(0, num($('edCoins').value)),
    parts: Math.max(0, num($('edParts').value)),
    shields: Math.max(0, num($('edShields').value)),
    best: Math.max(0, num($('edBest').value)),
    flights: Math.max(0, num($('edFlights').value)),
    pipes: Math.max(0, num($('edPipes').value)),
    distance: Math.max(0, num($('edDistance').value)),
    equipped: {
      skin: $('edSkin').value.trim().slice(0, 32) || 'classic',
      hat: $('edHat').value.trim().slice(0, 32) || null,
      fx: $('edFx').value.trim().slice(0, 32) || 'fx-none',
      map: $('edMap').value.trim().slice(0, 32) || 'day',
    },
    updatedAt: Date.now(),
  };
  // Solo lo que se cambió en el formulario pasa al progreso real del jugador.
  const was = currentPlayer;
  const eqWas = was.equipped || {};
  const changed = [
    ['level', patch.level, num(was.level, 1)],
    ['xp', patch.xp, num(was.xp)],
    ['coins', patch.coins, num(was.coins)],
    ['parts', patch.parts, num(was.parts)],
    ['shields', patch.shields, num(was.shields)],
    ['stats.best', patch.best, num(was.best)],
    ['stats.flights', patch.flights, num(was.flights)],
    ['stats.pipes', patch.pipes, num(was.pipes || was.pipesDone)],
    ['stats.dist', patch.distance, num(was.distance)],
    ['skin', patch.equipped.skin, was.skin || eqWas.skin || 'classic'],
    ['hat', patch.equipped.hat, was.hat || eqWas.hat || null],
    ['fx', patch.equipped.fx, was.fx || eqWas.fx || 'fx-none'],
    ['map', patch.equipped.map, was.map || eqWas.map || 'day'],
  ].filter((c) => c[1] !== c[2]);
  const renamed = patch.name !== (was.name || 'Jugador');
  if (renamed && patch.name.length < 3) {
    toast('El nombre necesita al menos 3 letras', true);
    return;
  }
  const OWNED = { skin: 'skinsOwned', hat: 'hatsOwned', fx: 'fxOwned', map: 'mapsOwned' };
  try {
    if (changed.length || renamed)
      await patchSave(
        was.uid,
        'editar_progreso',
        (s) => {
          s.stats = isObj(s.stats) ? s.stats : {};
          changed.forEach(([key, v]) => {
            if (key.startsWith('stats.')) s.stats[key.slice(6)] = v;
            else s[key] = v;
            if (OWNED[key] && v) {
              const own = Array.isArray(s[OWNED[key]]) ? s[OWNED[key]] : [];
              s[OWNED[key]] = own.some((e) => e && e.id === v) ? own : own.concat([{ id: v }]);
            }
          });
          if (renamed) s.panelName = { id: Date.now().toString(36), name: patch.name };
          return s;
        },
        { exact: true },
      );
    await updateDoc(doc(db, 'players', currentPlayer.uid), patch);
    await updateDoc(doc(db, 'leaderboards/global/entries', currentPlayer.uid), {
      name: patch.name,
      best: patch.best,
      level: patch.level,
      updatedAt: Date.now(),
    }).catch(() => null);
    await audit(
      'editar_jugador',
      'player',
      currentPlayer.uid,
      `Editó a ${patch.name}`,
      JSON.stringify(patch),
    );
    toast('Jugador guardado');
    loadPlayers($('playerSearch').value.trim());
  } catch (e) {
    toast('No se pudo guardar: ' + e.message, true);
  }
};

$('playerBan').onclick = async () => {
  if (!currentPlayer) return;
  const banning = !currentPlayer.banned;
  if (
    !(await confirmAsk(
      banning ? '¿Banear jugador?' : '¿Desbanear jugador?',
      banning ? 'El jugador quedará marcado como baneado.' : 'Se retirará la marca de baneo.',
    ))
  )
    return;
  try {
    const uid = currentPlayer.uid;
    await updateDoc(doc(db, 'players', uid), {
      banned: banning ? true : deleteField(),
      bannedAt: banning ? Date.now() : deleteField(),
      updatedAt: Date.now(),
    });
    await set(ref(rtdb, 'bans/' + uid), {
      uid,
      active: banning,
      at: Date.now(),
      reason: 'Panel de administración',
      by: me.uid,
    });
    currentPlayer.banned = banning;
    await audit(
      banning ? 'ban' : 'unban',
      'player',
      currentPlayer.uid,
      `${banning ? 'Baneó' : 'Desbaneó'} a ${currentPlayer.name}`,
    );
    toast(banning ? 'Jugador baneado' : 'Jugador desbaneado');
    loadPlayers($('playerSearch').value.trim());
  } catch (e) {
    toast(e.message, true);
  }
};

$('playerDelete').onclick = async () => {
  if (!currentPlayer) return;
  if (role !== 'superadmin') {
    toast('Solo un superadmin puede eliminar jugadores', true);
    return;
  }
  if (
    !(await confirmAsk(
      'Eliminar jugador',
      'Se borrarán su perfil, ranking y copia de progreso. Esta acción no se puede deshacer.',
    ))
  )
    return;
  try {
    const uid = currentPlayer.uid;
    await Promise.all([
      deleteDoc(doc(db, 'players', uid)),
      deleteDoc(doc(db, 'leaderboards/global/entries', uid)).catch(() => null),
      deleteDoc(doc(db, 'accounts', uid)).catch(() => null),
      remove(ref(rtdb, 'bans/' + uid)).catch(() => null),
      remove(ref(rtdb, 'entitlements/' + uid)).catch(() => null),
      remove(ref(rtdb, 'leaderboard_live/global/' + uid)).catch(() => null),
    ]);
    const runs = await getDocs(collection(db, 'players', uid, 'runs')).catch(() => null);
    if (runs) for (const d of runs.docs) await deleteDoc(d.ref).catch(() => null);
    await audit(
      'eliminar_jugador',
      'player',
      uid,
      'Eliminó al jugador ' + currentPlayer.name,
      '',
      'warn',
    );
    toast('Jugador eliminado');
    $('playerEditor').classList.add('hidden');
    currentPlayer = null;
    loadPlayers();
  } catch (e) {
    toast(e.message, true);
  }
};

$('playerLoadSave').onclick = async () => {
  if (!currentPlayer) return;
  try {
    const snap = await getDoc(doc(db, 'accounts', currentPlayer.uid));
    $('rawSave').value = snap.exists() ? snap.data().save || '' : 'Sin copia en la nube';
    $('rawSave').classList.remove('hidden');
    $('rawSaveBtn').classList.remove('hidden');
  } catch (e) {
    toast(e.message, true);
  }
};
$('rawSaveBtn').onclick = async () => {
  if (!currentPlayer) return;
  const raw = $('rawSave').value.trim();
  if (!raw || raw === 'Sin copia en la nube') {
    toast('No hay una copia válida', true);
    return;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      throw new Error('Debe ser un objeto JSON');
    const cur = await loadSave(currentPlayer.uid);
    delete parsed.panelOps;
    // Reemplazo completo: manda sobre lo que tenga el dispositivo del jugador.
    await writeSave(currentPlayer.uid, parsed, cur.meta, resetMarker());
    await audit('editar_progreso', 'player', currentPlayer.uid, 'Reemplazó la copia de progreso');
    toast('Copia de progreso guardada');
  } catch (e) {
    toast('JSON inválido o sin permiso: ' + e.message, true);
  }
};

$('playerNotify').onclick = async () => {
  if (!currentPlayer) return;
  const title = $('notifyTitle').value.trim();
  const body = $('notifyBody').value.trim();
  if (!title) {
    toast('Escribe un título', true);
    return;
  }
  try {
    await sendNotice(currentPlayer.uid, title, body || 'Aviso del equipo');
    await audit('notificacion', 'player', currentPlayer.uid, 'Aviso: ' + title);
    toast('Aviso enviado');
  } catch (e) {
    toast(e.message, true);
  }
};

async function sendNotice(uid, title, body, type = 'admin') {
  return set(push(ref(rtdb, 'notifications/' + uid)), {
    type: ['admin', 'event', 'info', 'record'].includes(type) ? type : 'admin',
    title: String(title).slice(0, 64),
    body: String(body || '').slice(0, 160),
    from: me.uid,
    fromName: 'Equipo Pío',
    at: Date.now(),
    read: false,
  });
}

/* ---------- Herramientas de progreso y altas ---------- */
$('newPlayerBtn').onclick = async () => {
  const uid = $('newUid').value.trim();
  const name = $('newName').value.trim().slice(0, 16);
  if (!uid || name.length < 2) {
    toast('UID y nombre (mín. 2 caracteres) son obligatorios', true);
    return;
  }
  if (!(await confirmAsk('Crear jugador', `Se creará el perfil de ${name} con UID ${uid}.`)))
    return;
  try {
    await setDoc(
      doc(db, 'players', uid),
      {
        uid,
        name,
        level: Math.max(1, Math.min(999, num($('newLevel').value, 1))),
        xp: 0,
        coins: 0,
        parts: 0,
        shields: 0,
        best: 0,
        flights: 0,
        pipes: 0,
        distance: 0,
        schema: 1,
        app: '3.7',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      { merge: true },
    );
    await writeSave(uid, blankSave(name), null);
    await audit('crear_jugador', 'player', uid, 'Creó el perfil de ' + name);
    toast('Jugador creado');
    $('newUid').value = '';
    $('newName').value = '';
    loadPlayers($('playerSearch').value.trim());
  } catch (e) {
    toast(e.message, true);
  }
};

$('playerRuns').onclick = async () => {
  if (!currentPlayer) return;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'players', currentPlayer.uid, 'runs'),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    );
    $('runsTable').querySelector('tbody').innerHTML =
      snap.docs
        .map((d) => {
          const r = d.data();
          return `<tr><td>${fmt(r.createdAt)}</td><td>${esc(r.mode || 'free')}</td><td>${num(r.score)}</td><td>${num(r.pipes)}</td><td>${num(r.coins)}</td><td><button class="btn small danger" data-run="${esc(d.id)}">Borrar</button></td></tr>`;
        })
        .join('') || '<tr><td colspan="6" class="muted">Sin vuelos registrados</td></tr>';
    $('runsWrap').classList.remove('hidden');
    $('runsWrap')
      .querySelectorAll('[data-run]')
      .forEach(
        (b) =>
          (b.onclick = async () => {
            if (!(await confirmAsk('Borrar vuelo', 'Se eliminará este vuelo del historial.')))
              return;
            await deleteDoc(doc(db, 'players', currentPlayer.uid, 'runs', b.dataset.run));
            await audit(
              'borrar_vuelo',
              'run',
              b.dataset.run,
              'Borró un vuelo de ' + currentPlayer.name,
            );
            toast('Vuelo borrado');
            $('playerRuns').click();
          }),
      );
  } catch (e) {
    toast(e.message, true);
  }
};

$('progGrant').onclick = async () => {
  if (!currentPlayer) {
    toast('Selecciona un jugador', true);
    return;
  }
  const uid = currentPlayer.uid;
  const coins = Math.max(0, num($('progCoins').value));
  const xp = Math.max(0, num($('progXp').value));
  const parts = Math.max(0, num($('progParts').value));
  const shields = Math.max(0, num($('progShields').value));
  const tools = Math.max(0, num($('progTools').value));
  const streak = Math.max(0, num($('progStreak').value));
  if (
    !(await confirmAsk(
      'Entregar lote',
      `${coins} monedas · ${xp} XP · ${parts} piezas · ${shields} escudos · ${tools} herramientas a ${currentPlayer.name}.`,
    ))
  )
    return;
  try {
    const summary = await patchSave(uid, 'lote_progreso', (s) => {
      s.coins = num(s.coins) + coins;
      s.xp = num(s.xp) + xp;
      s.parts = num(s.parts) + parts;
      s.shields = num(s.shields) + shields;
      if (streak) s.dailyStreak = streak;
      s.items = s.items && typeof s.items === 'object' ? s.items : {};
      Object.keys(s.items).forEach((k) => {
        s.items[k] = num(s.items[k]) + tools;
      });
      return s;
    });
    const p = (await getDoc(doc(db, 'players', uid))).data() || {};
    await syncProfileSummary(uid, {
      coins: num(p.coins) + coins,
      xp: num(p.xp) + xp,
      parts: num(p.parts) + parts,
      shields: num(p.shields) + shields,
    });
    await sendNotice(uid, 'Recompensa recibida', `+${coins}monedas +${xp}XP +${parts}piezas`);
    toast('Lote entregado · ' + num(summary.coins) + ' monedas');
    loadPlayers($('playerSearch').value.trim());
  } catch (e) {
    toast(e.message, true);
  }
};

$('progUnlockAll').onclick = async () => {
  if (!currentPlayer) {
    toast('Selecciona un jugador', true);
    return;
  }
  if (
    !(await confirmAsk(
      'Desbloquear todo',
      'Se marcarán todas las skins, sombreros, efectos, mapas, logros y decoraciones.',
    ))
  )
    return;
  try {
    // Las claves de la copia de progreso (skinsOwned, hatsOwned...) no son
    // los mismos nombres que las categorías del catálogo en Firestore
    // (skins, hats...), y antes se leían del catálogo con la clave de la
    // copia de progreso por error: nunca encontraba nada y el botón solo
    // añadía el ítem gratuito de cada categoría. Se piden las categorías
    // correctas directo de Firestore (con caché) antes de armar el parche.
    const [skins, hats, effects, maps, decor, achievements] = await Promise.all([
      catalogIds('skins'),
      catalogIds('hats'),
      catalogIds('effects'),
      catalogIds('maps'),
      catalogIds('decor'),
      catalogIds('achievements'),
    ]);
    await patchSave(currentPlayer.uid, 'desbloquear_todo', (s) => {
      const all = (key, ids, fallbackId) => {
        const arr = Array.isArray(s[key]) ? s[key] : [];
        ids.forEach((x) => {
          if (!arr.some((a) => (a && a.id) === x)) arr.push({ id: x });
        });
        if (fallbackId && !arr.some((a) => a && a.id === fallbackId)) arr.push({ id: fallbackId });
        s[key] = arr;
      };
      all('skinsOwned', skins, 'classic');
      all('hatsOwned', hats, '');
      all('fxOwned', effects, 'fx-none');
      all('mapsOwned', maps, 'day');
      // En el juego la decoración vive en el nido y tanto ella como los logros
      // se guardan como una lista de identificadores.
      s.nest = isObj(s.nest) ? s.nest : {};
      const ids = (l) => (Array.isArray(l) ? l : []).map((e) => (isObj(e) ? e.id : e)).filter(Boolean);
      s.nest.decorOwned = [...new Set([...ids(s.nest.decorOwned), ...decor])];
      s.achieved = [...new Set([...ids(s.achieved), ...achievements])];
      return s;
    });
    toast('Objetos desbloqueados');
  } catch (e) {
    toast(e.message, true);
  }
};

const TOOL_MAX_LEVEL = 8; // DAT.TOOL_MAX_LEVEL del juego
$('progMaxTools').onclick = async () => {
  if (!currentPlayer) {
    toast('Selecciona un jugador', true);
    return;
  }
  try {
    const tools = await catalogIds('tools');
    await patchSave(currentPlayer.uid, 'herramientas_max', (s) => {
      s.toolUp = s.toolUp && typeof s.toolUp === 'object' ? s.toolUp : {};
      Object.keys(s.items || {}).forEach((k) => {
        s.toolUp[k] = TOOL_MAX_LEVEL;
      });
      tools.forEach((k) => {
        s.toolUp[k] = TOOL_MAX_LEVEL;
      });
      return s;
    });
    toast('Herramientas al máximo');
  } catch (e) {
    toast(e.message, true);
  }
};

const ALL_TIERS = Array.from({ length: 100 }, (_, i) => i); // el juego numera los niveles desde 0
$('progPassAll').onclick = async () => {
  if (!currentPlayer) {
    toast('Selecciona un jugador', true);
    return;
  }
  try {
    await patchSave(currentPlayer.uid, 'pase_completo', (s) => {
      s.passClaimed = ALL_TIERS.slice();
      s.passPremiumClaimed = ALL_TIERS.slice();
      s.seasonClaimed = ALL_TIERS.slice();
      return s;
    });
    toast('Pase y temporada completos');
  } catch (e) {
    toast(e.message, true);
  }
};

$('progDailyReset').onclick = async () => {
  if (!currentPlayer) {
    toast('Selecciona un jugador', true);
    return;
  }
  try {
    await patchSave(currentPlayer.uid, 'desafio_reset', (s) => {
      s.dailyC = { date: '', best: 0, played: false };
      return s;
    });
    toast('Desafío diario reiniciado');
  } catch (e) {
    toast(e.message, true);
  }
};

$('progResetAll').onclick = async () => {
  if (!currentPlayer) {
    toast('Selecciona un jugador', true);
    return;
  }
  if (role !== 'superadmin') {
    toast('Solo un superadmin puede reiniciar progresos', true);
    return;
  }
  if (
    !(await confirmAsk(
      'Reiniciar progreso',
      'La copia en la nube volverá al estado inicial. Esta acción no se puede deshacer.',
    ))
  )
    return;
  try {
    const name = currentPlayer.name || 'Jugador';
    await writeSave(
      currentPlayer.uid,
      blankSave(name),
      (await loadSave(currentPlayer.uid)).meta,
      resetMarker(),
    );
    await syncProfileSummary(currentPlayer.uid, {
      level: 1,
      xp: 0,
      coins: 0,
      parts: 0,
      shields: 0,
      best: 0,
      flights: 0,
      pipes: 0,
      distance: 0,
    });
    await audit(
      'reiniciar_progreso',
      'account',
      currentPlayer.uid,
      'Reinició el progreso',
      '',
      'warn',
    );
    toast('Progreso reiniciado');
    loadPlayers($('playerSearch').value.trim());
  } catch (e) {
    toast(e.message, true);
  }
};

/* Entregar un objeto concreto del catálogo (skin/sombrero/estela/herramienta)
   a un jugador puntual, reutilizando el mismo selector múltiple que ya usan
   eventos y temporadas, pero escribiendo directo en su copia de progreso. */
let itemGrantPending = [];
let lastPurchasedItems = []; // caché para el botón "Exportar CSV" de Analíticas
function renderItemGrantSelected() {
  const el = $('itemGrantSelected');
  if (!el) return;
  if (!itemGrantPending.length) {
    el.innerHTML = '<span class="muted">Nada seleccionado todavía</span>';
    return;
  }
  el.innerHTML = itemGrantPending
    .map((s) => {
      return itemChip(s, s.type === 'tool' ? ` x${s.qty || 1}` : '');
    })
    .join('');
}
$('itemGrantPick').onclick = () => {
  if (!currentPlayer) {
    toast('Selecciona un jugador', true);
    return;
  }
  openRewardPicker(itemGrantPending, (sel) => {
    itemGrantPending = sel;
    renderItemGrantSelected();
  });
};
$('itemGrantSend').onclick = async () => {
  if (!currentPlayer) {
    toast('Selecciona un jugador', true);
    return;
  }
  if (!itemGrantPending.length) {
    toast('Elige al menos un objeto primero', true);
    return;
  }
  const names = itemGrantPending
    .map((s) => (findCatalogDef(s.type, s.id) || {}).name || s.id)
    .join(', ');
  if (!(await confirmAsk('Entregar objetos', `${names} a ${currentPlayer.name}.`))) return;
  try {
    const items = itemGrantPending.slice();
    await patchSave(currentPlayer.uid, 'entregar_objeto', (s) => {
      const addOwned = (key, id) => {
        const arr = Array.isArray(s[key]) ? s[key] : [];
        if (!arr.some((a) => a && a.id === id)) arr.push({ id });
        s[key] = arr;
      };
      items.forEach((it) => {
        if (it.type === 'skin') addOwned('skinsOwned', it.id);
        else if (it.type === 'hat') addOwned('hatsOwned', it.id);
        else if (it.type === 'fx') addOwned('fxOwned', it.id);
        else if (it.type === 'tool') {
          s.items = s.items && typeof s.items === 'object' ? s.items : {};
          s.items[it.id] = num(s.items[it.id]) + Math.max(1, Math.min(20, num(it.qty, 1)));
        }
      });
      return s;
    });
    await sendNotice(currentPlayer.uid, 'Objetos recibidos', names.slice(0, 120));
    toast('Objetos entregados');
    itemGrantPending = [];
    renderItemGrantSelected();
  } catch (e) {
    toast(e.message, true);
  }
};

/* Contraparte de "Entregar objeto": quita una skin/sombrero/estela/
   herramienta de la mochila de un jugador puntual. Reutiliza el mismo
   selector (openRewardPicker), así que solo cubre los mismos 4 tipos que
   ya ofrece esa pestaña (no incluye mapas ni decoración del nido). Protege
   los objetos base (classic/fx-none) para no dejar al jugador sin nada
   equipable. */
let itemRevokePending = [];
function renderItemRevokeSelected() {
  const el = $('itemRevokeSelected');
  if (!el) return;
  if (!itemRevokePending.length) {
    el.innerHTML = '<span class="muted">Nada seleccionado todavía</span>';
    return;
  }
  el.innerHTML = itemRevokePending
    .map((s) => {
      return itemChip(s);
    })
    .join('');
}
if ($('itemRevokePick'))
  $('itemRevokePick').onclick = () => {
    if (!currentPlayer) {
      toast('Selecciona un jugador', true);
      return;
    }
    openRewardPicker(itemRevokePending, (sel) => {
      itemRevokePending = sel;
      renderItemRevokeSelected();
    });
  };
const PROTECTED_BASE_ID = { skin: 'classic', fx: 'fx-none' };
if ($('itemRevokeSend'))
  $('itemRevokeSend').onclick = async () => {
    if (!currentPlayer) {
      toast('Selecciona un jugador', true);
      return;
    }
    if (!itemRevokePending.length) {
      toast('Elige al menos un objeto primero', true);
      return;
    }
    const items = itemRevokePending.filter((it) => PROTECTED_BASE_ID[it.type] !== it.id);
    if (items.length < itemRevokePending.length) {
      toast('"classic" y "fx-none" son la base del juego y no se pueden quitar', true);
    }
    if (!items.length) return;
    const names = items.map((s) => (findCatalogDef(s.type, s.id) || {}).name || s.id).join(', ');
    if (!(await confirmAsk('Quitar objetos', `Se quitarán: ${names} a ${currentPlayer.name}.`)))
      return;
    try {
      await patchSave(currentPlayer.uid, 'quitar_objeto', (s) => {
        const removeOwned = (key, equipKey, id, fallback) => {
          const arr = Array.isArray(s[key]) ? s[key] : [];
          s[key] = arr.filter((a) => !(a && a.id === id));
          if (equipKey && s[equipKey] === id) s[equipKey] = fallback;
        };
        items.forEach((it) => {
          if (it.type === 'skin') removeOwned('skinsOwned', 'skin', it.id, 'classic');
          else if (it.type === 'hat') removeOwned('hatsOwned', 'hat', it.id, null);
          else if (it.type === 'fx') removeOwned('fxOwned', 'fx', it.id, 'fx-none');
          else if (it.type === 'tool') {
            s.items = s.items && typeof s.items === 'object' ? s.items : {};
            delete s.items[it.id];
          }
        });
        return s;
      });
      await sendNotice(currentPlayer.uid, 'Objetos retirados', names.slice(0, 120));
      toast('Objetos retirados');
      itemRevokePending = [];
      renderItemRevokeSelected();
    } catch (e) {
      toast(e.message, true);
    }
  };

async function loadRankings() {
  try {
    const [snap, hidden, recSnap, boardSnap, liveSnap] = await Promise.all([
      getDocs(collection(db, 'leaderboards/global/entries')),
      getDocs(collection(db, 'hiddenEntries/global/entries')).catch(() => ({
        docs: [],
      })),
      get(ref(rtdb, 'records/kills')),
      get(ref(rtdb, 'recordBoard')),
      get(ref(rtdb, 'leaderboard_live/global')),
    ]);
    const rows = [];
    snap.forEach((d) => rows.push({ uid: d.id, ...d.data() }));
    rows.sort((a, b) => num(b.best) - num(a.best));
    $('rankTable').querySelector('tbody').innerHTML =
      rows
        .map(
          (p, i) => `<tr data-uid="${esc(p.uid)}">
      <td>${i + 1}</td><td>${esc(p.name)}</td><td>${num(p.best)}</td><td>${num(p.level)}</td>
      <td class="mono">${esc(p.uid)}</td><td><button class="btn small" data-act="edit">✏️</button> <button class="btn small" data-act="hide">Ocultar</button> <button class="btn small danger" data-act="del">Borrar</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="6" class="muted">Sin entradas</td></tr>';
    $('rankTable')
      .querySelectorAll('tr[data-uid]')
      .forEach((tr) => {
        tr.querySelectorAll('button').forEach(
          (b) =>
            (b.onclick = async (e) => {
              e.stopPropagation();
              const uid = tr.dataset.uid;
              const entry = rows.find((p) => p.uid === uid);
              if (b.dataset.act === 'edit') {
                const name = window.prompt('Nombre del jugador', entry.name || '');
                if (name === null) return;
                const best = window.prompt('Mejor puntuación', String(num(entry.best)));
                if (best === null) return;
                const level = window.prompt('Nivel', String(num(entry.level, 1)));
                if (level === null) return;
                await setDoc(doc(db, 'leaderboards/global/entries', uid), {
                  ...entry,
                  name: String(name).trim().slice(0, 16) || 'Jugador',
                  best: Math.max(0, Math.min(10000000, num(best))),
                  level: Math.max(1, Math.min(999, num(level, 1))),
                  updatedAt: Date.now(),
                });
                await audit('editar_ranking', 'entry', uid, 'Editó la entrada de ' + entry.name);
                toast('Entrada editada');
              } else if (b.dataset.act === 'hide') {
                if (
                  !(await confirmAsk(
                    'Ocultar entrada',
                    'Se guarda una copia en hiddenEntries y se retira del ranking.',
                  ))
                )
                  return;
                await setDoc(doc(db, 'hiddenEntries/global/entries', uid), {
                  ...entry,
                  hiddenAt: Date.now(),
                  hiddenBy: me.uid,
                });
                await deleteDoc(doc(db, 'leaderboards/global/entries', uid));
                await remove(ref(rtdb, 'leaderboard_live/global/' + uid)).catch(() => null);
                await audit('ocultar_ranking', 'entry', uid, 'Ocultó a ' + entry.name);
              } else {
                if (
                  !(await confirmAsk('Borrar entrada', 'Se elimina permanentemente del ranking.'))
                )
                  return;
                await deleteDoc(doc(db, 'leaderboards/global/entries', uid));
                await audit('borrar_ranking', 'entry', uid, 'Borró a ' + entry.name, '', 'warn');
              }
              loadRankings();
            }),
        );
      });
    const hiddenRows = hidden.docs.map((d) => ({ uid: d.id, ...d.data() }));
    $('hiddenTable').querySelector('tbody').innerHTML =
      hiddenRows
        .map(
          (p) => `<tr>
      <td>${esc(p.name)}</td><td>${num(p.best)}</td><td>${esc(p.hiddenBy || '—')}</td>
      <td><button class="btn small" data-restore="${esc(p.uid)}">Restaurar</button> <button class="btn small danger" data-hidden-del="${esc(p.uid)}">Borrar</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="4" class="muted">Sin entradas ocultas</td></tr>';
    $('hiddenTable')
      .querySelectorAll('[data-restore]')
      .forEach(
        (b) =>
          (b.onclick = async () => {
            const p = hiddenRows.find((x) => x.uid === b.dataset.restore);
            const { hiddenAt, hiddenBy, ...clean } = p;
            await setDoc(doc(db, 'leaderboards/global/entries', p.uid), {
              ...clean,
              updatedAt: Date.now(),
            });
            await deleteDoc(doc(db, 'hiddenEntries/global/entries', p.uid));
            await audit('restaurar_ranking', 'entry', p.uid, 'Restauró a ' + p.name);
            toast('Entrada restaurada');
            loadRankings();
          }),
      );
    $('hiddenTable')
      .querySelectorAll('[data-hidden-del]')
      .forEach(
        (b) =>
          (b.onclick = async () => {
            if (!(await confirmAsk('Borrar copia oculta', 'Se elimina la copia de seguridad.')))
              return;
            await deleteDoc(doc(db, 'hiddenEntries/global/entries', b.dataset.hiddenDel));
            await audit(
              'borrar_oculta',
              'entry',
              b.dataset.hiddenDel,
              'Borró una entrada oculta',
              '',
              'warn',
            );
            loadRankings();
          }),
      );

    const v = recSnap.val();
    $('killRecordInfo').textContent = v
      ? `Récord actual: ${num(v.kills)} eliminaciones · ${esc(v.name || 'Jugador')} · ${fmt(v.at)}`
      : 'No hay récord global registrado.';
    if (v) {
      $('killUid').value = v.uid || '';
      $('killName').value = v.name || '';
      $('killKills').value = num(v.kills);
    }

    const board = boardSnap.val() || {};
    $('recordBoardTable').querySelector('tbody').innerHTML =
      Object.keys(board)
        .map((uid) => {
          const r = board[uid];
          return `<tr><td>${esc(r.name || uid)}</td><td>${num(r.kills)}</td><td>${fmt(r.at)}</td><td><button class="btn small danger" data-board="${esc(uid)}">Quitar</button></td></tr>`;
        })
        .join('') ||
      '<tr><td colspan="4" class="muted">Sin clasificación de eliminaciones</td></tr>';
    $('recordBoardTable')
      .querySelectorAll('[data-board]')
      .forEach(
        (b) =>
          (b.onclick = async () => {
            if (
              !(await confirmAsk(
                'Quitar del ranking',
                'Se eliminará esa entrada del tablero de eliminaciones.',
              ))
            )
              return;
            await remove(ref(rtdb, 'recordBoard/' + b.dataset.board));
            await audit(
              'quitar_recordboard',
              'record',
              b.dataset.board,
              'Quitó una entrada del tablero',
              '',
              'warn',
            );
            loadRankings();
          }),
      );

    const live = liveSnap.val() || {};
    $('liveBoardTable').querySelector('tbody').innerHTML =
      Object.keys(live)
        .map((uid) => {
          const r = live[uid];
          return `<tr><td>${esc(r.name || uid)}</td><td>${num(r.best)}</td><td class="mono">${esc(uid)}</td><td><button class="btn small danger" data-live="${esc(uid)}">Quitar</button></td></tr>`;
        })
        .join('') || '<tr><td colspan="4" class="muted">Sin ranking en vivo</td></tr>';
    $('liveBoardTable')
      .querySelectorAll('[data-live]')
      .forEach(
        (b) =>
          (b.onclick = async () => {
            await remove(ref(rtdb, 'leaderboard_live/global/' + b.dataset.live));
            await audit(
              'quitar_live',
              'entry',
              b.dataset.live,
              'Quitó una entrada del ranking en vivo',
            );
            loadRankings();
          }),
      );
  } catch (e) {
    toast(e.message, true);
  }
}

$('killSet').onclick = async () => {
  const uid = $('killUid').value.trim();
  const name = $('killName').value.trim().slice(0, 16);
  const kills = Math.max(1, Math.min(10000, num($('killKills').value, 1)));
  if (!uid || name.length < 2) {
    toast('UID y nombre son obligatorios', true);
    return;
  }
  if (!(await confirmAsk('Fijar récord', `Se fijará ${kills} eliminaciones para ${name}.`))) return;
  try {
    await set(ref(rtdb, 'records/kills'), { kills, uid, name, at: Date.now() });
    await set(ref(rtdb, 'recordBoard/' + uid), {
      name,
      kills,
      at: Date.now(),
    }).catch(() => null);
    await audit('fijar_record', 'record', uid, `Fijó ${kills} eliminaciones`, '', 'warn');
    toast('Récord fijado');
    loadRankings();
  } catch (e) {
    toast(e.message, true);
  }
};

async function syncRank() {
  const players = await getDocs(collection(db, 'players'));
  let n = 0;
  for (const d of players.docs) {
    const p = d.data();
    await setDoc(doc(db, 'leaderboards/global/entries', d.id), {
      uid: d.id,
      name: p.name || 'Jugador',
      best: num(p.best),
      last: num(p.last, num(p.best)),
      games: num(p.flights),
      level: num(p.level, 1),
      updatedAt: Date.now(),
    }).catch(() => null);
    await set(ref(rtdb, 'leaderboard_live/global/' + d.id), {
      name: p.name || 'Jugador',
      best: num(p.best),
      updatedAt: Date.now(),
    }).catch(() => null);
    n++;
  }
  await audit('sincronizar_ranking', 'leaderboard', 'global', `Sincronizó ${n} jugadores`);
  return n;
}
$('syncRankBtn').onclick = async () => {
  try {
    const n = await syncRank();
    toast('Ranking sincronizado: ' + n + ' jugadores');
    loadRankings();
  } catch (e) {
    toast(e.message, true);
  }
};
$('rankResetAll').onclick = async () => {
  if (
    !(await confirmAsk(
      'Reiniciar ranking completo',
      "Se oculta cada entrada del ranking global (se guarda una copia en 'Ocultas' y se puede restaurar una por una). Esta acción puede tardar si hay muchos jugadores.",
    ))
  )
    return;
  try {
    const snap = await getDocs(collection(db, 'leaderboards/global/entries'));
    let n = 0;
    for (const d of snap.docs) {
      const entry = d.data();
      await setDoc(doc(db, 'hiddenEntries/global/entries', d.id), {
        ...entry,
        hiddenAt: Date.now(),
        hiddenBy: me.uid,
      });
      await deleteDoc(doc(db, 'leaderboards/global/entries', d.id));
      await remove(ref(rtdb, 'leaderboard_live/global/' + d.id)).catch(() => null);
      n++;
    }
    await audit(
      'reiniciar_ranking',
      'leaderboard',
      'global',
      `Reinició el ranking global (${n} entradas ocultadas)`,
      '',
      'warn',
    );
    toast('Ranking reiniciado: ' + n + ' entradas ocultadas');
    loadRankings();
  } catch (e) {
    toast(e.message, true);
  }
};
$('resetKills').onclick = async () => {
  if (!(await confirmAsk('Reiniciar récord', 'Se borrará el récord global de eliminaciones.')))
    return;
  try {
    const rec = await get(ref(rtdb, 'records/kills'));
    await set(ref(rtdb, 'records/kills'), null);
    await audit(
      'reiniciar_record',
      'record',
      'kills',
      'Reinició el récord global',
      JSON.stringify(rec.val() || {}),
      'warn',
    );
    toast('Récord reiniciado');
    loadRankings();
  } catch (e) {
    toast(e.message, true);
  }
};

const GAME_VERSION = '3.32.0'; // versión del juego que acompaña a este panel
const DEFAULT_CFG = {
  coinMul: 1,
  xpMul: 1,
  rewardMul: 1,
  shopBase: 100,
  goldenChance: 5,
  xpBase: 70,
  xpCurve: 1.45,
  xpFlat: 40,
  playBonus: 1,
  version: GAME_VERSION,
  events: true,
  maintenance: false,
  maintenanceShop: false,
  maintenanceMaps: false,
  maintenanceMsg: '',
  notice: '',
};
function renderMaintStatus(c) {
  if (!$('maintStatus')) return;
  const parts = [];
  parts.push(c.maintenance ? '🔴 Global: ACTIVO' : '🟢 Global: apagado');
  parts.push(c.maintenanceShop ? '🔴 Tienda: ACTIVO' : '🟢 Tienda: apagado');
  parts.push(c.maintenanceMaps ? '🔴 Mapas: ACTIVO' : '🟢 Mapas: apagado');
  if (c.maintenanceMsg) parts.push('Mensaje: "' + c.maintenanceMsg + '"');
  $('maintStatus').textContent = parts.join('  ·  ');
}
async function loadConfig() {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    const c = { ...DEFAULT_CFG, ...(snap.exists() ? snap.data() : {}) };
    const feat = c.features || {};
    $('cfgCoinMul').value = c.coinMul ?? 1;
    $('cfgXpMul').value = c.xpMul ?? 1;
    $('cfgRewardMul').value = c.rewardMul ?? 1;
    $('cfgShopBase').value = c.shopBase ?? 100;
    if ($('cfgGoldenChance')) $('cfgGoldenChance').value = c.goldenChance ?? 5;
    if ($('cfgXpBase')) $('cfgXpBase').value = c.xpBase ?? 70;
    if ($('cfgXpCurve')) $('cfgXpCurve').value = c.xpCurve ?? 1.45;
    if ($('cfgXpFlat')) $('cfgXpFlat').value = c.xpFlat ?? 40;
    if ($('cfgPlayBonus')) $('cfgPlayBonus').value = c.playBonus ?? 1;
    $('cfgVersion').value = c.version || GAME_VERSION;
    $('cfgMinVersion').value = c.minVersion || '2.5.0';
    $('cfgEvents').checked = c.events !== false;
    $('cfgFeatLeaderboard').checked = feat.leaderboard !== false;
    $('cfgFeatPresence').checked = feat.presence !== false;
    $('cfgFeatCloudSave').checked = feat.cloudSave !== false;
    $('cfgFeatCatalog').checked = feat.catalog !== false;
    $('cfgFeatDuels').checked = feat.duels !== false;
    $('bannerText').value = c.notice || '';
    if ($('maintGlobal')) {
      $('maintGlobal').checked = !!c.maintenance;
      $('maintShop').checked = !!c.maintenanceShop;
      $('maintMaps').checked = !!c.maintenanceMaps;
      $('maintMsg').value = c.maintenanceMsg || '';
      renderMaintStatus(c);
    }
    return true;
  } catch (e) {
    toast(e.message, true);
    return false;
  }
}
async function saveConfig(extra = {}) {
  const beforeSnap = await getDoc(doc(db, 'config', 'app'));
  const before = beforeSnap.exists() ? beforeSnap.data() : null;
  const patch = {
    coinMul: Math.max(0.1, Math.min(10, num($('cfgCoinMul').value, 1))),
    xpMul: Math.max(0.1, Math.min(10, num($('cfgXpMul').value, 1))),
    rewardMul: Math.max(0.1, Math.min(10, num($('cfgRewardMul').value, 1))),
    shopBase: Math.max(1, Math.min(100000, num($('cfgShopBase').value, 100))),
    goldenChance: $('cfgGoldenChance')
      ? Math.max(0, Math.min(100, num($('cfgGoldenChance').value, 5)))
      : 5,
    xpBase: $('cfgXpBase') ? Math.max(1, Math.min(1000, num($('cfgXpBase').value, 70))) : 70,
    xpCurve: $('cfgXpCurve') ? Math.max(1, Math.min(3, num($('cfgXpCurve').value, 1.45))) : 1.45,
    xpFlat: $('cfgXpFlat') ? Math.max(0, Math.min(1000, num($('cfgXpFlat').value, 40))) : 40,
    playBonus: $('cfgPlayBonus') ? Math.max(0, Math.min(10, num($('cfgPlayBonus').value, 1))) : 1,
    version: $('cfgVersion').value.trim().slice(0, 16) || GAME_VERSION,
    minVersion: $('cfgMinVersion').value.trim().slice(0, 16) || '2.5.0',
    events: $('cfgEvents').checked,
    maintenance: $('maintGlobal') ? $('maintGlobal').checked : false,
    maintenanceShop: $('maintShop') ? $('maintShop').checked : false,
    maintenanceMaps: $('maintMaps') ? $('maintMaps').checked : false,
    maintenanceMsg: $('maintMsg') ? $('maintMsg').value.trim().slice(0, 140) : '',
    notice: $('bannerText').value.trim(),
    features: {
      leaderboard: $('cfgFeatLeaderboard').checked,
      presence: $('cfgFeatPresence').checked,
      cloudSave: $('cfgFeatCloudSave').checked,
      catalog: $('cfgFeatCatalog').checked,
      duels: $('cfgFeatDuels').checked,
    },
    updatedAt: Date.now(),
    ...extra,
  };
  await setDoc(doc(db, 'config', 'app'), patch, { merge: true });
  await audit(
    'configuracion',
    'config',
    'app',
    'Actualizó la configuración global',
    JSON.stringify({ before, after: patch }),
  );
  return patch;
}
$('cfgSave').onclick = async () => {
  try {
    await saveConfig();
    toast('Configuración guardada');
  } catch (e) {
    toast(e.message, true);
  }
};
$('bannerSave').onclick = async () => {
  try {
    await saveConfig();
    toast('Banner guardado');
  } catch (e) {
    toast(e.message, true);
  }
};
if ($('maintSave'))
  $('maintSave').onclick = async () => {
    try {
      const patch = await saveConfig();
      renderMaintStatus(patch);
      toast('Mantenimiento guardado: se aplica en el juego al instante');
    } catch (e) {
      toast(e.message, true);
    }
  };
/* Un jugador con una versión por debajo de "Versión mínima" ve una
   pantalla de actualización obligatoria antes de poder jugar (ver
   js/main.js, isVersionBlocked). Este botón es el atajo de "control
   total": en vez de ir a Economía a copiar el número a mano, iguala la
   versión mínima a la versión actual de un clic. */
if ($('maintForceUpdate'))
  $('maintForceUpdate').onclick = async () => {
    if (
      !(await confirmAsk(
        'Forzar actualización de clientes',
        `Todo jugador con una versión distinta de "${$('cfgVersion').value}" verá una pantalla para actualizar antes de poder jugar.`,
      ))
    )
      return;
    try {
      $('cfgMinVersion').value = $('cfgVersion').value;
      const patch = await saveConfig();
      renderMaintStatus(patch);
      toast('Actualización forzada: se aplica en el juego al instante');
    } catch (e) {
      toast(e.message, true);
    }
  };
if ($('maintExportPlayersCsv'))
  $('maintExportPlayersCsv').onclick = async () => {
    try {
      const snap = await getDocs(collection(db, 'players'));
      const rows = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
      const esc_csv = (s) => '"' + String(s).replace(/"/g, '""') + '"';
      const head = 'uid,nombre,nivel,monedas,record,vuelos,baneado\n';
      const body = rows
        .map((p) =>
          [
            esc_csv(p.uid),
            esc_csv(p.name || ''),
            num(p.level, 1),
            num(p.coins),
            num(p.best),
            num(p.flights),
            p.banned ? 'si' : 'no',
          ].join(','),
        )
        .join('\n');
      download('pio-vuelo-jugadores.csv', head + body, 'text/csv');
      toast(rows.length + ' jugador(es) exportados');
    } catch (e) {
      toast(e.message, true);
    }
  };
/* Zona de peligro: borra TODOS los objetos de un tipo de catálogo de una
   sola vez. Reutiliza el mismo bucle "contar éxitos + un solo audit" que
   ya usa catBulkSelected, pero sobre la colección entera en vez de una
   selección puntual. */
if ($('maintWipeBtn'))
  $('maintWipeBtn').onclick = async () => {
    const type = $('maintWipeType').value;
    const snap = await getDocs(collection(db, 'catalog', type, 'items')).catch(() => null);
    const ids = snap ? snap.docs.map((d) => d.id) : [];
    if (!ids.length) {
      toast('Esa categoría ya está vacía');
      return;
    }
    if (
      !(await confirmAsk(
        `Vaciar "${type}"`,
        `Se borrarán los ${ids.length} objeto(s) de "${type}" del catálogo en la nube. Esta acción no se puede deshacer.`,
      ))
    )
      return;
    try {
      let n = 0;
      for (const id of ids) {
        await deleteDoc(doc(db, 'catalog', type, 'items', id))
          .then(() => n++)
          .catch(() => null);
      }
      await audit(
        'vaciar_catalogo',
        'catalog',
        type,
        `Vació la categoría "${type}" completa (${n} objeto(s))`,
        '',
        'warn',
      );
      $('maintWipeResult').textContent = `${n} objeto(s) de "${type}" eliminados.`;
      toast(`"${type}" vaciado: ${n} objeto(s) eliminados`);
      if (currentSection === 'catalog') loadCatalog();
    } catch (e) {
      toast(e.message, true);
    }
  };

$('rewardLoad').onclick = async () => {
  const uid = $('rewardUid').value.trim();
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  try {
    const snap = await getDoc(doc(db, 'players', uid));
    $('rewardInfo').textContent = snap.exists()
      ? `${snap.data().name || 'Jugador'} · Nv. ${num(snap.data().level, 1)} · ${num(snap.data().coins)} monedas`
      : 'No existe ese jugador.';
  } catch (e) {
    toast(e.message, true);
  }
};
async function grantReward(uid, coins, xp, parts, shields, item, itemN) {
  const snap = await getDoc(doc(db, 'players', uid));
  if (!snap.exists()) throw new Error('No existe ese jugador: ' + uid);
  const p = snap.data();
  // coins/xp/parts/shields pueden venir en negativo (quitar en vez de dar):
  // el resultado siempre se recorta a un mínimo de 0, nunca baja de ahí.
  const nextCoins = Math.max(0, num(p.coins) + coins);
  const nextXp = Math.max(0, num(p.xp) + xp);
  const nextParts = Math.max(0, num(p.parts) + parts);
  const nextShields = Math.max(0, num(p.shields) + shields);
  await updateDoc(doc(db, 'players', uid), {
    coins: nextCoins,
    xp: nextXp,
    parts: nextParts,
    shields: nextShields,
    updatedAt: Date.now(),
  });
  await patchSave(uid, 'recompensa', (s) => {
    s.coins = Math.max(0, num(s.coins) + coins);
    s.xp = Math.max(0, num(s.xp) + xp);
    s.parts = Math.max(0, num(s.parts) + parts);
    s.shields = Math.max(0, num(s.shields) + shields);
    if (item) {
      s.items = s.items && typeof s.items === 'object' ? s.items : {};
      s.items[item] = Math.max(0, num(s.items[item]) + itemN);
    }
    return s;
  });
  const signed = (n, label) => (n >= 0 ? '+' : '') + n + ' ' + label;
  const bits = [];
  if (coins) bits.push(signed(coins, 'monedas'));
  if (xp) bits.push(signed(xp, 'XP'));
  if (parts) bits.push(signed(parts, 'piezas'));
  if (shields) bits.push(signed(shields, 'escudos'));
  if (item) bits.push(item + ' ' + (itemN >= 0 ? '+' : '') + itemN);
  const verb = coins + xp + parts + shields + itemN >= 0 ? 'Entregó' : 'Ajustó';
  await sendNotice(
    uid,
    itemN < 0 || coins < 0 || xp < 0 || parts < 0 || shields < 0
      ? 'Progreso ajustado'
      : 'Recompensa recibida',
    bits.join(' · '),
  );
  await audit('recompensa', 'player', uid, verb + ' ' + bits.join(', '));
  return bits.join(', ');
}
$('rewardSend').onclick = async () => {
  const uid = $('rewardUid').value.trim();
  const coins = num($('rewardCoins').value);
  const xp = num($('rewardXp').value);
  const parts = num($('rewardParts').value);
  const shields = num($('rewardShields').value);
  const item = $('rewardItem').value.trim().slice(0, 32);
  const itemN = num($('rewardItemN').value, 1);
  if (!uid || (!coins && !xp && !parts && !shields && !item)) {
    toast('UID y cantidades son obligatorios', true);
    return;
  }
  if (
    (coins < 0 || xp < 0 || parts < 0 || shields < 0 || (item && itemN < 0)) &&
    role !== 'superadmin'
  ) {
    toast('Solo un superadmin puede quitar progreso (valores negativos)', true);
    return;
  }
  try {
    const txt = await grantReward(uid, coins, xp, parts, shields, item, itemN);
    toast(
      (coins + xp + parts + shields + itemN >= 0
        ? 'Recompensa entregada: '
        : 'Progreso ajustado: ') + txt,
    );
    $('rewardLoad').click();
  } catch (e) {
    toast(e.message, true);
  }
};

$('batchSend').onclick = async () => {
  const coins = Math.max(0, num($('batchCoins').value));
  const xp = Math.max(0, num($('batchXp').value));
  if (!coins && !xp) {
    toast('Indica monedas o XP', true);
    return;
  }
  if (
    !(await confirmAsk(
      'Recompensa masiva',
      `Se entregará a todos los jugadores: ${coins} monedas y ${xp} XP.`,
    ))
  )
    return;
  try {
    const snap = await getDocs(collection(db, 'players'));
    let ok = 0;
    for (const d of snap.docs) {
      await grantReward(d.id, coins, xp, 0, 0, '', 1)
        .then(() => ok++)
        .catch(() => null);
    }
    await audit(
      'recompensa_masiva',
      'players',
      'all',
      `Entregó ${coins} monedas y ${xp} XP a ${ok} jugadores`,
      '',
      'warn',
    );
    toast('Recompensa entregada a ' + ok + ' jugadores');
  } catch (e) {
    toast(e.message, true);
  }
};

$('globalSend').onclick = async () => {
  const title = $('globalTitle').value.trim();
  const body = $('globalBody').value.trim();
  if (!title || !body) {
    toast('Título y mensaje son obligatorios', true);
    return;
  }
  if (
    !(await confirmAsk('Aviso global', `Se enviará "${title}" a todos los jugadores registrados.`))
  )
    return;
  try {
    const snap = await getDocs(collection(db, 'players'));
    let sent = 0;
    for (const d of snap.docs) {
      await sendNotice(d.id, title, body);
      sent++;
    }
    await audit('aviso_global', 'players', 'all', `Aviso "${title}" enviado a ${sent} jugadores`);
    toast(`Aviso enviado a ${sent} jugadores`);
  } catch (e) {
    toast(e.message, true);
  }
};

async function loadConfigView() {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    $('configView').value = snap.exists() ? JSON.stringify(snap.data(), null, 2) : '{}';
  } catch (e) {
    toast(e.message, true);
  }
}

async function loadAdmins() {
  try {
    const snap = await getDocs(collection(db, 'admins'));
    const rows = [];
    snap.forEach((d) => rows.push({ uid: d.id, ...d.data() }));
    $('adminsTable').querySelector('tbody').innerHTML =
      rows
        .map(
          (a) => `<tr>
      <td>${esc(a.email || '—')}</td><td class="mono">${esc(a.uid)}</td><td>${esc(a.role)}</td>
      <td>${a.active ? '<span class="pill">Activo</span>' : 'Inactivo'}</td></tr>`,
        )
        .join('') || '<tr><td colspan="4">Sin administradores</td></tr>';
  } catch (e) {
    toast(e.message, true);
  }
}
$('roleSave').onclick = async () => {
  if (role !== 'superadmin') {
    toast('Solo un superadmin puede cambiar roles', true);
    return;
  }
  const uid = $('roleUid').value.trim();
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  const payload = {
    uid,
    email: $('roleEmail').value.trim(),
    role: $('roleSelect').value,
    active: $('roleActive').checked,
    updatedAt: Date.now(),
    createdBy: me.uid,
  };
  try {
    await setDoc(doc(db, 'admins', uid), payload, { merge: true });
    await set(ref(rtdb, 'admins/' + uid), {
      uid,
      role: payload.role,
      active: payload.active,
      email: payload.email,
      updatedAt: Date.now(),
    });
    await audit('rol', 'admin', uid, `Rol ${payload.role} · activo=${payload.active}`);
    toast('Rol guardado y espejo RTDB actualizado');
    loadAdmins();
  } catch (e) {
    toast(e.message, true);
  }
};
$('roleDelete').onclick = async () => {
  if (role !== 'superadmin') {
    toast('Solo un superadmin puede revocar accesos', true);
    return;
  }
  const uid = $('roleUid').value.trim();
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  if (uid === me.uid) {
    toast('No puedes revocar tu propio acceso', true);
    return;
  }
  if (
    !(await confirmAsk('Revocar acceso', 'Se eliminará el rol en Firestore y su espejo en RTDB.'))
  )
    return;
  try {
    await deleteDoc(doc(db, 'admins', uid));
    await remove(ref(rtdb, 'admins/' + uid));
    await audit('revocar_rol', 'admin', uid, 'Acceso revocado', '', 'warn');
    toast('Acceso revocado');
    loadAdmins();
  } catch (e) {
    toast(e.message, true);
  }
};

// Acciones que guardan un "antes/después" en `details` (JSON) y por tanto se
// pueden deshacer con un clic, sin tener que recordar qué valor había antes.
const UNDOABLE_ACTIONS = ['guardar_catalogo', 'borrar_catalogo', 'configuracion'];
function undoablePayload(a) {
  if (UNDOABLE_ACTIONS.indexOf(a.action) === -1) return null;
  try {
    const d = JSON.parse(a.details || '{}');
    if (!('before' in d)) return null;
    return d;
  } catch (e) {
    return null;
  }
}
async function loadAudit() {
  try {
    const q = query(collection(db, 'adminAudit'), orderBy('at', 'desc'), limit(150));
    const snap = await getDocs(q);
    auditRowsCache = snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
    $('auditTable').querySelector('tbody').innerHTML =
      auditRowsCache
        .map((a, i) => {
          const canUndo = undoablePayload(a) != null;
          return `<tr><td>${fmt(a.at)}</td><td>${esc(a.actorEmail || a.actorUid)}</td><td>${esc(a.action)}</td><td>${esc(a.summary)} ${esc(a.details || '')}</td><td>${canUndo ? `<button class="btn small" data-undo="${i}">↩️ Deshacer</button>` : ''}</td></tr>`;
        })
        .join('') || '<tr><td colspan="5">Sin acciones registradas</td></tr>';
    $('auditTable')
      .querySelectorAll('[data-undo]')
      .forEach((b) => (b.onclick = () => undoAudit(Number(b.dataset.undo))));
  } catch (e) {
    toast('No se pudo leer la auditoría: ' + e.message, true);
  }
}
/* Mantenimiento de la propia auditoría: sin esto, adminAudit crece para
   siempre. Borra solo lo más viejo que el corte elegido; la purga misma
   queda registrada como una nueva entrada (después de borrar, para no
   borrarse a sí misma). */
if ($('auditPurgeBtn'))
  $('auditPurgeBtn').onclick = async () => {
    const days = Math.max(7, Math.min(3650, num($('auditPurgeDays').value, 180)));
    const cutoff = Date.now() - days * 86400000;
    try {
      const q = query(collection(db, 'adminAudit'), where('at', '<', cutoff));
      const snap = await getDocs(q);
      if (!snap.docs.length) {
        toast('No hay entradas más viejas que ' + days + ' días');
        return;
      }
      if (
        !(await confirmAsk(
          'Purgar auditoría antigua',
          `Se borrarán ${snap.docs.length} entrada(s) de más de ${days} días. Esta acción no se puede deshacer.`,
        ))
      )
        return;
      let n = 0;
      for (const d of snap.docs) {
        await deleteDoc(d.ref)
          .then(() => n++)
          .catch(() => null);
      }
      await audit(
        'purgar_auditoria',
        'config',
        'adminAudit',
        `Purgó ${n} entrada(s) de auditoría de más de ${days} días`,
        '',
        'warn',
      );
      toast(n + ' entrada(s) purgadas');
      loadAudit();
    } catch (e) {
      toast(e.message, true);
    }
  };
async function undoAudit(i) {
  const a = auditRowsCache[i];
  const payload = a && undoablePayload(a);
  if (!payload) return;
  if (
    !(await confirmAsk(
      'Deshacer cambio',
      `Se revertirá: "${a.summary}". Esto queda registrado como un nuevo cambio.`,
    ))
  )
    return;
  try {
    if (a.action === 'configuracion') {
      if (payload.before) await setDoc(doc(db, 'config', 'app'), payload.before);
      await audit('deshacer', 'config', 'app', 'Deshizo "' + a.summary + '"');
    } else if (a.action === 'guardar_catalogo' || a.action === 'borrar_catalogo') {
      // targetId tiene forma "tipo/id"
      const slash = String(a.targetId || '').indexOf('/');
      const type = slash === -1 ? $('catType').value : a.targetId.slice(0, slash);
      const id = slash === -1 ? a.targetId : a.targetId.slice(slash + 1);
      if (payload.before) await setDoc(doc(db, 'catalog', type, 'items', id), payload.before);
      else await deleteDoc(doc(db, 'catalog', type, 'items', id));
      await audit('deshacer', 'catalog', type + '/' + id, 'Deshizo "' + a.summary + '"');
    }
    toast('Cambio deshecho');
    loadAudit();
    if (currentSection === 'catalog') loadCatalog();
    if (currentSection === 'config') loadConfig();
  } catch (e) {
    toast(e.message, true);
  }
}

/* ==================================================================
   EVENTOS
   La lectura del documento, los textos y la tarjeta son los del juego
   (game/events.js): la vista previa es exactamente lo que verá el jugador.
   ================================================================== */
EVT.lookup = artDef;
let evEditing = null;
let evRows = [];
let evFilter = '';
let evRewards = [];
let evMissions = []; // [{id, metric, goal, title, desc, reward}]
let evCgTiers = []; // [{at, reward}]
let evStyle = ''; // '' = el color propio del tipo

const evArt = (type, def, w, h) => {
  const t = document.createElement('template');
  t.innerHTML = artSlot(type, def.id, w, h);
  return t.content.firstElementChild;
};
// Estado real de un evento, contando las repeticiones.
function evStatus(raw) {
  const ev = EVT.normalize(raw, raw.id);
  const win = EVT.windowOf(ev);
  if (!ev.active) return { k: 'off', t: '⛔ Apagado', win };
  if (!win) return { k: 'end', t: '⚪ Terminado', win };
  return win.live ? { k: 'live', t: '🟢 En curso', win } : { k: 'soon', t: '🔵 Programado', win };
}

/* --- Premios: monedas, XP, piezas, escudos y objetos en una sola fila --- */
const RW_FIELDS = [
  ['coins', '🪙', 'Monedas'],
  ['xp', '⭐', 'XP'],
  ['parts', '🔩', 'Piezas'],
  ['shields', '🛡️', 'Escudos'],
];
function rewardRowHtml(r) {
  return (
    '<div class="ev-rw"><span class="muted">Premio</span>' +
    RW_FIELDS.map(([k, ic, n]) => `<label title="${n}">${ic}<input type="number" min="0" data-rk="${k}" aria-label="${n}" value="${num(r[k]) || ''}" placeholder="0" /></label>`).join('') +
    '<button type="button" class="btn small" data-rk-items>🎁 Objetos</button>' +
    (r.items || []).map((it) => itemChip(it, qtyText(it))).join('') +
    '</div>'
  );
}
// Conecta las filas de misiones y de metas: cada campo guarda en su fila.
function wireRows(box, list, redraw, preview = paintEvPreview) {
  box.querySelectorAll('[data-i]').forEach((row) => {
    const it = list[Number(row.dataset.i)];
    row.querySelectorAll('[data-f]').forEach((el) => {
      el.oninput = () => {
        it[el.dataset.f] = el.type === 'number' ? Math.max(0, Math.floor(num(el.value))) : el.value;
        if (el.dataset.f === 'metric') redraw();
      };
      if (el.dataset.f === 'goal')
        el.onchange = redraw; // actualiza el título automático
    });
    row.querySelectorAll('[data-rk]').forEach((el) => {
      el.oninput = () => (it.reward[el.dataset.rk] = Math.max(0, Math.floor(num(el.value))));
    });
    row.querySelector('[data-rk-items]').onclick = () =>
      openRewardPicker(it.reward.items || [], (sel) => {
        it.reward.items = sel;
        redraw();
      });
    row.querySelector('[data-rm]').onclick = () => {
      list.splice(list.indexOf(it), 1);
      redraw();
    };
  });
  preview();
}
const newMissionId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function renderEvMissions() {
  $('evMissionCount').textContent = evMissions.length ? evMissions.length + ' de 8' : '';
  $('evMissions').innerHTML = evMissions.length
    ? evMissions
        .map((m, i) => {
          const k = EVT.METRICS[m.metric];
          return `<div class="ev-item" data-i="${i}"><div class="ev-item-h"><span class="ev-n">${k.icon}</span>
          <label class="grow">Qué hay que hacer<select data-f="metric">${Object.entries(EVT.METRICS)
            .map(([id, x]) => `<option value="${id}"${id === m.metric ? ' selected' : ''}>${x.icon} ${esc(x.name)}</option>`)
            .join('')}</select></label>
          <label class="ev-goal">Cantidad<input type="number" min="1" data-f="goal" value="${num(m.goal)}" /></label>
          <button type="button" class="btn small danger" data-rm aria-label="Quitar misión">✕</button></div>
          <p class="muted">ℹ️ ${esc(k.how)} Sugerido: ${k.rec.join(', ')}.</p>
          <div class="form-grid"><label>Título<input data-f="title" maxlength="60" value="${esc(m.title || '')}" placeholder="${esc(EVT.missionTitle({ metric: m.metric, goal: num(m.goal) || 1 }))}" /></label>
          <label>Explicación<input data-f="desc" maxlength="160" value="${esc(m.desc || '')}" placeholder="${esc(k.how)}" /></label></div>
          ${rewardRowHtml(m.reward)}</div>`;
        })
        .join('')
    : '<p class="muted">Sin misiones. Pulsa «Sugerir misiones» para empezar con unas ya explicadas.</p>';
  wireRows($('evMissions'), evMissions, renderEvMissions);
}
function renderEvCgTiers() {
  evCgTiers.length && ($('evCgStep').open = true);
  $('evCgTiersList').innerHTML = evCgTiers.length
    ? evCgTiers
        .map(
          (t, i) => `<div class="ev-item" data-i="${i}"><div class="ev-item-h"><span class="ev-n">${i + 1}</span>
          <label class="grow">Al llegar entre todos a<input type="number" min="1" data-f="at" value="${num(t.at) || ''}" placeholder="5000" /></label>
          <button type="button" class="btn small danger" data-rm aria-label="Quitar meta">✕</button></div>${rewardRowHtml(t.reward)}</div>`,
        )
        .join('')
    : '<p class="muted">Sin metas. Añade al menos una con su premio.</p>';
  wireRows($('evCgTiersList'), evCgTiers, renderEvCgTiers);
}
function renderEvRewardChips() {
  $('evRewardChips').innerHTML = evRewards.length
    ? evRewards.map((r) => itemChip(r, qtyText(r))).join('')
    : '<span class="muted">Ninguno seleccionado</span>';
  paintEvPreview();
}
$('evPickRewards').onclick = () =>
  openRewardPicker(evRewards, (sel) => {
    evRewards = sel;
    renderEvRewardChips();
  });
function addMissions(list) {
  evMissions = evMissions
    .concat(list.map(([metric, goal, reward]) => ({ id: newMissionId(), metric, goal, title: '', desc: '', reward: { ...reward } })))
    .slice(0, 8);
  renderEvMissions();
}
$('evAddMission').onclick = () => {
  if (evMissions.length >= 8) return toast('Un evento admite hasta 8 misiones', true);
  addMissions([['runs', 5, { coins: 100 }]]);
};
const EV_SUGGEST = {
  reto: [['score', 25, { coins: 150 }], ['pipes', 150, { coins: 200, xp: 50 }], ['bosses', 2, { parts: 2 }]],
  bonus: [['runs', 5, { coins: 100 }], ['coins', 200, { xp: 80 }]],
  temporada: [['daily', 2, { coins: 150 }], ['coins', 300, { coins: 250 }], ['powers', 15, { shields: 2 }]],
  comunidad: [['runs', 10, { coins: 150 }], ['mp', 2, { coins: 200, xp: 60 }]],
};
$('evSuggest').onclick = () => {
  const have = evMissions.map((m) => m.metric);
  const list = EV_SUGGEST[$('evKind').value].filter((m) => have.indexOf(m[0]) === -1);
  if (!list.length) return toast('Ya tienes las misiones sugeridas para este tipo', true);
  addMissions(list);
};
$('evCgAddTier').onclick = () => {
  if (evCgTiers.length >= 10) return toast('Puedes poner hasta 10 metas', true);
  const last = evCgTiers[evCgTiers.length - 1];
  if (!$('evCgMetric').value) $('evCgMetric').value = 'pipes';
  evCgTiers.push({ at: last ? num(last.at) * 2 : 5000, reward: { coins: 200 } });
  renderEvCgTiers();
};

/* --- Tipo, colores y fechas --- */
$('evKind').innerHTML = Object.entries(EVT.KINDS).map(([id, k]) => `<option value="${id}">${k.icon} ${k.name}</option>`).join('');
function renderEvStyles() {
  const cur = evStyle || EVT.KINDS[$('evKind').value].style;
  $('evKindHelp').textContent = 'ℹ️ ' + EVT.KINDS[$('evKind').value].what;
  $('evStyles').innerHTML = Object.entries(EVT.STYLES)
    .map(([id, s]) => `<button type="button" data-st="${id}" class="${id === cur ? 'on' : ''}" aria-pressed="${id === cur}" style="background:linear-gradient(120deg,${s.c.join(',')})">${s.fx[0]} ${s.name}</button>`)
    .join('');
  $('evStyles').querySelectorAll('[data-st]').forEach((b) => {
    b.onclick = () => {
      evStyle = b.dataset.st;
      renderEvStyles();
      paintEvPreview();
    };
  });
}
$('evKind').onchange = renderEvStyles;
function setEvRecDaysChecked(days) {
  document.querySelectorAll('.evRecDay').forEach((c) => {
    c.checked = Array.isArray(days) && days.indexOf(Number(c.value)) !== -1;
  });
}
function updateEvRecFieldsVisibility() {
  const t = $('evRecType').value;
  document.querySelectorAll('.ev-once').forEach((el) => el.classList.toggle('hidden', t !== 'none'));
  $('evRecDaysWrap').classList.toggle('hidden', t !== 'weekly');
  $('evRecHourWrap').classList.toggle('hidden', t !== 'weekly');
  $('evRecDurationWrap').classList.toggle('hidden', t === 'none');
  $('evRecEveryWrap').classList.toggle('hidden', t !== 'interval');
  $('evRecAnchorWrap').classList.toggle('hidden', t !== 'interval');
}
$('evRecType').onchange = updateEvRecFieldsVisibility;
let evAnchorNow = Date.now(); // misma referencia mientras se edita
function evRecurrenceFromForm() {
  const type = $('evRecType').value;
  if (type === 'weekly')
    return {
      type: 'weekly',
      days: Array.from(document.querySelectorAll('.evRecDay')).filter((c) => c.checked).map((c) => Number(c.value)),
      startHour: Math.max(0, Math.min(23, num($('evRecHour').value))),
      durationHours: Math.max(1, num($('evRecDuration').value, 24)),
    };
  if (type === 'interval')
    return {
      type: 'interval',
      anchorDate: localInputToMs($('evRecAnchor').value) || evAnchorNow,
      everyDays: Math.max(1, num($('evRecEvery').value, 7)),
      durationHours: Math.max(1, num($('evRecDuration').value, 24)),
    };
  return null;
}
async function fillEvMaps() {
  const cur = $('evExclusiveMap').value;
  let ids = window.DAT.MAPS.map((m) => m.id);
  try {
    ids = await catalogIds('maps');
  } catch (e) {
    /* sin red: quedan los mapas de fábrica */
  }
  $('evExclusiveMap').innerHTML =
    '<option value="">Ninguno</option>' +
    ids
      .map((id) => {
        const m = artDef('map', id);
        return `<option value="${esc(id)}">${m ? esc((m.exclusive ? '💎 ' : '') + (m.icon || '🗺️') + ' ' + m.name) : esc(id)}</option>`;
      })
      .join('');
  setEvMap($('evExclusiveMap').dataset.want || cur);
}
// La lista llega de la nube: si aún no está, se recuerda lo que hay que elegir.
function setEvMap(id) {
  const sel = $('evExclusiveMap');
  sel.dataset.want = id || '';
  if (id && ![...sel.options].some((o) => o.value === id)) sel.add(new Option(id, id));
  sel.value = id || '';
}
$('evExclusiveMap').onchange = () => ($('evExclusiveMap').dataset.want = $('evExclusiveMap').value);

/* --- Formulario ↔ documento --- */
const cleanRw = (r) => EVT.cleanReward(r) || {};
function evFromForm() {
  const recurrence = evRecurrenceFromForm();
  const metric = $('evCgMetric').value;
  return {
    name: $('evName').value.trim().slice(0, 48),
    icon: $('evIcon').value.trim() || '🎉',
    desc: $('evDesc').value.trim().slice(0, 300),
    kind: $('evKind').value,
    style: evStyle || EVT.KINDS[$('evKind').value].style,
    coins: Math.max(0, Math.floor(num($('evCoins').value))),
    xp: Math.max(0, Math.floor(num($('evXp').value))),
    mult: Math.max(1, Math.min(5, num($('evMult').value, 1))),
    xpMult: Math.max(1, Math.min(5, num($('evXpMult').value, 1))),
    active: $('evActive').checked,
    teaser: $('evTeaser').checked,
    start: recurrence ? 0 : localInputToMs($('evStart').value),
    end: recurrence ? 0 : localInputToMs($('evEnd').value),
    rewards: evRewards.map((r) => ({ type: r.type, id: r.id, qty: r.qty || 1 })),
    missions: evMissions.map((m) => ({ id: m.id, metric: m.metric, goal: num(m.goal), title: (m.title || '').trim(), desc: (m.desc || '').trim(), reward: cleanRw(m.reward) })),
    prizeNeeds: $('evPrizeNeeds').value,
    recurrence,
    exclusiveMapId: $('evExclusiveMap').value || null,
    communityGoal:
      metric && evCgTiers.length
        ? { metric, tiers: evCgTiers.map((t) => ({ at: num(t.at), reward: cleanRw(t.reward) })).sort((a, b) => a.at - b.at) }
        : null,
  };
}
// Rellena el editor. Sirve para editar, duplicar, plantillas y evento nuevo.
function fillEventForm(e, opts) {
  const asCopy = opts && opts.asCopy;
  const rec = e.recurrence && e.recurrence.type ? e.recurrence : null;
  evAnchorNow = Date.now();
  $('evName').value = (e.name || '') + (asCopy ? ' (copia)' : '');
  $('evIcon').value = e.icon || '🎉';
  $('evDesc').value = e.desc || '';
  $('evKind').value = EVT.KINDS[e.kind] ? e.kind : 'reto';
  evStyle = EVT.STYLES[e.style] ? e.style : '';
  $('evCoins').value = num(e.coins);
  $('evXp').value = num(e.xp);
  $('evMult').value = Math.max(1, num(e.mult, 1));
  $('evXpMult').value = Math.max(1, num(e.xpMult, 1));
  $('evActive').checked = asCopy ? false : e.active !== false;
  $('evTeaser').checked = e.teaser !== false;
  $('evStart').value = msToLocalInput(num(e.start));
  $('evEnd').value = msToLocalInput(num(e.end));
  $('evRecType').value = rec ? rec.type : 'none';
  $('evRecHour').value = rec ? num(rec.startHour) : 0;
  $('evRecDuration').value = rec ? Math.max(1, num(rec.durationHours, 24)) : 24;
  $('evRecEvery').value = rec && rec.everyDays ? num(rec.everyDays) : 7;
  $('evRecAnchor').value = rec && rec.anchorDate ? msToLocalInput(num(rec.anchorDate)) : '';
  setEvRecDaysChecked(rec && rec.days);
  updateEvRecFieldsVisibility();
  setEvMap(e.exclusiveMapId);
  $('evPrizeNeeds').value = e.prizeNeeds === 'none' ? 'none' : 'all';
  $('evCgMetric').value = (e.communityGoal && e.communityGoal.metric) || '';
  evRewards = Array.isArray(e.rewards) ? e.rewards.slice() : [];
  const reward = (r) => ({ ...(r || {}), items: ((r && r.items) || []).slice() });
  evMissions = EVT.normalize(e).missions.map((m) => ({ ...m, id: asCopy ? newMissionId() : m.id, reward: reward(m.reward) }));
  evCgTiers = ((e.communityGoal && e.communityGoal.tiers) || []).map((t) => ({ at: num(t.at), reward: reward(t.reward) }));
  $('evCgStep').open = evCgTiers.length > 0;
  $('evEditorTitle').textContent = evEditing ? '✏️ Editar evento' : '➕ Nuevo evento';
  $('evSave').textContent = evEditing ? 'Guardar cambios' : 'Publicar evento';
  $('evEditor').classList.remove('hidden');
  renderEvStyles();
  renderEvMissions();
  renderEvCgTiers();
  renderEvRewardChips();
}
function openEvEditor(e, opts) {
  evEditing = opts && opts.id ? opts.id : null;
  fillEventForm(e || {}, opts);
  $('evEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('evNew').onclick = () => openEvEditor({ end: Date.now() + 7 * DAY_MS });

let evPreviewT = 0;
function paintEvPreview() {
  clearTimeout(evPreviewT);
  evPreviewT = setTimeout(() => {
    const f = evFromForm();
    const ev = EVT.normalize({ ...f, name: f.name || 'Nombre del evento' }, 'preview');
    const mode = $('evPreviewState').value;
    const missions = {};
    ev.missions.forEach((m, i) => {
      const done = mode === 'done' || (mode === 'mid' && i === 0);
      const have = done ? m.goal : mode === 'mid' ? Math.floor(m.goal * 0.45) : 0;
      missions[m.id] = { have, done, claimed: false };
    });
    const left = ev.needsAll ? ev.missions.filter((m) => !missions[m.id].done).length : 0;
    const g = ev.communityGoal;
    const top = g ? g.tiers[g.tiers.length - 1].at : 0;
    ev.win = EVT.windowOf(ev);
    const soon = !!ev.win && !ev.win.live;
    $('evPreview').replaceChildren(
      EVT.card(ev, { missions, prize: { left }, community: mode === 'done' ? top : mode === 'mid' ? Math.floor(top * 0.55) : 0 }, { art: evArt, soon }),
    );
    EVT.tick();
    const w = ev.win;
    $('evWhen').textContent = !w
      ? f.recurrence
        ? '⚠️ Marca al menos un día de la semana.'
        : '⚠️ La fecha de fin ya pasó.'
      : (w.live ? '🟢 Está en curso' : '🔵 Empieza el ' + fmt(w.start)) + (w.end ? ' · termina el ' + fmt(w.end) : ' · sin fecha de fin') + (ev.recurrence ? ' · ' + EVT.repeatText(ev.recurrence) : '');
  }, 120);
}
['input', 'change'].forEach((t) => $('evEditor').addEventListener(t, paintEvPreview));

/* --- Plantillas: eventos completos, con sus misiones ya explicadas --- */
const tplMs = (list) => list.map(([metric, goal, reward], i) => ({ id: 't' + i, metric, goal, reward }));
const EVENT_TEMPLATES = [
  { n: '🎉 Monedas dobles (3 días)', name: 'Monedas dobles', kind: 'bonus', style: 'oro', icon: '🪙', desc: 'Todo lo que ganes volando vale el doble. ¡Aprovecha antes de que se acabe!', mult: 2, coins: 200, days: 3, missions: tplMs([['runs', 5, { coins: 100 }], ['coins', 200, { xp: 80 }]]) },
  { n: '⭐ Doble experiencia (3 días)', name: 'Doble experiencia', kind: 'bonus', style: 'hielo', icon: '⭐', desc: 'Sube de nivel el doble de rápido en cualquier partida.', xpMult: 2, xp: 200, days: 3, missions: tplMs([['runs', 8, { coins: 120 }], ['time', 15, { coins: 150 }]]) },
  { n: '🏁 Reto semanal (7 días)', name: 'Reto semanal', kind: 'reto', style: 'fuego', icon: '🏁', desc: 'Tres misiones para demostrar quién manda en el cielo.', coins: 500, xp: 200, days: 7, missions: tplMs(EV_SUGGEST.reto) },
  { n: '👹 Invasión de jefes (4 días)', name: 'Invasión de jefes', kind: 'reto', style: 'noche', icon: '👹', desc: 'Los jefes han tomado el cielo. Véncelos y quédate con sus piezas.', coins: 300, xp: 150, days: 4, missions: tplMs([['bosses', 1, { coins: 150 }], ['bosses', 4, { parts: 3 }], ['enemies', 40, { shields: 2 }]]) },
  { n: '📏 Gran travesía (5 días)', name: 'Gran travesía', kind: 'reto', style: 'oceano', icon: '🧭', desc: 'Un viaje largo por todo el mapa. Cada metro cuenta.', coins: 400, xp: 150, days: 5, missions: tplMs([['dist', 1000, { coins: 100 }], ['dist', 4000, { coins: 250 }], ['time', 30, { parts: 2 }]]) },
  { n: '🎪 Carnaval (10 días)', name: 'Carnaval de Pío', kind: 'temporada', style: 'fiesta', icon: '🎪', desc: 'Diez días de fiesta con monedas extra y premios.', mult: 1.2, coins: 500, xp: 200, days: 10, missions: tplMs(EV_SUGGEST.temporada) },
  { n: '🎄 Navidad (10 días)', name: 'Navidad en el nido', kind: 'temporada', style: 'hielo', icon: '🎄', desc: 'Abriga a tu ave y sal a buscar regalos entre la nieve.', mult: 1.5, coins: 500, xp: 200, days: 10, missions: tplMs([['daily', 3, { coins: 200 }], ['megas', 5, { coins: 200 }], ['pipes', 150, { parts: 2 }]]) },
  { n: '🎃 Halloween (7 días)', name: 'Noche de Halloween', kind: 'temporada', style: 'noche', icon: '🎃', desc: 'Murciélagos, sustos y premios para los más valientes.', mult: 1.5, coins: 400, xp: 150, days: 7, missions: tplMs([['enemies', 50, { coins: 200 }], ['bosses', 2, { parts: 2 }]]) },
  { n: '💘 San Valentín (5 días)', name: 'San Valentín', kind: 'temporada', style: 'amor', icon: '💘', desc: 'Vuela acompañado y comparte los premios.', mult: 1.5, coins: 300, xp: 150, days: 5, missions: tplMs([['mp', 3, { coins: 250 }], ['coins', 200, { xp: 80 }]]) },
  { n: '👥 Fiesta multijugador (4 días)', name: 'Fiesta multijugador', kind: 'comunidad', style: 'neon', icon: '👥', desc: 'Entra a una sala o a la Arena y compite con otros jugadores.', coins: 300, xp: 150, days: 4, missions: tplMs([['mp', 3, { coins: 200 }], ['mpwins', 1, { shields: 3 }]]) },
  { n: '🤝 Maratón comunitario (7 días)', name: 'Maratón comunitario', kind: 'comunidad', style: 'bosque', icon: '🤝', desc: 'Todos los tubos que crucemos juntos acercan un premio para todos.', days: 7, missions: tplMs([['pipes', 100, { coins: 150 }]]), communityGoal: { metric: 'pipes', tiers: [{ at: 5000, reward: { coins: 200 } }, { at: 20000, reward: { coins: 400, parts: 2 } }, { at: 50000, reward: { coins: 800, shields: 3 } }] } },
];
const evTemplates = () => EVENT_TEMPLATES.concat(tplCustom().evs || []);
function paintEvTemplates() {
  const cur = $('evTemplatePick').value;
  $('evTemplatePick').innerHTML = '<option value="">📋 Empezar con una plantilla…</option>' + evTemplates().map((t, i) => `<option value="${i}">${esc(t.n)}</option>`).join('');
  $('evTemplatePick').value = cur;
}
function useEvTpl(t) {
  openEvEditor({ ...t, active: true, start: 0, end: t.recurrence ? 0 : Date.now() + (num(t.days) || 7) * DAY_MS });
  toast('Plantilla cargada: revisa las fechas y los premios antes de publicar');
}
$('evTemplateUse').onclick = () => {
  const t = $('evTemplatePick').value === '' ? null : evTemplates()[Number($('evTemplatePick').value)];
  if (!t) return toast('Elige una plantilla primero', true);
  useEvTpl(t);
};

/* --- Lista de eventos --- */
wireSeg('evFilter', (k) => {
  evFilter = k;
  renderEvList();
});
function renderEvList() {
  const order = { live: 0, soon: 1, off: 2, end: 3 };
  const rows = evRows
    .map((e) => ({ e, ev: EVT.normalize(e, e.id), st: evStatus(e) }))
    .filter((x) => !evFilter || x.st.k === evFilter)
    .sort((a, b) => order[a.st.k] - order[b.st.k] || (a.st.win ? a.st.win.start : 0) - (b.st.win ? b.st.win.start : 0));
  $('evList').innerHTML =
    rows
      .map(({ ev, st }) => {
        const s = EVT.STYLES[ev.style];
        const w = st.win;
        const tags = [EVT.KINDS[ev.kind].icon + ' ' + EVT.KINDS[ev.kind].name, st.t];
        const facts = [];
        if (ev.mult > 1) facts.push('🪙 x' + ev.mult);
        if (ev.xpMult > 1) facts.push('⭐ x' + ev.xpMult);
        if (ev.missions.length) facts.push('🎯 ' + ev.missions.length + (ev.missions.length === 1 ? ' misión' : ' misiones'));
        if (ev.communityGoal) facts.push('🤝 ' + ev.communityGoal.tiers.length + (ev.communityGoal.tiers.length === 1 ? ' meta comunitaria' : ' metas comunitarias'));
        if (ev.exclusiveMapId) facts.push('🗺️ ' + ((artDef('map', ev.exclusiveMapId) || {}).name || ev.exclusiveMapId));
        const prize = EVT.rewardList(ev).map((p) => (['skin', 'hat', 'fx'].indexOf(p.type) === -1 ? `<span class="reward-chip">${p.icon} ${esc(p.name)}</span>` : itemChip(p))).join('');
        const id = esc(ev.id);
        return `<article class="ev-card" data-ev-row="${id}">${EVT.banner({ icon: ev.icon, name: ev.name, desc: ev.desc, tags, c: s.c, fx: s.fx })}
        <div class="ev-card-b"><p class="muted">📅 ${w ? (w.start ? fmt(w.start) : 'Desde ya') + ' → ' + (w.end ? fmt(w.end) : 'sin fin') : 'Terminó el ' + fmt(ev.end)}${ev.recurrence ? ' · 🔁 ' + esc(EVT.repeatText(ev.recurrence)) : ''}</p>
        <div class="row wrap">${facts.map((f) => `<span class="pill">${esc(f)}</span>`).join('')}</div>
        ${prize ? `<div class="reward-chips">${prize}</div>` : ''}
        <div class="row wrap ev-acts"><button type="button" class="btn small primary" data-ev-act="edit">✏️ Editar</button>
        <button type="button" class="btn small" data-ev-act="toggle">${ev.active ? '⏸️ Apagar' : '▶️ Encender'}</button>
        <button type="button" class="btn small" data-ev-act="dup">⧉ Duplicar</button>
        <button type="button" class="btn small" data-ev-act="notify">📣 Avisar</button>
        <button type="button" class="btn small danger" data-ev-act="del">🗑️ Borrar</button></div></div></article>`;
      })
      .join('') || `<p class="muted">${evRows.length ? 'No hay eventos en este grupo.' : 'Todavía no hay eventos. Pulsa «Nuevo evento» o elige una plantilla.'}</p>`;
}
$('evList').onclick = async (c) => {
  const b = c.target.closest('[data-ev-act]');
  if (!b) return;
  const e = evRows.find((x) => x.id === b.closest('[data-ev-row]').dataset.evRow);
  if (!e) return;
  const act = b.dataset.evAct;
  if (act === 'edit') return openEvEditor(e, { id: e.id });
  if (act === 'dup') {
    openEvEditor(e, { asCopy: true });
    return toast('Copia lista: ajústala, enciéndela y publícala');
  }
  if (act === 'del' && !(await confirmAsk('Borrar evento', `"${e.name}" desaparecerá del juego y no se puede recuperar.`))) return;
  if (act === 'notify' && !(await confirmAsk('Avisar del evento', `Se enviará "${e.name}" a todos los jugadores.`))) return;
  b.disabled = true;
  try {
    if (act === 'toggle') {
      const on = e.active === false;
      await setDoc(doc(db, 'adminEvents', e.id), { active: on, updatedAt: Date.now() }, { merge: true });
      await audit('editar_evento', 'event', e.id, (on ? 'Encendió' : 'Apagó') + ' el evento ' + e.name);
      toast(on ? 'Evento encendido' : 'Evento apagado');
    } else if (act === 'del') {
      await deleteDoc(doc(db, 'adminEvents', e.id));
      await audit('borrar_evento', 'event', e.id, 'Borró el evento ' + e.name, '', 'warn');
      if (evEditing === e.id) $('evClear').click();
      toast('Evento borrado');
    } else {
      const snapP = await getDocs(collection(db, 'players'));
      for (const d of snapP.docs) await sendNotice(d.id, e.name, String(e.desc || 'Nuevo evento').slice(0, 160), 'event');
      await audit('aviso_evento', 'event', e.id, 'Avisó del evento ' + e.name);
      toast('Aviso de evento enviado');
    }
  } catch (err) {
    toast(err.message, true);
  }
  b.disabled = false;
  if (act !== 'notify') loadEvents();
};
function paintEvToggle(on) {
  $('evToggle').dataset.on = on ? '1' : '';
  $('evToggle').textContent = on ? '🟢 Eventos visibles en el juego' : '⛔ Eventos ocultos en el juego';
}
async function loadEvents() {
  paintEvTemplates();
  fillEvMaps();
  try {
    const [snap, cfg] = await Promise.all([getDocs(collection(db, 'adminEvents')), getDoc(doc(db, 'config', 'app')).catch(() => null)]);
    paintEvToggle(!(cfg && cfg.exists() && cfg.data().events === false));
    evRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderEvList();
  } catch (e) {
    toast(e.message, true);
  }
}
$('evSave').onclick = async () => {
  const p = evFromForm();
  const rec = p.recurrence;
  const bad =
    p.name.length < 2
      ? 'Escribe un nombre'
      : rec && rec.type === 'weekly' && !rec.days.length
        ? 'Marca al menos un día de la semana'
        : p.end && p.start && p.end <= p.start
          ? 'El fin tiene que ser después del inicio'
          : p.missions.some((m) => m.goal < 1)
            ? 'Cada misión necesita una cantidad mayor que 0'
            : $('evCgMetric').value && !evCgTiers.length
              ? 'Añade al menos una meta comunitaria con su premio'
              : p.communityGoal && p.communityGoal.tiers.some((t) => t.at < 1 || !Object.keys(t.reward).length)
                ? 'Cada meta comunitaria necesita una cantidad y un premio'
                : '';
  if (bad) return toast(bad, true);
  const editing = evEditing;
  $('evSave').disabled = true;
  try {
    // Hace falta el id ANTES de guardar para crear el contador de la meta
    // comunitaria (adminEvents/{id}/community/counter).
    const ref = editing ? doc(db, 'adminEvents', editing) : doc(collection(db, 'adminEvents'));
    await setDoc(ref, { ...p, updatedAt: Date.now(), createdBy: me.uid }, { merge: !!editing });
    if (p.communityGoal) {
      // No pisa el progreso si ya existía.
      const counter = doc(db, 'adminEvents', ref.id, 'community', 'counter');
      const cSnap = await getDoc(counter);
      if (!cSnap.exists()) await setDoc(counter, { progress: 0, updatedAt: Date.now() });
    }
    await audit(editing ? 'editar_evento' : 'crear_evento', 'event', ref.id, 'Evento: ' + p.name);
    toast(editing ? 'Evento actualizado' : 'Evento publicado');
    $('evClear').click();
    loadEvents();
    loadDashboard();
  } catch (e) {
    toast(e.message, true);
  }
  $('evSave').disabled = false;
};
$('evClear').onclick = () => {
  evEditing = null;
  $('evEditor').classList.add('hidden');
  $('view-events').scrollIntoView({ block: 'start' });
};
$('evToggle').onclick = async () => {
  const on = !$('evToggle').dataset.on;
  if (!on && !(await confirmAsk('Ocultar los eventos', 'Ningún jugador verá los eventos hasta que los vuelvas a mostrar.'))) return;
  try {
    await setDoc(doc(db, 'config', 'app'), { events: on, updatedAt: Date.now() }, { merge: true });
    $('cfgEvents').checked = on;
    paintEvToggle(on);
    await audit('toggle_eventos', 'config', 'app', 'Eventos ' + (on ? 'activados' : 'desactivados'));
    toast(on ? 'Eventos visibles en el juego' : 'Eventos ocultos en el juego');
  } catch (e) {
    toast(e.message, true);
  }
};

/* ==================================================================
   TORNEOS (config/tournaments; marcas en leaderboards/t_…/entries)
   Fechas, premios por puesto y tarjeta son los del juego (game/tour.js).
   ================================================================== */
const TOUR_DOC = () => doc(db, 'config', 'tournaments');
let toRaw = []; // tal como está guardado
let toEditing = null;
let toStyle = 'oro';
let toPrizes = []; // [{to, reward}]
let toUnsub = null;
let toShown = null; // { id, board } de la tabla abierta
const TO_STATE = { live: '🟢 En curso', soon: '🔵 Programado', end: '⚪ Terminado', off: '⛔ Apagado' };
const toFind = (id) => toRaw.find((t) => t.id === id);

// Cambia la lista sobre la última versión guardada, para no pisar a otro admin.
function toUpdate(change) {
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(TOUR_DOC());
    const list = change((snap.exists() && snap.data().list) || []);
    tx.set(TOUR_DOC(), { list, updatedAt: Date.now() });
  });
}
async function loadTourneys() {
  try {
    const snap = await getDoc(TOUR_DOC());
    toRaw = (snap.exists() && snap.data().list) || [];
    renderToList();
    if (toShown) openToBoard(toShown.id, toShown.board);
  } catch (e) {
    toast(e.message, true);
  }
}
function renderToList() {
  const now = Date.now();
  const order = { live: 0, soon: 1, off: 2, end: 3 };
  const rows = toRaw.map((r) => TOUR.normalize(r)).map((t) => ({ t, s: TOUR.status(t, now), e: TOUR.editions(t, now) }));
  rows.sort((a, b) => order[a.s] - order[b.s] || b.t.start - a.t.start);
  $('toList').innerHTML =
    rows
      .map(({ t, s, e }) => {
        const sty = EVT.STYLES[t.style];
        const ed = e.now || e.next || e.prev;
        const facts = [RulesText(t), `🎯 ${t.attempts} ${t.attempts === 1 ? 'intento' : 'intentos'}`, '🗺️ ' + TOUR.mapOf(t).name];
        if (t.banned.length) facts.push('🚫 ' + t.banned.length + (t.banned.length === 1 ? ' expulsado' : ' expulsados'));
        return `<article class="ev-card" data-to-row="${esc(t.id)}">${EVT.banner({ icon: t.icon, name: t.name, desc: t.desc, tags: [TO_STATE[s]].concat(t.weekly ? ['🔁 Cada semana'] : []), c: sty.c, fx: sty.fx })}
        <div class="ev-card-b"><p class="muted">📅 ${fmt(ed.start)} → ${fmt(ed.end)}</p>
        <div class="row wrap">${facts.map((f) => `<span class="pill">${esc(f)}</span>`).join('')}</div>
        <div class="row wrap ev-acts"><button type="button" class="btn small primary" data-to-act="board">📊 Tabla</button>
        <button type="button" class="btn small" data-to-act="edit">✏️ Editar</button>
        <button type="button" class="btn small" data-to-act="toggle">${t.active ? '⏸️ Apagar' : '▶️ Encender'}</button>
        <button type="button" class="btn small" data-to-act="dup">⧉ Duplicar</button>
        <button type="button" class="btn small" data-to-act="notify">📣 Avisar</button>
        <button type="button" class="btn small danger" data-to-act="del">🗑️ Borrar</button></div></div></article>`;
      })
      .join('') || '<p class="muted">Todavía no hay torneos. Pulsa «Nuevo torneo»: ya viene preparado para este fin de semana.</p>';
}
function RulesText(t) {
  return TOUR.RULES[t.rules].icon + ' ' + TOUR.RULES[t.rules].name;
}
$('toList').onclick = async (c) => {
  const b = c.target.closest('[data-to-act]');
  if (!b) return;
  const t = toFind(b.closest('[data-to-row]').dataset.toRow);
  if (!t) return;
  const act = b.dataset.toAct;
  if (act === 'board') return openToBoard(t.id);
  if (act === 'edit') return openToEditor(t, t.id);
  if (act === 'dup') return openToEditor({ ...t, name: (t.name || '') + ' (copia)', active: false, banned: [] }, null);
  if (!can('events')) return toast('Tu rol no tiene permiso para esta acción', true);
  if (act === 'del' && !(await confirmAsk('Borrar torneo', `"${t.name}" desaparecerá del juego y nadie podrá reclamar sus premios pendientes.`))) return;
  if (act === 'toggle' && t.active !== false && !(await confirmAsk('Apagar torneo', `Nadie podrá jugar "${t.name}" ni reclamar sus premios hasta que lo enciendas.`))) return;
  if (act === 'notify' && !(await confirmAsk('Avisar del torneo', `Se enviará "${t.name}" a todos los jugadores.`))) return;
  b.disabled = true;
  try {
    if (act === 'notify') {
      const snapP = await getDocs(collection(db, 'players'));
      for (const d of snapP.docs) await sendNotice(d.id, t.name, String(t.desc || 'Entra a Torneos y compite por los premios.').slice(0, 160), 'event');
      await audit('aviso_torneo', 'tournament', t.id, 'Avisó del torneo ' + t.name);
      toast('Aviso de torneo enviado');
    } else if (act === 'del') {
      await toUpdate((l) => l.filter((x) => x.id !== t.id));
      await audit('borrar_torneo', 'tournament', t.id, 'Borró el torneo ' + t.name, '', 'warn');
      if (toEditing === t.id) $('toClear').click();
      if (toShown && toShown.id === t.id) $('toBoardClose').click();
      toast('Torneo borrado');
    } else {
      const on = t.active === false;
      await toUpdate((l) => l.map((x) => (x.id === t.id ? { ...x, active: on } : x)));
      await audit('editar_torneo', 'tournament', t.id, (on ? 'Encendió' : 'Apagó') + ' el torneo ' + t.name);
      toast(on ? 'Torneo encendido' : 'Torneo apagado');
    }
  } catch (e) {
    toast(e.message, true);
  }
  b.disabled = false;
  if (act !== 'notify') loadTourneys();
};

/* --- Tabla en vivo de una edición --- */
function openToBoard(id, board) {
  const raw = toFind(id);
  if (!raw) return $('toBoardClose').click();
  const t = TOUR.normalize(raw);
  const e = TOUR.editions(t, Date.now());
  const list = [];
  if (e.now) list.push(['En curso', e.now]);
  const last = e.now ? e.now.k - 1 : e.prev ? e.prev.k : -1;
  for (let k = last; k >= 0 && k > last - 8; k--) list.push(['', TOUR.editionAt(t, k)]);
  if (!list.length) return toast('Este torneo todavía no ha empezado', true);
  const pick = list.find((x) => x[1].board === board) || list[0];
  const ed = pick[1];
  const fresh = !toShown || toShown.id !== id;
  toShown = { id, board: ed.board };
  $('toBoard').classList.remove('hidden');
  $('toBoardTitle').textContent = '📊 ' + t.icon + ' ' + t.name;
  $('toBoardEd').innerHTML = list.map(([n, x]) => `<option value="${x.board}"${x === ed ? ' selected' : ''}>${n ? n + ' · ' : ''}${new Date(x.start).toLocaleDateString('es')} al ${new Date(x.end).toLocaleDateString('es')}</option>`).join('');
  $('toBoardEd').onchange = () => openToBoard(id, $('toBoardEd').value);
  if (toUnsub) toUnsub();
  toUnsub = onSnapshot(
    query(collection(db, 'leaderboards', ed.board, 'entries'), orderBy('best', 'desc'), limit(100)),
    (snap) => paintToBoard(t, ed, snap.docs.map((d) => ({ uid: d.id, name: d.data().name || d.id, best: num(d.data().best), games: num(d.data().games), at: toMillis(d.data().updatedAt) }))),
    (err) => toast(err.message, true),
  );
  if (fresh) $('toBoard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function paintToBoard(t, ed, rows) {
  const ok = TOUR.rank(t, ed, rows);
  const out = rows.filter((r) => !ok.some((x) => x.uid === r.uid));
  const why = (r) => (t.banned.includes(r.uid) ? '🚫 Expulsado' : r.best <= 0 ? 'Sin puntos' : r.games > t.attempts ? '⚠️ Demasiados intentos' : '⚠️ Fuera de fecha');
  const ended = Date.now() > ed.end;
  $('toBoardInfo').textContent = (rows.length >= 100 ? 'Más de 100' : rows.length) + (rows.length === 1 ? ' participante' : ' participantes') + ' · ' + rows.reduce((n, r) => n + r.games, 0) + ' intentos usados · ' + (ended ? 'Terminado: cada jugador reclama su premio en el juego' : 'Se actualiza sola');
  $('toBoardTable').querySelector('tbody').innerHTML =
    ok
      .concat(out)
      .map((r) => {
        const p = r.rank && TOUR.prizeFor(t, r.rank);
        const banned = t.banned.includes(r.uid);
        return `<tr><td>${r.rank ? ['🥇', '🥈', '🥉'][r.rank - 1] || r.rank : why(r)}</td><td>${esc(r.name)}</td><td><b>${r.best.toLocaleString('es')}</b></td><td>${r.games} / ${t.attempts}</td><td>${r.at ? fmt(r.at) : '—'}</td>
        <td>${p ? esc(EVT.rewardList(p.reward).map((x) => x.name).join(' · ')) : '—'}</td>
        <td><button type="button" class="btn small ${banned ? '' : 'danger'}" data-to-ban="${esc(r.uid)}" data-n="${esc(r.name)}">${banned ? 'Readmitir' : 'Expulsar'}</button></td></tr>`;
      })
      .join('') || '<tr><td colspan="7" class="muted">Nadie ha jugado esta edición todavía</td></tr>';
}
$('toBoardTable').onclick = async (c) => {
  const b = c.target.closest('[data-to-ban]');
  if (!b || !toShown) return;
  if (!can('events')) return toast('Tu rol no tiene permiso para esta acción', true);
  const uid = b.dataset.toBan;
  const { id } = toShown;
  const on = !(toFind(id).banned || []).includes(uid);
  if (on && !(await confirmAsk('Expulsar del torneo', `${b.dataset.n} sale de la tabla, no podrá seguir jugando este torneo ni reclamar premio.`))) return;
  try {
    await toUpdate((l) => l.map((x) => (x.id === id ? { ...x, banned: (x.banned || []).filter((u) => u !== uid).concat(on ? [uid] : []) } : x)));
    await audit('editar_torneo', 'tournament', id, (on ? 'Expulsó a ' : 'Readmitió a ') + b.dataset.n);
    toast(on ? 'Jugador expulsado del torneo' : 'Jugador readmitido');
    loadTourneys();
  } catch (e) {
    toast(e.message, true);
  }
};
$('toBoardClose').onclick = () => {
  if (toUnsub) toUnsub();
  toUnsub = null;
  toShown = null;
  $('toBoard').classList.add('hidden');
};

/* --- Editor --- */
$('toRules').innerHTML = Object.entries(TOUR.RULES).map(([id, r]) => `<option value="${id}">${r.icon} ${r.name}</option>`).join('');
$('toDiff').innerHTML = window.DAT.DIFFS.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
function renderToStyles() {
  $('toStyles').innerHTML = Object.entries(EVT.STYLES)
    .map(([id, s]) => `<button type="button" data-st="${id}" class="${id === toStyle ? 'on' : ''}" aria-pressed="${id === toStyle}" style="background:linear-gradient(120deg,${s.c.join(',')})">${s.fx[0]} ${s.name}</button>`)
    .join('');
}
$('toStyles').onclick = (c) => {
  const b = c.target.closest('[data-st]');
  if (!b) return;
  toStyle = b.dataset.st;
  renderToStyles();
  paintToPreview();
};
function renderToPrizes() {
  $('toPrizes').innerHTML = toPrizes.length
    ? toPrizes
        .map(
          (p, i) => `<div class="ev-item" data-i="${i}"><div class="ev-item-h"><span class="ev-n">${['🥇', '🥈', '🥉'][i] || '🎖️'}</span>
          <label class="grow">Hasta el puesto (0 = todos los demás)<input type="number" min="0" max="100" data-f="to" value="${num(p.to)}" /></label>
          <button type="button" class="btn small danger" data-rm aria-label="Quitar premio">✕</button></div>${rewardRowHtml(p.reward)}</div>`,
        )
        .join('')
    : '<p class="muted">Sin premios. Añade al menos uno para el ganador.</p>';
  wireRows($('toPrizes'), toPrizes, renderToPrizes, paintToPreview);
}
$('toAddPrize').onclick = () => {
  if (toPrizes.length >= 10) return toast('Puedes poner hasta 10 premios', true);
  const top = toPrizes.reduce((m, p) => Math.max(m, num(p.to)), 0);
  toPrizes.push({ to: top + 1, reward: { coins: 100 } });
  renderToPrizes();
};
function toFromForm() {
  const old = toEditing ? toFind(toEditing) || {} : {};
  return {
    id: toEditing || 'x' + Date.now().toString(36),
    name: $('toName').value.trim().slice(0, 48),
    icon: $('toIcon').value.trim() || '🏆',
    desc: $('toDesc').value.trim().slice(0, 300),
    style: toStyle,
    active: $('toActive').checked,
    start: localInputToMs($('toStart').value),
    end: localInputToMs($('toEnd').value),
    repeat: $('toRepeat').value,
    attempts: Math.max(1, Math.min(10, Math.floor(num($('toAttempts').value, 3)))),
    map: $('toMap').value,
    diff: $('toDiff').value,
    rules: $('toRules').value,
    enemies: $('toEnemies').checked,
    powers: $('toPowers').checked,
    prizes: toPrizes.map((p) => ({ to: Math.min(100, num(p.to)), reward: cleanRw(p.reward) })),
    banned: old.banned || [],
  };
}
// Próximo fin de semana: de viernes 18:00 a domingo 22:00.
function nextWeekend() {
  const d = new Date();
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
  d.setHours(18, 0, 0, 0);
  if (d < new Date()) d.setDate(d.getDate() + 7);
  const end = new Date(d);
  end.setDate(end.getDate() + 2);
  end.setHours(22);
  return { start: d.getTime(), end: end.getTime() };
}
const TO_DEFAULT = () => ({
  name: 'Copa del fin de semana', icon: '🏆', style: 'oro', desc: 'Todos vuelan el mismo recorrido. Gana quien llegue más lejos.', repeat: 'weekly', attempts: 3, diff: 'normal', rules: 'free',
  ...nextWeekend(),
  prizes: [
    { to: 1, reward: { coins: 1000, items: [{ type: 'skin', id: 'x-campeon', qty: 1 }] } },
    { to: 3, reward: { coins: 600, parts: 5 } },
    { to: 10, reward: { coins: 300, shields: 2 } },
    { to: 0, reward: { coins: 60 } },
  ],
});
function openToEditor(t, id) {
  toEditing = id || null;
  $('toName').value = t.name || '';
  $('toIcon').value = t.icon || '🏆';
  $('toDesc').value = t.desc || '';
  toStyle = EVT.STYLES[t.style] ? t.style : 'oro';
  $('toStart').value = msToLocalInput(num(t.start));
  $('toEnd').value = msToLocalInput(num(t.end));
  $('toRepeat').value = t.repeat === 'weekly' ? 'weekly' : 'none';
  $('toActive').checked = t.active !== false;
  $('toAttempts').value = num(t.attempts, 3);
  $('toRules').value = TOUR.RULES[t.rules] ? t.rules : 'free';
  $('toMap').innerHTML = window.DAT.MAPS.map((m) => `<option value="${esc(m.id)}">${esc((m.icon || '🗺️') + ' ' + m.name)}</option>`).join('');
  $('toMap').value = TOUR.mapOf(t).id;
  $('toDiff').value = t.diff || 'normal';
  $('toEnemies').checked = t.enemies !== false;
  $('toPowers').checked = t.powers === true;
  toPrizes = (t.prizes || []).map((p) => ({ to: num(p.to), reward: { ...(p.reward || {}), items: ((p.reward && p.reward.items) || []).slice() } }));
  $('toEditorTitle').textContent = id ? '✏️ Editar torneo' : '➕ Nuevo torneo';
  $('toSave').textContent = id ? 'Guardar cambios' : 'Publicar torneo';
  $('toLiveWarn').classList.toggle('hidden', !id || TOUR.status(TOUR.normalize(t), Date.now()) !== 'live');
  $('toEditor').classList.remove('hidden');
  renderToStyles();
  renderToPrizes();
  $('toEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('toNew').onclick = () => openToEditor(TO_DEFAULT(), null);
function toProblem(t) {
  if (t.name.length < 2) return 'Escribe un nombre';
  if (!t.start || !t.end) return 'Elige cuándo empieza y cuándo termina';
  if (t.end - t.start < 600000) return 'El torneo tiene que durar al menos 10 minutos';
  if (t.repeat === 'weekly' && t.end - t.start > 7 * DAY_MS - 3600000) return 'Un torneo semanal tiene que durar menos de 7 días';
  if (t.repeat !== 'weekly' && t.end < Date.now()) return 'La fecha de fin ya pasó';
  if (!t.prizes.length) return 'Añade al menos un premio';
  if (t.prizes.some((p) => !Object.keys(p.reward).length)) return 'Hay un puesto sin premio';
  if (new Set(t.prizes.map((p) => p.to)).size !== t.prizes.length) return 'Hay dos premios para el mismo puesto';
  return '';
}
let toPreviewT = 0;
function paintToPreview() {
  clearTimeout(toPreviewT);
  toPreviewT = setTimeout(() => {
    const raw = toFromForm();
    const t = TOUR.normalize({ ...raw, name: raw.name || 'Nombre del torneo' });
    const w = t.start && t.end > t.start ? TOUR.editions(t, Date.now()) : null;
    const ed = w && (w.now || w.next);
    $('toWhen').textContent = !ed ? '⚠️ Revisa las fechas.' : (w.now ? '🟢 En curso hasta el ' + fmt(ed.end) : '🔵 Empieza el ' + fmt(ed.start) + ' y termina el ' + fmt(ed.end)) + (t.weekly ? ' · la siguiente edición empieza el ' + fmt((w.now ? w.next.start : ed.start + 7 * DAY_MS)) : '');
    if (!ed) return;
    // Se enseña en marcha, con jugadores de ejemplo.
    const names = ['Ejemplo 1', 'Ejemplo 2', 'Tú', 'Ejemplo 3'];
    const rows = names.map((name, i) => ({ uid: 'p' + i, name, best: 64 - i * 11, games: 1, rank: i + 1 }));
    $('toPreview').replaceChildren(TOUR.card(t, { uid: 'p2', rows, used: Math.min(1, t.attempts - 1), best: 42, rank: 3 }, { art: evArt, now: ed.start + 1000 }));
  }, 120);
}
['input', 'change'].forEach((e) => $('toEditor').addEventListener(e, paintToPreview));
$('toSave').onclick = async () => {
  const t = toFromForm();
  const bad = toProblem(t);
  if (bad) return toast(bad, true);
  $('toSave').disabled = true;
  try {
    const isNew = !toEditing;
    await toUpdate((l) => {
      const cur = l.find((x) => x.id === t.id);
      if (!isNew && !cur) throw new Error('Este torneo ya no existe');
      if (isNew && l.length >= 30) throw new Error('Hay 30 torneos guardados. Borra alguno terminado antes de crear otro.');
      return isNew ? l.concat([t]) : l.map((x) => (x === cur ? { ...t, banned: cur.banned || [] } : x));
    });
    await audit(isNew ? 'crear_torneo' : 'editar_torneo', 'tournament', t.id, 'Torneo: ' + t.name);
    toast(isNew ? 'Torneo publicado' : 'Torneo actualizado');
    $('toClear').click();
    loadTourneys();
  } catch (e) {
    toast(e.message, true);
  }
  $('toSave').disabled = false;
};
$('toClear').onclick = () => {
  toEditing = null;
  $('toEditor').classList.add('hidden');
  $('view-tourneys').scrollIntoView({ block: 'start' });
};

/* ==================================================================
   CUPONES: códigos canjeables una vez por jugador (coupons/{código})
   ================================================================== */
function normalizeCouponCode(code) {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}
let cpRewards = [];
function renderCpRewardChips() {
  $('cpRewardChips').innerHTML = cpRewards.length
    ? cpRewards
        .map((r) => {
          return itemChip(r, qtyText(r));
        })
        .join('')
    : '<span class="muted">Ninguna seleccionada</span>';
}
$('cpPickRewards').onclick = () => {
  openRewardPicker(cpRewards, (sel) => {
    cpRewards = sel;
    renderCpRewardChips();
  });
};
async function loadCoupons() {
  try {
    const snap = await getDocs(collection(db, 'coupons'));
    const rows = snap.docs.map((d) => ({ code: d.id, ...d.data() }));
    rows.sort((a, b) => num(b.updatedAt) - num(a.updatedAt));
    const now = Date.now();
    $('couponsTable').querySelector('tbody').innerHTML =
      rows
        .map((c) => {
          const expired = c.expires && num(c.expires) > 0 && num(c.expires) < now;
          const maxUses = Math.max(0, num(c.maxUses));
          const uses = Math.max(0, num(c.uses));
          const exhausted = maxUses > 0 && uses >= maxUses;
          const status =
            c.active === false
              ? 'Desactivado'
              : expired
                ? 'Vencido'
                : exhausted
                  ? 'Agotado'
                  : 'Activo';
          return `<tr><td class="mono">${esc(c.code)}</td>
        <td>+${num(c.coins)} 🪙 · +${num(c.xp)} XP${rewardChipsHtml(c.rewards)}</td>
        <td>${uses}${maxUses ? ' / ' + maxUses : ' (sin límite)'}</td>
        <td>${c.expires ? fmt(num(c.expires)) : 'nunca'}</td>
        <td>${status}</td>
        <td><button class="btn small" data-cp-edit="${esc(c.code)}">✏️</button></td></tr>`;
        })
        .join('') || '<tr><td colspan="6" class="muted">Sin cupones</td></tr>';
    $('couponsTable')
      .querySelectorAll('[data-cp-edit]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const c = rows.find((x) => x.code === b.dataset.cpEdit);
            $('cpCode').value = c.code;
            $('cpCoins').value = num(c.coins);
            $('cpXp').value = num(c.xp);
            $('cpMaxUses').value = num(c.maxUses);
            $('cpExpires').value = msToLocalInput(num(c.expires));
            $('cpActive').checked = c.active !== false;
            cpRewards = Array.isArray(c.rewards) ? c.rewards.slice() : [];
            renderCpRewardChips();
            toast('Cupón cargado para editar');
          }),
      );
  } catch (e) {
    toast(e.message, true);
  }
}
$('cpSave').onclick = async () => {
  const code = normalizeCouponCode($('cpCode').value);
  if (code.length < 3) {
    toast('Escribe un código de al menos 3 caracteres', true);
    return;
  }
  const coins = Math.max(0, num($('cpCoins').value));
  const xp = Math.max(0, num($('cpXp').value));
  if (!coins && !xp && !cpRewards.length) {
    toast('El cupón necesita monedas, XP o alguna recompensa', true);
    return;
  }
  try {
    const cur = await getDoc(doc(db, 'coupons', code));
    const payload = {
      ...(cur.exists() ? { uses: num(cur.data().uses) } : { uses: 0 }),
      coins,
      xp,
      maxUses: Math.max(0, num($('cpMaxUses').value)),
      expires: localInputToMs($('cpExpires').value),
      active: $('cpActive').checked,
      rewards: cpRewards.map((r) => ({
        type: r.type,
        id: r.id,
        qty: r.qty || 1,
      })),
      updatedAt: Date.now(),
      createdBy: me.uid,
    };
    await setDoc(doc(db, 'coupons', code), payload, { merge: true });
    await audit(
      cur.exists() ? 'editar_cupon' : 'crear_cupon',
      'coupon',
      code,
      (cur.exists() ? 'Editó' : 'Creó') + ' el cupón ' + code,
    );
    toast(cur.exists() ? 'Cupón actualizado' : 'Cupón creado');
    $('cpClear').click();
    loadCoupons();
  } catch (e) {
    toast(e.message, true);
  }
};
$('cpClear').onclick = () => {
  $('cpCode').value = '';
  $('cpCoins').value = 0;
  $('cpXp').value = 0;
  $('cpMaxUses').value = 0;
  $('cpExpires').value = '';
  $('cpActive').checked = true;
  cpRewards = [];
  renderCpRewardChips();
};
$('cpDelete').onclick = async () => {
  const code = normalizeCouponCode($('cpCode').value);
  if (!code) {
    toast('Escribe un código', true);
    return;
  }
  if (!(await confirmAsk('Eliminar cupón', 'Se borrará; los canjeos ya hechos no se revierten.')))
    return;
  try {
    await deleteDoc(doc(db, 'coupons', code));
    await audit('borrar_cupon', 'coupon', code, 'Borró el cupón ' + code, '', 'warn');
    toast('Cupón eliminado');
    $('cpClear').click();
    loadCoupons();
  } catch (e) {
    toast(e.message, true);
  }
};

/* ==================================================================
   NOVEDADES (announcements/{id}) · bandeja de noticias del juego
   ================================================================== */
let nwEditing = null;
const NW_TYPES = {
  news: '📰 Noticia',
  info: 'ℹ️ Información',
  event: '🎪 Evento',
  update: '✨ Actualización',
};
function nwClear() {
  nwEditing = null;
  $('nwTitle').value = '';
  $('nwBody').value = '';
  $('nwType').value = 'news';
  $('nwIcon').value = '';
  $('nwLink').value = '';
  $('nwExpires').value = '';
  $('nwPinned').checked = false;
  $('nwActive').checked = true;
  $('nwSave').textContent = 'Publicar';
}
function nwFill(n) {
  nwEditing = n.id;
  $('nwTitle').value = n.title || '';
  $('nwBody').value = n.body || '';
  $('nwType').value = NW_TYPES[n.type] ? n.type : 'news';
  $('nwIcon').value = n.icon || '';
  $('nwLink').value = n.link || '';
  $('nwExpires').value = n.expiresAt ? msToLocalInput(num(n.expiresAt)) : '';
  $('nwPinned').checked = n.pinned === true;
  $('nwActive').checked = n.active !== false;
  $('nwSave').textContent = 'Guardar cambios';
}
async function loadNews() {
  try {
    const snap = await getDocs(collection(db, 'announcements'));
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    rows.sort((a, b) => (b.pinned === true) - (a.pinned === true) || num(b.createdAt) - num(a.createdAt));
    const now = Date.now();
    $('nwCount').textContent = rows.length + (rows.length === 1 ? ' novedad' : ' novedades');
    $('newsTable').querySelector('tbody').innerHTML =
      rows
        .map((n) => {
          const expired = n.expiresAt && num(n.expiresAt) < now;
          const status = n.active === false ? 'Borrador' : expired ? 'Vencida' : 'Publicada';
          return `<tr>
        <td>${n.pinned ? '📌 ' : ''}${esc(n.icon || '')} ${esc(n.title || '')}</td>
        <td>${esc(NW_TYPES[n.type] || n.type || '')}</td>
        <td>${status}</td>
        <td>${n.createdAt ? fmt(num(n.createdAt)) : '—'}</td>
        <td>${n.expiresAt ? fmt(num(n.expiresAt)) : 'nunca'}</td>
        <td><button class="btn small" data-nw-edit="${esc(n.id)}">✏️</button>
        <button class="btn small" data-nw-dup="${esc(n.id)}">⧉</button></td></tr>`;
        })
        .join('') || '<tr><td colspan="6" class="muted">Sin novedades todavía. Publica la primera arriba.</td></tr>';
    const byId = (id) => rows.find((x) => x.id === id);
    $('newsTable')
      .querySelectorAll('[data-nw-edit]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            nwFill(byId(b.dataset.nwEdit));
            toast('Novedad cargada para editar');
            $('nwTitle').scrollIntoView({ behavior: 'smooth', block: 'center' });
          }),
      );
    $('newsTable')
      .querySelectorAll('[data-nw-dup]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            nwFill(byId(b.dataset.nwDup));
            nwEditing = null;
            $('nwTitle').value = ($('nwTitle').value + ' (copia)').slice(0, 80);
            $('nwPinned').checked = false;
            $('nwSave').textContent = 'Publicar';
            toast('Copia lista: ajusta el texto y publica');
          }),
      );
  } catch (e) {
    toast(e.message, true);
  }
}
$('nwSave').onclick = async () => {
  const title = $('nwTitle').value.trim().slice(0, 80);
  const body = $('nwBody').value.trim().slice(0, 600);
  if (!title) {
    toast('Escribe un título', true);
    return;
  }
  try {
    const id = nwEditing || 'n' + Date.now().toString(36);
    const cur = nwEditing ? await getDoc(doc(db, 'announcements', id)) : null;
    const payload = {
      title,
      body,
      type: $('nwType').value,
      icon: $('nwIcon').value.trim().slice(0, 8),
      link: $('nwLink').value,
      pinned: $('nwPinned').checked,
      active: $('nwActive').checked,
      expiresAt: localInputToMs($('nwExpires').value) || 0,
      createdAt: cur && cur.exists() ? num(cur.data().createdAt, Date.now()) : Date.now(),
      updatedAt: Date.now(),
      createdBy: me.uid,
    };
    await setDoc(doc(db, 'announcements', id), payload, { merge: true });
    await audit(
      nwEditing ? 'editar_novedad' : 'crear_novedad',
      'announcement',
      id,
      (nwEditing ? 'Editó' : 'Publicó') + ' la novedad: ' + title,
    );
    toast(nwEditing ? 'Novedad actualizada' : payload.active ? 'Novedad publicada' : 'Borrador guardado');
    nwClear();
    loadNews();
  } catch (e) {
    toast('No se pudo guardar: ' + e.message, true);
  }
};
$('nwClear').onclick = () => nwClear();
$('nwDelete').onclick = async () => {
  if (!nwEditing) {
    toast('Primero elige una novedad de la tabla (✏️)', true);
    return;
  }
  if (!(await confirmAsk('Eliminar novedad', 'Desaparecerá de la bandeja de todos los jugadores.'))) return;
  try {
    await deleteDoc(doc(db, 'announcements', nwEditing));
    await audit('borrar_novedad', 'announcement', nwEditing, 'Borró una novedad', '', 'warn');
    toast('Novedad eliminada');
    nwClear();
    loadNews();
  } catch (e) {
    toast(e.message, true);
  }
};
nwClear();

/* ==================================================================
   PASES Y TEMPORADA
   ================================================================== */
let seEditing = null;

/* ---------- Editor de niveles del Pase/Temporada (selección múltiple) ----------
   Cada nivel en pantalla: {xp, coins, parts, shields, rewards:[{type,id,qty}]}.
   Al guardar se convierte al formato que lee el juego:
   {xp, reward:{coins,parts,shields,items:[...]}}. */
let seTiersRows = [];
let sePremiumRows = [];
let seSeasonRows = [];
function tierToRow(t) {
  const r = (t && t.reward) || {};
  return {
    xp: num(t && t.xp, 0),
    coins: num(r.coins, 0),
    parts: num(r.parts, 0),
    shields: num(r.shields, 0),
    rewards: Array.isArray(r.items)
      ? r.items.map((it) => ({ type: it.type, id: it.id, qty: it.qty || 1 }))
      : [],
  };
}
function rowToTier(row) {
  const reward = {};
  if (row.coins) reward.coins = Math.max(0, num(row.coins));
  if (row.parts) reward.parts = Math.max(0, num(row.parts));
  if (row.shields) reward.shields = Math.max(0, num(row.shields));
  if (row.rewards && row.rewards.length) reward.items = row.rewards.slice(0, 12);
  return { xp: Math.max(0, num(row.xp)), reward };
}
function blankTierRow() {
  return { xp: 0, coins: 0, parts: 0, shields: 0, rewards: [] };
}
function renderTierList(listId, rows, rerender) {
  const el = $(listId);
  if (!rows.length) {
    el.innerHTML = '<span class="muted">Sin niveles todavía. Usa «+ Nivel» para empezar.</span>';
    return;
  }
  el.innerHTML = rows
    .map(
      (row, i) => `<div class="tier-row" data-i="${i}">
        <span class="tier-n">#${i + 1}</span>
        <label>XP<input type="number" min="0" class="tr-xp" value="${row.xp}"></label>
        <label>🪙<input type="number" min="0" class="tr-coins" value="${row.coins}"></label>
        <label>🔧<input type="number" min="0" class="tr-parts" value="${row.parts}"></label>
        <label>🛡️<input type="number" min="0" class="tr-shields" value="${row.shields}"></label>
        <div class="tier-rewards">${rewardChipsHtml(row.rewards) || '<span class="muted">Sin objetos</span>'}</div>
        <button type="button" class="btn small tr-pick">🎁 Elegir</button>
        <button type="button" class="btn small danger tier-rm">✕</button>
      </div>`,
    )
    .join('');
  el.querySelectorAll('.tier-row').forEach((rowEl) => {
    const i = Number(rowEl.dataset.i);
    rowEl.querySelector('.tr-xp').oninput = (e) => {
      rows[i].xp = num(e.target.value);
    };
    rowEl.querySelector('.tr-coins').oninput = (e) => {
      rows[i].coins = num(e.target.value);
    };
    rowEl.querySelector('.tr-parts').oninput = (e) => {
      rows[i].parts = num(e.target.value);
    };
    rowEl.querySelector('.tr-shields').oninput = (e) => {
      rows[i].shields = num(e.target.value);
    };
    rowEl.querySelector('.tr-pick').onclick = () => {
      openRewardPicker(rows[i].rewards, (sel) => {
        rows[i].rewards = sel;
        rerender();
      });
    };
    rowEl.querySelector('.tier-rm').onclick = () => {
      rows.splice(i, 1);
      rerender();
    };
  });
}
function renderSeTiers() {
  renderTierList('seTiersList', seTiersRows, renderSeTiers);
}
function renderSePremium() {
  renderTierList('sePremiumList', sePremiumRows, renderSePremium);
}
function renderSeSeason() {
  renderTierList('seSeasonList', seSeasonRows, renderSeSeason);
}
$('seTiersAdd').onclick = () => {
  seTiersRows.push(blankTierRow());
  renderSeTiers();
};
$('sePremiumAdd').onclick = () => {
  sePremiumRows.push(blankTierRow());
  renderSePremium();
};
$('seSeasonAdd').onclick = () => {
  seSeasonRows.push(blankTierRow());
  renderSeSeason();
};
function seClearForm() {
  seEditing = null;
  $('seKey').value = '';
  $('seName').value = '';
  $('sePassName').value = '';
  $('seIcon').value = '';
  $('seAccent').value = '';
  $('sePrice').value = 0;
  $('seMonths').value = '';
  $('seYear').value = new Date().getFullYear();
  $('seActive').checked = false;
  seTiersRows = [];
  sePremiumRows = [];
  seSeasonRows = [];
  renderSeTiers();
  renderSePremium();
  renderSeSeason();
}
$('seNew').onclick = () => {
  seClearForm();
  toast('Formulario listo para una temporada nueva');
};
seClearForm();
async function loadSeasons() {
  try {
    const snap = await getDocs(collection(db, 'seasons'));
    const rows = snap.docs.map((d) => ({ key: d.id, ...d.data() }));
    rows.sort((a, b) => (b.active === true) - (a.active === true));
    $('seasonsTable').querySelector('tbody').innerHTML =
      rows
        .map(
          (s) => `<tr>
      <td class="mono">${esc(s.key)}</td><td>${esc(s.name || '')}</td><td>${esc(s.passName || '')}</td>
      <td>${num(s.premiumPrice)}</td><td>${s.active ? '<span class="pill">Activa</span>' : '—'}</td>
      <td><button class="btn small" data-se-edit="${esc(s.key)}">✏️</button> ${s.key === 'current' ? '' : `<button class="btn small" data-se-dup="${esc(s.key)}">⧉ Duplicar</button>`} <button class="btn small danger" data-se-del="${esc(s.key)}">Borrar</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="6" class="muted">Sin temporadas</td></tr>';
    function fillSeasonForm(s, opts) {
      const asCopy = opts && opts.asCopy;
      $('seKey').value = asCopy ? s.key + '-copia' : s.key;
      $('seName').value = (s.name || '') + (asCopy ? ' (copia)' : '');
      $('sePassName').value = s.passName || '';
      $('seIcon').value = s.icon || '';
      $('seAccent').value = s.accent || '';
      $('sePrice').value = num(s.premiumPrice);
      $('seMonths').value = s.months || '';
      $('seYear').value = asCopy
        ? num(s.year, new Date().getFullYear()) + 1
        : num(s.year, new Date().getFullYear());
      $('seActive').checked = asCopy ? false : s.active === true;
      seTiersRows = (s.tiers || []).map(tierToRow);
      sePremiumRows = (s.premiumTiers || []).map(tierToRow);
      seSeasonRows = (s.seasonTiers || []).map(tierToRow);
      renderSeTiers();
      renderSePremium();
      renderSeSeason();
    }
    $('seasonsTable')
      .querySelectorAll('[data-se-edit]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const s = rows.find((x) => x.key === b.dataset.seEdit);
            seEditing = s.key;
            fillSeasonForm(s);
            toast('Temporada cargada');
          }),
      );
    $('seasonsTable')
      .querySelectorAll('[data-se-dup]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const s = rows.find((x) => x.key === b.dataset.seDup);
            seEditing = null;
            fillSeasonForm(s, { asCopy: true });
            toast('Copia lista: ajusta la clave/nombre y guarda como temporada nueva');
          }),
      );
    $('seasonsTable')
      .querySelectorAll('[data-se-del]')
      .forEach(
        (b) =>
          (b.onclick = async () => {
            if (b.dataset.seDel === 'current') {
              toast('No se puede borrar el puntero "current"', true);
              return;
            }
            if (!(await confirmAsk('Borrar temporada', 'Se eliminará la temporada y sus tiers.')))
              return;
            await deleteDoc(doc(db, 'seasons', b.dataset.seDel));
            await audit(
              'borrar_temporada',
              'season',
              b.dataset.seDel,
              'Borró una temporada',
              '',
              'warn',
            );
            loadSeasons();
          }),
      );
    const cur = await getDoc(doc(db, 'seasons', 'current'));
    if (cur.exists()) {
      $('seCurrentKey').value = cur.data().key || '';
      $('seCurrentName').value = cur.data().name || '';
    }
  } catch (e) {
    toast(e.message, true);
  }
}
$('seSave').onclick = async () => {
  const key = $('seKey')
    .value.trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  if (!key) {
    toast('La clave es obligatoria', true);
    return;
  }
  if (key === 'current') {
    toast('"current" está reservado', true);
    return;
  }
  try {
    const payload = {
      id: key,
      key,
      name: $('seName').value.trim().slice(0, 48),
      passName: $('sePassName').value.trim().slice(0, 48),
      icon: $('seIcon').value.trim().slice(0, 8),
      accent: $('seAccent').value.trim().slice(0, 16),
      premiumPrice: Math.max(0, num($('sePrice').value)),
      months: $('seMonths').value.trim().slice(0, 32),
      year: num($('seYear').value, new Date().getFullYear()),
      active: $('seActive').checked,
      tiers: seTiersRows.map(rowToTier),
      premiumTiers: sePremiumRows.map(rowToTier),
      seasonTiers: seSeasonRows.map(rowToTier),
      updatedAt: Date.now(),
    };
    await setDoc(doc(db, 'seasons', key), payload, { merge: true });
    await audit(
      seEditing ? 'editar_temporada' : 'crear_temporada',
      'season',
      key,
      'Temporada: ' + payload.name,
    );
    toast('Temporada guardada');
    seEditing = key;
    loadSeasons();
  } catch (e) {
    toast('No se pudo guardar: ' + e.message, true);
  }
};
$('seCurrentClear').onclick = async () => {
  if (!(await confirmAsk('Temporada automática', 'El juego usará el pase activo de la fecha de hoy (' + todaySeasonKey() + ').'))) return;
  try {
    await deleteDoc(doc(db, 'seasons', 'current'));
    await audit('temporada_actual', 'season', 'current', 'Temporada actual: automática');
    $('seCurrentKey').value = '';
    $('seCurrentName').value = '';
    toast('Temporada automática activada');
    loadSeasons();
  } catch (e) {
    toast(e.message, true);
  }
};
$('seCurrentSave').onclick = async () => {
  const key = $('seCurrentKey').value.trim();
  if (!key) {
    toast('Escribe la clave', true);
    return;
  }
  try {
    if (!(await getDoc(doc(db, 'seasons', key))).exists()) {
      toast('No existe ninguna temporada con esa clave', true);
      return;
    }
    await setDoc(
      doc(db, 'seasons', 'current'),
      {
        key,
        id: key,
        name: $('seCurrentName').value.trim().slice(0, 48),
        updatedAt: Date.now(),
      },
      { merge: true },
    );
    await audit('temporada_actual', 'season', 'current', 'Temporada actual: ' + key);
    toast('Temporada actual fijada');
    loadSeasons();
  } catch (e) {
    toast(e.message, true);
  }
};
/* ---------- Generador automático de pases ---------- */
const PG_THEMES = {
  winter: { name: 'Invierno', icon: '❄️', accent: '#7bd8f6', months: 'dic – feb', pass: 'Pase Cuaternario', hat: 'hat-duende', fx: 'fx-nevada' },
  spring: { name: 'Primavera', icon: '🌸', accent: '#ff9ce6', months: 'mar – may', pass: 'Pase Florecer', hat: 'hat-girasol', fx: 'fx-limo' },
  summer: { name: 'Verano', icon: '☀️', accent: '#ffd54f', months: 'jun – ago', pass: 'Pase Solsticio', hat: 'hat-estrellita', fx: 'fx-galactico' },
  autumn: { name: 'Otoño', icon: '🍂', accent: '#ffab40', months: 'sep – nov', pass: 'Pase Cosecha', hat: 'hat-banda2', fx: 'fx-coral' },
};
const PG_TOOLS = ['magnet', 'luck', 'treasure', 'turbo', 'combo', 'shield', 'ghost', 'frenzy', 'eco', 'hype', 'bomb', 'aura', 'twin'];
function pgThemeOfToday() {
  const m = new Date().getMonth();
  if (m >= 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}
function pgRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pgRound10 = (n) => Math.max(0, Math.round(n / 10) * 10);
function pgBuild(opts) {
  const { levels: L, diff: f, theme } = opts;
  const perLevel = Math.max(1, Math.min(4, Math.round(opts.perLevel || 1)));
  const rnd = pgRng(opts.seed);
  const inCat = (key, id) => (MASTER_CATALOG[key] || []).some((o) => o.id === id);
  const tools = PG_TOOLS.filter((id) => inCat('tools', id));
  // Primero los exclusivos del pase, luego otros exclusivos y, si faltan, los de venta.
  const pick = (arr) => arr.shift();
  const set = window.DAT.passSet(new Date(2027, PG_ORDER.indexOf(opts.themeKey) * 3, 15));
  const pool = (key, type, skip) =>
    (MASTER_CATALOG[key] || [])
      .filter((o) => !skip.includes(o.id) && !o.off && !o.def.theme && !(o.season && o.season !== opts.themeKey))
      .map((o) => ({ o, k: (o.season ? 0 : o.exclusive ? 1 : 2) + rnd() * 0.99 }))
      .sort((a, b) => a.k - b.k)
      .map(({ o }) => ({ type, id: o.id, qty: 1 }));
  const skins = pool('skins', 'skin', ['classic', set.free]);
  const hats = pool('hats', 'hat', ['none', 'hat-none']).filter((r) => r.id !== theme.hat);
  const fxs = pool('fx', 'fx', ['none', 'fx-none']).filter((r) => r.id !== theme.fx);
  const bonusHat = inCat('hats', theme.hat) ? { type: 'hat', id: theme.hat, qty: 1 } : null;
  const bonusFx = inCat('fx', theme.fx) ? { type: 'fx', id: theme.fx, qty: 1 } : null;
  const toolReward = (qty) => ({ type: 'tool', id: tools[Math.floor(rnd() * tools.length)], qty: qty || 1 });
  const scale = L / 20;
  const row = (xp, r) => ({ xp, coins: r.coins || 0, parts: r.parts || 0, shields: r.shields || 0, rewards: r.rewards || [] });
  const xpAt = (i) => (i === 0 ? 0 : pgRound10(f * (230 * i + 38 * i * (i - 1))));

  // Pase gratuito: monedas, herramientas, escudos y piezas; cosmético de temporada a mitad y al final.
  const free = [];
  for (let i = 0; i < L; i++) {
    let r;
    if (i === 0) r = { coins: 60 };
    else if (i === L - 1)
      r = { coins: pgRound10(1000 * scale), rewards: [{ type: 'skin', id: set.free, qty: 1 }].concat(bonusHat || []) };
    else if (i === Math.floor(L / 2) && bonusFx) r = { coins: pgRound10(150 + i * 12), rewards: [bonusFx] };
    else {
      const k = i % 5;
      if (k === 1 || k === 3) r = { coins: pgRound10(50 + i * 22) };
      else if (k === 2 && tools.length) r = { rewards: [toolReward(1)] };
      else if (k === 4) r = i < 10 ? { shields: 1, coins: pgRound10(40 + i * 10) } : { parts: 1 + Math.floor(i / 12) };
      else r = { coins: pgRound10(80 + i * 18), parts: i % 10 === 0 ? 2 : 0 };
    }
    free.push(row(xpAt(i), r));
  }

  // Pase premium: un premio por nivel, cosméticos sin repetir.
  const sk = skins.slice(), ht = hats.slice(), fx = fxs.slice();
  const premium = [];
  for (let i = 0; i < L; i++) {
    let r;
    if (i === L - 1) r = { coins: pgRound10(2500 * scale), rewards: sk.length ? [pick(sk)] : [] };
    else if (i === Math.floor(L / 2)) r = { rewards: [{ type: 'tool', id: set.tool, qty: 2 }] };
    else if (i % 6 === 5) r = { parts: 2 + Math.floor(i / 6) };
    else {
      const k = i % 4;
      if (k === 0) r = { coins: pgRound10(200 + i * 75) };
      else if (k === 1 && sk.length) r = { rewards: [pick(sk)] };
      else if (k === 2 && ht.length) r = { rewards: [pick(ht)] };
      else if (k === 3 && fx.length) r = { rewards: [pick(fx)] };
      else r = { coins: pgRound10(300 + i * 60) };
    }
    premium.push(row(xpAt(i), r));
  }

  // Escalera de temporada (para todos): menos escalones, más XP.
  const S = Math.max(8, Math.round(L * 0.7));
  const season = [];
  for (let j = 0; j < S; j++) {
    const xp = j === 0 ? 0 : pgRound10(f * (240 * j + 22 * j * j));
    let r;
    if (j === 0) r = { coins: 50 };
    else if (j === S - 1) r = { coins: pgRound10(500 * scale) };
    else if (j % 2 === 1 && tools.length) r = { rewards: [toolReward(j > S / 2 ? 2 : 1)] };
    else r = { coins: pgRound10(60 + j * 30) };
    season.push(row(xp, r));
  }
  // Recompensas por nivel: además del premio principal, suma extras distintos en cada nivel.
  const addExtras = (rows, withCosmetic, cosmeticPool) => {
    if (perLevel < 2) return;
    rows.forEach((r, i) => {
      const kinds = ['coins', 'tool', 'shield', 'parts'];
      if (withCosmetic && cosmeticPool.length) kinds.push('cosmetic');
      for (let k = 0; k < perLevel - 1; k++) {
        const kind = kinds[(i + k) % kinds.length];
        if (kind === 'coins') r.coins += pgRound10(40 + i * 12);
        else if (kind === 'shield') r.shields += 1;
        else if (kind === 'parts') r.parts += 1;
        else if (kind === 'tool' && tools.length) {
          const id = tools[Math.floor(rnd() * tools.length)];
          const have = r.rewards.find((x) => x.type === 'tool' && x.id === id);
          if (have) have.qty += 1;
          else r.rewards = r.rewards.concat([{ type: 'tool', id, qty: 1 }]);
        } else if (kind === 'cosmetic') r.rewards = r.rewards.concat([pick(cosmeticPool)]);
        else r.coins += pgRound10(40 + i * 12);
      }
    });
  };
  addExtras(free, false, []);
  addExtras(premium, true, sk.concat(ht, fx).sort(() => rnd() - 0.5));
  addExtras(season, false, []);
  return { free, premium, season };
}
let pgLastKey = '';
const PG_ORDER = ['winter', 'spring', 'summer', 'autumn'];
const PG_TYPES = {
  all: { free: true, premium: true, season: true },
  free: { free: true, premium: false, season: false },
  premium: { free: false, premium: true, season: false },
  season: { free: false, premium: false, season: true },
  free_premium: { free: true, premium: true, season: false },
};
function pgFillEditor(themeKey, year, out, want, clearOthers, price, active) {
  const theme = PG_THEMES[themeKey];
  if (want.free) seTiersRows = out.free;
  else if (clearOthers) seTiersRows = [];
  if (want.premium) sePremiumRows = out.premium;
  else if (clearOthers) sePremiumRows = [];
  if (want.season) seSeasonRows = out.season;
  else if (clearOthers) seSeasonRows = [];
  $('seKey').value = year + '-' + themeKey;
  $('seName').value = theme.name + ' ' + year;
  $('sePassName').value = theme.pass;
  $('seIcon').value = theme.icon;
  $('seAccent').value = theme.accent;
  $('seMonths').value = theme.months;
  $('seYear').value = year;
  $('sePrice').value = price;
  $('seActive').checked = active;
  renderSeTiers();
  renderSePremium();
  renderSeSeason();
}
async function pgRun(save) {
  const levels = Math.max(8, Math.min(40, Math.round(num($('pgLevels').value, 20))));
  $('pgLevels').value = levels;
  const perLevel = Math.max(1, Math.min(4, Math.round(num($('pgRewards').value, 1))));
  $('pgRewards').value = perLevel;
  const count = Math.max(1, Math.min(8, Math.round(num($('pgCount').value, 1))));
  $('pgCount').value = count;
  const want = PG_TYPES[$('pgType').value] || PG_TYPES.all;
  const diff = num($('pgDiff').value, 1) || 1;
  const price = Math.max(0, num($('pgPrice').value));
  const startKey = $('pgTheme').value === 'auto' ? pgThemeOfToday() : $('pgTheme').value;
  const startYear = Math.round(num($('pgYear').value, new Date().getFullYear()));
  const startIdx = PG_ORDER.indexOf(startKey);
  const plan = [];
  for (let c = 0; c < count; c++) {
    const idx = startIdx + c;
    plan.push({ themeKey: PG_ORDER[idx % 4], year: startYear + Math.floor(idx / 4) });
  }
  const mkOut = (themeKey) =>
    pgBuild({ levels, diff, themeKey, theme: PG_THEMES[themeKey], seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, perLevel });

  // Varios pases: se generan y se guardan todos, cada uno con su temporada.
  if (count > 1) {
    const keys = plan.map((x) => x.year + '-' + x.themeKey);
    const existing = [];
    for (const k of keys) {
      if ((await getDoc(doc(db, 'seasons', k))).exists()) existing.push(k);
    }
    const msg =
      'Se generarán y guardarán ' + count + ' pases: ' + keys.join(', ') + '.' +
      (existing.length ? ' Ya existen y se reemplazarán: ' + existing.join(', ') + '.' : '');
    if (!(await confirmAsk('Generar ' + count + ' pases', msg))) return;
    let saved = 0;
    for (let c = 0; c < plan.length; c++) {
      const { themeKey, year } = plan[c];
      seEditing = null;
      pgFillEditor(themeKey, year, mkOut(themeKey), want, true, price, true);
      await $('seSave').onclick();
      saved++;
    }
    if ($('pgCurrent').checked) {
      $('seCurrentKey').value = keys[0].toLowerCase().replace(/[^a-z0-9_-]/g, '');
      $('seCurrentName').value = PG_THEMES[plan[0].themeKey].name + ' ' + plan[0].year;
      await $('seCurrentSave').onclick();
    }
    toast(saved + ' pases generados y guardados. Ábrelos en la lista de abajo para modificarlos.');
    return;
  }

  // Un solo pase: se deja en el editor para modificar antes de guardar.
  const hasWork = seTiersRows.length || sePremiumRows.length || seSeasonRows.length;
  if (hasWork && !(await confirmAsk('Reemplazar niveles', 'El editor ya tiene niveles. Al generar se reemplazarán los bloques del tipo elegido.'))) return;
  const { themeKey, year } = plan[0];
  const out = mkOut(themeKey);
  const curKey = $('seKey').value.trim();
  if (!curKey || (!seEditing && curKey === pgLastKey)) {
    pgLastKey = year + '-' + themeKey;
    pgFillEditor(themeKey, year, out, want, false, price, true);
  } else {
    if (want.free) seTiersRows = out.free;
    if (want.premium) sePremiumRows = out.premium;
    if (want.season) seSeasonRows = out.season;
    renderSeTiers();
    renderSePremium();
    renderSeSeason();
  }
  if (!save) {
    toast('Pase generado: revisa los niveles, cámbialos si quieres y pulsa «Guardar temporada»');
    $('seKey').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  await $('seSave').onclick();
  if ($('pgCurrent').checked) {
    $('seCurrentKey').value = $('seKey').value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    $('seCurrentName').value = $('seName').value.trim();
    await $('seCurrentSave').onclick();
  }
}
$('pgYear').value = new Date().getFullYear();
$('pgGenerate').onclick = () => pgRun(false);
$('pgGenerateSave').onclick = () => pgRun(true);

function todaySeasonKey() {
  const d = new Date();
  const m = d.getMonth();
  return d.getFullYear() + '-' + (m >= 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn');
}
$('seGrantPremium').onclick = async () => {
  const uid = $('seUid').value.trim();
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  try {
    const key = todaySeasonKey(); // el juego compara siempre con la temporada de hoy
    await patchSave(uid, 'pase_premium', (s) => {
      s.passPremiumSeason = key;
      s.passPremiumClaimed = Array.isArray(s.passPremiumClaimed) ? s.passPremiumClaimed : [];
      return s;
    });
    toast('Pase premium activado');
  } catch (e) {
    toast(e.message, true);
  }
};
$('seClaimAll').onclick = async () => {
  const uid = $('seUid').value.trim();
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  try {
    await patchSave(uid, 'pase_reclamado', (s) => {
      s.passClaimed = ALL_TIERS.slice();
      s.passPremiumClaimed = ALL_TIERS.slice();
      s.seasonClaimed = ALL_TIERS.slice();
      return s;
    });
    toast('Todos los niveles reclamados');
  } catch (e) {
    toast(e.message, true);
  }
};
$('seResetPlayer').onclick = async () => {
  const uid = $('seUid').value.trim();
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  if (
    !(await confirmAsk(
      'Reiniciar pase',
      'Se borrarán los reclamos de pase y temporada de ese jugador.',
    ))
  )
    return;
  try {
    await patchSave(uid, 'pase_reset', (s) => {
      s.passClaimed = [];
      s.passPremiumClaimed = [];
      s.seasonClaimed = [];
      s.passSeason = '';
      s.passPremiumSeason = '';
      return s;
    });
    toast('Pase reiniciado');
  } catch (e) {
    toast(e.message, true);
  }
};

/* ==================================================================
   DESAFÍOS DIARIOS
   ================================================================== */
function seedForDate(date) {
  let h = 2166136261;
  for (let i = 0; i < date.length; i++) {
    h ^= date.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 2147483647;
}
async function loadChallenges() {
  try {
    const snap = await getDocs(collection(db, 'dailyChallenges'));
    const rows = snap.docs.map((d) => ({ date: d.id, ...d.data() }));
    rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    $('challengesTable').querySelector('tbody').innerHTML =
      rows
        .map(
          (c) => `<tr>
      <td>${esc(c.date)}</td><td>${num(c.seed)}</td><td>${esc(c.mode || 'challenge')}</td>
      <td>${num(c.target, 30)}</td><td>${num(c.coins, 150)} 🪙</td>
      <td>${c.active !== false ? '<span class="pill">Activo</span>' : '—'}</td>
      <td><button class="btn small" data-ch-edit="${esc(c.date)}">✏️</button> <button class="btn small danger" data-ch-del="${esc(c.date)}">Borrar</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="7" class="muted">Sin desafíos</td></tr>';
    $('challengesTable')
      .querySelectorAll('[data-ch-edit]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            const c = rows.find((x) => x.date === b.dataset.chEdit);
            $('chDate').value = c.date;
            $('chSeed').value = num(c.seed);
            $('chMode').value = ['zen', 'boss', 'wind'].includes(c.mode) ? c.mode : 'challenge';
            $('chTarget').value = num(c.target, 30);
            $('chCoins').value = num(c.coins, 150);
            $('chActive').checked = c.active !== false;
          }),
      );
    $('challengesTable')
      .querySelectorAll('[data-ch-del]')
      .forEach(
        (b) =>
          (b.onclick = async () => {
            if (!(await confirmAsk('Borrar desafío', 'Se eliminará ese día del calendario.')))
              return;
            await deleteDoc(doc(db, 'dailyChallenges', b.dataset.chDel));
            await audit('borrar_desafio', 'challenge', b.dataset.chDel, 'Borró un desafío diario');
            loadChallenges();
          }),
      );
  } catch (e) {
    toast(e.message, true);
  }
}
$('chSave').onclick = async () => {
  const date = $('chDate').value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    toast('Usa el formato YYYY-MM-DD', true);
    return;
  }
  const payload = {
    date,
    seed: Math.max(1, num($('chSeed').value, seedForDate(date))),
    mode: $('chMode').value,
    target: Math.max(1, Math.min(1000, num($('chTarget').value, 30))),
    coins: Math.max(0, num($('chCoins').value, 150)),
    active: $('chActive').checked,
    updatedAt: Date.now(),
  };
  try {
    await setDoc(doc(db, 'dailyChallenges', date), payload, { merge: true });
    await audit(
      'guardar_desafio',
      'challenge',
      date,
      'Desafío ' + date + ' · objetivo ' + payload.target,
    );
    toast('Desafío guardado');
    loadChallenges();
    loadDashboard();
  } catch (e) {
    toast(e.message, true);
  }
};
$('chGenerate').onclick = async () => {
  if (
    !(await confirmAsk(
      'Generar 7 días',
      'Se crearán los desafíos de hoy y los 6 días siguientes con semillas estables.',
    ))
  )
    return;
  try {
    const base = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(base.getTime() + i * 86400000);
      const date = dateStr(d);
      await setDoc(
        doc(db, 'dailyChallenges', date),
        {
          date,
          seed: seedForDate(date),
          mode: 'challenge',
          target: 30,
          coins: 150,
          active: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        { merge: true },
      );
    }
    await audit('generar_desafios', 'challenge', 'week', 'Generó 7 desafíos diarios');
    toast('7 desafíos generados');
    loadChallenges();
    loadDashboard();
  } catch (e) {
    toast(e.message, true);
  }
};
$('chPurgeOld').onclick = async () => {
  if (
    !(await confirmAsk(
      'Purgar desafíos antiguos',
      'Se borrarán los desafíos con fecha anterior a hoy.',
    ))
  )
    return;
  try {
    const today = dateStr(new Date());
    const snap = await getDocs(collection(db, 'dailyChallenges'));
    let n = 0;
    for (const d of snap.docs) {
      if (String(d.id) < today) {
        await deleteDoc(doc(db, 'dailyChallenges', d.id));
        n++;
      }
    }
    await audit('purgar_desafios', 'challenge', 'old', 'Purgó ' + n + ' desafíos antiguos');
    toast('Desafíos purgados: ' + n);
    loadChallenges();
  } catch (e) {
    toast(e.message, true);
  }
};
$('chClear').onclick = () => {
  $('chDate').value = '';
  $('chSeed').value = '';
  $('chTarget').value = 30;
  $('chCoins').value = 150;
  $('chActive').checked = true;
};
$('chNotify').onclick = async () => {
  const date = $('chDate').value.trim() || dateStr(new Date());
  if (
    !(await confirmAsk(
      'Avisar del desafío',
      `Se anunciará el desafío de ${date} a todos los jugadores.`,
    ))
  )
    return;
  try {
    const snap = await getDocs(collection(db, 'players'));
    for (const d of snap.docs)
      await sendNotice(
        d.id,
        'Desafío del día',
        'Nuevo desafío diario disponible · ' + date,
        'event',
      );
    await audit('aviso_desafio', 'challenge', date, 'Avisó del desafío ' + date);
    toast('Aviso enviado');
  } catch (e) {
    toast(e.message, true);
  }
};

/* ==================================================================
   CATÁLOGO
   ================================================================== */
// Lee los IDs de una categoría del catálogo directo de Firestore (con
// caché en memoria). Antes "Desbloquear todo" y "Herramientas al máximo"
// dependían de que el panel ya hubiera visitado la pestaña Catálogo con
// ese tipo seleccionado (window.PIO_ADMIN_CATALOG); si no, desbloqueaban
// casi nada sin avisar. Ahora se piden directo, siempre están completos.
async function catalogIds(type) {
  const snap = await getDocs(collection(db, 'catalog', type, 'items'));
  // Se suma la lista de fábrica: la nube solo tiene lo que se editó o importó.
  const master = MASTER_CATALOG[type === 'effects' ? 'fx' : type] || [];
  const ids = [...new Set([...snap.docs.map((d) => d.id), ...master.map((o) => o.id)])];
  window.PIO_ADMIN_CATALOG = window.PIO_ADMIN_CATALOG || {};
  window.PIO_ADMIN_CATALOG[type] = ids;
  return ids;
}

// Tipos "de multiplicador" (ajustan números de juego, no precio/visibilidad)
// y tipos "de interruptor" (solo activar/desactivar, sin precio).
const DIFF_TYPES = ['difficulties'];
const TOGGLE_ONLY_TYPES = ['achievements', 'missions'];
const DIFF_FIELDS = ['gapMul', 'speedMul', 'gravityMul', 'spawnMul', 'coinMul'];

function catalogFieldMode(type) {
  if (DIFF_TYPES.indexOf(type) !== -1) return 'diff';
  if (TOGGLE_ONLY_TYPES.indexOf(type) !== -1) return 'toggle';
  return 'price';
}
function updateCatFieldVisibility() {
  const type = $('catType').value;
  const mode = catalogFieldMode(type);
  $('catDiffFields').classList.toggle('hidden', mode !== 'diff');
  $('catPriceWrap').classList.toggle('hidden', mode !== 'price');
  $('catEnabledWrap').classList.toggle('hidden', mode === 'diff');
  $('catNewSkinFields').classList.toggle('hidden', type !== 'skins');
  $('catNewHatFields').classList.toggle('hidden', type !== 'hats');
  $('catNewFxFields').classList.toggle('hidden', type !== 'effects');
  $('catExclWrap').classList.toggle('hidden', !['skins', 'hats', 'effects', 'maps', 'tools'].includes(type));
}
$('catType').addEventListener('change', updateCatFieldVisibility);
updateCatFieldVisibility();

let catRows = []; // última carga completa (sin filtrar) del tipo actual
let catSelected = new Set();
let catKind = 'sale';
let catBackTo = ''; // artículo desde el que se abrió el editor: al guardar se vuelve a él
let catalogBusy = false; // guardando varios: se recarga una sola vez al final
wireSeg('catKind', (k) => {
  catKind = k;
  renderCatTable();
}, catKind);

// Etiquetas/categoría son solo del panel (organización): no viajan al juego.
function catTagsOf(r) {
  const tags = Array.isArray(r.tags) ? r.tags.slice() : [];
  if (r.category) tags.unshift(r.category);
  return tags;
}
function refreshCatTagFilterOptions() {
  const sel = $('catTagFilter');
  const cur = sel.value;
  const all = new Set();
  catRows.forEach((r) => catTagsOf(r).forEach((t) => all.add(t)));
  const opts = [...all].sort((a, b) => a.localeCompare(b));
  sel.innerHTML =
    '<option value="">Todas las categorías/etiquetas</option>' +
    opts.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  if (opts.indexOf(cur) !== -1) sel.value = cur;
}
function catVisibleRows() {
  const q = $('catSearch').value.trim().toLowerCase();
  const st = $('catStatusFilter').value;
  const tag = $('catTagFilter').value;
  return catRows.filter((r) => {
    if (
      q &&
      !(
        String(r.id).toLowerCase().includes(q) ||
        String(r.name || '')
          .toLowerCase()
          .includes(q)
      )
    )
      return false;
    const on = r.enabled !== false;
    if (st === 'on' && !on) return false;
    if (st === 'off' && on) return false;
    if (tag && catTagsOf(r).indexOf(tag) === -1) return false;
    if (catKind && ART_TYPE[$('catType').value] && (catKind === 'excl') !== !!r.special) return false;
    return true;
  });
}
function renderCatTable() {
  const mode = catalogFieldMode($('catType').value);
  const rows = catVisibleRows();
  const visibleIds = new Set(rows.map((r) => r.id));
  // Una selección no se pierde al filtrar: solo se olvida de lo que ya no existe.
  catSelected = new Set([...catSelected].filter((id) => catRows.some((r) => r.id === id)));
  $('catSelCount').textContent = catSelected.size + ' seleccionados';
  $('catSelAll').checked = rows.length > 0 && rows.every((r) => catSelected.has(r.id));
  refreshCatTagFilterOptions();
  const art = ART_TYPE[$('catType').value];
  $('catKind').classList.toggle('hidden', !art);
  $('catGrid').classList.toggle('hidden', !art);
  $('catTableWrap').classList.toggle('hidden', !!art);
  if (art) {
    renderCatGrid(art, rows);
    return;
  }
  $('catTable').querySelector('tbody').innerHTML =
    rows
      .map((r) => {
        const priceCell = mode === 'price' ? num(r.price) : mode === 'diff' ? '—' : '—';
        const tagsCell = catTagsOf(r)
          .map((t) => `<span class="reward-chip">${esc(t)}</span>`)
          .join(' ');
        return `<tr>
      <td><input type="checkbox" class="cat-row-sel" data-id="${esc(r.id)}" ${catSelected.has(r.id) ? 'checked' : ''}></td>
      <td class="mono">${esc(r.id)}</td><td>${esc(r.name || r.title || '')}</td>
      <td>${priceCell}</td><td>${r.rarity ? esc(r.rarity) + ' ' : ''}${tagsCell}</td>
      <td>${r.enabled === false ? 'Desactivado' : 'Activo'}</td>
      <td><button class="btn small" data-cat-edit="${esc(r.id)}">✏️</button></td></tr>`;
      })
      .join('') || '<tr><td colspan="7" class="muted">Sin objetos en esta categoría</td></tr>';
  $('catTable')
    .querySelectorAll('.cat-row-sel')
    .forEach((cb) => {
      cb.onchange = () => {
        if (cb.checked) catSelected.add(cb.dataset.id);
        else catSelected.delete(cb.dataset.id);
        $('catSelCount').textContent = catSelected.size + ' seleccionados';
      };
    });
  $('catTable')
    .querySelectorAll('[data-cat-edit]')
    .forEach(
      (b) =>
        (b.onclick = () => {
          fillCatEditor(catRows.find((x) => x.id === b.dataset.catEdit));
        }),
    );
}
function renderCatGrid(art, rows) {
  const cell = (r) =>
    `<div class="cat-item${r.special ? ' excl' : ''}${r.enabled === false ? ' off' : ''}" role="button" tabindex="0" data-cat-edit="${esc(r.id)}">
      <input type="checkbox" class="cat-row-sel" data-id="${esc(r.id)}" aria-label="Seleccionar ${esc(r.name)}" ${catSelected.has(r.id) ? 'checked' : ''}>
      <span class="item-art">${artSlot(art, r.id, 104, 70)}</span>
      <b>${esc(r.name || r.id)}</b>
      <small>${esc(exclusiveTag(r, r.price))}${r.enabled === false ? ' · Desactivado' : ''}</small>
      <small class="mono">${esc(r.id)}</small></div>`;
  const grid = $('catGrid');
  grid.className = 'cat-grid';
  grid.innerHTML =
    groupedItems(rows, cell) ||
    '<span class="muted">Sin objetos en esta categoría</span>';
  grid.querySelectorAll('.cat-row-sel').forEach((cb) => {
    cb.onclick = (e) => e.stopPropagation();
    cb.onchange = () => {
      if (cb.checked) catSelected.add(cb.dataset.id);
      else catSelected.delete(cb.dataset.id);
      $('catSelCount').textContent = catSelected.size + ' seleccionados';
    };
  });
  grid.querySelectorAll('[data-cat-edit]').forEach((el) => {
    const open = () => {
      fillCatEditor(catRows.find((x) => x.id === el.dataset.catEdit));
      catBackTo = el.dataset.catEdit;
      $('catEditor').scrollIntoView({ block: 'start' });
    };
    el.onclick = open;
    el.onkeydown = (e) => {
      if (e.target === el && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        open();
      }
    };
  });
}
/* ---- Editor con vista previa ---- */
const HAT_SHAPE_NAMES = { tiara: 'Tiara', kabuto: 'Kabuto', cloud: 'Nube', laurel: 'Laurel', flowers: 'Flores', jester: 'Bufón', flame: 'Llamas', tricorn: 'Tricornio', sunhat: 'De playa', topper: 'Chistera', antlers: 'Astas', horned: 'Yelmo con cuernos', pumpkin: 'Calabaza', ufo: 'Platillo', chef: 'Gorro de chef', graduate: 'Birrete', astro: 'Casco espacial', crystal: 'Corona de cristal', cake: 'Pastel', planet: 'Planeta', dragon: 'Dragón', sombrero: 'Sombrero charro', spartan: 'Espartano', rocket: 'Cohete', donut: 'Dona', castle: 'Castillo', butterfly: 'Mariposa', tv: 'Tele' };
const TRAIL_NAMES = { streamer: 'Cinta', leaf: 'Hojas', bubble: 'Burbujas', dust: 'Polvo', ember: 'Brasas', flake: 'Copos', petal: 'Pétalos', heart: 'Corazones', note: 'Notas', star5: 'Estrellas', coin: 'Monedas', bolt: 'Rayos', shard: 'Cristales', plume: 'Plumas', confetti: 'Confeti', clover: 'Tréboles', gem: 'Gemas', moon: 'Lunas', butterfly: 'Mariposas', paw: 'Huellas', fish: 'Peces', ring: 'Aros', flame: 'Llamas', pixel: 'Píxeles', skull: 'Calaveras', arrow: 'Flechas', spiral: 'Espirales' };
const TRAIT_NAMES = { cape: 'Capa', orbit: 'Órbita', crystals: 'Cristales', flameCrest: 'Cresta de fuego', finCrest: 'Aleta', crownTuft: 'Corona', antlers: 'Astas', petals: 'Flor', scarf: 'Bufanda', leafTail: 'Cola de hojas', circuit: 'Circuitos', starry: 'Estrellado', wingsFeather: 'Alas grandes', foxEars: 'Orejas de zorro', horns: 'Cuernos', tentacles: 'Tentáculos', rainbow: 'Arcoíris', ghost: 'Fantasma', sparkle: 'Destellos', blush: 'Mejillas', dragonWings: 'Alas de dragón', butterflyWings: 'Alas de mariposa', peacockTail: 'Cola de pavo real', cometTail: 'Cola de cometa', jetpack: 'Propulsores', unicorn: 'Unicornio', halo: 'Aureola', bunnyEars: 'Orejas de conejo', shades: 'Gafas de sol', visor: 'Visor robot', mohawk: 'Cresta punk', armor: 'Armadura', spots: 'Manchas', mustache: 'Bigote', necktie: 'Corbata', antennae: 'Antenas', tiger: 'Rayas', raptorBeak: 'Pico de rapaz' };
const optionsOf = (ids, names) => ids.map((k) => `<option value="${k}">${esc(names[k] || k)}</option>`).join('');
$('catHatShape').innerHTML = '<option value="">Original / emoji</option>' + optionsOf(window.DAT.HAT_TYPES, HAT_SHAPE_NAMES);
$('catFxKind').innerHTML = optionsOf(window.DAT.TRAIL_KINDS, TRAIL_NAMES);
$('catTraits').innerHTML = window.DAT.SKIN_TRAITS.map(
  (k) => `<label class="check"><input type="checkbox" data-trait="${k}"> ${esc(TRAIT_NAMES[k] || k)}</label>`,
).join('');
const SKIN_COLORS = { body: 'catSkinBody', wing: 'catSkinWing', belly: 'catSkinBelly', beak: 'catSkinBeak', cheek: 'catSkinCheek', a1: 'catSkinA1', a2: 'catSkinA2' };
// Aspecto que hay ahora en el formulario, con los nombres de campo de la nube.
function catLook(type) {
  if (type === 'skins') {
    const o = { desc: $('catSkinDesc').value.trim().slice(0, 160) };
    Object.entries(SKIN_COLORS).forEach(([k, id]) => (o[k] = $(id).value));
    o.traits = [...document.querySelectorAll('#catTraits [data-trait]')].filter((c) => c.checked).map((c) => c.dataset.trait);
    return o;
  }
  if (type === 'hats') {
    const shape = $('catHatShape').value;
    return shape ? { shape, c: [0, 1, 2].map((i) => $('catHatC' + i).value) } : {};
  }
  if (type === 'effects')
    return {
      color: $('catFxColor').value,
      color2: $('catFxColor2').value,
      kind: $('catFxKind').value,
      stars: $('catFxStars').checked,
      rainbow: $('catFxRainbow').checked,
    };
  return {};
}
let catLookBase = ''; // aspecto con que se abrió: si no cambia, no se guarda
function fillCatLook(type, d) {
  if (type === 'skins') {
    Object.entries(SKIN_COLORS).forEach(([k, id]) => {
      $(id).value = d[k] || { a1: d.wing, a2: d.belly }[k] || $(id).defaultValue;
    });
    $('catSkinDesc').value = d.desc || '';
    document.querySelectorAll('#catTraits [data-trait]').forEach((c) => (c.checked = d[c.dataset.trait] === true));
  } else if (type === 'hats') {
    $('catHatEmoji').value = d.emoji || '';
    $('catHatShape').value = window.DAT.HAT_TYPES.includes(d.type) ? d.type : '';
    [0, 1, 2].forEach((i) => ($('catHatC' + i).value = (d.c && d.c[i]) || $('catHatC' + i).defaultValue));
  } else if (type === 'effects') {
    $('catFxColor').value = d.color || '#ffd54f';
    $('catFxColor2').value = d.color2 || d.color || '#ffd54f';
    $('catFxKind').value = window.FX.trailKind(d);
    $('catFxStars').checked = d.stars === true;
    $('catFxRainbow').checked = d.rainbow === true;
  }
  catLookBase = JSON.stringify(catLook(type));
}
function paintCatPreview() {
  const type = $('catType').value;
  const art = ART_TYPE[type];
  const base = artDef(art, $('catId').value.trim());
  const editable = ['skins', 'hats', 'effects'].includes(type);
  const show = !!art && !!(base || editable);
  $('catPreviewWrap').classList.toggle('hidden', !show);
  if (!show) return;
  const look = catLook(type);
  const d = { ...(base || { id: 'nuevo' }), ...look };
  if (type === 'hats') {
    if (look.shape) d.type = look.shape;
    else if (!base) d.emoji = $('catHatEmoji').value || '🎩';
  }
  if (type === 'skins') window.DAT.SKIN_TRAITS.forEach((k) => (d[k] = look.traits.includes(k)));
  drawItem($('catPreview'), art, d, 168, 112);
  $('catPreviewNote').textContent = base ? 'Vista previa en vivo' : 'Objeto nuevo';
}
// Escribir el ID de un objeto que ya existe carga su aspecto real: si no, al
// guardar se le pondrían los colores que hubiera en el formulario.
$('catId').addEventListener('input', () => {
  const type = $('catType').value;
  const def = artDef(ART_TYPE[type], $('catId').value.trim());
  if (!def) return;
  fillCatLook(type, def);
  $('catExcl').value = isExclusiveItem(type, def.id) ? 'excl' : 'sale';
});
$('catEditor').addEventListener('input', paintCatPreview);
$('catEditor').addEventListener('change', paintCatPreview);
function fillCatEditor(r) {
  const type = $('catType').value;
  $('catId').value = r.id;
  $('catName').value = r.name || r.title || '';
  $('catPrice').value = num(r.price);
  $('catEnabled').checked = r.enabled !== false;
  $('catExcl').value = r.exclusive ? 'excl' : 'sale';
  $('catRarity').value = r.rarity || '';
  $('catCategory').value = r.category || '';
  $('catTags').value = (r.tags || []).join(', ');
  fillCatLook(type, artDef(ART_TYPE[type], r.id) || {});
  DIFF_FIELDS.forEach((k) => {
    const el = $('cat' + k[0].toUpperCase() + k.slice(1));
    if (el) el.value = r[k] != null ? r[k] : 1;
  });
  paintCatPreview();
}
// Todo lo que existe en el juego, con lo editado en la nube encima. Antes solo
// se listaba lo que ya tenía documento, así que lo nuevo no aparecía.
function catalogRows(type, docs) {
  const D = window.DAT;
  const list = { skins: D.SKINS, hats: D.HATS, effects: D.EFFECTS, maps: D.MAPS, tools: D.TOOLS, eggs: D.EGGS, decor: D.DECOR, achievements: D.ACH, missions: D.MISSIONS, difficulties: D.DIFFS }[type] || [];
  const seen = new Set();
  const rows = list.map((o) => {
    const v = docs.find((x) => x.id === o.id || (o.key && x.id === o.key));
    if (v) seen.add(v.id);
    const row = { ...(v || {}), id: v ? v.id : o.id, name: o.name || (v && v.name) || '', enabled: v ? v.enabled !== false : true };
    if (ART_TYPE[type]) {
      row.price = o.basePrice || o.price || 0;
      row.rarity = o.rarity || '';
      row.exclusive = !!(o.exclusive || o.theme);
      row.origin = D.originOf(o);
      row.special = D.isSpecial(o);
      row.reserved = D.isReserved(o);
    }
    if (type === 'difficulties') DIFF_FIELDS.forEach((k) => (row[k] = (v && v[k]) ?? o[k] ?? 1));
    return row;
  });
  return rows.concat(docs.filter((x) => !seen.has(x.id)));
}
async function loadCatalog(keepSelection) {
  try {
    const type = $('catType').value;
    updateCatFieldVisibility();
    const snap = await getDocs(collection(db, 'catalog', type, 'items'));
    if ($('catType').value !== type) return; // se cambió de categoría mientras cargaba
    if (ART_TYPE[type]) {
      catDocs[type] = {};
      snap.docs.forEach((d) => (catDocs[type][d.id] = d.data()));
      applyPanelCatalog();
    }
    catRows = catalogRows(type, snap.docs.map((d) => ({ ...d.data(), id: d.id })));
    if (keepSelection !== true) catSelected = new Set();
    window.PIO_ADMIN_CATALOG = window.PIO_ADMIN_CATALOG || {};
    window.PIO_ADMIN_CATALOG[type] = catRows.map((r) => r.id);
    renderCatTable();
  } catch (e) {
    toast(e.message, true);
  }
}
$('catType').addEventListener('change', () => {
  $('catId').value = '';
  paintCatPreview();
  loadCatalog();
});
$('catLoad').onclick = () => loadCatalog();
$('catSearch').addEventListener('input', renderCatTable);
$('catStatusFilter').addEventListener('change', renderCatTable);
$('catTagFilter').addEventListener('change', renderCatTable);
$('catSelAll').onchange = () => {
  const rows = catVisibleRows();
  if ($('catSelAll').checked) rows.forEach((r) => catSelected.add(r.id));
  else rows.forEach((r) => catSelected.delete(r.id));
  renderCatTable();
};
// IDs cuyo precio 0 es intencional (opción "ninguno"/por defecto): no cuentan
// como "sin precio" aunque el tipo use el modo de precio normal.
const FREE_DEFAULT_IDS = new Set(['classic', 'fx-none', 'day', 'bg-cielo', 'fl-pasto', 'rug-nada']);
if ($('catSelNoPrice'))
  $('catSelNoPrice').onclick = () => {
    const type = $('catType').value;
    if (catalogFieldMode(type) !== 'price') {
      toast('Este tipo no usa precio', true);
      return;
    }
    const rows = catVisibleRows().filter((r) => !(num(r.price) > 0) && !FREE_DEFAULT_IDS.has(r.id));
    if (!rows.length) {
      toast('No hay objetos sin precio en la vista actual');
      return;
    }
    rows.forEach((r) => catSelected.add(r.id));
    renderCatTable();
    toast(`${rows.length} objeto(s) sin precio seleccionados`);
  };
$('catSave').onclick = async () => {
  const id = $('catId').value.trim();
  if (!id) {
    toast('Escribe un ID', true);
    return;
  }
  try {
    const type = $('catType').value;
    const mode = catalogFieldMode(type);
    const cur = await getDoc(doc(db, 'catalog', type, 'items', id));
    const before = cur.exists() ? cur.data() : null;
    const patch = {
      ...(before || {}),
      type,
      id,
      name: $('catName').value.trim().slice(0, 64),
      updatedAt: Date.now(),
    };
    if (mode === 'price') {
      patch.price = Math.max(0, num($('catPrice').value));
      const known = artDef(ART_TYPE[type], id);
      const wasExcl = isExclusiveItem(type, id);
      const excl = !$('catExclWrap').classList.contains('hidden') && $('catExcl').value === 'excl';
      if (!excl && !patch.price && wasExcl) {
        toast('Para ponerlo a la venta escribe un precio', true);
        return;
      }
      // Solo se guarda si se cambió respecto a lo que rige hoy.
      if (!$('catExclWrap').classList.contains('hidden') && (!known || wasExcl !== excl)) patch.excl = excl;
      // Precio 0 solo tiene sentido para las opciones "ninguno"/por defecto;
      // si se deja en 0 por error en cualquier otro objeto, se confirma antes
      // de guardar para no publicar algo gratis sin querer.
      if (!patch.price && !excl && !FREE_DEFAULT_IDS.has(id)) {
        if (
          !(await confirmAsk(
            '¿Guardar con precio 0?',
            `Con precio 0 el juego usa el precio original de "${id}" (si lo creaste tú, será gratis). Para casi regalarlo escribe 1.`,
          ))
        )
          return;
      }
      patch.enabled = $('catEnabled').checked;
    } else if (mode === 'toggle') {
      patch.enabled = $('catEnabled').checked;
    } else if (mode === 'diff') {
      DIFF_FIELDS.forEach((k) => {
        const el = $('cat' + k[0].toUpperCase() + k.slice(1));
        patch[k] = Math.max(0.3, Math.min(3, num(el.value, 1)));
      });
    }
    // Rareza/categoría/etiquetas: rareza sí la lee el juego (insignia de
    // rareza); categoría y etiquetas son solo para organizar el panel.
    const rarity = $('catRarity').value.trim().toLowerCase();
    if (rarity) patch.rarity = rarity.slice(0, 16);
    else delete patch.rarity;
    const category = $('catCategory').value.trim();
    if (category) patch.category = category.slice(0, 24);
    else delete patch.category;
    const tags = $('catTags')
      .value.split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
    if (tags.length) patch.tags = tags;
    else delete patch.tags;
    // Aspecto: solo si se tocó o si el objeto es nuevo. "look" le dice al juego
    // que esos campos se editaron a propósito.
    const look = catLook(type);
    const isNew = !artDef(ART_TYPE[type], id);
    if (type === 'hats') {
      const emoji = $('catHatEmoji').value.trim();
      if (emoji) patch.emoji = emoji.slice(0, 8);
    }
    if (Object.keys(look).length && (isNew || JSON.stringify(look) !== catLookBase))
      Object.assign(patch, look, { look: true });
    await setDoc(doc(db, 'catalog', type, 'items', id), patch, { merge: true });
    catLookBase = JSON.stringify(look);
    await audit(
      'guardar_catalogo',
      'catalog',
      type + '/' + id,
      'Objeto ' + id + ' guardado',
      JSON.stringify({ before, after: patch }),
    );
    toast('Objeto guardado');
    await loadCatalog(true);
    if (catBackTo === id) {
      const card = document.querySelector('#catGrid [data-cat-edit="' + CSS.escape(id) + '"]');
      if (card) card.scrollIntoView({ block: 'center' });
    }
    catBackTo = '';
  } catch (e) {
    toast(e.message, true);
  }
};
$('catDelete').onclick = async () => {
  const id = $('catId').value.trim();
  if (!id) {
    toast('Escribe un ID', true);
    return;
  }
  if (
    !(await confirmAsk(
      'Quitar cambios',
      'Un objeto del juego vuelve a su versión original. Uno creado en el panel desaparece del juego.',
    ))
  )
    return;
  try {
    const type = $('catType').value;
    const cur = await getDoc(doc(db, 'catalog', type, 'items', id));
    const before = cur.exists() ? cur.data() : null;
    await deleteDoc(doc(db, 'catalog', type, 'items', id));
    await audit(
      'borrar_catalogo',
      'catalog',
      type + '/' + id,
      'Objeto borrado',
      JSON.stringify({ before }),
      'warn',
    );
    toast('Objeto eliminado');
    $('catId').value = '';
    loadCatalog();
  } catch (e) {
    toast(e.message, true);
  }
};
// Aplica un cambio a varios objetos, tengan o no documento en la nube todavía.
async function catPatchMany(type, ids, patchOf) {
  let n = 0;
  catalogBusy = true;
  try {
    for (const id of ids) {
      const r = catRows.find((x) => x.id === id) || {};
      await setDoc(
        doc(db, 'catalog', type, 'items', id),
        { type, id, name: r.name || id, ...patchOf(r), updatedAt: Date.now() },
        { merge: true },
      )
        .then(() => n++)
        .catch(() => null);
    }
  } finally {
    catalogBusy = false;
  }
  return n;
}
/* ---------- Exclusivos: qué hay, dónde está y habilitarlo de un toque ---------- */
let exType = 'skins';
// Precio que se propone según la rareza; el admin lo cambia antes de publicar.
const EX_PRICE = { rara: 900, épica: 1600, legendaria: 2800, mítica: 4500 };
wireSeg('exType', (k) => {
  exType = k || 'skins';
  renderExclusives();
});
$('exSearch').oninput = () => renderExclusives();
$('exState').onchange = () => renderExclusives();
function renderExclusives() {
  const grid = $('exGrid');
  const typing = grid.contains(document.activeElement) && document.activeElement.matches('.ex-price') ? document.activeElement : null;
  const draft = typing && { id: typing.dataset.exPrice, v: typing.value };
  const all = catalogRows(exType, Object.entries(catDocs[exType] || {}).map(([id, v]) => ({ ...v, id }))).filter((r) => r.special);
  const q = $('exSearch').value.trim().toLowerCase();
  const st = $('exState').value;
  const rows = all.filter(
    (r) =>
      (!q || r.name.toLowerCase().includes(q)) &&
      (!st || (st === 'sale' ? !r.exclusive : st === 'reserved' ? r.reserved : !r.reserved)),
  );
  $('exCount').textContent = `${all.length} en total · ${all.filter((r) => r.reserved).length} reservados · ${all.filter((r) => !r.exclusive).length} en la tienda`;
  const cell = (r) => {
    const sale = !r.exclusive;
    const act = sale
      ? `<button type="button" class="btn small danger" data-ex-off="${esc(r.id)}">Quitar de la tienda</button>`
      : `<input type="number" min="1" class="ex-price" data-ex-price="${esc(r.id)}" aria-label="Precio de ${esc(r.name)}" value="${num(r.price) || EX_PRICE[r.rarity] || 1500}"><button type="button" class="btn small" data-ex-on="${esc(r.id)}">🛒 Poner en la tienda</button>`;
    return `<div class="cat-item excl ex-item${sale ? ' on' : ''}">
      <span class="item-art">${artSlot(ART_TYPE[exType], r.id, 104, 70)}</span>
      <b>${esc(r.name)}</b>
      <small>${esc(r.rarity || 'exclusivo')} · ${esc(r.reserved ? 'reservado' : r.origin)}</small>
      <small class="ex-state">${sale ? '🟢 En la tienda · ' + num(r.price) + ' 🪙' : r.reserved ? '🔒 Oculto en la tienda' : '🎫 Solo en su pase o evento'}</small>
      ${act}
      <button type="button" class="btn small ghost" data-ex-edit="${esc(r.id)}">✏️ Editar</button></div>`;
  };
  grid.innerHTML = groupedItems(rows, cell) || '<span class="muted">Sin resultados</span>';
  const row = (id) => all.find((r) => r.id === id);
  grid.querySelectorAll('[data-ex-on]').forEach((b) => {
    b.onclick = () => {
      const price = Math.floor(num(grid.querySelector('[data-ex-price="' + CSS.escape(b.dataset.exOn) + '"]').value));
      if (!(price > 0)) return toast('Escribe un precio mayor que 0', true);
      setExclusiveSale(b, row(b.dataset.exOn), price);
    };
  });
  grid.querySelectorAll('[data-ex-off]').forEach((b) => (b.onclick = () => setExclusiveSale(b, row(b.dataset.exOff), 0)));
  grid.querySelectorAll('[data-ex-edit]').forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.exEdit;
      $('catType').value = exType;
      document.querySelector('.nav-btn[data-section="catalog"]').click();
      document.querySelector('#catKind [data-kind="excl"]').click(); // que se vea donde está
      await loadCatalog();
      const r = catRows.find((x) => x.id === id);
      if (!r) return;
      fillCatEditor(r);
      $('catEditor').scrollIntoView({ block: 'start' });
    };
  });
  if (draft) {
    const el = grid.querySelector('[data-ex-price="' + CSS.escape(draft.id) + '"]');
    if (el) {
      el.value = draft.v;
      el.focus();
    }
  }
}
// price > 0 lo pone a la venta; 0 lo retira. Quien ya lo tenga lo conserva.
async function setExclusiveSale(btn, r, price) {
  if (!r) return;
  btn.disabled = true;
  const type = exType;
  try {
    const before = (catDocs[type] || {})[r.id] || null;
    const patch = { type, id: r.id, name: r.name, excl: !price, updatedAt: Date.now() };
    if (price) Object.assign(patch, { price, enabled: true });
    await setDoc(doc(db, 'catalog', type, 'items', r.id), patch, { merge: true });
    await audit(
      'guardar_catalogo',
      'catalog',
      type + '/' + r.id,
      price ? `Puso en la tienda el exclusivo "${r.name}" por ${price}` : `Quitó de la tienda el exclusivo "${r.name}"`,
      JSON.stringify({ before, after: { ...(before || {}), ...patch } }),
    );
    toast(price ? `${r.name} ya está en la tienda` : `${r.name} ya no está en la tienda`);
  } catch (e) {
    btn.disabled = false;
    toast(e.message, true);
  }
}
async function catBulkEnable(enabled) {
  const type = $('catType').value;
  if (
    !(await confirmAsk(
      enabled ? 'Activar todo' : 'Desactivar todo',
      `Se ${enabled ? 'activarán' : 'desactivarán'} todos los objetos de "${type}".`,
    ))
  )
    return;
  try {
    const n = await catPatchMany(type, catRows.map((r) => r.id), () => ({ enabled }));
    await audit(
      enabled ? 'activar_catalogo' : 'desactivar_catalogo',
      'catalog',
      type,
      `${enabled ? 'Activó' : 'Desactivó'} ${n} objetos de "${type}"`,
    );
    toast(`${n} objetos ${enabled ? 'activados' : 'desactivados'}`);
    loadCatalog();
  } catch (e) {
    toast(e.message, true);
  }
}
$('catEnableAll').onclick = () => catBulkEnable(true);
$('catDisableAll').onclick = () => catBulkEnable(false);

// Selección múltiple: aplica solo a los objetos marcados (de la vista ya
// filtrada), no a todo el tipo. Así se puede, por ejemplo, subir el precio
// de solo los objetos "legendarios" que coincidan con la búsqueda.
async function catBulkSelected(action) {
  const type = $('catType').value;
  const ids = [...catSelected];
  if (!ids.length) {
    toast('No hay objetos seleccionados', true);
    return;
  }
  const label =
    { enable: 'activar', disable: 'desactivar', price: 'cambiar el precio de', excl: 'hacer exclusivos', sale: 'poner a la venta' }[action];
  if (action === 'excl' || action === 'sale') {
    if (!['skins', 'hats', 'effects', 'maps', 'tools'].includes(type)) {
      toast('Solo aves, sombreros, estelas, mapas y herramientas', true);
      return;
    }
    const free = action === 'sale' ? catRows.filter((r) => catSelected.has(r.id) && !(num(r.price) > 0)) : [];
    if (free.length) {
      toast('Ponles precio antes de venderlos: ' + free.map((r) => r.name).slice(0, 4).join(', '), true);
      return;
    }
  }
  if (
    !(await confirmAsk(
      'Selección múltiple',
      `Vas a ${label} ${ids.length} objeto(s) de "${type}".`,
    ))
  )
    return;
  let price = 0;
  if (action === 'price') {
    price = Math.max(0, num($('catBulkPrice').value));
    if (!price) {
      toast('Escribe un precio válido', true);
      return;
    }
  }
  try {
    const n = await catPatchMany(type, ids, () =>
      action === 'enable' ? { enabled: true } : action === 'disable' ? { enabled: false } : action === 'price' ? { price } : { excl: action === 'excl' },
    );
    await audit(
      'bulk_' + action + '_catalogo',
      'catalog',
      type,
      `Selección múltiple: ${label} ${n} objeto(s) de "${type}"`,
    );
    toast(`${n} objeto(s) actualizados`);
    loadCatalog();
  } catch (e) {
    toast(e.message, true);
  }
}
$('catBulkEnable').onclick = () => catBulkSelected('enable');
$('catBulkDisable').onclick = () => catBulkSelected('disable');
$('catBulkPriceApply').onclick = () => catBulkSelected('price');
$('catBulkExcl').onclick = () => catBulkSelected('excl');
$('catBulkSale').onclick = () => catBulkSelected('sale');

/* ==================================================================
   SANCIONES
   ================================================================== */
// Fecha de fin legible para el juego: al llegar, desbloquea la cuenta solo.
function banUntilTag(ms) {
  return ms ? ' (hasta ' + new Date(ms).toISOString().slice(0, 16) + 'Z)' : '';
}
// Quita del todo las suspensiones vencidas (la ficha y las reglas las ven).
async function liftExpiredBans(rows) {
  const val = (await get(ref(rtdb, 'bans'))).val() || {};
  for (const uid of Object.keys(val)) {
    const m = /\(hasta (\S+Z)\)$/.exec((val[uid] && val[uid].reason) || '');
    if (!val[uid] || !val[uid].active || !m || Date.parse(m[1]) > Date.now()) continue;
    await set(ref(rtdb, 'bans/' + uid), { uid, active: false, at: Date.now(), reason: 'Suspensión cumplida', by: me.uid });
    await updateDoc(doc(db, 'players', uid), { banned: deleteField(), bannedAt: deleteField() }).catch(() => null);
  }
}
async function loadSanctions() {
  liftExpiredBans().catch(() => null);
  try {
    const snap = await getDocs(collection(db, 'adminSanctions')).catch(() => ({
      docs: [],
    }));
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    rows.sort((a, b) => num(b.at) - num(a.at));
    const now = Date.now();
    $('sanctionsTable').querySelector('tbody').innerHTML =
      rows
        .map(
          (s) => `<tr>
      <td>${esc(s.name || s.uid || '—')}</td><td>${esc(s.type)}</td><td>${esc(s.reason || '')}</td>
      <td>${s.until ? fmt(s.until) : 'Indefinida'}</td>
      <td>${s.until && num(s.until) < now ? 'Caducada' : ''} <button class="btn small danger" data-san-del="${esc(s.id)}">Quitar</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="5" class="muted">Sin sanciones</td></tr>';
    $('sanctionsTable')
      .querySelectorAll('[data-san-del]')
      .forEach(
        (b) =>
          (b.onclick = async () => {
            if (!(await confirmAsk('Retirar sanción', 'Se elimina el registro de la sanción.')))
              return;
            await deleteDoc(doc(db, 'adminSanctions', b.dataset.sanDel));
            await audit('quitar_sancion', 'sanction', b.dataset.sanDel, 'Retiró una sanción');
            loadSanctions();
            loadDashboard();
          }),
      );
  } catch (e) {
    toast(e.message, true);
  }
}
$('sanAdd').onclick = async () => {
  const uid = $('sanUid').value.trim();
  const name = $('sanName').value.trim().slice(0, 16) || uid;
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  const payload = {
    uid,
    name,
    type: $('sanType').value,
    reason: $('sanReason').value.trim().slice(0, 160),
    until: $('sanUntil').value ? Math.max(0, new Date($('sanUntil').value).getTime() || 0) : 0,
    at: Date.now(),
    active: true,
    by: me.uid,
  };
  if (payload.until && payload.until <= Date.now()) {
    toast('La fecha de fin ya pasó', true);
    return;
  }
  try {
    await setDoc(doc(collection(db, 'adminSanctions')), payload);
    if (payload.type === 'aviso')
      await sendNotice(uid, '⚠️ Aviso del equipo', payload.reason || 'Respeta las normas del juego.', 'admin');
    if (payload.type === 'suspension') {
      await updateDoc(doc(db, 'players', uid), {
        banned: true,
        bannedAt: Date.now(),
        updatedAt: Date.now(),
      }).catch(() => null);
      await set(ref(rtdb, 'bans/' + uid), {
        uid,
        active: true,
        at: Date.now(),
        reason: (payload.reason || 'Suspensión') + banUntilTag(payload.until),
        by: me.uid,
      }).catch(() => null);
      await sendNotice(
        uid,
        'Cuenta sancionada',
        payload.reason || 'Tu cuenta ha sido suspendida.',
        'admin',
      );
    }
    await audit('sancion', 'player', uid, `${payload.type}: ${payload.reason}`, '', 'warn');
    toast('Sanción registrada');
    $('sanReason').value = '';
    loadSanctions();
    loadDashboard();
    loadPlayers($('playerSearch').value.trim());
  } catch (e) {
    toast(e.message, true);
  }
};
$('sanBanPlayer').onclick = async () => {
  const uid = $('sanUid').value.trim();
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  if (!(await confirmAsk('Banear jugador', 'Se bloqueará el acceso del jugador.'))) return;
  try {
    await set(ref(rtdb, 'bans/' + uid), {
      uid,
      active: true,
      at: Date.now(),
      reason: $('sanReason').value.trim().slice(0, 160) || 'Panel',
      by: me.uid,
    });
    await updateDoc(doc(db, 'players', uid), {
      banned: true,
      bannedAt: Date.now(),
      updatedAt: Date.now(),
    }).catch(() => null);
    await audit('ban', 'player', uid, 'Baneó a ' + ($('sanName').value.trim() || uid), '', 'warn');
    toast('Jugador baneado');
    loadDashboard();
    loadPlayers($('playerSearch').value.trim());
  } catch (e) {
    toast(e.message, true);
  }
};
$('sanUnbanPlayer').onclick = async () => {
  const uid = $('sanUid').value.trim();
  if (!uid) {
    toast('Escribe un UID', true);
    return;
  }
  try {
    await set(ref(rtdb, 'bans/' + uid), {
      uid,
      active: false,
      at: Date.now(),
      reason: 'Desbaneo',
      by: me.uid,
    });
    await updateDoc(doc(db, 'players', uid), {
      banned: deleteField(),
      bannedAt: deleteField(),
      updatedAt: Date.now(),
    }).catch(() => null);
    await audit('unban', 'player', uid, 'Desbaneó a ' + uid);
    toast('Jugador desbaneado');
    loadDashboard();
    loadPlayers($('playerSearch').value.trim());
  } catch (e) {
    toast(e.message, true);
  }
};

/* ==================================================================
   HERRAMIENTAS GLOBALES
   ================================================================== */
function download(name, text, mime) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime || 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

/* ====================================================================
   v3.19.0 · Centro de control, salas en vivo, Arena y mensajes masivos
   ==================================================================== */
let autoTimerCc = null;
let autoTimerMr = null;
function stopAutoTimers() {
  if (autoTimerCc) {
    clearInterval(autoTimerCc);
    autoTimerCc = null;
  }
  if (autoTimerMr) {
    clearInterval(autoTimerMr);
    autoTimerMr = null;
  }
}
function ago(ms) {
  const s = Math.max(0, Math.floor((Date.now() - num(ms)) / 1000));
  if (!ms) return '—';
  if (s < 60) return s + ' s';
  if (s < 3600) return Math.floor(s / 60) + ' min';
  if (s < 86400) return Math.floor(s / 3600) + ' h';
  return Math.floor(s / 86400) + ' d';
}
function roomCount(r) {
  return r && r.players && typeof r.players === 'object' ? Object.keys(r.players).length : 0;
}
const ROOM_STATE = { waiting: '⏳ En espera', playing: '🎮 Jugando', finished: '🏁 Terminada' };

/* ---------- Centro de control ---------- */
async function loadControl() {
  loadDailySummary();
  try {
    const [rooms, duels, pres, news, evs, cfg, logs] = await Promise.all([
      get(ref(rtdb, 'rooms')).catch(() => ({ val: () => null })),
      get(ref(rtdb, 'duels')).catch(() => ({ val: () => null })),
      get(ref(rtdb, 'presence')).catch(() => ({ val: () => null })),
      getDocs(collection(db, 'announcements')).catch(() => ({ docs: [] })),
      getDocs(collection(db, 'adminEvents')).catch(() => ({ docs: [] })),
      getDoc(doc(db, 'config', 'app')).catch(() => null),
      getDocs(query(collection(db, 'adminAudit'), orderBy('at', 'desc'), limit(8))).catch(() => ({
        docs: [],
      })),
    ]);
    const now = Date.now();
    const rv = rooms.val() || {};
    const rl = Object.keys(rv).map((k) => rv[k]);
    const pv = pres.val() || {};
    const online = Object.keys(pv).filter(
      (k) => pv[k] && pv[k].online === true && now - num(pv[k].lastSeen) < 120000,
    ).length;
    $('ccOnline').textContent = online;
    $('ccRooms').textContent = rl.filter((r) => r && r.state !== 'finished').length;
    $('ccArenas').textContent = rl.filter(
      (r) => r && r.kind === 'arena' && r.state === 'waiting' && roomCount(r) > 0,
    ).length;
    $('ccInRooms').textContent = rl.reduce((n, r) => n + (r && r.state !== 'finished' ? roomCount(r) : 0), 0);
    $('ccPlaying').textContent = rl.filter((r) => r && r.state === 'playing').length;
    $('ccDuels').textContent = Object.keys(duels.val() || {}).filter((k) => {
      const d = (duels.val() || {})[k];
      return d && d.state !== 'finished' && now - num(d.updatedAt || d.createdAt) < 20 * 60000;
    }).length;
    const nowMs = Date.now();
    $('ccNews').textContent = news.docs.filter((d) => {
      const n = d.data();
      return n.active !== false && (!n.expiresAt || num(n.expiresAt) > nowMs);
    }).length;
    $('ccEvents').textContent = evs.docs.filter((d) => evStatus({ id: d.id, ...d.data() }).k === 'live').length;
    const c = cfg && cfg.exists() ? cfg.data() : {};
    const f = c.features || {};
    document.querySelectorAll('#ccSwitches [data-cc]').forEach((el) => {
      const k = el.dataset.cc;
      el.checked = k.startsWith('f.')
        ? f[k.slice(2)] !== false
        : k === 'maintenance'
          ? c.maintenance === true
          : c[k] !== false;
    });
    $('ccAudit').querySelector('tbody').innerHTML =
      logs.docs
        .map((d) => {
          const a = d.data();
          return `<tr><td>${fmt(a.at)}</td><td>${esc(a.actorEmail || a.actorUid || '')}</td><td>${esc(a.summary || a.action || '')}</td></tr>`;
        })
        .join('') || '<tr><td colspan="3" class="muted">Sin acciones todavía</td></tr>';
    $('ccStamp').textContent = 'Actualizado ' + new Date().toLocaleTimeString();
    if ($('ccAuto').checked && !autoTimerCc)
      autoTimerCc = setInterval(() => {
        if (currentSection === 'control') loadControl();
        else stopAutoTimers();
      }, 10000);
  } catch (e) {
    toast('No se pudo cargar el centro de control: ' + e.message, true);
  }
}
$('ccRefresh').onclick = () => loadControl();
$('ccAuto').onchange = () => {
  stopAutoTimers();
  if ($('ccAuto').checked) loadControl();
};
document.querySelectorAll('#ccShortcuts [data-go]').forEach((b) => {
  b.onclick = () => {
    const nb = document.querySelector('.nav-btn[data-section="' + b.dataset.go + '"]');
    if (nb) nb.click();
  };
});
document.querySelectorAll('#ccSwitches [data-cc]').forEach((el) => {
  el.onchange = async () => {
    const k = el.dataset.cc;
    const val = el.checked;
    try {
      const patch = { updatedAt: Date.now() };
      if (k.startsWith('f.')) patch.features = { [k.slice(2)]: val };
      else patch[k] = val;
      await setDoc(doc(db, 'config', 'app'), patch, { merge: true });
      await audit('configuracion', 'config', 'app', 'Interruptor rápido: ' + k + ' = ' + val, '', k === 'maintenance' ? 'warn' : 'info');
      toast('Guardado: ' + k + ' ' + (val ? 'activado' : 'apagado'));
    } catch (e) {
      el.checked = !val;
      toast('No se pudo guardar: ' + e.message, true);
    }
  };
});

/* ---------- Salas en vivo ---------- */
let mrRooms = {};
async function loadMpRooms() {
  try {
    const [rs, ds] = await Promise.all([
      get(ref(rtdb, 'rooms')).catch(() => ({ val: () => null })),
      get(ref(rtdb, 'duels')).catch(() => ({ val: () => null })),
    ]);
    mrRooms = rs.val() || {};
    const duels = ds.val() || {};
    const ids = Object.keys(mrRooms).filter((k) => mrRooms[k]);
    ids.sort((a, b) => num(mrRooms[b].createdAt) - num(mrRooms[a].createdAt));
    const live = ids.filter((k) => mrRooms[k].state !== 'finished');
    $('mrTotal').textContent = live.length;
    $('mrArenas').textContent = ids.filter(
      (k) => mrRooms[k].kind === 'arena' && mrRooms[k].state === 'waiting' && roomCount(mrRooms[k]) > 0,
    ).length;
    $('mrPlayers').textContent = live.reduce((n, k) => n + roomCount(mrRooms[k]), 0);
    $('mrPlaying').textContent = ids.filter((k) => mrRooms[k].state === 'playing').length;
    $('mrCount').textContent = ids.length + (ids.length === 1 ? ' sala' : ' salas');
    $('mrTable').querySelector('tbody').innerHTML =
      ids
        .map((k) => {
          const r = mrRooms[k];
          const kind = r.kind === 'arena' ? '⚔️ Arena' : '👥 Sala de ' + num(r.max, 4);
          const plist = Object.keys(r.players || {})
            .map((u) => {
              const pl = r.players[u] || {};
              return `<span class="chip">${esc(pl.name || u.slice(0, 6))}${pl.alive === false ? ' 💀' : ''}<button class="btn small" data-kick="${esc(k)}|${esc(u)}" title="Expulsar">✖</button></span>`;
            })
            .join(' ');
          return `<tr>
        <td class="mono">${esc(k)}${r.closed ? ' 🛑' : ''}</td><td>${kind}${r.listed ? ' 🌐' : ''}</td>
        <td>${esc(r.hostName || '')}</td><td>${roomCount(r)}/${num(r.max, 4)}</td>
        <td>${ROOM_STATE[r.state] || esc(r.state || '')}</td><td>${ago(r.createdAt)}</td>
        <td><button class="btn small" data-mr-close="${esc(k)}">🛑 Cerrar</button>
        <button class="btn small danger" data-mr-del="${esc(k)}">🗑</button></td></tr>
        <tr><td colspan="7" class="muted">${plist || 'Sin jugadores'}</td></tr>`;
        })
        .join('') || '<tr><td colspan="7" class="muted">No hay salas ahora mismo.</td></tr>';
    const dids = Object.keys(duels).filter((k) => duels[k]);
    dids.sort((a, b) => num(duels[b].updatedAt || duels[b].createdAt) - num(duels[a].updatedAt || duels[a].createdAt));
    const dAct = dids.filter(
      (k) => duels[k].state !== 'finished' && Date.now() - num(duels[k].updatedAt || duels[k].createdAt) < 20 * 60000,
    );
    $('mrDuels').textContent = dAct.length;
    $('mrDuelCount').textContent = dids.length + ' en total';
    $('mrDuelTable').querySelector('tbody').innerHTML =
      dids
        .slice(0, 60)
        .map((k) => {
          const d = duels[k];
          return `<tr><td class="mono">${esc(k)}</td><td>${esc((d.host || {}).name || '')}</td>
        <td>${esc((d.guest || {}).name || '—')}</td><td>${ROOM_STATE[d.state] || esc(d.state || '')}</td>
        <td>${ago(d.updatedAt || d.createdAt)}</td>
        <td><button class="btn small danger" data-md-del="${esc(k)}">🗑</button></td></tr>`;
        })
        .join('') || '<tr><td colspan="6" class="muted">No hay duelos.</td></tr>';
    wireMpRooms();
    if ($('mrAuto').checked && !autoTimerMr)
      autoTimerMr = setInterval(() => {
        if (currentSection === 'mproom') loadMpRooms();
        else stopAutoTimers();
      }, 5000);
  } catch (e) {
    toast('No se pudieron leer las salas: ' + e.message, true);
  }
}
function wireMpRooms() {
  $('mrTable')
    .querySelectorAll('[data-mr-close]')
    .forEach(
      (b) =>
        (b.onclick = async () => {
          const id = b.dataset.mrClose;
          if (!(await confirmAsk('Cerrar sala ' + id, 'Los jugadores verán el aviso y la partida terminará.'))) return;
          try {
            await update(ref(rtdb, 'rooms/' + id), { closed: true, updatedAt: Date.now() });
            await audit('cerrar_sala', 'room', id, 'Cerró la sala ' + id, '', 'warn');
            toast('Sala cerrada');
            setTimeout(() => remove(ref(rtdb, 'rooms/' + id)).catch(() => null), 6000);
            setTimeout(loadMpRooms, 800);
          } catch (e) {
            toast(e.message, true);
          }
        }),
    );
  $('mrTable')
    .querySelectorAll('[data-mr-del]')
    .forEach(
      (b) =>
        (b.onclick = async () => {
          const id = b.dataset.mrDel;
          if (!(await confirmAsk('Borrar sala ' + id, 'Se elimina de la base de datos de inmediato.'))) return;
          try {
            await remove(ref(rtdb, 'rooms/' + id));
            await audit('borrar_sala', 'room', id, 'Borró la sala ' + id, '', 'warn');
            toast('Sala borrada');
            loadMpRooms();
          } catch (e) {
            toast(e.message, true);
          }
        }),
    );
  $('mrTable')
    .querySelectorAll('[data-kick]')
    .forEach(
      (b) =>
        (b.onclick = async () => {
          const [id, uid] = b.dataset.kick.split('|');
          if (!(await confirmAsk('Expulsar jugador', 'Saldrá de la sala ' + id + '.'))) return;
          try {
            await remove(ref(rtdb, 'rooms/' + id + '/players/' + uid));
            await audit('expulsar_sala', 'room', id, 'Expulsó a ' + uid + ' de la sala ' + id, '', 'warn');
            toast('Jugador expulsado');
            loadMpRooms();
          } catch (e) {
            toast(e.message, true);
          }
        }),
    );
  $('mrDuelTable')
    .querySelectorAll('[data-md-del]')
    .forEach(
      (b) =>
        (b.onclick = async () => {
          const id = b.dataset.mdDel;
          if (!(await confirmAsk('Borrar duelo ' + id, 'Se elimina de la base de datos.'))) return;
          try {
            await remove(ref(rtdb, 'duels/' + id));
            await audit('borrar_duelo', 'duel', id, 'Borró el duelo ' + id, '', 'warn');
            loadMpRooms();
          } catch (e) {
            toast(e.message, true);
          }
        }),
    );
}
$('mrRefresh').onclick = () => loadMpRooms();
$('mrAuto').onchange = () => {
  stopAutoTimers();
  if ($('mrAuto').checked) loadMpRooms();
};
async function sweepRooms(all) {
  const snap = await get(ref(rtdb, 'rooms'));
  const val = snap.val() || {};
  const now = Date.now();
  let n = 0;
  for (const id of Object.keys(val)) {
    const r = val[id];
    const empty = !r || roomCount(r) === 0;
    const old = r && now - num(r.updatedAt || r.createdAt) > 3600000;
    if (all || empty || old || (r && r.state === 'finished' && now - num(r.finishedAt || r.updatedAt) > 300000)) {
      await remove(ref(rtdb, 'rooms/' + id)).catch(() => null);
      n++;
    }
  }
  return n;
}
$('mrSweep').onclick = async () => {
  try {
    const n = await sweepRooms(false);
    await audit('limpiar_salas', 'rooms', 'all', 'Limpió ' + n + ' salas vacías o antiguas');
    toast('Salas limpiadas: ' + n);
    loadMpRooms();
  } catch (e) {
    toast(e.message, true);
  }
};
$('mrCloseAll').onclick = async () => {
  if (!(await confirmAsk('Cerrar TODAS las salas', 'Se echará a todos los jugadores de las salas de 3-4 y de la Arena.'))) return;
  try {
    const snap = await get(ref(rtdb, 'rooms'));
    const val = snap.val() || {};
    const ids = Object.keys(val);
    for (const id of ids) await update(ref(rtdb, 'rooms/' + id), { closed: true, updatedAt: Date.now() }).catch(() => null);
    await audit('cerrar_salas', 'rooms', 'all', 'Cerró todas las salas (' + ids.length + ')', '', 'warn');
    toast('Salas cerradas: ' + ids.length);
    setTimeout(() => sweepRooms(true).catch(() => null), 6000);
    setTimeout(loadMpRooms, 1000);
  } catch (e) {
    toast(e.message, true);
  }
};
$('toolsCleanRooms').onclick = async () => {
  if (!(await confirmAsk('Limpiar salas', 'Se borran las salas vacías, terminadas o con más de una hora.'))) return;
  try {
    const n = await sweepRooms(false);
    await audit('limpiar_salas', 'rooms', 'all', 'Limpió ' + n + ' salas');
    logTool('Salas eliminadas: ' + n);
    toast('Salas limpias: ' + n);
  } catch (e) {
    toast(e.message, true);
  }
};

/* ====================== Alertas automáticas (v1.6) ====================== */
async function computeAlerts() {
  const out = [];
  const now = Date.now();
  let errs = [];
  try {
    const snap = await get(ref(rtdb, 'clientErrors'));
    const v = snap.val() || {};
    errs = Object.keys(v).map((k) => ({ id: k, ...v[k] }));
  } catch (e) {
    /* sin permiso o sin datos */
  }
  const hour = errs.filter((e) => now - num(e.at) < 3600000);
  if (hour.length >= 10) out.push({ sev: 'high', ico: '🐞', t: 'Pico de errores en el juego', d: hour.length + ' errores en la última hora.', go: 'alerts' });
  else if (hour.length >= 4) out.push({ sev: 'mid', ico: '🐞', t: 'Errores en aumento', d: hour.length + ' errores en la última hora.', go: 'alerts' });
  const byMsg = {};
  hour.forEach((e) => (byMsg[e.msg] = (byMsg[e.msg] || 0) + 1));
  Object.keys(byMsg)
    .filter((m) => byMsg[m] >= 5)
    .forEach((m) => out.push({ sev: 'high', ico: '🔁', t: 'Mismo error repetido (' + byMsg[m] + '×)', d: m, go: 'alerts' }));
  let stuck = 0;
  try {
    const rs = (await get(ref(rtdb, 'rooms'))).val() || {};
    Object.keys(rs).forEach((id) => {
      const r = rs[id];
      if (!r) return;
      const idle = now - num(r.updatedAt || r.createdAt);
      if ((r.state === 'waiting' && idle > 1800000) || (r.state === 'playing' && idle > 300000) || roomCount(r) === 0) stuck++;
    });
  } catch (e) {
    /* nada */
  }
  if (stuck >= 5) out.push({ sev: 'high', ico: '🎮', t: 'Muchas salas colgadas', d: stuck + ' salas sin actividad. Límpialas desde Salas en vivo.', go: 'mproom' });
  else if (stuck >= 2) out.push({ sev: 'mid', ico: '🎮', t: 'Salas colgadas', d: stuck + ' salas sin actividad.', go: 'mproom' });
  let reps = [];
  try {
    const rv = (await get(ref(rtdb, 'reports'))).val() || {};
    reps = Object.keys(rv).map((k) => ({ id: k, ...rv[k] }));
  } catch (e) {
    /* nada */
  }
  const open = reps.filter((r) => r.status === 'open');
  const per = {};
  open.forEach((r) => {
    (per[r.target] = per[r.target] || { n: 0, name: r.targetName || r.target, reasons: {} }).n++;
    per[r.target].reasons[r.reason] = 1;
  });
  Object.keys(per)
    .filter((u) => per[u].n >= 3)
    .forEach((u) =>
      out.push({ sev: 'high', ico: '🕵️', t: 'Jugador sospechoso: ' + per[u].name, d: per[u].n + ' reportes abiertos (' + Object.keys(per[u].reasons).join(', ') + ').', go: 'reports' }),
    );
  let openSupport = 0;
  try {
    const sv = (await get(ref(rtdb, 'support'))).val() || {};
    Object.keys(sv).forEach((u) => Object.keys(sv[u] || {}).forEach((t) => sv[u][t] && sv[u][t].status === 'open' && openSupport++));
  } catch (e) {
    /* sin permiso o sin datos */
  }
  if (openSupport >= 5) out.push({ sev: 'mid', ico: '💬', t: 'Mensajes de soporte sin responder', d: openSupport + ' mensajes esperan respuesta.', go: 'support' });
  return { alerts: out, errs, openReports: open.length, openSupport };
}
function setBadge(id, n) {
  const b = $(id);
  if (!b) return;
  b.textContent = String(n);
  b.classList.toggle('hidden', !n);
}
async function refreshAlertBadges() {
  try {
    const r = await computeAlerts();
    setBadge('alertsBadge', r.alerts.length);
    setBadge('reportsBadge', r.openReports);
    setBadge('supportBadge', r.openSupport || 0);
    return r;
  } catch (e) {
    return null;
  }
}
async function loadAlerts() {
  $('alList').textContent = 'Revisando…';
  const r = await refreshAlertBadges();
  if (!r) {
    $('alList').textContent = 'No se pudo revisar (¿permisos?).';
    return;
  }
  $('alStamp').textContent = 'revisado ' + new Date().toLocaleTimeString('es');
  const box = $('alList');
  box.innerHTML = '';
  if (!r.alerts.length) box.textContent = '✅ Todo en orden: sin picos de errores, salas colgadas ni jugadores sospechosos.';
  r.alerts.forEach((a) => {
    const row = document.createElement('div');
    row.className = 'row wrap';
    row.style.cssText = 'justify-content:space-between;align-items:center;padding:10px;margin:6px 0;border-radius:10px;border-left:4px solid ' + (a.sev === 'high' ? '#ff5252' : '#ffb300') + ';background:rgba(255,255,255,.06)';
    const t = document.createElement('span');
    t.innerHTML = '<b>' + a.ico + ' ' + esc(a.t) + '</b><br><small>' + esc(a.d) + '</small>';
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = 'Ver';
    b.onclick = () => document.querySelector('.nav-btn[data-section="' + a.go + '"]').click();
    row.append(t, b);
    box.appendChild(row);
  });
  const eb = $('alErrors');
  const last = r.errs.sort((a, b) => num(b.at) - num(a.at)).slice(0, 25);
  eb.innerHTML = last.length
    ? last.map((e) => '<div style="padding:4px 0;border-top:1px solid rgba(255,255,255,.08)"><small>' + ago(e.at) + ' · v' + esc(e.v || '?') + ' · ' + esc(e.src || '') + '</small><br>' + esc(e.msg) + '</div>').join('')
    : 'Sin errores registrados.';
}
$('alRefresh').onclick = loadAlerts;
$('alClearErr').onclick = async () => {
  if (!(await confirmAsk('Limpiar errores', 'Se borran todos los errores registrados por el juego.'))) return;
  try {
    await remove(ref(rtdb, 'clientErrors'));
    await audit('limpiar_errores', 'clientErrors', 'all', 'Limpió el registro de errores');
    toast('Errores borrados');
    loadAlerts();
  } catch (e) {
    toast(e.message, true);
  }
};
setInterval(() => {
  if (me && role) refreshAlertBadges();
}, 60000);

/* ====================== Reportes de jugadores ====================== */
const RP_REASON = { trampas: '🎮 Trampas', insultos: '🤬 Insultos', abandona: '🚪 Abandona', otro: '❓ Otro' };
async function loadReports() {
  const box = $('rpList');
  box.textContent = 'Cargando…';
  try {
    const v = (await get(ref(rtdb, 'reports'))).val() || {};
    let list = Object.keys(v).map((k) => ({ id: k, ...v[k] }));
    const all = $('rpAll').checked;
    const openN = list.filter((r) => r.status === 'open').length;
    setBadge('reportsBadge', openN);
    if (!all) list = list.filter((r) => r.status === 'open');
    list.sort((a, b) => num(b.at) - num(a.at));
    if (!list.length) {
      box.textContent = all ? 'No hay reportes.' : '✅ No hay reportes abiertos.';
      return;
    }
    const count = {};
    list.forEach((r) => (count[r.target] = (count[r.target] || 0) + 1));
    box.innerHTML = '';
    list.forEach((r) => {
      const row = document.createElement('div');
      row.className = 'row wrap';
      row.style.cssText = 'justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid rgba(255,255,255,.1)';
      const st = r.status === 'open' ? '🟠 Abierto' : r.status === 'resolved' ? '🟢 Resuelto' : '⚪ Descartado';
      const t = document.createElement('span');
      t.innerHTML = '<b>' + esc(r.targetName || '?') + '</b> <small>(' + esc(r.target) + ')</small> · ' + (RP_REASON[r.reason] || r.reason) + (count[r.target] > 1 ? ' · <b>' + count[r.target] + ' reportes</b>' : '') + '<br><small>' + st + ' · de ' + esc(r.fromName || '?') + ' · hace ' + ago(r.at) + (r.note ? ' · «' + esc(r.note) + '»' : '') + '</small>';
      const act = document.createElement('span');
      act.className = 'row wrap';
      const mk = (label, cls, fn) => {
        const b = document.createElement('button');
        b.className = 'btn ' + cls;
        b.textContent = label;
        b.onclick = fn;
        act.appendChild(b);
      };
      mk('👤 Ver jugador', '', () => {
        document.querySelector('.nav-btn[data-section="players"]').click();
        $('playerSearch').value = r.target;
        loadPlayers(r.target);
      });
      if (r.status === 'open') {
        mk('✅ Resolver', 'primary', () => resolveReport(r, 'resolved'));
        mk('✖ Descartar', '', () => resolveReport(r, 'dismissed'));
      } else mk('🗑️ Borrar', 'danger', async () => { await remove(ref(rtdb, 'reports/' + r.id)); loadReports(); });
      row.append(t, act);
      box.appendChild(row);
    });
  } catch (e) {
    box.textContent = 'No se pudo cargar: ' + e.message;
  }
}
async function resolveReport(r, status) {
  try {
    await update(ref(rtdb, 'reports/' + r.id), { status, resolvedBy: me ? me.uid : '', resolvedAt: Date.now() });
    await audit('reporte', 'reports', r.id, (status === 'resolved' ? 'Resolvió' : 'Descartó') + ' un reporte contra ' + (r.targetName || r.target), r.reason);
    toast(status === 'resolved' ? 'Reporte resuelto' : 'Reporte descartado');
    loadReports();
  } catch (e) {
    toast(e.message, true);
  }
}
$('rpRefresh').onclick = loadReports;
$('rpAll').onchange = loadReports;

/* ====================== Centro de soporte (v1.8) ====================== */
const SP_KIND = { sugerencia: '💡 Sugerencia', problema: '🐞 Problema', otro: '❓ Otro' };
async function loadSupport() {
  const box = $('spList');
  box.textContent = 'Cargando…';
  try {
    const v = (await get(ref(rtdb, 'support'))).val() || {};
    let list = [];
    Object.keys(v).forEach((u) => Object.keys(v[u] || {}).forEach((t) => list.push({ uid: u, tid: t, ...v[u][t] })));
    const openN = list.filter((x) => x.status === 'open').length;
    setBadge('supportBadge', openN);
    if (!$('spAll').checked) list = list.filter((x) => x.status === 'open');
    list.sort((a, b) => num(b.at) - num(a.at));
    if (!list.length) {
      box.textContent = $('spAll').checked ? 'No hay mensajes.' : '✅ No hay mensajes sin responder.';
      return;
    }
    box.innerHTML = '';
    list.forEach((m) => {
      const row = document.createElement('div');
      row.style.cssText = 'padding:10px 0;border-top:1px solid rgba(255,255,255,.1)';
      const st = m.status === 'open' ? '🟠 Sin responder' : m.status === 'answered' ? '🟢 Respondido' : '⚪ Cerrado';
      const head = document.createElement('div');
      head.innerHTML = '<b>' + esc(m.fromName || '?') + '</b> · ' + (SP_KIND[m.kind] || m.kind) + ' <small>· ' + st + ' · hace ' + ago(m.at) + (m.v ? ' · v' + esc(m.v) : '') + '</small>';
      const txt = document.createElement('div');
      txt.style.cssText = 'margin:4px 0;white-space:pre-wrap';
      txt.textContent = m.text;
      row.append(head, txt);
      if (m.reply) {
        const rp = document.createElement('div');
        rp.className = 'muted';
        rp.textContent = '↪ Tu respuesta: ' + m.reply;
        row.appendChild(rp);
      }
      const ta = document.createElement('textarea');
      ta.maxLength = 300;
      ta.rows = 2;
      ta.placeholder = 'Escribe la respuesta (máx. 300 letras)';
      ta.style.cssText = 'width:100%;margin:6px 0';
      if (m.status === 'open') row.appendChild(ta);
      const act = document.createElement('div');
      act.className = 'row wrap';
      const mk = (label, cls, fn) => {
        const b = document.createElement('button');
        b.className = 'btn ' + cls;
        b.textContent = label;
        b.onclick = fn;
        act.appendChild(b);
      };
      if (m.status === 'open')
        mk('📨 Responder', 'primary', () => answerSupport(m, ta.value.trim(), 'answered'));
      if (m.status === 'open') mk('✖ Cerrar sin responder', '', () => answerSupport(m, '', 'closed'));
      mk('👤 Ver jugador', '', () => {
        document.querySelector('.nav-btn[data-section="players"]').click();
        $('playerSearch').value = m.uid;
        loadPlayers(m.uid);
      });
      if (m.status !== 'open')
        mk('🗑️ Borrar', 'danger', async () => {
          await remove(ref(rtdb, 'support/' + m.uid + '/' + m.tid));
          loadSupport();
        });
      row.appendChild(act);
      box.appendChild(row);
    });
  } catch (e) {
    box.textContent = 'No se pudo cargar: ' + e.message;
  }
}
async function answerSupport(m, reply, status) {
  if (status === 'answered' && reply.length < 2) return toast('Escribe una respuesta', true);
  try {
    const upd = { status };
    if (status === 'answered') upd.reply = reply.slice(0, 300);
    await update(ref(rtdb, 'support/' + m.uid + '/' + m.tid), upd);
    await audit('soporte', 'support', m.tid, (status === 'answered' ? 'Respondió' : 'Cerró') + ' un mensaje de ' + (m.fromName || m.uid), reply.slice(0, 80));
    toast(status === 'answered' ? 'Respuesta enviada' : 'Mensaje cerrado');
    loadSupport();
  } catch (e) {
    toast(e.message, true);
  }
}
$('spRefresh').onclick = loadSupport;
$('spAll').onchange = loadSupport;

/* ====================== Resumen del día (v1.8) ====================== */
async function loadDailySummary() {
  const kp = $('dsKpis');
  if (!kp) return;
  try {
    const now = Date.now();
    const DAY = 86400000;
    const [pl, errSnap, repSnap, supSnap, audSnap] = await Promise.all([
      getDocs(collection(db, 'players')).catch(() => ({ size: 0, forEach() {} })),
      get(ref(rtdb, 'clientErrors')).catch(() => null),
      get(ref(rtdb, 'reports')).catch(() => null),
      get(ref(rtdb, 'support')).catch(() => null),
      getDocs(query(collection(db, 'adminAudit'), orderBy('at', 'desc'), limit(150))).catch(() => ({ docs: [] })),
    ]);
    let act24 = 0, nuevos = 0;
    pl.forEach((d) => {
      const p = d.data() || {};
      const age = now - toMillis(p.updatedAt);
      if (age >= 0 && age <= DAY) act24++;
      const c = p.createdAt ? toMillis(p.createdAt) : 0;
      if (c && now - c <= DAY) nuevos++;
    });
    const errs = Object.values((errSnap && errSnap.val()) || {}).filter((e) => now - num(e.at) < DAY).length;
    const reps = Object.values((repSnap && repSnap.val()) || {}).filter((r) => r.status === 'open').length;
    let sup = 0;
    const sv = (supSnap && supSnap.val()) || {};
    Object.keys(sv).forEach((u) => Object.keys(sv[u] || {}).forEach((t) => sv[u][t] && sv[u][t].status === 'open' && sup++));
    const acts = audSnap.docs.filter((d) => now - toMillis(d.data().at) < DAY).length;
    const cur = { act24, nuevos, errs, reps, sup, acts, total: pl.size };
    let prev = null;
    try {
      const old = JSON.parse(localStorage.getItem('pvDaily') || 'null');
      const today = new Date().toDateString();
      if (old && old.day !== today) prev = old.v;
      else if (old && old.prev) prev = old.prev;
      localStorage.setItem('pvDaily', JSON.stringify({ day: today, v: cur, prev }));
    } catch (e) {
      /* sin almacenamiento */
    }
    const delta = (k) => {
      if (!prev || prev[k] == null) return '';
      const d = cur[k] - prev[k];
      return d ? ' <small style="color:' + (d > 0 ? '#69f0ae' : '#ff8a80') + '">' + (d > 0 ? '▲' : '▼') + Math.abs(d) + '</small>' : '';
    };
    const kpi = [
      ['Jugadores activos (24 h)', 'act24'], ['Jugadores nuevos (24 h)', 'nuevos'], ['Errores del juego (24 h)', 'errs'],
      ['Reportes abiertos', 'reps'], ['Mensajes de soporte', 'sup'], ['Acciones del equipo (24 h)', 'acts'],
    ];
    kp.innerHTML = kpi.map((k) => '<div class="stat"><span>' + k[0] + '</span><b>' + cur[k[1]] + delta(k[1]) + '</b></div>').join('');
    const notes = [];
    if (cur.sup) notes.push('💬 ' + cur.sup + ' mensaje(s) esperan respuesta.');
    if (cur.reps) notes.push('🚩 ' + cur.reps + ' reporte(s) por revisar.');
    if (cur.errs >= 10) notes.push('🐞 Muchos errores hoy: revisa Alertas.');
    $('dsNotes').textContent = notes.length ? notes.join(' ') : '✅ Todo en orden. Nada pendiente.';
    $('dsStamp').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es');
  } catch (e) {
    $('dsNotes').textContent = 'No se pudo calcular el resumen: ' + e.message;
  }
}

/* ====================== Plantillas ====================== */
const TPL_MSGS = [
  { n: '🎉 Evento de fin de semana', type: 'event', title: '¡Fin de semana de monedas dobles!', body: 'Este fin de semana todas las monedas valen el doble. ¡Entra a volar!' },
  { n: '🛠️ Mantenimiento programado', type: 'admin', title: 'Mantenimiento breve', body: 'Haremos mejoras en el juego. Puede haber interrupciones cortas. ¡Gracias por la paciencia!' },
  { n: '🆕 Nueva versión', type: 'info', title: '¡Nueva actualización disponible!', body: 'Actualiza Pío Vuelo para disfrutar de las novedades y correcciones.' },
  { n: '🎄 Evento de temporada', type: 'event', title: '¡Llegó el evento de temporada!', body: 'Aves, piezas del nido y premios por tiempo limitado. Míralo en Eventos.' },
  { n: '🎁 Regalo para todos', type: 'info', title: '¡Tienes un regalo!', body: 'Gracias por jugar. Revisa tu bandeja de recompensas.' },
  { n: '👋 Te extrañamos', type: 'info', title: 'Vuelve a volar', body: 'Hay novedades esperándote: nuevas aves, mapas y eventos.' },
];
function tplCustom() {
  try {
    return JSON.parse(localStorage.getItem('pvTpl') || '{"msgs":[],"evs":[]}');
  } catch (e) {
    return { msgs: [], evs: [] };
  }
}
function tplStore(c) {
  try {
    localStorage.setItem('pvTpl', JSON.stringify(c));
  } catch (e) {
    toast('No se pudo guardar la plantilla', true);
  }
}
function loadTemplates() {
  const c = tplCustom();
  const paint = (boxId, builtin, custom, kind) => {
    const box = $(boxId);
    box.innerHTML = '';
    builtin.concat(custom).forEach((t, i) => {
      const isCustom = i >= builtin.length;
      const row = document.createElement('div');
      row.className = 'row wrap';
      row.style.cssText = 'justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid rgba(255,255,255,.1)';
      const sp = document.createElement('span');
      sp.innerHTML = '<b>' + esc(t.n) + '</b>' + (isCustom ? ' <small>(tuya)</small>' : '') + '<br><small>' + esc(kind === 'msgs' ? t.title + ' — ' + t.body : t.desc) + '</small>';
      const act = document.createElement('span');
      act.className = 'row wrap';
      const use = document.createElement('button');
      use.className = 'btn primary';
      use.textContent = 'Usar';
      use.onclick = () => {
        if (kind === 'msgs') return useMsgTpl(t);
        document.querySelector('.nav-btn[data-section="events"]').click();
        useEvTpl(t);
      };
      act.appendChild(use);
      if (isCustom) {
        const del = document.createElement('button');
        del.className = 'btn danger';
        del.textContent = '🗑️';
        del.onclick = () => {
          const cc = tplCustom();
          cc[kind].splice(i - builtin.length, 1);
          tplStore(cc);
          loadTemplates();
        };
        act.appendChild(del);
      }
      row.append(sp, act);
      box.appendChild(row);
    });
  };
  paint('tplMsgs', TPL_MSGS, c.msgs || [], 'msgs');
  paint('tplEvs', EVENT_TEMPLATES, c.evs || [], 'evs');
}
function useMsgTpl(t) {
  document.querySelector('.nav-btn[data-section="bcast"]').click();
  $('bcTitle').value = t.title;
  $('bcBody').value = t.body;
  if ([...$('bcType').options].some((o) => o.value === t.type)) $('bcType').value = t.type;
  $('bcTitle').dispatchEvent(new Event('input'));
  toast('Plantilla cargada: revisa y envía');
}
$('tplSaveMsg').onclick = () => {
  const title = $('bcTitle').value.trim();
  const body = $('bcBody').value.trim();
  if (!title || !body) return toast('Rellena título y mensaje en "Mensajes masivos" primero', true);
  const c = tplCustom();
  c.msgs = (c.msgs || []).concat([{ n: '⭐ ' + title.slice(0, 30), type: $('bcType').value, title, body }]).slice(-20);
  tplStore(c);
  loadTemplates();
  toast('Plantilla guardada');
};
$('tplSaveEv').onclick = () => {
  const p = evFromForm();
  if (!p.name) return toast('Abre un evento en "Eventos" (nuevo o con Editar) y vuelve aquí', true);
  // Se guarda entero menos las fechas: al usarla dura los mismos días desde hoy.
  const days = p.end ? Math.max(1, Math.round((p.end - (p.start || Date.now())) / DAY_MS)) : 7;
  const c = tplCustom();
  c.evs = (c.evs || []).concat([{ ...p, n: '⭐ ' + p.name.slice(0, 30), days, start: 0, end: 0 }]).slice(-20);
  tplStore(c);
  loadTemplates();
  toast('Plantilla guardada');
};

/* ====================== Ranking de ventas ====================== */
const SALE_TYPES = ['skins', 'hats', 'effects', 'maps', 'tools', 'eggs', 'decor'];
const ART_TYPE = { skins: 'skin', hats: 'hat', effects: 'fx', maps: 'map', tools: 'tool', decor: 'decor', eggs: 'egg' };
function isExclusiveItem(type, id) {
  const d = artDef(ART_TYPE[type], id);
  return !!(d && (d.exclusive || d.theme));
}
async function loadSales() {
  $('slTop').textContent = 'Cargando…';
  $('slLow').textContent = 'Cargando…';
  try {
    const items = [];
    await Promise.all(
      SALE_TYPES.map(async (type) => {
        const snap = await getDocs(collection(db, 'catalog', type, 'items')).catch(() => ({ docs: [] }));
        snap.docs.forEach((d) => {
          const v = d.data() || {};
          items.push({ type, id: d.id, name: v.name || v.id || d.id, price: num(v.price), purchases: num(v.purchases), revenue: num(v.revenue), enabled: v.enabled !== false, exclusive: isExclusiveItem(type, d.id) });
        });
      }),
    );
    const sellable = items.filter((i) => i.enabled && i.price > 0 && !i.exclusive);
    const top = items.filter((i) => i.purchases > 0).sort((a, b) => b.purchases - a.purchases).slice(0, 10);
    const low = sellable.sort((a, b) => a.purchases - b.purchases || b.price - a.price).slice(0, 10);
    const paint = (box, list, isLow) => {
      box.innerHTML = '';
      if (!list.length) {
        box.textContent = 'Aún no hay datos de compras. Se llenan cuando los jugadores compran.';
        return;
      }
      list.forEach((i, n) => {
        const row = document.createElement('div');
        row.className = 'row wrap';
        row.style.cssText = 'justify-content:space-between;align-items:center;padding:8px 0;border-top:1px solid rgba(255,255,255,.1)';
        const sp = document.createElement('span');
        sp.innerHTML = '<b>' + (n + 1) + '. ' + esc(i.name) + '</b> <small>(' + i.type + ')</small><br><small>' + i.purchases + ' compras · ' + i.price + ' 🪙 · ingresos ' + i.revenue.toLocaleString('es') + (i.enabled ? '' : ' · retirado') + '</small>';
        row.appendChild(sp);
        if (isLow) {
          const act = document.createElement('span');
          act.className = 'row wrap';
          const cut = document.createElement('button');
          cut.className = 'btn';
          cut.textContent = '−20%';
          cut.onclick = () => saleChange(i, { price: Math.max(1, Math.round(i.price * 0.8)) }, 'Rebajó 20% ' + i.name);
          const off = document.createElement('button');
          off.className = 'btn danger';
          off.textContent = 'Retirar';
          off.onclick = () => saleChange(i, { enabled: false }, 'Retiró de la tienda ' + i.name);
          act.append(cut, off);
          row.appendChild(act);
        }
        box.appendChild(row);
      });
    };
    paint($('slTop'), top, false);
    paint($('slLow'), low, true);
  } catch (e) {
    $('slTop').textContent = 'No se pudo cargar: ' + e.message;
  }
}
async function saleChange(i, patch, msg) {
  if (!(await confirmAsk('Confirmar', msg + '. Se aplica enseguida en el juego.'))) return;
  try {
    await setDoc(doc(db, 'catalog', i.type, 'items', i.id), { ...patch, updatedAt: Date.now() }, { merge: true });
    await audit('guardar_catalogo', 'catalog', i.type + '/' + i.id, msg, JSON.stringify(patch));
    toast('Hecho: ' + msg);
    loadSales();
  } catch (e) {
    toast(e.message, true);
  }
}
$('slRefresh').onclick = loadSales;

/* ====================== Permisos finos (v1.6) ======================
   Se guardan en config/adminPerms { perms: { uid: [permisos] } }. Si un admin no
   tiene lista propia se usa la de su rol. Se aplican en este panel (oculta
   secciones y bloquea acciones) Y en las reglas de Firestore (hasPerm): un admin
   con lista solo puede escribir lo que su lista permita. Solo el superadmin
   edita config/adminPerms. */
const PERMS = [
  ['reports', '🚩 Ver y resolver reportes, alertas y salas'],
  ['players_ban', '⛔ Banear y sancionar jugadores'],
  ['players_edit', '✏️ Editar jugadores (monedas, nivel, ítems)'],
  ['broadcast', '📣 Mensajes masivos, novedades y plantillas'],
  ['events', '🎪 Eventos, torneos, temporadas, desafíos y calendario'],
  ['economy', '💰 Catálogo, precios, cupones y ventas'],
  ['config', '🎛️ Interfaz, mantenimiento y modos online'],
  ['danger', '🧰 Herramientas y borrados masivos'],
];
const ROLE_PERMS = {
  support: ['reports', 'players_ban'],
  admin: PERMS.map((p) => p[0]),
  superadmin: PERMS.map((p) => p[0]),
};
const SECTION_PERM = {
  alerts: 'reports', reports: 'reports', support: 'reports', mproom: 'reports', sanctions: 'players_ban',
  bcast: 'broadcast', news: 'broadcast', templates: 'broadcast',
  events: 'events', tourneys: 'events', seasons: 'events', calendar: 'events', challenges: 'events',
  economy: 'economy', coupons: 'economy', catalog: 'economy', exclusives: 'economy', sales: 'economy',
  maint: 'config', uicfg: 'config', mpcfg: 'config', config: 'config', tools: 'danger',
};
let myPerms = ROLE_PERMS.support;
let permsDoc = {};
function can(p) {
  return role === 'superadmin' || myPerms.includes(p);
}
function sectionAllowed(sec) {
  const p = SECTION_PERM[sec];
  return !p || can(p);
}
async function loadMyPerms() {
  try {
    const snap = await getDoc(doc(db, 'config', 'adminPerms'));
    permsDoc = (snap.exists() && snap.data().perms) || {};
  } catch (e) {
    permsDoc = {};
  }
  const own = permsDoc[me.uid];
  myPerms = Array.isArray(own) ? own : ROLE_PERMS[role] || ROLE_PERMS.support;
  document.querySelectorAll('.nav-btn[data-section]').forEach((b) => {
    b.style.display = sectionAllowed(b.dataset.section) ? '' : 'none';
  });
}
const GUARDS = {
  playerSave: 'players_edit', playerDelete: 'players_edit', progGrant: 'players_edit', progUnlockAll: 'players_edit',
  progMaxTools: 'players_edit', progPassAll: 'players_edit', progResetAll: 'players_edit', itemGrantSend: 'players_edit',
  playerBan: 'players_ban', sanAdd: 'players_ban', sanBanPlayer: 'players_ban', sanUnbanPlayer: 'players_ban',
  bcSend: 'broadcast', globalSend: 'broadcast', batchSend: 'broadcast', nwSave: 'broadcast', nwDelete: 'broadcast',
  evSave: 'events', toSave: 'events', seSave: 'events', chSave: 'events', chGenerate: 'events',
  cpSave: 'economy', catSave: 'economy', catDelete: 'economy', rewardSend: 'economy',
  uiSave: 'config', cfgSave: 'config', mpSave: 'config', bannerSave: 'config',
};
function installGuards() {
  Object.keys(GUARDS).forEach((id) => {
    const el = $(id);
    if (!el || !el.onclick) return;
    const f = el.onclick;
    el.onclick = function (e) {
      if (!can(GUARDS[id])) {
        toast('Tu rol no tiene permiso para esta acción', true);
        return;
      }
      return f.call(this, e);
    };
  });
}
async function paintPerms() {
  const card = $('pmAdmin') && $('pmAdmin').closest('.card');
  if (!card) return;
  card.classList.toggle('hidden', role !== 'superadmin');
  if (role !== 'superadmin') return;
  const snap = await getDocs(collection(db, 'admins')).catch(() => ({ docs: [] }));
  const sel = $('pmAdmin');
  const keep = sel.value;
  sel.innerHTML = snap.docs.map((d) => `<option value="${esc(d.id)}">${esc(d.data().email || d.id)} · ${esc(d.data().role)}</option>`).join('');
  if (keep) sel.value = keep;
  const draw = () => {
    const uid = sel.value;
    const r = (snap.docs.find((d) => d.id === uid) || { data: () => ({}) }).data().role || 'support';
    const cur = Array.isArray(permsDoc[uid]) ? permsDoc[uid] : ROLE_PERMS[r] || [];
    $('pmChecks').innerHTML = PERMS.map((p) => `<label class="check"><input type="checkbox" data-pm="${p[0]}" ${cur.includes(p[0]) || r === 'superadmin' ? 'checked' : ''} ${r === 'superadmin' ? 'disabled' : ''}/> ${esc(p[1])}</label>`).join('');
  };
  sel.onchange = draw;
  draw();
}
$('pmSave').onclick = async () => {
  if (role !== 'superadmin') return toast('Solo un superadmin puede cambiar permisos', true);
  const uid = $('pmAdmin').value;
  if (!uid) return;
  const list = [...document.querySelectorAll('#pmChecks input[data-pm]')].filter((i) => i.checked).map((i) => i.dataset.pm);
  permsDoc[uid] = list;
  try {
    await setDoc(doc(db, 'config', 'adminPerms'), { perms: permsDoc, updatedAt: Date.now() }, { merge: true });
    await audit('permisos', 'admin', uid, 'Cambió permisos: ' + (list.join(', ') || 'ninguno'));
    toast('Permisos guardados');
  } catch (e) {
    toast(e.message, true);
  }
};
$('pmReset').onclick = async () => {
  if (role !== 'superadmin') return;
  const uid = $('pmAdmin').value;
  delete permsDoc[uid];
  try {
    await setDoc(doc(db, 'config', 'adminPerms'), { perms: permsDoc, updatedAt: Date.now() });
    await audit('permisos', 'admin', uid, 'Restableció permisos según su rol');
    toast('Restablecido');
    paintPerms();
  } catch (e) {
    toast(e.message, true);
  }
};

/* ====================== Ficha completa del jugador ====================== */
$('playerFileBtn').onclick = async () => {
  const p = currentPlayer;
  if (!p) return;
  const box = $('playerFile');
  box.classList.remove('hidden');
  box.innerHTML = '<p class="muted">Cargando ficha…</p>';
  const uid = p.uid;
  const [acc, sanSnap, audSnap, ban, pres, repSnap] = await Promise.all([
    getDoc(doc(db, 'accounts', uid)).catch(() => null),
    getDocs(query(collection(db, 'adminSanctions'), where('uid', '==', uid))).catch(() => ({ docs: [] })),
    getDocs(query(collection(db, 'adminAudit'), where('targetId', '==', uid))).catch(() => ({ docs: [] })),
    get(ref(rtdb, 'bans/' + uid)).catch(() => null),
    get(ref(rtdb, 'presence/' + uid)).catch(() => null),
    get(ref(rtdb, 'reports')).catch(() => null),
  ]);
  let save = {};
  try {
    save = JSON.parse((acc && acc.exists() && acc.data().save) || '{}') || {};
  } catch (e) {
    /* copia dañada: se muestra la ficha sin movimientos */
  }
  const hist = Array.isArray(save.history) ? save.history : [];
  const reps = Object.values((repSnap && repSnap.val()) || {});
  const against = reps.filter((r) => r.target === uid);
  const byHim = reps.filter((r) => r.from === uid);
  const sans = sanSnap.docs.map((d) => d.data()).sort((a, b) => num(b.at) - num(a.at));
  const auds = audSnap.docs.map((d) => d.data()).sort((a, b) => num(b.at) - num(a.at)).slice(0, 12);
  const st = save.stats || {};
  const albumFound = Object.keys((save.album && save.album.found) || {});
  const albumTxt = albumFound.length + ' hallazgos (' + albumFound.filter((k) => k.startsWith('m_')).length + ' mapas · ' + albumFound.filter((k) => k.startsWith('b_')).length + ' aves)';
  const banned = !!(ban && ban.val() && ban.val().active === true);
  const online = pres && pres.val();
  const li = (arr, f, empty) => (arr.length ? '<ul style="margin:6px 0;padding-left:18px">' + arr.map((x) => '<li>' + f(x) + '</li>').join('') + '</ul>' : '<div class="muted">' + empty + '</div>');
  box.innerHTML = `
    <div class="card" style="background:rgba(255,255,255,.05)">
      <h4>📇 ${esc(p.name || 'Jugador')} <small class="mono">${esc(uid)}</small></h4>
      <p>${banned ? '⛔ <b>Baneado</b>' : '✅ Sin baneo'} · ${online ? '🟢 conectado' : '⚪ desconectado'} · Nv. ${num(p.level, 1)} · récord ${num(p.best)} · ${num(p.flights)} vuelos · ${num(p.coins)} 🪙<br>
      <small>Última actualización: ${p.updatedAt ? fmt(num(p.updatedAt)) : '—'} · Duelos ganados: ${num(st.duelWins)} · Online: ${num(st.mpWins)}/${num(st.mpMatches)} · Gastado: ${num(st.spent)} 🪙<br>📖 Álbum: ${esc(albumTxt)}${save.clan && save.clan.coins ? ' · 🛡️ Clan: ' + num(save.clan.coins) + ' 🪙 esta semana' : ''}</small></p>
      <h4>🛒 Últimos movimientos (guardado en la nube)</h4>
      ${li(hist.slice(0, 10), (h) => esc(h.k || '') + ' · ' + esc(h.n || '') + (h.d ? ' (' + esc(h.d) + ')' : '') + ' · ' + ago(h.t) + ' atrás', 'Sin historial.')}
      <h4>🚩 Reportes recibidos (${against.length}) y enviados (${byHim.length})</h4>
      ${li(against, (r) => esc(r.reason) + ' · de ' + esc(r.fromName || '?') + ' · ' + esc(r.status) + ' · ' + ago(r.at) + ' atrás' + (r.note ? ' · «' + esc(r.note) + '»' : ''), 'Sin reportes contra este jugador.')}
      <h4>⚖️ Sanciones</h4>
      ${li(sans, (x) => esc(x.type) + ' · ' + esc(x.reason || '') + ' · ' + (x.until ? 'hasta ' + fmt(num(x.until)) : 'indefinida'), 'Sin sanciones.')}
      <h4>🛡️ Acciones del equipo sobre este jugador</h4>
      ${li(auds, (a) => esc(a.summary) + ' <small>(' + esc(a.actorEmail || a.actorRole) + ' · ' + ago(a.at) + ' atrás)</small>', 'Sin acciones registradas.')}
      <div class="row wrap"><button class="btn" data-close>Cerrar ficha</button></div>
    </div>`;
  box.querySelector('[data-close]').onclick = () => box.classList.add('hidden');
};

/* ====================== Calendario de eventos ====================== */
let calMonth = new Date();
calMonth.setDate(1);
// Sale de los temas del juego: un tema nuevo aparece aquí sin tocar el panel.
const CAL_THEMES = window.DAT.THEMES.map((t) => ({ id: t.id, n: t.icon + ' ' + t.name, from: t.from, to: t.to, c: t.accent }));
async function calItems(year) {
  const items = [];
  try {
    const ts = await getDoc(TOUR_DOC());
    TOUR.list(ts.exists() ? ts.data() : null).filter((t) => t.active).forEach((t) => {
      const e = TOUR.editions(t, Date.now());
      [e.prev, e.now, e.next].forEach((x) => x && items.push({ n: t.icon + ' ' + t.name, from: x.start, to: x.end, c: '#ffd166', t: 'Torneo' }));
    });
  } catch (e) {}
  try {
    (await getDocs(collection(db, 'adminEvents'))).docs.forEach((d) => {
      const e = d.data();
      const win = EVT.windowOf(EVT.normalize(e, d.id));
      if (e.recurrence && win) items.push({ n: (e.icon || '🎉') + ' ' + (e.name || 'Evento') + ' 🔁', from: win.start, to: win.end, c: '#6ab8ff', t: 'Evento' });
      else if (e.start || e.end) items.push({ n: (e.icon || '🎉') + ' ' + (e.name || 'Evento'), from: num(e.start) || Date.now(), to: num(e.end) || (num(e.start) || Date.now()) + 86400000, c: '#6ab8ff', t: 'Evento' });
    });
  } catch (e) {}
  try {
    const cfg = await getDoc(doc(db, 'config', 'app'));
    const sch = (cfg.exists() && cfg.data().ui && cfg.data().ui.schedule) || [];
    sch.forEach((x) => items.push({ n: (SCH_LABEL[x.type] || x.type) + (x.text ? ': ' + x.text.slice(0, 24) : x.kind ? ' · ' + x.kind : ''), from: num(x.from), to: num(x.to), c: x.type === 'theme' ? '#ff9ac0' : '#b48cff', t: 'Programado' }));
  } catch (e) {}
  [year - 1, year, year + 1].forEach((y) =>
    CAL_THEMES.forEach((t) => {
      const a = new Date(y, t.from[0] - 1, t.from[1]).getTime();
      const b = new Date(t.to[0] < t.from[0] ? y + 1 : y, t.to[0] - 1, t.to[1] + 1).getTime();
      items.push({ n: t.n + ' (automático)', from: a, to: b, c: t.c, t: 'Temporada' });
    }),
  );
  return items.filter((i) => i.from && i.to && i.to > i.from);
}
async function loadCalendar() {
  const y = calMonth.getFullYear();
  const m = calMonth.getMonth();
  $('calTitle').textContent = calMonth.toLocaleDateString('es', { month: 'long', year: 'numeric' });
  const items = await calItems(y);
  const first = new Date(y, m, 1);
  const days = new Date(y, m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  let html = '<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px">' + ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<b style="text-align:center">${d}</b>`).join('');
  for (let i = 0; i < lead; i++) html += '<div></div>';
  const today = new Date();
  const overlap = [];
  for (let d = 1; d <= days; d++) {
    const a = new Date(y, m, d).getTime();
    const b = a + 86400000;
    const hit = items.filter((it) => it.from < b && it.to > a);
    const kinds = {};
    hit.forEach((h) => (kinds[h.t] = (kinds[h.t] || 0) + 1));
    if ((kinds.Evento || 0) > 1 && !overlap.includes(d)) overlap.push(d);
    const isT = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
    html += `<div style="min-height:62px;padding:3px;border-radius:8px;background:rgba(255,255,255,${isT ? '.16' : '.06'});${isT ? 'outline:2px solid #ffd54f;' : ''}"><small>${d}</small>${hit.slice(0, 3).map((h) => `<div title="${esc(h.n)}" style="font-size:10px;line-height:1.2;margin-top:2px;padding:1px 3px;border-radius:4px;background:${h.c};color:#000;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(h.n)}</div>`).join('')}${hit.length > 3 ? `<small>+${hit.length - 3}</small>` : ''}</div>`;
  }
  $('calGrid').innerHTML = html + '</div>';
  $('calWarn').textContent = overlap.length ? '⚠️ Hay más de un evento activo a la vez los días: ' + overlap.join(', ') + '. Revisa que no se pisen.' : '✅ Sin eventos que se pisen este mes.';
  const a0 = new Date(y, m, 1).getTime();
  const b0 = new Date(y, m + 1, 1).getTime();
  const list = items.filter((it) => it.from < b0 && it.to > a0).sort((p, q) => p.from - q.from);
  $('calList').innerHTML = list.length ? list.map((i) => `<div style="padding:6px 0;border-top:1px solid rgba(255,255,255,.1)"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${i.c}"></span> <b>${esc(i.n)}</b> <small>· ${i.t} · ${fmt(i.from)} → ${fmt(i.to)}</small></div>`).join('') : 'Nada programado este mes.';
}
$('calPrev').onclick = () => { calMonth.setMonth(calMonth.getMonth() - 1); loadCalendar(); };
$('calNext').onclick = () => { calMonth.setMonth(calMonth.getMonth() + 1); loadCalendar(); };
$('calToday').onclick = () => { calMonth = new Date(); calMonth.setDate(1); loadCalendar(); };

/* ---------- Arena y modos online ---------- */
const MP_DEFAULT = { max: 15, min: 2, lobbySec: 25, map: 'day', diff: 'normal', enemies: true, tools: true, powers: true };
const MP_MAPS = ['day:Día Soleado','sunset:Atardecer','night:Noche Estrellada','space:Espacio Profundo','neon:Sintetizador','water:Fondo del Mar','forest:Bosque Encantado','tundra:Tundra Blanca','candy:Tierra de Dulces','volcano:Volcán','primavera:Cerezos','desierto:Desierto','cyber:Cyberpunk','arcade:Retro Arcade'];
function fillMpMaps() {
  const sel = $('mpArMap');
  if (sel && !sel.options.length)
    sel.innerHTML = MP_MAPS.map((m) => {
      const [id, name] = m.split(':');
      return `<option value="${id}">${esc(name)}</option>`;
    }).join('');
}
function paintMpCfg(c) {
  fillMpMaps();
  const f = c.features || {};
  const a = { ...MP_DEFAULT, ...(c.arena || {}) };
  $('mpFtDuels').checked = f.duels !== false;
  $('mpFtSquad').checked = f.squad !== false;
  $('mpFtArena').checked = f.arena !== false;
  $('mpRewardMul').value = c.mpRewardMul ?? 1;
  $('mpArMax').value = a.max;
  $('mpArMin').value = a.min;
  $('mpArLobby').value = a.lobbySec;
  if (![...$('mpArMap').options].some((o) => o.value === a.map)) {
    const o = document.createElement('option');
    o.value = a.map;
    o.textContent = a.map;
    $('mpArMap').appendChild(o);
  }
  $('mpArMap').value = a.map;
  $('mpArDiff').value = a.diff;
  $('mpArEnemies').checked = a.enemies !== false;
  $('mpArTools').checked = a.tools !== false;
  $('mpArPowers').checked = a.powers !== false;
  $('mpStatus').textContent =
    'Arena: ' + (f.arena !== false ? '🟢 abierta' : '🔴 cerrada') + ' · Salas de 3-4: ' + (f.squad !== false ? '🟢' : '🔴') + ' · Duelos: ' + (f.duels !== false ? '🟢' : '🔴');
}
async function loadMpCfg() {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    paintMpCfg(snap.exists() ? snap.data() : {});
    return true;
  } catch (e) {
    toast(e.message, true);
    return false;
  }
}
$('mpSave').onclick = async () => {
  const clamp = (v, lo, hi, d) => Math.max(lo, Math.min(hi, Math.floor(num(v, d))));
  const patch = {
    features: { duels: $('mpFtDuels').checked, squad: $('mpFtSquad').checked, arena: $('mpFtArena').checked },
    mpRewardMul: Math.max(0.1, Math.min(5, num($('mpRewardMul').value, 1))),
    arena: {
      max: clamp($('mpArMax').value, 4, 15, 15),
      min: clamp($('mpArMin').value, 2, 8, 2),
      lobbySec: clamp($('mpArLobby').value, 8, 120, 25),
      map: String($('mpArMap').value || 'day').slice(0, 32),
      diff: $('mpArDiff').value,
      enemies: $('mpArEnemies').checked,
      tools: $('mpArTools').checked,
      powers: $('mpArPowers').checked,
    },
    updatedAt: Date.now(),
  };
  if (patch.arena.min > patch.arena.max) patch.arena.min = patch.arena.max;
  try {
    await setDoc(doc(db, 'config', 'app'), patch, { merge: true });
    await audit('configuracion', 'config', 'app', 'Actualizó la Arena y los modos online', JSON.stringify(patch));
    toast('Configuración guardada');
    loadMpCfg();
  } catch (e) {
    toast('No se pudo guardar: ' + e.message, true);
  }
};
$('mpReset').onclick = () => paintMpCfg({ features: {}, arena: MP_DEFAULT, mpRewardMul: 1 });
$('mpAnnounce').onclick = async () => {
  if (!(await confirmAsk('Anunciar la Arena', 'Se publica una novedad fijada en la bandeja de todos los jugadores.'))) return;
  try {
    const id = 'arena' + Date.now().toString(36);
    await setDoc(doc(db, 'announcements', id), {
      title: '⚔️ ¡Llega la Arena de 15!',
      body: 'Entra en Multijugador → Arena y compite sin códigos contra hasta 15 jugadores. ¡Gana el último en pie!',
      type: 'update',
      icon: '⚔️',
      link: 'pvp',
      pinned: true,
      active: true,
      expiresAt: Date.now() + 14 * 86400000,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      createdBy: me.uid,
    });
    await audit('crear_novedad', 'announcement', id, 'Publicó el anuncio de la Arena');
    toast('Anuncio publicado');
  } catch (e) {
    toast('No se pudo publicar: ' + e.message, true);
  }
};


/* ---------- Interfaz y secciones (v3.22) ---------- */
const UI_KINDS = [
  ['shop', '🛒 Tienda'],
  ['maps', '🗺️ Mapas'],
  ['missions', '📋 Misiones'],
  ['pass', '🎫 Pase'],
  ['home', '🪺 Nido'],
  ['records', '🏆 Récords'],
  ['events', '🎉 Eventos'],
  ['tour', '🏆 Torneos'],
  ['news', '🔔 Novedades'],
  ['inventory', '🎒 Inventario'],
  ['help', '❓ Ayuda'],
  ['profile', '👤 Perfil'],
  ['pvp', '🆚 Multijugador'],
  ['friends', '👥 Amigos'],
  ['clan', '🛡️ Clan'],
  ['album', '📖 Álbum'],
  ['support', '💬 Soporte'],
];
function paintUiCfg(c) {
  const u = c.ui || {};
  // Un mensaje con caducidad se muestra con las horas que le quedan.
  const left = num(u.homeBannerUntil) - Date.now();
  const expired = num(u.homeBannerUntil) > 0 && left <= 0;
  $('uiBanner').value = expired ? '' : u.homeBanner || '';
  $('uiBannerHours').value = left > 0 ? Math.max(1, Math.ceil(left / 3600000)) : 0;
  $('uiSectionsMsg').value = u.sectionsMsg || '';
  $('uiForceLite').checked = u.forceLite === true;
  const wd = u.world || {};
  $('uiWorldWeatherOff').checked = wd.weatherOff === true;
  $('uiWorldDayOff').checked = wd.dayNightOff === true;
  $('uiWorldFaunaOff').checked = wd.faunaOff === true;
  $('uiWorldDraftsOff').checked = wd.draftsOff === true;
  const sec = $('uiSections');
  sec.innerHTML = '';
  UI_KINDS.forEach(([k, label]) => {
    const l = document.createElement('label');
    l.className = 'check';
    l.innerHTML = '<input type="checkbox" data-off="' + k + '" /> ' + label + ' apagada';
    l.querySelector('input').checked = !!(u.sectionsOff && u.sectionsOff[k]);
    sec.appendChild(l);
  });
  const notes = $('uiNotes');
  notes.innerHTML = '';
  UI_KINDS.concat([['settings', '⚙️ Ajustes']]).forEach(([k, label]) => {
    const l = document.createElement('label');
    l.textContent = label;
    const i = document.createElement('input');
    i.maxLength = 140;
    i.dataset.note = k;
    i.value = (u.panelNotes && u.panelNotes[k]) || '';
    l.appendChild(i);
    notes.appendChild(l);
  });
  const sk = $('schKind');
  if (!sk.options.length) {
    UI_KINDS.concat([['settings', '⚙️ Ajustes']]).forEach(([k, label]) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = label;
      sk.appendChild(o);
    });
    const d = new Date(Date.now() + 3600000);
    const loc = (x) => new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    $('schFrom').value = loc(d);
    $('schTo').value = loc(new Date(d.getTime() + 86400000));
  }
  $('uiThemeForce').value = u.themeForce || '';
  $('uiThemeOff').checked = u.themeOff === true;
  uiSched = Array.isArray(u.schedule) ? u.schedule : [];
  updateSchForm();
  paintSchedule();
  const off = Object.keys(u.sectionsOff || {}).filter((k) => u.sectionsOff[k]).length;
  $('uiStatus').textContent = 'Secciones apagadas: ' + off + ' · modo ligero forzado: ' + (u.forceLite ? 'sí' : 'no');
}
async function loadUiCfg() {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    paintUiCfg(snap.exists() ? snap.data() : {});
    return true;
  } catch (e) {
    toast(e.message, true);
    return false;
  }
}
// Cada ajuste se reemplaza entero: con una mezcla normal, desmarcar una sección
// o vaciar un aviso no lo quitaría de la nube.
function writeUi(ui) {
  return setDoc(
    doc(db, 'config', 'app'),
    { ui, updatedAt: Date.now() },
    { mergeFields: Object.keys(ui).map((k) => 'ui.' + k).concat('updatedAt') },
  );
}
$('uiSave').onclick = async () => {
  const sectionsOff = {};
  document.querySelectorAll('#uiSections input[data-off]').forEach((i) => {
    if (i.checked) sectionsOff[i.dataset.off] = true;
  });
  const panelNotes = {};
  document.querySelectorAll('#uiNotes input[data-note]').forEach((i) => {
    if (i.value.trim()) panelNotes[i.dataset.note] = i.value.trim().slice(0, 140);
  });
  const hrs = Math.max(0, Math.min(720, num($('uiBannerHours').value, 0)));
  const ui = {
    homeBanner: $('uiBanner').value.trim().slice(0, 90),
    homeBannerUntil: hrs > 0 ? Date.now() + hrs * 3600000 : 0,
    forceLite: $('uiForceLite').checked,
    world: {
      weatherOff: $('uiWorldWeatherOff').checked,
      dayNightOff: $('uiWorldDayOff').checked,
      faunaOff: $('uiWorldFaunaOff').checked,
      draftsOff: $('uiWorldDraftsOff').checked,
    },
    themeForce: $('uiThemeForce').value,
    themeOff: $('uiThemeOff').checked,
    sectionsOff,
    sectionsMsg: $('uiSectionsMsg').value.trim().slice(0, 120),
    panelNotes,
  };
  if (Object.keys(sectionsOff).length && !(await confirmAsk('Apagar secciones', 'Los jugadores no podrán abrir: ' + Object.keys(sectionsOff).join(', ') + '.'))) return;
  try {
    await writeUi(ui);
    await audit('configuracion', 'config', 'app', 'Actualizó interfaz y secciones', JSON.stringify(ui));
    toast('Interfaz guardada');
    loadUiCfg();
  } catch (e) {
    toast('No se pudo guardar: ' + e.message, true);
  }
};
$('uiClear').onclick = () => paintUiCfg({ ui: { schedule: uiSched } });

/* ---------- Cambios programados ---------- */
let uiSched = [];
const SCH_LABEL = { banner: '📣 Portada', off: '🚧 Sección apagada', note: '📝 Aviso de panel', lite: '⚡ Modo ligero', theme: '🎄 Temporada temática' };
const THEME_OPTS = CAL_THEMES.map((t) => [t.id, t.n]);
function fmtSchDate(ms) {
  return new Date(ms).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' });
}
function paintSchedule() {
  const box = $('schList');
  if (!uiSched.length) {
    box.textContent = 'No hay cambios programados.';
    return;
  }
  const now = Date.now();
  box.innerHTML = '';
  uiSched
    .slice()
    .sort((a, b) => a.from - b.from)
    .forEach((e) => {
      const st = now < e.from ? '⏳ Pendiente' : now < e.to ? '🟢 Activo' : '⚪ Finalizado';
      const row = document.createElement('div');
      row.className = 'row wrap';
      row.style.cssText = 'justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.1);padding:8px 0';
      const t = document.createElement('span');
      t.textContent =
        st + ' · ' + (SCH_LABEL[e.type] || e.type) + (e.kind ? ' (' + e.kind + ')' : '') + (e.text ? ': «' + e.text + '»' : '') + ' · ' + fmtSchDate(e.from) + ' → ' + fmtSchDate(e.to);
      const del = document.createElement('button');
      del.className = 'btn danger';
      del.textContent = 'Quitar';
      del.onclick = () => saveSchedule(uiSched.filter((x) => x !== e), 'Quitó un cambio programado');
      row.append(t, del);
      box.appendChild(row);
    });
}
async function saveSchedule(list, msg) {
  try {
    await writeUi({ schedule: list });
    await audit('configuracion', 'config', 'app', msg, JSON.stringify(list).slice(0, 400));
    uiSched = list;
    paintSchedule();
    toast('Programación guardada');
  } catch (e) {
    toast('No se pudo guardar: ' + e.message, true);
  }
}
function updateSchForm() {
  const t = $('schType').value;
  const sk = $('schKind');
  const wantTheme = t === 'theme';
  if (sk.dataset.mode !== (wantTheme ? 'theme' : 'ui')) {
    sk.dataset.mode = wantTheme ? 'theme' : 'ui';
    sk.innerHTML = '';
    (wantTheme ? THEME_OPTS : UI_KINDS.concat([['settings', '⚙️ Ajustes']])).forEach(([k, label]) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = label;
      sk.appendChild(o);
    });
  }
  $('schKindWrap').classList.toggle('hidden', t === 'banner' || t === 'lite');
  $('schTextWrap').classList.toggle('hidden', t === 'lite' || t === 'theme');
}
$('schType').onchange = updateSchForm;
$('schAdd').onclick = () => {
  const type = $('schType').value;
  const from = new Date($('schFrom').value).getTime();
  const to = new Date($('schTo').value).getTime();
  const text = $('schText').value.trim().slice(0, 140);
  if (!(from > 0) || !(to > 0)) return toast('Elige las fechas de inicio y fin', true);
  if (to <= from) return toast('El fin debe ser posterior al inicio', true);
  if (to <= Date.now()) return toast('La fecha de fin ya pasó', true);
  if ((type === 'banner' || type === 'note') && !text) return toast('Escribe el texto del mensaje', true);
  if (uiSched.length >= 40) return toast('Máximo 40 cambios programados', true);
  const kind = type === 'off' || type === 'note' || type === 'theme' ? $('schKind').value : '';
  saveSchedule(uiSched.concat([{ type, text: type === 'lite' || type === 'theme' ? '' : text, kind, from, to }]), 'Programó: ' + (SCH_LABEL[type] || type));
  $('schText').value = '';
};


$('toolsExportConfig').onclick = async () => {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    download('config-app-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(snap.exists() ? snap.data() : {}, null, 2), 'application/json');
    logTool('Configuración exportada');
  } catch (e) {
    toast(e.message, true);
  }
};
$('toolsImportConfig').onclick = () => $('toolsImportConfigFile').click();
$('toolsImportConfigFile').onchange = async (ev) => {
  const f = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('El archivo no es una configuración válida');
    if (!(await confirmAsk('Restaurar configuración', 'Se sobrescribirán los valores de config/app con los del archivo (' + Object.keys(data).length + ' campos).'))) return;
    data.updatedAt = Date.now();
    await setDoc(doc(db, 'config', 'app'), data, { mergeFields: Object.keys(data) });
    await audit('configuracion', 'config', 'app', 'Restauró la configuración desde un archivo', Object.keys(data).join(', '));
    logTool('Configuración restaurada');
    toast('Configuración restaurada');
  } catch (e) {
    toast('No se pudo restaurar: ' + e.message, true);
  }
};
$('toolsCleanNews').onclick = async () => {
  try {
    const snap = await getDocs(collection(db, 'announcements'));
    const now = Date.now();
    const old = snap.docs.filter((d) => {
      const x = d.data();
      return num(x.expiresAt) > 0 && num(x.expiresAt) < now;
    });
    if (!old.length) {
      toast('No hay novedades caducadas');
      return;
    }
    if (!(await confirmAsk('Borrar novedades caducadas', 'Se eliminarán ' + old.length + ' novedades que ya vencieron.'))) return;
    await Promise.all(old.map((d) => deleteDoc(doc(db, 'announcements', d.id))));
    await audit('limpieza', 'announcements', 'caducadas', 'Borró ' + old.length + ' novedades caducadas');
    logTool('Novedades caducadas borradas: ' + old.length);
    toast('Borradas ' + old.length);
  } catch (e) {
    toast(e.message, true);
  }
};

/* ---------- Mensajes masivos ---------- */
let bcTargets = [];
async function bcCollect() {
  const snap = await getDocs(collection(db, 'players'));
  const aud = $('bcAud').value;
  const max = Math.max(1, Math.min(2000, Math.floor(num($('bcMax').value, 500))));
  const now = Date.now();
  const list = [];
  snap.docs.forEach((d) => {
    const p = d.data();
    const lvl = num(p.level, 1);
    const seen = toMillis(p.updatedAt);
    if (aud === 'recent' && now - seen > 7 * 86400000) return;
    if (aud === 'lvl10' && lvl < 10) return;
    if (aud === 'lvl25' && lvl < 25) return;
    if (aud === 'new' && lvl >= 5) return;
    list.push(d.id);
  });
  return list.slice(0, max);
}
$('bcCount').onclick = async () => {
  try {
    bcTargets = await bcCollect();
    $('bcStatus').textContent = '👥 ' + bcTargets.length + ' destinatarios listos.';
  } catch (e) {
    toast(e.message, true);
  }
};
$('bcSend').onclick = async () => {
  const title = $('bcTitle').value.trim();
  const body = $('bcBody').value.trim();
  if (!title) {
    toast('Escribe un título', true);
    return;
  }
  try {
    bcTargets = await bcCollect();
    if (!bcTargets.length) {
      toast('No hay destinatarios con ese filtro', true);
      return;
    }
    if (!(await confirmAsk('Enviar mensaje masivo', 'Llegará a ' + bcTargets.length + ' jugadores: «' + title + '».'))) return;
    const prog = $('bcProg');
    prog.classList.remove('hidden');
    prog.max = bcTargets.length;
    prog.value = 0;
    let ok = 0;
    let fail = 0;
    for (let i = 0; i < bcTargets.length; i += 20) {
      const chunk = bcTargets.slice(i, i + 20);
      await Promise.all(
        chunk.map((uid) =>
          sendNotice(uid, title, body || 'Aviso del equipo', $('bcType').value).then(
            () => ok++,
            () => fail++,
          ),
        ),
      );
      prog.value = Math.min(bcTargets.length, i + chunk.length);
    }
    await audit('mensaje_masivo', 'players', $('bcAud').value, 'Mensaje masivo: ' + title + ' (' + ok + ' enviados)', fail ? fail + ' fallos' : '');
    $('bcStatus').textContent = '✅ Enviados: ' + ok + (fail ? ' · fallidos: ' + fail : '');
    toast('Mensaje enviado a ' + ok + ' jugadores');
  } catch (e) {
    toast('No se pudo enviar: ' + e.message, true);
  }
};

/* ---------- Herramientas nuevas ---------- */
$('toolsExportAudit').onclick = async () => {
  try {
    const snap = await getDocs(query(collection(db, 'adminAudit'), orderBy('at', 'desc'), limit(1000)));
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [['fecha', 'admin', 'accion', 'objetivo', 'resumen', 'severidad'].join(',')];
    snap.docs.forEach((d) => {
      const a = d.data();
      rows.push([q(new Date(num(a.at)).toISOString()), q(a.actorEmail || a.actorUid), q(a.action), q((a.targetType || '') + ':' + (a.targetId || '')), q(a.summary), q(a.severity)].join(','));
    });
    download('auditoria-pio.csv', rows.join('\n'), 'text/csv');
    logTool('Auditoría exportada: ' + snap.size + ' filas');
  } catch (e) {
    toast(e.message, true);
  }
};
$('toolsExportNews').onclick = async () => {
  try {
    const snap = await getDocs(collection(db, 'announcements'));
    const out = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    download('novedades-pio.json', JSON.stringify(out, null, 2), 'application/json');
    logTool('Novedades exportadas: ' + out.length);
  } catch (e) {
    toast(e.message, true);
  }
};

async function loadToolsInfo() {
  try {
    const [cfg, events, seasons, challenges, duels, bans] = await Promise.all([
      getDoc(doc(db, 'config', 'app')),
      getDocs(collection(db, 'adminEvents')),
      getDocs(collection(db, 'seasons')),
      getDocs(collection(db, 'dailyChallenges')),
      get(ref(rtdb, 'duels')).catch(() => ({ val: () => null })),
      get(ref(rtdb, 'bans')).catch(() => ({ val: () => null })),
    ]);
    const d = duels.val() || {},
      b = bans.val() || {};
    logTool(
      'Config: ' +
        (cfg.exists() ? Object.keys(cfg.data()).length + ' campos' : 'sin documento') +
        ' · Eventos: ' +
        events.size +
        ' · Temporadas: ' +
        seasons.size +
        ' · Desafíos: ' +
        challenges.size +
        ' · Duelos: ' +
        Object.keys(d).length +
        ' · Baneos: ' +
        Object.keys(b).length,
    );
  } catch (e) {
    logTool('Error: ' + e.message);
  }
}
$('toolsExport').onclick = async () => {
  try {
    const [cfg, events, seasons, challenges, admins] = await Promise.all([
      getDoc(doc(db, 'config', 'app')),
      getDocs(collection(db, 'adminEvents')),
      getDocs(collection(db, 'seasons')),
      getDocs(collection(db, 'dailyChallenges')),
      getDocs(collection(db, 'admins')),
    ]);
    const out = {
      exported: new Date().toISOString(),
      config: cfg.exists() ? cfg.data() : {},
      events: events.docs.map((d) => ({ id: d.id, ...d.data() })),
      seasons: seasons.docs.map((d) => ({ id: d.id, ...d.data() })),
      challenges: challenges.docs.map((d) => ({ id: d.id, ...d.data() })),
      admins: admins.docs.map((d) => ({ id: d.id, ...d.data() })),
    };
    download('pio-vuelo-config.json', JSON.stringify(out, null, 2));
    await audit('exportar_config', 'config', 'app', 'Exportó la configuración');
    logTool('Configuración exportada');
    toast('Exportación descargada');
  } catch (e) {
    toast(e.message, true);
  }
};
$('toolsImport').onclick = () => $('toolsImportFile').click();
$('toolsImportFile').onchange = async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  if (role !== 'superadmin') {
    toast('Solo un superadmin puede importar configuración', true);
    return;
  }
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object') throw new Error('Archivo inválido');
    const counts = {
      config: data.config && typeof data.config === 'object' ? 1 : 0,
      events: Array.isArray(data.events) ? data.events.length : 0,
      seasons: Array.isArray(data.seasons) ? data.seasons.length : 0,
      challenges: Array.isArray(data.challenges) ? data.challenges.length : 0,
    };
    // Los admins NUNCA se importan de un archivo: los roles de acceso solo
    // se cambian a mano desde el panel, nunca desde un JSON que pudo salir
    // de cualquier parte.
    if (
      !(await confirmAsk(
        'Importar configuración',
        `Se sobrescribirán: config (${counts.config ? 'sí' : 'no'}), ${counts.events} evento(s), ${counts.seasons} temporada(s), ${counts.challenges} desafío(s). No se tocan los roles de admin.`,
      ))
    )
      return;
    if (data.config && typeof data.config === 'object') {
      await setDoc(doc(db, 'config', 'app'), data.config, { merge: false });
    }
    for (const e of Array.isArray(data.events) ? data.events : []) {
      const { id, ...rest } = e;
      if (id) await setDoc(doc(db, 'adminEvents', id), rest, { merge: true });
    }
    for (const s of Array.isArray(data.seasons) ? data.seasons : []) {
      const { id, ...rest } = s;
      if (id) await setDoc(doc(db, 'seasons', id), rest, { merge: true });
    }
    for (const c of Array.isArray(data.challenges) ? data.challenges : []) {
      const { id, ...rest } = c;
      if (id) await setDoc(doc(db, 'dailyChallenges', id), rest, { merge: true });
    }
    await audit(
      'importar_config',
      'config',
      'app',
      `Importó configuración: ${counts.events} evento(s), ${counts.seasons} temporada(s), ${counts.challenges} desafío(s)`,
      '',
      'warn',
    );
    logTool('Configuración importada desde ' + file.name);
    toast('Configuración importada');
  } catch (e) {
    toast('No se pudo importar: ' + e.message, true);
  }
};
$('toolsExportCatalog').onclick = async () => {
  try {
    const [catalogByType, couponsSnap] = await Promise.all([
      Promise.all(
        ANALYTICS_CATALOG_TYPES.map(async (type) => {
          const snap = await getDocs(collection(db, 'catalog', type, 'items')).catch(() => ({
            docs: [],
          }));
          return [type, snap.docs.map((d) => ({ id: d.id, ...d.data() }))];
        }),
      ),
      getDocs(collection(db, 'coupons')).catch(() => ({ docs: [] })),
    ]);
    const catalog = {};
    let itemCount = 0;
    catalogByType.forEach(([type, items]) => {
      catalog[type] = items;
      itemCount += items.length;
    });
    const out = {
      exported: new Date().toISOString(),
      catalog,
      coupons: couponsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    };
    download('pio-vuelo-catalogo.json', JSON.stringify(out, null, 2));
    await audit(
      'exportar_catalogo',
      'catalog',
      'all',
      `Exportó ${itemCount} objeto(s) de catálogo y ${out.coupons.length} cupón(es)`,
    );
    logTool('Catálogo y cupones exportados (' + itemCount + ' objetos)');
    toast('Exportación descargada');
  } catch (e) {
    toast(e.message, true);
  }
};
$('toolsImportCatalog').onclick = () => $('toolsImportCatalogFile').click();
$('toolsImportCatalogFile').onchange = async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  if (role !== 'superadmin' && role !== 'admin') {
    toast('No tienes permiso para importar el catálogo', true);
    return;
  }
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object') throw new Error('Archivo inválido');
    const catalog = data.catalog && typeof data.catalog === 'object' ? data.catalog : {};
    const coupons = Array.isArray(data.coupons) ? data.coupons : [];
    let itemCount = 0;
    ANALYTICS_CATALOG_TYPES.forEach((type) => {
      if (Array.isArray(catalog[type])) itemCount += catalog[type].length;
    });
    if (
      !(await confirmAsk(
        'Importar catálogo',
        `Se combinarán (sin borrar lo existente) ${itemCount} objeto(s) de catálogo y ${coupons.length} cupón(es) desde "${file.name}".`,
      ))
    )
      return;
    for (const type of ANALYTICS_CATALOG_TYPES) {
      const items = Array.isArray(catalog[type]) ? catalog[type] : [];
      for (const it of items) {
        const { id, ...rest } = it;
        if (id)
          await setDoc(doc(db, 'catalog', type, 'items', id), rest, {
            merge: true,
          });
      }
    }
    for (const c of coupons) {
      const { id, ...rest } = c;
      if (id) await setDoc(doc(db, 'coupons', id), rest, { merge: true });
    }
    await audit(
      'importar_catalogo',
      'catalog',
      'all',
      `Importó ${itemCount} objeto(s) de catálogo y ${coupons.length} cupón(es)`,
      '',
      'warn',
    );
    logTool('Catálogo y cupones importados desde ' + file.name);
    toast('Catálogo importado');
  } catch (e) {
    toast('No se pudo importar: ' + e.message, true);
  }
};
$('toolsSync').onclick = async () => {
  try {
    const n = await syncRank();
    logTool('Ranking sincronizado: ' + n + ' jugadores');
    toast('Ranking sincronizado');
  } catch (e) {
    toast(e.message, true);
  }
};
$('toolsCleanDuels').onclick = async () => {
  if (!(await confirmAsk('Limpiar duelos', 'Se borrarán los duelos terminados con más de 7 días.')))
    return;
  try {
    const snap = await get(ref(rtdb, 'duels'));
    const val = snap.val() || {};
    const old = Date.now() - 7 * 86400000;
    let n = 0;
    for (const code of Object.keys(val)) {
      const d = val[code];
      if (d && (d.state === 'finished' || !d.state) && num(d.updatedAt || d.createdAt) < old) {
        await remove(ref(rtdb, 'duels/' + code));
        n++;
      }
    }
    await audit('limpiar_duelos', 'duels', 'all', 'Borró ' + n + ' duelos antiguos');
    logTool('Duelos eliminados: ' + n);
    toast('Duelos limpios: ' + n);
  } catch (e) {
    toast(e.message, true);
  }
};
$('toolsPurgeBans').onclick = async () => {
  if (!(await confirmAsk('Limpiar baneos', 'Se quitarán las marcas de baneo inactivas.'))) return;
  try {
    const snap = await get(ref(rtdb, 'bans'));
    const val = snap.val() || {};
    let n = 0;
    for (const uid of Object.keys(val)) {
      if (val[uid] && val[uid].active === false) {
        await remove(ref(rtdb, 'bans/' + uid));
        n++;
      }
    }
    await audit('limpiar_baneos', 'bans', 'all', 'Borró ' + n + ' baneos inactivos');
    logTool('Baneos inactivos eliminados: ' + n);
    toast('Baneos limpios: ' + n);
  } catch (e) {
    toast(e.message, true);
  }
};
$('toolsExportPlayers').onclick = async () => {
  try {
    const snap = await getDocs(collection(db, 'players'));
    const head = 'uid,nombre,nivel,monedas,record,vuelos,baneado\n';
    const rows = snap.docs
      .map((d) => {
        const p = d.data();
        return [
          d.id,
          p.name || '',
          num(p.level, 1),
          num(p.coins),
          num(p.best),
          num(p.flights),
          p.banned ? 'si' : 'no',
        ]
          .map((v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"')
          .join(',');
      })
      .join('\n');
    download('pio-vuelo-jugadores.csv', head + rows, 'text/csv');
    await audit(
      'exportar_jugadores',
      'players',
      'all',
      'Exportó ' + snap.size + ' jugadores a CSV',
    );
    logTool('Jugadores exportados: ' + snap.size);
    toast('Exportación de jugadores descargada');
  } catch (e) {
    toast(e.message, true);
  }
};

/* ==================================================================
   AUDITORÍA: filtro, exportación y espejo de roles
   ================================================================== */
let auditRowsCache = [];
$('mirrorRoles').onclick = async () => {
  if (role !== 'superadmin') {
    toast('Solo un superadmin puede reparar roles', true);
    return;
  }
  try {
    const snap = await getDocs(collection(db, 'admins'));
    let n = 0;
    for (const d of snap.docs) {
      const a = d.data();
      await set(ref(rtdb, 'admins/' + d.id), {
        uid: d.id,
        role: a.role,
        active: a.active === true,
        email: a.email || '',
        updatedAt: Date.now(),
      })
        .then(() => n++)
        .catch(() => null);
    }
    await audit('reparar_espejo', 'admin', 'all', 'Reparó ' + n + ' roles en RTDB');
    toast('Espejo reparado: ' + n + ' roles');
  } catch (e) {
    toast(e.message, true);
  }
};
$('auditFilter').addEventListener('input', () => {
  const f = $('auditFilter').value.trim().toLowerCase();
  const rows = auditRowsCache
    .map((a, i) => [a, i])
    .filter(
      ([a]) =>
        String(a.action || '')
          .toLowerCase()
          .includes(f) ||
        String(a.actorEmail || a.actorUid || '')
          .toLowerCase()
          .includes(f) ||
        String(a.summary || '')
          .toLowerCase()
          .includes(f),
    );
  $('auditTable').querySelector('tbody').innerHTML =
    rows
      .slice(0, 150)
      .map(([a, i]) => {
        const canUndo = undoablePayload(a) != null;
        return `<tr><td>${fmt(a.at)}</td><td>${esc(a.actorEmail || a.actorUid)}</td><td>${esc(a.action)}</td><td>${esc(a.summary)} ${esc(a.details || '')}</td><td>${canUndo ? `<button class="btn small" data-undo="${i}">↩️ Deshacer</button>` : ''}</td></tr>`;
      })
      .join('') || '<tr><td colspan="5" class="muted">Sin resultados</td></tr>';
  $('auditTable')
    .querySelectorAll('[data-undo]')
    .forEach((b) => (b.onclick = () => undoAudit(Number(b.dataset.undo))));
});
$('auditExport').onclick = () => {
  const head = 'fecha,operador,accion,detalle\n';
  const rows = auditRowsCache
    .map((a) =>
      [
        fmt(a.at),
        a.actorEmail || a.actorUid,
        a.action,
        (a.summary + ' ' + (a.details || '')).trim(),
      ]
        .map((v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"')
        .join(','),
    )
    .join('\n');
  download('pio-vuelo-auditoria.csv', head + rows, 'text/csv');
  toast('Auditoría exportada');
};

/* ---------- Mi cuenta: cambiar y recuperar contraseña ---------- */
$('passChange').onclick = async () => {
  if (!me || !me.email) {
    toast('La cuenta no tiene correo asociado', true);
    return;
  }
  const current = $('passCurrent').value;
  const next = $('passNew').value;
  const repeat = $('passRepeat').value;
  if (!current || !next) {
    toast('Completa la clave actual y la nueva', true);
    return;
  }
  if (next !== repeat) {
    toast('Las nuevas contraseñas no coinciden', true);
    return;
  }
  if (next.length < 6) {
    toast('La nueva clave debe tener al menos 6 caracteres', true);
    return;
  }
  if (next === current) {
    toast('La nueva clave debe ser diferente', true);
    return;
  }
  if (
    !(await confirmAsk(
      'Cambiar contraseña',
      'Tu acceso al panel seguirá activo con la nueva clave.',
    ))
  )
    return;
  try {
    await reauthenticateWithCredential(auth, EmailAuthProvider.credential(me.email, current));
    await updatePassword(auth.currentUser, next);
    $('passCurrent').value = '';
    $('passNew').value = '';
    $('passRepeat').value = '';
    await audit('cambiar_clave', 'account', me.uid, 'Cambió su contraseña de acceso');
    toast('Contraseña actualizada');
  } catch (e) {
    toast(
      e.code === 'auth/wrong-password' || e.code === 'auth/invalid-credential'
        ? 'La contraseña actual no es correcta'
        : 'No se pudo cambiar la clave: ' + e.message,
      true,
    );
  }
};
$('passResetSelf').onclick = async () => {
  if (!me || !me.email) {
    toast('La cuenta no tiene correo asociado', true);
    return;
  }
  if (!(await confirmAsk('Enviar restablecimiento', `Se enviará un correo a ${me.email}.`))) return;
  try {
    await sendPasswordResetEmail(auth, me.email);
    await audit('reset_clave', 'account', me.uid, 'Solicitó restablecimiento de su clave');
    toast('Correo de restablecimiento enviado');
  } catch (e) {
    toast(e.message, true);
  }
};
$('resetSend').onclick = async () => {
  if (role !== 'superadmin') {
    toast('Solo un superadmin puede recuperar accesos ajenos', true);
    return;
  }
  const email = $('resetEmail').value.trim();
  if (!email) {
    toast('Escribe un correo', true);
    return;
  }
  if (
    !(await confirmAsk(
      'Restablecer acceso',
      `Se enviará un correo de restablecimiento a ${email}.`,
    ))
  )
    return;
  try {
    await sendPasswordResetEmail(auth, email);
    await audit('reset_clave_ajena', 'admin', email, 'Envió restablecimiento a ' + email);
    toast('Correo de restablecimiento enviado');
  } catch (e) {
    toast(e.message, true);
  }
};
installGuards();
