/* Núcleo del juego: bucle, física, obstáculos, monedas, enemigos y dificultad progresiva */
window.G = (function () {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let W = 0,
    H = 0;
  let groundH = 0;

  let state = 'load'; // load | menu | play | over
  let paused = false;
  let resumeLeft = 0; // cuenta atrás de 3 s al salir de pausa (0 = jugando)
  let t = 0;
  let lastTime = 0;
  let rafId = 0;
  let halted = false; // suspendido (pantalla apagada / app en segundo plano)
  const PVP_AWAY_MS = 5000; // margen para una llamada o un cambio de app fugaz
  let pvpAwayAt = 0; // momento en que se minimizó la app durante una partida online
  let autoPaused = false; // el juego se pausó SOLO al apagar la pantalla
  let loopActive = false;

  let bird = null;
  let pipes = [];
  let coins = [];
  let enemies = [];
  let score = 0;
  let pipesDone = 0;
  let nearMissStreak = 0;
  let runNearMiss = 0;
  let coinCount = 0;
  let runSeconds = 0;
  let spawnDist = 0;
  let spawnEDist = 0;
  let spawnPwDist = 0;
  let spawnMegaDist = 0;
  let spawnChDist = 0;
  let nextMile = 1; // próximo hito de distancia (cada 100 m)
  let oasisLast = 0; // metros contados por la herramienta Oasis (cada 10 m)
  let totalDist = 0;
  let powers = [];
  let eff = {
    magnet: 0,
    slow: 0,
    x2: 0,
    xc: 0,
    gem: 0,
    clock: 0,
    turbo: 0,
    combo: 0,
    shield: 0,
    ghost: 0,
    frenzy: 0,
    bomb: 0,
    aura: 0,
    twin: 0,
    ferro: 0,
    rescueNext: 0,
  }; // hasta qué instante (t) dura cada efecto
  let effDur = {}; // duración total de cada efecto (para la barra de tiempo del HUD)
  let invulnT = 0; // fin de invulnerabilidad breve tras romper el escudo
  let runShields = 0; // escudos recogidos en ESTA partida (acumulativos, no persisten)
  let usedStockShield = false; // ya se gastó el máximo de 1 escudo guardado en esta partida
  let clockFreeze = -1; // dificultad congelada por el Reloj Estelar (puntuación congelada)
  let rt = {
    slow: false,
    magnet: false,
    coins: false,
    boost: false,
    luck: false,
    hype: false,
    oasis: false,
    doble: false,
    para: false,
    zoom: false,
    mirilla: false,
    amuleto: false,
    rescate: false,
    ticket: false,
    radar: false,
    bala: false,
    flot: false,
    legend: false,
  }; // herramientas de la bolsa activas esta partida
  let runSpawnWorth = 0; // valor ponderado de las monedas que han salido esta partida (ticket)
  let runColWorth = 0; // valor ponderado de las monedas recogidas esta partida (ticket)
  let worldSpeed = 0;
  let challengeMap = null; // escenario fijo del desafío diario
  let lastCy = null; // último hueco generado (para acotar el salto entre tuberías)
  let lastPipeX = -1; // posición x del último tubo generado
  let combo = 0;
  let readyTap = false;
  let airborne = false;
  let pendingAutoTools = false; // diferir habilidades automáticas hasta el primer aleteo real
  // Modos retirados del juego: se conservan en el código para no romper guardados antiguos,
  // pero ningún acceso puede volver a iniciarlos. El multijugador ('pvp') se
  // reactivó en v3.17.1 y ya no está en esta lista.
  const BLOCKED_MODES = new Set(['goal', 'record', 'duel']);
  function blockedMode(m) {
    return BLOCKED_MODES.has(m);
  }

  let diff = null;
  let mapCfgCur = {
    speedMul: 1,
    gravMul: 1,
    gapMul: 1,
    spawnMul: 1,
    coinMul: 1,
    wind: false,
  }; // mecánicas del mapa activo
  let lvl = 1;
  let mode = 'free'; // free | goal | challenge | duel | zen | boss | wind | record | replay | pvp
  let clearedFlag = false; // evita disparar la superación de un modo 2 veces
  let goalTarget = 0; // meta de tubos del modo 'Con metas' (0 = sin meta)
  let radarTick = 0; // acumulador para refrescar el mapa táctico a ~8 fps
  let runMap = 'day'; // escenario con el que se empezó la carrera (para los récords)

  // Multijugador online (sala privada 1v1)
  let pvp = null; // { code, side, cfg, rival, done, stopWatch, lastReport, room, result }
  let pvpGoal = 0; // tubos necesarios para completar la carrera
  let pvpTimeLimit = 0; // segundos de límite (0 = sin límite)
  let pvpKills = 0; // enemigos eliminados en Rompe récords / sala
  let pvpSelfDeath = false; // mi ave ya cayó y estoy en modo espectador
  let pvpDeathAt = 0; // segundo exacto de mi caída (supervivencia)
  let pvpRivalSeenDead = false;
  // Fantasma del rival en pantalla (drawPvpRival): se interpola entre los
  // dos últimos reportes (cada ~0.4 s) para que se mueva fluido en vez de
  // saltar de golpe a cada actualización de la sala.
  let pvpGhostPrev = null;
  let pvpGhostCur = null;
  let pvpGhostAt = 0; // instante (reloj de juego "t") del último cambio real
  let pvpGhostInterval = 0.4; // se ajusta solo al intervalo real observado
  // Rompe récords: proyectiles reales que eliminan enemigos
  let shots = [];
  let shotCooldown = 0;
  let runKills = 0;
  let recordPrev = 0;
  let recordNew = 0;
  let recordName = '';

  // RNG determinado por semilla (partida idéntica para todos: Semilla diaria + Replay fiel)
  let rng = Math.random;
  let curSeed = 0;
  let tour = null; // torneo en curso: { seed, map, diff, rules, enemies, powers, done(score) }
  let tourSeq = {};
  // En un torneo cada tubo, moneda, enemigo… sale de su propia semilla (tipo y
  // número de orden): lo que haga un jugador no cambia el recorrido.
  function course(kind, make) {
    if (mode !== 'tour') return make();
    const keep = rng;
    tourSeq[kind] = (tourSeq[kind] || 0) + 1;
    rng = mulberry32(TOUR.hash(curSeed + kind + tourSeq[kind]));
    try {
      return make();
    } finally {
      rng = keep;
    }
  }
  // Entrega la marca una sola vez, también si se abandona el vuelo.
  function tourFinish() {
    const c = tour;
    tour = null;
    if (c && c.done) c.done(score);
  }
  let replayTaps = []; // tiempos (ms) de cada aleteo de la partida actual (modo free)
  let replayMode = false; // reproduciendo un Replay
  let replayIdx = 0;
  let replayRec = null; // MediaRecorder del export de video
  let hitHappened = false; // ¿hubo contacto en esta partida? (logro "sin tocar")
  let rival = null; // IA del Duelo de Aves
  let wind = { on: false, t0: 0, dur: 0, dir: 0 };
  let windZoneLast = 0;
  let slowT = 0; // cámara lenta al morir / derrotar al jefe
  let slowDur = 0.6;
  let bossFlash = 0; // destello rojo al aparecer el jefe
  let drafts = []; // corrientes de aire verticales (v3.30)
  let draftZoneLast = 0;
  let windArrows = false; // flechas grandes de viento (modo Viento)
  let giantsMade = 0; // tuberías generadas (cada 6 -> gigante)
  let nextWindPts = 150;
  let birds = []; // BIRDS: el ave de la partida (siempre una)
  let bossGroup = null; // jefe activo (tubería gigante con vida)
  let bossNext = false; // el siguiente tubo a generar es la fase de jefe
  let bossPendAt = 20; // cada cuántos tubos aparece el jefe (20)
  let zenLast = 0; // metros ya contados como puntos en Zen

  const PHYS = { gravity: 1500, flapVel: -460, maxFall: 820 };
  const SKIN_DEF_STATS = { spd: 1, flap: 1, grav: 1, gap: 1 };
  let skinStats = SKIN_DEF_STATS; // multiplicadores de vuelo del ave equipada (data.js SKIN_STATS)
  const ip = { width: 78 };
  const MIN_PIPE_PAD = 30; // separación horizontal mínima entre cuerpos de tubos
  const SPAWN_PAD = 26; // margen extra para validar posiciones de objetos
  const LEVEL_STEP = 8;
  const DUEL_PIPES = 12; // Tubos que hay que pasar en el Duelo de Aves
  const TUBO_MAX_LEVEL = 50; // Las tuberías fijan su dificultad al alcanzar el nivel 50

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashSeed(str) {
    let h = 1779033703;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return h >>> 0;
  }
  function dayKey() {
    const n = new Date();
    const p = (v) => (v < 10 ? '0' : '') + v;
    return n.getFullYear() + '-' + p(n.getMonth() + 1) + '-' + p(n.getDate());
  }
  function daySeed() {
    return hashSeed(dayKey());
  }
  const POWERS = [
    { type: 'x2', color: '#ffe066', icon: '✨' },
    { type: 'xc', color: '#b2ff59', icon: '💰' },
    { type: 'magnet', color: '#ff7043', icon: '🧲' },
    { type: 'slow', color: '#ffd54f', icon: '⏳' },
    { type: 'gem', color: '#e1bee7', icon: '💎' },
    { type: 'shield', color: '#29b6f6', icon: '🛡️' },
    { type: 'ghost', color: '#b388ff', icon: '👻' },
    // Nuevos: reutilizan el mismo sistema de efectos que ya usan las
    // herramientas manuales (combo/aura), ahora también se pueden recoger
    // al azar durante el vuelo.
    { type: 'combo', color: '#ff9100', icon: '🔥' },
    { type: 'aura', color: '#b388ff', icon: '🕉️' },
  ];

  // Puntuación "equivalente" que marca la dificultad (congelada por el Reloj Estelar).
  function effScore() {
    if (eff.clock > t && clockFreeze >= 0) return clockFreeze;
    return score;
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function dprCap() {
    // Calidad de render adaptada al dispositivo y al ajuste de gráficos:
    // menos píxeles = menos batería y menos cierres en móviles modestos.
    const s = window.SAVE && SAVE.get ? SAVE.get() : null;
    const gfx = s && s.set ? s.set.gfx : 'high';
    let cap = gfx === 'low' ? 1 : gfx === 'medium' ? 1.5 : 2;
    const mem = navigator.deviceMemory || 4;
    const cores = navigator.hardwareConcurrency || 4;
    if (mem && mem <= 3) cap = Math.min(cap, 1.25);
    if (cores && cores <= 4) cap = Math.min(cap, 1.5);
    return Math.max(1, Math.min(2, cap));
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap());
    const nw = Math.max(320, window.innerWidth);
    const nh = Math.max(320, window.innerHeight);
    if (
      nw === W &&
      nh === H &&
      canvas.width === Math.floor(nw * dpr) &&
      canvas.height === Math.floor(nh * dpr)
    )
      return;
    W = nw;
    H = nh;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    groundH = Math.max(64, H * 0.11);
    ip.width = clamp(Math.round(W * 0.085), 62, 84);
    clampPipesToScreen(); // al girar/redimensionar los huecos existentes siguen siendo válidos
    BG.resize(W, H);
  }

  // Calidad automática: si los FPS bajan, se recorta el presupuesto de partículas.
  let fpsEma = 60,
    qualityTick = 0;
  function autoQuality(rawDt) {
    if (!(rawDt > 0)) return;
    fpsEma = fpsEma * 0.94 + (1 / rawDt) * 0.06;
    qualityTick += rawDt;
    if (qualityTick < 2 || !window.FX || !FX.setBudget) return;
    qualityTick = 0;
    const s = window.SAVE && SAVE.get ? SAVE.get() : null;
    const gfx = s && s.set ? s.set.gfx : 'high';
    const base = gfx === 'high' ? 420 : gfx === 'medium' ? 280 : 160;
    const b = fpsEma < 40 ? Math.round(base * 0.55) : fpsEma < 52 ? Math.round(base * 0.78) : base;
    FX.setBudget(b);
    // Muy pocos FPS sostenidos: modo ligero (sin desenfoques ni animaciones de fondo).
    try {
      const root = document.documentElement;
      if (fpsEma < 32) root.classList.add('pv-lite');
      else if (fpsEma > 54 && !root.classList.contains('pv-forcelite')) root.classList.remove('pv-lite');
    } catch (e) {}
  }

  // Reajusta huecos ya generados al tamaño actual de pantalla (evita tubos
  // atravesando el suelo o el techo tras rotar el móvil o cambiar de ventana).
  function clampPipesToScreen() {
    if (!pipes || !pipes.length) return;
    const playTop = 70;
    const playBot = H - groundH - 8;
    const free = Math.max(90, playBot - playTop);
    pipes.forEach((p) => {
      p.w = clamp(p.w, 46, Math.max(46, W * 0.5));
      p.gapHalf = clamp(p.gapHalf, 40, Math.max(40, free / 2 - 30));
      let minCy = playTop + p.gapHalf;
      let maxCy = playBot - p.gapHalf;
      if (maxCy < minCy) {
        // pantalla muy baja: centra el hueco y reduce el alto si hace falta
        p.gapHalf = Math.max(36, (playBot - playTop) / 2 - 20);
        const c = (playTop + playBot) / 2;
        p.gap = c;
      } else {
        p.gap = clamp(p.gap, minCy, maxCy);
      }
      if (p.mv) {
        p.mv.amp = Math.max(0, Math.min(p.mv.amp, Math.min(p.gap - minCy, maxCy - p.gap)));
        p.mv.base = p.gap;
      }
    });
  }

  function difficultyFor(sc, diffc) {
    const d = diffc || diff || DAT.getDiff(SAVE.get().set.diff);
    // Suavizado: crece más lento, tope más bajo y conserva margen jugable.
    // Las tuberías alcanzan su nivel de dificultad máximo en el nivel 50 y ahí se quedan.
    const scTubo = Math.min(sc, (TUBO_MAX_LEVEL - 1) * LEVEL_STEP);
    const mcfg = mapCfgCur || {};
    const speed = (145 + scTubo * 5.6) * d.speedMul * (mcfg.speedMul || 1);
    const gapMin = Math.max(116 * d.gapMul, 126 - scTubo * 0.62) * (mcfg.gapMul || 1);
    const gapVar = (H * 0.47 * d.gapMul - scTubo * 1.9) * (mcfg.gapMul || 1);
    const gap = Math.max(gapMin, gapVar);
    return {
      speed: Math.min(speed, 340 * d.speedMul * (mcfg.speedMul || 1)),
      gap: gap,
      spawnEvery:
        Math.max(195, ip.width * 4.25) * d.spawnMul * (mcfg.spawnMul || 1) -
        Math.min(scTubo * 0.85, 88),
      enemyEvery: Math.max(1150, 1980 - sc * 28) * d.spawnMul * (mcfg.spawnMul || 1),
      powerEvery: Math.max(1400, 3000 - sc * 15),
      megaEvery: Math.max(300, 430 - sc * 3),
      chainEvery: Math.max(900, 2200 - sc * 9),
      level: Math.min(Math.floor(sc / LEVEL_STEP) + 1, TUBO_MAX_LEVEL),
    };
  }

  // Dificultad vigente
  function curD(sc) {
    return difficultyFor(sc);
  }

  function newRun() {
    if (!SAVE.get()) SAVE.load();
    clearResumeCountdown();
    bird = {
      x: W * 0.28,
      y: H * 0.42,
      y0: H * 0.42,
      vy: 0,
      r: clamp(Math.min(W, H) * 0.05, 18, 25),
      rot: 0,
      squish: 1,
      wingPhase: 0,
      dead: false,
      pipes: 0,
    };
    birds = [bird];
    pipes = [];
    coins = [];
    enemies = [];
    powers = [];
    score = 0;
    pipesDone = 0;
    nearMissStreak = 0;
    runNearMiss = 0;
    coinCount = 0;
    pvpKills = 0;
    pvpSelfDeath = false;
    pvpDeathAt = 0;
    pvpRivalSeenDead = false;
    shots = [];
    shotCooldown = 0;
    runKills = 0;
    const rec = mode === 'record' && SAVE.killRecord ? SAVE.killRecord() : { best: 0, name: '' };
    recordPrev = rec.best || 0;
    recordNew = recordPrev;
    recordName = rec.name || '';
    runSpawnWorth = 0;
    runColWorth = 0;
    runSeconds = 0;
    spawnDist = 0;
    spawnEDist = 0;
    spawnPwDist = 0;
    spawnMegaDist = 0;
    spawnChDist = 0;
    nextMile = 1;
    totalDist = 0;
    combo = 0;
    lvl = 1;
    oasisLast = 0;
    eff.magnet = 0;
    eff.slow = 0;
    eff.x2 = 0;
    eff.xc = 0;
    eff.gem = 0;
    eff.clock = 0;
    eff.turbo = 0;
    eff.combo = 0;
    eff.shield = 0;
    eff.ghost = 0;
    eff.frenzy = 0;
    eff.bomb = 0;
    eff.aura = 0;
    eff.twin = 0;
    eff.ferro = 0;
    eff.rescueNext = 0;
    invulnT = 0;
    effDur = {}; // los cronómetros del HUD arrancan limpios en cada vuelo
    // Los escudos recogidos en vuelo son de esta partida. Los comprados se
    // guardan en SAVE.shields, pero solo se puede gastar uno por partida.
    runShields = 0;
    usedStockShield = false;
    clockFreeze = -1;
    rt.slow = false;
    rt.magnet = false;
    rt.coins = false;
    rt.boost = false;
    rt.luck = false;
    rt.score = false;
    rt.sprint = false;
    rt.hype = false;
    rt.oasis = false;
    rt.doble = false;
    rt.titan = false;
    rt.fenix = false;
    rt.para = false;
    rt.zoom = false;
    rt.mirilla = false;
    rt.amuleto = false;
    rt.rescate = false;
    rt.ticket = false;
    rt.radar = false;
    rt.bala = false;
    rt.flot = false;
    rt.legend = false;
    oasisLast = 0;
    clearedFlag = false;
    readyTap = true;
    airborne = false;
    pendingAutoTools = false;
    replayTaps = [];
    replayIdx = 0;
    hitHappened = false;
    lastCy = null;
    lastPipeX = -1;
    wind.on = false;
    windZoneLast = 0;
    drafts = [];
    draftZoneLast = 0;
    giantsMade = 0;
    nextWindPts = 150;
    windArrows = plays('wind');
    bossGroup = null;
    bossNext = false;
    bossPendAt = 20;
    zenLast = 0;
    goalTarget = mode === 'goal' ? SAVE.getGoalPipes() : 0;
    radarTick = 0;
    if (window.RADAR) RADAR.resetTrail();
    if (mode === 'pvp' && pvp) {
      curSeed = pvp.cfg.seed;
      rng = mulberry32(curSeed);
    } else if (mode === 'tour' && tour) {
      curSeed = tour.seed;
      rng = mulberry32(curSeed);
      tourSeq = {};
      usedStockShield = true; // los escudos guardados no valen en un torneo
    } else if (mode === 'challenge') {
      curSeed = daySeed();
      rng = mulberry32(curSeed);
    } else if (mode === 'replay') {
      const rp = SAVE.getReplay();
      replayMode = !!rp;
      if (rp) {
        curSeed = rp.seed || 0;
        rng = mulberry32(curSeed);
        replayTaps = Array.isArray(rp.taps) ? rp.taps : [];
        replayIdx = 0;
      } else {
        curSeed = 0;
        rng = Math.random;
      }
    } else {
      curSeed = ((Date.now() ^ SAVE.get().stats.flights) % 0x7fffffff) ^ 0x9e3779b9;
      rng = mulberry32(curSeed);
    }
    const rp = SAVE.getReplay();
    rival =
      mode === 'duel'
        ? { prog: 0, strength: clamp(0.6 + SAVE.get().level * 0.02, 0.55, 1.3) }
        : null;
    const mapId =
      mode === 'pvp' && pvp
        ? pvp.cfg.map
        : mode === 'tour' && tour
          ? tour.map
        : mode === 'challenge'
          ? challengeMap
          : mode === 'replay' && replayMode && rp
            ? rp.map
            : SAVE.get().map;
    runMap = mapId;
    mapCfgCur = DAT.mapCfg(mapId); // cada mapa altera velocidad, gravedad, huecos, monedas y viento
    try {
      if (mode !== 'pvp' && !tut) {
        SAVE.albumFind('m_' + mapId);
        SAVE.albumFind('b_' + SAVE.get().skin);
      }
    } catch (e) {}
    diff = DAT.getDiff(
      mode === 'pvp' && pvp ? pvp.cfg.diff : mode === 'tour' && tour ? tour.diff : mode === 'challenge' ? 'normal' : SAVE.get().set.diff,
    );
    ENTS.setHC(!!SAVE.get().set.hc);
    if (ENTS.setArtStyle) ENTS.setArtStyle(SAVE.get().set.artStyle || 'classic');
    skinStats = mode === 'tour' ? SKIN_DEF_STATS : DAT.skinStats(SAVE.get().skin);
    worldSpeed = 0;
    FX.clear();
    FX.shake(0);
    BG.init(mapId);
    BG.reset();
    if (SND.setMapTheme) SND.setMapTheme(mapId); // música propia del escenario
    if (!plays('zen')) preSpawnPipes(); // Zen: sin tubos, solo vuelo libre
  }

  // Obstáculos ya visibles en pantalla durante la fase "listo"
  function preSpawnPipes() {
    const D = curD(0);
    mkPipe(W * 0.82, D);
    const last = pipes[pipes.length - 1];
    const base = last ? last.x + last.w + Math.max(64, D.spawnEvery) : W * 0.82 + D.spawnEvery;
    mkPipe(Math.max(W * 0.82 + D.spawnEvery + ip.width, base), D);
  }

  // Primer x (a la derecha de x) cuyo cuerpo no se solape con otro tubo.
  function safePipeX(x, w, pad) {
    const gap = Math.max(10, pad || MIN_PIPE_PAD);
    let nx = x;
    for (let guard = 0; guard < 40; guard++) {
      let hit = null;
      for (let i = 0; i < pipes.length; i++) {
        const p = pipes[i];
        if (nx < p.x + p.w + gap && nx + w > p.x - gap) {
          hit = p;
          break;
        }
      }
      if (!hit) break;
      nx = hit.x + hit.w + gap;
    }
    return nx;
  }

  function mkPipe(x, D) {
    course('tubo', () => buildPipe(x, D));
  }
  function buildPipe(x, D) {
    const margin = 80;
    const big = giantsMade > 0 && giantsMade % 6 === 0; // tubería gigante cada 6
    const w = big ? ip.width * 1.7 : ip.width;
    x = safePipeX(x, w, MIN_PIPE_PAD); // raíz: nunca dos tubos encima
    // Fase de jefe: el siguiente tubo se sustituye por la tubería gigante con vida
    if (plays('boss') && bossNext && !bossGroup) {
      bossNext = false;
      mkBoss(x, D);
      return;
    }
    // El hueco mínimo siempre deja espacio real para el pajarito
    const minGap = bird.r * 2 + 36;
    const gap = Math.max(minGap, D.gap * (big ? 0.8 : 1) * skinStats.gap);
    const gapHalf = gap / 2;
    const minCy = margin + gapHalf;
    const maxCy = H - groundH - gapHalf - margin;
    // Salto vertical acotado por la distancia horizontal real hasta el tubo anterior:
    // nunca más de ~55% de esa distancia para que siempre haya sitio para cruzar
    const dxPrev = lastPipeX >= 0 ? Math.max(40, x - lastPipeX) : D.spawnEvery;
    const maxStep = clamp(dxPrev * 0.55, 56, H * 0.3);
    const lo = Math.min(minCy, maxCy),
      hi = Math.max(minCy, maxCy);
    const low = lastCy === null ? lo : Math.max(lo, lastCy - maxStep);
    const high = lastCy === null ? hi : Math.min(hi, lastCy + maxStep);
    const cy = low < high ? low + rng() * (high - low) : clamp((H - groundH) / 2, lo, hi);
    // Movimiento suave y acotado: nunca roba espacio de reacción al hueco.
    const mvAmpMax = Math.max(18, Math.min(gap * 0.28, 48));
    const mv =
      !big && rng() < 0.18
        ? {
            ph: rng() * Math.PI * 2,
            amp: Math.min(mvAmpMax, 48),
            spd: 0.75 + rng() * 0.9,
            base: cy,
          }
        : null;
    pipes.push({ x: x, w: w, gap: cy, gapHalf, passed: false, big, mv });
    giantsMade++;
    lastCy = cy;
    lastPipeX = x;
    // Tubería doble: dos huecos APARTE (sin solapar cuerpos) y con hueco amplio
    if (!big && rng() < 0.12 && lo < hi) {
      const sep = Math.max(96, ip.width * 1.1);
      const offMax = clamp(sep * 0.45, 28, 72);
      const off = (rng() < 0.5 ? 1 : -1) * (14 + rng() * Math.max(8, offMax - 14));
      const cy2 = clamp(cy + off, lo, hi);
      const w2 = ip.width;
      const x2 = safePipeX(x + w + sep, w2, MIN_PIPE_PAD);
      pipes.push({
        x: x2,
        w: w2,
        gap: cy2,
        gapHalf,
        passed: false,
        big: false,
        mv: null,
      });
      lastCy = cy2; // el siguiente hueco parte del segundo
      lastPipeX = x2;
    }
    // Las monedas son escasas: solo ~1 de cada 3 tubos trae un par.
    // Se validan contra TODOS los tubos y objetos antes de crearse.
    if (rng() < 0.35) {
      // Se colocan entre este tubo y el siguiente (que empieza en +64):
      // 16 + 26 + radio 10 = 52 < 64, así nunca quedan dentro del siguiente tubo.
      const cx = x + w + 16;
      for (let i = 0; i < 2; i++) {
        const cyv = clamp(cy + (i % 2 === 0 ? -18 : 18), 20, H - groundH - 20);
        if (addCoinSafe(cx + i * 26, cyv, 10, { ph: i * 1.7 })) runSpawnWorth++;
      }
    }
    // Los tubos nuevos pueden invadir objetos ya generados: se reubican o retiran.
    revalidateCollectibles();
  }

  // JEFE 👹: tubería gigante con 3 huecos que se abren y cierran. Cada hueco cruzado
  // le quita 1 de vida; al llegar a 0 el jefe muere con premio. El hueco móvil hace
  // que haya que sincronizar el paso (difficultyFor ya da el nivel, aquí solo se
  // arma la fase en newRun continuando el generador).
  function mkBoss(x, D) {
    const g = { hp: 3, left: x, dead: false };
    bossGroup = g;
    bossFlash = 1;
    if (SAVE.get().set.shake !== false) FX.shake(12);
    FX.text(W / 2, H * 0.28, '👹 ¡JEFE!', 26, '#ff5252');
    const minGap = bird.r * 2 + 40;
    const gap = Math.max(minGap, D.gap * 0.7 * skinStats.gap);
    const gapHalf = gap / 2;
    const margin = 80;
    const minCy = margin + gapHalf;
    const maxCy = H - groundH - gapHalf - margin;
    const lo = Math.min(minCy, maxCy),
      hi = Math.max(minCy, maxCy);
    const segW = ip.width * 1.25;
    for (let seg = 0; seg < 3; seg++) {
      const gx = safePipeX(x + seg * (ip.width + 150), segW, MIN_PIPE_PAD);
      const cy = lo + rng() * (hi - lo);
      pipes.push({
        x: gx,
        w: segW,
        gap: cy,
        gapHalf,
        passed: false,
        big: true,
        boss: true,
        seg,
        mv: {
          ph: rng() * Math.PI * 2,
          amp: Math.min(gap * 0.62, 78),
          spd: 1.7 + rng() * 0.9,
          base: cy,
        },
      });
      lastCy = cy;
      lastPipeX = gx;
    }
    giantsMade++;
    revalidateCollectibles();
    FX.text(W * 0.5, H * 0.28, '👹 ¡Boss! Cruza sus 3 huecos', 20, '#ff7043');
    SND.sfx.level();
  }

  function spawnPipe(D) {
    // Garantiza separación horizontal mínima: el siguiente tubo nunca toca al anterior
    const mouth = W + 30;
    const last = pipes[pipes.length - 1];
    const minX = last ? last.x + last.w + 64 : mouth;
    mkPipe(Math.max(mouth, minX), D);
  }

  /* --- Validación de posiciones para objetos que aparecen en el carril ---------- */
  // ¿El círculo (x,y,r) está dentro del cuerpo macizo de algún tubo?
  function pipeBlockedAt(x, y, r) {
    for (let i = 0; i < pipes.length; i++) {
      const p = pipes[i];
      if (x + r < p.x || x - r > p.x + p.w) continue;
      if (y - r < p.gap - p.gapHalf || y + r > p.gap + p.gapHalf) return true;
    }
    return false;
  }

  function overlapsEntity(x, y, r) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i],
        dx = x - e.x,
        dy = y - e.y,
        rr = e.r + r + 8;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i],
        dx = x - c.x,
        dy = y - c.y,
        rr = c.r + r * 0.9;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    for (let i = 0; i < powers.length; i++) {
      const p = powers[i],
        dx = x - p.x,
        dy = y - p.y,
        rr = p.r + r + 8;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }

  // Posición válida: en pantalla, fuera de tubos y sin pisar otros objetos.
  function isSpotFree(x, y, r) {
    if (!isFinite(x) || !isFinite(y)) return false;
    if (y - r < 4 || y + r > H - groundH - 4) return false;
    if (x + r < 0 || x - r > W + 360) return false;
    if (pipeBlockedAt(x, y, r + 2)) return false;
    if (overlapsEntity(x, y, r)) return false;
    return true;
  }

  // Reubica (o retira) monedas/power-ups que un tubo nuevo haya dejado dentro
  // de su cuerpo. Se ejecuta al crear cada tubo, no cada frame.
  function revalidateCollectibles() {
    [coins, powers].forEach((list) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        if (!pipeBlockedAt(o.x, o.y, o.r + 2)) continue;
        const band = freeBand(o.x, 0, o.r);
        let moved = false;
        if (band) {
          for (let k = 0; k < 12; k++) {
            const y = band.a + rng() * (band.b - band.a);
            if (!pipeBlockedAt(o.x, y, o.r + 2) && y - o.r >= 0 && y + o.r <= H - groundH) {
              o.y = y;
              moved = true;
              break;
            }
          }
        }
        if (!moved) list.splice(i, 1);
      }
    });
  }

  // Banda vertical libre para un objeto que ocupa [x, x+span].
  function freeBand(x, span, r) {
    const top = r + 14;
    const bottom = H - groundH - r - 14;
    if (bottom <= top) return null;
    let a = top,
      b = bottom,
      inPipe = false;
    for (let i = 0; i < pipes.length; i++) {
      const p = pipes[i];
      if (x + span + r < p.x || x - r > p.x + p.w) continue;
      inPipe = true;
      a = Math.max(a, p.gap - p.gapHalf + r + 6);
      b = Math.min(b, p.gap + p.gapHalf - r - 6);
    }
    if (inPipe && b <= a) return null;
    return { a: a, b: b };
  }

  // Elige una Y libre dentro de la banda; null si no hay sitio (mejor no crear).
  function freeY(x, span, r, tries) {
    const n = tries || 16;
    const band = freeBand(x, span, r);
    if (!band) return null;
    for (let i = 0; i < n; i++) {
      const y = band.a + rng() * (band.b - band.a);
      if (isSpotFree(x + span / 2, y, r)) return y;
    }
    return null;
  }

  function addCoinSafe(x, y, r, extra) {
    if (!isSpotFree(x, y, r)) {
      const band = freeBand(x, 0, r);
      if (band) {
        for (let i = 0; i < 10; i++) {
          const yy = band.a + rng() * (band.b - band.a);
          if (isSpotFree(x, yy, r)) {
            y = yy;
            break;
          }
        }
      }
    }
    if (!isSpotFree(x, y, r)) return false;
    coins.push(Object.assign({ x: x, y: y, r: r, ph: rng() * Math.PI * 2 }, extra || {}));
    return true;
  }

  // Compatibilidad: elige una Y válida para x/span (nunca dentro de un tubo).
  function spawnCorridorY(r, x, span) {
    const px = typeof x === 'number' ? x : W + 50;
    const sp = typeof span === 'number' ? span : r * 2;
    return freeY(px, sp, r);
  }

  // Enemigos: más fuertes y más frecuentes cuanto más lejos vueles (nivel actual).
  // Son diablillos (imp) o murciélagos 🦇 (más rápidos).
  function spawnEnemy() {
    const lv = lvl;
    const tier = lv <= 4 ? 1 : lv <= 9 ? 2 : 3;
    const roll = rng();
    const type = roll < 0.45 ? 'bat' : 'imp';
    const r = type === 'bat' ? 15 : tier === 3 ? 18 : tier === 2 ? 16 : 14;
    // Se crea fuera de pantalla: debe caber en el hueco del tubo que esté allí.
    const baseY = spawnCorridorY(r, W + 60, r * 2);
    if (baseY === null) return false;
    const sp = (40 + score * 1.5) * (0.65 + tier * 0.3);
    enemies.push({
      x: W + 60,
      baseY: baseY,
      y: baseY,
      r: r,
      tier: tier,
      type: type,
      speed: Math.min(sp * (type === 'bat' ? 1.55 : 1), 115 + tier * 22),
      wf: tier === 3 ? 2.4 : tier === 2 ? 1.9 : 1.5,
      ph: rng() * Math.PI * 2,
      amp: Math.min(42 + lv * 3.5, 120),
      passed: false,
    });
    return true;
  }

  // Cadena de monedas 🍒: un arco de 5 monedas. Cada moneda se valida por separado
  // (el arco ocupa ~104 px y puede cruzar el cuerpo de un tubo).
  function spawnChain() {
    const r = 10;
    const span = 104;
    const x0 = W + 40;
    const amp = 34;
    for (let attempt = 0; attempt < 16; attempt++) {
      const mid = spawnCorridorY(r, x0, span);
      if (mid === null) return false;
      const dir = rng() < 0.5 ? 1 : -1;
      const pts = [];
      let ok = true;
      for (let i = 0; i < 5; i++) {
        const y = mid + dir * Math.sin((i / 4) * Math.PI) * amp;
        if (!isSpotFree(x0 + i * 26, y, r)) {
          ok = false;
          break;
        }
        pts.push(y);
      }
      if (!ok) continue;
      for (let i = 0; i < 5; i++) {
        coins.push({
          x: x0 + i * 26,
          y: pts[i],
          r: r,
          ph: i * 1.1,
          chain: true,
        });
      }
      runSpawnWorth += 5;
      return true;
    }
    return false;
  }

  // Power-ups: doble puntos, imán, cámara lenta...
  function spawnPower() {
    const pf = POWERS[Math.floor(rng() * POWERS.length)];
    const r = 16;
    const y = spawnCorridorY(r, W + 40, r * 2);
    if (y === null) return false;
    powers.push({
      x: W + 40,
      y: y,
      r: r,
      ph: rng() * Math.PI * 2,
      type: pf.type,
      color: pf.color,
      icon: pf.icon,
    });
    return true;
  }

  // Moneda de oro rara: vale 10
  function spawnMega() {
    const r = 15;
    const y = spawnCorridorY(r, W + 40, r * 2);
    if (y === null) return false;
    coins.push({ x: W + 40, y: y, r: r, ph: rng() * Math.PI * 2, big: true });
    runSpawnWorth += 10;
    return true;
  }

  function activatePower(type) {
    if (eff.frenzy > t || rt.hype) {
      score += eff.frenzy > t ? 1 : 2; // Frenesí 🎇 (+1) o Hype 🔥 (+2) por power-up
      FX.text(bird.x, bird.y - bird.r - 44, eff.frenzy > t ? '🎇 +1' : '🔥 +2', 12, '#ff8a65');
      updateHUD();
    }
    const labels = {
      x2: '✨ ¡Doble puntos!',
      xc: '💰 ¡Monedas al doble!',
      magnet: '🧲 ¡Imán!',
      slow: '⏳ ¡Cámara lenta!',
      gem: '💎 +3 🪙 ¡Diamante!',
      shield: '🛡️ ¡Escudo de partida +1!',
      ghost: '👻 ¡Modo fantasma!',
      combo: '🔥 ¡Racha de combo!',
      aura: '🕉️ ¡Aura protectora!',
    };
    const colors = {
      x2: '#ffe066',
      xc: '#b2ff59',
      magnet: '#ff7043',
      slow: '#ffd54f',
      gem: '#e1bee7',
      shield: '#29b6f6',
      ghost: '#b388ff',
      combo: '#ff9100',
      aura: '#b388ff',
    };
    const dur =
      type === 'xc'
        ? 10
        : type === 'magnet'
          ? 7
          : type === 'slow'
            ? 5
            : type === 'combo'
              ? 10
              : type === 'aura'
                ? 15
                : 8;
    if (type === 'shield') {
      // Recogido en pleno vuelo: se acumula solo para esta partida.
      runShields++;
    } else if (type === 'ghost') {
      eff.ghost = t + 3;
      effDur.ghost = 3;
    } else {
      eff[type] = t + dur;
      effDur[type] = dur;
    }
    if (SAVE.get().stats) {
      SAVE.get().stats.powersGot = (SAVE.get().stats.powersGot || 0) + 1;
      if (type === 'xc') SAVE.get().stats.xcGot = (SAVE.get().stats.xcGot || 0) + 1;
      if (type === 'gem') {
        SAVE.get().stats.gemsGot = (SAVE.get().stats.gemsGot || 0) + 1;
        SAVE.addCoins(3);
        score += 1;
        updateHUD();
      }
      SAVE.save();
    }
    SND.sfx.power();
    FX.burst(bird.x, bird.y, colors[type], 16, 220);
    if (FX.ring) FX.ring(bird.x, bird.y, colors[type], 50);
    FX.text(bird.x, bird.y - bird.r - 24, labels[type], 15, colors[type]);
    if (type === 'shield') updateHUD(); // el contador del HUD refleja el escudo de partida
  }

  function drawAura(ctx, x, y, r, col) {
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.3 * Math.sin(t * 8);
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(x, y, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Monedas: con imán se mueven hacia el ave SIN sumarles el scroll del mundo.
  // Antes se atraían y luego se restaba la velocidad del escenario, por lo que
  // a alta velocidad el punto de equilibrio quedaba detrás del ave y algunas
  // monedas nunca llegaban a recogerse. Ahora la atracción es directa.
  function updateCoins(dt, spd) {
    const magnetOn = eff.magnet > t || rt.magnet;
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      if (magnetOn) {
        const pull = Math.min(1, dt * (12 + toolLv('magnet') * 1.2));
        c.x += (bird.x - c.x) * pull;
        c.y += (bird.y - c.y) * pull;
      } else {
        c.x -= spd * dt;
      }
      if (c.x < -30) {
        coins.splice(i, 1);
        continue;
      }
      let pick = null;
      for (const b of birds) {
        if (b.dead) continue;
        const dx = c.x - b.x,
          dy = c.y - b.y;
        const rr = c.r + b.r * (magnetOn ? 1.0 : 0.8) * (1 + perk('reach'));
        if (dx * dx + dy * dy < rr * rr) {
          pick = b;
          break;
        }
      }
      if (pick) {
        coins.splice(i, 1);
        coinCount++;
        runColWorth += c.big ? 10 : 1;
        if (c.big) {
          SAVE.get().stats.megaGot = (SAVE.get().stats.megaGot || 0) + 1;
          SAVE.save();
        } else if (c.chain) {
          SAVE.get().stats.chainGot = (SAVE.get().stats.chainGot || 0) + 1;
          SAVE.save();
        }
        let val = c.big
          ? 10
          : Math.max(
              1,
              Math.round(
                (1 + Math.floor(lvl / 5)) *
                  (diff && diff.coinMul ? diff.coinMul : 1) *
                  (mapCfgCur.coinMul || 1),
              ),
            ) + (rt.luck ? 1 + toolLv('luck') : 0);
        if (!c.big && (eff.xc > t || rt.coins)) val = val * 2 + toolLv('coins');
        if (eff.ferro > t) val += 2;
        if (rt.legend) val = Math.ceil(val * 1.25);
        val = perkRound(val, 'coin');
        if (tut) tut.coins++;
        else {
          SAVE.themeAddCoins(val);
          SAVE.clanAddCoins(val);
        }
        SAVE.addCoins(tut ? 0 : val);
        if (eff.bomb > t) {
          score += 1;
          FX.text(c.x, c.y - 34, '🧨 +1', 11, '#ffab91');
        }
        if (c.big) {
          SND.sfx.power();
          FX.burst(c.x, c.y, '#ffca28', 18, 260);
          if (FX.ring) FX.ring(c.x, c.y, '#ffca28', 46);
          FX.text(c.x, c.y - 18, '+10 🪙', 18, '#ffca28');
        } else {
          SND.sfx.coin();
          FX.burst(c.x, c.y, '#ffd54f', 12, 170);
          if (FX.spark) {
            FX.spark(c.x, c.y, '#fff3b0');
            FX.spark(c.x + 6, c.y - 4, '#ffe066');
          }
          if (FX.ring) FX.ring(c.x, c.y, '#ffd54f', 24);
          FX.text(c.x, c.y - 16, '+' + val, 16, '#ffe066');
        }
        updateHUD();
      }
    }
  }

  function radarMarks() {
    const out = [];
    if (!bird) return out;
    const span = Math.max(1, W * 1.25);
    for (let i = 0; i < pipes.length && out.length < 6; i++) {
      const x = 0.5 + (pipes[i].x - bird.x) / span;
      if (x > 0.05 && x < 0.97) out.push(x);
    }
    return out.sort((a, b) => a - b);
  }

  // Datos del mapa táctico: progreso y altura de ambos jugadores.
  function radarUpdate() {
    if (!window.RADAR || !bird) return;
    const h = Math.max(1, H - groundH);
    const mine = {
      x:
        mode === 'pvp' && pvpGoal > 0
          ? Math.min(1, pipesDone / pvpGoal)
          : mode === 'goal' && goalTarget > 0
            ? Math.min(1, pipesDone / goalTarget)
            : Math.min(1, pipesDone / (pipesDone + 10)),
      y: Math.max(0, Math.min(1, 1 - bird.y / h)),
      name: (SAVE.getProfile() || {}).name || 'Tú',
      pipes: pipesDone,
      score: score,
      kills: runKills,
      alive: !(bird.dead || pvpSelfDeath),
      time: Math.round(runSeconds * 10) / 10,
    };
    let foe = null;
    if (mode === 'pvp' && pvp) {
      const o = pvpRivalData();
      if (o && o.uid) {
        const done = Math.max(0, o.pipes || 0);
        foe = {
          x: pvpGoal > 0 ? Math.min(1, done / pvpGoal) : Math.min(1, done / (done + 10)),
          y: typeof o.alt === 'number' ? Math.max(0, Math.min(1, o.alt)) : 0.5,
          name: o.name || 'Rival',
          pipes: done,
          kills: o.kills || 0,
          alive: o.alive !== false,
          time: Number(o.time) || Number(o.deathAt) || 0,
        };
      }
    }
    const cfg = SAVE.getRadar ? SAVE.getRadar() : null;
    RADAR.update({
      me: mine,
      rival: foe,
      pipes: cfg && cfg.pipes ? radarMarks() : [],
      goal: goalTarget,
      mode: mode,
    });
  }

  function loop(ms) {
    loopActive = true;
    if (halted || document.hidden) {
      halted = true;
      loopActive = false;
      lastTime = ms;
      return;
    } // no sigue tras apagar pantalla
    const rawDt = Math.max(0, Math.min((ms - lastTime) / 1000, 1)); // tiempo real (sin el límite de física)
    if (slowT > 0) slowT = Math.max(0, slowT - rawDt);
    if (bossFlash > 0) bossFlash = Math.max(0, bossFlash - rawDt * 1.4);
    const dt = Math.min(rawDt, 0.033) * (slowT > 0 ? 0.3 + 0.7 * (1 - slowT / slowDur) : 1);
    // Límite de FPS opcional: se salta el frame de lógica sin tocar lastTime,
    // así el tiempo acumulado se aplica en el siguiente frame (no se pierde).
    const fpsCap =
      (window.SAVE && SAVE.get && SAVE.get() && SAVE.get().set ? SAVE.get().set.fps : 0) | 0;
    if (fpsCap > 0 && !paused && ms - lastTime < 1000 / fpsCap - 1.5) {
      rafId = requestAnimationFrame(loop);
      return;
    }
    lastTime = ms;
    autoQuality(rawDt);
    if (window.PERF && state === 'play' && !paused && resumeLeft <= 0) PERF.sample(rawDt);
    if (paused || state === 'load') {
      rafId = requestAnimationFrame(loop);
      return;
    }
    if (resumeLeft > 0) {
      // La cuenta atrás corre con tiempo real aunque el navegador vaya a pocos FPS.
      updateResumeCountdown(rawDt);
      render();
      rafId = requestAnimationFrame(loop);
      return;
    }
    t += dt; // el reloj global no avanza mientras se esté en pausa

    if (state === 'menu' || state === 'cleared' || state === 'over') {
      BG.update(dt, 70);
      if (SND.setTempo) SND.setTempo(1);
      if (bird) {
        bird.wingPhase = (bird.wingPhase + dt * 1.4) % 1;
        if (state === 'menu' || state === 'cleared') {
          bird.y = bird.y0 + Math.sin(t * 2.2) * 9;
          menuLife(dt);
        } else {
          bird.y += bird.vy * dt;
          bird.vy += PHYS.gravity * dt;
          bird.rot = Math.min(1.4, bird.rot + dt * 5);
        }
        if (state !== 'cleared') {
          pipes.forEach((p) => {
            p.x -= 60 * dt;
          });
          pipes = pipes.filter((p) => p.x > -ip.width - 30);
          enemies.forEach((e) => (e.x -= 60 * dt));
          enemies = enemies.filter((e) => e.x > -120);
        }
      }
      FX.update(dt);
      render();
      rafId = requestAnimationFrame(loop);
      return;
    }

    // PLAY
    if (readyTap) {
      if (replayMode) {
        // En el Replay la fase de "listo" se salta: los aleteos grabados (incluido el primero) se reproducen al instante
        readyTap = false;
        airborne = true;
        UI.showStartHint(false);
        activatePendingAutoTools();
      } else if (mode === 'pvp' && pvp && !pvp.released && pvpHoldTick()) {
        // Multijugador: cuenta atrás sincronizada con la sala; los dos salen a la vez.
        BG.update(dt, 18);
        bird.wingPhase += dt * 6;
        bird.y = bird.y0 + Math.sin(t * 2.4) * 6;
      } else {
        // Antes del primer toque el mundo está congelado (solo aleteo + obstáculos visibles parados)
        BG.update(dt, 18);
        bird.wingPhase += dt * 6;
        bird.y = bird.y0 + Math.sin(t * 2.4) * 6;
      }
    } else {
      runSeconds += dt;
      if (mode === 'pvp' && pvp && !pvp.done) {
        pvp.reportT = (pvp.reportT || 0) + dt;
        // Antes 0.75s: el rival se sentía "a saltos" en el radar. Reportar
        // más seguido (sigue siendo barato: son duelos 1v1, no una sala
        // masiva) + la interpolación del radar hacen que se vea fluido.
        if (pvp.reportT >= (pvp.multi ? 0.6 : 0.4)) {
          pvp.reportT = 0;
          pvpReport(false);
        }
        if (pvpTimeLimit > 0 && runSeconds >= pvpTimeLimit) pvpFinish('time');
      }
      const D = curD(plays('zen') ? 0 : effScore()); // Zen: dificultad congelada, sin tubos ni enemigos
      lvl = D.level;
      worldSpeed += (D.speed * skinStats.spd - worldSpeed) * Math.min(1, dt * 1.6);
      const spd =
        worldSpeed *
        (eff.slow > t ? 0.5 : 1) *
        (rt.slow ? 0.75 : 1) *
        (eff.turbo > t ? 1.85 : 1) *
        (rt.zoom ? 0.75 : 1);
      totalDist += spd * dt;
      // Replay: los aleteos grabados se reproducen en su momento exacto
      if (replayMode) {
        while (replayIdx < replayTaps.length && runSeconds >= replayTaps[replayIdx] / 1000) {
          replayIdx++;
          flapNow();
        }
      }
      // Tramo de viento lateral (cada 420 m; en modo Viento cada 260 m y más intenso)
      // (totalDist está en píxeles y 30 px = 1 m)
      if (!plays('zen')) {
        // El mapa puede activar viento propio (p. ej. Tormenta o Cielo Prémium).
        const windSpan = plays('wind') ? 260 : mapCfgCur.wind ? 300 : 99999;
        const wz = Math.floor(totalDist / (30 * windSpan));
        if (wz > windZoneLast) {
          windZoneLast = wz;
          SAVE.get().stats.windZones = (SAVE.get().stats.windZones || 0) + 1;
          SAVE.save();
          wind.on = true;
          wind.t0 = t;
          wind.dur = plays('wind') ? 6.5 : 5;
          wind.dir = course('viento', () => (rng() < 0.5 ? -1 : 1));
          FX.text(bird.x, bird.y - bird.r - 70, '💨 ¡Viento lateral!', 15, '#81d4fa');
        }
      }
      if (wind.on && t > wind.t0 + wind.dur) wind.on = false;
      if (wind.on) {
        const wstr = plays('wind') ? 0.6 : 0.32;
        birds.forEach((b) => {
          if (b.dead) return;
          b.x += wind.dir * spd * wstr * dt;
          b.x = clamp(b.x, b.r + 6, W * 0.74);
        });
      }
      // Corrientes de aire verticales: columnas que empujan al ave hacia arriba o
      // abajo. Su sentido sale de un hash del número de tramo (no consume rng()),
      // así no altera la semilla de tubos ni los replays.
      if (!plays('zen') && mode !== 'pvp' && mode !== 'tour' && mode !== 'duel' && !replayMode && !tut && score >= 6 && !(window.PV_WORLD && PV_WORLD.draftsOff)) {
        const dz = Math.floor(totalDist / (30 * 380));
        if (dz > draftZoneLast) {
          draftZoneLast = dz;
          const up = false; // sin corrientes ascendentes: solo descendentes (ayudan a bajar, nunca bloquean)
          const top = H * 0.2;
          drafts.push({ x: W + 30, w: Math.max(96, W * 0.17), top: top, bot: H - groundH, up: up, hit: false });
          FX.text(W * 0.5, H * 0.18, up ? '⬆️ Corriente ascendente' : '⬇️ Corriente descendente', 14, up ? '#80deea' : '#ffcc80');
        }
      }
      for (let i = drafts.length - 1; i >= 0; i--) {
        drafts[i].x -= spd * dt;
        if (drafts[i].x + drafts[i].w < -20) drafts.splice(i, 1);
      }
      const dm = Math.floor(totalDist / 30);
      // Zen: cada metro volado suma 1 punto (no hay tubos ni enemigos)
      if (plays('zen') && dm > zenLast) {
        score += dm - zenLast;
        zenLast = dm;
        updateHUD();
      }
      if (rt.oasis) {
        const om = Math.floor(dm / 10);
        if (om > oasisLast) {
          score += om - oasisLast;
          oasisLast = om;
          updateHUD();
        }
      }
      if (dm >= nextMile * 100) {
        nextMile++;
        SAVE.addCoins(5);
        // La moneda se da cada 100 m, pero solo se celebra cada 500 m.
        if ((nextMile - 1) % 5 === 0) {
          SND.sfx.level();
          FX.burst(bird.x, bird.y, '#69f0ae', 18, 240);
          FX.text(bird.x, bird.y - bird.r - 30, (nextMile - 1) * 100 + ' m', 15, '#69f0ae');
        }
        updateHUD();
      }
      BG.update(dt, spd);
      if (SND.setTempo) SND.setTempo(1 + Math.min(0.35, (D.level - 1) * 0.008));

      // física de cada pajarito
      const gravMul =
        diff.gravityMul *
        (mapCfgCur.gravMul || 1) *
        (SAVE.get().set.moon ? 0.72 : 1) *
        (rt.sprint ? 0.85 : 1) *
        (rt.para ? 0.6 : 1);
      birds.forEach((b) => {
        b.vy = Math.min(b.vy + PHYS.gravity * skinStats.grav * gravMul * dt, PHYS.maxFall);
        if (drafts.length && !b.dead) {
          for (let di = 0; di < drafts.length; di++) {
            const dr = drafts[di];
            // la corriente nunca actúa cerca de un tubo: no puede dificultar un paso
            let nearPipe = false;
            for (let pi = 0; pi < pipes.length; pi++) {
              const pp = pipes[pi];
              if (b.x > pp.x - 110 && b.x < pp.x + pp.w + 110) {
                nearPipe = true;
                break;
              }
            }
            if (!nearPipe && b.x > dr.x && b.x < dr.x + dr.w) {
              // asciende: contrarresta la gravedad y empuja; desciende: tira hacia abajo
              b.vy += 900 * dt;
              b.vy = Math.max(-420, Math.min(PHYS.maxFall, b.vy));
              if (!dr.hit && b === bird) {
                dr.hit = true;
                try {
                  SAVE.albumFind(dr.up ? 'd_up' : 'd_down');
                } catch (e) {}
              }
            }
          }
        }
        b.y += b.vy * dt;
        b.squish = 1;
        b.rot = Math.max(-0.5, Math.min(1.1, b.vy / 900));
        b.wingPhase = (b.wingPhase + dt * (8 + b.vy / -320)) % 1;
      });

      // generar obstáculos, enemigos y power-ups (Zen no genera nada)
      if (!plays('zen')) {
        const allowEnemies = !(mode === 'pvp' && pvp && pvp.cfg.enemies === false) && !(mode === 'tour' && tour && !tour.enemies);
        const allowPowers = !(mode === 'pvp' && pvp && pvp.cfg.powers === false) && !(mode === 'tour' && tour && !tour.powers);
        spawnDist += spd * dt;
        if (spawnDist >= D.spawnEvery) {
          spawnDist = 0;
          spawnPipe(D);
        }
        spawnEDist += spd * dt;
        if (allowEnemies && spawnEDist >= D.enemyEvery) {
          spawnEDist = 0;
          course('enemigo', spawnEnemy);
        }
        spawnPwDist += spd * dt;
        if (allowPowers && spawnPwDist >= D.powerEvery) {
          spawnPwDist = 0;
          course('poder', spawnPower);
        }
        spawnMegaDist += spd * dt;
        if (spawnMegaDist >= (rt.radar ? D.megaEvery / 1.6 : D.megaEvery)) {
          spawnMegaDist = 0;
          course('mega', spawnMega);
        }
        spawnChDist += spd * dt;
        if (spawnChDist >= (rt.radar ? D.chainEvery / 1.6 : D.chainEvery)) {
          spawnChDist = 0;
          course('cadena', spawnChain);
        }
      }

      // mover tubos
      for (let i = pipes.length - 1; i >= 0; i--) {
        const p = pipes[i];
        p.x -= spd * dt;
        // tubo móvil: el hueco sube y baja
        if (p.mv) {
          p.gap = clamp(
            p.mv.base + Math.sin(t * p.mv.spd + p.mv.ph) * p.mv.amp,
            80 + p.gapHalf,
            H - groundH - p.gapHalf - 4,
          );
        }
        // Roce: mide cuánto espacio libre dejó el ave al cruzar el tubo
        if (!p.passed && bird && !bird.dead && bird.x + bird.r > p.x && bird.x - bird.r < p.x + p.w) {
          const clr = Math.min(bird.y - bird.r - (p.gap - p.gapHalf), p.gap + p.gapHalf - (bird.y + bird.r));
          if (p.minClr === undefined || clr < p.minClr) p.minClr = clr;
        }
        if (!p.passed && p.x + p.w < bird.x - bird.r) {
          p.passed = true;
          pipesDone++;
          if (p.minClr !== undefined && p.minClr >= 0 && p.minClr < 7 && !tut && mode !== 'pvp' && !plays('zen')) {
            // ¡Roce! pasar rozando da una moneda de bonus y una racha de roces
            nearMissStreak++;
            const nb = Math.min(5, nearMissStreak);
            SAVE.addCoins(nb);
            SAVE.themeAddCoins(nb);
            SAVE.clanAddCoins(nb);
            runNearMiss++;
            if (nearMissStreak % 5 === 0)
              FX.text(bird.x + 24, bird.y - bird.r - 30, '😮 ¡Roce x' + nearMissStreak + '! +' + nb, 15, '#ffb74d');
            else FX.text(bird.x + 24, bird.y - bird.r - 30, '+' + nb + ' 🪙', 12, '#ffb74d');
            FX.ring && FX.ring(bird.x, bird.y, '#ffb74d', 34);
            if (SND.sfx.power) SND.sfx.power();
          } else if (p.minClr !== undefined) {
            nearMissStreak = 0;
          }
          const mapNow = BG.getMap();
          if (mapNow && (mapNow.pipeGlow || mapNow.accent)) {
            FX.spark(p.x + p.w * 0.5, p.gap - 10, mapNow.pipeGlow || mapNow.accent);
            FX.spark(p.x + p.w * 0.5, p.gap + 10, mapNow.pipeGlow || mapNow.accent);
          }
          score +=
            (eff.x2 > t ? 2 : 1) +
            (rt.score ? 1 : 0) +
            (eff.combo > t ? 2 : 0) +
            (eff.aura > t ? 1 : 0) +
            (rt.doble ? 1 : 0) +
            (rt.titan ? 2 : 0) +
            (rt.legend ? 1 : 0);
          combo++;
          if (rt.bala && pipesDone % 10 === 0) balaShot();
          if (mode === 'pvp' && pvp && !pvp.done) {
            pvpReport(true);
            if (pvp.cfg.winBy === 'goal' && pvpGoal > 0 && pipesDone >= pvpGoal) {
              pvpFinish('goal');
              break;
            }
          }
          if (mode === 'goal' && !clearedFlag && goalTarget > 0 && pipesDone >= goalTarget) {
            clearedFlag = true;
            goalClear();
            break;
          }
          if (mode === 'duel' && !clearedFlag && !bird.dead && pipesDone >= DUEL_PIPES) {
            clearedFlag = true;
            duelClear(true);
            break; // no cortar el bucle principal: sigue el requestAnimationFrame para la celebración
          }
          if (mode === 'duel' && rival) {
            if (rng() < rival.strength) rival.prog++;
            else if (rng() < 0.35) rival.prog++;
          }
          if (plays('boss') && !bossGroup && !bossNext && pipesDone >= bossPendAt)
            bossNext = true;
          if (p.boss && bossGroup && !bossGroup.dead) {
            bossGroup.hp--;
            SND.sfx.enemy();
            score += 8;
            FX.text(bird.x, bird.y - bird.r - 70, '💥 ¡Boss! -1 vida', 16, '#ff7043');
            FX.burst(bird.x, bird.y, '#ff7043', 16, 260);
            if (SAVE.get().set.shake !== false) FX.shake(10);
            if (bossGroup.hp === 1) {
              FX.text(W / 2, H * 0.3, '😡 ¡El jefe se enfurece!', 20, '#ff5252');
              bossFlash = 0.8;
            }
            if (bossGroup.hp <= 0) {
              bossGroup.dead = true;
              if (SAVE.get().set.shake !== false) {
                FX.shake(16);
                slowT = slowDur = 0.6;
              }
              FX.feathers(bird.x + 40, bird.y, '#ff7043', 18);
              if (FX.ring) FX.ring(bird.x + 40, bird.y, '#ffca28', 140);
              SAVE.addCoins(20);
              SAVE.get().stats.bossDefeated = (SAVE.get().stats.bossDefeated || 0) + 1;
              SAVE.save();
              SND.sfx.level();
              FX.confetti(bird.x, bird.y - 40);
              FX.text(bird.x, bird.y - bird.r - 120, '👹 ¡BOSS DERROTADO! +20 🪙', 22, '#ffca28');
              bossPendAt += 20;
            }
          }
          if (p.big) {
            SAVE.get().stats.giantPassed = (SAVE.get().stats.giantPassed || 0) + 1;
            SAVE.save();
          }
          if (eff.ghost > t) {
            SAVE.get().stats.ghostPassed = (SAVE.get().stats.ghostPassed || 0) + 1;
            SAVE.save();
          }
          if (combo > 3) SAVE.setCombo(combo);
          SND.sfx.score();
          const lvlAfter = difficultyFor(score).level;
          if (lvlAfter > lvl) onLevelUp(lvlAfter);
          updateHUD();
        }
        if (p.x < -p.w - 40) {
          if (p.boss && p.seg === 2 && bossGroup) bossGroup = null; // el jefe salió de pantalla (solo al irse su último hueco)
          pipes.splice(i, 1);
        }
      }

      // mover y recoger monedas
      updateCoins(dt, spd);

      // mover enemigos
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.x -= (spd + e.speed) * dt;
        e.y = e.baseY + Math.sin(t * e.wf + e.ph) * (e.type === 'bat' ? e.amp * 1.25 : e.amp);
        if (!e.passed && e.x + e.r < bird.x - bird.r) {
          e.passed = true;
          score += eff.x2 > t ? 4 : 2;
          combo++;
          SAVE.get().stats.enemiesGot = (SAVE.get().stats.enemiesGot || 0) + 1;
          if (e.type === 'bat') SAVE.get().stats.batsGot = (SAVE.get().stats.batsGot || 0) + 1;
          SAVE.save();
          const lvlAfter = difficultyFor(score).level;
          if (lvlAfter > lvl) onLevelUp(lvlAfter);
          SND.sfx.enemy();
          FX.text(e.x, e.y - 18, '+2', 15, '#ff9ce6');
          FX.burst(e.x, e.y, '#b39ddb', 8, 140);
          updateHUD();
        }
        if (e.x < -120) enemies.splice(i, 1);
      }

      // proyectiles de Rompe récords / sala (eliminan enemigos de verdad)
      updateShots(dt);

      // mover y recoger power-ups
      for (let i = powers.length - 1; i >= 0; i--) {
        const pw = powers[i];
        pw.x -= spd * dt;
        if (pw.x < -40) {
          powers.splice(i, 1);
          continue;
        }
        let pwPick = null;
        for (const b of birds) {
          if (b.dead) continue;
          const dx = pw.x - b.x,
            dy = pw.y - b.y;
          const rr = pw.r + b.r * 0.9;
          if (dx * dx + dy * dy < rr * rr) {
            pwPick = b;
            break;
          }
        }
        if (pwPick) {
          const prev = bird;
          bird = pwPick; // los FX/efectos se anclan al ave que lo capturó
          powers.splice(i, 1);
          activatePower(pw.type);
          bird = prev;
          updateHUD();
        }
      }

      // colisiones: CUALQUIER choque con tubo, enemigo o suelo acaba la partida (por ave)
      if (state === 'play') {
        const ghostOn = eff.ghost > t;
        birds.forEach((b, bi) => {
          if (b.dead) return;
          if (b.y + b.r >= H - groundH) {
            if (invulnT > t) {
              b.y = H - groundH - b.r - 1;
              b.vy = Math.max(b.vy, -1);
            } else {
              b.y = H - groundH - b.r;
              hitObstacleBird(b, bi, 'suelo');
            } // el escudo también protege del suelo
          }
          if (b.y - b.r < 2) {
            b.y = 2 + b.r;
            b.vy = Math.max(b.vy, 0);
          }
          if (!ghostOn && !b.dead) {
            // el fantasma atraviesa tubos y enemigos sin morir
            for (let i = 0; i < pipes.length && !b.dead; i++) {
              const p = pipes[i];
              if (circleRect(b.x, b.y, b.r * 0.85, p.x, 0, p.w, p.gap - p.gapHalf)) {
                hitObstacleBird(b, bi, 'tubo');
                break;
              } else if (
                circleRect(
                  b.x,
                  b.y,
                  b.r * 0.85,
                  p.x,
                  p.gap + p.gapHalf,
                  p.w,
                  H - groundH - p.gap - p.gapHalf,
                )
              ) {
                hitObstacleBird(b, bi, 'tubo');
                break;
              }
            }
            for (let i = 0; i < enemies.length && !b.dead; i++) {
              const e = enemies[i];
              const dx = e.x - b.x,
                dy = e.y - b.y;
              const rr = e.r + b.r * 0.76;
              if (dx * dx + dy * dy < rr * rr) {
                hitObstacleBird(b, bi, 'enemigo');
                break;
              }
            }
          }
        });
      }

      radarTick += dt;
      if (radarTick >= 0.12) {
        radarTick = 0;
        radarUpdate();
      }
    }

    // estela (cantidad segun los efectos visuales)
    const fx = DAT.getFx(SAVE.get().fx);
    const gq = SAVE.get().set.gfx;
    const trailChance = gq === 'high' ? 0.5 : gq === 'medium' ? 0.3 : 0.12;
    if (airborne) {
      birds.forEach((b) => {
        if (b.dead || !fx.color || Math.random() >= trailChance) return;
        const col = fx.rainbow ? 'hsl(' + ((t * 260) % 360) + ',95%,62%)' : fx.color;
        const tn = gq === 'high' ? 3 : gq === 'medium' ? 2 : 1;
        FX.trail(b.x - b.r * 0.7, b.y + b.r * 0.2, col, tn, fx.stars, FX.trailKind(fx), fx.color2);
      });
    }

    FX.update(dt);
    updateHUD();
    render();
    rafId = requestAnimationFrame(loop);
  }

  /* --- Suspensión: pantalla apagada o app en segundo plano --- */
  function suspend() {
    if (halted && !loopActive) return;
    halted = true;
    loopActive = false;
    if (cancelAnimationFrame) cancelAnimationFrame(rafId);
    if (state === 'play' && !canPause()) {
      // Minimizar la app tampoco vale como pausa: la carrera sigue para los demás.
      if (!pvpAwayAt) pvpAwayAt = Date.now();
    } else if (state === 'play' && !paused) {
      clearResumeCountdown();
      paused = true;
      autoPaused = true;
      UI.setPaused(true);
      UI.setHudVisible(false);
    }
    SND.stopMusic();
  }

  function resumeLoop() {
    if (loopActive) return;
    halted = false;
    loopActive = true;
    lastTime = typeof performance !== 'undefined' && performance.now ? performance.now() : 0;
    if (state === 'menu') SND.startMusic();
    // Lo que falte para la salida no cuenta como ausencia.
    const away = pvpAwayAt && pvp ? Date.now() - Math.max(pvpAwayAt, pvp.startAt || 0) : 0;
    pvpAwayAt = 0;
    if (pvp && state === 'play' && mode === 'pvp') {
      SND.startMusic();
      if (away > PVP_AWAY_MS && bird && !bird.dead) {
        rt.flot = rt.fenix = false; // sin segunda oportunidad: no es un choque
        killBird(bird, 0, 'ausente');
        UI.toast('Saliste de la app más de ' + PVP_AWAY_MS / 1000 + ' s y tu ave cayó. En multijugador no hay pausa.', 'warning');
      }
    }
    requestAnimationFrame(loop);
  }

  function circleRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(cx, rx + rw));
    const ny = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nx,
      dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function onLevelUp(newLevel) {
    lvl = newLevel;
    // El nivel siempre se ve en el marcador; el aviso grande sale cada 5 niveles.
    if (lvl % 5 === 0) {
      SND.sfx.level();
      FX.confetti(bird.x, bird.y - 20);
      FX.text(bird.x, bird.y - 46, '¡NIVEL ' + lvl + '!', 18, '#ffe066');
    }
    updateHUD();
  }


  /* ---- Pasiva del ave (v3.24): bonus pequeño según la skin equipada ----
     No se aplica en carreras online (pvp) para que sean justas. */
  function perk(kind) {
    if (mode === 'pvp' || mode === 'tour' || tut) return 0;
    try {
      const pk = DAT.skinPerk(SAVE.get().skin);
      return pk && pk.kind === kind ? pk.pct / 100 : 0;
    } catch (e) {
      return 0;
    }
  }
  function pw(sec) {
    return sec * (1 + perk('power'));
  }
  function perkRound(v, kind) {
    const f = perk(kind);
    if (!f) return v;
    const x = v * f;
    return v + Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0);
  }

  /* ---- Tutorial jugable (v3.24) ---- */
  let tut = null; // {flaps, pipes, coins, startedAt}
  function startTutorial() {
    if (state === 'play') return;
    tut = { flaps: 0, pipes: 0, coins: 0, startedAt: Date.now() };
    startPlay('free');
    if (state !== 'play') tut = null;
  }
  function getTutorial() {
    return tut ? { flaps: tut.flaps, pipes: score, coins: tut.coins, ms: Date.now() - tut.startedAt } : null;
  }
  function endTutorial() {
    tut = null;
  }

  function activatePendingAutoTools() {
    if (!pendingAutoTools) return;
    pendingAutoTools = false;
    consumeTools();
  }

  function flap() {
    // En multijugador la muerte no cierra el duelo (state sigue en 'play' para
    // que el superviviente siga viéndose en pantalla): sin este chequeo, al
    // caído le seguía funcionando el aleteo como si su ave siguiera viva.
    if (paused || resumeLeft > 0 || state !== 'play' || replayMode || !bird || bird.dead) return; // en el Replay los aleteos los pone la grabación
    if (mode === 'pvp' && pvp && !pvp.released) return; // hasta que acabe la cuenta atrás
    SND.unlock();
    SND.sfx.flap();
    if (readyTap) {
      readyTap = false;
      airborne = true;
      UI.showStartHint(false);
      // El primer aleteo marca el inicio real del vuelo: aquí se activan las
      // habilidades automáticas para que su duración y efectos no se gasten antes.
      activatePendingAutoTools();
    }
    if (tut) tut.flaps++;
    flapPhys(bird);
    if (FX.flapPuff) FX.flapPuff(bird.x, bird.y);
    if (!replayMode && replayTaps.length < 5000) replayTaps.push(Math.round(runSeconds * 1000));
    if (SAVE.get().set.vib && navigator.vibrate) {
      try {
        navigator.vibrate(16);
      } catch (e) {}
    }
  }

  // Aleteo de física (sin sonido): compartido por los jugadores y el Replay
  function flapPhys(b) {
    const sens = (window.SAVE && SAVE.get && SAVE.get().set.sens) || 1;
    b.vy = PHYS.flapVel * skinStats.flap * 0.98 * (0.7 + 0.3 * Math.max(0.5, Math.min(1.5, sens)));
    b.squish = 1.18;
    b.wingPhase = 0;
  }
  function flapNow() {
    flapPhys(bird);
  }

  function collide() {
    killBird(bird, 0, 'suelo');
  }

  // Choque con un obstáculo: si hay escudo lo consume (sin morir); con i-frames breves
  function hitObstacle(cause) {
    hitObstacleBird(bird, 0, cause);
  }

  function hitObstacleBird(b, bi, cause) {
    if (b.dead) return;
    // Los i-frames mandan: un solo choque consume como máximo un recurso.
    if (invulnT > t) return;
    // Prioridad: escudos recogidos en esta partida → 1 escudo guardado → rescate → muerte.
    if (runShields > 0) {
      runShields--;
      invulnT = t + 1.0;
      SAVE.get().stats.shieldAbsorbed = (SAVE.get().stats.shieldAbsorbed || 0) + 1;
      SAVE.save();
      SND.sfx.block();
      FX.burst(b.x, b.y, '#29b6f6', 26, 300, { big: true, grav: 300 });
      if (FX.ring) FX.ring(b.x, b.y, '#29b6f6', 70);
      FX.text(
        b.x,
        b.y - b.r - 26,
        '🛡️ ¡Escudo de partida! (' + runShields + ' restantes)',
        16,
        '#29b6f6',
      );
      if (SAVE.get().set.shake !== false) FX.shake(8);
      if (SAVE.get().set.vib && navigator.vibrate) {
        try {
          navigator.vibrate(50);
        } catch (e) {}
      }
      updateHUD();
    } else if (!usedStockShield && SAVE.shieldCount() > 0) {
      usedStockShield = true;
      SAVE.useShield(); // descuenta y guarda el stock al instante
      invulnT = t + 1.0;
      SAVE.get().stats.shieldAbsorbed = (SAVE.get().stats.shieldAbsorbed || 0) + 1;
      SAVE.save();
      SND.sfx.block();
      FX.burst(b.x, b.y, '#29b6f6', 26, 300, { big: true, grav: 300 });
      if (FX.ring) FX.ring(b.x, b.y, '#29b6f6', 70);
      FX.text(
        b.x,
        b.y - b.r - 26,
        '🛡️ ¡Escudo guardado! (' + SAVE.shieldCount() + ' en stock)',
        16,
        '#29b6f6',
      );
      if (SAVE.get().set.shake !== false) FX.shake(8);
      if (SAVE.get().set.vib && navigator.vibrate) {
        try {
          navigator.vibrate(50);
        } catch (e) {}
      }
      updateHUD();
    } else if (rt.rescate && eff.rescueNext <= t) {
      eff.rescueNext = t + 20;
      invulnT = t + 1.0;
      b.vy = Math.max(b.vy, -120);
      SAVE.get().stats.rescueUsed = (SAVE.get().stats.rescueUsed || 0) + 1;
      SAVE.save();
      SND.sfx.block();
      FX.burst(b.x, b.y, '#4dd0e1', 24, 280, { big: true, grav: 300 });
      if (FX.ring) FX.ring(b.x, b.y, '#4dd0e1', 70);
      FX.text(b.x, b.y - b.r - 26, '🚨 ¡Rescate! +20 s', 16, '#4dd0e1');
      if (SAVE.get().set.shake !== false) FX.shake(8);
      if (SAVE.get().set.vib && navigator.vibrate) {
        try {
          navigator.vibrate(50);
        } catch (e) {}
      }
      updateHUD();
    } else {
      killBird(b, bi, cause || 'choque');
    }
  }

  // Muerte del ave (con la resurrección del Fénix).
  function killBird(b, bi, cause) {
    if (b.dead) return;
    if (tut) {
      // en el tutorial no se muere: se reaparece con un respiro
      b.dead = false;
      b.y = Math.max(H * 0.42, Math.min(b.y, H - groundH - b.r - 80));
      b.vy = -280;
      invulnT = t + 1.8;
      FX.text(b.x, b.y - b.r - 36, '¡Sin problema! Sigue', 16, '#80deea');
      return;
    }
    hitHappened = true;
    if (rt.flot) {
      rt.flot = false;
      b.dead = false;
      b.vy = -300;
      invulnT = t + 1.6;
      SAVE.save();
      SND.sfx.block();
      FX.burst(b.x, b.y, '#4dd0e1', 30, 360, { big: true, grav: 300 });
      FX.halo(b.x, b.y, '#80deea');
      FX.text(b.x, b.y - b.r - 40, '🎈 ¡Flotador! +1 choque', 18, '#4dd0e1');
      updateHUD();
      return;
    }
    if (rt.fenix) {
      rt.fenix = false;
      b.dead = false;
      b.y = Math.max(H * 0.42, H - groundH - b.r - 60);
      b.vy = -260;
      invulnT = t + 2.5;
      SAVE.get().stats.fenixUsed = (SAVE.get().stats.fenixUsed || 0) + 1;
      SAVE.save();
      SND.sfx.power();
      FX.burst(b.x, b.y, '#ff8a65', 30, 380, { big: true, grav: 300 });
      FX.halo(b.x, b.y, '#ffcc80');
      FX.text(b.x, b.y - b.r - 40, '🦅 ¡FÉNIX! +1 vida', 18, '#ff8a65');
      updateHUD();
      return;
    }
    bird = b;
    bird.dead = true;
    bird.vy = -300;
    readyTap = false;
    airborne = false;
    SND.sfx.hit();
    SND.stopMusic();
    if (SAVE.get().set.shake !== false) FX.shake(18);
    FX.burst(bird.x, bird.y, '#ffd54f', 26, 320, { big: true, grav: 700 });
    FX.burst(bird.x, bird.y, '#fff', 14, 200);
    FX.puff(bird.x, bird.y, '#fff', 10);
    if (FX.ring) FX.ring(bird.x, bird.y, '#fff', 90);
    try {
      FX.feathers(bird.x, bird.y, DAT.getSkin(SAVE.get().skin).body || '#ffd54f', 14);
    } catch (e) {}
    if (SAVE.get().set.shake !== false) {
      slowT = slowDur = 0.7;
    }
    if (SAVE.get().set.vib && navigator.vibrate) {
      try {
        navigator.vibrate([60, 40, 80]);
      } catch (e) {}
    }
    UI.setHudVisible(false);
    if (mode === 'pvp' && pvp) pvp.deathCause = cause || 'choque';
    endRun(); // la muerte pasa a espectador en online; en local muestra reintentar
  }

  // XP de evolución para el ave equipada (etapas 1 → 2 → 3)
  function awardSkinXp(xpGain) {
    const skid = SAVE.get().skin;
    const ups = SAVE.addSkinXp(skid, Math.max(1, Math.round(xpGain * 0.35) + 2));
    if (ups > 0) {
      const st = SAVE.skinStage(skid);
      SND.sfx.level();
      if (state === 'play')
        FX.text(bird.x, bird.y - bird.r - 78, '⭐ ¡Etapa ' + st + '!', 15, '#ffe066');
      UI.toast('⭐ ¡' + DAT.getSkin(skid).name + ' evolucionó a la Etapa ' + st + '!', 'good');
    }
  }

  // Metadatos del récord completo por modo (se guarda en SAVE.matchLog)
  function runMeta(completedGoal) {
    const prof = SAVE.getProfile();
    const target = mode === 'goal' ? goalTarget || SAVE.getGoalPipes() : 0;
    let result = mode;
    if (mode === 'goal')
      result = completedGoal
        ? 'Meta ' + target + '/' + target + ' · completada'
        : 'Meta ' + Math.min(pipesDone, target) + '/' + target;
    else if (mode === 'free') result = 'Vuelo libre';
    else if (mode === 'challenge') result = 'Semilla ' + dayKey();
    else if (mode === 'duel') result = 'Duelo vs IA';
    else if (mode === 'pvp') result = 'Sala online';
    else if (mode === 'tour') result = 'Torneo';
    else if (mode === 'zen') result = 'Zen';
    else if (mode === 'boss') result = 'Boss';
    else if (mode === 'wind') result = 'Viento';
    else if (mode === 'record') result = 'Rompe récords · ' + runKills + ' eliminados';
    return {
      mode: mode,
      variant: mode === 'goal' ? 'goal' : mode === 'free' ? 'free' : undefined,
      map: runMap,
      kills: runKills,
      result: result,
      online: mode === 'pvp',
      participants: [
        {
          name: prof.name || 'Jugador',
          score: score,
          pipes: pipesDone,
          kills: runKills,
          time: Math.round(runSeconds * 100) / 100,
          alive: !pvpSelfDeath,
          finished: !!completedGoal,
          online: mode === 'pvp',
        },
      ],
    };
  }

  // Modo Con metas: se alcanzó el número exacto de tubos y se cierra la carrera
  function goalClear() {
    const target = goalTarget || SAVE.getGoalPipes();
    const dist = Math.floor(totalDist / 30);
    const xpBase = Math.floor(score * 3 + pipesDone * 2 + coinCount * 3);
    const xpGain = SAVE.xpAmount ? SAVE.xpAmount(xpBase) : xpBase;
    const lvUps = SAVE.addXp(xpBase);
    awardSkinXp(xpBase);
    const tune = SAVE.getTuning ? SAVE.getTuning() : { coinMul: 1, rewardMul: 1 };
    const reward = Math.max(
      0,
      Math.round((50 + target * 6) * (tune.rewardMul || 1) * (tune.coinMul || 1)),
    );
    SAVE.addCoins(reward);
    SAVE.endRun(score, pipesDone, coinCount, runSeconds, dist, 'goal', runMeta(true));
    SAVE.save();
    const ach = SAVE.checkAch();
    state = 'cleared';
    SND.stopMusic();
    SND.sfx.medal();
    FX.confetti(bird.x, bird.y - 30);
    UI.setHudVisible(false);
    if (window.RADAR) RADAR.setActive(false);
    UI.showModeClear({
      title: '¡META COMPLETADA!',
      lvLbl: 'Tubos',
      lv: pipesDone + '/' + target,
      tgtLbl: 'Puntuación',
      tgt: '' + score,
      reward: reward,
      xp: xpGain,
      lvUps: lvUps,
      ach: ach,
      stars: '🎯 Meta de ' + target + ' tubos',
      btn: '🎯 OTRA META',
    });
    if (window.ADS) ADS.onRunEnd('goal');
  }

  // Rompe récords 🎯: cada enemigo eliminado con un disparo real cuenta.
  function recordEnd() {
    state = 'over';
    if (window.RADAR) RADAR.setActive(false);
    const dist = Math.floor(totalDist / 30);
    const xpBase = 28 + runKills * 8;
    const xpGain = SAVE.xpAmount ? SAVE.xpAmount(xpBase) : xpBase;
    const lvUps = SAVE.addXp(xpBase);
    awardSkinXp(xpBase);
    const rec = SAVE.recordKillsRun
      ? SAVE.recordKillsRun(runKills)
      : { prev: 0, next: runKills, isRecord: false, name: '' };
    recordPrev = rec.prev;
    recordNew = rec.next;
    recordName = rec.name;
    const tune = SAVE.getTuning ? SAVE.getTuning() : { coinMul: 1, rewardMul: 1 };
    const reward = Math.max(
      0,
      Math.round(
        (30 + runKills * 12 + (rec.isRecord ? 100 : 0)) *
          (tune.rewardMul || 1) *
          (tune.coinMul || 1),
      ),
    );
    SAVE.addCoins(reward);
    SAVE.endRun(score, pipesDone, coinCount, runSeconds, dist, 'record', runMeta(false));
    SAVE.save();
    // Récord global (solo si la cuenta está vinculada) y aviso al jugador superado.
    if (window.CLOUD && CLOUD.submitKillRecord && runKills > 0) {
      try {
        CLOUD.submitKillRecord(runKills);
      } catch (e) {}
    }
    const ach = SAVE.checkAch();
    SND.sfx.over();
    if (rec.isRecord) {
      SND.sfx.achieve();
      UI.toast('🎯 ¡NUEVO RÉCORD DE ' + runKills + ' ELIMINACIONES!', 'good');
    } else {
      UI.toast('🎯 ' + runKills + ' eliminados · récord ' + Math.max(recordPrev, runKills), 'info');
    }
    UI.showModeClear({
      title: rec.isRecord ? '¡RÉCORD ROTO!' : 'ROMPE RÉCORDS',
      lvLbl: 'Eliminados',
      lv: '' + runKills,
      tgtLbl: 'Récord ' + (recordName ? '(' + recordName + ')' : ''),
      tgt: '' + recordNew,
      reward: reward,
      xp: xpGain,
      lvUps: lvUps,
      ach: ach,
      stars: rec.isRecord
        ? '🎯 Nuevo récord: ' + recordPrev + ' → ' + runKills
        : '🎯 Récord a batir: ' + recordNew,
      btn: '🎯 OTRA RONDA',
    });
    if (window.ADS) ADS.onRunEnd('record');
  }

  function endRun() {
    // Replay terminado: se sale sin alterar las estadísticas reales
    if (replayMode) {
      replayMode = false;
      SAVE.markReplayWatched();
      const ach = SAVE.checkAch();
      state = 'over';
      UI.toast('🎬 Fin del Replay', 'info');
      goMenu(); // detiene y exporta el video grabado
      ach.forEach((a) => UI.popAch(a));
      return;
    }
    // Multijugador: la muerte no cierra el duelo; el ave pasa a espectador y
    // el superviviente sigue volando hasta caer.
    if (mode === 'pvp' && pvp && !pvp.done) {
      pvpDeath(pvp.deathCause || 'choque');
      return;
    }
    if (mode === 'record') {
      recordEnd();
      return;
    }
    state = 'over';
    if (window.RADAR) RADAR.setActive(false);
    const xp = Math.floor(score * 3 + pipesDone * 2 + coinCount * 3);
    const xpTotal = perkRound(rt.amuleto ? Math.floor(xp * 1.05) : xp, 'xp');
    const levelUps = SAVE.addXp(xpTotal);
    awardSkinXp(xp);
    const dist = Math.floor(totalDist / 30);
    const isRecord = SAVE.endRun(
      score,
      pipesDone,
      coinCount,
      runSeconds,
      dist,
      mode,
      runMeta(false),
    );
    const s = SAVE.get();
    if (mode === 'zen') s.stats.zenBest = Math.max(s.stats.zenBest || 0, score);
    // medallas ocultas (condiciones raras)
    if (!hitHappened && dist > 0) s.stats.maxDistNoHit = Math.max(s.stats.maxDistNoHit || 0, dist);
    if (coinCount === 0 && score > 0) s.stats.zeroCoinRuns = (s.stats.zeroCoinRuns || 0) + 1;
    // Ticket Dorado 🎫: las monedas no recogidas valen x2 al acabar
    if (rt.ticket) {
      const missed = Math.max(0, runSpawnWorth - runColWorth);
      if (missed > 0) {
        const tBonus = missed * 2;
        SAVE.addCoins(tBonus);
        UI.toast('🎫 Ticket Dorado: +' + tBonus + ' 🪙 por monedas no recogidas', 'good');
      }
    }
    if (mode === 'free') SAVE.storeReplay(score, curSeed, replayTaps, s.map);
    // Eventos con meta comunitaria: cada partida suma su aporte a la nube
    // (no bloqueante, no rompe el fin de partida si falla la red).
    if (window.UI && UI.activeRemoteEvents && window.CLOUD && CLOUD.contributeEventProgress) {
      const runInfo = { pipes: pipesDone, coins: coinCount };
      UI.activeRemoteEvents().forEach((ev) => {
        if (!ev.communityGoal) return;
        const amount = SAVE.communityMetricValue(ev.communityGoal.metric, runInfo);
        if (amount > 0) CLOUD.contributeEventProgress(ev.id, amount);
      });
    }
    SAVE.save();
    const ach = SAVE.checkAch();
    const wasChallenge = mode === 'challenge';
    if (wasChallenge) {
      const cr = SAVE.recordChallenge(score);
      UI.toast('🌱 Semilla diaria: +' + cr.bonus + ' 🪙 · Mejor: ' + cr.best + ' pts', 'good');
    }
    if (mode === 'duel' && !clearedFlag) {
      const rivP = rival ? rival.prog : 0;
      clearedFlag = true;
      if (pipesDone > rivP) {
        duelClear(false);
        return;
      }
      UI.toast('🆚 Perdiste el duelo (IA: ' + rivP + ' · tú: ' + pipesDone + ')', '');
    }
    const inTour = mode === 'tour';
    if (inTour) tourFinish();
    else mode = SAVE.get().set.mode; // tras un torneo, «otra vez» vuelve al torneo
    challengeMap = null;
    SND.sfx.over();
    UI.showGameOver(score, s.stats.best, coinCount, pipesDone, dist, isRecord, ach, levelUps);
    if (window.ADS) ADS.onRunEnd('gameover');
  }

  // Se ganó el duelo (por llegar a la meta o por ventaja al morir): premio y pantalla
  function duelClear(finished) {
    const rivP = rival ? rival.prog : 0;
    const won = finished ? pipesDone >= rivP : pipesDone > rivP;
    const reward = won ? 60 + Math.max(0, pipesDone - rivP) * 10 + 40 : 0; // al perder no hay premio
    const xpGain = won ? 45 : 0;
    const lvUps = SAVE.addXp(xpGain);
    awardSkinXp(xpGain);
    SAVE.addCoins(reward);
    if (won) {
      SAVE.get().stats.duelWins = (SAVE.get().stats.duelWins || 0) + 1;
      SAVE.save();
    }
    const ach = SAVE.checkAch();
    SND.stopMusic();
    SND.sfx.medal();
    if (won) SND.sfx.achieve();
    FX.confetti(bird.x, bird.y - 30);
    state = 'cleared';
    UI.setHudVisible(false);
    UI.showModeClear({
      title: won ? '¡GANASTE EL DUELO!' : 'DUELO TERMINADO',
      lvLbl: 'Tus tubos',
      lv: '' + pipesDone,
      tgtLbl: 'Tubos de la IA',
      tgt: '' + rivP,
      reward: reward,
      xp: xpGain,
      lvUps: lvUps,
      ach: ach,
      stars: pipesDone >= rivP ? '🆚 Victoria' : '🆚 Derrota',
      btn: '🆚 OTRO DUELO',
    });
    if (window.ADS) ADS.onRunEnd('duel');
  }

  /* ------------------------------------------------------------------ */
  /* Multijugador online (salas privadas 1v1)                            */
  /* ------------------------------------------------------------------ */

  // Multiplicador de premios online que fija el panel (config.mpRewardMul).
  function mpRewardMul() {
    try {
      const c = window.CLOUD && CLOUD.getAppConfig ? CLOUD.getAppConfig() : null;
      return c && c.mpRewardMul ? c.mpRewardMul : 1;
    } catch (e) {
      return 1;
    }
  }

  function pvpSelf(finished) {
    const h = Math.max(1, H - groundH);
    const alive = !(bird && bird.dead) && !pvpSelfDeath;
    return {
      score: score,
      pipes: pipesDone,
      kills: runKills,
      dist: Math.floor(totalDist / 30),
      alt: Math.max(0, Math.min(1, Math.round((1 - bird.y / h) * 1000) / 1000)),
      alive: alive,
      finished: !!finished,
      deathAt: pvpDeathAt || 0,
      deathCause: pvpSelfDeath ? (pvp && pvp.deathCause ? pvp.deathCause : 'choque') : '',
      goalAt:
        pvp && pvp.cfg && pvp.cfg.winBy === 'goal' && pvpGoal > 0 && pipesDone >= pvpGoal
          ? Math.round(runSeconds * 100) / 100
          : 0,
      finishedBy: finished ? (pvp && pvp.finishCause ? pvp.finishCause : '') : '',
      time: Math.round(runSeconds * 100) / 100,
    };
  }

  function pvpRivalData() {
    if (!pvp || !pvp.room) return null;
    if (pvp.multi) return pvpMultiBest();
    return pvp.side === 'host' ? pvp.room.guest : pvp.room.host;
  }

  /* ---- Salas de 4 y Arena de 15: varios rivales a la vez ---- */
  function pvpMultiOthers() {
    if (!pvp || !pvp.multi || !pvp.room || !window.MP) return [];
    return MP.multiPlayers(pvp.room).filter(function (p) {
      return p.uid !== pvp.uid;
    });
  }

  // El rival que se dibuja como fantasma y sale en el radar: el mejor que siga vivo.
  function pvpMultiBest() {
    const others = pvpMultiOthers();
    if (!others.length) return null;
    return MP.multiRank(others, pvp.cfg)[0];
  }

  function pvpMultiCounts() {
    const view = pvpMultiRoomView();
    const list = window.MP && view ? MP.multiPlayers(view) : [];
    let alive = 0;
    list.forEach(function (p) {
      if (MP.multiAlive(p)) alive++;
    });
    return { alive: alive, total: list.length };
  }

  // Mi propia fila de la sala, con mis datos locales encima (más recientes).
  function pvpMultiMe() {
    const row = pvp && pvp.room && pvp.room.players ? pvp.room.players[pvp.uid] : null;
    return Object.assign({}, row || {}, pvp && pvp.self ? pvp.self : bird ? pvpSelf(false) : {}, {
      uid: pvp ? pvp.uid : '',
      name: (row && row.name) || (SAVE.getProfile() || {}).name || 'Tú',
      joinedAt: row ? row.joinedAt : 0,
    });
  }

  function pvpMultiRoomView() {
    if (!pvp || !pvp.room) return null;
    const players = Object.assign({}, pvp.room.players || {});
    players[pvp.uid] = pvpMultiMe();
    return Object.assign({}, pvp.room, { players: players });
  }

  function pvpGhostReset() {
    pvpGhostPrev = null;
    pvpGhostCur = null;
    pvpGhostAt = 0;
    pvpGhostInterval = 0.4;
  }

  function pvpGhostMoved(a, b) {
    return (
      Math.abs(a.dist - b.dist) > 0.2 || Math.abs(a.alt - b.alt) > 0.004 || a.alive !== b.alive
    );
  }

  // Se llama cada vez que llega un nuevo estado de la sala (pvpApplyRoom) y
  // también al arrancar la carrera, para ir guardando los dos últimos
  // reportes reales del rival con los que interpolar en cada frame.
  function pvpGhostUpdate(o) {
    if (!o || !o.uid) {
      pvpGhostReset();
      return;
    }
    const snap = {
      dist: Math.max(0, numOr(o.dist, 0)) * 30, // vuelve a píxeles (ver pvpSelf)
      alt: Math.max(0, Math.min(1, numOr(o.alt, 0.5))),
      alive: o.alive !== false,
    };
    if (!pvpGhostCur) {
      pvpGhostPrev = snap;
      pvpGhostCur = snap;
      pvpGhostAt = t;
      return;
    }
    if (snap.alive !== pvpGhostCur.alive) {
      // Morir o reaparecer se nota al instante, sin interpolar el salto.
      pvpGhostPrev = snap;
      pvpGhostCur = snap;
      pvpGhostAt = t;
      return;
    }
    if (pvpGhostMoved(snap, pvpGhostCur)) {
      const elapsed = t - pvpGhostAt;
      if (elapsed > 0.05 && elapsed < 4) pvpGhostInterval = elapsed;
      pvpGhostPrev = pvpGhostCur;
      pvpGhostCur = snap;
      pvpGhostAt = t;
    }
  }

  // Posición interpolada del rival en el instante actual, lista para dibujar.
  function pvpGhostSample() {
    if (!pvpGhostCur) return null;
    if (!pvpGhostPrev || pvpGhostPrev === pvpGhostCur) return pvpGhostCur;
    const k = Math.max(0, Math.min(1, (t - pvpGhostAt) / Math.max(0.05, pvpGhostInterval)));
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // suavizado tipo smoothstep
    return {
      dist: pvpGhostPrev.dist + (pvpGhostCur.dist - pvpGhostPrev.dist) * e,
      alt: pvpGhostPrev.alt + (pvpGhostCur.alt - pvpGhostPrev.alt) * e,
      alive: pvpGhostCur.alive,
    };
  }

  function pvpReport(force) {
    if (!pvp || pvp.done || pvp.reportBusy) return;
    if (!window.CLOUD || !CLOUD.updateDuelProgress) return;
    pvp.reportBusy = true;
    (pvp.multi && CLOUD.updateRoomProgress
      ? CLOUD.updateRoomProgress(pvp.code, pvpSelf(false))
      : CLOUD.updateDuelProgress(pvp.code, pvpSelf(false))
    ).then(
      function () {
        if (pvp) pvp.reportBusy = false;
      },
      function () {
        if (pvp) pvp.reportBusy = false;
      },
    );
  }

  // Cuenta atrás de salida del multijugador. Devuelve true mientras se espera;
  // al llegar la hora de la sala suelta el ave sola (primer aleteo incluido).
  function pvpHoldTick() {
    const now = window.CLOUD && CLOUD.serverNow ? CLOUD.serverNow() : Date.now();
    const left = pvp.startAt > 0 ? pvp.startAt - now : 0;
    if (left > 0) {
      UI.pvpCountdown(Math.max(1, Math.ceil(left / 1000)));
      return true;
    }
    pvp.released = true;
    UI.pvpCountdown(0);
    readyTap = false;
    airborne = true;
    UI.showStartHint(false);
    activatePendingAutoTools();
    flapPhys(bird);
    return false;
  }

  // Estado nuevo de una sala de varios jugadores (4 / Arena).
  function pvpApplyMulti(room) {
    pvp.room = room;
    pvp.rival = pvpMultiBest();
    pvpGhostUpdate(pvp.rival);
    updateHUD();
    if (!room) {
      if (!pvp.shown) pvpMultiEnd('lose', 'La sala se cerró');
      return;
    }
    if (room.closed === true && !pvp.shown) {
      UI.toast('🛑 Un administrador cerró la sala', 'warning');
      pvpMultiEnd('draw', 'Sala cerrada');
      return;
    }
    pvp.seenDead = pvp.seenDead || {};
    pvpMultiOthers().forEach(function (o) {
      if (o.alive === false && !pvp.seenDead[o.uid]) {
        pvp.seenDead[o.uid] = true;
        if (!pvp.done && !pvp.shown && pvp.released) {
          const c = pvpMultiCounts();
          UI.toast('💀 ' + String(o.name || 'Alguien').slice(0, 12) + ' cayó · quedan ' + c.alive, '', true);
        }
      }
    });
    if (pvp.shown) return;
    const view = pvpMultiRoomView();
    const over = MP.multiOver(view);
    if (room.state === 'finished' || (over.over && pvp.released)) {
      if (!pvp.done) pvpMultiFinishSelf();
      pvpMultiResult(room);
    }
  }


  // Cierro mi vuelo porque la sala ya decidió (soy el último vivo, meta ajena…).
  function pvpMultiFinishSelf() {
    if (!pvp || pvp.done) return;
    pvp.done = true;
    pvp.finishCause = 'finish';
    pvp.self = pvpSelf(true);
    pvp.self.finishedBy = 'finish';
    pvp.self.alive = !(bird && bird.dead) && !pvpSelfDeath;
    pvpPushFinal();
    pvpEndRunStats();
    state = 'cleared';
    if (window.RADAR) RADAR.setActive(false);
    SND.stopMusic();
    UI.setHudVisible(false);
  }

  // Fin forzado (sala borrada o cerrada): resultado con lo que se sabe.
  function pvpMultiEnd(verdict, why) {
    if (!pvp || pvp.shown) return;
    if (!pvp.done) pvpMultiFinishSelf();
    pvpMultiResult(pvp.room, verdict, why);
  }

  function pvpMultiResult(room, forced, why) {
    if (!pvp || pvp.shown) return;
    pvp.shown = true;
    state = 'cleared';
    if (window.RADAR) RADAR.setActive(false);
    SND.stopMusic();
    UI.setHudVisible(false);
    UI.pvpCountdown(-1);
    if (pvp.stopWatch) {
      try {
        pvp.stopWatch();
      } catch (e) {}
      pvp.stopWatch = null;
    }
    if (window.CLOUD && CLOUD.disarmDuelDisconnect) {
      try {
        CLOUD.disarmDuelDisconnect();
      } catch (e) {}
    }
    const view = pvpMultiRoomView() || {
      players: {},
      config: pvp.cfg,
    };
    const byUid = {};
    MP.multiPlayers(view).forEach(function (p) {
      byUid[p.uid] = p;
    });
    let order = [];
    if (room && room.state === 'finished' && typeof room.order === 'string' && room.order)
      order = room.order.split(',').filter(function (u) {
        return !!byUid[u];
      });
    MP.multiOver(view).order.forEach(function (u) {
      if (order.indexOf(u) === -1) order.push(u);
    });
    if (!order.length) order = [pvp.uid];
    const total = order.length;
    let rank = Math.max(1, order.indexOf(pvp.uid) + 1);
    if (!byUid[pvp.uid]) rank = total;
    const arena = pvp.kind === 'arena';
    const win = !forced && rank === 1 && total > 1;
    const podium = !forced && !win && rank <= 3 && total >= 4;
    const draw = forced === 'draw';
    const myTime = Math.round(runSeconds * 100) / 100;
    const tune = SAVE.getTuning ? SAVE.getTuning() : { xpMul: 1, coinMul: 1, rewardMul: 1 };
    const survBonus = Math.min(90, Math.floor(myTime / 5) * 5);
    const beaten = Math.max(0, total - rank);
    let baseReward = win ? 130 : podium ? 75 : 30;
    baseReward += Math.min(60, pipesDone * 3) + Math.min(60, runKills * 10) + beaten * 8 + survBonus;
    if (draw) baseReward = 40;
    const reward = Math.max(
      0,
      Math.round(baseReward * (tune.rewardMul || 1) * (tune.coinMul || 1) * mpRewardMul()),
    );
    const xpBase = win ? 62 : podium ? 40 : 22;
    const xpGain = SAVE.xpAmount ? SAVE.xpAmount(xpBase) : xpBase;
    const lvUps = SAVE.addXp(xpBase);
    awardSkinXp(xpBase);
    SAVE.addCoins(reward);
    if (SAVE.lastLevelUps) {
      SAVE.lastLevelUps().forEach((r) => {
        const bits = ['+' + r.coins + ' 🪙'];
        if (r.parts) bits.push('+' + r.parts + ' 🔩');
        if (r.item) {
          const tk = DAT.getTool(r.item);
          bits.push('+' + (r.n || 1) + ' ' + (tk ? tk.icon + ' ' + tk.name : r.item));
        }
        UI.toast('⭐ Nivel ' + r.level + ': ' + bits.join(' · '), 'good');
      });
    }
    const st = SAVE.get().stats;
    st.mpMatches = (st.mpMatches || 0) + 1;
    if (win) {
      st.mpWins = (st.mpWins || 0) + 1;
      if (arena) st.mpArenaWins = (st.mpArenaWins || 0) + 1;
      else st.mpSquadWins = (st.mpSquadWins || 0) + 1;
    }
    st.mpSurvivalBest = Math.max(st.mpSurvivalBest || 0, myTime);
    st.mpKills = (st.mpKills || 0) + runKills;
    SAVE.save();
    const parts = order.map(function (u) {
      const p = byUid[u] || {};
      const me = u === pvp.uid;
      return {
        name: String(p.name || (me ? 'Tú' : 'Jugador')).slice(0, 16),
        score: me ? score : p.score || 0,
        pipes: me ? pipesDone : p.pipes || 0,
        time: me ? myTime : Math.max(0, Number(p.time) || Number(p.deathAt) || 0),
        kills: me ? runKills : p.kills || 0,
        alive: p.alive !== false,
        finished: true,
        online: true,
      };
    });
    SAVE.logMatch({
      mode: 'pvp',
      variant: arena ? 'arena' : 'squad',
      map: pvp.cfg ? pvp.cfg.map : runMap,
      pipes: pipesDone,
      result: (win ? 'Victoria' : '#' + rank + ' de ' + total) + (arena ? ' · Arena' : ' · Sala de ' + total),
      time: myTime,
      score: score,
      coins: coinCount,
      dist: Math.floor(totalDist / 30),
      online: true,
      participants: parts.slice(0, 15),
    });
    const ach = SAVE.checkAch();
    SND.sfx.medal();
    if (win) SND.sfx.achieve();
    if (bird) FX.confetti(bird.x, bird.y - 30);
    const medals = ['🥇', '🥈', '🥉'];
    const winnerName = parts[0] ? parts[0].name : '—';
    UI.showModeClear({
      title: draw
        ? why || 'PARTIDA TERMINADA'
        : win
          ? arena
            ? '🏆 ¡ÚLTIMO EN PIE!'
            : '🏆 ¡GANASTE LA SALA!'
          : 'PUESTO #' + rank + ' DE ' + total,
      lvLbl: 'Tu puesto',
      lv: '#' + rank + ' de ' + total,
      tgtLbl: win ? 'Aguantaste' : 'Ganó',
      tgt: win ? myTime.toFixed(1) + ' s' : winnerName,
      reward: reward,
      xp: xpGain,
      lvUps: lvUps,
      ach: ach,
      stars: win ? '🆚 Victoria · ' + (arena ? 'Arena' : 'Sala de ' + total) : (medals[rank - 1] || '🆚') + ' Puesto ' + rank,
      btn: arena ? '⚔️ OTRA ARENA' : '🔁 OTRA SALA',
      multi: { kind: pvp.kind },
      board: parts.map(function (p, i) {
        const u = order[i];
        return {
          rank: i + 1,
          medal: medals[i] || '',
          name: p.name,
          detail: p.pipes + ' tubos · ' + p.time.toFixed(0) + ' s',
          me: u === pvp.uid,
          alive: p.alive,
        };
      }),
    });
    if (window.ADS) ADS.onRunEnd('pvp');
  }

  function pvpApplyRoom(room) {
    if (!pvp) return;
    if (pvp.multi) return pvpApplyMulti(room);
    pvp.room = room;
    pvp.rival = room ? (pvp.side === 'host' ? room.guest : room.host) : null;
    pvpGhostUpdate(pvp.rival);
    updateHUD();
    if (!room) {
      // La sala desapareció (el anfitrión la cerró).
      if (!pvp.shown) pvpForceEnd(pvp.side === 'guest' ? 'win' : 'lose');
      return;
    }
    const opp = pvpRivalData();
    if (opp && opp.uid && opp.alive === false && !pvpRivalSeenDead) {
      pvpRivalSeenDead = true;
      if (!pvpSelfDeath && !pvp.done) {
        UI.toast(
          '💀 ' + (opp.name || 'El rival') + ' cayó. ¡Aguanta para fijar tu tiempo!',
          'good',
          true,
        );
        SND.sfx.achieve();
      }
    }
    if (room.state === 'finished' && !pvp.shown) {
      const winner =
        room.winner ||
        (window.MP ? MP.resolveSides(room.host, room.guest, room.config || pvp.cfg) : '');
      if (winner) pvpForceEnd(winner === pvp.side ? 'win' : winner === 'draw' ? 'draw' : 'lose');
      return;
    }
    // Supervivencia: cuando los dos lados han terminado, se resuelve en local
    // con los mismos datos que ve la nube (resultado idéntico para ambos).
    if (!pvp.shown && pvp.done && opp && opp.uid) pvpTryResolve();
  }

  function pvpBothEnded(room) {
    if (!room || !room.host || !room.guest) return false;
    const ended = (s) => !!s && (s.alive === false || s.finished === true);
    return ended(room.host) && ended(room.guest);
  }

  // Resolución local usando el estado de la sala. Devuelve 'win' | 'lose' | 'draw'.
  function pvpResolveRoom(room) {
    if (!pvp) return 'draw';
    const cfg = (room && room.config) || pvp.cfg || {};
    let host = (room && room.host) || (pvp.side === 'host' ? pvp.self : pvpRivalData());
    let guest = (room && room.guest) || (pvp.side === 'guest' ? pvp.self : pvpRivalData());
    // El estado local propio es más reciente que la copia de la sala: se usa
    // para que el veredicto no dependa de una actualización de red pendiente.
    if (pvp.self) {
      if (pvp.side === 'host') host = Object.assign({}, host, pvp.self);
      else if (pvp.side === 'guest') guest = Object.assign({}, guest, pvp.self);
    }
    let winner = '';
    let pending = false;
    if (window.MP && MP.resolve) {
      const res = MP.resolve(host, guest, cfg);
      winner = res.winner;
      pending = res.reason === 'pending';
    } else if (window.MP && MP.judgeSides) winner = MP.judgeSides(host, guest);
    // Si la resolución moderna aún no puede decidir pero el jugador local ya
    // cruzó la meta (y el rival no), se aplica el criterio clásico de meta.
    if (!winner && pending && pvp.self && pvp.self.finished && pvp.self.finishedBy === 'goal') {
      if (window.MP && MP.judgeSides) winner = MP.judgeSides(host, guest);
    }
    return winner === pvp.side ? 'win' : winner === 'draw' ? 'draw' : winner ? 'lose' : 'draw';
  }

  // Mi ave ha caído: no se cierra la partida; paso a espectador y espero al rival.
  function pvpDeath(cause) {
    if (!pvp || pvp.done) return;
    pvpSelfDeath = true;
    pvpDeathAt = Math.round(runSeconds * 100) / 100;
    pvp.deathCause = cause || 'choque';
    pvp.done = true;
    pvp.self = pvpSelf(true);
    pvp.self.alive = false;
    pvp.self.finished = true;
    pvp.self.finishedBy = 'death';
    pvpPushFinal();
    pvpEndRunStats();
    // El superviviente sigue volando; el caído ve la carrera como espectador.
    state = 'play';
    UI.setHudVisible(true);
    UI.showStartHint(false);
    SND.stopMusic();
    UI.toast(
      '💀 Has caído a los ' +
        pvpDeathAt.toFixed(1) +
        ' s. Sigues en espectador hasta que termine el rival.',
      'warning',
    );
    if (window.RADAR) RADAR.setActive(true);
    setTimeout(function () {
      if (!pvp || pvp.shown) return;
      if (pvp.multi) {
        if (MP.multiOver(pvpMultiRoomView()).over) pvpMultiResult(pvp.room);
        return;
      }
      const opp = pvpRivalData();
      if (opp && opp.uid && (opp.alive === false || opp.finished)) pvpTryResolve();
    }, 900);
  }

  // Envía mi resultado final a la sala (duelo o sala de varios jugadores).
  function pvpPushFinal() {
    if (!window.CLOUD || !pvp) return;
    if (pvp.multi) {
      if (CLOUD.updateRoomProgress) CLOUD.updateRoomProgress(pvp.code, pvp.self);
    } else if (CLOUD.finishDuel) CLOUD.finishDuel(pvp.code, pvp.self);
  }

  function pvpTryResolve() {
    if (!pvp || pvp.shown) return;
    const room = pvp.room;
    if (!pvpBothEnded(room)) return;
    pvpShowResult(pvpResolveRoom(room));
  }

  // Cierra la carrera propia por meta o tiempo y espera (breve) al rival.
  function pvpFinish(reason) {
    if (!pvp || pvp.done) return;
    const why =
      reason === 'time' ? 'time' : reason === 'goal' || reason === true ? 'goal' : 'death';
    pvp.done = true;
    pvp.finishCause = why;
    pvp.self = pvpSelf(true);
    pvp.self.finishedBy = why;
    if (why === 'goal') pvp.self.goalAt = Math.round(runSeconds * 100) / 100;
    pvp.self.alive = !(bird && bird.dead);
    pvpPushFinal();
    pvpEndRunStats();
    state = 'cleared';
    if (window.RADAR) RADAR.setActive(false);
    SND.stopMusic();
    UI.setHudVisible(false);
    if (pvp.multi) {
      // Espera a que lleguen los resultados de los demás (máx. 8 s).
      const until = Date.now() + 8000;
      const wait = function () {
        if (!pvp || pvp.shown) return;
        const over = MP.multiOver(pvpMultiRoomView());
        if (over.over || (pvp.room && pvp.room.state === 'finished') || Date.now() > until) {
          pvpMultiResult(pvp.room);
          return;
        }
        setTimeout(wait, 500);
      };
      setTimeout(wait, 600);
      return;
    }
    const waitUntil = Date.now() + 3000;
    const decide = function () {
      if (!pvp || pvp.shown) return;
      const opp = pvpRivalData();
      if (opp && opp.uid && !(opp.finished || opp.alive === false) && Date.now() < waitUntil) {
        setTimeout(decide, 400);
        return;
      }
      pvpDecide();
    };
    setTimeout(
      decide,
      pvpRivalData() && (pvpRivalData().finished || pvpRivalData().alive === false) ? 150 : 700,
    );
  }

  // Fin forzado por la sala (rival abandonó o ambos terminaron en el servidor).
  function pvpForceEnd(verdict) {
    if (!pvp || pvp.shown) return;
    if (!pvp.done) {
      pvp.done = true;
      pvp.self = pvpSelf(true);
      if (window.CLOUD && CLOUD.finishDuel) CLOUD.finishDuel(pvp.code, pvp.self);
      pvpEndRunStats();
    }
    pvp.forceEnded = true;
    state = 'cleared';
    if (window.RADAR) RADAR.setActive(false);
    SND.stopMusic();
    UI.setHudVisible(false);
    pvpShowResult(verdict);
  }

  // Registra la carrera una sola vez (estadísticas locales + piezas), sin premios.
  function pvpEndRunStats() {
    if (!pvp || pvp.recorded) return;
    pvp.recorded = true;
    const dist = Math.floor(totalDist / 30);
    SAVE.endRun(score, pipesDone, coinCount, runSeconds, dist, 'pvp');
    SAVE.save();
  }

  // Decisión local (se usa también en pruebas y como respaldo sin sala viva).
  function pvpDecide() {
    if (!pvp) return;
    const room = pvp.room;
    let verdict = 'draw';
    if (room && room.host && room.guest) {
      verdict = pvpResolveRoom(room);
    } else {
      const opp = pvpRivalData();
      if (opp && opp.uid) {
        const self = pvp.self || pvpSelf(true);
        const cfg = pvp.cfg || {};
        let winner = '';
        if (window.MP && MP.resolve) winner = MP.resolve(self, opp, cfg).winner;
        else if (window.MP && MP.judge) {
          const r = MP.judge(self, opp);
          winner = r === 'win' ? 'host' : r === 'lose' ? 'guest' : 'draw';
        }
        verdict = winner === pvp.side ? 'win' : winner === 'draw' ? 'draw' : 'lose';
      }
    }
    pvpShowResult(verdict);
  }

  function pvpShowResult(verdict) {
    if (!pvp || pvp.shown) return;
    pvp.shown = true;
    state = 'cleared';
    if (window.RADAR) RADAR.setActive(false);
    SND.stopMusic();
    UI.setHudVisible(false);
    if (pvp.stopWatch) {
      try {
        pvp.stopWatch();
      } catch (e) {}
      pvp.stopWatch = null;
    }
    if (window.CLOUD && CLOUD.disarmDuelDisconnect) {
      try {
        CLOUD.disarmDuelDisconnect();
      } catch (e) {}
    }
    const opp = pvpRivalData() || {};
    const win = verdict === 'win';
    const draw = verdict === 'draw';
    const survival = pvp.cfg && pvp.cfg.winBy === 'survival';
    const goalMode = !!(pvp.cfg && pvp.cfg.winBy === 'goal');
    const myTime = Math.round(runSeconds * 100) / 100;
    const oppTime = Math.max(0, Number(opp.time) || Number(opp.deathAt) || 0);
    const tune = SAVE.getTuning ? SAVE.getTuning() : { xpMul: 1, coinMul: 1, rewardMul: 1 };
    // Bonus de supervivencia: aguantar vivo paga más (ajustable desde admin).
    const survBonus = survival ? Math.min(90, Math.floor(myTime / 5) * 5) : 0;
    const baseReward = win
      ? 95 + Math.min(80, pipesDone * 4) + Math.min(60, runKills * 10)
      : draw
        ? 50
        : 20;
    const reward = Math.max(
      0,
      Math.round((baseReward + survBonus) * (tune.rewardMul || 1) * (tune.coinMul || 1) * mpRewardMul()),
    );
    const xpBase = win ? 55 : draw ? 32 : 18;
    const xpGain = SAVE.xpAmount ? SAVE.xpAmount(xpBase) : xpBase;
    const lvUps = SAVE.addXp(xpBase);
    awardSkinXp(xpBase);
    SAVE.addCoins(reward);
    // Recompensas por nivel: se avisan una a una para que el jugador las vea.
    if (SAVE.lastLevelUps) {
      SAVE.lastLevelUps().forEach((r) => {
        const bits = ['+' + r.coins + ' 🪙'];
        if (r.parts) bits.push('+' + r.parts + ' 🔩');
        if (r.item) {
          const tk = DAT.getTool(r.item);
          bits.push('+' + (r.n || 1) + ' ' + (tk ? tk.icon + ' ' + tk.name : r.item));
        }
        UI.toast('⭐ Nivel ' + r.level + ': ' + bits.join(' · '), 'good');
      });
    }
    const st = SAVE.get().stats;
    st.mpMatches = (st.mpMatches || 0) + 1;
    if (win) st.mpWins = (st.mpWins || 0) + 1;
    if (pvp.rival && pvp.rival.uid) SAVE.recordH2H(pvp.rival.uid, pvp.rival.name, win ? 'win' : draw ? 'draw' : 'lose');
    st.mpSurvivalBest = Math.max(st.mpSurvivalBest || 0, Math.round(myTime * 100) / 100);
    st.mpKills = (st.mpKills || 0) + runKills;
    SAVE.save();
    // Récord completo de la partida online, con ambos participantes y veredicto.
    const verdictTxt = win ? 'Victoria' : draw ? 'Empate' : 'Derrota';
    const ruleTxt = goalMode
      ? ' · Meta ' + pvpGoal
      : survival
        ? ' · Supervivencia'
        : ' · Puntuación';
    SAVE.logMatch({
      mode: 'pvp',
      variant: goalMode ? 'goal' : 'free',
      map: pvp.cfg ? pvp.cfg.map : runMap,
      pipes: pipesDone,
      result: verdictTxt + ruleTxt,
      time: myTime,
      score: score,
      coins: coinCount,
      dist: Math.floor(totalDist / 30),
      online: true,
      participants: [
        {
          name: SAVE.getProfile().name || 'Jugador',
          score: score,
          pipes: pipesDone,
          time: myTime,
          kills: runKills,
          alive: !pvpSelfDeath,
          finished: true,
          online: true,
        },
        {
          name: opp.name || 'Rival',
          score: opp.score || 0,
          pipes: opp.pipes || 0,
          time: oppTime,
          kills: opp.kills || 0,
          alive: opp.alive !== false,
          finished: !!opp.finished,
          online: true,
        },
      ],
    });
    const ach = SAVE.checkAch();
    SND.sfx.medal();
    if (win) SND.sfx.achieve();
    if (bird) FX.confetti(bird.x, bird.y - 30);
    const myLabel = survival
      ? myTime.toFixed(1) + ' s vivo'
      : pipesDone + '/' + (pvpGoal > 0 ? pvpGoal : '∞');
    const oppLabel = survival
      ? oppTime > 0
        ? oppTime.toFixed(1) + ' s'
        : '—'
      : (opp.pipes || 0) + '/' + (pvpGoal > 0 ? pvpGoal : '∞');
    UI.showModeClear({
      title: win ? '¡GANASTE LA CARRERA!' : draw ? 'EMPATE EN LA CARRERA' : 'CARRERA PERDIDA',
      lvLbl: survival ? 'Tu supervivencia' : 'Tus tubos',
      lv: myLabel,
      tgtLbl: opp.name || 'Rival',
      tgt: oppLabel,
      reward: reward,
      xp: xpGain,
      lvUps: lvUps,
      ach: ach,
      stars: win ? '🆚 Victoria online' : draw ? '🆚 Empate' : '🆚 Derrota online',
      btn: '🔁 REVANCHA',
      rematch: pvp && pvp.code ? { code: pvp.code, cfg: (pvp.room && pvp.room.config) || pvp.cfg, rival: opp.name || 'Rival', rivalUid: opp.uid || '' } : null,
    });
    if (window.ADS) ADS.onRunEnd('pvp');
  }

  function pvpCleanup() {
    if (typeof UI !== 'undefined' && UI.pvpCountdown) UI.pvpCountdown(-1);
    if (!pvp) return;
    if (pvp.stopWatch) {
      try {
        pvp.stopWatch();
      } catch (e) {}
      pvp.stopWatch = null;
    }
    if (window.CLOUD && pvp.code && !pvp.cleaned) {
      pvp.cleaned = true;
      try {
        if (pvp.multi) {
          if (CLOUD.leaveRoom) CLOUD.leaveRoom(pvp.code);
        } else if (CLOUD.leaveDuel) CLOUD.leaveDuel(pvp.code);
      } catch (e) {}
    }
    pvp = null;
    pvpGoal = 0;
    pvpTimeLimit = 0;
    pvpGhostReset();
  }

  // Arranca una carrera ya acordada en la sala (tras la cuenta atrás).
  function startPvp(room) {
    if (blockedMode('pvp')) {
      if (typeof UI !== 'undefined' && UI.toast)
        UI.toast('El multijugador ya no está disponible', 'info');
      return;
    }
    if (!room || !room.config || !window.MP) {
      UI.toast('La sala de multijugador no es válida', 'warning');
      return;
    }
    const maps = DAT.MAPS.map((m) => m.id);
    const diffs = DAT.DIFFS.map((d) => d.id);
    const cfg = MP.normalizeConfig(room.config, { maps: maps, diffs: diffs });
    const uid = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
    if (room.players && typeof room.players === 'object') {
      if (!room.players[uid]) {
        UI.toast('No perteneces a esta sala', 'warning');
        return;
      }
      pvpCleanup();
      pvp = {
        multi: true,
        kind: room.kind === 'arena' ? 'arena' : 'squad',
        uid: uid,
        code: room.code,
        side: 'multi',
        cfg: cfg,
        room: room,
        rival: null,
        done: false,
        shown: false,
        reportT: 0,
        reportBusy: false,
        cleaned: false,
        startAt: Number(room.startAt) || 0,
        released: false,
        seenDead: {},
      };
      pvp.rival = pvpMultiBest();
      pvpGoal = cfg.mode === 'goal' && cfg.pipes > 0 ? cfg.pipes : 0;
      pvpTimeLimit = cfg.time;
      pvpGhostReset();
      pvpGhostUpdate(pvp.rival);
      if (window.CLOUD && CLOUD.watchRoom) pvp.stopWatch = CLOUD.watchRoom(room.code, pvpApplyRoom);
      startPlay('pvp');
      return;
    }
    const side =
      room.host && room.host.uid === uid
        ? 'host'
        : room.guest && room.guest.uid === uid
          ? 'guest'
          : '';
    if (!side) {
      UI.toast('No perteneces a esta sala', 'warning');
      return;
    }
    pvpCleanup();
    pvp = {
      code: room.code,
      side: side,
      cfg: cfg,
      room: room,
      rival: side === 'host' ? room.guest : room.host,
      done: false,
      shown: false,
      reportT: 0,
      reportBusy: false,
      cleaned: false,
      startAt: Number(room.startAt) || 0,
      released: false,
    };
    pvpGoal = cfg.mode === 'goal' && cfg.pipes > 0 ? cfg.pipes : 0;
    pvpTimeLimit = cfg.time;
    pvpGhostReset();
    pvpGhostUpdate(pvp.rival);
    if (window.CLOUD && CLOUD.watchDuel) pvp.stopWatch = CLOUD.watchDuel(room.code, pvpApplyRoom);
    startPlay('pvp');
  }

  function pvpInfo() {
    if (!pvp) return null;
    const opp = pvpRivalData();
    return {
      code: pvp.code,
      side: pvp.side,
      cfg: Object.assign({}, pvp.cfg),
      goal: pvpGoal,
      timeLimit: pvpTimeLimit,
      rival: opp
        ? {
            name: opp.name || 'Rival',
            pipes: opp.pipes || 0,
            score: opp.score || 0,
            finished: !!opp.finished,
            alive: opp.alive !== false,
          }
        : null,
      done: pvp.done,
    };
  }

  function startPlay(m) {
    const valid =
      m === undefined ||
      m === 'free' ||
      m === 'challenge' ||
      m === 'replay' ||
      m === 'zen' ||
      m === 'boss' ||
      m === 'wind' ||
      m === 'tour' ||
      m === 'pvp';
    if (m !== undefined && !valid) return; // modos no disponibles no inician vuelo
    // 'pvp' solo arranca a través de startPvp(room), que prepara el objeto
    // `pvp` (sala, lado, config) antes de llamar aquí. Sin eso no hay nada
    // que jugar: evita un estado "play" en modo pvp sin datos de la carrera.
    if (m === 'pvp' && !pvp) return;
    if (!tour && (m || mode) === 'tour') return; // solo desde startTour (gasta un intento)
    if (blockedMode(m) || blockedMode(mode)) {
      // Con metas, Rompe récords y Duelo (vs IA) siguen retirados.
      if (typeof UI !== 'undefined' && UI.toast) UI.toast('Ese modo ya no está disponible', 'info');
      return;
    }
    if (valid && m !== undefined) mode = m;
    SND.unlock();
    challengeMap = null;
    if (mode === 'challenge') {
      challengeMap = dailyChallengeMap();
      const rc = SAVE.getRemoteDailyChallenge && SAVE.getRemoteDailyChallenge();
      challengeRules = (rc && rc.mode) || '';
    }
    newRun();
    state = 'play';
    if (window.RADAR) RADAR.setActive(true);
    // Las habilidades automáticas se arman al preparar la partida, pero sus
    // efectos (tiempo, puntos, invulnerabilidad…) se activan en el primer
    // aleteo real para que no se consuman antes de empezar a volar.
    pendingAutoTools = mode !== 'replay' && mode !== 'tour' && !(mode === 'pvp' && pvp && !pvp.cfg.tools);
    if (mode === 'pvp' && pvp) {
      pvp.reportT = 0;
      pvpReport(true);
    }
    if (state !== 'play') {
      SND.startMusic();
      return;
    }
    if (replayMode) startReplayExport();
    paused = false;
    autoPaused = false;
    clearResumeCountdown();
    UI.setPaused(false);
    UI.setHudVisible(true);
    UI.showStartHint(!(mode === 'pvp' && pvp));
    UI.hideAllScreens();
    updateHUD();
    SND.startMusic();
  }

  // Graba en video el Replay en reproducción (WebM si el navegador lo permite)
  function startReplayExport() {
    if (!replayMode) return;
    try {
      if (canvas.captureStream && typeof MediaRecorder !== 'undefined') {
        const stream = canvas.captureStream(30);
        const chunks = [];
        replayRec = new MediaRecorder(stream, { mimeType: 'video/webm' });
        replayRec.ondataavailable = (e) => {
          if (e.data && e.data.size) chunks.push(e.data);
        };
        replayRec.onstop = () => {
          exportReplayBlob(new Blob(chunks, { type: 'video/webm' }));
        };
        replayRec.start(250);
      }
    } catch (e) {}
  }
  function exportReplayBlob(blob) {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'piovuelo-replay.webm';
      document.body.appendChild(a);
      a.click();
      a.remove();
      UI.toast('🎬 Video del replay guardado (WebM)', 'good');
    } catch (e) {
      UI.toast('🎬 Replay grabado (compártelo desde Descargas)', 'info');
    }
  }

  // Reglas de vuelo en curso: el desafío diario puede usar las de Zen, Jefes o
  // Viento si el panel lo publica así.
  let challengeRules = '';
  function challengeTarget() {
    const rc = SAVE.getRemoteDailyChallenge && SAVE.getRemoteDailyChallenge();
    return (rc && rc.target) || 60;
  }
  function plays(m) {
    return mode === m || (mode === 'challenge' && challengeRules === m) || (mode === 'tour' && !!tour && tour.rules === m);
  }
  function startTour(cfg) {
    if (state === 'play') return false;
    tour = cfg;
    startPlay('tour');
    return true;
  }

  // Escenario rotativo del desafío diario (cambia cada día)
  function dailyChallengeMap() {
    const now = new Date();
    const remote = (SAVE.getRemoteDailyChallenge && SAVE.getRemoteDailyChallenge()) || null;
    if (remote && remote.seed) {
      return DAT.MAPS[(remote.seed * 7 + now.getMonth() + 3) % DAT.MAPS.length].id;
    }
    const start = new Date(now.getFullYear(), 0, 0);
    const day = Math.floor((now - start) / 86400000);
    return DAT.MAPS[(day * 7 + now.getMonth() + 3) % DAT.MAPS.length].id;
  }

  // Nivel de mejora de una herramienta (0..8)
  function toolLv(k) {
    return SAVE && SAVE.toolLevel ? SAVE.toolLevel(k) : 0;
  }

  // Herramientas en modo 'auto' se consumen al empezar la partida
  function consumeTools() {
    rt.slow = false;
    rt.magnet = false;
    rt.coins = false;
    rt.boost = false;
    rt.luck = false;
    rt.score = false;
    rt.sprint = false;
    rt.hype = false;
    rt.oasis = false;
    rt.doble = false;
    rt.titan = false;
    rt.fenix = false;
    rt.para = false;
    rt.zoom = false;
    rt.mirilla = false;
    rt.amuleto = false;
    rt.rescate = false;
    rt.ticket = false;
    rt.radar = false;
    rt.bala = false;
    rt.flot = false;
    rt.legend = false;
    oasisLast = 0;
    const s = SAVE.get();
    const used = [];
    const broken = [];
    DAT.TOOLS.forEach((tool) => {
      if (SAVE.toolModeVal(tool.key) !== 'auto') return;
      if (!SAVE.toolEquipped(tool.key)) return;
      if ((s.items[tool.key] || 0) <= 0) return;
      // Una herramienta rota no se gasta ni se pierde: hay que repararla.
      if (!SAVE.toolUsable(tool.key)) {
        broken.push(tool.icon);
        return;
      }
      // Las herramientas permanentes (Reliquia del Pase) no gastan stock:
      // solo se desgastan y se reparan.
      if (!tool.permanent) s.items[tool.key]--;
      applyToolEffect(tool.key, mode);
      SAVE.noteToolUse(tool.key);
      const left = SAVE.wearTool(tool.key);
      used.push(tool.icon);
      if (left <= 0.0001) broken.push(tool.icon);
    });
    SAVE.save();
    if (used.length) {
      FX.burst(bird.x, bird.y, '#cdefff', 14, 200);
    }
    if (broken.length) {
      UI.toast('🔧 ' + broken.join(' ') + ' sin durabilidad: repáralas en Herramientas', 'warning');
    }
  }

  // La Bala de Jade 🎯: cada 10 tubos, el ave lanza un proyectil a la moneda más cercana
  function balaShot() {
    const ahead = coins.filter((c) => c.x > bird.x);
    if (!ahead.length) return;
    const c = ahead.reduce((a, b) => (a.x < b.x ? a : b));
    coins.splice(coins.indexOf(c), 1);
    coinCount++;
    runColWorth += c.big ? 10 : 1;
    let val = c.big
      ? 10
      : Math.max(
          1,
          Math.round(
            (1 + Math.floor(lvl / 5)) *
              (diff && diff.coinMul ? diff.coinMul : 1) *
              (mapCfgCur.coinMul || 1),
          ),
        ) + (rt.luck ? 1 + toolLv('luck') : 0);
    if (!c.big && (eff.xc > t || rt.coins)) val = val * 2 + toolLv('coins');
    if (eff.ferro > t) val += 2;
    if (rt.legend) val = Math.ceil(val * 1.25); // la Reliquia también mejora el botín de la Bala
    SAVE.addCoins(val);
    if (c.big) SND.sfx.power();
    else SND.sfx.coin();
    if (plays('zen')) {
      // sin monedas en modo Zen, pero la bala recompensa el reflejo
      score += 1;
    } else {
      score += c.big ? 2 : 1;
    }
    if (c.big) SAVE.get().stats.megaGot = (SAVE.get().stats.megaGot || 0) + 1;
    else SAVE.get().stats.chainGot = (SAVE.get().stats.chainGot || 0) + 1;
    FX.burst(c.x, c.y, '#ffd54f', 18, 260, { big: true, grav: 120 });
    FX.text(c.x, c.y - 26, '🎯 +' + val + ' 🪙', 15, '#ffe082');
    updateHUD();
  }

  // Rompe récords / sala: disparo real que elimina enemigos (proyectil visible).
  function shoot() {
    if (state !== 'play' || paused || readyTap || !bird || bird.dead) return false;
    if (mode !== 'record' && mode !== 'pvp') return false;
    if (shotCooldown > 0) return false;
    shotCooldown = 0.18;
    shots.push({ x: bird.x + bird.r, y: bird.y, vx: 1250, r: 5, life: 1.4 });
    SND.unlock();
    SND.sfx.flap();
    updateHUD();
    return true;
  }

  function updateShots(dt) {
    if (shotCooldown > 0) shotCooldown = Math.max(0, shotCooldown - dt);
    if (!shots.length) return;
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.x += s.vx * dt;
      s.life -= dt;
      if (s.x > W + 20 || s.life <= 0) {
        shots.splice(i, 1);
        continue;
      }
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        const rr = s.r + e.r;
        const dx = e.x - s.x,
          dy = e.y - s.y;
        if (dx * dx + dy * dy > rr * rr) continue;
        enemies.splice(j, 1);
        shots.splice(i, 1);
        runKills++;
        if (mode === 'pvp') pvpKills = runKills;
        score += 3;
        SAVE.get().stats.recordKills = (SAVE.get().stats.recordKills || 0) + 1;
        SAVE.save();
        SND.sfx.enemy();
        FX.text(e.x, e.y - 20, '🎯 ¡Eliminado!', 15, '#ffd54f');
        FX.burst(e.x, e.y, '#ffd54f', 16, 240, { big: true });
        if (SAVE.get().set.vib && navigator.vibrate) {
          try {
            navigator.vibrate(28);
          } catch (err) {}
        }
        updateHUD();
        break;
      }
    }
  }

  // Dibuja la vista del Telescopio 🔭: silueta de los 2 próximos obstáculos
  function drawMirilla(ctx) {
    const next = pipes
      .filter((p) => !p.passed && (p.x + p.w > bird.x || bird.x - bird.r < p.x + p.w))
      .slice(0, 2);
    if (!next.length) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(80, 232, 200, 0.75)';
    ctx.fillStyle = 'rgba(80, 232, 200, 0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    for (const p of next) {
      const px = Math.min(p.x, W - 6);
      const top = Math.max(0, p.gap - p.gapHalf);
      const bot = Math.min(H - groundH, p.gap + p.gapHalf);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, top);
      ctx.moveTo(px, bot);
      ctx.lineTo(px, H - groundH);
      ctx.stroke();
      ctx.fillRect(
        px + 4,
        top - 8 > 0 ? top - 56 : top,
        3,
        Math.min(56, Math.max(0, bot - top - 16)),
      );
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  function applyToolEffect(key, curMode) {
    const lv = toolLv(key);
    const tool = DAT.getTool(key);
    if (key === 'slow') {
      eff.slow = t + pw(5 + lv * 1.2);
      effDur.slow = 5 + lv * 1.2;
    } else if (key === 'magnet') {
      eff.magnet = t + pw(7 + lv * 1.5);
      effDur.magnet = 7 + lv * 1.5;
    } else if (key === 'coins') {
      eff.xc = t + pw(8 + lv * 1.5);
      effDur.xc = 8 + lv * 1.5;
    } else if (key === 'luck') rt.luck = true;
    else if (key === 'score') rt.score = true;
    else if (key === 'sprint') rt.sprint = true;
    else if (key === 'boost') {
      score += 3 + toolLv('boost') * 2;
      FX.text(
        bird.x,
        bird.y - bird.r - 60,
        '🚀 ¡Empuje Turbo! +' + (3 + toolLv('boost') * 2),
        14,
        '#a5d6ff',
      );
    } else if (key === 'start' && curMode === 'free') {
      score += 5 + toolLv('start') * 3;
      FX.text(
        bird.x,
        bird.y - bird.r - 44,
        '✨ ¡Arranque Estelar! +' + (5 + toolLv('start') * 3),
        14,
        '#ffe066',
      );
    } else if (key === 'treasure') {
      const mv = 6 + toolLv('treasure');
      SAVE.addCoins(mv);
      score += 1;
      FX.text(bird.x, bird.y - bird.r - 52, '💎 ¡Tesoro! +' + mv + ' 🪙', 15, '#ce93d8');
    } else if (key === 'clock') {
      eff.clock = t + pw(5 + toolLv('clock'));
      effDur.clock = 5 + toolLv('clock');
      clockFreeze = score;
      FX.text(bird.x, bird.y - bird.r - 60, '⏱ ¡Reloj Estelar!', 14, '#4dd0e1');
    } else if (key === 'turbo') {
      eff.turbo = t + pw(4 + toolLv('turbo') * 0.8);
      effDur.turbo = 4 + toolLv('turbo') * 0.8;
      FX.text(bird.x, bird.y - bird.r - 60, '⚡ ¡Aliento de Cohete!', 14, '#ff5252');
    } else if (key === 'combo') {
      eff.combo = t + pw(10 + toolLv('combo') * 1.5);
      effDur.combo = 10 + toolLv('combo') * 1.5;
      FX.text(bird.x, bird.y - bird.r - 60, '🔥 ¡Racha Extra! +2/tubo', 14, '#ff9100');
    } else if (key === 'shield') {
      SAVE.addShield(1); // herramienta de la bolsa: suma al stock guardado
      FX.text(
        bird.x,
        bird.y - bird.r - 60,
        '🛡️ ¡Escudo guardado +1! (' + SAVE.shieldCount() + ')',
        14,
        '#29b6f6',
      );
    } else if (key === 'ghost') {
      eff.ghost = t + pw(4 + toolLv('ghost'));
      effDur.ghost = 4 + toolLv('ghost');
      FX.text(bird.x, bird.y - bird.r - 60, '👻 ¡Pase Fantasma!', 14, '#b388ff');
    } else if (key === 'frenzy') {
      eff.frenzy = t + pw(12 + toolLv('frenzy') * 1.5);
      effDur.frenzy = 12 + toolLv('frenzy') * 1.5;
      FX.text(bird.x, bird.y - bird.r - 60, '🎇 ¡Frenesí! +1 por power-up', 14, '#ff8a65');
    } else if (key === 'eco') {
      const mv = 10 + toolLv('eco') * 3;
      SAVE.addCoins(mv);
      FX.text(bird.x, bird.y - bird.r - 60, '🛍️ ¡Eco Bolsa! +' + mv + ' 🪙', 14, '#aed581');
    } else if (key === 'hype') {
      rt.hype = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🔥 ¡Hype! +2 por power-up', 14, '#ff8a65');
    } else if (key === 'bomb') {
      eff.bomb = t + pw(10 + toolLv('bomb') * 1);
      effDur.bomb = 10 + toolLv('bomb') * 1;
      FX.text(bird.x, bird.y - bird.r - 60, '🧨 ¡Cosecha! +1 por moneda', 14, '#ffab91');
    } else if (key === 'aura') {
      eff.aura = t + pw(20 + toolLv('aura') * 2);
      effDur.aura = 20 + toolLv('aura') * 2;
      FX.text(bird.x, bird.y - bird.r - 60, '🕉️ ¡Aura! +1 por tubo', 14, '#b388ff');
    } else if (key === 'twin') {
      const mv = 8 + toolLv('twin') * 2;
      score += mv;
      FX.text(bird.x, bird.y - bird.r - 60, '🧿 ¡Géminis! +' + mv + ' pts', 14, '#4dd0e1');
      updateHUD();
    } else if (key === 'oasis') {
      rt.oasis = true;
      FX.text(bird.x, bird.y - bird.r - 60, '💧 ¡Oasis! +1 por 10 m', 14, '#69f0ae');
    } else if (key === 'doble') {
      rt.doble = true;
      FX.text(bird.x, bird.y - bird.r - 60, '♦️ ¡Doble Punto! +1 por tubo', 14, '#ffe066');
    } else if (key === 'runa') {
      const xp = 15 + toolLv('runa') * 5;
      SAVE.addXp(xp);
      FX.text(bird.x, bird.y - bird.r - 60, '🗿 ¡Runa Ancestral! +' + xp + ' XP', 14, '#ce93d8');
      updateHUD();
    } else if (key === 'titan') {
      rt.titan = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🥊 ¡Modo Titán! +2/tubo', 14, '#ff8a65');
    } else if (key === 'fenix') {
      rt.fenix = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🦅 ¡Fénix! Revive una vez', 14, '#ff8a65');
    } else if (key === 'bateria') {
      score += 5 + Math.floor(toolLv('bateria') / 2);
      FX.text(bird.x, bird.y - bird.r - 60, '🔋 ¡Batería! +5 pts', 14, '#7ee0ff');
      updateHUD();
    } else if (key === 'cris') {
      const mv = 20 + toolLv('cris') * 3;
      SAVE.addCoins(mv);
      FX.text(bird.x, bird.y - bird.r - 60, '🪄 ¡Cristal Mágico! +' + mv + ' 🪙', 14, '#e1bee7');
      updateHUD();
    } else if (key === 'ferro') {
      eff.ferro = t + pw(8 + lv * 1.5);
      effDur.ferro = 8 + lv * 1.5;
      FX.text(bird.x, bird.y - bird.r - 60, '🧲 ¡Ferromagnético! +2 por moneda', 14, '#ffb74d');
      updateHUD();
    } else if (key === 'para') {
      rt.para = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🪂 ¡Paracaídas! Caída lenta', 14, '#b2ebf2');
    } else if (key === 'zoom') {
      rt.zoom = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🎥 ¡Cámara Lenta!', 14, '#90caf9');
    } else if (key === 'mirilla') {
      rt.mirilla = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🔭 ¡Telescopio! 2 tubos en vista', 14, '#80cbc4');
    } else if (key === 'amuleto') {
      rt.amuleto = true;
      FX.text(bird.x, bird.y - bird.r - 60, '📿 ¡Amuleto! +5% XP al final', 14, '#a5d6ff');
    } else if (key === 'rescate') {
      rt.rescate = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🚨 ¡Rescate activado!', 14, '#4dd0e1');
    } else if (key === 'ticket') {
      rt.ticket = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🎫 ¡Ticket Dorado!', 14, '#ffe066');
    } else if (key === 'radar') {
      rt.radar = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🛰️ ¡Radar! +60% 💎 y 🍒', 14, '#80deea');
    } else if (key === 'bala') {
      rt.bala = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🎯 ¡Bala de Jade! Cada 10 tubos', 14, '#c5e1a5');
    } else if (key === 'flot') {
      rt.flot = true;
      FX.text(bird.x, bird.y - bird.r - 60, '🎈 ¡Flotador! +1 choque', 14, '#ffcc80');
      updateHUD();
    } else if (key === 'magnetx') {
      eff.magnet = t + pw(12 + lv * 1.8);
      effDur.magnet = 12 + lv * 1.8;
      FX.text(bird.x, bird.y - bird.r - 60, '🧲 ¡Súper Imán!', 14, '#ff7043');
      updateHUD();
    } else if (key === 'slowx') {
      eff.slow = t + pw(10 + lv * 1.6);
      effDur.slow = 10 + lv * 1.6;
      FX.text(bird.x, bird.y - bird.r - 60, '⏳ ¡Cámara Ultra!', 14, '#ffd54f');
      updateHUD();
    } else if (key === 'coinsx') {
      eff.xc = t + pw(12 + lv * 1.8);
      effDur.xc = 12 + lv * 1.8;
      FX.text(bird.x, bird.y - bird.r - 60, '💰 ¡Monedas Plus+!', 14, '#b2ff59');
      updateHUD();
    } else if (key === 'shieldx') {
      SAVE.addShield(2);
      FX.text(
        bird.x,
        bird.y - bird.r - 60,
        '🛡️ ¡Doble Escudo! (' + SAVE.shieldCount() + ')',
        14,
        '#29b6f6',
      );
      updateHUD();
    } else if (key === 'ghostx') {
      eff.ghost = t + pw(7 + lv * 1.2);
      effDur.ghost = 7 + lv * 1.2;
      FX.text(bird.x, bird.y - bird.r - 60, '👻 ¡Fantasma Pro!', 14, '#b388ff');
      updateHUD();
    } else if (key === 'frenzyx') {
      eff.frenzy = t + pw(16 + lv * 2);
      effDur.frenzy = 16 + lv * 2;
      FX.text(bird.x, bird.y - bird.r - 60, '🎇 ¡Frenesí Total! +1 por power-up', 14, '#ff8a65');
      updateHUD();
    } else if (key === 'aurax') {
      eff.aura = t + pw(30 + lv * 2);
      effDur.aura = 30 + lv * 2;
      FX.text(bird.x, bird.y - bird.r - 60, '🕉️ ¡Aura Mayor! +1 por tubo', 14, '#b388ff');
      updateHUD();
    } else if (key === 'turbox') {
      eff.turbo = t + pw(7 + lv * 0.9);
      effDur.turbo = 7 + lv * 0.9;
      FX.text(bird.x, bird.y - bird.r - 60, '⚡ ¡Cohete Pro!', 14, '#ff5252');
      updateHUD();
    } else if (key === 'escudox') {
      SAVE.addShield(3);
      FX.text(
        bird.x,
        bird.y - bird.r - 60,
        '🛡️ ¡Triple Escudo! (' + SAVE.shieldCount() + ')',
        14,
        '#29b6f6',
      );
      updateHUD();
    } else if (key === 'saber') {
      const xp = 30 + toolLv('saber') * 6;
      SAVE.addXp(xp);
      FX.text(bird.x, bird.y - bird.r - 60, '📜 ¡Sabiduría! +' + xp + ' XP', 14, '#fff59d');
      updateHUD();
    } else if (key === 'tesorox') {
      const mv = 15 + toolLv('tesorox') * 4;
      SAVE.addCoins(mv);
      score += 2;
      FX.text(bird.x, bird.y - bird.r - 60, '💎 ¡Tesoro Real! +' + mv + ' 🪙', 14, '#ffe082');
      updateHUD();
    } else if (key === 'glaciar') {
      SAVE.addShield(2);
      eff.slow = t + pw(8 + lv * 1.2);
      effDur.slow = 8 + lv * 1.2;
      FX.text(bird.x, bird.y - bird.r - 60, '💠 ¡Corazón Glaciar! +2 🛡️', 14, '#9fe8ff');
      updateHUD();
    } else if (key === 'primavera') {
      const mv = 40 + lv * 5;
      const xp = 25 + lv * 4;
      SAVE.addCoins(mv);
      SAVE.addXp(xp);
      FX.text(bird.x, bird.y - bird.r - 60, '🌷 ¡Trébol Real! +' + mv + ' 🪙 +' + xp + ' XP', 14, '#ff9ccf');
      updateHUD();
    } else if (key === 'solar') {
      const d = 10 + lv * 1.5;
      eff.magnet = eff.xc = t + pw(d);
      effDur.magnet = effDur.xc = d;
      FX.text(bird.x, bird.y - bird.r - 60, '🌞 ¡Estallido Solar!', 14, '#ffb02e');
      updateHUD();
    } else if (key === 'umbra') {
      eff.ghost = t + pw(6 + lv);
      effDur.ghost = 6 + lv;
      eff.aura = t + pw(20 + lv * 2);
      effDur.aura = 20 + lv * 2;
      FX.text(bird.x, bird.y - bird.r - 60, '🌘 ¡Manto Umbra!', 14, '#a47dff');
      updateHUD();
    } else if (key === 'trofeo') {
      SAVE.addShield(1);
      score += 10;
      SAVE.addCoins(20);
      FX.text(bird.x, bird.y - bird.r - 60, '🏅 ¡Trofeo! +10 pts +1 🛡️ +20 🪙', 14, '#ffcc33');
      updateHUD();
    } else if (tool && tool.power) {
      applyToolPower(tool, lv);
    } else if (key === 'legend') {
      rt.legend = true;
      FX.text(
        bird.x,
        bird.y - bird.r - 60,
        '🏆 ¡Reliquia del Pase! +1 por tubo y +25% monedas',
        14,
        '#ffe066',
      );
      updateHUD();
    }
  }

  // Herramientas descritas con datos (DAT.TOOLS[].power): varios efectos a la vez.
  // Cada nivel alarga los efectos un 12 % y sube un 10 % las cantidades.
  function applyToolPower(tool, lv) {
    const p = tool.power;
    const more = (v) => Math.round(v * (1 + lv * 0.1));
    ['magnet', 'xc', 'slow', 'ghost', 'frenzy', 'aura', 'turbo', 'ferro', 'bomb'].forEach((k) => {
      if (!p[k]) return;
      const d = p[k] * (1 + lv * 0.12);
      eff[k] = t + pw(d);
      effDur[k] = d;
    });
    ['fenix', 'flot', 'doble', 'para'].forEach((k) => {
      if (p[k]) rt[k] = true;
    });
    if (p.shield) SAVE.addShield(p.shield + Math.floor(lv / 4));
    if (p.score) score += more(p.score);
    if (p.coins) SAVE.addCoins(more(p.coins));
    if (p.xp) SAVE.addXp(more(p.xp));
    FX.text(bird.x, bird.y - bird.r - 60, tool.icon + ' ¡' + tool.name + '!', 14, '#ffd76a');
    updateHUD();
  }

  const MANUAL_ORDER = [
    'magnet',
    'coins',
    'slow',
    'luck',
    'boost',
    'score',
    'sprint',
    'start',
    'treasure',
    'clock',
    'turbo',
    'combo',
    'shield',
    'ghost',
    'frenzy',
    'eco',
    'hype',
    'bomb',
    'aura',
    'twin',
    'oasis',
    'doble',
    'runa',
    'titan',
    'fenix',
    'bateria',
    'cris',
    'ferro',
    'para',
    'zoom',
    'mirilla',
    'amuleto',
    'rescate',
    'ticket',
    'radar',
    'bala',
    'flot',
    'magnetx',
    'slowx',
    'coinsx',
    'shieldx',
    'ghostx',
    'frenzyx',
    'aurax',
    'turbox',
    'escudox',
    'saber',
    'tesorox',
    'legend',
    'glaciar',
    'primavera',
    'solar',
    'umbra',
    'trofeo',
  ];

  // Herramientas armadas como 'manual': disponibles en la barra de vuelo
  function manualToolList() {
    const s = SAVE.get();
    const out = [];
    DAT.TOOLS.forEach((t) => {
      if (SAVE.toolEquipped(t.key) && SAVE.toolModeVal(t.key) === 'manual' && (s.items[t.key] || 0) > 0) out.push(t);
    });
    return out;
  }

  // Activa la herramienta indicada a mitad de vuelo (botón de la barra HUD)
  function useBagTool(key) {
    if (state !== 'play' || paused || replayMode) return;
    if (readyTap) {
      UI.toast('Empieza a volar para usar habilidades', 'info', true);
      return;
    }
    if (mode === 'tour' || (mode === 'pvp' && pvp && !pvp.cfg.tools)) {
      UI.toast('Las herramientas están desactivadas en esta sala', 'info', true);
      return;
    }
    const tool = DAT.TOOLS.find((t) => t.key === key);
    if (!tool || !SAVE.get() || (SAVE.get().items[key] || 0) < 1 || !SAVE.toolEquipped(key)) return;
    if (!SAVE.toolUsable(key)) {
      SND.sfx.deny();
      UI.toast('🔧 ' + tool.name + ' está rota · repárala en la tienda', 'warning');
      return;
    }
    if (!tool.permanent) SAVE.get().items[key]--; // la Reliquia no consume stock
    applyToolEffect(key, mode);
    SAVE.noteToolUse(key);
    SAVE.get().stats.manualUses = (SAVE.get().stats.manualUses || 0) + 1;
    const left = SAVE.wearTool(key);
    SAVE.save();
    SND.sfx.power();
    FX.burst(bird.x, bird.y, '#cdefff', 12, 180);
    if (left <= 0.0001) UI.toast('🔧 ' + tool.name + ' se ha quedado sin durabilidad', 'warning');
    updateHUD();
  }

  // Actualiza la barra de herramientas manuales del HUD
  function updateHudTools() {
    if (typeof UI !== 'undefined' && UI.refreshHudTools) UI.refreshHudTools();
  }

  function setMode(m) {
    if (blockedMode(m)) {
      // Modo retirado: ni se selecciona ni se guarda como preferencia.
      if (blockedMode(mode)) mode = 'free';
      return;
    }
    if (m !== 'free' && m !== 'challenge' && m !== 'zen' && m !== 'boss' && m !== 'wind') return;
    mode = m;
    if (m !== 'challenge') SAVE.setSetting('mode', mode);
  }

  // Cuenta atrás al reanudar: el mundo sigue congelado hasta que llega a 0.
  function beginResumeCountdown() {
    if (state !== 'play') return;
    resumeLeft = 3;
    if (typeof UI !== 'undefined' && UI.setResumeCountdown) UI.setResumeCountdown(3);
  }

  function clearResumeCountdown() {
    resumeLeft = 0;
    if (typeof UI !== 'undefined' && UI.setResumeCountdown) UI.setResumeCountdown(0);
  }

  function updateResumeCountdown(dt) {
    resumeLeft = Math.max(0, resumeLeft - dt);
    if (typeof UI !== 'undefined' && UI.setResumeCountdown) {
      UI.setResumeCountdown(resumeLeft > 0 ? Math.ceil(resumeLeft) : 0);
    }
  }

  // En una partida con otros jugadores el mundo no se puede parar.
  function canPause() {
    return mode !== 'pvp';
  }

  function togglePause() {
    if (state !== 'play') return;
    if (!canPause()) {
      UI.askLeaveMatch();
      return;
    }
    if (paused) {
      paused = false;
      autoPaused = false;
      UI.setPaused(false);
      UI.setHudVisible(true);
      SND.startMusic();
      beginResumeCountdown(); // 3, 2, 1 antes de que el mundo vuelva a moverse
    } else {
      clearResumeCountdown(); // pausar durante la cuenta atrás la cancela
      paused = true;
      UI.setPaused(true);
      UI.setHudVisible(false);
      SND.stopMusic();
    }
  }

  function setPaused(p) {
    if (state !== 'play' || (p && !canPause())) return;
    clearResumeCountdown(); // reiniciar/salir no usan cuenta atrás
    paused = p;
    if (!p) autoPaused = false;
    UI.setPaused(p);
    UI.setHudVisible(!p);
    if (p) SND.stopMusic();
    else SND.startMusic();
  }

  function goMenu() {
    if (tour) tourFinish(); // abandonar también cuenta la marca
    tut = null;
    state = 'menu';
    paused = false;
    clearResumeCountdown();
    for (const k in eff) eff[k] = 0; // ningún cronómetro queda visible en el menú
    effDur = {};
    runShields = 0; // los escudos recogidos no pasan al menú
    usedStockShield = false;
    if (typeof UI !== 'undefined' && UI.updateEffectTimers) UI.updateEffectTimers([]);
    pvpCleanup(); // salir del multijugador cierra/libera la sala
    if (typeof UI !== 'undefined' && UI.setHudVisible) UI.setHudVisible(false);
    if (window.RADAR) RADAR.setActive(false);
    if (mode === 'challenge' || mode === 'replay' || mode === 'pvp' || mode === 'tour') {
      // 'pvp' nunca es un modo "de fondo": al salir se vuelve al que estaba
      // guardado antes de entrar a la sala (igual que challenge/replay).
      const saved = SAVE.get().set.mode;
      mode =
        blockedMode(saved) || !['free', 'challenge', 'zen', 'boss', 'wind'].includes(saved)
          ? 'free'
          : saved;
    } // salir del modo especial libera el modo
    if (blockedMode(mode)) mode = 'free';
    replayMode = false;
    if (replayRec) {
      try {
        replayRec.stop();
      } catch (e) {}
      replayRec = null;
    }
    challengeMap = null;
    if (!bird)
      bird = {
        x: 0,
        y: 0,
        r: 17,
        vy: 0,
        wingPhase: 0,
        y0: 0,
        rot: 0,
        squish: 1,
        dead: false,
      };
    bird.x = W * 0.5;
    bird.y0 = H * 0.34;
    bird.y = bird.y0;
    bird.rot = 0;
    bird.vy = 0;
    bird.dead = false;
    // La partida recién terminada deja tubos, monedas, power-ups y disparos
    // "congelados" en pantalla (solo los tubos/enemigos se desplazaban en el
    // bucle de fondo). Sin esto, la pantalla de inicio se veía "bugueada" con
    // restos de la última ronda hasta que el navegador recargaba.
    pipes = [];
    coins = [];
    powers = [];
    enemies = [];
    shots = [];
    bossGroup = null;
    rival = null;
    FX.clear();
    FX.shake(0);
    BG.init(SAVE.get().map);
    BG.reset();
    if (SND.setMapTheme) SND.setMapTheme(SAVE.get().map);
    UI.showHome();
    SND.startMusic();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    const sh = FX.getShake();
    ctx.save();
    ctx.translate(sh.x, sh.y);
    BG.draw(ctx);

    const S = SAVE.get();
    const skin = DAT.getSkin(S.skin);
    const hat = S.hat;
    const birdStage = SAVE.skinStage(S.skin);
    const birdGolden = !!skin.golden;

    if (drafts.length) drawDrafts();
    try {
      const wi = BG.weatherInfo();
      ENTS.setSnow(wi.snow);
      ENTS.setPipeAge(state === 'play' || state === 'over' ? (plays('zen') ? 0 : Math.min(1, score / 140)) : 0);
      BG.setBird(bird && !bird.dead && state === 'play' ? bird.x : null, bird ? bird.y : 0);
      BG.setDay((state === 'play' || state === 'over') && !plays('zen') && mode !== 'pvp' ? (score / 180) % 1 : 0);
    } catch (e) {}
    pipes.forEach((p) => ENTS.drawPipe(ctx, p, BG.getMap(), groundH, W, H, t));
    if (rt.mirilla && state === 'play') drawMirilla(ctx);
    coins.forEach((c) => ENTS.drawCoin(ctx, c, t));
    enemies.forEach((e) => ENTS.drawEnemy(ctx, e, t));
    powers.forEach((pw) => ENTS.drawPower(ctx, pw, t));
    drawShots();

    birds.forEach((b) => {
      if (b === bird) {
        if (eff.magnet > t || rt.magnet) drawAura(ctx, b.x, b.y, b.r, '#ff7043');
        if (eff.slow > t || rt.slow) drawAura(ctx, b.x, b.y, b.r, '#ffd54f');
        if (eff.x2 > t) drawAura(ctx, b.x, b.y, b.r, '#ffe066');
        if (eff.xc > t) drawAura(ctx, b.x, b.y, b.r, '#b2ff59');
        if (eff.turbo > t) drawAura(ctx, b.x, b.y, b.r, '#ff5252');
        if (eff.combo > t) drawAura(ctx, b.x, b.y, b.r, '#ff9100');
        if (eff.clock > t) drawAura(ctx, b.x, b.y, b.r, '#4dd0e1');
        if (runShields > 0 || (SAVE.shieldCount() > 0 && !usedStockShield))
          drawAura(ctx, b.x, b.y, b.r, '#29b6f6');
        if (eff.ghost > t) drawAura(ctx, b.x, b.y, b.r, '#b388ff');
        if (eff.frenzy > t) drawAura(ctx, b.x, b.y, b.r, '#ff8a65');
        if (eff.bomb > t) drawAura(ctx, b.x, b.y, b.r, '#ffab91');
        if (eff.aura > t) drawAura(ctx, b.x, b.y, b.r, '#b388ff');
        if (rt.sprint) drawAura(ctx, b.x, b.y, b.r, '#90caf9');
        if (rt.hype) drawAura(ctx, b.x, b.y, b.r, '#ff7043');
        if (rt.oasis) drawAura(ctx, b.x, b.y, b.r, '#69f0ae');
        if (rt.titan) drawAura(ctx, b.x, b.y, b.r, '#ff8a65');
        if (rt.fenix) drawAura(ctx, b.x, b.y, b.r, '#ffb74d');
      }
      ENTS.drawBird(ctx, b.x, b.y, {
        skin,
        hat,
        t,
        wingPhase: b.wingPhase,
        squash: b.squish,
        rot: b.rot,
        r: b.r,
        ghost: eff.ghost > t,
        stage: b === bird ? birdStage : 0,
        golden: b === bird ? birdGolden : false,
      });
    });
    if (mode === 'pvp' && pvp) drawPvpRival();
    if (plays('boss') && bossGroup && !bossGroup.dead) drawBossBar();

    if (wind.on && !bird.dead && state === 'play') drawWind();
    if (mode === 'duel' && rival && bird && !bird.dead) drawRival();

    if (state === 'play' && readyTap && !(mode === 'pvp' && pvp && !pvp.released)) drawReady();
    BG.drawFront(ctx);
    FX.draw(ctx, false);
    if (bossFlash > 0.01) {
      const gv = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
      gv.addColorStop(0, 'rgba(255,40,20,0)');
      gv.addColorStop(1, 'rgba(255,40,20,' + (0.5 * bossFlash).toFixed(2) + ')');
      ctx.fillStyle = gv;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  // Proyectiles de Rompe récords / sala: pequeños destellos dorados.
  function drawShots() {
    if (!shots.length) return;
    ctx.save();
    for (const s of shots) {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = 'rgba(255,213,79,0.28)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffe082';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff8e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(s.x - s.vx * 0.012, s.y);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Rival online visible en la misma pantalla (ave fantasma + nombre + estado).
  // Su posición horizontal refleja cuánta ventaja o retraso real lleva en la
  // misma pista (misma semilla/config para ambos), a partir de la distancia
  // recorrida de cada uno; se interpola entre reportes (pvpGhostSample) para
  // que se mueva fluido en vez de saltar cada ~0.4 s.
  function drawPvpRival() {
    const o = pvpRivalData();
    if (!o || !o.uid) return;
    const g = pvpGhostSample();
    if (!g) return;
    const h = Math.max(1, H - groundH);
    const rx = clamp(bird.x + (g.dist - totalDist), 40, W - 40);
    const ry = clamp((1 - clamp(g.alt, 0, 1)) * h, 24, H - groundH - 24);
    const dead = g.alive === false;
    ctx.save();
    ctx.globalAlpha = dead ? 0.3 : 0.7;
    if (dead) {
      ctx.font = '900 26px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8a80';
      ctx.fillText('💀', rx, ry + 8);
    } else {
      const skin = DAT.getSkin(SAVE.get().skin);
      ENTS.drawBird(ctx, rx, ry, {
        skin,
        hat: null,
        t,
        // Aleteo con el reloj local (continuo), no con o.time (solo cambia
        // cada ~0.4 s y se veía "congelado" entre reportes).
        wingPhase: t * 7,
        squash: 1,
        rot: 0,
        r: 20,
        ghost: true,
        stage: 0,
        golden: false,
      });
    }
    ctx.globalAlpha = 0.92;
    ctx.font = '900 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = dead ? '#ff8a80' : '#b3e5fc';
    ctx.fillText(
      String(o.name || 'Rival').slice(0, 12) + (dead ? ' · 💀' : ''),
      rx,
      Math.max(14, ry - 28),
    );
    ctx.restore();
  }

  function numOr(v, fb) {
    const n = Number(v);
    return isFinite(n) ? n : fb;
  }

  // Rayas y flechas de viento lateral (flechas grandes en el modo Viento)
  /* ---- Ave viva en el menú (v3.30): se acicala, mira alrededor, salta y responde al toque ---- */
  let menuAct = null;
  let menuNext = 4;
  function menuLife(dt) {
    menuNext -= dt;
    if (!menuAct && menuNext <= 0) {
      const kinds = ['preen', 'look', 'hop', 'look'];
      menuAct = { k: kinds[Math.floor(Math.random() * kinds.length)], t: 0 };
      menuNext = 4 + Math.random() * 5;
    }
    if (!menuAct) {
      bird.rot *= Math.max(0, 1 - dt * 6);
      bird.squish = 1;
      return;
    }
    const a = menuAct;
    a.t += dt;
    if (a.k === 'preen') {
      bird.rot = Math.sin(t * 16) * 0.12;
      bird.squish = 1 + 0.035 * Math.sin(t * 16);
      bird.wingPhase = (bird.wingPhase + dt * 3) % 1;
      if (a.t > 1.3) menuAct = null;
    } else if (a.k === 'look') {
      bird.rot = Math.sin((a.t / 1.7) * Math.PI) * -0.26;
      if (a.t > 1.7) menuAct = null;
    } else if (a.k === 'hop' || a.k === 'pet') {
      const d = a.k === 'pet' ? 0.7 : 0.5;
      const k = Math.sin(Math.min(1, a.t / d) * Math.PI);
      bird.y -= k * (a.k === 'pet' ? 34 : 24);
      bird.squish = 1 + (a.k === 'pet' ? 0.12 : 0.06) * Math.sin(a.t * 24);
      bird.wingPhase = (bird.wingPhase + dt * 7) % 1;
      if (a.t > d) {
        if (a.k === 'pet') FX.puff(bird.x, bird.y + bird.r, '#fff', 6);
        menuAct = null;
      }
    }
  }
  function petBird(px, py) {
    if (!bird || (state !== 'menu' && state !== 'cleared')) return false;
    const r = (bird.r || 17) * 2.4;
    const dx = px - bird.x;
    const dy = py - bird.y;
    if (dx * dx + dy * dy > r * r) return false;
    menuAct = { k: 'pet', t: 0 };
    menuNext = 5;
    FX.text(bird.x, bird.y - bird.r - 22, '💛', 20, '#ff80ab');
    FX.burst(bird.x, bird.y - 6, '#ffd54f', 8, 150);
    try {
      SND.sfx.click();
    } catch (e) {}
    return true;
  }

  function drawDrafts() {
    ctx.save();
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      const h = d.bot - d.top;
      const col = d.up ? '128,222,234' : '255,183,77';
      const g = ctx.createLinearGradient(d.x, 0, d.x + d.w, 0);
      g.addColorStop(0, 'rgba(' + col + ',0)');
      g.addColorStop(0.5, 'rgba(' + col + ',0.20)');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(d.x, d.top, d.w, h);
      // chevrones que suben o bajan
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const sp = 70;
      const off = (t * (d.up ? -130 : 130)) % sp;
      for (let c = 0; c < 3; c++) {
        const cx = d.x + d.w * (0.25 + c * 0.25);
        for (let y = d.top - sp + (((off % sp) + sp) % sp); y < d.bot; y += sp) {
          if (y < d.top || y > d.bot - 10) continue;
          const a = Math.min(1, (y - d.top) / 40, (d.bot - y) / 40);
          ctx.globalAlpha = 0.5 * Math.max(0, a);
          ctx.beginPath();
          const k = d.up ? -1 : 1;
          ctx.moveTo(cx - 9, y - k * 6);
          ctx.lineTo(cx, y + k * 5);
          ctx.lineTo(cx + 9, y - k * 6);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawWind() {
    ctx.save();
    ctx.globalAlpha = windArrows ? 0.5 : 0.27;
    ctx.strokeStyle = '#d8f1ff';
    ctx.lineWidth = windArrows ? 4 : 2;
    ctx.lineCap = 'round';
    const n = windArrows ? 5 : 7;
    for (let i = 0; i < n; i++) {
      const x = ((t * 260 + i * (windArrows ? 150 : 96)) % (W + 240)) - 120;
      const y = H * 0.28 + Math.sin(t * 3 + i * 1.7) * 12 + i * (H * 0.1);
      const L = windArrows ? 46 : 34;
      const tx = x + wind.dir * L;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(tx, y + (i % 2 ? 8 : -6));
      ctx.stroke();
      if (windArrows) {
        ctx.beginPath();
        ctx.moveTo(tx, y + (i % 2 ? 8 : -6));
        ctx.lineTo(tx - wind.dir * 10, y + (i % 2 ? 8 : -6) + (wind.dir > 0 ? -6 : 6));
        ctx.moveTo(tx, y + (i % 2 ? 8 : -6));
        ctx.lineTo(tx - wind.dir * 10, y + (i % 2 ? 8 : -6) + (wind.dir > 0 ? 6 : -6));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Barra de vida del jefe 👹 (se llena a medida que le faltan golpes)
  function drawBossBar() {
    const g = bossGroup;
    let left = 1e9;
    for (const p of pipes) if (p.boss) left = Math.min(left, p.x);
    if (left >= 1e9) left = g.left;
    const w = Math.min(W - 40, 260);
    const x = clamp(left, 10, W - w - 10);
    const y = 46;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.font = '900 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText('👹 JEFE', x + w / 2, y - 8);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(x, y, w, 10);
    const frac = Math.max(0, g.hp) / 3;
    ctx.fillStyle = frac <= 1 / 3 ? '#ff5252' : frac <= 2 / 3 ? '#ffb300' : '#69f0ae';
    ctx.fillRect(x, y, w * frac, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, 10);
    ctx.restore();
  }

  // Ave rival (IA) del Duelo: posición según la ventaja de progreso
  function drawRival() {
    const lead = rival.prog - pipesDone;
    const rx = clamp(bird.x + 40 + lead * 30, 34, W - 34);
    const ry = H * 0.42 + Math.sin(t * 0.9) * 46 + lead * 8;
    const skin = DAT.getSkin('koi');
    ENTS.drawBird(ctx, rx, ry, {
      skin,
      hat: null,
      t,
      wingPhase: Math.sin(t * 7) * 0.5 + 0.5,
      squash: 1,
      rot: 0,
      r: bird.r * 0.85,
    });
    ctx.globalAlpha = 0.9;
    ctx.font = '700 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = lead >= 0 ? '#ff8a80' : '#80cbc4';
    ctx.fillText('IA ' + rival.prog, rx, ry - bird.r - 14);
    ctx.globalAlpha = 1;
  }

  // Herramientas que se activarán solas (auto) esta partida
  function armedLine() {
    const s = SAVE.get();
    const mine = [];
    DAT.TOOLS.forEach((t) => {
      if (!SAVE.toolEquipped(t.key)) return;
      if (SAVE.toolModeVal(t.key) === 'auto' && (s.items[t.key] || 0) > 0) mine.push(t.icon);
      else if (SAVE.toolModeVal(t.key) === 'manual' && (s.items[t.key] || 0) > 0)
        mine.push(t.icon + '?');
    });
    return mine.join(' ');
  }

  function drawReady() {
    const pulse = 0.8 + 0.2 * Math.sin(performance.now() / 260);
    ctx.save();
    ctx.translate(W / 2, H * 0.74 + Math.sin(performance.now() / 380) * 3);
    ctx.scale(0.97 + 0.04 * pulse, 0.97 + 0.04 * pulse);
    ctx.translate(-W / 2, -H * 0.74);
    ctx.globalAlpha = 0.95;
    ctx.font = '900 ' + Math.max(16, Math.min(20, W * 0.045)) + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeText('¡TOCA PARA VOLAR!', W / 2, H * 0.74);
    ctx.fillStyle = '#fff';
    ctx.fillText('¡TOCA PARA VOLAR!', W / 2, H * 0.74);
    ctx.font = '700 12px "Segoe UI", sans-serif';
    const sub =
      mode === 'tour'
        ? '🏆 Torneo · mismo recorrido para todos'
        : mode === 'challenge'
        ? '🌱 Semilla del día ' + dayKey() + ' · misma partida para todos · ¡Suma puntos!'
        : mode === 'goal'
          ? '🎯 Con metas · cruza ' + goalTarget + ' tubos para completar la carrera'
          : mode === 'duel'
            ? '🆚 Duelo de Aves · Pasa ' + DUEL_PIPES + ' tubos antes que la IA'
            : mode === 'replay'
              ? '🎬 Replay de tu mejor vuelo (se grabará un video)'
              : mode === 'zen'
                ? '🧘 Zen · sin tubos, solo vuelo, música y paisaje'
                : mode === 'boss'
                  ? '👹 Boss cada ' + bossPendAt + ' tubos · ¡cruza sus huecos!'
                  : mode === 'wind'
                    ? '💨 Viento · tramos con ráfagas laterales y flechas'
                    : 'Esquiva tubos, monedas y enemigos';
    const tools = armedLine();
    const line = (tools ? '🛠 ' + tools.trim() + ' · ' : '') + sub;
    ctx.strokeText(line, W / 2, H * 0.74 + 20);
    ctx.fillText(line, W / 2, H * 0.74 + 20);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  const EFFECT_META = [
    ['x2', '✨', 'Doble puntos', '#ffe066'],
    ['xc', '💰', 'Monedas x2', '#b2ff59'],
    ['magnet', '🧲', 'Imán', '#ff7043'],
    ['slow', '⏳', 'Cámara lenta', '#ffd54f'],
    ['ghost', '👻', 'Fantasma', '#b388ff'],
    ['turbo', '⚡', 'Turbo', '#ff5252'],
    ['combo', '🔥', 'Racha', '#ff9100'],
    ['clock', '⏱', 'Reloj', '#4dd0e1'],
    ['frenzy', '🎇', 'Frenesí', '#ff8a65'],
    ['bomb', '🧨', 'Cosecha', '#ffab91'],
    ['aura', '🕉️', 'Aura', '#b388ff'],
    ['ferro', '🧲', 'Ferro', '#ffb74d'],
  ];

  // Lista única de cronómetros activos (misma fuente que dibuja el HUD).
  function effectTimers() {
    const out = [];
    for (let i = 0; i < EFFECT_META.length; i++) {
      const key = EFFECT_META[i][0];
      const until = eff[key] || 0;
      if (until <= t) continue;
      const total = Math.max(0.1, effDur[key] || 1);
      const left = Math.max(0, until - t);
      out.push({
        key: key,
        icon: EFFECT_META[i][1],
        label: EFFECT_META[i][2],
        color: EFFECT_META[i][3],
        left: left,
        total: total,
        pct: Math.max(0, Math.min(1, left / total)),
        state: left <= 2 ? 'expiring' : 'active',
      });
    }
    return out;
  }

  const hudCache = {};
  function setHudText(id, value) {
    const v = String(value);
    if (hudCache[id] === v) return;
    const el = document.getElementById(id);
    if (el) el.textContent = v;
    hudCache[id] = v;
  }

  // Resumen de escudos para el HUD: los de la partida se gastan primero y
  // los guardados (comprados) permiten como máximo un bloqueo por vuelo.
  function shieldHud() {
    const stock = SAVE.shieldCount();
    const stockAvail = usedStockShield ? 0 : stock;
    let text;
    if (runShields > 0 && stockAvail > 0) text = '🛡️ ' + runShields + ' +' + stockAvail;
    else if (runShields > 0 && stock > 0) text = '🛡️ ' + runShields + ' +' + stock + '🔒';
    else if (runShields > 0) text = '🛡️ ' + runShields;
    else if (stockAvail > 0) text = '🛡️ ' + stockAvail;
    else if (stock > 0) text = '🛡️ 0 +' + stock + '🔒';
    else text = '🛡️ 0';
    let title =
      'Escudos de la partida: ' +
      runShields +
      ' · Guardados: ' +
      stock +
      ' · Máximo 1 guardado por partida';
    if (usedStockShield) title += ' (ya usaste 1 guardado en este vuelo)';
    return { text: text, title: title };
  }

  function updateHUD() {
    setHudText('hudScore', score);
    setHudText('hudCoins', SAVE.get().coins);
    setHudText('hudDist', Math.floor(totalDist / 30) + ' m');
    setHudText('hudCombo', combo >= 3 ? '🔥 x' + combo : '');
    const sh = shieldHud();
    setHudText('hudShield', sh.text);
    const shEl = document.getElementById('hudShield');
    if (shEl && shEl.title !== sh.title) shEl.title = sh.title;
    updateHudTools();
    const timers = effectTimers();
    if (typeof UI !== 'undefined' && UI.updateEffectTimers) UI.updateEffectTimers(timers);
    const pf = document.getElementById('hudProgFill');
    let prog = null,
      grad = '',
      levelText = '';
    if (mode === 'challenge') {
      levelText = '🌱 Semilla ' + dayKey();
      grad = 'linear-gradient(90deg,#b39ddb,#7c4dff)';
      prog = Math.max(0, Math.min(100, (score / challengeTarget()) * 100));
    } else if (mode === 'goal') {
      levelText = '🎯 Meta ' + pipesDone + '/' + (goalTarget || SAVE.getGoalPipes());
      grad = 'linear-gradient(90deg,#ffe066,#ff9800)';
      prog = fracTo(pipesDone, Math.max(1, goalTarget || SAVE.getGoalPipes()), curD(effScore()));
    } else if (mode === 'duel') {
      levelText = '🆚 ' + pipesDone + '/' + DUEL_PIPES + (rival ? ' · IA ' + rival.prog : '');
      grad = 'linear-gradient(90deg,#ff7043,#d32f2f)';
      const Dx = curD(score);
      prog = fracTo(pipesDone, DUEL_PIPES, Dx);
    } else if (mode === 'pvp') {
      const goalTxt = pvpGoal > 0 ? pipesDone + '/' + pvpGoal : '∞ · ' + pipesDone + ' tubos';
      levelText =
        '🌐 ' +
        goalTxt +
        (pvpTimeLimit > 0 ? ' · ⏱ ' + Math.max(0, Math.ceil(pvpTimeLimit - runSeconds)) + 's' : '');
      grad = 'linear-gradient(90deg,#4fc3f7,#1565c0)';
      prog = pvpGoal > 0 ? fracTo(pipesDone, pvpGoal, curD(effScore())) : null;
    } else if (mode === 'zen') {
      levelText = '🧘 Zen · ' + Math.floor(totalDist / 30) + ' m';
      grad = 'linear-gradient(90deg,#69f0ae,#00bfa5)';
      prog = (Math.floor(totalDist / 30) % 100) * 1;
    } else if (mode === 'boss') {
      levelText =
        '👹 Boss · ' +
        pipesDone +
        ' tubos' +
        (bossGroup && !bossGroup.dead ? ' · ❤️ ' + bossGroup.hp : '');
      grad = 'linear-gradient(90deg,#ff7043,#d32f2f)';
      prog =
        bossGroup && !bossGroup.dead
          ? Math.max(0, Math.min(100, (bossGroup.hp / 3) * 100))
          : ((pipesDone % bossPendAt) / bossPendAt) * 100;
    } else if (mode === 'wind') {
      levelText = '💨 Viento · ' + score;
      grad = 'linear-gradient(90deg,#81d4fa,#0277bd)';
      prog = null; // barra de nivel normal
    } else if (mode === 'record') {
      levelText = '🎯 ' + runKills + ' eliminados · récord ' + Math.max(recordPrev, runKills);
      grad = 'linear-gradient(90deg,#ffd54f,#ff7043)';
      prog =
        recordPrev > 0
          ? Math.max(0, Math.min(100, (runKills / recordPrev) * 100))
          : runKills > 0
            ? 100
            : 0;
    } else if (mode === 'replay') {
      levelText = '🎬 Replay';
      grad = 'linear-gradient(90deg,#b39ddb,#7c4dff)';
      prog = 0;
    } else {
      levelText = 'Nivel ' + lvl;
    }
    setHudText('hudLevel', levelText);
    if (pf) {
      if (hudCache.pfGrad !== grad) {
        pf.style.background = grad;
        hudCache.pfGrad = grad;
      }
      const cp =
        prog === null
          ? Math.max(0, Math.min(100, ((score % LEVEL_STEP) / LEVEL_STEP) * 100))
          : Math.max(0, Math.min(100, prog));
      const w = cp + '%';
      if (hudCache.pfW !== w) {
        pf.style.width = w;
        hudCache.pfW = w;
      }
      const full = cp >= 99.5;
      if (hudCache.pfFull !== full) {
        pf.classList.toggle('full', full);
        hudCache.pfFull = full;
      }
    }
    const rvEl = document.getElementById('hudRival');
    if (rvEl) {
      if (mode === 'pvp' && pvp) {
        const o = pvpRivalData();
        rvEl.classList.remove('hidden');
        if (pvp.multi) {
          const c = pvpMultiCounts();
          rvEl.textContent =
            (pvp.kind === 'arena' ? '⚔️ Arena' : '👥 Sala') +
            ' · 🟢 ' +
            c.alive +
            '/' +
            c.total +
            ' vivos' +
            (o && o.uid && o.alive !== false ? ' · 🥇 ' + String(o.name || '').slice(0, 8) : '') +
            (pvpSelfDeath ? ' · 👁 espectador' : '');
          rvEl.style.color = pvpSelfDeath ? '#ff8a80' : '#b3e5fc';
        } else if (o && o.uid) {
          const alive = o.alive !== false;
          const tSec = Math.max(0, Number(o.time) || Number(o.deathAt) || 0);
          const detail =
            pvpGoal > 0 ? (o.pipes || 0) + '/' + pvpGoal + ' tubos' : tSec.toFixed(1) + ' s';
          rvEl.textContent =
            '🆚 ' +
            String(o.name || 'Rival').slice(0, 10) +
            (alive ? ' · 🟢 ' : ' · 💀 ') +
            detail +
            (pvpSelfDeath ? ' · 👁 espectador' : '');
          rvEl.style.color = alive ? '#b3e5fc' : '#ff8a80';
        } else {
          rvEl.textContent = '🆚 Rival · esperando';
        }
      } else {
        rvEl.classList.add('hidden');
      }
    }
    const shootBtn = document.getElementById('btnShoot');
    if (shootBtn) {
      const canShoot =
        (mode === 'record' || (mode === 'pvp' && !!pvp)) && !pvpSelfDeath && !(bird && bird.dead);
      shootBtn.classList.toggle('hidden', !canShoot);
      shootBtn.disabled = !canShoot;
    }
  }

  // Progreso fraccionado de la barra del modo (sube sin saltos entre tubo y tubo)
  function fracTo(done, total, Dx) {
    const base = (done / total) * 100;
    if (bird.dead || clearedFlag || !pipes.length) return base;
    let ahead = null;
    for (let i = 0; i < pipes.length; i++) {
      if (pipes[i].x + pipes[i].w > bird.x - bird.r) {
        ahead = pipes[i];
        break;
      }
    }
    if (!ahead) return base;
    const d = Math.max(0, ahead.x - ahead.w - (bird.x + bird.r));
    const frac = 1 - Math.min(1, d / (ahead.w + (Dx.spawnEvery || 200)));
    return ((done + Math.max(0, frac)) / total) * 100;
  }

  return {
    resize,
    loop,
    flap,
    startPlay,
    startTour,
    togglePause,
    canPause,
    setPaused,
    goMenu,
    petBird,
    setMode,
    startPvp,
    getPvp: pvpInfo,
    leavePvp: pvpCleanup,
    getState: () => state,
    isPlay: () => state === 'play',
    waitingFly: () => state === 'play' && readyTap,
    isPaused: () => paused,
    isResuming: () => resumeLeft > 0,
    getResumeLeft: () => resumeLeft,
    getMode: () => mode,
    getBirds: () => birds,
    getPipes: () =>
      pipes.map((p) => ({
        x: p.x,
        w: p.w,
        gap: p.gap,
        gapHalf: p.gapHalf,
        big: !!p.big,
        boss: !!p.boss,
        seg: p.seg || 0,
      })),
    getBoss: () =>
      bossGroup ? { hp: bossGroup.hp, left: bossGroup.left, dead: !!bossGroup.dead } : null,
    getEnemies: () => enemies,
    getCoins: () => coins.map((c) => ({ x: c.x, y: c.y, r: c.r, big: !!c.big })),
    getPowers: () => powers.map((pw) => ({ x: pw.x, y: pw.y, r: pw.r, type: pw.type })),
    getEnv: () => ({ H, W, groundH, pipesDone, D: curD(effScore()) }),
    getEffectTimers: effectTimers,
    getShields: () => SAVE.shieldCount(), // stock guardado (compatibilidad)
    getShieldState: () => ({
      run: runShields,
      stock: SAVE.shieldCount(),
      usedStock: usedStockShield,
      stockUsable: usedStockShield ? 0 : SAVE.shieldCount(),
    }),
    useBagTool,
    manualToolList,
    shoot,
    getShots: () => shots,
    getKillRecord: () => SAVE.killRecord(),
    getScore: () => score,
    startTutorial,
    getTutorial,
    endTutorial,
    getGoal: () => goalTarget,
    getSeed: () => curSeed,
    getDist: () => Math.floor(totalDist / 30),
    getW: () => W,
    getH: () => H,
    canvas,
    ctx,
    forceRestart: newRun,
    suspend,
    resumeLoop,
    updateHudTools: updateHudTools,
    // Superficie interna para pruebas automáticas (no la usa la interfaz).
    __test: {
      resize: resize,
      newRun: newRun,
      mkPipe: mkPipe,
      preSpawnPipes: preSpawnPipes,
      effectTimers: effectTimers,
      hit: hitObstacleBird,
      activate: activatePower,
      updateCoins: updateCoins,
      consumeTools: consumeTools,
      useBagTool: useBagTool,
      coins: () => coins,
      applyTool: applyToolEffect,
      coinSafe: addCoinSafe,
      spawnEnemy: spawnEnemy,
      spawnPower: spawnPower,
      spawnMega: spawnMega,
      spawnChain: spawnChain,
      spawnPipe: spawnPipe,
      getEff: () => Object.assign({}, eff),
      getEffDur: () => Object.assign({}, effDur),
      getRt: () => Object.assign({}, rt),
      getMapCfg: () => Object.assign({}, mapCfgCur),
      setT: (v) => {
        t = v;
      },
      getT: () => t,
      tickResume: updateResumeCountdown,
      getRunShields: () => runShields,
      getUsedStockShield: () => usedStockShield,
      isSpotFree: isSpotFree,
      freeY: freeY,
      pvpFinish: pvpFinish,
      pvpReport: pvpReport,
      pvpSelf: pvpSelf,
      pvpDecide: pvpDecide,
      pvpDeath: pvpDeath,
      recordEnd: recordEnd,
      shoot: shoot,
      getShots: () => shots,
      setPvp: (v) => {
        pvp = v;
      },
      pvpGoal: () => pvpGoal,
      pipes: () => pipes,
      bird: () => bird,
      getTotalDist: () => totalDist,
      pvpGhostUpdate: pvpGhostUpdate,
      pvpGhostSample: pvpGhostSample,
      pvpGhostReset: pvpGhostReset,
      drawPvpRival: drawPvpRival,
    },
  };
})();
