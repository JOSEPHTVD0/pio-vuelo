/* ============================================================
 * Torneos. Un solo sitio para el juego y el panel:
 *   - lectura de config/tournaments → torneos válidos (normalize)
 *   - ediciones: fecha, tabla y recorrido de cada fin de semana (edition)
 *   - premios por puesto (prizeFor)
 *   - la tarjeta que ve el jugador (card); el panel la usa de vista previa
 *
 * Las marcas van a leaderboards/{tabla}/entries/{uid}: best = mejor intento,
 * last = último intento, games = intentos gastados.
 * El panel carga una copia (admin/game/tour.js, tools/sync-android-assets.js).
 * ============================================================ */
(function () {
  'use strict';
  const DAY = 86400000;
  const WEEK = 7 * DAY;
  const GRACE = 5 * 60000; // margen para que llegue un vuelo empezado antes del final
  const CLAIM_DAYS = 30;
  const MAX = 10;
  const RULES = {
    free: { icon: '🕊️', name: 'Vuelo libre' },
    boss: { icon: '👹', name: 'Jefes' },
    wind: { icon: '💨', name: 'Viento' },
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const int = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(n) || 0)));
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    return (h ^ (h >>> 13)) >>> 0;
  }

  function normalize(t) {
    t = t || {};
    const start = Math.max(0, Number(t.start) || 0);
    const weekly = t.repeat === 'weekly';
    let end = Math.max(0, Number(t.end) || 0);
    // Una edición semanal nunca se pisa con la siguiente.
    if (weekly) end = Math.min(end, start + WEEK - 3600000);
    // to 0 = todos los que puntuaron
    const prizes = (Array.isArray(t.prizes) ? t.prizes : [])
      .map((p) => ({ to: int(p && p.to, 0, 100), reward: window.EVT.cleanReward(p && p.reward) }))
      .filter((p) => p.reward)
      .sort((a, b) => (a.to || 1e9) - (b.to || 1e9))
      .filter((p, i, l) => !i || p.to !== l[i - 1].to)
      .slice(0, MAX);
    const D = window.DAT;
    return {
      id: String(t.id || '').replace(/[^\w-]/g, '').slice(0, 24),
      name: String(t.name || 'Torneo').slice(0, 48),
      icon: Array.from(String(t.icon || '🏆')).slice(0, 8).join(''),
      desc: String(t.desc || '').slice(0, 300),
      style: own(window.EVT.STYLES, t.style) ? t.style : 'oro',
      active: t.active !== false,
      start: start,
      end: end,
      weekly: weekly,
      attempts: int(t.attempts || 3, 1, 10),
      map: String(t.map || ''), // se resuelve al usarlo: puede ser un mapa creado en el panel
      diff: D.DIFFS.some((d) => d.id === t.diff) ? t.diff : 'normal',
      rules: own(RULES, t.rules) ? t.rules : 'free',
      enemies: t.enemies !== false,
      powers: t.powers === true,
      prizes: prizes,
      banned: (Array.isArray(t.banned) ? t.banned : []).map(String).slice(0, 200),
    };
  }
  const mapOf = (t) => window.DAT.MAPS.find((m) => m.id === t.map) || window.DAT.MAPS[0];
  function list(raw) {
    return (raw && Array.isArray(raw.list) ? raw.list : []).map(normalize).filter((t) => t.id && t.start && t.end > t.start);
  }

  // Edición k-ésima. La tabla y el recorrido salen de la fecha de inicio, que es
  // un instante absoluto: todos los jugadores comparten ambos.
  function editionAt(t, k) {
    const start = t.start + (t.weekly ? k * WEEK : 0);
    const key = t.id + '_' + Math.floor(start / 60000).toString(36);
    return { k: k, start: start, end: start + (t.end - t.start), board: 't_' + key, seed: hash(key) % 2147483647 };
  }
  // { now, next, prev }: en curso, próxima y última terminada (o null).
  function editions(t, now) {
    const out = { now: null, next: null, prev: null };
    const k = t.weekly ? Math.floor((now - t.start) / WEEK) : now < t.start ? -1 : 0;
    if (k < 0) {
      out.next = editionAt(t, 0);
      return out;
    }
    const e = editionAt(t, k);
    if (now < e.end) {
      out.now = e;
      if (k > 0) out.prev = editionAt(t, k - 1);
    } else out.prev = e;
    if (t.weekly) out.next = editionAt(t, k + 1);
    return out;
  }
  function status(t, now) {
    if (!t.active) return 'off';
    const e = editions(t, now);
    return e.now ? 'live' : e.next ? 'soon' : 'end';
  }
  const claimable = (ed, now) => !!ed && now >= ed.end + GRACE && now < ed.end + CLAIM_DAYS * DAY;
  function prizeFor(t, rank) {
    return (rank > 0 && t.prizes.find((p) => !p.to || rank <= p.to)) || null;
  }
  // Tabla con puestos: los empates comparten puesto. Fuera quedan los expulsados
  // y las marcas imposibles (más intentos de los permitidos o fuera de fecha).
  function valid(t, ed, r) {
    return r.best > 0 && t.banned.indexOf(r.uid) === -1 && r.games <= t.attempts && (!r.at || (r.at >= ed.start && r.at <= ed.end + GRACE));
  }
  function rank(t, ed, rows) {
    const ok = rows.filter((r) => valid(t, ed, r)).sort((a, b) => b.best - a.best || (a.at || 0) - (b.at || 0));
    let pos = 0;
    return ok.map((r, i) => {
      if (!i || ok[i - 1].best !== r.best) pos = i + 1;
      return Object.assign({}, r, { rank: pos });
    });
  }

  const MEDAL = ['🥇', '🥈', '🥉'];
  function placeText(t, i) {
    const to = t.prizes[i].to;
    const from = i ? t.prizes[i - 1].to + 1 : 1;
    if (!to) return i ? 'Todos los demás' : 'Todos los que puntúen';
    return from >= to ? 'Puesto ' + to : 'Puestos ' + from + ' a ' + to;
  }
  function rowsHtml(rows, uid, max) {
    const top = rows.slice(0, max);
    const me = rows.find((r) => r.uid === uid);
    if (me && top.indexOf(me) === -1) top.push(me);
    return top
      .map((r) => '<li class="' + (r.uid === uid ? 'me' : '') + '"><span class="tr-pos">' + (MEDAL[r.rank - 1] || r.rank) + '</span><b data-noi18n>' + esc(r.name) + '</b><span class="tr-pts">' + r.best.toLocaleString('es') + '</span></li>')
      .join('');
  }
  /* st: { uid, rows, used, best, rank, busy, offline, banned,
   *       last: { ed, rank, best, rows, prize, claimed } } */
  function card(t, st, opts) {
    const E = window.EVT;
    const D = window.DAT;
    const now = opts.now || Date.now();
    const eds = editions(t, now);
    const ed = eds.now || eds.next;
    const live = !!eds.now;
    const sty = E.STYLES[t.style];
    const el = document.createElement('section');
    el.className = 'evx tr' + (live ? '' : ' soon');
    el.dataset.tour = t.id;
    ['--e1', '--e2', '--e3'].forEach((v, i) => el.style.setProperty(v, sty.c[i]));
    const tags = ['🏆 Torneo'];
    if (t.weekly) tags.push('🔁 Cada semana');
    let h = E.banner({
      icon: t.icon, name: t.name, desc: t.desc || 'Todos vuelan el mismo recorrido. Gana quien llegue más lejos.', tags: tags, c: sty.c, fx: sty.fx,
      until: ed ? (live ? ed.end : ed.start) : 0, prefix: live ? '' : 'Empieza en',
    });
    h += '<div class="evx-body">';
    const L = st.last;
    if (L) {
      h += '<h4>🏁 Resultado de la última edición</h4><div class="evx-prize' + (L.prize && !L.claimed ? ' ready' : '') + '">' +
        (L.rank ? '<p class="tr-res">' + (MEDAL[L.rank - 1] || '🎖️') + ' <b>Quedaste en el puesto ' + L.rank + '</b> <span>con ' + L.best + ' puntos</span></p>' : '<p class="tr-res">Esta vez no participaste.</p>') +
        (L.prize ? '<div class="evx-rws">' + E.rewardsHtml(L.prize.reward, true) + '</div><button type="button" class="evx-btn wide" data-tr="claim"' + (L.claimed ? ' disabled' : '') + '>' + (L.claimed ? '✓ Reclamado' : 'Reclamar premio') + '</button>' : '') +
        (L.rows && L.rows.length ? '<ol class="tr-rows">' + rowsHtml(L.rows, st.uid, 3) + '</ol>' : '') + '</div>';
    }
    const left = Math.max(0, t.attempts - (st.used || 0));
    if (live) {
      h += '<h4>🎮 Tus intentos <span class="evx-count">' + left + ' / ' + t.attempts + '</span></h4><div class="tr-me"><div class="tr-dots" aria-hidden="true">' +
        Array.from({ length: t.attempts }, (_, i) => '<i class="' + (i < left ? 'on' : '') + '"></i>').join('') + '</div>' +
        '<div class="tr-fig"><span>Tu mejor marca</span><b>' + (st.best || 0) + '</b></div><div class="tr-fig"><span>Tu puesto</span><b>' + (st.rank ? '#' + st.rank : '-') + '</b></div>' +
        '<button type="button" class="evx-btn wide" data-tr="play"' + (left && !st.busy && !st.offline && !st.banned ? '' : ' disabled') + '>' +
        (st.banned ? 'No puedes participar en este torneo' : st.offline ? '📡 Necesitas conexión para competir' : st.busy ? 'Preparando…' : left ? '▶ Volar: intento ' + ((st.used || 0) + 1) + ' de ' + t.attempts : 'Sin intentos en esta edición') + '</button></div>';
    }
    const map = mapOf(t);
    const diff = D.DIFFS.find((d) => d.id === t.diff);
    h += '<h4>📖 Cómo se juega</h4><ol class="evx-steps">' +
      [
        ['🗺️', 'El mismo recorrido para todos', 'Los tubos salen en el mismo orden para cada jugador. Tu ave, tus mejoras y tus herramientas no dan ventaja.'],
        ['🎯', t.attempts === 1 ? 'Tienes 1 intento' : 'Tienes ' + t.attempts + ' intentos', 'Cada intento se gasta al empezar a volar, aunque salgas antes. Cuenta tu mejor marca.'],
        ['🏆', 'Gana por puesto', 'Al terminar, vuelve aquí y reclama tu premio. Los empates comparten puesto.'],
      ].map((s) => '<li><i>' + s[0] + '</i><div><b>' + s[1] + '</b><p>' + s[2] + '</p></div></li>').join('') +
      '</ol><div class="evx-sum tr-rules"><span>' + RULES[t.rules].icon + ' ' + RULES[t.rules].name + '</span><span>' + esc((map.icon || '🗺️') + ' ' + map.name) + '</span><span>⚙️ ' + esc(diff.name) + '</span><span>' + (t.enemies ? '🦇 Con enemigos' : '🚫 Sin enemigos') + '</span><span>' + (t.powers ? '⚡ Con poderes' : '🚫 Sin poderes') + '</span></div>';
    if (t.prizes.length)
      h += '<h4>🎁 Premios</h4><div class="evx-com">' + t.prizes.map((p, i) => '<div class="evx-tier"><span class="evx-at">' + (p.to ? MEDAL[i] || '🎖️' : '🎁') + ' ' + placeText(t, i) + '</span><div class="evx-rws">' + E.rewardsHtml(p.reward) + '</div></div>').join('') + '</div>';
    if (live)
      h += '<h4>📊 Tabla en vivo</h4>' + (st.rows && st.rows.length ? '<ol class="tr-rows">' + rowsHtml(st.rows, st.uid, 20) + '</ol>' : '<p class="tr-none">Todavía no hay marcas. ¡Sé el primero!</p>');
    h += '</div>';
    el.innerHTML = h;
    E.paintArts(el, opts.art);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tr]');
      if (b && opts.on) opts.on(b.dataset.tr, t);
    });
    return el;
  }

  window.TOUR = { RULES, CLAIM_DAYS, hash, mapOf, normalize, list, editionAt, editions, status, claimable, prizeFor, placeText, valid, rank, card };
})();
