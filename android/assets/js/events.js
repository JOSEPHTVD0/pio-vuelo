/* ============================================================
 * Eventos especiales. Un solo sitio para el juego y el panel:
 *   - qué se puede pedir en una misión y cómo se explica (METRICS)
 *   - lectura y limpieza de los documentos de adminEvents (normalize)
 *   - cuándo empieza y termina cada evento, también los repetidos
 *   - la tarjeta que ve el jugador (card), que el panel usa como vista previa
 * El panel carga una copia (admin/game/events.js, tools/sync-android-assets.js).
 * ============================================================ */
(function () {
  'use strict';
  const DAY = 86400000;
  const HOUR = 3600000;
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const int = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(n) || 0)));
  const nf = (n) => Math.floor(Number(n) || 0).toLocaleString('es');

  /* Lo que puede pedir una misión. stat = contador del juego que la mide
   * (se cuenta desde que empieza el evento); go = botón de acceso directo. */
  const METRICS = {
    runs: { icon: '🕊️', name: 'Jugar partidas', stat: 'flights', one: 'Juega 1 partida', many: 'Juega {n} partidas', how: 'Cada vuelo que termines suma 1, en cualquier modo.', go: 'play', rec: [5, 10, 20] },
    pipes: { icon: '🟩', name: 'Cruzar tubos', stat: 'pipes', one: 'Cruza 1 tubo', many: 'Cruza {n} tubos', how: 'Pasa por el hueco sin chocar. Se suman los tubos de todas tus partidas.', go: 'play', rec: [50, 100, 250] },
    coins: { icon: '🪙', name: 'Recoger monedas', stat: 'coinsGot', one: 'Recoge 1 moneda', many: 'Recoge {n} monedas', how: 'Toca las monedas mientras vuelas. Las de premios no cuentan.', go: 'play', rec: [60, 150, 400] },
    dist: { icon: '📏', name: 'Volar distancia', stat: 'dist', one: 'Vuela 1 metro', many: 'Vuela {n} metros', how: 'Se suman los metros de todos tus vuelos.', go: 'play', rec: [500, 1500, 4000] },
    score: { icon: '🏆', name: 'Puntos en una partida', stat: '', one: 'Consigue 1 punto en una partida', many: 'Consigue {n} puntos en una partida', how: 'Tiene que ser en un solo vuelo. Cuenta tu mejor marca durante el evento.', go: 'play', rec: [15, 30, 60] },
    time: { icon: '⏱️', name: 'Minutos en el aire', stat: 'timePlayed', div: 60, one: 'Vuela 1 minuto', many: 'Vuela {n} minutos', how: 'Se suma el tiempo de todos tus vuelos.', go: 'play', rec: [5, 15, 40] },
    enemies: { icon: '🦇', name: 'Esquivar enemigos', stat: 'enemiesGot', one: 'Esquiva 1 enemigo', many: 'Esquiva {n} enemigos', how: 'Deja atrás a los enemigos que aparecen en vuelo sin chocar con ellos.', go: 'play', rec: [10, 25, 60] },
    bosses: { icon: '👹', name: 'Vencer jefes', stat: 'bossDefeated', one: 'Vence a 1 jefe', many: 'Vence a {n} jefes', how: 'Cruza todos los tubos del jefe. En el modo Jefe aparecen más seguido.', go: 'play', rec: [1, 3, 8] },
    powers: { icon: '⚡', name: 'Recoger poderes', stat: 'powersGot', one: 'Recoge 1 poder', many: 'Recoge {n} poderes', how: 'Atrapa las burbujas de poder que flotan entre los tubos.', go: 'play', rec: [5, 15, 40] },
    megas: { icon: '🌟', name: 'Recoger megamonedas', stat: 'megaGot', one: 'Recoge 1 megamoneda', many: 'Recoge {n} megamonedas', how: 'Son las monedas grandes. Aparecen de vez en cuando en vuelo.', go: 'play', rec: [2, 5, 12] },
    tools: { icon: '🎒', name: 'Usar herramientas', stat: 'toolsUsed', one: 'Usa 1 herramienta', many: 'Usa {n} herramientas', how: 'Equípalas en el inventario. Cada una que se gaste en vuelo suma 1.', go: 'inventory', rec: [3, 8, 20] },
    mp: { icon: '👥', name: 'Jugar en multijugador', stat: 'mpMatches', one: 'Juega 1 partida multijugador', many: 'Juega {n} partidas multijugador', how: 'Entra a una sala o a la Arena y termina la partida.', go: 'pvp', rec: [1, 3, 10] },
    mpwins: { icon: '🥇', name: 'Ganar en multijugador', stat: 'mpWins', one: 'Gana 1 partida multijugador', many: 'Gana {n} partidas multijugador', how: 'Queda en primer lugar en una sala o en la Arena.', go: 'pvp', rec: [1, 3, 5] },
    missions: { icon: '📋', name: 'Completar misiones diarias', stat: 'missionsDone', one: 'Completa 1 misión', many: 'Completa {n} misiones', how: 'Cumple misiones en la sección Misiones y reclama su premio.', go: 'missions', rec: [2, 5, 12] },
    daily: { icon: '🎁', name: 'Reclamar el premio diario', stat: 'dailyClaimed', one: 'Reclama 1 premio diario', many: 'Reclama {n} premios diarios', how: 'Entra cada día y recoge tu regalo en la portada.', go: 'daily', rec: [1, 3, 5] },
  };
  const COMMUNITY = {
    runs: { icon: '🕊️', name: 'partidas jugadas', how: 'Cada partida que alguien termina suma 1.' },
    pipes: { icon: '🟩', name: 'tubos superados', how: 'Cada tubo que cruza cualquier jugador suma 1.' },
    coins: { icon: '🪙', name: 'monedas recogidas', how: 'Cada moneda que recoge cualquier jugador en vuelo suma 1.' },
  };
  const KINDS = {
    reto: { icon: '🎯', name: 'Reto', style: 'fuego', what: 'Cumple las misiones y reclama tus premios.' },
    temporada: { icon: '🎪', name: 'Temporada', style: 'fiesta', what: 'Celebración por tiempo limitado con premios especiales.' },
    bonus: { icon: '⚡', name: 'Bonus', style: 'oro', what: 'Ventajas que se activan solas mientras dura.' },
    comunidad: { icon: '🤝', name: 'Comunidad', style: 'bosque', what: 'Todos los jugadores suman juntos para ganar premios.' },
  };
  const STYLES = {
    fiesta: { name: 'Fiesta', c: ['#7b2ff7', '#f107a3', '#ffb03a'], fx: ['🎉', '🎊', '✨', '🎈'] },
    oro: { name: 'Oro', c: ['#b45309', '#f59e0b', '#fde047'], fx: ['🪙', '✨', '⭐', '🪙'] },
    fuego: { name: 'Fuego', c: ['#7f1d1d', '#ef4444', '#fb923c'], fx: ['🔥', '💥', '⚡', '🔥'] },
    hielo: { name: 'Hielo', c: ['#1e3a8a', '#0ea5e9', '#a5f3fc'], fx: ['❄️', '⛄', '✨', '❄️'] },
    bosque: { name: 'Bosque', c: ['#064e3b', '#10b981', '#bef264'], fx: ['🍃', '🌿', '🌼', '🍀'] },
    oceano: { name: 'Océano', c: ['#0c4a6e', '#0891b2', '#67e8f9'], fx: ['🌊', '🐠', '🐚', '💧'] },
    amor: { name: 'Amor', c: ['#831843', '#ec4899', '#fda4af'], fx: ['💗', '🌹', '💖', '💘'] },
    noche: { name: 'Noche', c: ['#1e1b4b', '#6d28d9', '#f97316'], fx: ['🎃', '🦇', '🌙', '👻'] },
    neon: { name: 'Neón', c: ['#111827', '#7c3aed', '#22d3ee'], fx: ['👾', '⚡', '🕹️', '💠'] },
  };

  /* ---------- Lectura de documentos ---------- */
  function cleanItems(arr) {
    return (Array.isArray(arr) ? arr : [])
      .filter((r) => r && ['skin', 'hat', 'fx', 'tool'].indexOf(r.type) !== -1 && r.id)
      .slice(0, 12)
      .map((r) => ({ type: String(r.type), id: String(r.id).slice(0, 64), qty: int(r.qty, 1, 20) }));
  }
  function cleanReward(r) {
    r = r && typeof r === 'object' ? r : {};
    const out = {};
    if (int(r.coins, 0, 999999)) out.coins = int(r.coins, 0, 999999);
    if (int(r.xp, 0, 999999)) out.xp = int(r.xp, 0, 999999);
    if (int(r.parts, 0, 50)) out.parts = int(r.parts, 0, 50);
    if (int(r.shields, 0, 50)) out.shields = int(r.shields, 0, 50);
    const items = cleanItems(r.items);
    if (items.length) out.items = items;
    return Object.keys(out).length ? out : null;
  }
  function cleanMissions(arr) {
    const seen = {};
    return (Array.isArray(arr) ? arr : [])
      .filter((m) => m && Object.prototype.hasOwnProperty.call(METRICS, m.metric) && Number(m.goal) > 0)
      .slice(0, 8)
      .map((m, i) => {
        let id = String(m.id || 'm' + i).slice(0, 24);
        if (seen[id]) id += '-' + i;
        seen[id] = 1;
        return {
          id: id,
          metric: m.metric,
          goal: int(m.goal, 1, 9999999),
          title: String(m.title || '').slice(0, 60),
          desc: String(m.desc || '').slice(0, 160),
          reward: cleanReward(m.reward),
        };
      });
  }
  function cleanRecurrence(rec) {
    if (!rec || typeof rec !== 'object') return null;
    if (rec.type === 'weekly') {
      const days = (Array.isArray(rec.days) ? rec.days : []).map((d) => int(d, 0, 6)).filter((d, i, a) => a.indexOf(d) === i);
      if (!days.length) return null;
      return { type: 'weekly', days: days, startHour: int(rec.startHour, 0, 23), durationHours: Math.max(1, Math.min(24 * 14, Number(rec.durationHours) || 24)) };
    }
    if (rec.type === 'interval') {
      const anchor = Math.max(0, Number(rec.anchorDate) || 0);
      if (!anchor) return null;
      return { type: 'interval', anchorDate: anchor, everyDays: Math.max(1, Math.min(365, Number(rec.everyDays) || 7)), durationHours: Math.max(1, Math.min(24 * 30, Number(rec.durationHours) || 24)) };
    }
    return null;
  }
  // Meta comunitaria: todos suman al mismo contador y cada tramo da un premio.
  function cleanCommunity(cg) {
    if (!cg || typeof cg !== 'object' || !Object.prototype.hasOwnProperty.call(COMMUNITY, cg.metric)) return null;
    const tiers = (Array.isArray(cg.tiers) ? cg.tiers : [])
      .filter((t) => t && Number(t.at) > 0)
      .slice(0, 10)
      .map((t) => ({ at: int(t.at, 1, 999999999), reward: cleanReward(t.reward) }))
      .filter((t) => t.reward)
      .sort((a, b) => a.at - b.at);
    return tiers.length ? { metric: cg.metric, tiers: tiers } : null;
  }
  // Documento de adminEvents → evento completo y con todos los campos válidos.
  function normalize(e, id) {
    e = e || {};
    const kind = Object.prototype.hasOwnProperty.call(KINDS, e.kind) ? e.kind : 'reto';
    const mul = (v) => Math.max(1, Math.min(5, Number(v) || 1));
    const missions = cleanMissions(e.missions);
    return {
      id: String(id || e.id || ''),
      name: String(e.name || 'Evento').slice(0, 48),
      icon: Array.from(String(e.icon || '🎉')).slice(0, 8).join(''),
      desc: String(e.desc || '').slice(0, 300),
      kind: kind,
      style: Object.prototype.hasOwnProperty.call(STYLES, e.style) ? e.style : KINDS[kind].style,
      coins: int(e.coins, 0, 999999),
      xp: int(e.xp, 0, 999999),
      mult: mul(e.mult),
      xpMult: mul(e.xpMult),
      rewards: cleanItems(e.rewards),
      missions: missions,
      needsAll: missions.length > 0 && e.prizeNeeds !== 'none',
      active: e.active !== false,
      teaser: e.teaser !== false,
      start: Math.max(0, Number(e.start) || 0),
      end: Math.max(0, Number(e.end) || 0),
      recurrence: cleanRecurrence(e.recurrence),
      exclusiveMapId: e.exclusiveMapId ? String(e.exclusiveMapId).slice(0, 64) : null,
      communityGoal: cleanCommunity(e.communityGoal),
    };
  }

  /* ---------- Fechas ---------- */
  function weeklyStart(rec, now, offset) {
    const d = new Date(now);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset, rec.startHour);
    return rec.days.indexOf(day.getDay()) === -1 ? 0 : day.getTime();
  }
  // { live, start, end }: la repetición en curso o, si no hay, la próxima.
  // end 0 = sin fin. null = ya terminó y no vuelve.
  function windowOf(ev, now) {
    now = now || Date.now();
    const rec = ev.recurrence;
    if (!rec) {
      if (ev.end && ev.end < now) return null;
      return { live: !ev.start || ev.start <= now, start: ev.start, end: ev.end };
    }
    const dur = rec.durationHours * HOUR;
    if (rec.type === 'interval') {
      const cycle = rec.everyDays * DAY;
      if (now < rec.anchorDate) return { live: false, start: rec.anchorDate, end: rec.anchorDate + dur };
      const start = rec.anchorDate + Math.floor((now - rec.anchorDate) / cycle) * cycle;
      if (now < start + dur) return { live: true, start: start, end: start + Math.min(dur, cycle) };
      return { live: false, start: start + cycle, end: start + cycle + dur };
    }
    for (let off = 0; off >= -15; off--) {
      const s = weeklyStart(rec, now, off);
      if (s && s <= now && now < s + dur) {
        // Si la siguiente repetición empieza antes de que acabe esta, manda la nueva.
        let end = s + dur;
        for (let k = off + 1; k <= off + 7; k++) {
          const n = weeklyStart(rec, now, k);
          if (n > s) {
            end = Math.min(end, n);
            break;
          }
        }
        return { live: true, start: s, end: end };
      }
    }
    for (let off = 0; off <= 7; off++) {
      const s = weeklyStart(rec, now, off);
      if (s > now) return { live: false, start: s, end: s + dur };
    }
    return null;
  }
  // Eventos en curso y próximos (hasta 14 días), ya con su ventana en ev.win.
  function split(events, now, max) {
    now = now || Date.now();
    const all = events
      .filter((e) => e.active)
      .map((e) => Object.assign({}, e, { win: windowOf(e, now) }))
      .filter((e) => e.win);
    const by = (a, b) => (a.win.start || 0) - (b.win.start || 0);
    return {
      active: all.filter((e) => e.win.live).sort(by).slice(0, max || 8),
      upcoming: all.filter((e) => !e.win.live && e.teaser && e.win.start - now < 14 * DAY).sort(by).slice(0, 4),
    };
  }
  function left(ms) {
    ms = Math.max(0, ms);
    const d = Math.floor(ms / DAY);
    const h = Math.floor((ms % DAY) / HOUR);
    const m = Math.floor((ms % HOUR) / 60000);
    if (d) return d + ' d ' + h + ' h';
    if (h) return h + ' h ' + m + ' min';
    return m ? m + ' min' : Math.floor(ms / 1000) + ' s';
  }
  const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  function repeatText(rec) {
    if (!rec) return '';
    if (rec.type === 'interval') return rec.everyDays === 1 ? 'Se repite cada día' : 'Se repite cada ' + rec.everyDays + ' días';
    if (rec.days.length === 7) return 'Se repite cada día';
    return 'Se repite cada ' + rec.days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_NAMES[d]).join(', ');
  }

  /* ---------- Textos ---------- */
  function missionTitle(m) {
    const k = METRICS[m.metric];
    return m.title || (m.goal === 1 ? k.one : k.many.replace('{n}', nf(m.goal)));
  }
  // Premio → [{type, def, icon, name}] para dibujarlo.
  function lookup(type, id) {
    const D = window.DAT;
    return { skin: D.SKINS, hat: D.HATS, fx: D.EFFECTS, tool: D.TOOLS }[type].find((x) => x.id === id || x.key === id) || null;
  }
  function rewardList(r) {
    const out = [];
    if (!r) return out;
    (r.items || r.rewards || []).forEach((it) => {
      const def = window.EVT.lookup(it.type, it.id);
      if (!def) return;
      out.push({ type: it.type, id: it.id, qty: it.qty, def: def, icon: def.icon || '🎒', name: def.name + (it.type === 'tool' && it.qty > 1 ? ' ×' + it.qty : '') });
    });
    if (r.coins) out.push({ type: 'coins', icon: '🪙', name: nf(r.coins) + ' monedas' });
    if (r.xp) out.push({ type: 'xp', icon: '⭐', name: nf(r.xp) + ' XP' });
    if (r.parts) out.push({ type: 'parts', icon: '🔩', name: r.parts === 1 ? '1 pieza' : r.parts + ' piezas' });
    if (r.shields) out.push({ type: 'shields', icon: '🛡️', name: r.shields === 1 ? '1 escudo' : r.shields + ' escudos' });
    return out;
  }
  // Pasos de "Qué hacer", según lo que tenga activado el evento.
  function steps(ev) {
    const out = [];
    const x = (n) => String(n).replace('.', ',');
    if (ev.mult > 1) out.push({ icon: '🪙', t: 'Monedas x' + x(ev.mult), d: 'Juega cualquier partida. El aumento se aplica solo a todo lo que ganes volando.' });
    if (ev.xpMult > 1) out.push({ icon: '⭐', t: 'Experiencia x' + x(ev.xpMult), d: 'Subes de nivel más rápido en cada partida, sin activar nada.' });
    const map = ev.exclusiveMapId && window.DAT.MAPS.find((m) => m.id === ev.exclusiveMapId);
    if (map) out.push({ icon: map.icon || '🗺️', t: 'Mapa gratis: ' + map.name, d: 'Puedes volar en él sin comprarlo mientras dure el evento.', act: 'map', label: 'Usar mapa' });
    if (ev.missions.length) out.push({ icon: '🎯', t: ev.missions.length === 1 ? 'Completa la misión' : 'Completa ' + ev.missions.length + ' misiones', d: 'El progreso cuenta desde que empieza el evento. Cada misión tiene su propio premio.' });
    if (ev.communityGoal) out.push({ icon: '🤝', t: 'Suma con todos los jugadores', d: COMMUNITY[ev.communityGoal.metric].how + ' Al llegar a cada meta, todos pueden reclamar el premio.' });
    if (rewardList(ev).length) out.push({ icon: '🎁', t: 'Reclama el premio final', d: ev.needsAll ? 'Se desbloquea al completar todas las misiones.' : 'Es un regalo por entrar: tócalo y es tuyo.' });
    return out;
  }

  /* ---------- Tarjeta ---------- */
  function rewardsHtml(r, big) {
    return rewardList(r)
      .map((p) => {
        const drawn = ['skin', 'hat', 'fx'].indexOf(p.type) !== -1;
        return '<span class="evx-rw' + (big ? ' big' : '') + (drawn ? ' art' : '') + '">' + (drawn ? '<i data-evx-art="' + p.type + '|' + esc(p.id) + '"></i>' : '<i class="ico">' + p.icon + '</i>') + '<b>' + esc(p.name) + '</b></span>';
      })
      .join('');
  }
  function bar(have, goal) {
    const pct = Math.max(0, Math.min(100, (have / goal) * 100));
    return '<div class="evx-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + goal + '" aria-valuenow="' + Math.min(have, goal) + '"><i style="width:' + pct.toFixed(1) + '%"></i></div>';
  }
  /* Portada con color, icono y cuenta atrás. La usan los eventos del panel y
   * los de temporada: o = {icon, name, desc, tag, c:[3], fx:[], until, prefix}. */
  function banner(o) {
    const fx = (o.fx || []).slice(0, 4).map((f, i) => '<span class="f' + i + '" aria-hidden="true">' + esc(f) + '</span>').join('');
    return (
      '<div class="evx-hero" style="--e1:' + o.c[0] + ';--e2:' + o.c[1] + ';--e3:' + o.c[2] + '">' + fx +
      '<div class="evx-ico">' + esc(o.icon) + '</div>' +
      '<div class="evx-head"><div class="evx-tags">' + o.tags.map((t) => '<span>' + esc(t) + '</span>').join('') + '</div>' +
      '<h3>' + esc(o.name) + '</h3>' + (o.desc ? '<p>' + esc(o.desc) + '</p>' : '') +
      (o.until ? '<div class="evx-time">⏳ <span>' + (o.prefix || 'Termina en') + '</span> <b data-evx-until="' + o.until + '">' + left(o.until - Date.now()) + '</b></div>' : '') +
      '</div></div>'
    );
  }
  const GO_LABEL = { play: 'Jugar', inventory: 'Equipar', pvp: 'Ir a multijugador', missions: 'Ver misiones', daily: 'Ver premio' };
  /* Tarjeta completa.
   * st: { missions: {id: {have, done, claimed}}, prize: {ready, claimed, left},
   *       community: número o null, tiersClaimed: [bool] }
   * opts: { art(type, def, w, h) → canvas, on(acción, dato), soon, open } */
  function card(ev, st, opts) {
    st = st || {};
    opts = opts || {};
    const sty = STYLES[ev.style];
    const kind = KINDS[ev.kind];
    const win = ev.win || windowOf(ev) || { live: false, start: ev.start, end: ev.end };
    const el = document.createElement('section');
    el.className = 'evx' + (opts.soon ? ' soon' : '');
    el.dataset.ev = ev.id;
    el.style.setProperty('--e1', sty.c[0]);
    el.style.setProperty('--e2', sty.c[1]);
    el.style.setProperty('--e3', sty.c[2]);
    const tags = [kind.icon + ' ' + kind.name];
    if (ev.recurrence) tags.push('🔁 ' + repeatText(ev.recurrence));
    let h = banner({ icon: ev.icon, name: ev.name, desc: ev.desc || kind.what, tags: tags, c: sty.c, fx: sty.fx, until: opts.soon ? win.start : win.end, prefix: opts.soon ? 'Empieza en' : '' });
    h += '<div class="evx-body">';
    const how = steps(ev);
    if (how.length)
      h +=
        '<h4>📖 Qué hacer</h4><ol class="evx-steps">' +
        how.map((s) => '<li><i>' + s.icon + '</i><div><b>' + esc(s.t) + '</b><p>' + esc(s.d) + '</p></div>' + (s.act && !opts.soon ? '<button type="button" class="evx-btn alt" data-evx="' + s.act + '">' + s.label + '</button>' : '') + '</li>').join('') +
        '</ol>';
    if (ev.missions.length) {
      const doneN = ev.missions.filter((m) => ((st.missions || {})[m.id] || {}).done).length;
      h += '<h4>🎯 Misiones <span class="evx-count">' + doneN + ' / ' + ev.missions.length + '</span></h4><div class="evx-ms">';
      ev.missions.forEach((m) => {
        const k = METRICS[m.metric];
        const s = (st.missions || {})[m.id] || { have: 0 };
        const btn = opts.soon
          ? ''
          : s.claimed
            ? '<span class="evx-ok">✓ Reclamado</span>'
            : s.done
              ? m.reward
                ? '<button type="button" class="evx-btn" data-evx="mission" data-id="' + esc(m.id) + '">Reclamar</button>'
                : '<span class="evx-ok">✓ Completada</span>'
              : '<button type="button" class="evx-btn alt" data-evx="go" data-id="' + k.go + '">' + GO_LABEL[k.go] + '</button>';
        h +=
          '<article class="evx-m' + (s.claimed || (s.done && !m.reward) ? ' got' : s.done ? ' ready' : '') + '"><div class="evx-m-ico">' + k.icon + '</div><div class="evx-m-main"><b>' + esc(missionTitle(m)) + '</b><p>' + esc(m.desc || k.how) + '</p>' +
          (opts.soon ? '' : '<div class="evx-prog">' + bar(s.have, m.goal) + '<span>' + nf(Math.min(s.have, m.goal)) + ' / ' + nf(m.goal) + '</span></div>') +
          '<div class="evx-m-foot">' + (m.reward ? '<div class="evx-rws">' + rewardsHtml(m.reward) + '</div>' : '<div class="evx-rws"></div>') + btn + '</div></div></article>';
      });
      h += '</div>';
    }
    if (ev.communityGoal) {
      const g = ev.communityGoal;
      const c = COMMUNITY[g.metric];
      const top = g.tiers[g.tiers.length - 1].at;
      const have = Number(st.community) || 0;
      h +=
        '<h4>🤝 Meta de la comunidad</h4><div class="evx-com"><div class="evx-prog">' + bar(have, top) + '<span>' + (st.community == null ? '…' : nf(have)) + ' / ' + nf(top) + ' ' + c.name + '</span></div>' +
        g.tiers
          .map((t, i) => {
            const ok = have >= t.at;
            const got = ok && st.tiersClaimed && st.tiersClaimed[i];
            return '<div class="evx-tier' + (got ? ' got' : ok ? ' ready' : '') + '"><span class="evx-at">' + c.icon + ' ' + nf(t.at) + '</span><div class="evx-rws">' + rewardsHtml(t.reward) + '</div>' + (opts.soon ? '' : got ? '<span class="evx-ok">✓ Reclamado</span>' : ok ? '<button type="button" class="evx-btn" data-evx="tier" data-id="' + i + '">Reclamar</button>' : '<span class="evx-lock">🔒</span>') + '</div>';
          })
          .join('') +
        '</div>';
    }
    if (rewardList(ev).length) {
      const p = st.prize || { left: ev.needsAll ? ev.missions.length : 0 };
      const locked = !p.claimed && p.left > 0;
      h +=
        '<h4>🏆 Premio final</h4><div class="evx-prize' + (p.claimed ? ' got' : locked ? '' : ' ready') + '"><div class="evx-rws">' + rewardsHtml(ev, true) + '</div>' +
        (opts.soon
          ? ''
          : '<button type="button" class="evx-btn wide" data-evx="prize"' + (p.claimed || locked ? ' disabled' : '') + '>' +
            (p.claimed ? '✓ Reclamado' : locked ? (p.left === 1 ? '🔒 Falta 1 misión' : '🔒 Faltan ' + p.left + ' misiones') : 'Reclamar premio') + '</button>') +
        '</div>';
    }
    h += '</div>';
    el.innerHTML = h;
    paintArts(el, opts.art);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-evx]');
      if (b && el.contains(b) && opts.on) opts.on(b.dataset.evx, b.dataset.id || '', ev);
    });
    return el;
  }
  function paintArts(root, art) {
    if (!art) return;
    root.querySelectorAll('[data-evx-art]').forEach((box) => {
      const p = box.dataset.evxArt.split('|');
      const def = window.EVT.lookup(p[0], p[1]);
      const big = box.parentNode.classList.contains('big');
      if (def) box.appendChild(big ? art(p[0], def, 92, 64) : art(p[0], def, 44, 32));
    });
  }
  // Cuentas atrás a la vista: se actualizan sin redibujar la tarjeta.
  let ticker = 0;
  function tick(onEnd) {
    clearInterval(ticker);
    ticker = setInterval(() => {
      const list = document.querySelectorAll('[data-evx-until]');
      if (!list.length) {
        clearInterval(ticker);
        return;
      }
      let ended = false;
      list.forEach((n) => {
        const ms = Number(n.dataset.evxUntil) - Date.now();
        const t = left(ms);
        if (n.textContent !== t) n.textContent = t;
        if (ms <= 0) ended = true;
      });
      if (ended) {
        clearInterval(ticker);
        if (onEnd) onEnd();
      }
    }, 1000);
  }

  window.EVT = { METRICS, COMMUNITY, KINDS, STYLES, normalize, cleanReward, windowOf, split, left, repeatText, missionTitle, lookup, rewardList, steps, banner, card, rewardsHtml, paintArts, tick };
})();
