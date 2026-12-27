/* ==========================================================================
   PÍO VUELO · CAPA DE NUBE (OPCIONAL)
   --------------------------------------------------------------------------
   Firestore  → perfil, historial de vuelos, ranking y catálogo.
   Realtime   → presencia, ranking en vivo y duelos.
   Auth       → sesión anónima (invitado) o cuenta con usuario/contraseña.

   La cuenta guarda una copia completa del progreso en accounts/{uid}. Al
   iniciar sesión en otro dispositivo se puede restaurar ese progreso; si el
   dispositivo ya tenía partidas, la interfaz pregunta cuál conservar.

   Reglas de oro de este archivo:
     · Si `PIO_FIREBASE.enabled` es false, NO se carga el SDK ni se hace red.
     · Cualquier fallo de red se captura: el juego sigue funcionando offline.
     · El progreso local (localStorage) siempre manda; la nube es un espejo.
     · Los vuelos que no se puedan subir se guardan en una cola local y se
       reintentan al recuperar conexión.

   API pública: window.CLOUD
   ========================================================================== */
window.CLOUD = (function () {
  'use strict';

  const CFG = window.PIO_FIREBASE || {};
  const CONF = CFG.config || {};
  const OPT = Object.assign(
    {
      board: 'global',
      presence: true,
      runs: true,
      heartbeatMs: 60000,
    },
    CFG.options || {},
  );

  const QUEUE_KEY = 'piovuelo_cloud_queue';
  const QUEUE_MAX = 50;
  const BOARD_CACHE_KEY = 'piovuelo_cloud_board_v1';
  const BOARD_CACHE_MAX = 25;
  const SIGNED_OUT_KEY = 'piovuelo_signed_out';
  const RESET_APPLIED_PREFIX = 'piovuelo_reset_applied_';
  const ACCOUNT_SCHEMA = 1;
  const ACCOUNT_SAVE_MAX = 900000; // bytes; el documento de Firestore admite 1 MB
  const VALID_MODES = ['free', 'zen', 'boss', 'wind', 'challenge', 'duel', 'replay'];

  const state = {
    status: 'off', // off | connecting | online | error
    ready: false,
    uid: null,
    name: '',
    account: false, // sesión con usuario/contraseña (no anónima)
    username: '',
    hasAccount: false, // existe accounts/{uid} en Firestore
    pending: false, // hay que elegir entre progreso local y de la nube
    restoring: false, // se está importando el progreso de la nube
    error: null,
    lastSync: 0,
  };

  let app = null;
  let auth = null;
  let db = null;
  let rtdb = null;
  let functions = null; // Cloud Functions (backend dedicado)
  let M = null; // módulos del SDK
  let initPromise = null;
  let boardUnsub = null;
  let duelUnsub = null;
  let duelDisc = null; // onDisconnect de la sala (marca caída por desconexión)
  let presenceTimer = null;
  // Diferencia (ms) entre el reloj del dispositivo y el del servidor de RTDB.
  // Dos móviles con la hora mal puesta verían cuentas atrás distintas para la
  // misma sala; serverNow() corrige eso para que host e invitado arranquen
  // la carrera en el mismo instante real, no según su propio reloj.
  let serverTimeOffset = 0;
  let presenceRef = null;
  let presenceHooked = false;
  let saveTimer = null;
  let pendingLogin = null; // { username, cloudRaw, local, cloud }

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function configured() {
    return (
      CFG.enabled === true &&
      !!CONF.projectId &&
      !!CONF.apiKey &&
      !!CONF.appId &&
      !/REEMPLAZA|XXXX|TU_/i.test(CONF.projectId) &&
      !/REEMPLAZA|XXXX|TU_/i.test(CONF.apiKey) &&
      !/REEMPLAZA|XXXX|TU_/i.test(CONF.appId)
    );
  }

  function emit(name, detail) {
    try {
      window.dispatchEvent(new CustomEvent('piovuelo:' + name, { detail: detail }));
    } catch (e) {
      /* entorno sin CustomEvent */
    }
  }

  function warn() {
    try {
      console.warn.apply(console, ['[Pío Vuelo · nube]'].concat([].slice.call(arguments)));
    } catch (e) {}
  }

  function clampInt(value, min, max) {
    const n = Math.floor(Number(value));
    if (!isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  function cleanMode(mode) {
    return VALID_MODES.indexOf(mode) !== -1 ? mode : 'free';
  }

  function localSave() {
    return window.SAVE && typeof window.SAVE.get === 'function' ? window.SAVE.get() : null;
  }

  function localProfile() {
    return window.SAVE && typeof window.SAVE.getProfile === 'function'
      ? window.SAVE.getProfile()
      : { id: '', name: 'Jugador', created: 0 };
  }

  /* ------------------------------------------------------------------ */
  /* Utilidades de cuenta (usuario + contraseña, sin correo visible)     */
  /* ------------------------------------------------------------------ */

  function canonicalUser(name) {
    let s = String(name == null ? '' : name)
      .replace(/\s+/g, ' ')
      .trim();
    try {
      s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    } catch (e) {}
    return s.toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // Firebase Auth exige un correo. Se deriva del usuario de forma determinista
  // y nunca se muestra ni se usa para enviar mensajes: es solo el identificador
  // interno de la cuenta. La contraseña la guarda Firebase, nunca este código.
  function base64Url(text) {
    let bin = '';
    try {
      bin = unescape(encodeURIComponent(text));
    } catch (e) {
      bin = text;
    }
    let out = '';
    try {
      out = btoa(bin);
    } catch (e) {
      out = '';
      for (let i = 0; i < bin.length; i++) out += String.fromCharCode(bin.charCodeAt(i));
      out = btoa(out);
    }
    return out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function emailFor(name) {
    return 'u_' + base64Url(canonicalUser(name)) + '@piovuelo.local';
  }

  function cleanUser(raw) {
    const original = String(raw == null ? '' : raw)
      .replace(/\s+/g, ' ')
      .trim();
    if (!original) return { ok: false, msg: 'Escribe tu usuario.' };
    if (original.length < 2)
      return { ok: false, msg: 'El usuario debe tener al menos 2 caracteres.' };
    if (original.length > 16)
      return { ok: false, msg: 'El usuario admite como máximo 16 caracteres.' };
    const nm =
      window.SAVE && typeof window.SAVE.cleanName === 'function'
        ? window.SAVE.cleanName(original)
        : original;
    if (!nm || nm !== original) {
      return {
        ok: false,
        msg: 'Solo letras, números, espacios, punto, guion y guion bajo.',
      };
    }
    return { ok: true, name: nm, key: nameKey(nm) };
  }

  function passwordOk(pass) {
    return typeof pass === 'string' && pass.length >= 6 && pass.length <= 128;
  }

  function authMessage(err) {
    const code = String((err && err.code) || '');
    if (
      code === 'auth/email-already-in-use' ||
      code === 'auth/credential-already-in-use' ||
      code === 'auth/account-exists-with-different-credential'
    ) {
      return 'Ese usuario ya existe. Elige otro nombre o inicia sesión.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-login-credentials'
    ) {
      return 'Usuario o contraseña incorrectos.';
    }
    if (code === 'auth/weak-password') return 'La contraseña debe tener al menos 6 caracteres.';
    if (code === 'auth/too-many-requests')
      return 'Demasiados intentos. Espera un momento y vuelve a probar.';
    if (code === 'auth/network-request-failed')
      return 'Sin conexión. Revisa tu red e inténtalo de nuevo.';
    if (code === 'auth/operation-not-allowed')
      return 'El acceso con usuario y contraseña no está activado en el servidor.';
    if (code === 'auth/requires-recent-login') return 'Por seguridad, vuelve a iniciar sesión.';
    if (code === 'auth/user-disabled') return 'Esta cuenta está desactivada.';
    return 'No se pudo completar la operación' + (code ? ' (' + code + ')' : '') + '.';
  }

  function safeParse(raw) {
    try {
      const obj = JSON.parse(String(raw || ''));
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : null;
    } catch (e) {
      return null;
    }
  }

  function totalXpOf(save) {
    const s = save || {};
    const level = Math.max(1, Math.floor(Number(s.level) || 1));
    let sum = 0;
    for (let l = 1; l < level; l++) sum += Math.floor(55 * Math.pow(l, 1.35) + 30);
    return sum + Math.max(0, Math.floor(Number(s.xp) || 0));
  }

  function saveStats(save) {
    return save && save.stats && typeof save.stats === 'object' ? save.stats : {};
  }

  function isFreshSave(save) {
    if (!save) return true;
    const st = saveStats(save);
    return (
      !(Number(st.flights) > 0) &&
      !(Number(st.best) > 0) &&
      !(Number(save.level) > 1) &&
      !(Number(save.xp) > 0) &&
      !(Number(save.coinsEarned) > 0) &&
      !(Number(save.parts) > 0)
    );
  }

  function summarizeSave(save) {
    const s = save || {};
    const st = saveStats(s);
    return {
      name: String((s.profile && s.profile.name) || 'Jugador'),
      level: Math.max(1, Math.floor(Number(s.level) || 1)),
      xp: totalXpOf(s),
      coins: Math.max(0, Math.floor(Number(s.coins) || 0)),
      best: Math.max(0, Math.floor(Number(st.best) || 0)),
      flights: Math.max(0, Math.floor(Number(st.flights) || 0)),
    };
  }

  // Compara dos progresos de la MISMA cuenta/dispositivo. Solo se usan
  // contadores que nunca bajan al jugar (vuelos, XP, récord, monedas ganadas).
  function compareSaves(a, b) {
    const va = progressVector(a);
    const vb = progressVector(b);
    for (let i = 0; i < va.length; i++) {
      if (va[i] !== vb[i]) return va[i] < vb[i] ? -1 : 1;
    }
    return 0;
  }

  function progressVector(save) {
    const s = save || {};
    const st = saveStats(s);
    return [
      Math.max(0, Math.floor(Number(st.flights) || 0)),
      totalXpOf(s),
      Math.max(0, Math.floor(Number(st.best) || 0)),
      Math.max(0, Math.floor(Number(st.coinsGot) || 0)) +
        Math.max(0, Math.floor(Number(st.spent) || 0)),
      Math.max(0, Math.floor(Number(st.pipes) || 0)),
      Math.max(0, Math.floor(Number(st.dist) || 0)),
    ];
  }

  function byteLength(text) {
    const s = String(text || '');
    if (typeof TextEncoder !== 'undefined') {
      try {
        return new TextEncoder().encode(s).length;
      } catch (e) {}
    }
    return s.length * 2;
  }

  // La copia de la nube no puede pasar de 1 MB. Si el guardado crece (replay,
  // historial), se recortan primero los datos prescindibles.
  function serializeSave(save) {
    let copy = JSON.parse(JSON.stringify(save));
    let raw = JSON.stringify(copy);
    if (byteLength(raw) <= ACCOUNT_SAVE_MAX) return raw;
    if (copy.replay) {
      copy.replay = {
        score: copy.replay.score,
        seed: copy.replay.seed,
        date: copy.replay.date,
        map: copy.replay.map,
        taps: [],
      };
      raw = JSON.stringify(copy);
      if (byteLength(raw) <= ACCOUNT_SAVE_MAX) return raw;
    }
    copy.replay = null;
    if (Array.isArray(copy.knownNames)) copy.knownNames = copy.knownNames.slice(-100);
    if (Array.isArray(copy.history)) copy.history = copy.history.slice(0, 10);
    if (Array.isArray(copy.runs)) copy.runs = copy.runs.slice(0, 10);
    if (Array.isArray(copy.players)) copy.players = copy.players.slice(0, 5);
    raw = JSON.stringify(copy);
    return byteLength(raw) <= ACCOUNT_SAVE_MAX ? raw : '';
  }

  function restoreCloud(cloudRaw) {
    const local = localSave();
    if (local && JSON.stringify(local) === cloudRaw) return false;
    state.restoring = true;
    try {
      const r =
        window.SAVE && typeof window.SAVE.importData === 'function'
          ? window.SAVE.importData(cloudRaw)
          : { ok: false };
      if (!r || !r.ok) {
        state.restoring = false;
        return false;
      }
      if (state.username && window.SAVE && typeof window.SAVE.setProfileName === 'function') {
        window.SAVE.setProfileName(state.username);
      }
      setTimeout(function () {
        try {
          if (typeof location !== 'undefined' && typeof location.reload === 'function')
            location.reload();
        } catch (e) {}
      }, 60);
      return true;
    } catch (err) {
      state.restoring = false;
      warn('restoreCloud:', err);
      return false;
    }
  }

  async function readAccount() {
    if (!db || !state.uid) return null;
    const snap = await M.fsMod.getDoc(M.fsMod.doc(db, 'accounts', state.uid));
    return snap.exists() ? snap.data() || null : null;
  }

  /* Cambios que hace el panel sobre la copia de progreso (monedas, objetos,
     mejoras, pase…). Viajan dentro del propio guardado como `panelOps`, cada
     uno con su id, y el juego los suma a su progreso local una sola vez
     (`panelDone`). Así un regalo llega aunque el jugador tenga la partida
     abierta o un progreso más nuevo que la nube. */
  function applyPanelOps(cloudSave) {
    const ops = cloudSave && Array.isArray(cloudSave.panelOps) ? cloudSave.panelOps : [];
    if (!ops.length || !window.SAVE || typeof window.SAVE.applyPanelOps !== 'function') return 0;
    return window.SAVE.applyPanelOps(ops);
  }
  // resetAt del panel que este dispositivo aún no aplicó (0 = nada pendiente).
  function pendingReset(acc) {
    const at = Number(acc && acc.resetAt) || 0;
    if (!at) return 0;
    let applied = 0;
    try {
      applied = Number(localStorage.getItem(RESET_APPLIED_PREFIX + state.uid)) || 0;
    } catch (e) {}
    return at > applied ? at : 0;
  }
  function markResetApplied(at) {
    try {
      localStorage.setItem(RESET_APPLIED_PREFIX + state.uid, String(at));
    } catch (e) {}
  }
  // El panel cambió el nombre: se mueve la reserva y luego se usa el nuevo.
  async function applyPanelName(cloudSave) {
    const want = cloudSave && cloudSave.panelName;
    if (!want || !want.id || !want.name) return;
    const key = 'piovuelo_panel_name_' + state.uid;
    try {
      if (localStorage.getItem(key) === String(want.id)) return;
      localStorage.setItem(key, String(want.id));
    } catch (e) {}
    const name = String(want.name).slice(0, 16);
    if (state.account) {
      const claim = await claimName(name);
      if (claim && claim.taken) return;
    }
    const r = window.SAVE.setProfileName(name);
    if (!r || !r.ok) return;
    state.name = r.name;
    if (state.account) state.username = r.name;
  }

  let accountRetry = null;
  // Escucha la copia de la cuenta: lo que se entregue, quite o reinicie desde
  // el panel se nota en la partida abierta, también en la de un invitado.
  function watchMyAccount(cb) {
    let stopped = false;
    let unsub = null;
    const onDoc = async function (snap) {
      if (stopped || !snap.exists() || state.pending || state.restoring) return;
      if (snap.metadata && (snap.metadata.hasPendingWrites || snap.metadata.fromCache)) return;
      const acc = snap.data() || {};
      const cloudSave = safeParse(acc.save);
      if (!cloudSave) return;
      const reset = pendingReset(acc);
      if (reset) {
        // No se corta un vuelo a la mitad: se espera a que termine.
        if (window.G && window.G.isPlay && window.G.isPlay()) {
          clearTimeout(accountRetry);
          accountRetry = setTimeout(function () {
            onDoc(snap);
          }, 3000);
          return;
        }
        markResetApplied(reset);
        restoreCloud(acc.save);
        return;
      }
      const n = applyPanelOps(cloudSave);
      await applyPanelName(cloudSave);
      if (n) {
        if (state.account) await uploadSave();
        await syncProfile();
        if (typeof cb === 'function') cb(n);
      }
    };
    (async function () {
      await init();
      if (stopped || !state.ready || !db || !state.uid) return;
      unsub = M.fsMod.onSnapshot(
        M.fsMod.doc(db, 'accounts', state.uid),
        { includeMetadataChanges: true },
        function (snap) {
          onDoc(snap).catch(function (err) {
            warn('watchMyAccount:', err);
          });
        },
        function (err) {
          warn('watchMyAccount:', err);
        },
      );
    })().catch(function (err) {
      warn('watchMyAccount init:', err);
    });
    return function () {
      stopped = true;
      clearTimeout(accountRetry);
      if (unsub) unsub();
    };
  }

  async function writeAccount(username) {
    if (!state.account || !db || !state.uid) return false;
    if (!localSave()) return false;
    const ref = M.fsMod.doc(db, 'accounts', state.uid);
    let tooBig = false;
    let held = false;
    let grants = 0;
    // Transacción: si el panel cambió la copia mientras tanto, esos cambios se
    // incorporan antes de subir y nunca se pisan (tampoco al volver de offline).
    const upload = async function (tx) {
      const snap = await tx.get(ref);
      const acc = snap.exists() ? snap.data() || {} : {};
      held = pendingReset(acc) > 0;
      if (held) return;
      grants += applyPanelOps(safeParse(acc.save));
      const save = localSave();
      delete save.panelOps;
      const raw = serializeSave(save);
      tooBig = !raw;
      if (!raw) return;
      const st = saveStats(save);
      const name = String(
        username || state.username || (save.profile && save.profile.name) || 'Jugador',
      ).slice(0, 16);
      tx.set(
        ref,
        {
          uid: state.uid,
          username: name,
          nameKey: nameKey(name),
          save: raw,
          saveLevel: Math.max(1, Math.min(999, Math.floor(Number(save.level) || 1))),
          saveBest: Math.max(0, Math.min(10000000, Math.floor(Number(st.best) || 0))),
          saveFlights: Math.max(0, Math.min(100000000, Math.floor(Number(st.flights) || 0))),
          saveAt: Date.now(),
          updatedAt: M.fsMod.serverTimestamp(),
          schema: ACCOUNT_SCHEMA,
        },
        { merge: true },
      );
    };
    try {
      await M.fsMod.runTransaction(db, upload);
      if (grants) emit('panelgrant', { count: grants });
      if (tooBig) {
        warn('El guardado es demasiado grande para la nube.');
        return false;
      }
      if (held) return false; // lo resuelve watchMyAccount/bootAccount
      state.hasAccount = true;
      state.lastSync = Date.now();
      return true;
    } catch (err) {
      warn('writeAccount:', err);
      return false;
    }
  }

  async function uploadSave() {
    if (!state.account || state.pending || state.restoring) return false;
    if (!featureEnabled('cloudSave')) return false;
    return writeAccount(state.username);
  }

  /* Propiedad de mapas en RTDB: las reglas de las salas pueden comprobar que
     un jugador solo compite con escenarios que realmente ha adquirido. */
  let entTimer = null;
  function entitledMaps() {
    const save = localSave();
    const out = { day: true };
    const owned = save && Array.isArray(save.mapsOwned) ? save.mapsOwned : [];
    owned.forEach(function (e) {
      const id = typeof e === 'string' ? e : e && e.id;
      if (id && /^[a-z0-9_-]{1,32}$/i.test(id)) out[id] = true;
    });
    return out;
  }

  function ownsLocalMap(id) {
    if (!id || id === 'day') return true;
    const save = localSave();
    const owned = save && Array.isArray(save.mapsOwned) ? save.mapsOwned : [];
    return owned.some(function (e) {
      const v = typeof e === 'string' ? e : e && e.id;
      return v === id;
    });
  }

  async function syncEntitlements() {
    if (!state.ready || !rtdb || !state.uid) return false;
    try {
      await M.rtdbMod.set(M.rtdbMod.ref(rtdb, 'entitlements/' + state.uid), {
        maps: entitledMaps(),
        updatedAt: Date.now(),
      });
      return true;
    } catch (err) {
      warn('syncEntitlements:', err);
      return false;
    }
  }
  function scheduleEntitlements() {
    if (!state.ready || !rtdb || !state.uid) return;
    if (entTimer) clearTimeout(entTimer);
    entTimer = setTimeout(function () {
      entTimer = null;
      syncEntitlements();
    }, 1200);
  }

  function scheduleSaveSync() {
    scheduleEntitlements();
    if (!state.account || !state.ready || state.pending || state.restoring) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      uploadSave();
    }, 2500);
  }

  function status() {
    return {
      status: state.status,
      ready: state.ready,
      uid: state.uid,
      name: state.name,
      account: state.account,
      username: state.username,
      hasAccount: state.hasAccount,
      pending: state.pending,
      error: state.error,
      lastSync: state.lastSync,
      configured: configured(),
      online: typeof navigator === 'undefined' || navigator.onLine !== false,
      board: OPT.board || 'global',
    };
  }

  function signedOutFlag() {
    try {
      return localStorage.getItem(SIGNED_OUT_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function setSignedOutFlag(on) {
    try {
      if (on) localStorage.setItem(SIGNED_OUT_KEY, '1');
      else localStorage.removeItem(SIGNED_OUT_KEY);
    } catch (e) {}
  }

  /* Limpia una fila antes de pintarla o guardarla en la caché local. */
  function cleanRow(v, id) {
    if (!v || typeof v !== 'object') return null;
    const best = clampInt(v.best, 0, 10000000);
    if (best <= 0) return null;
    return {
      uid: String(v.uid || id || '').slice(0, 128),
      name:
        String(v.name == null ? 'Jugador' : v.name)
          .replace(/[<>]/g, '')
          .trim()
          .slice(0, 16) || 'Jugador',
      best: best,
      last: clampInt(v.last, 0, 10000000),
      games: clampInt(v.games, 0, 100000000),
      level: clampInt(v.level, 1, 999),
      updatedAt: typeof v.updatedAt === 'number' && isFinite(v.updatedAt) ? v.updatedAt : 0,
      me: !!v.me,
    };
  }

  function cleanRows(rows) {
    if (!Array.isArray(rows)) return [];
    return rows
      .map(function (r) {
        return cleanRow(r, r && r.uid);
      })
      .filter(Boolean)
      .sort(function (a, b) {
        return b.best - a.best || b.last - a.last || a.name.localeCompare(b.name);
      })
      .slice(0, BOARD_CACHE_MAX);
  }

  /* ------------------------------------------------------------------ */
  /* Caché local del ranking (solo lectura si falla la red)              */
  /* ------------------------------------------------------------------ */

  function cacheBoard(board, rows) {
    try {
      localStorage.setItem(
        BOARD_CACHE_KEY,
        JSON.stringify({
          board: String(board || OPT.board || 'global'),
          at: Date.now(),
          rows: cleanRows(rows),
        }),
      );
    } catch (e) {
      /* espacio lleno o modo privado */
    }
  }

  function cachedLeaderboard(boardId) {
    const board = boardId || OPT.board || 'global';
    try {
      const obj = JSON.parse(localStorage.getItem(BOARD_CACHE_KEY) || 'null');
      if (!obj || obj.board !== board || !Array.isArray(obj.rows)) return [];
      return cleanRows(obj.rows).map(function (r) {
        return Object.assign({}, r, {
          me: !!(state.uid && r.uid === state.uid),
        });
      });
    } catch (e) {
      return [];
    }
  }

  function cachedLeaderboardAt(boardId) {
    const board = boardId || OPT.board || 'global';
    try {
      const obj = JSON.parse(localStorage.getItem(BOARD_CACHE_KEY) || 'null');
      return obj && obj.board === board && typeof obj.at === 'number' ? obj.at : 0;
    } catch (e) {
      return 0;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Cola local de vuelos pendientes                                     */
  /* ------------------------------------------------------------------ */

  function readQueue() {
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter((r) => r && typeof r.score === 'number') : [];
    } catch (e) {
      return [];
    }
  }

  function writeQueue(list) {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(list.slice(-QUEUE_MAX)));
    } catch (e) {}
  }

  function enqueue(run) {
    const q = readQueue();
    q.push(run);
    writeQueue(q);
  }

  /* ------------------------------------------------------------------ */
  /* Inicialización perezosa del SDK                                     */
  /* ------------------------------------------------------------------ */

  async function init() {
    if (initPromise) return initPromise;
    if (!configured()) {
      state.status = 'off';
      return status();
    }

    initPromise = (async () => {
      state.status = 'connecting';
      emit('cloudstatus', status());

      const version = CFG.sdkVersion || '11.0.2';
      const base = 'https://www.gstatic.com/firebasejs/' + version + '/';

      const [appMod, authMod, fsMod, rtdbMod, functionsMod] = await Promise.all([
        import(base + 'firebase-app.js'),
        import(base + 'firebase-auth.js'),
        import(base + 'firebase-firestore.js'),
        import(base + 'firebase-database.js'),
        import(base + 'firebase-functions.js'),
      ]);

      /* Reutiliza la app si un reintento ocurre tras un fallo parcial. */
      if (!app) {
        let existing = [];
        try {
          existing = appMod.getApps ? appMod.getApps() : [];
        } catch (e) {
          existing = [];
        }
        app = existing.length ? appMod.getApp() : appMod.initializeApp(CONF);
      }
      auth = authMod.getAuth(app);
      /* El emulador de Auth se conecta ANTES de tocar la persistencia: al
         recargar con una sesión guardada, Firebase intenta restaurarla y, si
         el emulador aún no está conectado, la petición se iría a producción
         con la apiKey de demo y la sesión se perdería. */
      if (CFG.emulators && CFG.emulators.auth) {
        try {
          authMod.connectAuthEmulator(auth, CFG.emulators.auth, {
            disableWarnings: true,
          });
        } catch (e) {
          warn('emulador auth:', e);
        }
      }
      try {
        await authMod.setPersistence(auth, authMod.browserLocalPersistence);
      } catch (e) {
        /* algunos navegadores privados lo bloquean */
      }

      /* Espera a que Firebase restaure la sesión guardada antes de decidir.
         Sin esto, una recarga puede crear un invitado nuevo o no encontrar la
         cuenta, y el progreso de la nube se sobrescribe con uno vacío. */
      try {
        if (typeof authMod.authStateReady === 'function') await authMod.authStateReady(auth);
      } catch (e) {}

      try {
        db = fsMod.initializeFirestore(app, {
          localCache: fsMod.persistentLocalCache({
            tabManager: fsMod.persistentMultipleTabManager(),
          }),
        });
      } catch (e) {
        db = fsMod.getFirestore(app);
      }

      rtdb = rtdbMod.getDatabase(app);
      try {
        rtdbMod.onValue(rtdbMod.ref(rtdb, '.info/serverTimeOffset'), function (snap) {
          const v = Number(snap.val());
          if (isFinite(v)) serverTimeOffset = v;
        });
      } catch (e) {
        warn('serverTimeOffset:', e);
      }
      functions = functionsMod.getFunctions(app, CFG.functionsRegion || 'us-central1');
      M = {
        appMod: appMod,
        authMod: authMod,
        fsMod: fsMod,
        rtdbMod: rtdbMod,
        functionsMod: functionsMod,
      };

      /* Solo para pruebas locales: permite apuntar a los emuladores sin
         tocar la configuración de producción. Auth ya se conectó arriba. */
      if (CFG.emulators) {
        try {
          if (CFG.emulators.firestore) {
            const hp = String(CFG.emulators.firestore).split(':');
            fsMod.connectFirestoreEmulator(db, hp[0], Number(hp[1] || 8080));
          }
        } catch (e) {
          warn('emulador firestore:', e);
        }
        try {
          if (CFG.emulators.database) {
            const hp = String(CFG.emulators.database).split(':');
            rtdbMod.connectDatabaseEmulator(rtdb, hp[0], Number(hp[1] || 9000));
          }
        } catch (e) {
          warn('emulador database:', e);
        }
        try {
          if (CFG.emulators.functions) {
            const hp = String(CFG.emulators.functions).split(':');
            functionsMod.connectFunctionsEmulator(functions, hp[0], Number(hp[1] || 5001));
          }
        } catch (e) {
          warn('emulador functions:', e);
        }
      }

      /* Con la sesión cerrada a propósito no se crea un invitado anónimo:
         el jugador sigue en modo local hasta que vuelva a iniciar sesión. */
      if (!auth.currentUser && !signedOutFlag()) await authMod.signInAnonymously(auth);

      state.name = localProfile().name || 'Jugador';

      authMod.onAuthStateChanged(auth, function (user) {
        state.uid = user ? user.uid : null;
        state.account = !!(user && !user.isAnonymous);
        if (!user) {
          state.ready = false;
          state.status = 'off';
          state.username = '';
          state.hasAccount = false;
        }
      });

      if (!auth.currentUser) {
        state.uid = null;
        state.account = false;
        state.username = '';
        state.hasAccount = false;
        state.ready = false;
        state.status = 'off';
        state.error = null;
        emit('cloudstatus', status());
        return status();
      }

      state.uid = auth.currentUser.uid;
      state.account = !auth.currentUser.isAnonymous;
      if (state.account) {
        /* El nombre de la cuenta se completa al leer accounts/{uid}. */
        state.username = '';
      }

      await ensurePlayer();
      state.ready = true;
      state.status = 'online';
      state.error = null;
      state.lastSync = Date.now();

      emit('cloudready', status());
      emit('cloudstatus', status());

      if (state.account) {
        const boot = await bootAccount();
        if (boot && boot.stop) return status();
      } else {
        state.username = '';
      }

      await syncProfile();
      await syncEntitlements();
      await syncLeaderboard();
      await flushQueue();
      // Los invitados ya no reservan nombres: el nombre solo se fija al crear
      // una cuenta, y la sección para cambiarlo se retiró del perfil.
      if (OPT.presence) startPresence();
      return status();
    })().catch(function (err) {
      state.status = 'error';
      state.ready = false;
      state.error = String((err && err.message) || err);
      initPromise = null; // permite reintentar cuando vuelva la red
      warn('No se pudo inicializar Firebase:', err);
      emit('clouderror', status());
      return status();
    });

    return initPromise;
  }

  /* Reintento real: vuelve a cargar el SDK y la sesión tras un fallo. */
  function retry() {
    if (!configured()) return Promise.resolve(status());
    if (!state.ready || state.status === 'error') {
      initPromise = null;
      state.status = 'connecting';
      state.error = null;
      emit('cloudstatus', status());
    }
    return init();
  }

  /* ------------------------------------------------------------------ */
  /* Perfil                                                              */
  /* ------------------------------------------------------------------ */

  function profilePayload() {
    const s = localSave();
    if (!s) return null;
    const prof = localProfile();
    const st = s.stats || {};
    return {
      uid: state.uid,
      name: prof.name || 'Jugador',
      updatedAt: M.fsMod.serverTimestamp(),
      level: clampInt(s.level, 1, 999),
      xp: clampInt(s.xp, 0, 1000000000),
      coins: clampInt(s.coins, 0, 1000000000),
      parts: clampInt(s.parts, 0, 1000000000),
      shields: clampInt(s.shields, 0, 1000000000),
      best: clampInt(st.best, 0, 10000000),
      flights: clampInt(st.flights, 0, 1000000000),
      pipes: clampInt(st.pipes, 0, 1000000000),
      distance: clampInt(st.dist, 0, 1000000000000),
      coinsGot: clampInt(st.coinsGot, 0, 1000000000),
      timePlayed: clampInt(st.timePlayed, 0, 1000000000000),
      equipped: {
        skin: String(s.skin || ''),
        hat: String(s.hat || ''),
        fx: String(s.fx || ''),
        map: String(s.map || ''),
      },
      schema: 1,
      app: '3.1',
    };
  }

  async function ensurePlayer() {
    const ref = M.fsMod.doc(db, 'players', state.uid);
    const snap = await M.fsMod.getDoc(ref);
    if (snap.exists()) return;
    const payload = profilePayload();
    if (!payload) return;
    payload.createdAt = M.fsMod.serverTimestamp();
    await M.fsMod.setDoc(ref, payload, { merge: true });
  }

  async function syncProfile() {
    if (!state.ready || !db) return false;
    const payload = profilePayload();
    if (!payload) return false;
    try {
      await M.fsMod.setDoc(M.fsMod.doc(db, 'players', state.uid), payload, {
        merge: true,
      });
      state.lastSync = Date.now();
      return true;
    } catch (err) {
      warn('syncProfile:', err);
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Nombres únicos a nivel global                                        */
  /* ------------------------------------------------------------------ */

  function nameKey(name) {
    if (window.SAVE && typeof window.SAVE.nameKey === 'function') return window.SAVE.nameKey(name);
    const nm = String(name == null ? '' : name)
      .replace(/\s+/g, ' ')
      .trim();
    if (!nm) return '';
    let key = nm;
    try {
      key = nm.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    } catch (e) {
      key = nm;
    }
    key = key.toLowerCase().replace(/\s+/g, ' ').trim();
    try {
      return 'n_' + encodeURIComponent(key);
    } catch (e) {
      return '';
    }
  }

  /* Consulta si un nombre está libre. No reserva nada. */
  async function checkName(name) {
    if (!configured()) return { ok: true, available: true, local: true };
    const key = nameKey(name);
    if (!key) return { ok: false, available: false, msg: 'Nombre no válido.' };
    try {
      if (!state.ready) await init();
      if (!state.ready || !db) return { ok: true, available: true, offline: true, key: key };
      const snap = await M.fsMod.getDoc(M.fsMod.doc(db, 'names', key));
      if (!snap.exists()) return { ok: true, available: true, key: key };
      const d = snap.data() || {};
      if (d.uid && d.uid !== state.uid) {
        return {
          ok: false,
          available: false,
          taken: true,
          owner: String(d.name || ''),
          key: key,
        };
      }
      return { ok: true, available: true, mine: true, key: key };
    } catch (err) {
      warn('checkName:', err);
      return {
        ok: true,
        available: true,
        offline: true,
        error: String((err && err.message) || err),
        key: key,
      };
    }
  }

  /* Reserva el nombre de forma transaccional y libera el anterior del mismo
     uid. Si otro jugador ya lo tiene, devuelve { ok:false, taken:true }. */
  async function claimName(name) {
    if (!configured()) return { ok: true, local: true };
    const key = nameKey(name);
    if (!key) return { ok: false, msg: 'Nombre no válido.' };
    try {
      if (!state.ready) await init();
      if (!state.ready || !db || !state.uid) return { ok: true, offline: true, key: key };

      const prev = localProfile();
      const oldKey = prev && prev.name ? nameKey(prev.name) : '';
      let taken = false;
      let owner = '';

      await M.fsMod.runTransaction(db, async function (tx) {
        const newRef = M.fsMod.doc(db, 'names', key);
        const oldRef = oldKey && oldKey !== key ? M.fsMod.doc(db, 'names', oldKey) : null;
        const newSnap = await tx.get(newRef);
        const oldSnap = oldRef ? await tx.get(oldRef) : null;

        if (newSnap.exists()) {
          const d = newSnap.data() || {};
          if (d.uid && d.uid !== state.uid) {
            taken = true;
            owner = String(d.name || '');
            return;
          }
          if (oldSnap && oldSnap.exists() && (oldSnap.data() || {}).uid === state.uid)
            tx.delete(oldRef);
          tx.set(
            newRef,
            {
              key: key,
              name: name,
              uid: state.uid,
              createdAt: d.createdAt || M.fsMod.serverTimestamp(),
              updatedAt: M.fsMod.serverTimestamp(),
            },
            { merge: true },
          );
          return;
        }

        if (oldSnap && oldSnap.exists() && (oldSnap.data() || {}).uid === state.uid)
          tx.delete(oldRef);
        tx.set(newRef, {
          key: key,
          name: name,
          uid: state.uid,
          createdAt: M.fsMod.serverTimestamp(),
          updatedAt: M.fsMod.serverTimestamp(),
        });
      });

      if (taken) return { ok: false, taken: true, owner: owner, key: key };
      return { ok: true, key: key };
    } catch (err) {
      // Sin red no se puede verificar: se permite el guardado local y la UI
      // avisa de que la unicidad global se comprobará al reconectar.
      warn('claimName:', err);
      return {
        ok: true,
        offline: true,
        error: String((err && err.message) || err),
        key: key,
      };
    }
  }

  /* ------------------------------------------------------------------ */
  /* Cuenta: registro, inicio de sesión y progreso completo en la nube   */
  /* ------------------------------------------------------------------ */

  function accountPayloadSummary(save) {
    return summarizeSave(save);
  }

  /* Decide qué hacer al arrancar con una cuenta ya recordada por el SDK. */
  async function bootAccount() {
    let acc = null;
    try {
      acc = await readAccount();
    } catch (err) {
      warn('bootAccount:', err);
    }

    if (!acc) {
      // Cuenta autenticada sin copia en la nube (por ejemplo, creada antes de
      // esta versión): se sube el progreso actual como primera copia.
      state.username = (localProfile().name || 'Jugador').slice(0, 16);
      await writeAccount(state.username);
      return { stop: false };
    }

    state.hasAccount = true;
    state.username = String(acc.username || localProfile().name || 'Jugador').slice(0, 16);
    const cloudRaw = typeof acc.save === 'string' && acc.save ? acc.save : '';
    const cloudSave = safeParse(cloudRaw);
    const local = localSave();

    // El panel de admin marca cada reinicio de progreso con resetAt (ver
    // admin/app.js -> progResetAll/plBulkResetProgress). Es una orden directa
    // y no una simple diferencia de progreso: se aplica siempre, sin comparar
    // nada ni preguntarle al jugador, para que el reinicio nunca se deshaga
    // solo porque este dispositivo todavía tenía el progreso viejo en caché
    // (que es justo lo que pasaba antes: al no coincidir, se le preguntaba
    // "¿cuál progreso quieres?" y si elegía "este dispositivo" volvía a subir
    // el progreso viejo, deshaciendo el reinicio; o, si la respuesta tardaba,
    // cada recarga repetía la misma pregunta sin fin).
    const reset = cloudSave ? pendingReset(acc) : 0;
    if (reset) {
      markResetApplied(reset);
      if (restoreCloud(cloudRaw)) return { stop: true };
    }
    // Lo entregado desde el panel se suma antes de comparar progresos.
    if (applyPanelOps(cloudSave)) emit('panelgrant', { count: 1 });
    await applyPanelName(cloudSave);

    if (!cloudSave) {
      await writeAccount(state.username);
      return { stop: false };
    }
    if (!local) return { stop: false };

    if (JSON.stringify(local) === cloudRaw) return { stop: false };

    // Un dispositivo nuevo (sin partidas) recupera la cuenta sin preguntar.
    if (isFreshSave(local)) {
      if (restoreCloud(cloudRaw)) return { stop: true };
      await writeAccount(state.username);
      return { stop: false };
    }

    const sameDevice = !!(
      local.profile &&
      cloudSave.profile &&
      local.profile.id &&
      local.profile.id === cloudSave.profile.id
    );
    if (sameDevice) {
      // Mismo jugador: el progreso más avanzado manda sin molestar.
      if (compareSaves(local, cloudSave) < 0) {
        if (restoreCloud(cloudRaw)) return { stop: true };
      }
      await writeAccount(state.username);
      return { stop: false };
    }

    // Dos progresos distintos: se pregunta antes de descartar ninguno.
    pendingLogin = {
      username: state.username,
      cloudRaw: cloudRaw,
      local: summarizeSave(local),
      cloud: summarizeSave(cloudSave),
      reason: 'boot',
    };
    state.pending = true;
    emit('accountchoice', {
      reason: 'boot',
      username: state.username,
      local: pendingLogin.local,
      cloud: pendingLogin.cloud,
    });
    return { stop: true };
  }

  async function finishLogin(username) {
    state.pending = false;
    pendingLogin = null;
    // Reclama el nombre antes de cambiarlo en local, para liberar la reserva
    // anterior del mismo uid (por ejemplo, el nombre aleatorio de invitado).
    const claim = await claimName(username);
    if (window.SAVE && typeof window.SAVE.setProfileName === 'function') {
      window.SAVE.setProfileName(username);
    }
    state.name = username;
    state.username = username;
    await writeAccount(username);
    await syncProfile();
    await syncLeaderboard();
    await flushQueue();
    if (OPT.presence) startPresence();
    if (claim && claim.taken) {
      emit('nameconflict', { name: username, owner: claim.owner });
      return { ok: true, warning: 'name_taken' };
    }
    return { ok: true };
  }

  /* Crea una cuenta nueva vinculando la sesión anónima actual (mismo uid),
     de modo que el nombre y el progreso que ya existen no se pierdan. */
  async function register(rawName, password) {
    if (!configured()) return { ok: false, msg: 'La nube no está configurada.' };
    await init();
    const u = cleanUser(rawName);
    if (!u.ok) return u;
    if (!passwordOk(password))
      return {
        ok: false,
        msg: 'La contraseña debe tener entre 6 y 128 caracteres.',
      };
    if (!M || !auth || !db)
      return {
        ok: false,
        msg: 'Sin conexión con la nube. Revisa tu red e inténtalo de nuevo.',
      };
    if (state.account)
      return {
        ok: false,
        msg: 'Ya hay una sesión iniciada. Cierra sesión para crear otra cuenta.',
      };

    setSignedOutFlag(false);
    if (!auth.currentUser) {
      try {
        await M.authMod.signInAnonymously(auth);
      } catch (err) {
        return { ok: false, msg: authMessage(err) };
      }
    }
    state.uid = auth.currentUser.uid;
    state.ready = true;
    state.status = 'online';

    // Comprueba el nombre antes de crear la cuenta: si ya está ocupado no se
    // deja una cuenta huérfana con un correo interno ya gastado.
    const chk = await checkName(u.name);
    if (chk && chk.taken)
      return {
        ok: false,
        msg: 'Ese nombre ya lo usa otro jugador. Elige otro.',
      };
    if (chk && chk.offline)
      return {
        ok: false,
        msg: 'Sin conexión: no se pudo comprobar si el nombre está libre.',
      };

    const email = emailFor(u.name);
    const cred = M.authMod.EmailAuthProvider.credential(email, password);
    try {
      if (auth.currentUser && auth.currentUser.isAnonymous) {
        await M.authMod.linkWithCredential(auth.currentUser, cred);
      } else {
        await M.authMod.createUserWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      return {
        ok: false,
        msg: authMessage(err),
        code: String((err && err.code) || ''),
      };
    }

    state.uid = auth.currentUser.uid;
    state.account = true;
    state.ready = true;
    state.status = 'online';
    state.error = null;
    state.username = u.name;

    const claim = await claimName(u.name);
    if (window.SAVE && typeof window.SAVE.setProfileName === 'function')
      window.SAVE.setProfileName(u.name);
    state.name = u.name;
    await writeAccount(u.name);
    await syncProfile();
    await syncLeaderboard();
    await flushQueue();
    if (OPT.presence) startPresence();
    state.hasAccount = true;
    emit('accountchanged', status());

    if (claim && claim.taken) {
      emit('nameconflict', { name: u.name, owner: claim.owner });
      return { ok: true, username: u.name, warning: 'name_taken' };
    }
    return { ok: true, username: u.name };
  }

  /* Inicia sesión en cualquier dispositivo. Devuelve needsChoice cuando hay
     progreso local y progreso en la nube distintos: la interfaz pregunta. */
  async function login(rawName, password) {
    if (!configured()) return { ok: false, msg: 'La nube no está configurada.' };
    await init();
    const u = cleanUser(rawName);
    if (!u.ok) return u;
    if (!passwordOk(password))
      return { ok: false, msg: 'Escribe tu contraseña (mínimo 6 caracteres).' };
    if (!M || !auth || !db)
      return {
        ok: false,
        msg: 'Sin conexión con la nube. Revisa tu red e inténtalo de nuevo.',
      };

    setSignedOutFlag(false);
    if (
      auth.currentUser &&
      !auth.currentUser.isAnonymous &&
      auth.currentUser.email === emailFor(u.name)
    ) {
      return { ok: true, username: state.username || u.name, already: true };
    }

    if (auth.currentUser) {
      try {
        await M.authMod.signOut(auth);
      } catch (e) {}
    }
    state.ready = false;
    state.status = 'connecting';
    state.error = null;

    try {
      await M.authMod.signInWithEmailAndPassword(auth, emailFor(u.name), password);
    } catch (err) {
      // Si el intento falla, se recupera una sesión de invitado para que el
      // juego y el ranking sigan funcionando sin obligar a nada.
      try {
        if (!auth.currentUser) await M.authMod.signInAnonymously(auth);
        state.uid = auth.currentUser ? auth.currentUser.uid : null;
        state.account = false;
        state.ready = !!state.uid;
        state.status = state.uid ? 'online' : 'off';
      } catch (e2) {
        state.ready = false;
        state.status = 'off';
      }
      return {
        ok: false,
        msg: authMessage(err),
        code: String((err && err.code) || ''),
      };
    }

    state.uid = auth.currentUser.uid;
    state.account = true;
    state.ready = true;
    state.status = 'online';
    state.error = null;

    let acc = null;
    try {
      acc = await readAccount();
    } catch (err) {
      warn('login/readAccount:', err);
    }
    const username = String((acc && acc.username) || u.name).slice(0, 16);
    state.username = username;
    state.hasAccount = !!acc;

    const cloudRaw = acc && typeof acc.save === 'string' && acc.save ? acc.save : '';
    const cloudSave = safeParse(cloudRaw);
    const local = localSave();

    // Mismo reinicio de admin que en bootAccount(): si el panel marcó esta
    // cuenta como reiniciada y este dispositivo aún no lo aplicó, manda sin
    // preguntar (ver el comentario completo en bootAccount).
    const reset = acc && cloudSave ? pendingReset(acc) : 0;
    if (reset) {
      markResetApplied(reset);
      if (restoreCloud(cloudRaw)) return { ok: true, username: username, restored: true };
    }

    if (!cloudSave) {
      const done = await finishLogin(username);
      return {
        ok: true,
        username: username,
        needsChoice: false,
        warning: done.warning,
      };
    }

    const localJson = (function () {
      try {
        return localStorage.getItem('piovuelo_v1') || '';
      } catch (e) {
        return '';
      }
    })();

    if (isFreshSave(local) && localJson !== cloudRaw) {
      if (restoreCloud(cloudRaw)) return { ok: true, username: username, restored: true };
    }
    if (localJson === cloudRaw) {
      const done = await finishLogin(username);
      return {
        ok: true,
        username: username,
        needsChoice: false,
        warning: done.warning,
      };
    }

    pendingLogin = {
      username: username,
      cloudRaw: cloudRaw,
      local: summarizeSave(local),
      cloud: summarizeSave(cloudSave),
      reason: 'login',
    };
    state.pending = true;
    emit('accountchanged', status());
    return {
      ok: true,
      username: username,
      needsChoice: true,
      local: pendingLogin.local,
      cloud: pendingLogin.cloud,
    };
  }

  /* Resuelve la elección de progreso: 'cloud' descarga la copia de la cuenta
     y 'local' sube la copia de este dispositivo. */
  async function resolveLogin(mode) {
    if (!pendingLogin) return { ok: false, msg: 'No hay ningún progreso pendiente.' };
    const p = pendingLogin;
    if (mode === 'cloud') {
      if (restoreCloud(p.cloudRaw)) {
        pendingLogin = null;
        state.pending = false;
        return { ok: true, restoring: true };
      }
      pendingLogin = null;
      state.pending = false;
      return { ok: false, msg: 'No se pudo cargar el progreso de la cuenta.' };
    }
    const done = await finishLogin(p.username);
    setTimeout(function () {
      try {
        if (typeof location !== 'undefined' && typeof location.reload === 'function')
          location.reload();
      } catch (e) {}
    }, 80);
    return { ok: true, warning: done.warning };
  }

  async function logout() {
    if (!state.account) return { ok: false, msg: 'No hay ninguna sesión iniciada.' };
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    await writeAccount(state.username); // última copia antes de salir
    stopPresence();
    try {
      if (M && auth) await M.authMod.signOut(auth);
    } catch (e) {}
    setSignedOutFlag(true);
    pendingLogin = null;
    state.pending = false;
    state.account = false;
    state.username = '';
    state.hasAccount = false;
    state.uid = null;
    state.ready = false;
    state.status = 'off';
    state.error = null;
    emit('accountchanged', status());
    emit('cloudstatus', status());
    return { ok: true };
  }

  function session() {
    return {
      signedIn: !!state.uid,
      uid: state.uid || '',
      account: !!state.account,
      anonymous: !!state.uid && !state.account,
      username: state.username || '',
      name: localProfile().name || 'Jugador',
      hasAccount: !!state.hasAccount,
      pending: !!state.pending,
      configured: configured(),
      status: state.status,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Ranking                                                             */
  /* ------------------------------------------------------------------ */

  function leaderboardPayload(lastScore) {
    const s = localSave() || {};
    const prof = localProfile();
    const st = s.stats || {};
    return {
      uid: state.uid,
      name: prof.name || 'Jugador',
      best: clampInt(st.best, 0, 10000000),
      last: clampInt(lastScore, 0, 10000000),
      games: clampInt(st.flights, 0, 100000000),
      level: clampInt(s.level, 1, 999),
      updatedAt: M.fsMod.serverTimestamp(),
    };
  }

  async function syncLeaderboard(lastScore) {
    if (!state.ready || !db || !state.uid) return false;
    if (!featureEnabled('leaderboard')) return false;
    const board = OPT.board || 'global';
    const ref = M.fsMod.doc(db, 'leaderboards', board, 'entries', state.uid);
    const payload = leaderboardPayload(lastScore);
    const hasLast = typeof lastScore === 'number' && isFinite(lastScore);

    /* No ensuciar el ranking con entradas de 0 puntos antes de jugar. */
    if (payload.best <= 0 && payload.games <= 0) return false;

    try {
      await M.fsMod.runTransaction(db, async function (tx) {
        const snap = await tx.get(ref);
        const prev = snap.exists() ? snap.data() : {};
        const merged = Object.assign({}, payload, {
          best: Math.max(clampInt(prev.best, 0, 10000000), payload.best),
          last: hasLast ? payload.last : clampInt(prev.last, 0, 10000000),
          games: Math.max(clampInt(prev.games, 0, 100000000), payload.games),
          updatedAt: M.fsMod.serverTimestamp(),
        });
        tx.set(ref, merged, { merge: true });
      });
      state.lastSync = Date.now();
      return true;
    } catch (err) {
      warn('syncLeaderboard:', err);
      return false;
    }
  }

  function rowFromDoc(d, source) {
    const v = d.data ? d.data() || {} : d || {};
    const id = (d && d.id) || source || v.uid || '';
    return cleanRow(
      Object.assign({}, v, {
        uid: v.uid || id,
        me: !!(state.uid && (v.uid === state.uid || id === state.uid)),
      }),
      id,
    );
  }

  function topQuery(board, max) {
    return M.fsMod.query(
      M.fsMod.collection(db, 'leaderboards', board, 'entries'),
      M.fsMod.where('best', '>', 0),
      M.fsMod.orderBy('best', 'desc'),
      M.fsMod.limit(clampInt(max || BOARD_CACHE_MAX, 1, 100)),
    );
  }

  async function leaderboard(boardId, max, onError) {
    await init();
    const board = boardId || OPT.board || 'global';
    if (!featureEnabled('leaderboard')) return cachedLeaderboard(board);
    if (!state.ready) {
      const err = new Error(
        state.error ||
          (typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'Sin conexión'
            : 'Firebase no disponible'),
      );
      if (typeof onError === 'function') onError(err);
      return cachedLeaderboard(board);
    }
    try {
      const snap = await M.fsMod.getDocs(topQuery(board, max));
      const rows = snap.docs
        .map(function (d) {
          return rowFromDoc(d);
        })
        .filter(Boolean);
      cacheBoard(board, rows);
      state.lastSync = Date.now();
      return rows;
    } catch (err) {
      warn('leaderboard:', err);
      if (typeof onError === 'function') onError(err);
      return cachedLeaderboard(board);
    }
  }

  function watchLeaderboard(boardId, cb, max, onError) {
    if (typeof cb !== 'function') return function () {};
    const board = boardId || OPT.board || 'global';
    if (!featureEnabled('leaderboard')) {
      cb(cachedLeaderboard(board));
      return function () {};
    }
    init()
      .then(function () {
        if (!state.ready) {
          const err = new Error(
            state.error ||
              (typeof navigator !== 'undefined' && navigator.onLine === false
                ? 'Sin conexión'
                : 'Firebase no disponible'),
          );
          if (typeof onError === 'function') onError(err, cachedLeaderboard(board));
          else cb(cachedLeaderboard(board));
          return;
        }
        stopWatchLeaderboard();
        boardUnsub = M.fsMod.onSnapshot(
          topQuery(board, max),
          function (snap) {
            const rows = snap.docs
              .map(function (d) {
                return rowFromDoc(d);
              })
              .filter(Boolean);
            cacheBoard(board, rows);
            state.lastSync = Date.now();
            cb(rows);
          },
          function (err) {
            warn('watchLeaderboard:', err);
            if (typeof onError === 'function') onError(err, cachedLeaderboard(board));
            else cb(cachedLeaderboard(board));
          },
        );
      })
      .catch(function (err) {
        warn('watchLeaderboard init:', err);
        if (typeof onError === 'function') onError(err, cachedLeaderboard(board));
        else cb(cachedLeaderboard(board));
      });
    return stopWatchLeaderboard;
  }

  function stopWatchLeaderboard() {
    if (boardUnsub) {
      try {
        boardUnsub();
      } catch (e) {}
      boardUnsub = null;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Historial de vuelos                                                 */
  /* ------------------------------------------------------------------ */

  function runPayload(score, pipes, coins, dist, mode, seed) {
    return {
      score: clampInt(score, 0, 10000000),
      pipes: clampInt(pipes, 0, 10000000),
      coins: clampInt(coins, 0, 10000000),
      dist: clampInt(dist, 0, 100000000),
      mode: cleanMode(mode),
      seed: clampInt(seed, 0, 2147483647),
      createdAt: M.fsMod.serverTimestamp(),
      verified: false,
    };
  }

  async function pushRun(run) {
    if (!state.ready || !db || !OPT.runs) return false;
    try {
      const runs = M.fsMod.collection(db, 'players', state.uid, 'runs');
      await M.fsMod.addDoc(runs, run);
      state.lastSync = Date.now();
      return true;
    } catch (err) {
      warn('pushRun:', err);
      return false;
    }
  }

  async function submitRun(score, pipes, coins, dist, mode, seed) {
    const run = {
      score: clampInt(score, 0, 10000000),
      pipes: clampInt(pipes, 0, 10000000),
      coins: clampInt(coins, 0, 10000000),
      dist: clampInt(dist, 0, 100000000),
      mode: cleanMode(mode),
      seed: clampInt(seed, 0, 2147483647),
      date: Date.now(),
    };

    if (!state.ready) {
      if (configured() && OPT.runs) enqueue(run);
      return false;
    }

    const payload = runPayload(run.score, run.pipes, run.coins, run.dist, run.mode, run.seed);
    const ok = await pushRun(payload);
    if (!ok && OPT.runs) enqueue(run);
    await syncProfile();
    await syncLeaderboard(run.score);
    updateLiveBoard();
    return ok;
  }

  async function flushQueue() {
    if (!state.ready) return 0;
    const q = readQueue();
    if (!q.length) return 0;
    const pending = [];
    let sent = 0;
    for (let i = 0; i < q.length; i++) {
      const r = q[i];
      const payload = runPayload(r.score, r.pipes, r.coins, r.dist, r.mode, r.seed);
      const ok = await pushRun(payload);
      if (ok) sent++;
      else pending.push(r);
    }
    writeQueue(pending);
    if (sent) {
      await syncProfile();
      await syncLeaderboard();
      updateLiveBoard();
    }
    return sent;
  }

  /* ------------------------------------------------------------------ */
  /* Presencia y ranking en vivo (Realtime Database)                     */
  /* ------------------------------------------------------------------ */

  function presenceData() {
    const s = localSave() || {};
    const st = s.stats || {};
    return {
      name: state.username || localProfile().name || 'Jugador',
      level: clampInt(s.level, 1, 999),
      online: true,
      lastSeen: Date.now(),
      board: String(OPT.board || 'global').slice(0, 32),
      best: clampInt(st.best, 0, 10000000),
    };
  }

  function startPresence() {
    if (!state.ready || !rtdb || !M) return;
    if (!featureEnabled('presence')) return;
    if (presenceTimer) clearInterval(presenceTimer);
    presenceRef = M.rtdbMod.ref(rtdb, 'presence/' + state.uid);
    try {
      M.rtdbMod.set(presenceRef, presenceData());
      M.rtdbMod.onDisconnect(presenceRef).set({
        name: presenceData().name,
        level: presenceData().level,
        online: false,
        lastSeen: Date.now(),
        board: presenceData().board,
        best: presenceData().best,
      });
    } catch (err) {
      warn('presence:', err);
    }

    presenceTimer = setInterval(
      function () {
        if (document.visibilityState === 'hidden') return;
        try {
          M.rtdbMod.set(presenceRef, presenceData());
        } catch (e) {}
      },
      clampInt(OPT.heartbeatMs, 15000, 300000),
    );

    if (!presenceHooked) {
      presenceHooked = true;
      window.addEventListener('beforeunload', function () {
        try {
          const d = presenceData();
          d.online = false;
          M.rtdbMod.set(presenceRef, d);
        } catch (e) {}
      });
    }

    updateLiveBoard();
  }

  function stopPresence() {
    if (presenceTimer) {
      clearInterval(presenceTimer);
      presenceTimer = null;
    }
    if (presenceRef && M && M.rtdbMod) {
      try {
        const d = presenceData();
        d.online = false;
        M.rtdbMod.set(presenceRef, d);
        M.rtdbMod.onDisconnect(presenceRef).cancel();
      } catch (e) {}
    }
    presenceRef = null;
  }

  function updateLiveBoard() {
    if (!state.ready || !rtdb || !M) return;
    const d = presenceData();
    if (d.best <= 0) return;
    try {
      M.rtdbMod.set(
        M.rtdbMod.ref(rtdb, 'leaderboard_live/' + (OPT.board || 'global') + '/' + state.uid),
        {
          name: d.name,
          best: d.best,
          updatedAt: Date.now(),
        },
      );
    } catch (e) {}
  }

  async function liveLeaderboard(boardId, max) {
    await init();
    if (!state.ready || !rtdb) return [];
    const board = boardId || OPT.board || 'global';
    try {
      const snap = await M.rtdbMod.get(
        M.rtdbMod.query(
          M.rtdbMod.ref(rtdb, 'leaderboard_live/' + board),
          M.rtdbMod.orderByChild('best'),
          M.rtdbMod.limitToLast(clampInt(max || 25, 1, 100)),
        ),
      );
      const out = [];
      snap.forEach(function (child) {
        const v = child.val() || {};
        out.push({
          uid: child.key,
          name: v.name || 'Jugador',
          best: clampInt(v.best, 0, 10000000),
          updatedAt: v.updatedAt || 0,
          me: child.key === state.uid,
        });
      });
      return out.reverse();
    } catch (err) {
      warn('liveLeaderboard:', err);
      return [];
    }
  }

  /* ------------------------------------------------------------------ */
  /* Duelos en tiempo real                                               */
  /* ------------------------------------------------------------------ */

  const DUEL_START_DELAY = 5000; // margen para que ambos clientes reciban el inicio
  // Una sala "esperando" sin invitado y sin actividad por más de esto se
  // considera abandonada (el anfitrión cerró la app) y se libera el código.
  const DUEL_ABANDONED_MS = 20 * 60 * 1000;

  function duelMaps() {
    try {
      if (window.DAT && Array.isArray(DAT.MAPS) && DAT.MAPS.length)
        return DAT.MAPS.map(function (m) {
          return m.id;
        });
    } catch (e) {}
    return null;
  }

  // Hora "real" (servidor) estimada en este dispositivo: úsala para calcular
  // cuentas atrás y comparar contra startAt/updatedAt de una sala de duelo en
  // vez de Date.now(), así no importa si el reloj del móvil está mal puesto.
  function serverNow() {
    return Date.now() + serverTimeOffset;
  }

  function duelDiffs() {
    try {
      if (window.DAT && Array.isArray(DAT.DIFFS) && DAT.DIFFS.length)
        return DAT.DIFFS.map(function (d) {
          return d.id;
        });
    } catch (e) {}
    return null;
  }

  function duelConfig(raw) {
    const opts = { maps: duelMaps(), diffs: duelDiffs() };
    if (window.MP && typeof MP.normalizeConfig === 'function') return MP.normalizeConfig(raw, opts);
    // Respaldo mínimo si mp.js no estuviera cargado (nunca debería ocurrir).
    const src = raw && typeof raw === 'object' ? raw : {};
    const mode = src.mode === 'free' ? 'free' : 'goal';
    const winBy = src.winBy === 'goal' || src.winBy === 'score' ? src.winBy : 'survival';
    return {
      mode: winBy === 'goal' ? 'goal' : mode,
      winBy: winBy,
      pipes: clampInt(src.pipes || 12, 0, 100),
      time: clampInt(src.time || 0, 0, 3600),
      map: String(src.map || 'day').slice(0, 32),
      diff: String(src.diff || 'normal'),
      tools: src.tools !== false,
      enemies: src.enemies !== false,
      powers: src.powers !== false,
      seedMode: src.seedMode === 'manual' ? 'manual' : 'daily',
      seed: clampInt(src.seed || Date.now() % 2147483646, 1, 2147483646),
    };
  }

  function duelSide(uid, name) {
    if (window.MP && typeof MP.emptySide === 'function') return MP.emptySide(uid, name);
    return {
      uid: uid,
      name: name,
      score: 0,
      pipes: 0,
      kills: 0,
      dist: 0,
      alt: 0,
      alive: true,
      finished: false,
      disconnected: false,
      deathAt: 0,
      deathCause: '',
      goalAt: 0,
      finishedBy: '',
      time: 0,
    };
  }

  function cleanDuelCode(code) {
    if (window.MP && typeof MP.cleanCode === 'function') return MP.cleanCode(code);
    return String(code || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
  }

  async function createDuel(config, opts) {
    await init();
    if (!state.ready || !rtdb) throw new Error('Firebase no está conectado');
    if (!featureEnabled('duels')) throw new Error('Los duelos están desactivados temporalmente');
    const cfg = duelConfig(config);
    if (!ownsLocalMap(cfg.map)) throw new Error('Ese mapa no está desbloqueado en tu cuenta');
    await syncEntitlements();
    const name = localProfile().name || 'Jugador';
    const fixedCode = opts && opts.code ? cleanDuelCode(opts.code) : '';
    for (let attempt = 0; attempt < (fixedCode ? 1 : 8); attempt++) {
      const code = fixedCode || (window.MP && MP.randomCode ? MP.randomCode() : 'ABC234');
      const now = serverNow();
      const ref = M.rtdbMod.ref(rtdb, 'duels/' + code);
      const result = await M.rtdbMod.runTransaction(ref, function (cur) {
        if (cur) return; // código ocupado: se aborta y se prueba otro
        return {
          code: code,
          seed: cfg.seed,
          state: 'waiting',
          createdAt: now,
          updatedAt: now,
          startAt: 0,
          winner: '',
          config: cfg,
          host: duelSide(state.uid, name),
          guest: null,
        };
      });
      if (result && result.committed && result.snapshot && result.snapshot.exists()) {
        return result.snapshot.val();
      }
    }
    throw new Error('No se pudo crear la sala; inténtalo otra vez');
  }

  // Revancha: los dos jugadores calculan el MISMO código de sala nuevo a partir
  // del de la carrera que acaban de jugar. Quien pulsa primero crea la sala; el
  // otro, al pulsar (o aceptar), entra en ella. No hace falta ningún mensaje
  // extra entre los dos ni cambiar las reglas de la base de datos.
  function rematchCode(code) {
    const alpha = window.MP && MP.ALPHABET ? MP.ALPHABET : 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const src = 'revancha:' + cleanDuelCode(code);
    let h = 2166136261;
    for (let i = 0; i < src.length; i++) {
      h ^= src.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    let out = '';
    for (let i = 0; i < 6; i++) {
      out += alpha.charAt(h % alpha.length);
      h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
      h = (h ^ (h >>> 15)) >>> 0;
    }
    return out;
  }

  async function rematchDuel(oldCode, config) {
    await init();
    if (!state.ready || !rtdb) throw new Error('Firebase no está conectado');
    const code = rematchCode(oldCode);
    let cur = null;
    try {
      cur = await getDuel(code);
    } catch (e) {}
    if (!cur) {
      try {
        return await createDuel(config, { code: code });
      } catch (err) {
        // Si el rival la creó justo ahora, simplemente entramos en ella.
        try {
          cur = await getDuel(code);
        } catch (e) {}
        if (!cur) throw err;
      }
    }
    return await joinDuel(code);
  }

  // Escucha (aparte de watchDuel) la sala de revancha de una carrera.
  function watchRematch(oldCode, cb) {
    if (typeof cb !== 'function') return function () {};
    let stopped = false;
    let unsub = null;
    init().then(function () {
      if (stopped || !state.ready || !rtdb) return;
      unsub = M.rtdbMod.onValue(
        M.rtdbMod.ref(rtdb, 'duels/' + rematchCode(oldCode)),
        function (snap) {
          if (!stopped) cb(snap.exists() ? snap.val() : null);
        },
        function (err) {
          warn('watchRematch:', err);
        },
      );
    });
    return function () {
      stopped = true;
      if (unsub) {
        try {
          unsub();
        } catch (e) {}
        unsub = null;
      }
    };
  }

  async function getDuel(code) {
    await init();
    if (!state.ready || !rtdb) throw new Error('Firebase no está conectado');
    const key = cleanDuelCode(code);
    if (!key || key.length !== 6) throw new Error('Código inválido');
    const snap = await M.rtdbMod.get(M.rtdbMod.ref(rtdb, 'duels/' + key));
    return snap.exists() ? snap.val() : null;
  }

  async function joinDuel(code) {
    await init();
    if (!state.ready || !rtdb) throw new Error('Firebase no está conectado');
    const key = cleanDuelCode(code);
    if (key.length !== 6) throw new Error('Código inválido');
    await syncEntitlements();
    const ref = M.rtdbMod.ref(rtdb, 'duels/' + key);
    const name = localProfile().name || 'Jugador';
    const snap = await M.rtdbMod.get(ref);
    if (!snap.exists()) throw new Error('Sala no encontrada, completa o ya terminada');
    const cur = snap.val();
    // El invitado juega en el mapa que eligió el anfitrión aunque no lo tenga
    // desbloqueado: la sala manda y no se le corta la partida por coleccionismo.
    if (cur.host && cur.host.uid === state.uid) return cur; // reconexión del anfitrión
    if (cur.guest && cur.guest.uid === state.uid) return cur; // reconexión del invitado
    // Sala abandonada: el anfitrión la creó y nunca volvió (cerró la app antes
    // de que alguien se uniera). Sin esto, un código viejo compartido después
    // dejaba al nuevo invitado esperando para siempre a un anfitrión fantasma.
    if (cur.state === 'waiting' && !(cur.guest && cur.guest.uid)) {
      const age = serverNow() - (Number(cur.updatedAt) || Number(cur.createdAt) || 0);
      // Solo el anfitrión puede borrar su propia sala (reglas de RTDB), así
      // que un invitado no puede limpiarla; se trata como si no existiera
      // para no dejarlo esperando para siempre a un anfitrión fantasma.
      if (age > DUEL_ABANDONED_MS) {
        throw new Error('Sala no encontrada, completa o ya terminada');
      }
    }
    // El interruptor de "duelos" solo bloquea unirse a una sala nueva; a quien
    // ya estaba dentro (arriba) se le deja reconectar para no cortarle la carrera.
    if (!featureEnabled('duels')) throw new Error('Los duelos están desactivados temporalmente');
    if (cur.guest && cur.guest.uid) throw new Error('La sala ya está completa');
    if (cur.state === 'finished') throw new Error('La carrera ya terminó');
    const guest = duelSide(state.uid, name);
    const now = serverNow();
    await M.rtdbMod.update(ref, { guest: guest, updatedAt: now });
    return Object.assign({}, cur, { guest: guest, updatedAt: now });
  }

  async function startDuel(code) {
    if (!state.ready || !rtdb) return false;
    const key = cleanDuelCode(code);
    if (key.length !== 6) return false;
    const ref = M.rtdbMod.ref(rtdb, 'duels/' + key);
    try {
      const snap = await M.rtdbMod.get(ref);
      if (!snap.exists()) return false;
      const cur = snap.val();
      if (!cur.host || cur.host.uid !== state.uid) return false; // solo el anfitrión
      if (!cur.guest || !cur.guest.uid) return false; // falta rival
      if (cur.state === 'playing' || cur.state === 'finished') return true;
      const now = serverNow();
      await M.rtdbMod.update(ref, {
        state: 'playing',
        startAt: now + DUEL_START_DELAY,
        updatedAt: now,
      });
      return true;
    } catch (err) {
      warn('startDuel:', err);
      return false;
    }
  }

  function duelWinner(room) {
    if (!room || !room.host || !room.guest) return '';
    const cfg = room.config || {};
    // La resolución moderna entiende supervivencia y estados intermedios.
    // Si aún no hay decisión devolvemos '' y NO caemos al juez antiguo, que
    // declararía ganador al primero que "terminó" (aunque fuera por morir).
    if (window.MP && typeof MP.resolve === 'function') {
      const r = MP.resolve(room.host, room.guest, cfg);
      return r.decided ? r.winner : '';
    }
    if (window.MP && typeof MP.judgeSides === 'function')
      return MP.judgeSides(room.host, room.guest);
    return '';
  }

  // ¿Los dos lados han terminado? (muerte o meta/tiempo)
  function duelEnded(side) {
    return !!side && (side.alive === false || side.finished === true);
  }

  // Fusiona el progreso recibido sin permitir retrocesos ni resurrecciones.
  function mergeDuelSide(prev, p) {
    const out = Object.assign({}, prev);
    const n = (v) => {
      const x = Number(v);
      return isFinite(x) ? x : 0;
    };
    out.uid = prev.uid;
    out.name = prev.name;
    out.score = Math.max(clampInt(prev.score, 0, 10000000), clampInt(p.score, 0, 10000000));
    out.pipes = Math.max(clampInt(prev.pipes, 0, 10000), clampInt(p.pipes, 0, 10000));
    out.kills = Math.max(clampInt(prev.kills, 0, 10000), clampInt(p.kills, 0, 10000));
    out.dist = Math.max(clampInt(prev.dist, 0, 10000000), clampInt(p.dist, 0, 10000000));
    out.time = Math.max(Math.max(0, n(prev.time)), Math.max(0, n(p.time)));
    const clampF = (v, min, max) => Math.max(min, Math.min(max, n(v)));
    out.alt = clampF(p.alt !== undefined ? p.alt : prev.alt, 0, 1);
    if (prev.alive === false) {
      // Una vez caído no se revive: se conserva la marca de muerte.
      out.alive = false;
      out.finished = true;
      out.deathAt = Math.max(0, n(prev.deathAt));
      out.deathCause = prev.deathCause || 'choque';
      out.finishedBy = prev.finishedBy || 'death';
      out.goalAt = Math.max(0, n(prev.goalAt));
      out.disconnected = prev.disconnected === true;
      return out;
    }
    if (p.disconnected) out.disconnected = true;
    if (p.alive === false) {
      out.alive = false;
      out.finished = true;
      out.deathAt = Math.max(n(p.deathAt), n(prev.deathAt), n(p.time));
      out.deathCause = String(p.deathCause || prev.deathCause || 'choque').slice(0, 16);
      out.finishedBy = 'death';
    } else if (p.finished || prev.finished) {
      out.alive = true;
      out.finished = true;
      out.finishedBy = String(p.finishedBy || prev.finishedBy || 'finish').slice(0, 16);
      if (p.finishedBy === 'goal') {
        out.goalAt = Math.max(n(p.goalAt), n(prev.goalAt), n(p.time));
      } else {
        out.goalAt = Math.max(n(p.goalAt), n(prev.goalAt));
      }
    } else {
      out.alive = prev.alive !== false;
      out.finished = false;
    }
    if (out.goalAt === undefined) out.goalAt = 0;
    return out;
  }

  async function updateDuelProgress(code, progress) {
    if (!state.ready || !rtdb) return false;
    const key = cleanDuelCode(code);
    if (key.length !== 6) return false;
    const ref = M.rtdbMod.ref(rtdb, 'duels/' + key);
    const p = window.MP && MP.sanitizeProgress ? MP.sanitizeProgress(progress) : progress;
    try {
      // Transacción: dos clientes pueden reportar a la vez (o reconectar) sin
      // duplicar el resultado ni pisar el ganador ya decidido.
      const res = await M.rtdbMod.runTransaction(ref, function (cur) {
        if (!cur) return;
        const side =
          cur.host && cur.host.uid === state.uid
            ? 'host'
            : cur.guest && cur.guest.uid === state.uid
              ? 'guest'
              : '';
        if (!side) return;
        const prev = cur[side] || {};
        if (prev.finished && !p.finished) return; // no retroceder un resultado ya enviado
        const next = Object.assign({}, cur);
        next[side] = mergeDuelSide(prev, p);
        next.updatedAt = Date.now();
        if (next.state !== 'finished') {
          if (duelEnded(next.host) && duelEnded(next.guest)) {
            const winner = duelWinner(next);
            next.state = 'finished';
            next.winner = winner || 'draw';
            next.finishedAt = next.updatedAt;
          }
        }
        return next;
      });
      return !!(res && res.committed);
    } catch (err) {
      warn('updateDuelProgress:', err);
      return false;
    }
  }

  // Compatibilidad con la API antigua: solo cambia la puntuación.
  async function updateDuelScore(code, score) {
    const key = cleanDuelCode(code);
    const snap = await getDuel(key);
    if (!snap) return false;
    const side =
      snap.host && snap.host.uid === state.uid
        ? snap.host
        : snap.guest && snap.guest.uid === state.uid
          ? snap.guest
          : null;
    if (!side) return false;
    return updateDuelProgress(key, {
      score: clampInt(score, 0, 10000000),
      pipes: side.pipes || 0,
      dist: side.dist || 0,
      alt: side.alt || 0,
      alive: side.alive !== false,
      finished: !!side.finished,
      time: side.time || 0,
    });
  }

  // Finaliza la partida propia y deja que la sala decida el ganador cuando
  // ambos hayan terminado.
  function finishDuel(code, result) {
    return updateDuelProgress(code, result);
  }

  function watchDuel(code, cb) {
    if (typeof cb !== 'function') return function () {};
    const key = String(code || '')
      .toUpperCase()
      .slice(0, 6);
    init().then(function () {
      if (!state.ready || !rtdb) {
        cb(null);
        return;
      }
      stopWatchDuel();
      duelUnsub = M.rtdbMod.onValue(
        M.rtdbMod.ref(rtdb, 'duels/' + key),
        function (snap) {
          cb(snap.exists() ? snap.val() : null);
        },
        function (err) {
          warn('watchDuel:', err);
          cb(null);
        },
      );
    });
    return stopWatchDuel;
  }

  function stopWatchDuel() {
    if (duelUnsub) {
      try {
        duelUnsub();
      } catch (e) {}
      duelUnsub = null;
    }
  }


  /* ------------------------------------------------------------------ */
  /* Salas de varios jugadores: sala de 4 y Arena de 15 (último en pie)  */
  /* ------------------------------------------------------------------ */
  // RTDB rooms/{CODE}: players/{uid} con el mismo "lado" que un duelo, más
  // joinedAt. Cada jugador escribe SOLO su lado; el que entró primero (y sigue
  // conectado) hace de "motor": abre/cierra el lobby y da por terminada la sala.

  let roomUnsub = null;
  let roomTimer = null;
  let roomDisc = null;
  let roomDiscKey = '';
  let roomLast = null;
  let roomBusy = false;

  function roomRefOf(id) {
    return M.rtdbMod.ref(rtdb, 'rooms/' + id);
  }

  function arenaSettings() {
    const a = (appConfigCache && appConfigCache.arena) || {};
    return {
      max: clampInt(a.max || 15, 4, 15),
      min: clampInt(a.min || 2, 2, 8),
      lobbySec: clampInt(a.lobbySec || 25, 8, 120),
      map: String(a.map || 'day').slice(0, 32),
      diff: String(a.diff || 'normal').slice(0, 16),
      enemies: a.enemies !== false,
      tools: a.tools !== false,
      powers: a.powers !== false,
    };
  }

  function squadAllowed(max) {
    const f = featureEnabled;
    return max > 4 ? f('arena') : f('squad');
  }

  function roomSide(uid, name, now) {
    const side = duelSide(uid, name);
    side.joinedAt = now;
    return side;
  }

  function roomList(snapVal) {
    const out = [];
    const now = serverNow();
    Object.keys(snapVal || {}).forEach(function (id) {
      const r = snapVal[id];
      if (!r || typeof r !== 'object') return;
      const players = r.players && typeof r.players === 'object' ? r.players : {};
      const count = Object.keys(players).length;
      out.push({
        id: id,
        code: String(r.code || id),
        kind: r.kind === 'arena' ? 'arena' : 'squad',
        hostName: String(r.hostName || ''),
        state: String(r.state || 'waiting'),
        count: count,
        max: clampInt(r.max || 4, 2, 15),
        min: clampInt(r.min || 2, 2, 15),
        closed: r.closed === true,
        listed: r.listed === true,
        createdAt: Number(r.createdAt) || 0,
        lobbyEndsAt: Number(r.lobbyEndsAt) || 0,
        startAt: Number(r.startAt) || 0,
        config: r.config || {},
        ageMs: Math.max(0, now - (Number(r.createdAt) || now)),
      });
    });
    return out;
  }

  function roomJoinable(r) {
    return (
      r &&
      r.state === 'waiting' &&
      !r.closed &&
      r.count > 0 &&
      r.count < r.max &&
      r.ageMs < 30 * 60000 &&
      !(r.lobbyEndsAt && r.lobbyEndsAt - serverNow() < 1500)
    );
  }

  async function sweepStaleRooms(list) {
    // Salas vacías o abandonadas: se borran (las reglas lo permiten a cualquiera).
    let n = 0;
    for (let i = 0; i < list.length && n < 3; i++) {
      const r = list[i];
      if (r.count === 0 || r.ageMs > 3600000) {
        n++;
        try {
          await M.rtdbMod.remove(roomRefOf(r.id));
        } catch (e) {}
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Amigos: código personal, solicitudes, presencia e invitaciones      */
  /* ------------------------------------------------------------------ */
  const FR_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function frNeed() {
    if (!state.ready || !rtdb || !M || !state.uid) throw new Error('Conecta con tu cuenta para usar amigos');
    return { r: M.rtdbMod, uid: state.uid };
  }
  function frName() {
    try {
      return String(presenceData().name || 'Jugador').slice(0, 16);
    } catch (e) {
      return 'Jugador';
    }
  }
  async function friendsMyCode() {
    await init();
    const { r, uid } = frNeed();
    const mine = r.ref(rtdb, 'friendMine/' + uid);
    const snap = await r.get(mine);
    if (snap.exists() && typeof snap.val() === 'string') return snap.val();
    for (let i = 0; i < 8; i++) {
      let code = '';
      for (let k = 0; k < 6; k++) code += FR_ALPHA[Math.floor(Math.random() * FR_ALPHA.length)];
      try {
        await r.set(r.ref(rtdb, 'friendCodes/' + code), uid);
        await r.set(mine, code);
        return code;
      } catch (e) {
        /* código ocupado: se intenta con otro */
      }
    }
    throw new Error('No se pudo crear tu código de amigo');
  }
  async function friendsRequest(rawCode) {
    await init();
    const { r, uid } = frNeed();
    const code = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) throw new Error('El código tiene 6 caracteres');
    const t = await r.get(r.ref(rtdb, 'friendCodes/' + code));
    if (!t.exists()) throw new Error('No existe ese código');
    const target = String(t.val());
    if (target === uid) throw new Error('Ese es tu propio código');
    if ((await r.get(r.ref(rtdb, 'friends/' + uid + '/' + target))).exists())
      throw new Error('Ya son amigos');
    // si esa persona ya me envió una solicitud, se acepta directamente
    if ((await r.get(r.ref(rtdb, 'friendReq/' + uid + '/' + target))).exists()) {
      await friendsAccept(target);
      return { accepted: true };
    }
    await r.set(r.ref(rtdb, 'friendReq/' + target + '/' + uid), { name: frName(), at: Date.now() });
    return { accepted: false };
  }
  async function friendsAccept(from) {
    await init();
    const { r, uid } = frNeed();
    const req = await r.get(r.ref(rtdb, 'friendReq/' + uid + '/' + from));
    if (!req.exists()) throw new Error('La solicitud ya no existe');
    const q = req.val() || {};
    await r.set(r.ref(rtdb, 'friends/' + uid + '/' + from), { name: String(q.name || 'Jugador').slice(0, 16), at: Date.now() });
    await r.set(r.ref(rtdb, 'friends/' + from + '/' + uid), { name: frName(), at: Date.now() });
    await r.remove(r.ref(rtdb, 'friendReq/' + uid + '/' + from));
  }
  async function friendsDecline(from) {
    await init();
    const { r, uid } = frNeed();
    await r.remove(r.ref(rtdb, 'friendReq/' + uid + '/' + from));
  }
  async function friendsRemove(fid) {
    await init();
    const { r, uid } = frNeed();
    await r.remove(r.ref(rtdb, 'friends/' + uid + '/' + fid));
  }

  /* --- Reportes de jugadores y registro de errores (v3.24) --- */
  async function reportPlayer(targetUid, targetName, reason, note) {
    await init();
    const { r, uid } = frNeed();
    targetUid = String(targetUid || '');
    if (!targetUid || targetUid === uid) throw new Error('No se puede reportar a este jugador');
    const rs = ['trampas', 'insultos', 'abandona', 'otro'].indexOf(reason) >= 0 ? reason : 'otro';
    await r.set(r.ref(rtdb, 'reports/' + uid + '_' + targetUid), {
      from: uid,
      fromName: frName(),
      target: targetUid,
      targetName: String(targetName || 'Jugador').slice(0, 16),
      reason: rs,
      note: String(note || '').slice(0, 140),
      at: Date.now(),
      status: 'open',
    });
    return true;
  }
  let errSent = 0;
  const errSeen = {};
  function logClientError(msg, src) {
    try {
      msg = String(msg || '').slice(0, 200);
      if (!msg || errSent >= 5 || errSeen[msg]) return;
      if (!state.ready || !rtdb || !M) return;
      errSeen[msg] = 1;
      errSent++;
      const r = M.rtdbMod;
      const rec = { msg: msg, at: Date.now() };
      if (src) rec.src = String(src).slice(0, 120);
      const v = String((window.PIO_VERSION || '')).slice(0, 16);
      if (v) rec.v = v;
      r.set(r.push(r.ref(rtdb, 'clientErrors')), rec).catch(function () {});
    } catch (e) {
      /* nunca romper por registrar */
    }
  }
  window.addEventListener('error', function (e) {
    logClientError(e && e.message, (e && e.filename ? String(e.filename).split('/').pop() : '') + ':' + ((e && e.lineno) || 0));
  });
  window.addEventListener('unhandledrejection', function (e) {
    const rs = e && e.reason;
    logClientError('Promesa: ' + ((rs && rs.message) || rs), '');
  });


  /* --- Clanes (v3.26): hasta 20 jugadores, meta semanal común --- */
  const CLAN_MAX = 20;
  function clanCode() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let c = '';
    for (let i = 0; i < 6; i++) c += abc[Math.floor(Math.random() * abc.length)];
    return c;
  }
  async function clanMine() {
    await init();
    const { r, uid } = frNeed();
    const v = (await r.get(r.ref(rtdb, 'clanMine/' + uid))).val();
    return v ? String(v) : '';
  }
  async function clanCreate(name, wk, coins) {
    await init();
    const { r, uid } = frNeed();
    name = String(name || '').trim().slice(0, 16);
    if (name.length < 2) throw new Error('El nombre del clan necesita al menos 2 letras');
    if (await clanMine()) throw new Error('Ya estás en un clan');
    for (let i = 0; i < 5; i++) {
      const cid = clanCode();
      try {
        await r.set(r.ref(rtdb, 'clans/' + cid + '/info'), { name: name, owner: uid, ownerName: frName(), at: Date.now() });
      } catch (e) {
        continue;
      }
      await r.set(r.ref(rtdb, 'clans/' + cid + '/members/' + uid), { name: frName(), coins: Math.max(0, Math.floor(coins || 0)), wk: wk });
      await r.set(r.ref(rtdb, 'clanMine/' + uid), cid);
      return cid;
    }
    throw new Error('No se pudo crear el clan, intenta otra vez');
  }
  async function clanJoin(code, wk, coins) {
    await init();
    const { r, uid } = frNeed();
    const cid = String(code || '').trim().toUpperCase();
    if (cid.length < 4) throw new Error('Escribe el código del clan');
    if (await clanMine()) throw new Error('Ya estás en un clan');
    const snap = await r.get(r.ref(rtdb, 'clans/' + cid));
    const v = snap.val();
    if (!v || !v.info) throw new Error('No existe un clan con ese código');
    if (Object.keys(v.members || {}).length >= CLAN_MAX) throw new Error('El clan está lleno (máx. ' + CLAN_MAX + ')');
    await r.set(r.ref(rtdb, 'clans/' + cid + '/members/' + uid), { name: frName(), coins: Math.max(0, Math.floor(coins || 0)), wk: wk });
    await r.set(r.ref(rtdb, 'clanMine/' + uid), cid);
    return cid;
  }
  async function clanLeave() {
    await init();
    const { r, uid } = frNeed();
    const cid = await clanMine();
    if (!cid) return;
    await r.set(r.ref(rtdb, 'clans/' + cid + '/members/' + uid), null);
    await r.set(r.ref(rtdb, 'clanMine/' + uid), null);
    const left = (await r.get(r.ref(rtdb, 'clans/' + cid + '/members'))).val();
    if (!left) await r.set(r.ref(rtdb, 'clans/' + cid), null).catch(function () {});
  }
  let clanSyncAt = 0;
  async function clanSync(wk, coins, soft) {
    if (soft && (Date.now() - clanSyncAt < 60000 || !state.uid)) return;
    clanSyncAt = Date.now();
    await init();
    const { r, uid } = frNeed();
    const cid = await clanMine();
    if (!cid) return;
    await r.set(r.ref(rtdb, 'clans/' + cid + '/members/' + uid), { name: frName(), coins: Math.max(0, Math.min(1000000, Math.floor(coins || 0))), wk: wk });
  }
  function clanWatch(cb) {
    let un = null;
    let stopped = false;
    init()
      .then(async () => {
        const { r } = frNeed();
        const cid = await clanMine();
        if (stopped) return;
        if (!cid) return cb(null);
        un = r.onValue(r.ref(rtdb, 'clans/' + cid), (snap) => {
          const v = snap.val();
          if (!v || !v.info) return cb(null);
          cb({ id: cid, info: v.info, members: Object.keys(v.members || {}).map((id) => Object.assign({ uid: id }, v.members[id])) });
        });
      })
      .catch((e) => {
        warn('clanWatch:', e);
        cb(null);
      });
    return function () {
      stopped = true;
      if (un) un();
    };
  }

  /* --- Soporte: sugerencias y problemas (v3.26) --- */
  async function supportSend(kind, text) {
    await init();
    const { r, uid } = frNeed();
    const k = ['sugerencia', 'problema', 'otro'].indexOf(kind) >= 0 ? kind : 'otro';
    text = String(text || '').trim().slice(0, 300);
    if (text.length < 5) throw new Error('Cuéntanos un poco más (mínimo 5 letras)');
    const rec = { kind: k, text: text, at: Date.now(), status: 'open', fromName: frName() };
    if (window.PIO_VERSION) rec.v = String(window.PIO_VERSION).slice(0, 16);
    await r.set(r.push(r.ref(rtdb, 'support/' + uid)), rec);
    return true;
  }
  async function supportMine() {
    await init();
    const { r, uid } = frNeed();
    const v = (await r.get(r.ref(rtdb, 'support/' + uid))).val() || {};
    return Object.keys(v)
      .map((id) => Object.assign({ id: id }, v[id]))
      .sort((a, b) => (b.at || 0) - (a.at || 0))
      .slice(0, 10);
  }

  async function friendsInvite(fid, roomCode, kind) {
    await init();
    const { r, uid } = frNeed();
    await r.set(r.ref(rtdb, 'invites/' + fid + '/' + uid), {
      code: String(roomCode || '').toUpperCase().slice(0, 8),
      kind: kind === 'arena' ? 'arena' : kind === 'squad' ? 'squad' : 'duel',
      name: frName(),
      at: Date.now(),
    });
  }
  async function friendsDismissInvite(from) {
    try {
      const { r, uid } = frNeed();
      await r.remove(r.ref(rtdb, 'invites/' + uid + '/' + from));
    } catch (e) {
      /* nada */
    }
  }
  // Escucha amigos, solicitudes, invitaciones y la presencia de cada amigo.
  function friendsWatch(cb) {
    let stopped = false;
    const unsubs = [];
    const presUn = {};
    const st = { friends: {}, requests: [], invites: [], pres: {} };
    let r = null;
    let uid = null;
    const emit = () => {
      if (stopped) return;
      const now = Date.now();
      cb({
        friends: Object.keys(st.friends)
          .map((id) => {
            const p = st.pres[id] || {};
            const on = p.online === true && now - (Number(p.lastSeen) || 0) < 180000;
            return {
              uid: id,
              name: String(p.name || st.friends[id].name || 'Jugador'),
              level: Number(p.level) || 1,
              online: on,
              lastSeen: Number(p.lastSeen) || 0,
            };
          })
          .sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || a.name.localeCompare(b.name)),
        requests: st.requests,
        invites: st.invites.filter((i) => now - i.at < 300000),
      });
    };
    init()
      .then(() => {
        if (stopped) return;
        ({ r, uid } = frNeed());
        unsubs.push(
          r.onValue(r.ref(rtdb, 'friends/' + uid), (snap) => {
            st.friends = snap.val() || {};
            Object.keys(st.friends).forEach((id) => {
              if (presUn[id]) return;
              presUn[id] = r.onValue(r.ref(rtdb, 'presence/' + id), (ps) => {
                st.pres[id] = ps.val() || {};
                emit();
              });
            });
            Object.keys(presUn).forEach((id) => {
              if (!st.friends[id]) {
                presUn[id]();
                delete presUn[id];
              }
            });
            emit();
          }),
        );
        unsubs.push(
          r.onValue(r.ref(rtdb, 'friendReq/' + uid), (snap) => {
            const v = snap.val() || {};
            st.requests = Object.keys(v).map((id) => ({ uid: id, name: String(v[id].name || 'Jugador'), at: Number(v[id].at) || 0 }));
            emit();
          }),
        );
        unsubs.push(
          r.onValue(r.ref(rtdb, 'invites/' + uid), (snap) => {
            const v = snap.val() || {};
            st.invites = Object.keys(v).map((id) => ({
              from: id,
              name: String(v[id].name || 'Jugador'),
              code: String(v[id].code || ''),
              kind: String(v[id].kind || 'duel'),
              at: Number(v[id].at) || 0,
            }));
            emit();
          }),
        );
      })
      .catch((e) => warn('friendsWatch:', e));
    return function () {
      stopped = true;
      unsubs.forEach((u) => {
        try {
          u();
        } catch (e) {}
      });
      Object.keys(presUn).forEach((id) => {
        try {
          presUn[id]();
        } catch (e) {}
      });
    };
  }

  async function createRoom(opts) {
    await init();
    if (!state.ready || !rtdb) throw new Error('Firebase no está conectado');
    const o = opts || {};
    const kind = o.kind === 'arena' ? 'arena' : 'squad';
    const as = arenaSettings();
    const max = kind === 'arena' ? as.max : clampInt(o.max || 4, 3, 4);
    if (!squadAllowed(max)) throw new Error('Este modo está desactivado temporalmente');
    const base =
      kind === 'arena'
        ? {
            mode: 'free',
            winBy: 'survival',
            pipes: 0,
            time: 0,
            map: as.map,
            diff: as.diff,
            enemies: as.enemies,
            tools: as.tools,
            powers: as.powers,
            seedMode: 'manual',
            seed: 1 + Math.floor(Math.random() * 2147483000),
          }
        : o.config || {};
    if (kind === 'arena' && !ownsLocalMap(base.map)) base.map = 'day';
    const cfg = duelConfig(base);
    if (!ownsLocalMap(cfg.map)) throw new Error('Ese mapa no está desbloqueado en tu cuenta');
    await syncEntitlements();
    const name = localProfile().name || 'Jugador';
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = window.MP && MP.randomCode ? MP.randomCode() : 'ABC234';
      const now = serverNow();
      const players = {};
      players[state.uid] = roomSide(state.uid, name, now);
      const room = {
        code: code,
        kind: kind,
        host: state.uid,
        hostName: String(name).slice(0, 16),
        state: 'waiting',
        max: max,
        min: kind === 'arena' ? as.min : 2,
        listed: kind === 'arena' || o.listed === true,
        createdAt: now,
        updatedAt: now,
        startAt: 0,
        lobbyEndsAt: 0,
        lobbyMs: (kind === 'arena' ? as.lobbySec : 12) * 1000,
        winner: '',
        seed: cfg.seed,
        config: cfg,
        players: players,
      };
      const result = await M.rtdbMod.runTransaction(roomRefOf(code), function (cur) {
        if (cur) return;
        return room;
      });
      if (result && result.committed && result.snapshot && result.snapshot.exists()) {
        return result.snapshot.val();
      }
    }
    throw new Error('No se pudo crear la sala; inténtalo otra vez');
  }

  async function getRoom(code) {
    await init();
    if (!state.ready || !rtdb) return null;
    const key = cleanDuelCode(code);
    if (key.length !== 6) return null;
    const snap = await M.rtdbMod.get(roomRefOf(key));
    return snap.exists() ? snap.val() : null;
  }

  async function joinRoom(code) {
    await init();
    if (!state.ready || !rtdb) throw new Error('Firebase no está conectado');
    const key = cleanDuelCode(code);
    const cur = await getRoom(key);
    if (!cur) throw new Error('No existe esa sala');
    if (!squadAllowed(Number(cur.max) || 4)) throw new Error('Este modo está desactivado temporalmente');
    if (cur.players && cur.players[state.uid]) return cur; // ya estabas dentro
    if (cur.closed) throw new Error('La sala fue cerrada');
    if (cur.state !== 'waiting') throw new Error('La partida ya empezó');
    const count = Object.keys(cur.players || {}).length;
    if (count >= (Number(cur.max) || 4)) throw new Error('La sala está llena');
    await syncEntitlements();
    const name = localProfile().name || 'Jugador';
    try {
      await M.rtdbMod.set(
        M.rtdbMod.ref(rtdb, 'rooms/' + key + '/players/' + state.uid),
        roomSide(state.uid, name, serverNow()),
      );
    } catch (err) {
      const again = await getRoom(key);
      if (again && again.players && again.players[state.uid]) return again;
      if (!again) throw new Error('No existe esa sala');
      if (again.state !== 'waiting') throw new Error('La partida ya empezó');
      throw new Error('La sala está llena');
    }
    const after = await getRoom(key);
    // Aforo: las reglas no pueden contar jugadores, así que si entraron más de
    // los permitidos a la vez, quien llegó el último sale.
    if (after && after.players) {
      const list = window.MP ? MP.multiPlayers(after) : [];
      const idx = list.findIndex(function (p) {
        return p.uid === state.uid;
      });
      if (idx >= (Number(after.max) || 4)) {
        try {
          await M.rtdbMod.remove(M.rtdbMod.ref(rtdb, 'rooms/' + key + '/players/' + state.uid));
        } catch (e) {}
        throw new Error('La sala está llena');
      }
    }
    return after;
  }

  // Arena: entra en una sala pública con hueco o crea una nueva. Sin código.
  async function quickArena() {
    await init();
    if (!state.ready || !rtdb) throw new Error('Firebase no está conectado');
    if (!featureEnabled('arena')) throw new Error('La Arena está desactivada temporalmente');
    for (let round = 0; round < 2; round++) {
      let list = [];
      try {
        const snap = await M.rtdbMod.get(
          M.rtdbMod.query(
            M.rtdbMod.ref(rtdb, 'rooms'),
            M.rtdbMod.orderByChild('listed'),
            M.rtdbMod.equalTo(true),
            M.rtdbMod.limitToLast(60),
          ),
        );
        list = roomList(snap.exists() ? snap.val() : {});
      } catch (err) {
        warn('quickArena list:', err);
      }
      sweepStaleRooms(list);
      const open = list
        .filter(function (r) {
          return r.kind === 'arena' && roomJoinable(r);
        })
        .sort(function (a, b) {
          return b.count - a.count || a.createdAt - b.createdAt;
        });
      for (let i = 0; i < open.length; i++) {
        try {
          return await joinRoom(open[i].id);
        } catch (e) {
          /* llena o empezada: se prueba la siguiente */
        }
      }
      if (round === 0) await new Promise((res) => setTimeout(res, 150 + Math.random() * 600));
    }
    return await createRoom({ kind: 'arena' });
  }

  function watchPublicRooms(cb) {
    if (typeof cb !== 'function') return function () {};
    let unsub = null;
    let stopped = false;
    init().then(function () {
      if (stopped) return;
      if (!state.ready || !rtdb) {
        cb([]);
        return;
      }
      unsub = M.rtdbMod.onValue(
        M.rtdbMod.query(
          M.rtdbMod.ref(rtdb, 'rooms'),
          M.rtdbMod.orderByChild('listed'),
          M.rtdbMod.equalTo(true),
          M.rtdbMod.limitToLast(60),
        ),
        function (snap) {
          const all = roomList(snap.exists() ? snap.val() : {});
          sweepStaleRooms(all);
          cb(
            all
              .filter(function (r) {
                return r.state === 'waiting' && !r.closed && r.count > 0 && r.ageMs < 30 * 60000;
              })
              .sort(function (a, b) {
                return b.count - a.count;
              }),
          );
        },
        function (err) {
          warn('watchPublicRooms:', err);
          cb([]);
        },
      );
    });
    return function () {
      stopped = true;
      if (unsub) {
        try {
          unsub();
        } catch (e) {}
        unsub = null;
      }
    };
  }

  function stopWatchRoom() {
    if (roomUnsub) {
      try {
        roomUnsub();
      } catch (e) {}
      roomUnsub = null;
    }
    if (roomTimer) {
      clearInterval(roomTimer);
      roomTimer = null;
    }
    roomLast = null;
  }

  async function disarmRoomDisconnect() {
    if (roomDisc) {
      try {
        await roomDisc.cancel();
      } catch (e) {}
      roomDisc = null;
      roomDiscKey = '';
    }
  }

  async function armRoomDisconnect(id, phase) {
    if (!state.ready || !rtdb || !id) return false;
    const k = id + ':' + phase;
    if (roomDisc && roomDiscKey === k) return true;
    try {
      await disarmRoomDisconnect();
      const ref = M.rtdbMod.ref(rtdb, 'rooms/' + id + '/players/' + state.uid);
      const od = M.rtdbMod.onDisconnect(ref);
      if (phase === 'waiting') await od.remove();
      else if (phase === 'playing')
        await od.update({
          disconnected: true,
          alive: false,
          finished: true,
          deathCause: 'desconexión',
          finishedBy: 'disconnect',
        });
      else return false;
      roomDisc = od;
      roomDiscKey = k;
      return true;
    } catch (err) {
      warn('armRoomDisconnect:', err);
      return false;
    }
  }

  // Motor de la sala: solo lo ejecuta el jugador "al mando". Cada escritura es
  // idempotente, así que si dos clientes coinciden durante un cambio de mando
  // el resultado es el mismo.
  async function driveRoom(id, room) {
    if (roomBusy || !room || !window.MP) return;
    if (room.closed) return;
    if (!room.players || !room.players[state.uid]) return;
    const now = serverNow();
    try {
      if (room.state === 'waiting') {
        if (MP.multiStarter(room) !== state.uid) return;
        const plan = MP.multiStarterPlan(room, now);
        if (!plan) return;
        roomBusy = true;
        const patch = Object.assign({ updatedAt: now }, plan.patch);
        if (plan.start) patch.listed = false;
        await M.rtdbMod.update(roomRefOf(id), patch);
      } else if (room.state === 'playing') {
        const startAt = Number(room.startAt) || 0;
        if (startAt && now < startAt) return;
        const over = MP.multiOver(room);
        // Seguridad: una partida que dura más de 25 min se da por terminada.
        const stale = startAt && now - startAt > 25 * 60000;
        if (!over.over && !stale) return;
        if (MP.multiStarter(room) !== state.uid && !stale) {
          // Si el que manda tarda más de 4 s en cerrar, cualquiera puede.
          if (!over.over || now - (Number(room.updatedAt) || 0) < 4000) return;
        }
        roomBusy = true;
        const order = (over.order || []).join(',').slice(0, 690);
        await M.rtdbMod.update(roomRefOf(id), {
          state: 'finished',
          winner: String(over.winner || (over.order || [])[0] || '').slice(0, 40),
          order: order,
          finishedAt: now,
          updatedAt: now,
        });
      }
    } catch (err) {
      warn('driveRoom:', err);
    } finally {
      roomBusy = false;
    }
  }

  // Un jugador "vivo" cuyo reloj lleva más de 15 s sin avanzar (app cerrada o
  // sin red, sin que RTDB haya notado la caída) se trata como desconectado,
  // para que nadie se quede de espectador esperando para siempre.
  let roomSeen = {};
  function roomAdjusted(room) {
    if (!room || room.state !== 'playing' || !room.players) return room;
    const now = Date.now();
    const startAt = Number(room.startAt) || 0;
    let copy = null;
    Object.keys(room.players).forEach(function (u) {
      const p = room.players[u];
      if (!p || u === state.uid) return;
      const seen = roomSeen[u];
      const key = String(p.time) + '|' + String(p.pipes) + '|' + String(p.alive);
      if (!seen || seen.key !== key) {
        roomSeen[u] = { key: key, at: now };
        return;
      }
      const ended = p.alive === false || p.finished === true || p.disconnected === true;
      if (!ended && startAt && serverNow() > startAt + 10000 && now - seen.at > 15000) {
        if (!copy) copy = Object.assign({}, room, { players: Object.assign({}, room.players) });
        copy.players[u] = Object.assign({}, p, {
          alive: false,
          finished: true,
          disconnected: true,
          finishedBy: 'disconnect',
          deathCause: 'sin conexión',
          deathAt: Number(p.time) || 0,
        });
      }
    });
    return copy || room;
  }

  function watchRoom(id, cb) {
    if (typeof cb !== 'function') return function () {};
    const key = String(id || '')
      .toUpperCase()
      .slice(0, 12);
    init().then(function () {
      if (!state.ready || !rtdb) {
        cb(null);
        return;
      }
      stopWatchRoom();
      roomUnsub = M.rtdbMod.onValue(
        roomRefOf(key),
        function (snap) {
          const raw = snap.exists() ? snap.val() : null;
          if (!raw || raw.state !== 'playing') roomSeen = {};
          const room = roomAdjusted(raw);
          roomLast = room;
          if (room && room.players && room.players[state.uid]) {
            if (room.state === 'waiting') armRoomDisconnect(key, 'waiting');
            else if (room.state === 'playing') armRoomDisconnect(key, 'playing');
            else disarmRoomDisconnect();
          }
          cb(room);
          driveRoom(key, room);
        },
        function (err) {
          warn('watchRoom:', err);
          cb(null);
        },
      );
      // Latido: el lobby y el fin de partida avanzan aunque nadie escriba.
      roomTimer = setInterval(function () {
        if (!roomLast) return;
        const adj = roomAdjusted(roomLast);
        if (adj !== roomLast) {
          roomLast = adj;
          cb(adj);
        }
        driveRoom(key, roomLast);
      }, 1000);
    });
    return stopWatchRoom;
  }

  async function updateRoomProgress(id, progress) {
    if (!state.ready || !rtdb || !id) return false;
    const room = roomLast;
    const prev = room && room.players && room.players[state.uid] ? room.players[state.uid] : null;
    if (!prev) return false;
    const p = window.MP && MP.sanitizeProgress ? MP.sanitizeProgress(progress) : progress;
    if (prev.finished && !p.finished) return false;
    const merged = mergeDuelSide(prev, p);
    const patch = {};
    [
      'score',
      'pipes',
      'kills',
      'dist',
      'alt',
      'time',
      'alive',
      'finished',
      'disconnected',
      'deathAt',
      'deathCause',
      'goalAt',
      'finishedBy',
    ].forEach(function (k) {
      if (merged[k] !== undefined && merged[k] !== prev[k]) patch[k] = merged[k];
    });
    if (!Object.keys(patch).length) return true;
    try {
      await M.rtdbMod.update(M.rtdbMod.ref(rtdb, 'rooms/' + id + '/players/' + state.uid), patch);
      return true;
    } catch (err) {
      warn('updateRoomProgress:', err);
      return false;
    }
  }

  async function leaveRoom(id) {
    if (!state.ready || !rtdb || !id) return false;
    const key = String(id).toUpperCase().slice(0, 12);
    try {
      const snap = await M.rtdbMod.get(roomRefOf(key));
      await disarmRoomDisconnect();
      stopWatchRoom();
      if (!snap.exists()) return true;
      const cur = snap.val();
      if (!cur.players || !cur.players[state.uid]) return false;
      const meRef = M.rtdbMod.ref(rtdb, 'rooms/' + key + '/players/' + state.uid);
      if (cur.state === 'waiting') {
        await M.rtdbMod.remove(meRef);
        if (Object.keys(cur.players).length <= 1) {
          try {
            await M.rtdbMod.remove(roomRefOf(key));
          } catch (e) {}
        }
      } else if (cur.state === 'playing') {
        const me = cur.players[state.uid];
        if (me.alive !== false || !me.finished) {
          await M.rtdbMod.update(meRef, {
            alive: false,
            finished: true,
            disconnected: true,
            deathCause: 'desconexión',
            finishedBy: 'disconnect',
            deathAt: Math.max(Number(me.time) || 0, Number(me.deathAt) || 0),
          });
        }
      }
      return true;
    } catch (err) {
      warn('leaveRoom:', err);
      return false;
    }
  }

  // El anfitrión de una sala de 4 la arranca cuando quiere (mínimo 2 dentro).
  async function startRoom(id) {
    if (!state.ready || !rtdb || !id) return false;
    try {
      const cur = await getRoom(id);
      if (!cur || cur.state !== 'waiting' || cur.closed) return false;
      if (!cur.players || !cur.players[state.uid]) return false;
      if (Object.keys(cur.players).length < 2) return false;
      const now = serverNow();
      await M.rtdbMod.update(roomRefOf(String(id).toUpperCase()), {
        state: 'playing',
        startAt: now + 5000,
        lobbyEndsAt: 0,
        listed: false,
        updatedAt: now,
      });
      return true;
    } catch (err) {
      warn('startRoom:', err);
      return false;
    }
  }

  // Quien creó la sala puede echar a un jugador mientras está en espera.
  async function kickFromRoom(id, uid) {
    if (!state.ready || !rtdb || !id || !uid) return false;
    try {
      await M.rtdbMod.remove(M.rtdbMod.ref(rtdb, 'rooms/' + id + '/players/' + uid));
      return true;
    } catch (err) {
      warn('kickFromRoom:', err);
      return false;
    }
  }

  // Si el dispositivo pierde la conexión a mitad de carrera, RTDB marca la
  // caída para que el rival no se quede esperando y no se pueda "escapar" ganando.
  async function armDuelDisconnect(code) {
    if (!state.ready || !rtdb) return false;
    const key = cleanDuelCode(code);
    if (key.length !== 6) return false;
    try {
      const snap = await M.rtdbMod.get(M.rtdbMod.ref(rtdb, 'duels/' + key));
      if (!snap.exists()) return false;
      const cur = snap.val();
      const side =
        cur.host && cur.host.uid === state.uid
          ? 'host'
          : cur.guest && cur.guest.uid === state.uid
            ? 'guest'
            : '';
      if (!side || cur.state !== 'playing') return false;
      disarmDuelDisconnect();
      const sideRef = M.rtdbMod.ref(rtdb, 'duels/' + key + '/' + side);
      duelDisc = M.rtdbMod.onDisconnect(sideRef);
      await duelDisc.update({
        disconnected: true,
        alive: false,
        finished: true,
        deathCause: 'desconexión',
        finishedBy: 'disconnect',
      });
      return true;
    } catch (err) {
      warn('armDuelDisconnect:', err);
      return false;
    }
  }

  function disarmDuelDisconnect() {
    if (duelDisc) {
      try {
        duelDisc.cancel();
      } catch (e) {}
      duelDisc = null;
    }
  }

  async function leaveDuel(code) {
    if (!state.ready || !rtdb) return false;
    const key = cleanDuelCode(code);
    if (key.length !== 6) return false;
    const ref = M.rtdbMod.ref(rtdb, 'duels/' + key);
    try {
      const snap = await M.rtdbMod.get(ref);
      if (!snap.exists()) return true; // la sala ya no está: nada que liberar
      const cur = snap.val();
      const now = Date.now();
      const side =
        cur.host && cur.host.uid === state.uid
          ? 'host'
          : cur.guest && cur.guest.uid === state.uid
            ? 'guest'
            : '';
      if (!side) return false;
      const otherKey = side === 'host' ? 'guest' : 'host';

      if (cur.state === 'playing') {
        // Abandonar la carrera cuenta como caída: nunca se gana por
        // desconectar. El rival que siga vivo gana por supervivencia.
        const me = Object.assign({}, cur[side] || {});
        me.alive = false;
        me.finished = true;
        me.disconnected = true;
        me.finishedBy = 'disconnect';
        me.deathCause = 'desconexión';
        me.deathAt = Math.max(Number(me.time) || 0, Number(me.deathAt) || 0);
        const next = Object.assign({}, cur);
        next[side] = me;
        let winner = duelWinner(next);
        if (!winner) winner = next[otherKey] && next[otherKey].uid ? otherKey : 'draw';
        const patch = {
          state: 'finished',
          winner: winner || 'draw',
          finishedAt: now,
          updatedAt: now,
        };
        patch[side + '/alive'] = false;
        patch[side + '/finished'] = true;
        patch[side + '/disconnected'] = true;
        patch[side + '/finishedBy'] = 'disconnect';
        patch[side + '/deathCause'] = 'desconexión';
        patch[side + '/deathAt'] = me.deathAt;
        await M.rtdbMod.update(ref, patch);
        return true;
      }

      if (side === 'host') {
        await M.rtdbMod.remove(ref); // sala en espera: se cierra
      } else {
        await M.rtdbMod.update(ref, { guest: null, updatedAt: now }); // queda libre
      }
      return true;
    } catch (err) {
      warn('leaveDuel:', err);
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Notificaciones y récords globales de eliminaciones                  */
  /* ------------------------------------------------------------------ */

  async function sendNotification(uid, data) {
    if (!state.ready || !rtdb || !uid) return false;
    try {
      const now = Date.now();
      const ref = M.rtdbMod.ref(rtdb, 'notifications/' + uid);
      const id = M.rtdbMod.push(ref).key;
      await M.rtdbMod.set(M.rtdbMod.ref(rtdb, 'notifications/' + uid + '/' + id), {
        type: String(data.type || 'info').slice(0, 16),
        title: String(data.title || 'Pío Vuelo').slice(0, 64),
        body: String(data.body || '').slice(0, 160),
        from: String(data.from || state.uid).slice(0, 64),
        fromName: String(data.fromName || '').slice(0, 16),
        record: clampInt(data.record, 0, 10000),
        at: now,
        read: false,
      });
      return true;
    } catch (err) {
      warn('sendNotification:', err);
      return false;
    }
  }

  // Récord mundial de eliminaciones con validación monotónica en RTDB.
  async function submitKillRecord(kills) {
    await init();
    if (!state.ready || !rtdb || !state.uid) return { ok: false, reason: 'offline' };
    const k = clampInt(kills, 0, 10000);
    if (k <= 0) return { ok: false, reason: 'empty' };
    const uid = state.uid;
    const name = localProfile().name || 'Jugador';
    const now = Date.now();
    try {
      let previous = null;
      const res = await M.rtdbMod.runTransaction(
        M.rtdbMod.ref(rtdb, 'records/kills'),
        function (cur) {
          const curK = cur ? clampInt(cur.kills, 0, 10000) : 0;
          if (k <= curK) return; // no es récord global: se aborta
          if (cur && cur.uid && cur.uid !== uid) {
            previous = {
              uid: cur.uid,
              name: cur.name || 'Jugador',
              kills: curK,
            };
          }
          return { kills: k, uid: uid, name: name, at: now };
        },
      );
      const isGlobal = !!(res && res.committed);
      if (isGlobal) {
        // Tabla personal + historial + aviso al jugador superado.
        await M.rtdbMod.runTransaction(M.rtdbMod.ref(rtdb, 'recordBoard/' + uid), function (cur) {
          const curK = cur ? clampInt(cur.kills, 0, 10000) : 0;
          if (k <= curK) return;
          return { name: name, kills: k, at: now };
        });
        const histRef = M.rtdbMod.ref(rtdb, 'recordHistory');
        const hid = M.rtdbMod.push(histRef).key;
        await M.rtdbMod.set(M.rtdbMod.ref(rtdb, 'recordHistory/' + hid), {
          uid: uid,
          name: name,
          kills: k,
          at: now,
        });
        if (previous) {
          await sendNotification(previous.uid, {
            type: 'record',
            title: '¡Te han superado el récord!',
            body:
              name + ' ha logrado ' + k + ' eliminaciones (tu récord era ' + previous.kills + ').',
            from: uid,
            fromName: name,
            record: k,
          });
        }
      }
      return { ok: true, global: isGlobal, kills: k, previous: previous };
    } catch (err) {
      warn('submitKillRecord:', err);
      return { ok: false, reason: 'error' };
    }
  }

  async function getKillRecord() {
    await init();
    if (!state.ready || !rtdb) return null;
    try {
      const snap = await M.rtdbMod.get(M.rtdbMod.ref(rtdb, 'records/kills'));
      return snap.exists() ? snap.val() : null;
    } catch (err) {
      warn('getKillRecord:', err);
      return null;
    }
  }

  // Clasificación global de eliminaciones (mejores marcas por jugador).
  async function getKillBoard(limit) {
    await init();
    if (!state.ready || !rtdb) return [];
    try {
      const snap = await M.rtdbMod.get(M.rtdbMod.ref(rtdb, 'recordBoard'));
      if (!snap.exists()) return [];
      const val = snap.val() || {};
      const max = clampInt(limit, 1, 50);
      return Object.keys(val)
        .map(function (uid) {
          const b = val[uid] || {};
          return {
            uid: uid,
            name: String(b.name || 'Jugador').slice(0, 16),
            kills: clampInt(b.kills, 0, 10000),
            at: Math.max(0, Number(b.at) || 0),
          };
        })
        .filter(function (p) {
          return p.kills > 0;
        })
        .sort(function (a, b) {
          return b.kills - a.kills || a.name.localeCompare(b.name);
        })
        .slice(0, max);
    } catch (err) {
      warn('getKillBoard:', err);
      return [];
    }
  }

  /* ------------------------------------------------------------------ */
  /* Config remota, eventos y sanciones (panel admin)                    */
  /* ------------------------------------------------------------------ */

  let appConfigCache = null;
  let appConfigAt = 0;

  function cfgNum(v, lo, hi, def) {
    const n = v === null || v === undefined || v === '' ? NaN : Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def;
  }
  function normalizeAppConfig(raw) {
    const c = raw && typeof raw === 'object' ? raw : {};
    const f = c.features && typeof c.features === 'object' ? c.features : {};
    return {
      coinMul: Math.max(0.1, Math.min(10, Number(c.coinMul) || 1)),
      xpMul: Math.max(0.1, Math.min(10, Number(c.xpMul) || 1)),
      rewardMul: Math.max(0.1, Math.min(10, Number(c.rewardMul) || 1)),
      shopBase: Math.max(1, Math.min(100000, Number(c.shopBase) || 100)),
      // Curva de niveles y bono por jugar. El 0 es válido en xpFlat/playBonus.
      xpBase: cfgNum(c.xpBase, 1, 1000, 70),
      xpCurve: cfgNum(c.xpCurve, 1, 3, 1.45),
      xpFlat: cfgNum(c.xpFlat, 0, 1000, 40),
      playBonus: cfgNum(c.playBonus, 0, 10, 1),
      mpRewardMul: Math.max(0.1, Math.min(5, Number(c.mpRewardMul) || 1)),
      // Interfaz remota (v3.22): banner de portada, modo ligero forzado,
      // secciones apagadas y avisos por panel, todo editable desde el admin.
      ui: (function () {
        const u = c.ui && typeof c.ui === 'object' ? c.ui : {};
        const KINDS = ['shop','maps','missions','pass','home','records','events','news','inventory','help','profile','pvp','friends','clan','album','support'];
        const off = {};
        KINDS.forEach((k) => {
          if (u.sectionsOff && u.sectionsOff[k] === true) off[k] = true;
        });
        const notes = {};
        KINDS.concat(['settings']).forEach((k) => {
          const t = u.panelNotes && u.panelNotes[k];
          if (typeof t === 'string' && t.trim()) notes[k] = t.trim().slice(0, 140);
        });
        const exp = Number(u.homeBannerUntil) || 0;
        return {
          homeBanner: !exp || exp > Date.now() ? String(u.homeBanner || '').slice(0, 90) : '',
          forceLite: u.forceLite === true,
          world: {
            weatherOff: !!(u.world && u.world.weatherOff === true),
            dayNightOff: !!(u.world && u.world.dayNightOff === true),
            faunaOff: !!(u.world && u.world.faunaOff === true),
            draftsOff: !!(u.world && u.world.draftsOff === true),
          },
          sectionsOff: off,
          sectionsMsg: String(u.sectionsMsg || '').slice(0, 120),
          panelNotes: notes,
          themeForce: ['navidad', 'halloween', 'sanvalentin'].indexOf(u.themeForce) >= 0 ? u.themeForce : '',
          themeOff: u.themeOff === true,
          schedule: (Array.isArray(u.schedule) ? u.schedule : [])
            .slice(0, 40)
            .map((e) => ({
              type: ['banner', 'off', 'note', 'lite', 'theme'].indexOf(e && e.type) >= 0 ? e.type : '',
              text: String((e && e.text) || '').slice(0, 140),
              kind: String((e && e.kind) || '').slice(0, 20),
              from: Number(e && e.from) || 0,
              to: Number(e && e.to) || 0,
            }))
            .filter((e) => e.type && e.from > 0 && e.to > e.from),
        };
      })(),
      // Probabilidad (en %) de que la Caja Sorpresa dé una variante dorada
      // en vez de un objeto normal; por defecto el 5% histórico del juego.
      // Number.isFinite evita que un 0 válido (desactivar lo dorado del
      // todo) se confunda con "no vino nada" y se sustituya por el 5.
      goldenChance: Math.max(
        0,
        Math.min(100, Number.isFinite(Number(c.goldenChance)) ? Number(c.goldenChance) : 5),
      ),
      events: c.events !== false,
      maintenance: c.maintenance === true,
      // Mantenimiento por sistema (v3.16.0): permite apagar solo la tienda
      // o solo los mapas sin bloquear el juego entero, más un mensaje
      // personalizado que sustituye al aviso genérico en los tres casos.
      maintenanceShop: c.maintenanceShop === true,
      maintenanceMaps: c.maintenanceMaps === true,
      maintenanceMsg: String(c.maintenanceMsg || '').slice(0, 140),
      notice: String(c.notice || '').slice(0, 160),
      version: String(c.version || '').slice(0, 16),
      minVersion: String(c.minVersion || '').slice(0, 16),
      features: {
        leaderboard: f.leaderboard !== false,
        presence: f.presence !== false,
        cloudSave: f.cloudSave !== false,
        catalog: f.catalog !== false,
        duels: f.duels !== false,
        squad: f.squad !== false,
        arena: f.arena !== false,
      },
      arena: (function (a) {
        a = a && typeof a === 'object' ? a : {};
        return {
          max: Math.max(4, Math.min(15, Math.floor(Number(a.max)) || 15)),
          min: Math.max(2, Math.min(8, Math.floor(Number(a.min)) || 2)),
          lobbySec: Math.max(8, Math.min(120, Math.floor(Number(a.lobbySec)) || 25)),
          map: String(a.map || 'day').slice(0, 32),
          diff: String(a.diff || 'normal').slice(0, 16),
          enemies: a.enemies !== false,
          tools: a.tools !== false,
          powers: a.powers !== false,
        };
      })(c.arena),
      updatedAt: Math.max(0, Number(c.updatedAt) || 0),
    };
  }

  async function fetchAppConfig(force) {
    const now = Date.now();
    if (!force && appConfigCache && now - appConfigAt < 60000) return appConfigCache;
    if (!configured()) return appConfigCache || normalizeAppConfig({});
    try {
      await init();
      if (!state.ready || !db) return appConfigCache || normalizeAppConfig({});
      if (appConfigLive) {
        // La escucha ya trae lo último: solo se recalcula lo que vence por hora.
        appConfigCache = normalizeAppConfig(appConfigLive);
        appConfigAt = now;
        return appConfigCache;
      }
      const snap = await M.fsMod.getDoc(M.fsMod.doc(db, 'config', 'app'));
      if (appConfigLive) return appConfigCache;
      appConfigCache = normalizeAppConfig(snap.exists() ? snap.data() : {});
      appConfigAt = now;
      emit('config', appConfigCache);
      return appConfigCache;
    } catch (err) {
      warn('fetchAppConfig:', err);
      return appConfigCache || normalizeAppConfig({});
    }
  }

  function getAppConfig() {
    return appConfigCache || normalizeAppConfig({});
  }

  let appConfigUnsub = null;
  let appConfigLive = null; // último documento recibido en vivo
  // Tiempo real: precios base, multiplicadores, avisos, mantenimiento e
  // interruptores de función se aplican en cuanto el panel los guarda, sin
  // esperar el refresco de 45s ni recargar la página.
  function watchAppConfig(cb) {
    if (typeof cb !== 'function') return function () {};
    if (!configured()) {
      cb(normalizeAppConfig({}));
      return function () {};
    }
    let stopped = false;
    init()
      .then(function () {
        if (stopped) return;
        if (!state.ready || !db) {
          cb(appConfigCache || normalizeAppConfig({}));
          return;
        }
        if (appConfigUnsub) {
          try {
            appConfigUnsub();
          } catch (e) {}
        }
        appConfigUnsub = M.fsMod.onSnapshot(
          M.fsMod.doc(db, 'config', 'app'),
          function (snap) {
            appConfigLive = snap.exists() ? snap.data() : {};
            appConfigCache = normalizeAppConfig(appConfigLive);
            appConfigAt = Date.now();
            emit('config', appConfigCache);
            cb(appConfigCache);
          },
          function (err) {
            appConfigLive = null;
            warn('watchAppConfig:', err);
          },
        );
      })
      .catch(function (err) {
        warn('watchAppConfig init:', err);
        cb(appConfigCache || normalizeAppConfig({}));
      });
    return function () {
      stopped = true;
      appConfigLive = null;
      if (appConfigUnsub) {
        try {
          appConfigUnsub();
        } catch (e) {}
        appConfigUnsub = null;
      }
    };
  }

  /* Novedades: noticias, información y avisos que publica el panel en
     announcements/{id}. El juego solo lee los activos; los vencidos se
     descartan aquí. Los eventos y el aviso global se suman en la interfaz. */
  const NEWS_TYPES = ['news', 'info', 'event', 'update'];
  const NEWS_LINKS = ['events', 'pass', 'shop', 'missions', 'maps', 'records', 'profile', 'pvp', 'friends', 'clan', 'album', 'home', 'inventory', 'support'];
  function tsToMs(v) {
    if (!v) return 0;
    if (typeof v === 'number') return v;
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (typeof v.seconds === 'number') return v.seconds * 1000;
    return 0;
  }
  function cleanAnnouncement(id, d) {
    d = d || {};
    const type = NEWS_TYPES.indexOf(d.type) !== -1 ? d.type : 'news';
    const link = NEWS_LINKS.indexOf(d.link) !== -1 ? d.link : '';
    return {
      id: String(id).slice(0, 64),
      type: type,
      title: String(d.title || '').slice(0, 80),
      body: String(d.body || '').slice(0, 600),
      icon: String(d.icon || '').slice(0, 8),
      link: link,
      pinned: d.pinned === true,
      createdAt: tsToMs(d.createdAt),
      expiresAt: tsToMs(d.expiresAt),
    };
  }
  function announcementsFromDocs(docs) {
    const now = Date.now();
    return docs
      .map(function (x) {
        return cleanAnnouncement(x.id, x.data());
      })
      .filter(function (n) {
        return n.title && (!n.expiresAt || n.expiresAt > now);
      })
      .sort(function (a, b) {
        return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt - a.createdAt;
      })
      .slice(0, 30);
  }
  let announcementsUnsub = null;
  function watchAnnouncements(cb) {
    if (typeof cb !== 'function') return function () {};
    if (!configured()) {
      cb([]);
      return function () {};
    }
    let stopped = false;
    init()
      .then(function () {
        if (stopped) return;
        if (!state.ready || !db) {
          cb([]);
          return;
        }
        if (announcementsUnsub) {
          try {
            announcementsUnsub();
          } catch (e) {}
        }
        announcementsUnsub = M.fsMod.onSnapshot(
          M.fsMod.query(
            M.fsMod.collection(db, 'announcements'),
            M.fsMod.where('active', '==', true),
          ),
          function (snap) {
            cb(announcementsFromDocs(snap.docs));
          },
          function (err) {
            warn('watchAnnouncements:', err);
          },
        );
      })
      .catch(function (err) {
        warn('watchAnnouncements init:', err);
        cb([]);
      });
    return function () {
      stopped = true;
      if (announcementsUnsub) {
        try {
          announcementsUnsub();
        } catch (e) {}
        announcementsUnsub = null;
      }
    };
  }

  /* Interruptores remotos del panel de administración (config.app.features).
     Antes se guardaban y normalizaban pero ninguna parte del juego los
     consultaba: activarlos o desactivarlos en el panel no tenía efecto
     real. "Activado" por defecto si aún no se cargó la configuración. */
  function featureEnabled(name) {
    const c = appConfigCache;
    if (!c || !c.features) return true;
    return c.features[name] !== false;
  }

  // Repetición automática de eventos: en vez de que el admin tenga que
  // reactivar un evento a mano cada semana, el evento guarda una regla y el
  // cliente calcula si "ahora" cae dentro de una de sus repeticiones.
  // Devuelve null si el evento no tiene (o no entiende) una regla de
  // repetición, para que fetchActiveEvents siga usando start/end como antes.
  function isRecurrenceActiveNow(rec, now) {
    if (!rec || !rec.type || rec.type === 'none') return null;
    if (rec.type === 'weekly') {
      const days = Array.isArray(rec.days) ? rec.days : [];
      if (!days.length) return false;
      const startHour = Math.max(0, Math.min(23, Math.floor(Number(rec.startHour)) || 0));
      const durationHours = Math.max(1, Math.min(24 * 14, Number(rec.durationHours) || 24));
      // Revisa hoy y los días anteriores que podrían seguir activos si la
      // duración cruza la medianoche (p. ej. "todo el fin de semana").
      const lookback = Math.ceil(durationHours / 24) + 1;
      for (let back = 0; back <= lookback; back++) {
        const dayCheck = new Date(now - back * 86400000);
        if (days.indexOf(dayCheck.getDay()) === -1) continue;
        const occStart = new Date(
          dayCheck.getFullYear(),
          dayCheck.getMonth(),
          dayCheck.getDate(),
          startHour,
          0,
          0,
          0,
        ).getTime();
        const occEnd = occStart + durationHours * 3600000;
        if (now >= occStart && now < occEnd) return true;
      }
      return false;
    }
    if (rec.type === 'interval') {
      const anchor = Math.max(0, Number(rec.anchorDate) || 0);
      const everyDays = Math.max(1, Math.min(365, Number(rec.everyDays) || 7));
      const durationHours = Math.max(1, Math.min(24 * 30, Number(rec.durationHours) || 24));
      if (!anchor || now < anchor) return false;
      const cycleMs = everyDays * 86400000;
      const sinceCycleStart = (now - anchor) % cycleMs;
      return sinceCycleStart < durationHours * 3600000;
    }
    return null;
  }
  function sanitizeRecurrence(rec) {
    if (!rec || typeof rec !== 'object' || !rec.type || rec.type === 'none') return null;
    if (rec.type === 'weekly') {
      const days = Array.isArray(rec.days)
        ? rec.days.map((d) => clampInt(d, 0, 6)).filter((d, i, a) => a.indexOf(d) === i)
        : [];
      if (!days.length) return null;
      return {
        type: 'weekly',
        days: days.slice(0, 7),
        startHour: clampInt(rec.startHour, 0, 23),
        durationHours: Math.max(1, Math.min(24 * 14, Number(rec.durationHours) || 24)),
      };
    }
    if (rec.type === 'interval') {
      const anchor = Math.max(0, Number(rec.anchorDate) || 0);
      if (!anchor) return null;
      return {
        type: 'interval',
        anchorDate: anchor,
        everyDays: Math.max(1, Math.min(365, Number(rec.everyDays) || 7)),
        durationHours: Math.max(1, Math.min(24 * 30, Number(rec.durationHours) || 24)),
      };
    }
    return null;
  }
  // Meta comunitaria: todos los jugadores suman al mismo contador mientras el
  // evento está activo (ver contributeEventProgress), y se reparten
  // recompensas por tramos cuando se alcanza cada meta.
  function sanitizeCommunityGoal(cg) {
    if (!cg || typeof cg !== 'object') return null;
    const metric = ['runs', 'pipes', 'coins'].indexOf(cg.metric) !== -1 ? cg.metric : null;
    if (!metric) return null;
    const tiers = (Array.isArray(cg.tiers) ? cg.tiers : [])
      .filter((t) => t && typeof t.at === 'number' && t.at > 0)
      .slice(0, 10)
      .map((t) => ({
        at: clampInt(t.at, 1, 999999999),
        reward: sanitizeSeasonReward(t.reward),
      }))
      .filter((t) => t.reward)
      .sort((a, b) => a.at - b.at);
    if (!tiers.length) return null;
    return { metric, tiers };
  }

  // Convierte un doc crudo de adminEvents en el objeto que consume el juego.
  // Compartido por fetchActiveEvents (lectura única) y watchActiveEvents
  // (tiempo real), para que ambos se comporten exactamente igual.
  function parseEventDoc(d) {
    const e = d.data() || {};
    // Recompensas de catálogo elegidas con el selector múltiple del panel
    // (skins/sombreros/estelas/herramientas concretos, no solo monedas/XP).
    const rewardsRaw = Array.isArray(e.rewards) ? e.rewards : [];
    const rewards = rewardsRaw
      .filter(function (r) {
        return r && ['skin', 'hat', 'fx', 'tool'].indexOf(r.type) !== -1 && r.id;
      })
      .slice(0, 12)
      .map(function (r) {
        return {
          type: String(r.type),
          id: String(r.id).slice(0, 64),
          qty: clampInt(r.qty, 1, 20) || 1,
        };
      });
    const recurrence = sanitizeRecurrence(e.recurrence);
    const exclusiveMapId = e.exclusiveMapId ? String(e.exclusiveMapId).slice(0, 64) : null;
    const communityGoal = sanitizeCommunityGoal(e.communityGoal);
    return {
      id: d.id,
      name: String(e.name || 'Evento').slice(0, 48),
      icon: String(e.icon || '🎉').slice(0, 4),
      desc: String(e.desc || '').slice(0, 160),
      kind: String(e.kind || 'reto').slice(0, 16),
      coins: clampInt(e.coins, 0, 999999),
      xp: clampInt(e.xp, 0, 999999),
      mult: Math.max(1, Math.min(5, Number(e.mult) || 1)),
      rewards: rewards,
      active: e.active !== false,
      start: Math.max(0, Number(e.start) || 0),
      end: Math.max(0, Number(e.end) || 0),
      // Repetición automática (semanal/intervalo): si el evento la
      // define, manda sobre start/end para decidir si está activo
      // ahora mismo, pero start/end se conservan para mostrarlos.
      recurrence: recurrence,
      // Reto especial: mapa exclusivo jugable gratis mientras dura el
      // evento, y/o meta comunitaria con recompensas por tramos.
      exclusiveMapId: exclusiveMapId,
      communityGoal: communityGoal,
    };
  }
  function activeEventsFromDocs(docs, max) {
    const now = Date.now();
    const lim = clampInt(max, 1, 20);
    return docs
      .map(parseEventDoc)
      .filter(function (e) {
        if (!e.active) return false;
        const recActive = isRecurrenceActiveNow(e.recurrence, now);
        if (recActive !== null) return recActive;
        return (!e.start || e.start <= now) && (!e.end || e.end >= now);
      })
      .sort(function (a, b) {
        return (a.start || 0) - (b.start || 0);
      })
      .slice(0, lim);
  }
  async function fetchActiveEvents(max) {
    if (!configured()) return [];
    try {
      await init();
      if (!state.ready || !db) return [];
      const snap = await M.fsMod.getDocs(M.fsMod.collection(db, 'adminEvents'));
      return activeEventsFromDocs(snap.docs, max);
    } catch (err) {
      warn('fetchActiveEvents:', err);
      return [];
    }
  }

  let eventsUnsub = null;
  // Tiempo real: cualquier evento que el panel cree, edite, active/desactive
  // o borre se refleja en el juego en cuanto Firestore lo propaga (sin
  // esperar al refresco periódico ni recargar la página).
  function watchActiveEvents(cb, max) {
    if (typeof cb !== 'function') return function () {};
    if (!configured()) {
      cb([]);
      return function () {};
    }
    let stopped = false;
    init()
      .then(function () {
        if (stopped) return;
        if (!state.ready || !db) {
          cb([]);
          return;
        }
        if (eventsUnsub) {
          try {
            eventsUnsub();
          } catch (e) {}
        }
        eventsUnsub = M.fsMod.onSnapshot(
          M.fsMod.collection(db, 'adminEvents'),
          function (snap) {
            cb(activeEventsFromDocs(snap.docs, max));
          },
          function (err) {
            warn('watchActiveEvents:', err);
          },
        );
      })
      .catch(function (err) {
        warn('watchActiveEvents init:', err);
        cb([]);
      });
    return function () {
      stopped = true;
      if (eventsUnsub) {
        try {
          eventsUnsub();
        } catch (e) {}
        eventsUnsub = null;
      }
    };
  }

  /* Meta comunitaria de un evento: todos los jugadores suman al mismo
     contador (adminEvents/{id}/community/counter), que se crea cuando el
     admin publica el evento y solo se puede incrementar (nunca bajar ni
     sobrescribir), según firestore.rules. Si el documento aún no existe
     (evento viejo sin meta comunitaria, o el admin no la configuró) se
     trata como progreso 0 sin error. */
  async function fetchEventCommunityProgress(eventId) {
    if (!configured() || !eventId) return 0;
    try {
      await init();
      if (!state.ready || !db) return 0;
      const snap = await M.fsMod.getDoc(
        M.fsMod.doc(db, 'adminEvents', String(eventId), 'community', 'counter'),
      );
      if (!snap.exists()) return 0;
      return Math.max(0, Number(snap.data().progress) || 0);
    } catch (err) {
      warn('fetchEventCommunityProgress:', err);
      return 0;
    }
  }
  // Suma la contribución de esta partida a la meta comunitaria del evento.
  // Usa el campo atómico increment() de Firestore: no hace falta leer antes
  // de escribir, así que varios jugadores pueden contribuir a la vez sin
  // pisarse. "Mejor esfuerzo": si falla (sin conexión, reglas, etc.) no
  // rompe el fin de partida, solo se pierde esa contribución puntual.
  // Las reglas aceptan como máximo +50 por escritura: los aportes grandes se
  // reparten en varias (hasta 1000 por partida).
  const COMMUNITY_STEP = 50;
  async function contributeEventProgress(eventId, amount) {
    if (!configured() || !eventId) return;
    let left = Math.max(0, Math.min(1000, Math.floor(Number(amount) || 0)));
    if (!left) return;
    try {
      await init();
      if (!state.ready || !db) return;
      const ref = M.fsMod.doc(db, 'adminEvents', String(eventId), 'community', 'counter');
      while (left > 0) {
        const n = Math.min(COMMUNITY_STEP, left);
        await M.fsMod.updateDoc(ref, {
          progress: M.fsMod.increment(n),
          updatedAt: M.fsMod.serverTimestamp(),
        });
        left -= n;
      }
    } catch (err) {
      warn('contributeEventProgress:', err);
    }
  }

  // Analíticas de compras para el panel de admin: cada compra confirmada
  // suma +1 al contador del objeto y su precio al ingreso virtual
  // acumulado. "Mejor esfuerzo": si falla (sin conexión, reglas) la compra
  // en sí ya se aplicó en el progreso local, solo se pierde ese dato de
  // analítica puntual.
  const PURCHASE_CATALOG_TYPE = {
    skin: 'skins',
    hat: 'hats',
    fx: 'effects',
    map: 'maps',
    tool: 'tools',
    decor: 'decor',
    egg: 'eggs',
  };
  async function recordPurchase(type, id, price) {
    const col = PURCHASE_CATALOG_TYPE[type];
    if (!configured() || !col || !id) return;
    const amount = Math.max(0, Math.min(100000, Math.floor(Number(price) || 0)));
    try {
      await init();
      if (!state.ready || !db) return;
      // updateDoc (no setDoc/merge) a propósito: si el objeto nunca pasó por
      // el panel de admin, su doc en catalog/ todavía no existe, y por
      // reglas de seguridad los jugadores solo pueden INCREMENTAR un doc que
      // ya existe, nunca crear uno (así nadie puede colar un objeto falso en
      // la tienda escribiendo directo a Firestore). Esa compra puntual
      // simplemente no suma a las analíticas hasta que un admin abra y
      // guarde ese objeto una vez en el catálogo.
      await M.fsMod.updateDoc(M.fsMod.doc(db, 'catalog', col, 'items', String(id)), {
        purchases: M.fsMod.increment(1),
        revenue: M.fsMod.increment(amount),
      });
    } catch (err) {
      warn('recordPurchase:', err);
    }
  }

  // Limpia una recompensa de nivel de pase tal como la arma el panel:
  // {xp, reward:{coins,parts,shields,items:[{type,id,qty}]}}. Nunca se confía
  // en el cliente para inventar objetos: solo pasan los tipos conocidos.
  function sanitizeSeasonReward(r) {
    if (!r || typeof r !== 'object') return null;
    const out = {};
    if (r.coins) out.coins = clampInt(r.coins, 0, 999999);
    if (r.parts) out.parts = clampInt(r.parts, 0, 50);
    if (r.shields) out.shields = clampInt(r.shields, 0, 50);
    const items = Array.isArray(r.items) ? r.items : [];
    const cleanItems = items
      .filter(function (it) {
        return it && ['skin', 'hat', 'fx', 'tool'].indexOf(it.type) !== -1 && it.id;
      })
      .slice(0, 12)
      .map(function (it) {
        return {
          type: String(it.type),
          id: String(it.id).slice(0, 64),
          qty: clampInt(it.qty, 1, 20) || 1,
        };
      });
    if (cleanItems.length) out.items = cleanItems;
    return Object.keys(out).length ? out : null;
  }
  function sanitizeSeasonTiers(arr) {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(function (t) {
        return t && typeof t.xp === 'number' && t.xp >= 0;
      })
      .slice(0, 40)
      .map(function (t) {
        return {
          xp: clampInt(t.xp, 0, 9999999),
          reward: sanitizeSeasonReward(t.reward),
        };
      })
      .filter(function (t) {
        return t.reward;
      });
  }

  // Pase y temporada armados desde el panel (editor de niveles con selección
  // múltiple). Si no hay nada configurado, el juego sigue usando sus niveles
  // generados automáticamente (ver DAT.passTiers / DAT.SEASON_TIERS).
  // Convierte el doc seasons/{key} en el objeto que consume el juego.
  // Compartido por fetchActiveSeason (lectura única) y watchActiveSeason
  // (tiempo real).
  function parseSeasonDoc(key, s) {
    s = s || {};
    return {
      key: key,
      name: String(s.name || '').slice(0, 48),
      passName: String(s.passName || '').slice(0, 48),
      icon: String(s.icon || '').slice(0, 8),
      accent: String(s.accent || '').slice(0, 16),
      premiumPrice: s.premiumPrice ? clampInt(s.premiumPrice, 0, 999999) : 0,
      months: String(s.months || '').slice(0, 32),
      year: clampInt(s.year, 2020, 2100) || new Date().getFullYear(),
      tiers: sanitizeSeasonTiers(s.tiers),
      premiumTiers: sanitizeSeasonTiers(s.premiumTiers),
      seasonTiers: sanitizeSeasonTiers(s.seasonTiers),
    };
  }
  // Clave de la temporada de hoy ("2026-winter"), igual que DAT.seasonKey.
  function autoSeasonKey() {
    const d = new Date();
    const m = d.getMonth();
    const t = m >= 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
    return d.getFullYear() + '-' + t;
  }
  async function fetchActiveSeason() {
    if (!configured()) return null;
    try {
      await init();
      if (!state.ready || !db) return null;
      const curSnap = await M.fsMod.getDoc(M.fsMod.doc(db, 'seasons', 'current'));
      let key = curSnap.exists() ? String(curSnap.data().key || '').slice(0, 40) : '';
      const auto = !key;
      if (auto) key = autoSeasonKey();
      const snap = await M.fsMod.getDoc(M.fsMod.doc(db, 'seasons', key));
      if (!snap.exists()) return null;
      // Sin puntero «actual», solo se usa la de hoy si está activa en el panel.
      if (auto && snap.data().active !== true) return null;
      return parseSeasonDoc(key, snap.data());
    } catch (err) {
      warn('fetchActiveSeason:', err);
      return null;
    }
  }

  let seasonCurUnsub = null;
  let seasonDocUnsub = null;
  // Tiempo real: el editor de Pase/Temporada del panel (niveles, precio del
  // Pase Prémium, recompensas) se aplica en cuanto se publica, encadenando
  // dos escuchas: el puntero seasons/current y, cuando cambia, el documento
  // de esa temporada.
  function watchActiveSeason(cb) {
    if (typeof cb !== 'function') return function () {};
    if (!configured()) {
      cb(null);
      return function () {};
    }
    let stopped = false;
    function stopDoc() {
      if (seasonDocUnsub) {
        try {
          seasonDocUnsub();
        } catch (e) {}
        seasonDocUnsub = null;
      }
    }
    init()
      .then(function () {
        if (stopped) return;
        if (!state.ready || !db) {
          cb(null);
          return;
        }
        if (seasonCurUnsub) {
          try {
            seasonCurUnsub();
          } catch (e) {}
        }
        seasonCurUnsub = M.fsMod.onSnapshot(
          M.fsMod.doc(db, 'seasons', 'current'),
          function (curSnap) {
            let key = curSnap.exists() ? String(curSnap.data().key || '').slice(0, 40) : '';
            // Sin puntero «actual»: se usa el pase activo de la temporada de hoy
            // (así los pases generados por adelantado entran solos en su fecha).
            const auto = !key;
            if (auto) key = autoSeasonKey();
            stopDoc();
            seasonDocUnsub = M.fsMod.onSnapshot(
              M.fsMod.doc(db, 'seasons', key),
              function (snap) {
                if (!snap.exists() || (auto && snap.data().active !== true)) {
                  cb(null);
                  return;
                }
                cb(parseSeasonDoc(key, snap.data()));
              },
              function (err) {
                warn('watchActiveSeason (doc):', err);
              },
            );
          },
          function (err) {
            warn('watchActiveSeason (current):', err);
          },
        );
      })
      .catch(function (err) {
        warn('watchActiveSeason init:', err);
        cb(null);
      });
    return function () {
      stopped = true;
      stopDoc();
      if (seasonCurUnsub) {
        try {
          seasonCurUnsub();
        } catch (e) {}
        seasonCurUnsub = null;
      }
    };
  }

  // Catálogo editable desde el panel: precios/visibilidad de objetos que ya
  // existen en el juego, más (para logros y misiones) activar/desactivar, y
  // (para dificultades) los multiplicadores de velocidad/espacio/aparición.
  // Nunca se confía en el cliente para crear objetos nuevos de la nada.
  const CATALOG_TYPES = [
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
  // Convierte un doc de catalog/{type}/items/{id} en la entrada que consume
  // el juego. Compartido por fetchAdminCatalog (lectura única) y
  // watchAdminCatalog (tiempo real).
  function catalogEntryFromDoc(type, d) {
    const v = d.data() || {};
    const id = String(v.id || d.id).slice(0, 64);
    if (type === 'difficulties') {
      // Multiplicadores de dificultad: sin precio ni activo/inactivo, solo
      // el ajuste fino de velocidad/hueco/gravedad/aparición/monedas.
      const clampMul = (n, def) => {
        const x = Number(n);
        return isFinite(x) && x > 0 ? Math.max(0.3, Math.min(3, x)) : def;
      };
      return {
        id: id,
        gapMul: v.gapMul != null ? clampMul(v.gapMul, 1) : undefined,
        speedMul: v.speedMul != null ? clampMul(v.speedMul, 1) : undefined,
        gravityMul: v.gravityMul != null ? clampMul(v.gravityMul, 1) : undefined,
        spawnMul: v.spawnMul != null ? clampMul(v.spawnMul, 1) : undefined,
        coinMul: v.coinMul != null ? clampMul(v.coinMul, 1) : undefined,
      };
    }
    if (type === 'achievements' || type === 'missions') {
      return {
        id: id,
        enabled: v.enabled !== false,
        name: v.name ? String(v.name).slice(0, 64) : undefined,
      };
    }
    const entry = {
      id: id,
      price: Math.max(0, Math.floor(Number(v.price) || 0)),
      enabled: v.enabled !== false,
    };
    if (v.name) entry.name = String(v.name).slice(0, 64);
    if (v.rarity) entry.rarity = String(v.rarity).toLowerCase().slice(0, 16);
    if (v.icon) entry.icon = String(v.icon).slice(0, 8);
    // Campos propios de un objeto nuevo creado desde el panel (solo tienen
    // efecto si el id todavía no existe en el juego).
    if (type === 'skins') {
      ['body', 'wing', 'belly', 'beak', 'cheek'].forEach(function (k) {
        if (v[k]) entry[k] = String(v[k]).slice(0, 16);
      });
      if (v.desc) entry.desc = String(v.desc).slice(0, 160);
    } else if (type === 'hats') {
      if (v.emoji) entry.emoji = String(v.emoji).slice(0, 8);
    } else if (type === 'effects') {
      if (v.color) entry.color = String(v.color).slice(0, 16);
    }
    return entry;
  }
  async function fetchAdminCatalog() {
    if (!configured()) return null;
    try {
      await init();
      if (!state.ready || !db) return null;
      const out = {};
      for (let i = 0; i < CATALOG_TYPES.length; i++) {
        const type = CATALOG_TYPES[i];
        const snap = await M.fsMod.getDocs(M.fsMod.collection(db, 'catalog', type, 'items'));
        out[type] = {};
        snap.docs.forEach(function (d) {
          out[type][String(d.data().id || d.id).slice(0, 64)] = catalogEntryFromDoc(type, d);
        });
      }
      return out;
    } catch (err) {
      warn('fetchAdminCatalog:', err);
      return null;
    }
  }

  let catalogUnsubs = [];
  // Tiempo real: cualquier objeto nuevo, precio, activación o cambio de
  // catálogo (skins, sombreros, efectos, mapas, herramientas, dificultades,
  // logros, misiones...) se aplica en cuanto el panel lo guarda. Son 10
  // colecciones separadas, así que se escuchan todas y se agrupa el aviso al
  // jugador (un pequeño retardo) para no refrescar la tienda 10 veces seguidas
  // cuando el admin guarda varias cosas de golpe o al conectar por primera vez.
  function watchAdminCatalog(cb) {
    if (typeof cb !== 'function') return function () {};
    if (!configured()) return function () {};
    const out = {};
    CATALOG_TYPES.forEach(function (t) {
      out[t] = {};
    });
    // Cada aplicación parte de los valores de fábrica: hay que tener todas las
    // colecciones leídas antes del primer aviso para no aplicar una a medias.
    const loaded = {};
    let notifyTimer = null;
    function scheduleNotify() {
      if (notifyTimer || Object.keys(loaded).length < CATALOG_TYPES.length) return;
      notifyTimer = setTimeout(function () {
        notifyTimer = null;
        cb(out);
      }, 250);
    }
    let stopped = false;
    init()
      .then(function () {
        if (stopped) return;
        if (!state.ready || !db) return;
        stopAll();
        CATALOG_TYPES.forEach(function (type) {
          const unsub = M.fsMod.onSnapshot(
            M.fsMod.collection(db, 'catalog', type, 'items'),
            function (snap) {
              const fresh = {};
              snap.docs.forEach(function (d) {
                fresh[String(d.data().id || d.id).slice(0, 64)] = catalogEntryFromDoc(type, d);
              });
              out[type] = fresh;
              loaded[type] = true;
              scheduleNotify();
            },
            function (err) {
              warn('watchAdminCatalog (' + type + '):', err);
            },
          );
          catalogUnsubs.push(unsub);
        });
      })
      .catch(function (err) {
        warn('watchAdminCatalog init:', err);
      });
    function stopAll() {
      catalogUnsubs.forEach(function (u) {
        try {
          u();
        } catch (e) {}
      });
      catalogUnsubs = [];
    }
    return function () {
      stopped = true;
      if (notifyTimer) {
        clearTimeout(notifyTimer);
        notifyTimer = null;
      }
      stopAll();
    };
  }

  /* Cupones canjeables publicados desde el panel (colección `coupons`).
     Transaccional para que dos canjeos a la vez no dejen pasar más usos de
     los permitidos, y para que el mismo jugador no pueda canjear el mismo
     código dos veces (se guarda un recibo en coupons/{code}/redemptions/{uid}). */
  function normalizeCouponCode(code) {
    return String(code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 24);
  }
  async function redeemCoupon(code) {
    const key = normalizeCouponCode(code);
    if (!key) return { ok: false, msg: 'Código no válido.' };
    if (!configured()) return { ok: false, msg: 'Sin conexión con el servidor.' };
    try {
      await init();
      if (!state.ready || !db || !state.uid)
        return { ok: false, msg: 'Sin conexión con el servidor.' };
      let result = { ok: false, msg: 'Código no válido.' };
      await M.fsMod.runTransaction(db, async function (tx) {
        const couponRef = M.fsMod.doc(db, 'coupons', key);
        const redRef = M.fsMod.doc(db, 'coupons', key, 'redemptions', state.uid);
        const [snap, redSnap] = await Promise.all([tx.get(couponRef), tx.get(redRef)]);
        if (!snap.exists()) {
          result = { ok: false, msg: 'Código no válido.' };
          return;
        }
        const c = snap.data() || {};
        const now = Date.now();
        if (c.active === false) {
          result = { ok: false, msg: 'Este código ya no está activo.' };
          return;
        }
        if (c.expires && Number(c.expires) > 0 && Number(c.expires) < now) {
          result = { ok: false, msg: 'Este código ya venció.' };
          return;
        }
        const maxUses = Math.max(0, Math.floor(Number(c.maxUses) || 0));
        const uses = Math.max(0, Math.floor(Number(c.uses) || 0));
        if (maxUses > 0 && uses >= maxUses) {
          result = { ok: false, msg: 'Este código ya se agotó.' };
          return;
        }
        if (redSnap.exists()) {
          result = { ok: false, msg: 'Ya canjeaste este código.' };
          return;
        }
        const rewardsRaw = Array.isArray(c.rewards) ? c.rewards : [];
        const rewards = rewardsRaw
          .filter((r) => r && ['skin', 'hat', 'fx', 'tool'].indexOf(r.type) !== -1 && r.id)
          .slice(0, 12)
          .map((r) => ({
            type: String(r.type),
            id: String(r.id).slice(0, 64),
            qty: clampInt(r.qty, 1, 20) || 1,
          }));
        tx.set(couponRef, { uses: uses + 1 }, { merge: true });
        tx.set(redRef, { uid: state.uid, at: now });
        result = {
          ok: true,
          coins: clampInt(c.coins, 0, 999999),
          xp: clampInt(c.xp, 0, 999999),
          rewards: rewards,
        };
      });
      return result;
    } catch (err) {
      warn('redeemCoupon:', err);
      return { ok: false, msg: 'No se pudo canjear. Intenta de nuevo.' };
    }
  }

  async function fetchDailyChallenge(dateStr) {
    if (!configured()) return null;
    try {
      await init();
      if (!state.ready || !db) return null;
      const id = String(dateStr || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(id)) return null;
      const snap = await M.fsMod.getDoc(M.fsMod.doc(db, 'dailyChallenges', id));
      if (!snap.exists()) return null;
      const c = snap.data() || {};
      return {
        date: id,
        seed: Math.max(1, Math.floor(Number(c.seed) || 1)),
        mode: cleanMode(c.mode || 'challenge'),
        target: clampInt(c.target, 1, 1000),
        coins: clampInt(c.coins, 0, 999999),
        active: c.active !== false,
      };
    } catch (err) {
      warn('fetchDailyChallenge:', err);
      return null;
    }
  }

  // Tiempo real del reto diario: se vuelve a suscribir solo al cambiar el día.
  function watchDailyChallenge(dateFn, cb) {
    if (typeof cb !== 'function') return function () {};
    let unsub = null;
    let curId = '';
    let timer = null;
    let stopped = false;
    function localId() {
      return String(typeof dateFn === 'function' ? dateFn() : dateFn || '').slice(0, 10);
    }
    function parse(c, id) {
      c = c || {};
      return {
        date: id,
        seed: Math.max(1, Math.floor(Number(c.seed) || 1)),
        mode: cleanMode(c.mode || 'challenge'),
        target: clampInt(c.target, 1, 1000),
        coins: clampInt(c.coins, 0, 999999),
        active: c.active !== false,
      };
    }
    function sub() {
      const id = localId();
      if (stopped || !/^\d{4}-\d{2}-\d{2}$/.test(id) || id === curId) return;
      curId = id;
      if (unsub) {
        try {
          unsub();
        } catch (e) {}
        unsub = null;
      }
      unsub = M.fsMod.onSnapshot(
        M.fsMod.doc(db, 'dailyChallenges', id),
        function (snap) {
          cb(snap.exists() ? parse(snap.data(), id) : null);
        },
        function (err) {
          warn('watchDailyChallenge:', err);
        },
      );
    }
    init()
      .then(function () {
        if (stopped || !state.ready || !db) return;
        sub();
        timer = setInterval(sub, 60000);
      })
      .catch(function (err) {
        warn('watchDailyChallenge init:', err);
      });
    return function () {
      stopped = true;
      if (timer) clearInterval(timer);
      if (unsub) {
        try {
          unsub();
        } catch (e) {}
      }
    };
  }

  // Las suspensiones temporales llevan su fecha de fin en el motivo, con el
  // formato «(hasta 2026-12-31T20:00Z)» que escribe el panel.
  function parseBan(b) {
    b = b || {};
    const raw = String(b.reason || '');
    const m = /\s*\(hasta (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z)\)\s*$/.exec(raw);
    const until = m ? Date.parse(m[1]) || 0 : 0;
    let reason = m ? raw.slice(0, m.index) : raw;
    if (until) reason += ' (hasta el ' + new Date(until).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }) + ')';
    return {
      active: b.active === true && !(until && until <= Date.now()),
      reason: reason.trim().slice(0, 190),
      at: Math.max(0, Number(b.at) || 0),
      until: until,
    };
  }
  async function getMyBan() {
    await init();
    if (!state.ready || !rtdb || !state.uid) return { active: false };
    try {
      const snap = await M.rtdbMod.get(M.rtdbMod.ref(rtdb, 'bans/' + state.uid));
      if (!snap.exists()) return { active: false };
      return parseBan(snap.val());
    } catch (err) {
      warn('getMyBan:', err);
      return { active: false };
    }
  }

  function watchMyBan(cb) {
    if (typeof cb !== 'function') return function () {};
    let stop = function () {};
    let expiry = null;
    (async function () {
      await init();
      if (!state.ready || !rtdb || !state.uid) return;
      const ref = M.rtdbMod.ref(rtdb, 'bans/' + state.uid);
      const handler = function (snap) {
        const ban = parseBan(snap.exists() ? snap.val() : null);
        if (expiry) clearTimeout(expiry);
        expiry = null;
        // Al vencer la suspensión el juego se desbloquea solo.
        if (ban.active && ban.until)
          expiry = setTimeout(
            function () {
              handler(snap);
            },
            Math.min(ban.until - Date.now() + 500, 2000000000),
          );
        cb(ban);
      };
      M.rtdbMod.onValue(ref, handler, function (err) {
        warn('watchMyBan:', err);
      });
      stop = function () {
        if (expiry) clearTimeout(expiry);
        try {
          M.rtdbMod.off(ref, 'value', handler);
        } catch (e) {}
      };
    })().catch(function (err) {
      warn('watchMyBan init:', err);
    });
    return function () {
      try {
        stop();
      } catch (e) {}
    };
  }

  /* ------------------------------------------------------------------ */
  /* Backend dedicado (Cloud Functions)                                  */
  /* ------------------------------------------------------------------ */

  function backendReason(err) {
    const code = String((err && (err.code || err.message)) || 'error');
    return code.replace(/^functions\//, '');
  }

  // Permisos reales del operador, para que el panel no prometa lo que el
  // backend va a rechazar.
  async function getAdminStatus() {
    await init();
    if (!state.ready || !functions || !auth || !auth.currentUser) {
      return { ok: false, admin: false, reason: 'offline' };
    }
    try {
      const call = M.functionsMod.httpsCallable(functions, 'getAdminStatus');
      const res = await call({});
      return Object.assign({ ok: true }, res.data || {});
    } catch (err) {
      warn('getAdminStatus:', err);
      return { ok: false, admin: false, reason: backendReason(err) };
    }
  }

  // Envía un aviso real a cualquier buzón. El backend comprueba la sesión,
  // los permisos de administrador y el límite de envíos; el cliente nunca
  // escribe directamente en el buzón de otra cuenta.
  async function sendAdminNotification(uid, data) {
    const d = data || {};
    await init();
    if (!state.ready || !functions || !auth || !auth.currentUser) {
      return {
        ok: false,
        reason: 'offline',
        message: 'Sin conexión con el backend.',
      };
    }
    try {
      const call = M.functionsMod.httpsCallable(functions, 'sendAdminNotification');
      const res = await call({
        uid: String(uid || '').slice(0, 128),
        title: String(d.title || '').slice(0, 64),
        body: String(d.body || '').slice(0, 160),
        type: String(d.type || 'admin').slice(0, 16),
      });
      return Object.assign({ ok: true }, res.data || {});
    } catch (err) {
      warn('sendAdminNotification:', err);
      return {
        ok: false,
        reason: backendReason(err),
        message: (err && err.message) || 'No se pudo enviar el aviso.',
      };
    }
  }

  async function markNotificationRead(id) {
    if (!state.ready || !rtdb || !state.uid || !id) return false;
    try {
      await M.rtdbMod.update(M.rtdbMod.ref(rtdb, 'notifications/' + state.uid + '/' + id), {
        read: true,
      });
      return true;
    } catch (err) {
      warn('markNotificationRead:', err);
      return false;
    }
  }

  let notifUnsub = null;
  function stopNotifications() {
    if (notifUnsub) {
      try {
        notifUnsub();
      } catch (e) {}
      notifUnsub = null;
    }
  }
  function watchNotifications(cb) {
    if (typeof cb !== 'function') return function () {};
    init().then(function () {
      if (!state.ready || !rtdb || !state.uid) {
        cb([]);
        return;
      }
      stopNotifications();
      notifUnsub = M.rtdbMod.onValue(
        M.rtdbMod.ref(rtdb, 'notifications/' + state.uid),
        function (snap) {
          const v = snap.exists() ? snap.val() : null;
          const list = [];
          if (v && typeof v === 'object') {
            Object.keys(v).forEach(function (id) {
              if (v[id] && typeof v[id] === 'object') list.push(Object.assign({ id: id }, v[id]));
            });
          }
          list.sort(function (a, b) {
            return (Number(b.at) || 0) - (Number(a.at) || 0);
          });
          cb(list.slice(0, 30));
        },
        function (err) {
          warn('watchNotifications:', err);
          cb([]);
        },
      );
    });
    return stopNotifications;
  }

  /* ------------------------------------------------------------------ */
  /* Enganche con el guardado local                                      */
  /* ------------------------------------------------------------------ */

  function hookSave() {
    const S = window.SAVE;
    if (!S || S.__cloudHooked) return;

    const originalEndRun = S.endRun;
    if (typeof originalEndRun === 'function') {
      S.endRun = function (score, pipes, coins, timeSec, dist, mode) {
        const out = originalEndRun.apply(this, arguments);
        try {
          submitRun(score, pipes, coins, dist, mode, Date.now() % 2147483647);
        } catch (e) {
          warn('hook endRun:', e);
        }
        return out;
      };
    }

    const originalRename = S.rename;
    if (typeof originalRename === 'function') {
      S.rename = function (name) {
        const out = originalRename.apply(this, arguments);
        if (out && out.ok) {
          state.name = out.name || state.name;
          try {
            syncProfile();
            syncLeaderboard();
            updateLiveBoard();
          } catch (e) {}
        }
        return out;
      };
    }

    const originalReset = S.reset;
    if (typeof originalReset === 'function') {
      S.reset = function () {
        const out = originalReset.apply(this, arguments);
        try {
          syncProfile();
          syncLeaderboard(0);
          updateLiveBoard();
        } catch (e) {}
        return out;
      };
    }

    S.__cloudHooked = true;
  }

  /* ------------------------------------------------------------------ */
  /* Arranque automático                                                 */
  /* ------------------------------------------------------------------ */

  hookSave();
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('online', function () {
      emit('cloudstatus', status());
      if (state.ready) flushQueue();
      else
        retry().then(function () {
          uploadSave();
          return flushQueue();
        });
    });
    window.addEventListener('offline', function () {
      emit('cloudstatus', status());
    });
    window.addEventListener('piovuelo:saveerror', function () {
      if (state.ready) syncProfile();
    });
    window.addEventListener('piovuelo:saved', function () {
      scheduleSaveSync();
    });
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden' && state.account && !state.pending) {
          if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimer = null;
          }
          uploadSave();
        }
      });
    }
  }

  if (configured()) {
    const boot = function () {
      hookSave();
      setTimeout(function () {
        init();
      }, 1200);
    };
    if (document.readyState === 'complete') boot();
    else window.addEventListener('load', boot, { once: true });
  }

  return {
    configured: configured,
    init: init,
    retry: retry,
    status: status,
    session: session,
    register: register,
    login: login,
    logout: logout,
    resolveLogin: resolveLogin,
    uploadSave: uploadSave,
    syncProfile: syncProfile,
    syncEntitlements: syncEntitlements,
    syncLeaderboard: syncLeaderboard,
    checkName: checkName,
    claimName: claimName,
    submitRun: submitRun,
    flushQueue: flushQueue,
    leaderboard: leaderboard,
    watchLeaderboard: watchLeaderboard,
    stopWatchLeaderboard: stopWatchLeaderboard,
    cachedLeaderboard: cachedLeaderboard,
    cachedLeaderboardAt: cachedLeaderboardAt,
    liveLeaderboard: liveLeaderboard,
    updateLiveBoard: updateLiveBoard,
    createDuel: createDuel,
    getDuel: getDuel,
    joinDuel: joinDuel,
    startDuel: startDuel,
    updateDuelProgress: updateDuelProgress,
    finishDuel: finishDuel,
    updateDuelScore: updateDuelScore,
    watchDuel: watchDuel,
    rematchDuel: rematchDuel,
    rematchCode: rematchCode,
    watchRematch: watchRematch,
    stopWatchDuel: stopWatchDuel,
    serverNow: serverNow,
    leaveDuel: leaveDuel,
    createRoom: createRoom,
    getRoom: getRoom,
    joinRoom: joinRoom,
    quickArena: quickArena,
    watchRoom: watchRoom,
    friendsMyCode: friendsMyCode,
    friendsRequest: friendsRequest,
    friendsAccept: friendsAccept,
    friendsDecline: friendsDecline,
    friendsRemove: friendsRemove,
    friendsInvite: friendsInvite,
    reportPlayer: reportPlayer,
    clanCreate: clanCreate,
    clanJoin: clanJoin,
    clanLeave: clanLeave,
    clanSync: clanSync,
    clanWatch: clanWatch,
    supportSend: supportSend,
    supportMine: supportMine,
    friendsDismissInvite: friendsDismissInvite,
    friendsWatch: friendsWatch,
    stopWatchRoom: stopWatchRoom,
    watchPublicRooms: watchPublicRooms,
    updateRoomProgress: updateRoomProgress,
    leaveRoom: leaveRoom,
    kickFromRoom: kickFromRoom,
    startRoom: startRoom,
    arenaSettings: arenaSettings,
    armDuelDisconnect: armDuelDisconnect,
    disarmDuelDisconnect: disarmDuelDisconnect,
    submitKillRecord: submitKillRecord,
    getKillRecord: getKillRecord,
    getKillBoard: getKillBoard,
    sendNotification: sendNotification,
    sendAdminNotification: sendAdminNotification,
    getAdminStatus: getAdminStatus,
    markNotificationRead: markNotificationRead,
    watchNotifications: watchNotifications,
    stopNotifications: stopNotifications,
    fetchAppConfig: fetchAppConfig,
    watchAppConfig: watchAppConfig,
    getAppConfig: getAppConfig,
    featureEnabled: featureEnabled,
    fetchActiveEvents: fetchActiveEvents,
    watchActiveEvents: watchActiveEvents,
    watchAnnouncements: watchAnnouncements,
    fetchEventCommunityProgress: fetchEventCommunityProgress,
    contributeEventProgress: contributeEventProgress,
    recordPurchase: recordPurchase,
    fetchActiveSeason: fetchActiveSeason,
    watchActiveSeason: watchActiveSeason,
    fetchDailyChallenge: fetchDailyChallenge,
    watchDailyChallenge: watchDailyChallenge,
    fetchAdminCatalog: fetchAdminCatalog,
    watchAdminCatalog: watchAdminCatalog,
    redeemCoupon: redeemCoupon,
    getMyBan: getMyBan,
    watchMyBan: watchMyBan,
    watchMyAccount: watchMyAccount,
  };
})();
