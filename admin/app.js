import { PIO_ADMIN_FIREBASE } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, collection, getDocs, getDoc, doc, setDoc, updateDoc,
  deleteDoc, query, orderBy, limit, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { getDatabase, ref, set, push, get, remove } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';

const app = initializeApp(PIO_ADMIN_FIREBASE.config);
const auth = getAuth(app);
const db = getFirestore(app);
const rtdb = getDatabase(app);

const $ = id => document.getElementById(id);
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
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
function confirmAsk(title, body) {
  $('modalTitle').textContent = title;
  $('modalBody').textContent = body;
  $('modal').classList.remove('hidden');
  return new Promise(resolve => {
    const done = ok => {
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      resolve(ok);
    };
    $('modalOk').onclick = () => done(true);
    $('modalCancel').onclick = () => done(false);
  });
}

async function audit(action, targetType, targetId, summary, details = '', severity = 'info') {
  if (!me) return;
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
      severity
    });
  } catch (e) {
    toast('No se pudo registrar la auditoría: ' + e.message, true);
  }
}

function showOnly(id) {
  $('login').classList.add('hidden');
  $('denied').classList.add('hidden');
  $('app').classList.add('hidden');
  if (id) $(id).classList.remove('hidden');
}

$('loginForm').addEventListener('submit', async e => {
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

onAuthStateChanged(auth, async user => {
  if (!user) { showOnly('login'); me = null; role = ''; return; }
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
    showOnly('app');
    refreshAll();
  } catch (e) {
    toast('Error verificando permisos: ' + e.message, true);
  }
});

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentSection = btn.dataset.section;
    const titles = { players: 'Jugadores', rankings: 'Rankings y récords', economy: 'Economía y recompensas', config: 'Avisos y configuración', audit: 'Auditoría y roles' };
    $('sectionTitle').textContent = titles[currentSection] || '';
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    $('view-' + currentSection).classList.remove('hidden');
    loadSection();
  };
});
$('refreshBtn').onclick = () => { refreshAll(); toast('Datos actualizados'); };

function refreshAll() {
  loadDashboard();
  loadSection();
}
function loadSection() {
  if (currentSection === 'players') loadPlayers($('playerSearch').value.trim());
  if (currentSection === 'rankings') loadRankings();
  if (currentSection === 'economy') loadConfig();
  if (currentSection === 'config') loadConfig();
  if (currentSection === 'audit') { loadAdmins(); loadAudit(); }
}

async function loadDashboard() {
  try {
    const [players, entries, admins, logs] = await Promise.all([
      getDocs(collection(db, 'players')),
      getDocs(collection(db, 'leaderboards/global/entries')),
      getDocs(collection(db, 'admins')),
      getDocs(collection(db, 'adminAudit'))
    ]);
    $('statPlayers').textContent = players.size;
    $('statEntries').textContent = entries.size;
    $('statAdmins').textContent = admins.size;
    $('statAudit').textContent = logs.size;
    $('backendPill').textContent = 'Firebase conectado';
  } catch (e) {
    $('backendPill').textContent = 'Sin acceso a Firebase';
    toast(e.message, true);
  }
}

async function loadPlayers(filter = '') {
  try {
    const snap = await getDocs(collection(db, 'players'));
    const f = filter.toLowerCase();
    const rows = [];
    snap.forEach(d => {
      const p = d.data();
      if (f && !String(p.uid || '').toLowerCase().includes(f) && !String(p.name || '').toLowerCase().includes(f)) return;
      rows.push({ uid: d.id, ...p });
    });
    rows.sort((a, b) => (b.best || 0) - (a.best || 0));
    const body = $('playersTable').querySelector('tbody');
    body.innerHTML = rows.map(p => `<tr data-uid="${esc(p.uid)}">
      <td><b>${esc(p.name || 'Jugador')}</b>${p.banned ? ' <span class="pill" style="background:#5c1e2b;border-color:#a93a4d">Baneado</span>' : ''}</td>
      <td class="mono">${esc(p.uid)}</td><td>${num(p.level, 1)}</td><td>${num(p.coins)}</td>
      <td>${num(p.best)}</td><td>${num(p.flights)}</td><td><button class="btn small">Editar</button></td></tr>`).join('') ||
      '<tr><td colspan="7" class="muted">Sin jugadores</td></tr>';
    body.querySelectorAll('tr[data-uid]').forEach(tr => {
      tr.onclick = () => openPlayer(rows.find(p => p.uid === tr.dataset.uid));
    });
  } catch (e) { toast('No se pudieron cargar jugadores: ' + e.message, true); }
}
$('playerSearchBtn').onclick = () => loadPlayers($('playerSearch').value.trim());
$('playerSearch').addEventListener('keydown', e => { if (e.key === 'Enter') loadPlayers(e.target.value.trim()); });

function openPlayer(p) {
  if (!p) return;
  currentPlayer = p;
  $('playerEditor').classList.remove('hidden');
  $('editUid').textContent = p.uid;
  const vals = {
    edName: p.name || 'Jugador', edLevel: num(p.level, 1), edXp: num(p.xp),
    edCoins: num(p.coins), edBest: num(p.best), edFlights: num(p.flights),
    edPipes: num(p.pipes || p.pipesDone), edDistance: num(p.distance),
    edSkin: p.skin || p.equipped?.skin || '', edMap: p.map || p.equipped?.map || ''
  };
  Object.entries(vals).forEach(([id, v]) => { $(id).value = v; });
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
    best: Math.max(0, num($('edBest').value)),
    flights: Math.max(0, num($('edFlights').value)),
    pipes: Math.max(0, num($('edPipes').value)),
    distance: Math.max(0, num($('edDistance').value)),
    updatedAt: Date.now()
  };
  try {
    await updateDoc(doc(db, 'players', currentPlayer.uid), patch);
    await updateDoc(doc(db, 'leaderboards/global/entries', currentPlayer.uid), {
      name: patch.name, best: patch.best, level: patch.level, updatedAt: Date.now()
    }).catch(() => null);
    await audit('editar_jugador', 'player', currentPlayer.uid, `Editó a ${patch.name}`, JSON.stringify(patch));
    toast('Jugador guardado');
    loadPlayers($('playerSearch').value.trim());
  } catch (e) { toast('No se pudo guardar: ' + e.message, true); }
};

$('playerBan').onclick = async () => {
  if (!currentPlayer) return;
  const banning = !currentPlayer.banned;
  if (!await confirmAsk(banning ? '¿Banear jugador?' : '¿Desbanear jugador?', banning ? 'El jugador quedará marcado como baneado.' : 'Se retirará la marca de baneo.')) return;
  try {
    await updateDoc(doc(db, 'players', currentPlayer.uid), {
      banned: banning, bannedAt: banning ? Date.now() : null, updatedAt: Date.now()
    });
    currentPlayer.banned = banning;
    await audit(banning ? 'ban' : 'unban', 'player', currentPlayer.uid, `${banning ? 'Baneó' : 'Desbaneó'} a ${currentPlayer.name}`);
    toast(banning ? 'Jugador baneado' : 'Jugador desbaneado');
    loadPlayers($('playerSearch').value.trim());
  } catch (e) { toast(e.message, true); }
};

$('playerDelete').onclick = async () => {
  if (!currentPlayer) return;
  if (role !== 'superadmin') { toast('Solo un superadmin puede eliminar jugadores', true); return; }
  if (!await confirmAsk('Eliminar jugador', 'Se borrarán su perfil, ranking y copia de progreso. Esta acción no se puede deshacer.')) return;
  try {
    const uid = currentPlayer.uid;
    await Promise.all([
      deleteDoc(doc(db, 'players', uid)),
      deleteDoc(doc(db, 'leaderboards/global/entries', uid)).catch(() => null),
      deleteDoc(doc(db, 'accounts', uid)).catch(() => null)
    ]);
    await audit('eliminar_jugador', 'player', uid, 'Eliminó al jugador ' + currentPlayer.name, '', 'warn');
    toast('Jugador eliminado');
    $('playerEditor').classList.add('hidden');
    currentPlayer = null;
    loadPlayers();
  } catch (e) { toast(e.message, true); }
};

$('playerLoadSave').onclick = async () => {
  if (!currentPlayer) return;
  try {
    const snap = await getDoc(doc(db, 'accounts', currentPlayer.uid));
    $('rawSave').value = snap.exists() ? (snap.data().save || '') : 'Sin copia en la nube';
    $('rawSave').classList.remove('hidden');
    $('rawSaveBtn').classList.remove('hidden');
  } catch (e) { toast(e.message, true); }
};
$('rawSaveBtn').onclick = async () => {
  if (!currentPlayer) return;
  const raw = $('rawSave').value.trim();
  if (!raw || raw === 'Sin copia en la nube') { toast('No hay una copia válida', true); return; }
  try {
    const parsed = JSON.parse(raw);
    await setDoc(doc(db, 'accounts', currentPlayer.uid), {
      uid: currentPlayer.uid,
      username: currentPlayer.name || 'Jugador',
      nameKey: (currentPlayer.name || 'jugador').toLowerCase(),
      save: raw,
      saveLevel: num(parsed.level, 1),
      saveBest: num(parsed.stats?.best, 0),
      saveFlights: num(parsed.stats?.flights, 0),
      saveAt: Date.now(),
      updatedAt: Date.now(),
      schema: 1
    }, { merge: true });
    await audit('editar_progreso', 'player', currentPlayer.uid, 'Reemplazó la copia de progreso');
    toast('Copia de progreso guardada');
  } catch (e) { toast('JSON inválido o sin permiso: ' + e.message, true); }
};

$('playerNotify').onclick = async () => {
  if (!currentPlayer) return;
  const title = $('notifyTitle').value.trim();
  const body = $('notifyBody').value.trim();
  if (!title) { toast('Escribe un título', true); return; }
  try {
    await sendNotice(currentPlayer.uid, title, body || 'Aviso del equipo');
    await audit('notificacion', 'player', currentPlayer.uid, 'Aviso: ' + title);
    toast('Aviso enviado');
  } catch (e) { toast(e.message, true); }
};

async function sendNotice(uid, title, body) {
  return set(push(ref(rtdb, 'notifications/' + uid)), {
    type: 'admin', title: title.slice(0, 64), body: body.slice(0, 160),
    from: me.uid, fromName: 'Equipo Pío Vuelo', at: Date.now(), read: false
  });
}

async function loadRankings() {
  try {
    const snap = await getDocs(collection(db, 'leaderboards/global/entries'));
    const rows = [];
    snap.forEach(d => rows.push({ uid: d.id, ...d.data() }));
    rows.sort((a, b) => num(b.best) - num(a.best));
    $('rankTable').querySelector('tbody').innerHTML = rows.map((p, i) => `<tr data-uid="${esc(p.uid)}">
      <td>${i + 1}</td><td>${esc(p.name)}</td><td>${num(p.best)}</td><td>${num(p.level)}</td>
      <td class="mono">${esc(p.uid)}</td><td><button class="btn small" data-act="hide">Ocultar</button> <button class="btn small danger" data-act="del">Borrar</button></td></tr>`).join('') ||
      '<tr><td colspan="6" class="muted">Sin entradas</td></tr>';
    $('rankTable').querySelectorAll('tr[data-uid]').forEach(tr => {
      tr.querySelectorAll('button').forEach(b => b.onclick = async e => {
        e.stopPropagation();
        const uid = tr.dataset.uid;
        const entry = rows.find(p => p.uid === uid);
        if (b.dataset.act === 'hide') {
          if (!await confirmAsk('Ocultar entrada', 'Se guarda una copia en hiddenEntries y se retira del ranking.')) return;
          await setDoc(doc(db, 'hiddenEntries/global/entries', uid), { ...entry, hiddenAt: Date.now(), hiddenBy: me.uid });
          await deleteDoc(doc(db, 'leaderboards/global/entries', uid));
          await audit('ocultar_ranking', 'entry', uid, 'Ocultó a ' + entry.name);
        } else {
          if (!await confirmAsk('Borrar entrada', 'Se elimina permanentemente del ranking.')) return;
          await deleteDoc(doc(db, 'leaderboards/global/entries', uid));
          await audit('borrar_ranking', 'entry', uid, 'Borró a ' + entry.name, '', 'warn');
        }
        toast('Entrada actualizada');
        loadRankings();
      });
    });
    const rec = await get(ref(rtdb, 'records/kills'));
    const v = rec.val();
    $('killRecordInfo').textContent = v
      ? `Récord actual: ${num(v.kills)} eliminaciones · ${esc(v.name || 'Jugador')} · ${fmt(v.at)}`
      : 'No hay récord global registrado.';
  } catch (e) { toast(e.message, true); }
}
$('resetKills').onclick = async () => {
  if (!await confirmAsk('Reiniciar récord', 'Se borrará el récord global de eliminaciones.')) return;
  try {
    const rec = await get(ref(rtdb, 'records/kills'));
    await set(ref(rtdb, 'records/kills'), null);
    await audit('reiniciar_record', 'record', 'kills', 'Reinició el récord global', JSON.stringify(rec.val() || {}), 'warn');
    toast('Récord reiniciado');
    loadRankings();
  } catch (e) { toast(e.message, true); }
};

const DEFAULT_CFG = { coinMul: 1, xpMul: 1, rewardMul: 1, shopBase: 100, events: true, maintenance: false, notice: '' };
async function loadConfig() {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    const c = { ...DEFAULT_CFG, ...(snap.exists() ? snap.data() : {}) };
    $('cfgCoinMul').value = c.coinMul ?? 1;
    $('cfgXpMul').value = c.xpMul ?? 1;
    $('cfgRewardMul').value = c.rewardMul ?? 1;
    $('cfgShopBase').value = c.shopBase ?? 100;
    $('cfgEvents').checked = !!c.events;
    $('cfgMaintenance').checked = !!c.maintenance;
    $('bannerText').value = c.notice || '';
  } catch (e) { toast(e.message, true); }
}
async function saveConfig(extra = {}) {
  const patch = {
    coinMul: Math.max(0.1, num($('cfgCoinMul').value, 1)),
    xpMul: Math.max(0.1, num($('cfgXpMul').value, 1)),
    rewardMul: Math.max(0.1, num($('cfgRewardMul').value, 1)),
    shopBase: Math.max(1, num($('cfgShopBase').value, 100)),
    events: $('cfgEvents').checked,
    maintenance: $('cfgMaintenance').checked,
    notice: $('bannerText').value.trim(),
    updatedAt: Date.now(),
    ...extra
  };
  await setDoc(doc(db, 'config', 'app'), patch, { merge: true });
  await audit('configuracion', 'config', 'app', 'Actualizó la configuración global', JSON.stringify(patch));
  return patch;
}
$('cfgSave').onclick = async () => {
  try { await saveConfig(); toast('Configuración guardada'); } catch (e) { toast(e.message, true); }
};
$('bannerSave').onclick = async () => {
  try { await saveConfig(); toast('Banner guardado'); } catch (e) { toast(e.message, true); }
};

$('rewardLoad').onclick = async () => {
  const uid = $('rewardUid').value.trim();
  if (!uid) { toast('Escribe un UID', true); return; }
  try {
    const snap = await getDoc(doc(db, 'players', uid));
    $('rewardInfo').textContent = snap.exists()
      ? `${snap.data().name || 'Jugador'} · Nv. ${num(snap.data().level, 1)} · ${num(snap.data().coins)} monedas`
      : 'No existe ese jugador.';
  } catch (e) { toast(e.message, true); }
};
$('rewardSend').onclick = async () => {
  const uid = $('rewardUid').value.trim();
  const coins = Math.max(0, num($('rewardCoins').value, 0));
  const xp = Math.max(0, num($('rewardXp').value, 0));
  if (!uid || (!coins && !xp)) { toast('UID y cantidades son obligatorios', true); return; }
  try {
    const snap = await getDoc(doc(db, 'players', uid));
    if (!snap.exists()) { toast('No existe ese jugador', true); return; }
    const p = snap.data();
    await updateDoc(doc(db, 'players', uid), { coins: num(p.coins) + coins, xp: num(p.xp) + xp, updatedAt: Date.now() });
    const acc = await getDoc(doc(db, 'accounts', uid));
    if (acc.exists()) {
      try {
        const save = JSON.parse(acc.data().save || '{}');
        save.coins = num(save.coins) + coins;
        save.xp = num(save.xp) + xp;
        await setDoc(doc(db, 'accounts', uid), { ...acc.data(), save: JSON.stringify(save), saveAt: Date.now(), updatedAt: Date.now() }, { merge: true });
      } catch (_) { /* copia no parseable: queda intacta */ }
    }
    await sendNotice(uid, 'Recompensa recibida', `+${coins} monedas · +${xp} XP`);
    await audit('recompensa', 'player', uid, `Entregó ${coins} monedas y ${xp} XP`);
    toast('Recompensa entregada');
    $('rewardLoad').click();
  } catch (e) { toast(e.message, true); }
};

$('globalSend').onclick = async () => {
  const title = $('globalTitle').value.trim();
  const body = $('globalBody').value.trim();
  if (!title || !body) { toast('Título y mensaje son obligatorios', true); return; }
  if (!await confirmAsk('Aviso global', `Se enviará "${title}" a todos los jugadores registrados.`)) return;
  try {
    const snap = await getDocs(collection(db, 'players'));
    let sent = 0;
    for (const d of snap.docs) { await sendNotice(d.id, title, body); sent++; }
    await audit('aviso_global', 'players', 'all', `Aviso "${title}" enviado a ${sent} jugadores`);
    toast(`Aviso enviado a ${sent} jugadores`);
  } catch (e) { toast(e.message, true); }
};

async function loadAdmins() {
  try {
    const snap = await getDocs(collection(db, 'admins'));
    const rows = [];
    snap.forEach(d => rows.push({ uid: d.id, ...d.data() }));
    $('adminsTable').querySelector('tbody').innerHTML = rows.map(a => `<tr>
      <td>${esc(a.email || '—')}</td><td class="mono">${esc(a.uid)}</td><td>${esc(a.role)}</td>
      <td>${a.active ? '<span class="pill">Activo</span>' : 'Inactivo'}</td></tr>`).join('') || '<tr><td colspan="4">Sin administradores</td></tr>';
  } catch (e) { toast(e.message, true); }
}
$('roleSave').onclick = async () => {
  if (role !== 'superadmin') { toast('Solo un superadmin puede cambiar roles', true); return; }
  const uid = $('roleUid').value.trim();
  if (!uid) { toast('Escribe un UID', true); return; }
  const payload = {
    uid,
    email: $('roleEmail').value.trim(),
    role: $('roleSelect').value,
    active: $('roleActive').checked,
    updatedAt: Date.now(),
    createdBy: me.uid
  };
  try {
    await setDoc(doc(db, 'admins', uid), payload, { merge: true });
    await set(ref(rtdb, 'admins/' + uid), {
      uid, role: payload.role, active: payload.active, email: payload.email, updatedAt: Date.now()
    });
    await audit('rol', 'admin', uid, `Rol ${payload.role} · activo=${payload.active}`);
    toast('Rol guardado y espejo RTDB actualizado');
    loadAdmins();
  } catch (e) { toast(e.message, true); }
};
$('roleDelete').onclick = async () => {
  if (role !== 'superadmin') { toast('Solo un superadmin puede revocar accesos', true); return; }
  const uid = $('roleUid').value.trim();
  if (!uid) { toast('Escribe un UID', true); return; }
  if (uid === me.uid) { toast('No puedes revocar tu propio acceso', true); return; }
  if (!await confirmAsk('Revocar acceso', 'Se eliminará el rol en Firestore y su espejo en RTDB.')) return;
  try {
    await deleteDoc(doc(db, 'admins', uid));
    await remove(ref(rtdb, 'admins/' + uid));
    await audit('revocar_rol', 'admin', uid, 'Acceso revocado', '', 'warn');
    toast('Acceso revocado');
    loadAdmins();
  } catch (e) { toast(e.message, true); }
};

async function loadAudit() {
  try {
    const q = query(collection(db, 'adminAudit'), orderBy('at', 'desc'), limit(150));
    const snap = await getDocs(q);
    $('auditTable').querySelector('tbody').innerHTML = snap.docs.map(d => {
      const a = d.data();
      return `<tr><td>${fmt(a.at)}</td><td>${esc(a.actorEmail || a.actorUid)}</td><td>${esc(a.action)}</td><td>${esc(a.summary)} ${esc(a.details || '')}</td></tr>`;
    }).join('') || '<tr><td colspan="4">Sin acciones registradas</td></tr>';
  } catch (e) { toast('No se pudo leer la auditoría: ' + e.message, true); }
}
