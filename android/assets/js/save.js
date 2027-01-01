/* Progreso persistente: monedas, XP, niveles, logros, tienda, ajustes */
window.SAVE = (function () {
  'use strict';
  const MAX_TOOL_EQUIP = 3; // herramientas equipadas a la vez

  const KEY = 'piovuelo_v1';
  const DEFAULT_PERKS = { coins: 80 };
  const GOAL_PIPES = [8, 10, 12, 15, 20, 30];
  const MATCH_LOG_MAX = 120;

  // Mapa táctico: valores por defecto y límites de la personalización.
  const RADAR_DEFAULTS = {
    on: true, // visible durante la carrera
    hidden: false, // oculto manualmente (persistente)
    minimized: false, // reducido a una pastilla
    size: 'sm', // sm | md | lg
    pos: 'br', // tl | tr | bl | br
    opacity: 0.86, // 0.25 .. 1
    style: 'tactical', // tactical | minimal | neon
    me: '#4fc3f7',
    rival: '#ff7043',
    grid: '#90caf9',
    trail: true, // estela del recorrido
    pipes: true, // marcas de tubos
    coins: false, // monedas cercanas
    compass: true, // brújula de progreso
    labels: true, // nombres/etiquetas
  };
  const RADAR_SIZES = ['sm', 'md', 'lg'];
  const RADAR_POS = ['tl', 'tr', 'bl', 'br'];
  const RADAR_STYLES = ['tactical', 'minimal', 'neon'];
  const RADAR_COLORS = ['me', 'rival', 'grid'];

  function radarDefaults() {
    return Object.assign({}, RADAR_DEFAULTS);
  }

  // Calidad gráfica inicial según el dispositivo: solo se usa para jugadores
  // nuevos (defaults()). Si no hay datos de hardware (navigator.deviceMemory /
  // hardwareConcurrency no soportados) se asume gama alta, igual que antes.
  function autoGfxTier() {
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : {};
      const mem = nav.deviceMemory;
      const cores = nav.hardwareConcurrency;
      const weak =
        (typeof mem === 'number' && mem <= 2) || (typeof cores === 'number' && cores <= 2);
      const mid =
        (typeof mem === 'number' && mem <= 4) || (typeof cores === 'number' && cores <= 4);
      if (weak) return 'low';
      if (mid) return 'medium';
      return 'high';
    } catch (e) {
      return 'high';
    }
  }
  function validColor(v, fallback) {
    return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback;
  }
  function normalizeRadar(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = radarDefaults();
    out.on = src.on !== false;
    out.hidden = src.hidden === true;
    out.minimized = src.minimized === true;
    out.size = RADAR_SIZES.indexOf(src.size) !== -1 ? src.size : RADAR_DEFAULTS.size;
    out.pos = RADAR_POS.indexOf(src.pos) !== -1 ? src.pos : RADAR_DEFAULTS.pos;
    const op = Number(src.opacity);
    out.opacity = isFinite(op)
      ? Math.max(0.25, Math.min(1, Math.round(op * 100) / 100))
      : RADAR_DEFAULTS.opacity;
    out.style = RADAR_STYLES.indexOf(src.style) !== -1 ? src.style : RADAR_DEFAULTS.style;
    RADAR_COLORS.forEach((k) => {
      out[k] = validColor(src[k], RADAR_DEFAULTS[k]);
    });
    ['trail', 'pipes', 'coins', 'compass', 'labels'].forEach((k) => {
      out[k] = src[k] !== false;
    });
    return out;
  }

  function defaults() {
    return {
      v: 1,
      coins: DEFAULT_PERKS.coins,
      coinsEarned: 0,
      parts: 0, // 🔩 piezas: material para mejoras de nivel alto
      level: 1,
      xp: 0,
      stats: {
        best: 0,
        flights: 0,
        pipes: 0,
        timePlayed: 0,
        coinsGot: 0,
        dist: 0,
        powersGot: 0,
        spent: 0,
        megaGot: 0,
        dailyClaimed: 0,
        enemiesGot: 0,
        xcGot: 0,
        toolsUsed: 0,
        toolsBought: 0,
        shared: 0,
        batsGot: 0,
        chainGot: 0,
        gemsGot: 0,
        challengePlayed: 0,
        manualUses: 0,
        upgs: 0,
        missionsDone: 0,
        toolTypes: [],
        shieldAbsorbed: 0,
        ghostPassed: 0,
        weekendRuns: 0,
        fenixUsed: 0,
        maxDistNoHit: 0,
        zeroCoinRuns: 0,
        duelWins: 0,
        windZones: 0,
        giantPassed: 0,
        replaysWatched: 0,
        seedDays: 0,
        zenBest: 0,
        bossDefeated: 0,
        partsEarned: 0,
        toolsRepaired: 0,
        mpMatches: 0,
        mpWins: 0,
        mpSurvivalBest: 0,
        mpKills: 0,
        recordBest: 0,
        recordRuns: 0,
        recordKills: 0,
        recordName: '',
      },
      best3: [],
      tuning: {
        xpBase: 70,
        xpCurve: 1.45,
        xpFlat: 40,
        xpMul: 1,
        coinMul: 1,
        rewardMul: 1,
        playBonus: 1,
      },
      items: {
        start: 0,
        magnet: 0,
        slow: 0,
        coins: 0,
        boost: 0,
        luck: 0,
        score: 0,
        sprint: 0,
        treasure: 0,
        clock: 0,
        turbo: 0,
        combo: 0,
        shield: 0,
        ghost: 0,
        frenzy: 0,
        eco: 0,
        hype: 0,
        bomb: 0,
        aura: 0,
        twin: 0,
        oasis: 0,
        doble: 0,
        runa: 0,
        titan: 0,
        fenix: 0,
        bateria: 0,
        cris: 0,
        ferro: 0,
        para: 0,
        zoom: 0,
        mirilla: 0,
        amuleto: 0,
        rescate: 0,
        ticket: 0,
        radar: 0,
        bala: 0,
        flot: 0,
        legend: 0,
        magnetx: 0,
        slowx: 0,
        coinsx: 0,
        shieldx: 0,
        ghostx: 0,
        frenzyx: 0,
        aurax: 0,
        turbox: 0,
        escudox: 0,
        saber: 0,
        tesorox: 0,
      },
      toolUp: {}, // nivel de mejora por herramienta (0..8)
      toolMode: {}, // 'auto' | 'manual' por herramienta (default auto)
      toolSeen: null, // herramientas ya consideradas para equipar solas
      toolEquip: null, // herramientas equipadas (máx. 3 tipos); null = sin migrar
      toolDur: {}, // durabilidad actual por herramienta
      dailyC: { date: '', best: 0, played: false },
      dailyH: {},
      replay: null,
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
        gfx: autoGfxTier(),
        mode: 'free',
        hc: false,
        moon: false,
        volS: 1,
        volM: 1,
        volG: 1,
        reduced: false,
        shake: true,
        lift: false,
        fps: 0,
        sens: 1,
        notif: true,
        uiAnim: true,
        confirmBuy: false,
        goalPipes: 12,
        radar: radarDefaults(),
        artStyle: 'classic', // 'classic' (vectorial) o 'pixel' (retro pixel-art HD)
        lowpower: 'auto', // modo ahorro: auto | on | off
      },
      tutorialDone: false,
      clan: { wk: '', coins: 0, claimed: '' }, // monedas de la semana para el clan
      album: { found: {}, claimed: {} }, // álbum de hallazgos (fauna, clima, corrientes, mapas, aves)
      theme: { key: '', coins: 0, claimed: [] }, // progreso de la temporada temática activa
      registrationPrompted: false, // ya se ofreció crear cuenta en el primer vuelo
      history: [], // últimas compras/mejoras/reparaciones (máx. 30)
      dailyM: { date: '', claimed: [] },
      dailyBase: {}, // progreso de 0 para las misiones diarias de hoy
      weeklyM: { week: '', claimed: [] },
      weeklyBase: {}, // progreso de 0 para las misiones semanales de esta semana
      specialM: { claimed: [] }, // misiones especiales de temporada (no rotan)
      specialBase: {}, // progreso de 0 para las misiones especiales
      passClaimed: [],
      tours: {}, // torneos jugados: { tabla: { c: cobrado, p: marca sin subir, n: intentos } }
      eventProg: {}, // progreso de las misiones de eventos (ver trackEvents)
      eventsClaimed: [], // ids de eventos del panel admin ya reclamados (evita duplicar recompensa)
      passSeason: '',
      passSeasonBaseXp: 0, // XP total al empezar la temporada (ver ensurePassSeason)
      passPremiumSeason: '', // temporada en la que se compró el Pase Prémium
      passPremiumClaimed: [],
      seasonClaimed: [],
      lastDaily: '',
      graceUsed: '',
      h2h: {},
      dailyStreak: 0,
      firstRun: true,
      // Identidad local + ranking de este dispositivo (no hay servidor)
      profile: { id: '', name: '', created: 0 },
      admin: { role: 'admin', log: [], sanctions: [], events: [] }, // panel local (no permisos de servidor)
      knownNames: [], // nombres usados en este dispositivo (evita duplicados locales)
      players: [], // registro agregado para la tabla de récords local
      runs: [], // historial reciente de vuelos (máx. RUN_HISTORY)
      matchLog: [], // récords completos por modo (máx. MATCH_LOG_MAX)
      shields: 0, // inventario persistente de escudos (no se reinicia por partida)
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
        decorOwned: [
          'bg-cielo',
          'fl-pasto',
          'po-estrella',
          'rug-nada',
          'pl-nada',
          'li-nada',
          'pr-nada',
        ],
        eggs: [],
      },
    };
  }

  let data = null;
  let saveError = false; // último guardado falló (cuota/permisos)
  let loadError = false; // no se pudo leer localStorage

  const RUN_HISTORY = 30; // vuelos recientes que se conservan para la tabla
  const NAME_MIN = 2;
  const NAME_MAX = 16;
  // Letras (con acentos), números, espacio, punto, guion y guion bajo.
  const NAME_ILLEGAL = /[^0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñÀ-ÖØ-öø-ÿ _.\-]/g;
  const NAME_A = [
    'Jugador',
    'Pio',
    'Fenix',
    'Halcon',
    'Cometa',
    'Tornado',
    'Estrella',
    'Rayo',
    'Cielo',
    'Nube',
    'Aurora',
    'Bravo',
    'Veloz',
    'Titan',
    'Mirlo',
    'Colibri',
    'Zafiro',
    'Rubi',
    'Leon',
    'Luna',
  ];
  const NAME_B = [
    'Fenix',
    'Veloz',
    'Alado',
    'Celeste',
    'Dorado',
    'Fuego',
    'Hielo',
    'Viento',
    'Solar',
    'Lunar',
    'Turbo',
    'Nube',
    'Relampago',
    'Aventura',
    'Campeon',
    'Pajaro',
    'Pluma',
    'Ala',
    'Vuelo',
    'Cometa',
  ];

  function num(v) {
    return typeof v === 'number' && isFinite(v) ? v : 0;
  }

  function newId() {
    return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  // Limpia un nombre: quita caracteres no permitidos, colapsa espacios y recorta.
  function cleanName(v) {
    if (typeof v !== 'string') return '';
    let s = v.replace(NAME_ILLEGAL, '').replace(/\s+/g, ' ').trim();
    if (s.length > NAME_MAX) s = s.slice(0, NAME_MAX).trim();
    return s;
  }

  function nameTaken(nm) {
    if (!nm) return false;
    const low = nm.toLowerCase();
    if (data.profile && data.profile.name && data.profile.name.toLowerCase() === low) return false;
    return (data.knownNames || []).some((n) => typeof n === 'string' && n.toLowerCase() === low);
  }

  // Nombre aleatorio único del tipo JugadorFenix482 (no reserva el nombre).
  function randomName() {
    for (let i = 0; i < 60; i++) {
      const a = NAME_A[Math.floor(Math.random() * NAME_A.length)];
      const b = NAME_B[Math.floor(Math.random() * NAME_B.length)];
      const n = a + b + (100 + Math.floor(Math.random() * 900));
      if (n.length >= NAME_MIN && n.length <= NAME_MAX && !nameTaken(n)) return n;
    }
    return 'Jugador' + Date.now().toString(36).slice(-5).toUpperCase();
  }

  // Completa/valida identidad, ranking e inventario de escudos (migración incluida).
  function ensureIdentity() {
    if (!data.profile || typeof data.profile !== 'object' || Array.isArray(data.profile)) {
      data.profile = { id: '', name: '', created: 0 };
    }
    if (typeof data.profile.id !== 'string' || !data.profile.id) data.profile.id = newId();
    if (num(data.profile.created) <= 0) data.profile.created = Date.now();
    if (!Array.isArray(data.knownNames)) data.knownNames = [];
    data.knownNames = data.knownNames
      .filter((n) => typeof n === 'string' && n.trim().length)
      .map((n) => cleanName(n))
      .filter((n) => n.length >= NAME_MIN && n.length <= NAME_MAX)
      .slice(-600);
    const nm = cleanName(data.profile.name);
    data.profile.name = nm || randomName();
    if (!data.knownNames.some((n) => n.toLowerCase() === data.profile.name.toLowerCase())) {
      data.knownNames.push(data.profile.name);
    }
    if (!Array.isArray(data.players)) data.players = [];
    data.players = data.players.filter(
      (p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id,
    );
    data.players.forEach((p) => {
      p.name = cleanName(p.name) || 'Jugador';
      p.best = Math.max(0, Math.floor(num(p.best)));
      p.last = Math.max(0, Math.floor(num(p.last)));
      p.games = Math.max(0, Math.floor(num(p.games)));
      p.bestDate = Math.max(0, num(p.bestDate));
      p.lastDate = Math.max(0, num(p.lastDate));
    });
    let me = data.players.find((p) => p.id === data.profile.id);
    if (!me) {
      me = {
        id: data.profile.id,
        name: data.profile.name,
        best: 0,
        last: 0,
        games: 0,
        bestDate: 0,
        lastDate: 0,
      };
      // conserva el récord histórico de saves antiguos aunque no haya historial
      if (num(data.stats.best) > 0) {
        me.best = Math.floor(num(data.stats.best));
        me.bestDate = 0;
      }
      data.players.push(me);
    }
    me.name = data.profile.name;
    me.best = Math.max(me.best, Math.max(0, Math.floor(num(data.stats.best))));
    if (!Array.isArray(data.runs)) data.runs = [];
    data.runs = data.runs
      .filter((r) => r && typeof r === 'object' && typeof r.score === 'number' && isFinite(r.score))
      .slice(0, RUN_HISTORY);
    data.runs.forEach((r) => {
      r.score = Math.max(0, Math.floor(r.score));
      r.pipes = Math.max(0, Math.floor(num(r.pipes)));
      r.coins = Math.max(0, Math.floor(num(r.coins)));
      r.dist = Math.max(0, Math.floor(num(r.dist)));
      r.date = Math.max(0, num(r.date));
      r.mode = typeof r.mode === 'string' ? r.mode : 'free';
    });
    if (!Array.isArray(data.matchLog)) data.matchLog = [];
    data.matchLog = data.matchLog
      .filter((m) => m && typeof m === 'object' && typeof m.score === 'number' && isFinite(m.score))
      .slice(0, MATCH_LOG_MAX)
      .map((m) => normalizeMatch(m));
    if (typeof data.shields !== 'number' || !isFinite(data.shields)) data.shields = 0;
    data.shields = Math.max(0, Math.floor(data.shields));
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (e) {
          // save corrupto: se respalda y se parte de cero (no se pierde silenciosamente)
          try {
            localStorage.setItem(KEY + '_bak', raw);
          } catch (e2) {}
          data = defaults();
          ensureIdentity();
          ensurePassSeason();
          return true;
        }
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          try {
            localStorage.setItem(KEY + '_bak', raw);
          } catch (e2) {}
          data = defaults();
          ensureIdentity();
          ensurePassSeason();
          return true;
        }
        data = Object.assign(defaults(), parsed);
        // los stats se fusionan en profundidad: si el save viejo no traía los
        // contadores más antiguos (best/flights/pipes/timePlayed/coinsGot) no se quedan indefinidos
        data.stats = Object.assign(
          {},
          defaults().stats,
          parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : {},
        );
        // bases de progreso de misiones (migración)
        if (!data.dailyBase || typeof data.dailyBase !== 'object') data.dailyBase = {};
        if (!data.weeklyBase || typeof data.weeklyBase !== 'object') data.weeklyBase = {};
        // misiones especiales + ajustes de economía (tuning del panel admin)
        if (!data.specialM || typeof data.specialM !== 'object') data.specialM = { claimed: [] };
        if (!Array.isArray(data.specialM.claimed)) data.specialM.claimed = [];
        if (!data.specialBase || typeof data.specialBase !== 'object') data.specialBase = {};
        if (!Array.isArray(data.eventsClaimed)) data.eventsClaimed = [];
        if (!data.tours || typeof data.tours !== 'object' || Array.isArray(data.tours)) data.tours = {};
        if (!data.eventProg || typeof data.eventProg !== 'object' || Array.isArray(data.eventProg)) data.eventProg = {};
        if (data.set && !data.set.artStyle) data.set.artStyle = 'classic';
        // Panel de administración local: rol, auditoría, sanciones y eventos.
        if (!data.admin || typeof data.admin !== 'object')
          data.admin = { role: 'admin', log: [], sanctions: [], events: [] };
        if (['admin', 'moderador', 'soporte'].indexOf(data.admin.role) === -1)
          data.admin.role = 'admin';
        if (!Array.isArray(data.admin.log)) data.admin.log = [];
        if (!Array.isArray(data.admin.sanctions)) data.admin.sanctions = [];
        if (!Array.isArray(data.admin.events)) data.admin.events = [];
        data.tuning = sanitizeTuning(data.tuning);
        // asegurar listas mínimas
        if (!data.skinsOwned) data.skinsOwned = [{ id: 'classic' }];
        if (!data.fxOwned) data.fxOwned = [{ id: 'fx-none' }];
        if (!data.mapsOwned) data.mapsOwned = [{ id: 'day' }];
        if (!data.hatsOwned) data.hatsOwned = [];
        if (!data.stats) data.stats = defaults().stats;
        // números globales siempre válidos (nunca NaN/negativos)
        if (typeof data.level !== 'number' || data.level < 1) data.level = 1;
        if (typeof data.xp !== 'number' || data.xp < 0) data.xp = 0;
        if (typeof data.coins !== 'number' || data.coins < 0) data.coins = 0;
        if (typeof data.coinsEarned !== 'number' || data.coinsEarned < 0) data.coinsEarned = 0;
        if (typeof data.maxCombo !== 'number' || data.maxCombo < 0) data.maxCombo = 0;
        if (typeof data.stats.best !== 'number' || data.stats.best < 0) data.stats.best = 0;
        if (typeof data.stats.flights !== 'number' || data.stats.flights < 0)
          data.stats.flights = 0;
        if (typeof data.stats.pipes !== 'number' || data.stats.pipes < 0) data.stats.pipes = 0;
        if (typeof data.stats.timePlayed !== 'number' || data.stats.timePlayed < 0)
          data.stats.timePlayed = 0;
        if (typeof data.stats.coinsGot !== 'number' || data.stats.coinsGot < 0)
          data.stats.coinsGot = 0;
        if (typeof data.stats.dist !== 'number') data.stats.dist = 0;
        if (typeof data.stats.powersGot !== 'number') data.stats.powersGot = 0;
        if (typeof data.stats.spent !== 'number') data.stats.spent = 0;
        if (typeof data.stats.megaGot !== 'number') data.stats.megaGot = 0;
        if (typeof data.stats.dailyClaimed !== 'number') data.stats.dailyClaimed = 0;
        if (typeof data.stats.enemiesGot !== 'number') data.stats.enemiesGot = 0;
        if (typeof data.stats.xcGot !== 'number') data.stats.xcGot = 0;
        if (typeof data.stats.toolsUsed !== 'number') data.stats.toolsUsed = 0;
        if (typeof data.stats.toolsBought !== 'number') data.stats.toolsBought = 0;
        if (typeof data.stats.shared !== 'number') data.stats.shared = 0;
        if (typeof data.stats.batsGot !== 'number') data.stats.batsGot = 0;
        if (typeof data.stats.chainGot !== 'number') data.stats.chainGot = 0;
        if (typeof data.stats.gemsGot !== 'number') data.stats.gemsGot = 0;
        if (typeof data.stats.challengePlayed !== 'number') data.stats.challengePlayed = 0;
        if (typeof data.stats.manualUses !== 'number') data.stats.manualUses = 0;
        if (typeof data.stats.upgs !== 'number') data.stats.upgs = 0;
        if (typeof data.stats.missionsDone !== 'number') data.stats.missionsDone = 0;
        if (typeof data.stats.shieldAbsorbed !== 'number') data.stats.shieldAbsorbed = 0;
        if (typeof data.stats.ghostPassed !== 'number') data.stats.ghostPassed = 0;
        if (typeof data.stats.weekendRuns !== 'number') data.stats.weekendRuns = 0;
        if (typeof data.stats.fenixUsed !== 'number') data.stats.fenixUsed = 0;
        if (typeof data.stats.maxDistNoHit !== 'number') data.stats.maxDistNoHit = 0;
        if (typeof data.stats.zeroCoinRuns !== 'number') data.stats.zeroCoinRuns = 0;
        if (typeof data.stats.duelWins !== 'number') data.stats.duelWins = 0;
        if (typeof data.stats.windZones !== 'number') data.stats.windZones = 0;
        if (typeof data.stats.giantPassed !== 'number') data.stats.giantPassed = 0;
        if (typeof data.stats.replaysWatched !== 'number') data.stats.replaysWatched = 0;
        if (typeof data.stats.seedDays !== 'number') data.stats.seedDays = 0;
        if (typeof data.stats.mpMatches !== 'number') data.stats.mpMatches = 0;
        if (typeof data.stats.mpWins !== 'number') data.stats.mpWins = 0;
        if (typeof data.stats.mpSurvivalBest !== 'number') data.stats.mpSurvivalBest = 0;
        if (typeof data.stats.mpKills !== 'number') data.stats.mpKills = 0;
        if (typeof data.stats.recordBest !== 'number') data.stats.recordBest = 0;
        if (typeof data.stats.recordRuns !== 'number') data.stats.recordRuns = 0;
        if (typeof data.stats.recordKills !== 'number') data.stats.recordKills = 0;
        if (typeof data.stats.recordName !== 'string') data.stats.recordName = '';
        if (!Array.isArray(data.stats.toolTypes)) data.stats.toolTypes = [];
        if (typeof data.parts !== 'number' || !isFinite(data.parts) || data.parts < 0)
          data.parts = 0;
        data.parts = Math.floor(data.parts);
        if (typeof data.stats.partsEarned !== 'number' || data.stats.partsEarned < 0)
          data.stats.partsEarned = 0;
        if (typeof data.stats.toolsRepaired !== 'number' || data.stats.toolsRepaired < 0)
          data.stats.toolsRepaired = 0;
        if (typeof data.toolUp !== 'object' || !data.toolUp) data.toolUp = {};
        if (typeof data.toolMode !== 'object' || !data.toolMode) data.toolMode = {};
        // Equipadas: máximo 3 tipos distintos. Partidas antiguas: se equipan las 3 primeras que tenga.
        if (!Array.isArray(data.toolEquip)) {
          data.toolEquip = [];
          DAT.TOOLS.forEach((t) => {
            if (data.toolEquip.length < MAX_TOOL_EQUIP && (data.items[t.key] || 0) > 0)
              data.toolEquip.push(t.key);
          });
        }
        if (!Array.isArray(data.toolSeen)) {
          data.toolSeen = [];
          DAT.TOOLS.forEach((t) => {
            if ((data.items[t.key] || 0) > 0) data.toolSeen.push(t.key);
          });
        }
        data.toolEquip = data.toolEquip
          .filter((k, i, a) => a.indexOf(k) === i && DAT.TOOLS.some((t) => t.key === k))
          .slice(0, MAX_TOOL_EQUIP);
        if (typeof data.toolDur !== 'object' || !data.toolDur) data.toolDur = {};
        // valida niveles y durabilidad; las herramientas nuevas arrancan al máximo
        DAT.TOOLS.forEach((t) => {
          let lv = data.toolUp[t.key];
          data.toolUp[t.key] =
            typeof lv === 'number' && isFinite(lv)
              ? Math.max(0, Math.min(DAT.TOOL_MAX_LEVEL, Math.floor(lv)))
              : 0;
          const max = DAT.toolMaxDur(t.key, data.toolUp[t.key]);
          let cur = data.toolDur[t.key];
          data.toolDur[t.key] =
            typeof cur === 'number' && isFinite(cur) ? Math.max(0, Math.min(max, cur)) : max;
        });
        // inventario: sin duplicados ni elementos desconocidos
        const dedupe = (list, source, allowGold) => {
          const seen = {};
          return (Array.isArray(list) ? list : [])
            .filter((e) => {
              const id = e && e.id;
              if (!id || seen[id]) return false;
              const known =
                source.some((x) => x.id === id) ||
                (allowGold &&
                  id.length > 5 &&
                  id.slice(-5) === '-gold' &&
                  source.some((x) => x.id === id.slice(0, -5)));
              if (!known) return false;
              seen[id] = true;
              return true;
            })
            .map((e) => Object.assign({}, e, { id: e.id }));
        };
        data.skinsOwned = dedupe(data.skinsOwned, DAT.SKINS, true);
        data.hatsOwned = dedupe(data.hatsOwned, DAT.HATS);
        data.fxOwned = dedupe(data.fxOwned, DAT.EFFECTS);
        data.mapsOwned = dedupe(data.mapsOwned, DAT.MAPS);
        if (!owns(data.skinsOwned, 'classic')) data.skinsOwned.unshift({ id: 'classic' });
        if (!owns(data.fxOwned, 'fx-none')) data.fxOwned.unshift({ id: 'fx-none' });
        if (!owns(data.mapsOwned, 'day')) data.mapsOwned.unshift({ id: 'day' });
        if (!owns(data.skinsOwned, data.skin)) data.skin = 'classic';
        if (data.hat && !owns(data.hatsOwned, data.hat)) data.hat = null;
        if (!owns(data.fxOwned, data.fx)) data.fx = 'fx-none';
        if (!owns(data.mapsOwned, data.map)) data.map = 'day';
        if (!Array.isArray(data.history)) data.history = [];
        data.history = data.history
          .filter((h) => h && typeof h === 'object' && typeof h.k === 'string')
          .slice(0, 30);
        data.tutorialDone = data.tutorialDone === true;
        if (!data.theme || typeof data.theme !== 'object') data.theme = { key: '', coins: 0, claimed: [] };
        data.theme.key = String(data.theme.key || '');
        data.theme.coins = Math.max(0, Math.floor(num(data.theme.coins)));
        if (!Array.isArray(data.theme.claimed)) data.theme.claimed = [];
        if (!data.clan || typeof data.clan !== 'object') data.clan = { wk: '', coins: 0, claimed: '' };
        data.clan.wk = String(data.clan.wk || '').slice(0, 10);
        data.clan.coins = Math.max(0, Math.min(1000000, Math.floor(num(data.clan.coins))));
        data.clan.claimed = String(data.clan.claimed || '').slice(0, 10);
        if (!data.album || typeof data.album !== 'object' || Array.isArray(data.album)) data.album = { found: {}, claimed: {} };
        ['found', 'claimed'].forEach((k) => {
          const src = data.album[k];
          const out = {};
          if (src && typeof src === 'object' && !Array.isArray(src)) {
            Object.keys(src)
              .slice(0, 300)
              .forEach((id) => {
                if (/^[a-z]_?[A-Za-z0-9_]{1,40}$/.test(id) || /^[a-z]+:\d{1,3}$/.test(id)) out[id] = Math.floor(num(src[id])) || 1;
              });
          }
          data.album[k] = out;
        });
        data.registrationPrompted = data.registrationPrompted === true;
        if (!Array.isArray(data.history)) data.history = [];
        if (!data.dailyC || typeof data.dailyC !== 'object')
          data.dailyC = { date: '', best: 0, played: false };
        if (!data.dailyH || typeof data.dailyH !== 'object') data.dailyH = {};
        if (data.replay === undefined) data.replay = null;
        if (typeof data.dailyC.best !== 'number') data.dailyC.best = 0;
        if (typeof data.dailyC.date !== 'string') data.dailyC.date = '';
        if (data.dailyC.played === undefined) data.dailyC.played = false;
        if (!data.items || typeof data.items !== 'object') data.items = {};
        Object.keys(defaults().items).forEach((k) => {
          if (typeof data.items[k] !== 'number' || data.items[k] < 0) data.items[k] = 0;
        });
        if (!Array.isArray(data.best3)) data.best3 = [];
        data.best3 = data.best3.filter((e) => e && typeof e.s === 'number').slice(0, 3);
        if (typeof data.lastDaily !== 'string') data.lastDaily = '';
        if (typeof data.graceUsed !== 'string') data.graceUsed = '';
        if (!data.h2h || typeof data.h2h !== 'object' || Array.isArray(data.h2h)) data.h2h = {};
        if (typeof data.dailyStreak !== 'number') data.dailyStreak = 0;
        if (!data.set) data.set = defaults().set;
        [
          'sfx',
          'music',
          'vib',
          'diff',
          'gfx',
          'mode',
          'hc',
          'moon',
          'volS',
          'volM',
          'volG',
          'reduced',
          'shake',
          'lift',
          'fps',
          'sens',
          'notif',
          'uiAnim',
          'confirmBuy',
          'goalPipes',
          'radar',
          'lowpower',
        ].forEach((k) => {
          if (data.set[k] === undefined) data.set[k] = defaults().set[k];
        });
        // sanea ajustes numéricos/booleanos (saves antiguos o manipulados)
        data.set.volS = Math.max(0, Math.min(1, num(data.set.volS) || 0));
        data.set.volM = Math.max(0, Math.min(1, num(data.set.volM) || 0));
        data.set.volG = Math.max(
          0,
          Math.min(1, isFinite(num(data.set.volG)) ? num(data.set.volG) : 1),
        );
        data.set.sens = Math.max(0.5, Math.min(1.5, num(data.set.sens) || 1));
        data.set.fps = [0, 30, 60, 120].indexOf(num(data.set.fps)) !== -1 ? num(data.set.fps) : 0;
        [
          'sfx',
          'music',
          'vib',
          'hc',
          'moon',
          'reduced',
          'shake',
          'lift',
          'notif',
          'uiAnim',
          'confirmBuy',
        ].forEach((k) => {
          data.set[k] = data.set[k] !== false;
        });
        if (['free', 'zen', 'boss', 'wind', 'goal'].indexOf(data.set.mode) === -1)
          data.set.mode = 'free'; // migración: solo modos continuos se guardan
        data.set.radar = normalizeRadar(data.set.radar);
        const gp = Math.floor(num(data.set.goalPipes));
        data.set.goalPipes = GOAL_PIPES.indexOf(gp) !== -1 ? gp : 12;
        if (!data.dailyM || typeof data.dailyM !== 'object')
          data.dailyM = { date: '', claimed: [] };
        if (typeof data.dailyM.date !== 'string') data.dailyM.date = '';
        if (!Array.isArray(data.dailyM.claimed)) data.dailyM.claimed = [];
        if (!data.weeklyM || typeof data.weeklyM !== 'object')
          data.weeklyM = { week: '', claimed: [] };
        if (typeof data.weeklyM.week !== 'string') data.weeklyM.week = '';
        if (!Array.isArray(data.weeklyM.claimed)) data.weeklyM.claimed = [];
        // Las misiones añadidas después arrancan con su base actual: no regalan
        // progreso de días anteriores ni se pueden reclamar al instante.
        DAT.MISSIONS.forEach((m) => {
          const store = m.weekly ? data.weeklyBase : data.dailyBase;
          if (store && typeof store[m.id] !== 'number') store[m.id] = m.metric(SAVE) || 0;
        });
        if (!Array.isArray(data.passClaimed)) data.passClaimed = [];
        if (typeof data.passSeasonBaseXp !== 'number') data.passSeasonBaseXp = 0;
        if (typeof data.passSeason !== 'string') data.passSeason = '';
        if (typeof data.passPremiumSeason !== 'string') data.passPremiumSeason = '';
        if (!Array.isArray(data.passPremiumClaimed)) data.passPremiumClaimed = [];
        if (!Array.isArray(data.seasonClaimed)) data.seasonClaimed = [];
        if (!data.achieved) data.achieved = [];
        if (!data.nest || typeof data.nest !== 'object') data.nest = defaults().nest;
        else {
          if (!data.nest.decor || typeof data.nest.decor !== 'object')
            data.nest.decor = defaults().nest.decor;
          else {
            ['bg', 'floor', 'poster', 'rug', 'plant', 'light', 'prop'].forEach((cat) => {
              if (!data.nest.decor[cat] || DAT.getDecor(data.nest.decor[cat]).cat !== cat)
                data.nest.decor[cat] = defaults().nest.decor[cat];
            });
          }
          if (!Array.isArray(data.nest.decorOwned)) data.nest.decorOwned = [];
          defaults().nest.decorOwned.forEach((id) => {
            if (!owns(data.nest.decorOwned, id)) data.nest.decorOwned.push(id);
          });
          if (!Array.isArray(data.nest.eggs)) data.nest.eggs = [];
          data.nest.eggs = data.nest.eggs.filter((e) => e && typeof e.start === 'number' && e.dur);
        }
        ensureIdentity(); // perfil, ranking local y escudos (migración)
        ensurePassSeason(); // rota el Pase si cambió la temporada real
        return false;
      }
    } catch (e) {
      loadError = true;
    }
    data = defaults();
    ensureIdentity();
    ensurePassSeason();
    return true; // primera vez
  }

  function save() {
    // Si había un guardado diferido pendiente (ver scheduleSave), esta
    // escritura ya lo cubre: cancela el temporizador para no repetirla.
    if (saveFlushTimer) {
      clearTimeout(saveFlushTimer);
      saveFlushTimer = null;
    }
    saveDirty = false;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      saveError = false;
      // Aviso interno: la capa de nube lo usa para subir el progreso completo
      // (con un pequeño retardo) cuando la cuenta está vinculada.
      try {
        if (
          typeof window !== 'undefined' &&
          window.dispatchEvent &&
          typeof CustomEvent === 'function'
        ) {
          window.dispatchEvent(new CustomEvent('piovuelo:saved'));
        }
      } catch (e2) {}
      return true;
    } catch (e) {
      if (!saveError) {
        // avisa una sola vez por fallo (la UI muestra un toast discreto)
        saveError = true;
        try {
          if (
            typeof window !== 'undefined' &&
            window.dispatchEvent &&
            typeof CustomEvent === 'function'
          ) {
            window.dispatchEvent(new CustomEvent('piovuelo:saveerror'));
          }
        } catch (e2) {}
      }
      return false;
    }
  }
  function lastSaveError() {
    return saveError;
  }
  function lastLoadError() {
    return loadError;
  }

  /* Guardado "diferido": picar monedas/piezas en racha (imán, combos) podía
     disparar un JSON.stringify + localStorage.setItem del save completo en
     CADA moneda, muchas veces por segundo. `data` ya queda actualizado al
     instante (todo lo que lee SAVE.get() lo ve de inmediato); lo único que
     se retrasa un poco es la escritura a disco, agrupando varias monedas
     seguidas en un solo guardado. Si la pestaña se oculta o cierra con un
     guardado pendiente, se vuelca enseguida para no perder nada. */
  let saveFlushTimer = null;
  let saveDirty = false;
  function scheduleSave() {
    saveDirty = true;
    if (saveFlushTimer) return;
    saveFlushTimer = setTimeout(() => {
      saveFlushTimer = null;
      if (saveDirty) {
        saveDirty = false;
        save();
      }
    }, 400);
  }
  function flushPendingSave() {
    if (saveFlushTimer) {
      clearTimeout(saveFlushTimer);
      saveFlushTimer = null;
    }
    if (saveDirty) {
      saveDirty = false;
      save();
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushPendingSave();
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('beforeunload', flushPendingSave);
  }

  function owns(list, id) {
    return list.some((i) => i === id || (i && i.id === id));
  }

  /* --- Monedas --- */
  function addCoins(n) {
    n = Math.floor(num(n));
    if (n <= 0) return 0; // nunca resta ni admite valores inválidos
    data.coins = Math.max(0, data.coins + n);
    data.coinsEarned = Math.max(0, data.coinsEarned + n);
    scheduleSave();
    return n;
  }
  function spendCoins(n) {
    n = Math.floor(num(n));
    if (!(n > 0)) return false;
    if (data.coins < n) return false; // nunca deja el saldo negativo
    data.coins -= n;
    save();
    return true;
  }
  function partsCount() {
    return Math.max(0, Math.floor(num(data.parts)));
  }
  function addParts(n) {
    n = Math.floor(num(n));
    if (n <= 0) return partsCount();
    data.parts = partsCount() + n;
    data.stats.partsEarned = Math.max(0, Math.floor(num(data.stats.partsEarned))) + n;
    scheduleSave();
    return data.parts;
  }
  function spendParts(n) {
    n = Math.floor(num(n));
    if (!(n > 0)) return false;
    if (partsCount() < n) return false;
    data.parts = partsCount() - n;
    save();
    return true;
  }

  /* --- XP / nivel --- */
  let remoteTuning = null;
  // Mantenimiento por sistema (v3.16.0): fijado por main.js cada vez que
  // llega config nueva del panel (al arrancar y en tiempo real). No se
  // guarda en el save del jugador: es puramente una bandera de sesión, como
  // eventBoostMult más abajo.
  let maintenanceShop = false;
  let maintenanceMaps = false;
  let maintenanceCustomMsg = '';
  // Prob. (0-100) de dorado en la Caja Sorpresa; 5 es el valor histórico
  // del juego y también el valor por defecto si nunca llega config remota.
  let goldenChancePct = 5;
  function applyRemoteConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return getTuning();
    const xpBefore = data ? totalXp() : 0;
    // pickNum conserva un 0 explícito (a diferencia de `Number(x) || def`,
    // que lo confundiría con "no vino nada" y pondría el valor por defecto).
    const pickNum = (v, def) => (Number.isFinite(Number(v)) ? Number(v) : def);
    remoteTuning = {
      coinMul: Math.max(0.1, Math.min(10, pickNum(cfg.coinMul, 1))),
      xpMul: Math.max(0.1, Math.min(10, pickNum(cfg.xpMul, 1))),
      rewardMul: Math.max(0.1, Math.min(10, pickNum(cfg.rewardMul, 1))),
      shopBase: Math.max(1, Math.min(100000, pickNum(cfg.shopBase, 100))),
      // Curva de XP y bono por jugar (ver xpFor/addXp más abajo): antes solo
      // se podían tocar desde código; ahora el panel también los controla.
      xpBase: Math.max(1, Math.min(1000, pickNum(cfg.xpBase, 70))),
      xpCurve: Math.max(1, Math.min(3, pickNum(cfg.xpCurve, 1.45))),
      xpFlat: Math.max(0, Math.min(1000, pickNum(cfg.xpFlat, 40))),
      playBonus: Math.max(0, Math.min(10, pickNum(cfg.playBonus, 1))),
    };
    maintenanceShop = cfg.maintenanceShop === true;
    maintenanceMaps = cfg.maintenanceMaps === true;
    maintenanceCustomMsg =
      typeof cfg.maintenanceMsg === 'string' ? cfg.maintenanceMsg.slice(0, 140) : '';
    goldenChancePct = Number.isFinite(Number(cfg.goldenChance))
      ? Math.max(0, Math.min(100, Number(cfg.goldenChance)))
      : 5;
    if (window.DAT && typeof DAT.applyShopBase === 'function')
      DAT.applyShopBase(remoteTuning.shopBase);
    // La curva de niveles se recuerda para jugar igual sin conexión, y la base
    // del pase se corrige para que un cambio de curva no regale ni quite niveles.
    if (data) {
      const t = remoteTuning;
      const had = data.tuning || {};
      if (had.xpBase !== t.xpBase || had.xpCurve !== t.xpCurve || had.xpFlat !== t.xpFlat) {
        data.tuning = sanitizeTuning(
          Object.assign({}, had, { xpBase: t.xpBase, xpCurve: t.xpCurve, xpFlat: t.xpFlat }),
        );
        data.passSeasonBaseXp = num(data.passSeasonBaseXp) + totalXp() - xpBefore;
        save();
      }
    }
    return Object.assign({}, getTuning(), remoteTuning);
  }
  function goldenChance() {
    return goldenChancePct;
  }
  function isShopMaintenance() {
    return maintenanceShop;
  }
  function isMapMaintenance() {
    return maintenanceMaps;
  }
  function maintMsg(fallback) {
    return maintenanceCustomMsg || fallback;
  }
  // Multiplicador temporal de monedas publicado por un evento activo del panel
  // (adminEvents.mult). 1 = sin cambio. Se combina con el coinMul normal.
  let eventBoostMult = 1;
  let eventBoostXp = 1;
  function setEventBoost(mult, xpMult) {
    const fix = (v) => (Number.isFinite(Number(v)) ? Math.max(1, Math.min(5, Number(v))) : 1);
    eventBoostMult = fix(mult);
    eventBoostXp = fix(xpMult);
  }
  function getEventBoost() {
    return eventBoostMult;
  }
  function tuning() {
    const base = (data && data.tuning) || {};
    const t = remoteTuning ? Object.assign({}, base, remoteTuning) : base;
    if (eventBoostMult > 1 || eventBoostXp > 1) {
      return Object.assign({}, t, {
        coinMul: (num(t.coinMul) > 0 ? num(t.coinMul) : 1) * eventBoostMult,
        xpMul: (num(t.xpMul) > 0 ? num(t.xpMul) : 1) * eventBoostXp,
      });
    }
    return t;
  }
  function xpFor(level) {
    // Curva más exigente (v3.5.0) y ajustable desde el panel de administración.
    const t = tuning();
    const base = num(t.xpBase) > 0 ? num(t.xpBase) : 70;
    const curve = num(t.xpCurve) > 0 ? num(t.xpCurve) : 1.45;
    const flat = num(t.xpFlat) >= 0 ? num(t.xpFlat) : 40;
    return Math.max(1, Math.floor(base * Math.pow(Math.max(1, level), curve) + flat));
  }

  // Recompensa determinista por subir de nivel (monedas + piezas + objeto).
  function levelReward(level) {
    const lv = Math.max(1, Math.floor(num(level)));
    const out = { coins: 60 + lv * 12 };
    if (lv % 3 === 0) out.parts = 1 + Math.floor(lv / 15);
    if (lv % 5 === 0) {
      const pool = ['magnet', 'shield', 'luck', 'boost', 'ghost', 'turbo', 'combo', 'fenix'];
      out.item = pool[Math.floor(lv / 5) % pool.length];
      out.n = 1 + (lv >= 25 ? 1 : 0);
    }
    return out;
  }

  let lastLevelRewards = []; // detalle del último addXp (para avisos/tests)
  function lastLevelUps() {
    return lastLevelRewards.slice();
  }

  function sanitizeTuning(src) {
    const t = src && typeof src === 'object' ? src : {};
    const pick = (v, def) => (typeof v === 'number' && isFinite(v) ? v : def);
    return {
      xpBase: Math.max(1, Math.min(1000, pick(t.xpBase, 70))),
      xpCurve: Math.max(1, Math.min(3, pick(t.xpCurve, 1.45))),
      xpFlat: Math.max(0, Math.min(1000, pick(t.xpFlat, 40))),
      xpMul: Math.max(0.1, Math.min(10, pick(t.xpMul, 1))),
      coinMul: Math.max(0.1, Math.min(10, pick(t.coinMul, 1))),
      rewardMul: Math.max(0.1, Math.min(10, pick(t.rewardMul, 1))),
      playBonus: Math.max(0, Math.min(10, pick(t.playBonus, 1))),
    };
  }
  // Devuelve la configuración efectiva: la local del dispositivo con los
  // multiplicadores publicados por el panel de administración encima.
  function getTuning() {
    const base = sanitizeTuning(data.tuning);
    return remoteTuning ? Object.assign({}, base, remoteTuning) : base;
  }
  function setTuning(patch) {
    data.tuning = sanitizeTuning(Object.assign({}, data.tuning, patch || {}));
    save();
    return getTuning();
  }

  function isWeekend() {
    const d = new Date().getDay();
    return d === 0 || d === 6;
  }

  // XP efectiva (con tuning y bonus de fin de semana) sin aplicarla todavía.
  // Sirve para mostrar en pantalla exactamente lo que se va a conceder.
  function xpAmount(n) {
    if (!(n > 0)) return 0;
    let out = n * (num(tuning().xpMul) > 0 ? num(tuning().xpMul) : 1);
    if (isWeekend()) out *= 1.5;
    return Math.max(1, Math.round(out));
  }

  function addXp(n) {
    if (!(n > 0)) return 0; // nunca XP negativa
    data.xp += xpAmount(n);
    const ups = levelUps();
    save();
    return ups; // niveles subidos
  }
  // Convierte la XP acumulada en niveles, con su recompensa por cada uno.
  function levelUps() {
    lastLevelRewards = [];
    let ups = 0;
    while (data.xp >= xpFor(data.level)) {
      data.xp -= xpFor(data.level);
      data.level += 1;
      ups++;
      const rew = levelReward(data.level);
      addCoins(rew.coins);
      if (rew.parts) addParts(rew.parts);
      if (rew.item) data.items[rew.item] = (data.items[rew.item] || 0) + (rew.n || 1);
      lastLevelRewards.push(Object.assign({ level: data.level }, rew));
    }
    return ups;
  }

  /* --- Cambios enviados desde el panel de administración ---------------
   * Cada operación es { id, d: [[tipo, ruta, valor], …] } y se aplica una sola
   * vez: '+' suma a un número, '=' fija un valor, 'a'/'r' añade o quita
   * elementos de una lista y 'x' borra una clave. */
  const PANEL_DONE_MAX = 200;
  const keyOf = (e) => (e && typeof e === 'object' ? 'i:' + e.id : 'v:' + e);
  function applyPanelOps(ops) {
    if (!data || !Array.isArray(ops)) return 0;
    if (!Array.isArray(data.panelDone)) data.panelDone = [];
    const xpBefore = num(data.xp);
    let count = 0;
    ops.forEach((op) => {
      if (!op || !op.id || !Array.isArray(op.d) || data.panelDone.indexOf(op.id) !== -1) return;
      op.d.forEach(applyPanelChange);
      data.panelDone.push(op.id);
      count++;
    });
    if (!count) return 0;
    data.panelDone = data.panelDone.slice(-PANEL_DONE_MAX);
    if (num(data.xp) > xpBefore) levelUps();
    if (!owns(data.skinsOwned, data.skin)) data.skin = 'classic';
    if (data.hat && !owns(data.hatsOwned, data.hat)) data.hat = null;
    if (!owns(data.fxOwned, data.fx)) data.fx = 'fx-none';
    if (!owns(data.mapsOwned, data.map)) data.map = 'day';
    save();
    return count;
  }
  function applyPanelChange(ch) {
    if (!Array.isArray(ch) || !Array.isArray(ch[1]) || !ch[1].length) return;
    const path = ch[1].map(String);
    if (path.some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype')) return;
    if (path[0] === 'panelDone' || path[0] === 'panelOps' || path[0] === 'profile') return;
    const last = path.pop();
    let o = data;
    for (let i = 0; i < path.length; i++) {
      if (!o[path[i]] || typeof o[path[i]] !== 'object') o[path[i]] = {};
      o = o[path[i]];
    }
    const v = ch[2];
    if (ch[0] === '+') o[last] = Math.max(0, num(o[last]) + num(v));
    else if (ch[0] === '=') o[last] = v;
    else if (ch[0] === 'x') delete o[last];
    else if (Array.isArray(v) && (ch[0] === 'a' || ch[0] === 'r')) {
      const list = Array.isArray(o[last]) ? o[last] : [];
      const keys = new Set(v.map(keyOf));
      if (ch[0] === 'r') o[last] = list.filter((e) => !keys.has(keyOf(e)));
      else {
        const have = new Set(list.map(keyOf));
        o[last] = list.concat(v.filter((e) => !have.has(keyOf(e))));
      }
    }
  }

  /* --- Evolución del ave (XP por volar con esa skin) --- */
  function skinEntry(id) {
    let e = data.skinsOwned.find((i) => i.id === id);
    if (!e) {
      e = { id: id };
      data.skinsOwned.push(e);
    }
    return e;
  }
  function skinXp(id) {
    const e = data.skinsOwned.find((i) => i.id === id);
    return e ? e.xp || 0 : 0;
  }
  function addSkinXp(id, n) {
    if (!(n > 0)) return 0;
    const before = DAT.evolveStage(skinXp(id));
    skinEntry(id).xp = skinXp(id) + Math.floor(n);
    save();
    const after = DAT.evolveStage(skinXp(id));
    return after - before; // cuántas etapas subió
  }
  function skinStage(id) {
    return DAT.evolveStage(skinXp(id));
  }

  /* --- Stats --- */
  function endRun(score, pipesPassed, coinsGot, timeSec, distMeters, modeName, meta) {
    data.stats.flights += 1;
    try {
      if (window.CLOUD && CLOUD.clanSync) CLOUD.clanSync(clanState().wk, clanState().coins, true);
    } catch (e) {}
    data.stats.pipes += pipesPassed;
    data.stats.timePlayed += Math.floor(timeSec);
    data.stats.coinsGot += coinsGot;
    data.stats.dist += Math.floor(distMeters || 0);
    if (isWeekend()) data.stats.weekendRuns = (data.stats.weekendRuns || 0) + 1; // un vuelo por fin de semana
    addBest(score);
    const isRecord = score > data.stats.best;
    if (isRecord) data.stats.best = score;
    recordRun(score, pipesPassed, coinsGot, distMeters, modeName);
    if (meta && typeof meta === 'object') {
      logMatch({
        score: score,
        pipes: pipesPassed,
        coins: coinsGot,
        time: timeSec,
        dist: distMeters,
        mode: meta.mode || modeName,
        variant: meta.variant,
        map: meta.map,
        result: meta.result,
        online: meta.online === true,
        participants: meta.participants,
      });
    }
    // 🔩 Piezas: 1 por vuelo + 1 por buena marca + 1 si es récord personal
    const gotParts = 1 + (score >= 20 ? 1 : 0) + (isRecord ? 1 : 0);
    addParts(gotParts);
    // Recompensa por jugar (v3.5.0): pequeña, crece con el tiempo y los tubos.
    const t = tuning();
    const playBonus = Math.round(
      (5 + Math.min(30, Math.floor(Math.max(0, num(timeSec)) / 10)) + (pipesPassed >= 10 ? 5 : 0)) *
        (num(t.playBonus) >= 0 && t.playBonus != null ? num(t.playBonus) : 1) *
        (num(t.coinMul) > 0 ? num(t.coinMul) : 1),
    );
    if (playBonus > 0) addCoins(playBonus);
    trackedEvents.forEach((ev) => {
      const st = eventState(ev);
      st.s = Math.max(num(st.s), Math.floor(num(score)));
    });
    setTimeout(announceEventMissions, 700); // tras sumar los contadores de la partida
    return isRecord;
  }

  // Registra un vuelo en el historial y en el ranking local (misma identidad).
  function recordRun(score, pipesPassed, coinsGot, distMeters, modeName) {
    const sc = Math.max(0, Math.floor(num(score)));
    const now = Date.now();
    let p = data.players.find((x) => x.id === data.profile.id);
    if (!p) {
      p = {
        id: data.profile.id,
        name: data.profile.name,
        best: 0,
        last: 0,
        games: 0,
        bestDate: 0,
        lastDate: 0,
      };
      data.players.push(p);
    }
    p.name = data.profile.name;
    p.games += 1;
    p.last = sc;
    p.lastDate = now;
    if (sc > p.best) {
      p.best = sc;
      p.bestDate = now;
    } else if (!p.bestDate && p.best > 0) p.bestDate = now; // récord antiguo sin fecha conocida
    if (sc > data.stats.best) data.stats.best = sc;
    data.runs.unshift({
      score: sc,
      pipes: Math.max(0, Math.floor(num(pipesPassed))),
      coins: Math.max(0, Math.floor(num(coinsGot))),
      dist: Math.max(0, Math.floor(num(distMeters))),
      mode: typeof modeName === 'string' ? modeName : 'free',
      date: now,
    });
    if (data.runs.length > RUN_HISTORY) data.runs.length = RUN_HISTORY;
    save();
  }

  /* --- Récords completos por modo (historial separado de runs) --- */
  function matchMode(v) {
    const allowed = [
      'free',
      'goal',
      'pvp',
      'record',
      'duel',
      'challenge',
      'zen',
      'boss',
      'wind',
      'replay',
      'tour',
    ];
    return allowed.indexOf(v) !== -1 ? v : 'free';
  }

  function normalizeParticipant(p) {
    const o = p && typeof p === 'object' ? p : {};
    return {
      name: cleanName(o.name) || 'Jugador',
      score: Math.max(0, Math.floor(num(o.score))),
      pipes: Math.max(0, Math.floor(num(o.pipes))),
      kills: Math.max(0, Math.floor(num(o.kills))),
      time: Math.max(0, Math.min(86400, Math.round(num(o.time) * 100) / 100)),
      alive: o.alive !== false,
      finished: !!o.finished,
      online: !!o.online,
    };
  }

  function normalizeMatch(raw) {
    const m = raw && typeof raw === 'object' ? raw : {};
    const mode = matchMode(m.mode);
    const parts = (Array.isArray(m.participants) ? m.participants : [])
      .slice(0, 2)
      .map(normalizeParticipant);
    let variant = '';
    if (m.variant === 'goal' || m.variant === 'free') variant = m.variant;
    else if (mode === 'goal') variant = 'goal';
    else if (mode === 'free') variant = 'free';
    return {
      id:
        typeof m.id === 'string' && m.id
          ? m.id.slice(0, 40)
          : 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      player: cleanName(m.player) || (parts[0] && parts[0].name) || data.profile.name || 'Jugador',
      date: Math.max(0, num(m.date)) || Date.now(),
      mode: mode,
      variant: variant,
      map: typeof m.map === 'string' && m.map ? m.map.slice(0, 32) : 'day',
      pipes: Math.max(0, Math.floor(num(m.pipes))),
      result: typeof m.result === 'string' ? m.result.slice(0, 32) : '',
      time: Math.max(0, Math.min(86400, Math.round(num(m.time) * 100) / 100)),
      score: Math.max(0, Math.floor(num(m.score))),
      coins: Math.max(0, Math.floor(num(m.coins))),
      dist: Math.max(0, Math.floor(num(m.dist))),
      kills: Math.max(0, Math.floor(num(m.kills))),
      online: m.online === true,
      participants: parts,
    };
  }

  function logMatch(entry) {
    const m = normalizeMatch(
      Object.assign({}, entry, {
        player: (entry && entry.player) || data.profile.name,
        date: Date.now(),
      }),
    );
    data.matchLog.unshift(m);
    if (data.matchLog.length > MATCH_LOG_MAX) data.matchLog.length = MATCH_LOG_MAX;
    save();
    return m;
  }

  function getMatches(filter) {
    const list = (data.matchLog || []).map((m) =>
      Object.assign({}, m, {
        participants: (m.participants || []).map((p) => Object.assign({}, p)),
      }),
    );
    if (!filter || filter === 'all') return list;
    if (filter === 'online') return list.filter((m) => m.online || m.mode === 'pvp');
    if (filter === 'goal') return list.filter((m) => m.mode === 'goal' || m.variant === 'goal');
    if (filter === 'free') return list.filter((m) => m.mode === 'free');
    return list.filter((m) => m.mode === filter);
  }

  /* --- Radar / mapa táctico --- */
  function getRadar() {
    return normalizeRadar(data.set.radar);
  }
  function setRadar(patch) {
    data.set.radar = normalizeRadar(Object.assign({}, data.set.radar, patch || {}));
    save();
    return getRadar();
  }
  function resetRadar() {
    data.set.radar = radarDefaults();
    save();
    return getRadar();
  }
  function getGoalPipes() {
    const n = Math.floor(num(data.set.goalPipes));
    return GOAL_PIPES.indexOf(n) !== -1 ? n : 12;
  }
  function setGoalPipes(n) {
    const v = Math.floor(num(n));
    if (GOAL_PIPES.indexOf(v) === -1) return getGoalPipes();
    data.set.goalPipes = v;
    save();
    return v;
  }

  // Ranking local (sin servidor): jugadores del dispositivo + mejores vuelos.
  function leaderboard() {
    try {
      const players = (data.players || [])
        .map((p) => ({
          id: p.id,
          name: p.name,
          best: p.best,
          last: p.last,
          games: p.games,
          bestDate: p.bestDate || 0,
          lastDate: p.lastDate || 0,
          me: p.id === data.profile.id,
        }))
        .sort((a, b) => b.best - a.best || b.last - a.last || a.name.localeCompare(b.name));
      const runs = (data.runs || [])
        .slice()
        .sort((a, b) => b.score - a.score || b.date - a.date)
        .slice(0, 10)
        .map((r) => Object.assign({}, r));
      return { players, runs };
    } catch (e) {
      return { players: [], runs: [], error: true };
    }
  }

  function getProfile() {
    return {
      id: data.profile.id,
      name: data.profile.name,
      created: data.profile.created,
    };
  }

  // Clave canónica para reservar el nombre en la nube. Ignora mayúsculas y
  // tildes, y se codifica para que sea un ID de documento seguro.
  function nameKey(raw) {
    const nm = cleanName(raw);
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

  // Validación local (sin red). La nube se consulta aparte con CLOUD.claimName.
  function checkName(raw) {
    const original = typeof raw === 'string' ? raw : '';
    const trimmed = original.replace(/\s+/g, ' ').trim();
    if (!trimmed) return { ok: false, msg: 'El nombre no puede estar vacío.' };
    if (trimmed.length < NAME_MIN)
      return {
        ok: false,
        msg: 'Escribe al menos ' + NAME_MIN + ' caracteres.',
      };
    if (trimmed.length > NAME_MAX) return { ok: false, msg: 'Máximo ' + NAME_MAX + ' caracteres.' };
    const nm = cleanName(original);
    if (!nm || nm !== trimmed)
      return {
        ok: false,
        msg: 'Solo letras, números, espacios, punto, guion y guion bajo.',
      };
    if (nm.toLowerCase() === data.profile.name.toLowerCase()) {
      return { ok: true, name: nm, key: nameKey(nm), unchanged: true };
    }
    if (nameTaken(nm))
      return {
        ok: false,
        msg: 'Ese nombre ya está en uso en este dispositivo.',
      };
    return { ok: true, name: nm, key: nameKey(nm), unchanged: false };
  }

  function rename(raw) {
    const c = checkName(raw);
    if (!c.ok) return c;
    const nm = c.name;
    if (c.unchanged) return { ok: true, name: nm, key: c.key, unchanged: true };
    data.profile.name = nm;
    if (!data.knownNames.some((n) => n.toLowerCase() === nm.toLowerCase()))
      data.knownNames.push(nm);
    const me = data.players.find((p) => p.id === data.profile.id);
    if (me) me.name = nm;
    const ok = save();
    return { ok: true, name: nm, key: c.key, saved: ok };
  }

  // Nombre vinculado a una cuenta ya autenticada. La unicidad global la
  // garantiza la cuenta (Firestore names/{clave}); aquí solo se valida el
  // formato y se actualiza el perfil local sin usar la lista del dispositivo.
  function setProfileName(raw) {
    const original = typeof raw === 'string' ? raw : '';
    const trimmed = original.replace(/\s+/g, ' ').trim();
    const nm = cleanName(original);
    if (!nm || nm !== trimmed || nm.length < NAME_MIN || nm.length > NAME_MAX) {
      return { ok: false, msg: 'Nombre no válido.' };
    }
    data.profile.name = nm;
    if (!data.knownNames.some((n) => n.toLowerCase() === nm.toLowerCase()))
      data.knownNames.push(nm);
    const me = data.players.find((p) => p.id === data.profile.id);
    if (me) me.name = nm;
    const ok = save();
    return { ok: true, name: nm, key: nameKey(nm), saved: ok };
  }

  /* --- Escudos persistentes (inventario entre partidas) --- */
  function shieldCount() {
    return Math.max(0, Math.floor(num(data.shields)));
  }
  function addShield(n) {
    const add = Math.max(0, Math.floor(num(n) || 1));
    if (!add) return shieldCount();
    data.shields = shieldCount() + add;
    save();
    return data.shields;
  }
  function useShield() {
    if (shieldCount() <= 0) return false;
    data.shields = shieldCount() - 1;
    save(); // se guarda al instante: sobrevive a pausa/recarga/cierre
    return true;
  }

  function addBest(score) {
    if (!Array.isArray(data.best3)) data.best3 = [];
    data.best3.push({ s: score, d: Date.now() });
    data.best3.sort((a, b) => b.s - a.s || a.d - b.d);
    if (data.best3.length > 3) data.best3.length = 3;
  }
  function setCombo(maxPipesPassedAgainstDifficulty) {
    if (maxPipesPassedAgainstDifficulty > data.maxCombo) {
      data.maxCombo = maxPipesPassedAgainstDifficulty;
      save();
    }
  }

  /* --- Tienda --- */
  function buy(type, id) {
    if (maintenanceShop)
      return {
        ok: false,
        msg: maintMsg('La tienda está en mantenimiento. Vuelve en un rato.'),
      };
    if (type === 'map' && maintenanceMaps)
      return {
        ok: false,
        msg: maintMsg('Los mapas están en mantenimiento. Vuelve en un rato.'),
      };
    const cat =
      type === 'skin'
        ? { list: 'skinsOwned', DAT: DAT.SKINS }
        : type === 'hat'
          ? { list: 'hatsOwned', DAT: DAT.HATS }
          : type === 'fx'
            ? { list: 'fxOwned', DAT: DAT.EFFECTS }
            : type === 'map'
              ? { list: 'mapsOwned', DAT: DAT.MAPS }
              : null;
    if (!cat) return { ok: false, msg: 'Error' };
    if (owns(data[cat.list], id)) return { ok: false, msg: 'Ya lo tienes' };
    const item = cat.DAT.find((i) => i.id === id);
    if (!item) return { ok: false, msg: 'No existe' };
    if (item.adminDisabled) return { ok: false, msg: 'No disponible' };
    if (DAT.isExclusive && DAT.isExclusive(item)) return { ok: false, msg: 'exclusivo' };
    if (item.theme) return { ok: false, msg: 'Solo en el evento de temporada' };
    if (item.week && !DAT.isUnlocked(item))
      return { ok: false, msg: 'Se habilitará en la ' + DAT.weekLabel(item) };
    const price = type === 'map' || !DAT.dealPrice ? item.price : DAT.dealPrice(type, item);
    if (data.coins < price) return { ok: false, msg: 'no_money' };
    data.coins -= price;
    data.stats.spent = (data.stats.spent || 0) + price;
    data[cat.list].push({ id });
    pushHistory('compra', item.name, price + ' 🪙');
    save();
    if (window.CLOUD && typeof CLOUD.recordPurchase === 'function')
      CLOUD.recordPurchase(type, item.id, item.price);
    return { ok: true, item };
  }

  function equip(type, id) {
    const map = { skin: 'skin', hat: 'hat', fx: 'fx', map: 'map' };
    const key = map[type];
    if (!key) return false;
    if (type === 'map' && maintenanceMaps) return false;
    const owned =
      type === 'skin'
        ? data.skinsOwned
        : type === 'hat'
          ? data.hatsOwned
          : type === 'fx'
            ? data.fxOwned
            : data.mapsOwned;
    if (!owned || !owns(owned, id)) return false;
    data[key] = id;
    save();
    return true;
  }

  // Mapa exclusivo de un evento especial: jugable gratis mientras el evento
  // está activo, sin comprarlo ni poseerlo de verdad (no toca mapsOwned, así
  // que al acabar el evento se revierte solo, ver ensureMapOwnershipOrFallback).
  function equipEventMap(id) {
    if (!id) return false;
    data.map = id;
    save();
    return true;
  }
  // Si el jugador tenía equipado el mapa exclusivo de un evento que ya
  // terminó (y no lo compró/ganó de verdad), lo devuelve a un mapa que sí
  // posee para no dejarlo "atascado" en un mapa inválido.
  function ensureMapOwnershipOrFallback(allowedExtraIds) {
    const extra = Array.isArray(allowedExtraIds) ? allowedExtraIds : [];
    if (owns(data.mapsOwned, data.map) || extra.indexOf(data.map) !== -1) return;
    const fallback =
      (Array.isArray(data.mapsOwned) && data.mapsOwned[0] && data.mapsOwned[0].id) || 'day';
    data.map = fallback;
    save();
  }

  /* --- Caja Sorpresa 🥚 (huevo): 5% de variante dorada --- */
  function openBox() {
    const def = DAT.boxDef();
    if (data.coins < def.price) return { ok: false, msg: 'no_money' };
    data.coins -= def.price;
    data.stats.spent = (data.stats.spent || 0) + def.price;
    data.stats.boxesBought = (data.stats.boxesBought || 0) + 1;
    // Prob. configurable (admin, "Prob. de dorado") → variante dorada de una
    // skin cualquiera (el patrón rng de spawnMega). 5% por defecto.
    if (Math.random() * 100 < goldenChancePct) {
      // Las skins exclusivas del Pase no pueden salir en dorado ni en la caja.
      const goldPool = DAT.SKINS.filter((s) => !DAT.isExclusive(s) && !s.theme);
      const base = goldPool[Math.floor(Math.random() * goldPool.length)];
      const gold = DAT.getSkin(base.id + '-gold');
      if (!owns(data.skinsOwned, gold.id)) data.skinsOwned.push({ id: gold.id });
      pushHistory('compra', def.name, 'Variante dorada: ' + gold.name);
      save();
      return { ok: true, kind: 'gold', item: gold };
    }
    const pool = [];
    DAT.SKINS.forEach((s) => {
      if (!DAT.isExclusive(s) && !s.theme && !owns(data.skinsOwned, s.id)) pool.push({ kind: 'skin', item: s });
    });
    DAT.HATS.forEach((h) => {
      if (!DAT.isExclusive(h) && !h.theme && !owns(data.hatsOwned, h.id)) pool.push({ kind: 'hat', item: h });
    });
    DAT.EFFECTS.forEach((f) => {
      if (!DAT.isExclusive(f) && !f.theme && !owns(data.fxOwned, f.id)) pool.push({ kind: 'fx', item: f });
    });
    if (pool.length === 0) {
      data.coins += 100; // consolación: ya lo tienes todo
      pushHistory('compra', def.name, 'Consolación: 100 🪙');
      save();
      return { ok: true, kind: 'coins', amount: 100 };
    }
    const r = pool[Math.floor(Math.random() * pool.length)];
    if (r.kind === 'skin') data.skinsOwned.push({ id: r.item.id });
    else if (r.kind === 'hat') data.hatsOwned.push({ id: r.item.id });
    else data.fxOwned.push({ id: r.item.id });
    pushHistory('compra', def.name, r.item.name);
    save();
    return { ok: true, kind: r.kind, item: r.item };
  }

  /* --- Historial de compras/mejoras (máx. 30) --- */
  function pushHistory(kind, name, detail) {
    if (!Array.isArray(data.history)) data.history = [];
    data.history.unshift({ k: kind, n: name, d: detail || '', t: Date.now() });
    if (data.history.length > 30) data.history.length = 30;
  }
  function getHistory() {
    return (data.history || []).slice();
  }

  /* --- Herramientas de la bolsa (consumibles) --- */
  function buyTool(id) {
    if (maintenanceShop)
      return {
        ok: false,
        msg: maintMsg('La tienda está en mantenimiento. Vuelve en un rato.'),
      };
    const tool = DAT.getTool(id);
    if (!tool) return { ok: false, msg: 'No existe' };
    if (tool.adminDisabled) return { ok: false, msg: 'No disponible' };
    if (DAT.isExclusive && DAT.isExclusive(tool)) return { ok: false, msg: 'exclusivo' };
    if (tool.week && !DAT.isUnlocked(tool))
      return { ok: false, msg: 'Se habilitará en la ' + DAT.weekLabel(tool) };
    if (data.coins < tool.price) return { ok: false, msg: 'no_money' };
    if (!spendCoins(tool.price)) return { ok: false, msg: 'no_money' };
    data.stats.spent = (data.stats.spent || 0) + tool.price;
    data.stats.toolsBought = (data.stats.toolsBought || 0) + 1;
    data.items[tool.key] = (data.items[tool.key] || 0) + 1;
    if (Array.isArray(data.toolEquip) && data.toolEquip.length < MAX_TOOL_EQUIP && data.toolEquip.indexOf(tool.key) === -1) data.toolEquip.push(tool.key);
    // comprar también deja la herramienta un poco más entera (nunca pasa del máximo)
    const max = DAT.toolMaxDur(tool.key, toolLevel(tool.key));
    data.toolDur[tool.key] = Math.min(max, toolDur(tool.key) + 1);
    pushHistory('compra', tool.name, '+' + 1 + ' uso · ' + tool.price + ' 🪙');
    save();
    if (window.CLOUD && typeof CLOUD.recordPurchase === 'function')
      CLOUD.recordPurchase('tool', tool.id || tool.key, tool.price);
    return { ok: true, tool: tool, owned: data.items[tool.key] };
  }
  function itemCount(key) {
    return (data.items && data.items[key]) || 0;
  }

  /* --- Mejoras, durabilidad y modo de activación --- */
  function toolLevel(key) {
    return Math.min(DAT.TOOL_MAX_LEVEL, Math.max(0, Math.floor(num(data.toolUp[key]))));
  }
  function toolMaxDur(key) {
    return DAT.toolMaxDur(key, toolLevel(key));
  }
  function toolWear(key) {
    return DAT.toolWear(key, toolLevel(key));
  }
  function toolDur(key) {
    const max = toolMaxDur(key);
    const cur = num(data.toolDur[key]);
    if (!(cur > 0) && data.toolDur[key] === undefined) return max;
    return Math.max(0, Math.min(max, cur));
  }
  function toolDurInfo(key) {
    const max = toolMaxDur(key);
    const cur = toolDur(key);
    return {
      cur: cur,
      max: max,
      pct: max > 0 ? Math.round((cur / max) * 100) : 0,
      broken: cur <= 0.0001,
      wear: toolWear(key),
      wearPct: Math.round(toolWear(key) * 100),
      missing: Math.max(0, max - cur),
    };
  }
  function toolUsable(key) {
    return toolDur(key) > 0.0001;
  }
  // Consume desgaste de una herramienta usada. Devuelve la durabilidad restante.
  function wearTool(key) {
    if (!toolUsable(key)) return 0;
    const left = Math.max(0, toolDur(key) - toolWear(key));
    data.toolDur[key] = left;
    if (left <= 0.0001)
      pushHistory('rotura', (DAT.getTool(key) || {}).name || key, 'Necesita reparación');
    save();
    return left;
  }
  function toolUpPrice(key) {
    return DAT.ECONOMY.toolUpPrice(toolLevel(key));
  }
  function toolUpParts(key) {
    return DAT.ECONOMY.toolUpParts(toolLevel(key));
  }
  function toolRepairCost(key) {
    const info = toolDurInfo(key);
    if (info.missing <= 0) return 0;
    return DAT.ECONOMY.repairPrice(DAT.getTool(key), info.missing, info.max);
  }
  function repairTool(key) {
    const info = toolDurInfo(key);
    const tool = DAT.getTool(key);
    if (!tool) return { ok: false, msg: 'No existe' };
    if (info.missing <= 0) return { ok: false, msg: 'full' };
    const price = toolRepairCost(key);
    if (data.coins < price) return { ok: false, msg: 'no_money', price: price };
    if (!spendCoins(price)) return { ok: false, msg: 'no_money', price: price };
    data.coins = Math.max(0, data.coins); // blindaje: saldo nunca negativo
    data.stats.spent = (data.stats.spent || 0) + price;
    data.stats.toolsRepaired = (data.stats.toolsRepaired || 0) + 1;
    data.toolDur[key] = info.max;
    pushHistory('reparacion', tool.name, 'Reparada · ' + price + ' 🪙');
    save();
    return { ok: true, price: price, max: info.max };
  }
  function upToolLevel(key) {
    const tool = DAT.getTool(key);
    if (!tool) return { ok: false, msg: 'No existe' };
    const lv = toolLevel(key);
    if (lv >= DAT.TOOL_MAX_LEVEL) return { ok: false, msg: 'max' };
    const price = toolUpPrice(key);
    const parts = toolUpParts(key);
    // Validación completa ANTES de descontar: evita cobros dobles o parciales.
    if (data.coins < price) return { ok: false, msg: 'no_money', price: price, parts: parts };
    if (partsCount() < parts) return { ok: false, msg: 'no_parts', price: price, parts: parts };
    const oldMax = toolMaxDur(key);
    data.coins -= price;
    data.parts = partsCount() - parts;
    data.toolUp[key] = lv + 1;
    const newMax = toolMaxDur(key);
    // la mejora añade la nueva resistencia al estado actual (no repara gratis)
    const cur = toolDur(key);
    data.toolDur[key] = Math.min(newMax, cur + (newMax - oldMax));
    data.stats.spent = (data.stats.spent || 0) + price;
    data.stats.upgs = (data.stats.upgs || 0) + 1;
    pushHistory(
      'mejora',
      tool.name,
      'Nv ' + lv + ' → ' + (lv + 1) + ' · ' + price + ' 🪙' + (parts ? ' + ' + parts + ' 🔩' : ''),
    );
    save();
    return {
      ok: true,
      level: lv + 1,
      price: price,
      parts: parts,
      max: newMax,
      wear: toolWear(key),
    };
  }
  // Una herramienta que llega por primera vez (compra, pase, regalo) se equipa
  // sola si hay casilla libre; si el jugador la quita, no vuelve sola.
  function autoEquipNew(key) {
    if (!Array.isArray(data.toolEquip)) data.toolEquip = [];
    if (!Array.isArray(data.toolSeen)) data.toolSeen = [];
    if ((data.items[key] || 0) <= 0) {
      // sin existencias: libera la casilla y, al volver a tenerla, se equipa de nuevo
      const i = data.toolEquip.indexOf(key);
      if (i !== -1) data.toolEquip.splice(i, 1);
      const j = data.toolSeen.indexOf(key);
      if (j !== -1) data.toolSeen.splice(j, 1);
      return;
    }
    if (data.toolSeen.indexOf(key) !== -1) return;
    data.toolSeen.push(key);
    if (data.toolEquip.length < MAX_TOOL_EQUIP && data.toolEquip.indexOf(key) === -1)
      data.toolEquip.push(key);
  }
  function toolEquipped(key) {
    autoEquipNew(key);
    return data.toolEquip.indexOf(key) !== -1;
  }
  function toolEquipList() {
    DAT.TOOLS.forEach((t) => autoEquipNew(t.key));
    return data.toolEquip.slice();
  }
  function equipTool(key) {
    if (!DAT.TOOLS.some((t) => t.key === key)) return { ok: false, msg: 'No existe' };
    if (!Array.isArray(data.toolEquip)) data.toolEquip = [];
    if (!Array.isArray(data.toolSeen)) data.toolSeen = [];
    if (data.toolSeen.indexOf(key) === -1) data.toolSeen.push(key);
    if (data.toolEquip.indexOf(key) !== -1) return { ok: true, list: toolEquipList() };
    if (data.toolEquip.length >= MAX_TOOL_EQUIP) return { ok: false, msg: 'full', list: toolEquipList() };
    data.toolEquip.push(key);
    save();
    return { ok: true, list: toolEquipList() };
  }
  function unequipTool(key) {
    if (!Array.isArray(data.toolEquip)) data.toolEquip = [];
    if (!Array.isArray(data.toolSeen)) data.toolSeen = [];
    if (data.toolSeen.indexOf(key) === -1) data.toolSeen.push(key);
    data.toolEquip = data.toolEquip.filter((k) => k !== key);
    save();
    return toolEquipList();
  }
  function toolModeVal(key) {
    return data.toolMode[key] === 'manual' ? 'manual' : 'auto';
  }
  function setToolMode(key, mode) {
    data.toolMode[key] = mode === 'manual' ? 'manual' : 'auto';
    save();
    return data.toolMode[key];
  }
  function noteToolUse(key) {
    data.stats.toolsUsed = (data.stats.toolsUsed || 0) + 1;
    if (data.stats.toolTypes.indexOf(key) === -1) data.stats.toolTypes.push(key);
  }
  // Comparativa antes/después para la interfaz de mejoras.
  function toolStats(key) {
    const lv = toolLevel(key);
    const now = {
      level: lv,
      max: DAT.toolMaxDur(key, lv),
      wear: DAT.toolWear(key, lv),
    };
    const next =
      lv < DAT.TOOL_MAX_LEVEL
        ? {
            level: lv + 1,
            max: DAT.toolMaxDur(key, lv + 1),
            wear: DAT.toolWear(key, lv + 1),
          }
        : null;
    return {
      now: now,
      next: next,
      cur: toolDur(key),
      price: toolUpPrice(key),
      parts: toolUpParts(key),
    };
  }

  /* --- Ventajas del panel de administración --- */
  function unlockAll() {
    DAT.SKINS.forEach((sk) => {
      if (!owns(data.skinsOwned, sk.id)) data.skinsOwned.push({ id: sk.id });
    });
    DAT.HATS.forEach((h) => {
      if (!owns(data.hatsOwned, h.id)) data.hatsOwned.push({ id: h.id });
    });
    DAT.EFFECTS.forEach((f) => {
      if (!owns(data.fxOwned, f.id)) data.fxOwned.push({ id: f.id });
    });
    DAT.MAPS.forEach((m) => {
      if (!owns(data.mapsOwned, m.id)) data.mapsOwned.push({ id: m.id });
    });
    save();
    return true;
  }
  function giveTools(n) {
    Object.keys(data.items).forEach((k) => {
      data.items[k] += n;
    });
    save();
    return true;
  }
  function giveAllUpg() {
    DAT.TOOLS.forEach((t) => {
      data.toolUp[t.key] = DAT.TOOL_MAX_LEVEL;
    });
    save();
    return true;
  }
  function achAll() {
    let reward = 0;
    DAT.ACH.forEach((a) => {
      if (data.achieved.indexOf(a.id) === -1) {
        data.achieved.push(a.id);
        reward += a.reward || 0;
      }
    });
    addCoins(reward);
    save();
    return reward;
  }
  function chalReset() {
    const today = todayStr(new Date());
    if (data.dailyC.date === today) {
      data.dailyC.best = 0;
      data.dailyC.played = false;
      save();
    }
    return true;
  }

  /* --- Logros --- */
  function checkAch() {
    const news = [];
    DAT.ACH.forEach((a) => {
      if (a.adminDisabled) return;
      if (data.achieved.indexOf(a.id) !== -1) return;
      if (a.check(SAVE)) {
        data.achieved.push(a.id);
        addCoins(a.reward);
        news.push(a);
      }
    });
    save();
    return news;
  }

  /* --- Ajustes --- */
  function setSetting(k, v) {
    data.set[k] = v;
    save();
  }
  function defaultSettings() {
    return Object.assign({}, defaults().set);
  }
  function resetSettings() {
    data.set = defaults().set;
    save();
    return data.set;
  }

  /* --- Temporadas temáticas (Navidad, Halloween, San Valentín) --- */
  function themeState() {
    const a = DAT.activeTheme();
    if (!a) return null;
    if (data.theme.key !== a.key) data.theme = { key: a.key, coins: 0, claimed: [] };
    return a;
  }

  // ---- Clanes (v3.26): monedas ganadas esta semana + premio semanal ----
  function weekKeyOf(now) {
    const d = new Date(now || Date.now());
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dn = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dn);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    const w = Math.ceil(((t - y0) / 86400000 + 1) / 7);
    return t.getUTCFullYear() + '-W' + (w < 10 ? '0' : '') + w;
  }
  function clanState(now) {
    const wk = weekKeyOf(now);
    if (data.clan.wk !== wk) data.clan = { wk: wk, coins: 0, claimed: data.clan.claimed || '' };
    return data.clan;
  }
  function clanAddCoins(n) {
    const c = clanState();
    c.coins = Math.min(1000000, c.coins + Math.max(0, Math.floor(num(n))));
    scheduleSave();
  }
  function clanInfo(now) {
    const c = clanState(now);
    return { wk: c.wk, coins: c.coins, claimed: c.claimed === c.wk };
  }
  // ---- Álbum de hallazgos (v3.30) ----
  function albumFind(id) {
    if (typeof id !== 'string' || !/^[a-z]_[A-Za-z0-9_]{1,40}$/.test(id)) return false;
    if (!data.album) data.album = { found: {}, claimed: {} };
    if (data.album.found[id]) return false;
    data.album.found[id] = Date.now();
    scheduleSave();
    try {
      if (window.UI && UI.albumToast) UI.albumToast(id);
    } catch (e) {}
    return true;
  }
  function albumInfo() {
    const f = (data.album && data.album.found) || {};
    const c = (data.album && data.album.claimed) || {};
    return DAT.albumSets().map((st) => {
      const have = st.items.filter((it) => f[it.id]).length;
      return {
        id: st.id,
        name: st.name,
        icon: st.icon,
        have: have,
        total: st.items.length,
        items: st.items.map((it) => Object.assign({ found: !!f[it.id] }, it)),
        tiers: st.tiers.map((t) => ({ key: st.id + ':' + t.n, n: Math.min(t.n, st.items.length), coins: t.coins, parts: t.parts, done: have >= Math.min(t.n, st.items.length), claimed: !!c[st.id + ':' + t.n] })),
      };
    });
  }
  function albumClaim(setId, key) {
    const st = albumInfo().find((x) => x.id === setId);
    if (!st) return null;
    const t = st.tiers.find((x) => x.key === key);
    if (!t || !t.done || data.album.claimed[key]) return null;
    data.album.claimed[key] = Date.now();
    if (t.coins) addCoins(t.coins);
    if (t.parts) data.parts = (data.parts || 0) + t.parts;
    pushHistory('recompensa', 'Álbum: ' + st.name, '+' + t.coins + ' 🪙' + (t.parts ? ' +' + t.parts + ' 🔩' : ''));
    save();
    return { coins: t.coins, parts: t.parts };
  }
  // Premio: 150 monedas + 1 pieza, una vez por semana, cuando la meta del clan se cumple.
  function claimClanReward(totalCoins, goal) {
    const c = clanState();
    if (c.claimed === c.wk || !(goal > 0) || totalCoins < goal) return null;
    c.claimed = c.wk;
    addCoins(150);
    data.parts = (data.parts || 0) + 1;
    pushHistory('recompensa', 'Meta semanal del clan', '+150 🪙 +1 🔩');
    save();
    return { coins: 150, parts: 1 };
  }
  function themeAddCoins(n) {
    const a = themeState();
    if (!a) return;
    data.theme.coins += Math.max(0, Math.floor(num(n)));
    scheduleSave();
  }
  function themeInfo() {
    const a = themeState();
    if (!a) return null;
    return { active: a, coins: data.theme.coins, claimed: data.theme.claimed.slice() };
  }
  function claimThemeTier(i) {
    const a = themeState();
    if (!a) return null;
    const t = a.theme.tiers[i];
    if (!t || data.theme.coins < t.need || data.theme.claimed.indexOf(i) !== -1) return null;
    data.theme.claimed.push(i);
    grantReward(t);
    if (t.skin) {
      // las aves temáticas son exclusivas: se entregan directamente
      if (!owns(data.skinsOwned, t.skin)) data.skinsOwned.push({ id: t.skin });
    }
    if (t.decor && !owns(data.nest.decorOwned, t.decor)) data.nest.decorOwned.push(t.decor);
    pushHistory('recompensa', a.theme.name, 'nivel ' + (i + 1));
    save();
    return t;
  }
  function buyTheme(type, id) {
    const a = themeState();
    if (maintenanceShop) return { ok: false, msg: maintMsg('La tienda está en mantenimiento.') };
    if (type === 'decor') {
      const d = DAT.getDecor(id);
      if (!d || !d.theme) return { ok: false, msg: 'No existe' };
      if (!a || a.theme.id !== d.theme) return { ok: false, msg: 'Fuera de temporada' };
      return buyDecor(id);
    }
    const lists = { skin: ['skinsOwned', DAT.SKINS], hat: ['hatsOwned', DAT.HATS], fx: ['fxOwned', DAT.EFFECTS] };
    const L = lists[type];
    if (!L) return { ok: false, msg: 'Error' };
    const item = L[1].find((i) => i.id === id);
    if (!item || !item.theme) return { ok: false, msg: 'No existe' };
    if (!a || a.theme.id !== item.theme) return { ok: false, msg: 'Fuera de temporada' };
    if (owns(data[L[0]], id)) return { ok: false, msg: 'Ya lo tienes' };
    if (data.coins < item.price) return { ok: false, msg: 'no_money' };
    data.coins -= item.price;
    data.stats.spent = (data.stats.spent || 0) + item.price;
    data[L[0]].push({ id });
    pushHistory('compra', item.name, item.price + ' 🪙');
    save();
    if (window.CLOUD && typeof CLOUD.recordPurchase === 'function')
      CLOUD.recordPurchase(type, item.id, item.price);
    return { ok: true, item };
  }
  /* Marcador cara a cara con amigos (solo duelos 1 contra 1 online) */
  function recordH2H(uid, name, result) {
    uid = String(uid || '');
    if (!uid) return;
    if (!data.h2h || typeof data.h2h !== 'object') data.h2h = {};
    const e = data.h2h[uid] || { w: 0, l: 0, d: 0, name: '', at: 0 };
    if (result === 'win') e.w++;
    else if (result === 'lose') e.l++;
    else e.d++;
    e.name = String(name || e.name || 'Jugador').slice(0, 16);
    e.at = Date.now();
    data.h2h[uid] = e;
    const ks = Object.keys(data.h2h);
    if (ks.length > 40) {
      ks.sort((a, b) => data.h2h[a].at - data.h2h[b].at);
      delete data.h2h[ks[0]];
    }
    save();
  }
  function getH2H(uid) {
    return (data.h2h && data.h2h[uid]) || null;
  }
  function finishTutorial() {
    data.tutorialDone = true;
    save();
    return true;
  }
  function markRegistrationPrompted() {
    data.registrationPrompted = true;
    save();
    return true;
  }

  /* --- Recompensa diaria + racha --- */
  function padN(n) {
    return n < 10 ? '0' + n : '' + n;
  }
  function todayStr(d) {
    return d.getFullYear() + '-' + padN(d.getMonth() + 1) + '-' + padN(d.getDate());
  }
  /* Ciclo de 7 días: el premio crece y el día 7 trae escudo y piezas.
     Cada ciclo completado suma +10 % (máx. +50 %). Si fallas UN día se perdona
     (como máximo una vez cada 7 días) para que la racha no duela tanto. */
  const DAILY_CYCLE = [
    { coins: 40 },
    { coins: 60 },
    { coins: 80 },
    { coins: 100 },
    { coins: 130 },
    { coins: 160 },
    { coins: 250, shields: 1, parts: 2 },
  ];
  function daysBetween(a, b) {
    const pa = String(a || '').split('-').map(Number);
    const pb = String(b || '').split('-').map(Number);
    if (pa.length !== 3 || pb.length !== 3) return 999;
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
  }
  function dailyReward(streak) {
    const day = ((streak - 1) % 7) + 1;
    const base = DAILY_CYCLE[day - 1];
    const cycles = Math.floor((streak - 1) / 7);
    const mult = 1 + Math.min(5, cycles) * 0.1;
    const r = { coins: Math.round(base.coins * mult) };
    if (base.shields) r.shields = base.shields;
    if (base.parts) r.parts = base.parts;
    return { day: day, reward: r };
  }
  function dailyInfo() {
    const today = todayStr(new Date());
    const last = data.lastDaily;
    if (last === today) return { ready: false, streak: data.dailyStreak || 1, day: (((data.dailyStreak || 1) - 1) % 7) + 1 };
    const gap = last ? daysBetween(last, today) : 999;
    let streak = 1;
    let graced = false;
    if (gap === 1) streak = (data.dailyStreak || 0) + 1;
    else if (gap === 2 && (data.dailyStreak || 0) > 0 && daysBetween(data.graceUsed || '2000-01-01', today) >= 7) {
      streak = (data.dailyStreak || 0) + 1;
      graced = true;
    }
    const dr = dailyReward(streak);
    return { ready: true, streak: streak, day: dr.day, reward: dr.reward, graced: graced };
  }
  function claimDaily() {
    const info = dailyInfo();
    if (!info.ready) return null;
    data.lastDaily = todayStr(new Date());
    data.dailyStreak = info.streak;
    if (info.graced) data.graceUsed = data.lastDaily;
    data.stats.dailyClaimed = (data.stats.dailyClaimed || 0) + 1;
    grantReward(info.reward);
    save();
    return { streak: info.streak, day: info.day, reward: info.reward.coins, full: info.reward, graced: info.graced, bonus: info.reward.shields ? 1 : 0 };
  }
  /* Eventos publicados desde el panel admin (colección adminEvents).
     Antes solo se mostraban como aviso: la recompensa nunca se entregaba.
     Se reclama una sola vez por evento (por id), igual que las misiones. */
  function eventClaimed(ev) {
    if (!Array.isArray(data.eventsClaimed)) data.eventsClaimed = [];
    return data.eventsClaimed.indexOf(typeof ev === 'string' ? ev : eventKey(ev)) !== -1;
  }
  /* Misiones de un evento. De cada contador del juego se guarda el valor que
     tenía al empezar (b) y el progreso es la diferencia; s = mejor puntuación,
     c = misiones cobradas, n = misiones ya avisadas. En un evento que se repite,
     cada repetición tiene su propia clave y empieza de cero. */
  let trackedEvents = [];
  function eventKey(ev) {
    return ev.recurrence && ev.missions && ev.missions.length && ev.win ? ev.id + '@' + ev.win.start : ev.id;
  }
  function eventStat(metric) {
    return num(data.stats[EVT.METRICS[metric].stat]);
  }
  function eventState(ev) {
    const k = eventKey(ev);
    if (!data.eventProg[k]) data.eventProg[k] = { b: {}, c: [], n: [], s: 0 };
    const st = data.eventProg[k];
    st.at = Date.now();
    ev.missions.forEach((m) => {
      if (!EVT.METRICS[m.metric].stat) return;
      const now = eventStat(m.metric);
      // Un contador menor que el guardado es un progreso reiniciado.
      if (st.b[m.metric] == null || st.b[m.metric] > now) st.b[m.metric] = now;
    });
    return st;
  }
  // Eventos en curso: fija el punto de partida de cada misión.
  function trackEvents(list) {
    trackedEvents = (list || []).filter((ev) => ev.missions && ev.missions.length);
    if (!data) return;
    const before = Object.keys(data.eventProg).length;
    trackedEvents.forEach(eventState);
    const keys = Object.keys(data.eventProg);
    keys.forEach((k) => {
      if (Date.now() - num(data.eventProg[k].at) > 90 * 86400000) delete data.eventProg[k];
    });
    if (keys.length !== before) scheduleSave();
  }
  function eventMissionState(ev, m) {
    const st = eventState(ev);
    const k = EVT.METRICS[m.metric];
    const raw = k.stat ? Math.max(0, eventStat(m.metric) - num(st.b[m.metric])) : num(st.s);
    const claimed = st.c.indexOf(m.id) !== -1;
    const have = claimed ? m.goal : Math.min(m.goal, Math.floor(raw / (k.div || 1)));
    return { have: have, done: have >= m.goal, claimed: claimed };
  }
  function eventInfo(ev) {
    const missions = {};
    ev.missions.forEach((m) => (missions[m.id] = eventMissionState(ev, m)));
    const has = !!(ev.coins || ev.xp || ev.rewards.length);
    const claimed = has && eventClaimed(ev);
    const left = ev.needsAll ? ev.missions.filter((m) => !missions[m.id].done).length : 0;
    return { missions: missions, prize: { claimed: claimed, left: left, ready: has && !claimed && !left } };
  }
  // Premios de eventos listos para reclamar (sin contar metas comunitarias).
  function eventsReady(list) {
    return (list || []).reduce((n, ev) => {
      const i = eventInfo(ev);
      return n + (i.prize.ready ? 1 : 0) + ev.missions.filter((m) => m.reward && i.missions[m.id].done && !i.missions[m.id].claimed).length;
    }, 0);
  }
  function announceEventMissions() {
    const fresh = [];
    trackedEvents.forEach((ev) => {
      const st = eventState(ev);
      ev.missions.forEach((m) => {
        if (st.n.indexOf(m.id) !== -1 || !eventMissionState(ev, m).done) return;
        st.n.push(m.id);
        fresh.push(EVT.missionTitle(m));
      });
    });
    if (!fresh.length) return;
    scheduleSave();
    if (window.UI && UI.toast) UI.toast('🎯 ' + (fresh.length === 1 ? 'Misión de evento completada: ' + fresh[0] : fresh.length + ' misiones de evento completadas'), 'good');
  }
  /* Torneos: qué tablas se jugaron, marcas pendientes de subir y premios. */
  function tourState(board) {
    return data.tours[board] || null;
  }
  function tourNote(board, patch) {
    data.tours[board] = Object.assign({ c: 0, p: 0, n: 0 }, data.tours[board], patch, { at: Date.now() });
    Object.keys(data.tours).forEach((k) => {
      if (Date.now() - num(data.tours[k].at) > 60 * 86400000) delete data.tours[k];
    });
    save();
  }
  function claimTour(board, name, place, reward) {
    const st = tourState(board);
    if (!reward || (st && st.c)) return null;
    tourNote(board, { c: 1 });
    if (reward.xp) addXp(reward.xp);
    grantReward(reward);
    pushHistory('recompensa', name, 'Puesto ' + place);
    save();
    return reward;
  }
  function claimEventMission(ev, id) {
    const m = ev && ev.missions.find((x) => x.id === id);
    if (!m || !m.reward) return null;
    const s = eventMissionState(ev, m);
    if (!s.done || s.claimed) return null;
    eventState(ev).c.push(m.id);
    if (m.reward.xp) addXp(m.reward.xp);
    grantReward(m.reward);
    pushHistory('recompensa', ev.name, EVT.missionTitle(m));
    save();
    return m.reward;
  }
  // Recompensas de catálogo elegidas en el panel (selección múltiple de
  // Eventos/Pases): cada entrada es { type: 'skin'|'hat'|'fx'|'tool', id, qty }.
  // Se conceden una sola vez junto con las monedas/XP del evento.
  function grantCatalogReward(r) {
    if (!r || !r.type) return null;
    if (r.type === 'skin' && r.id) {
      if (owns(data.skinsOwned, r.id)) return null;
      data.skinsOwned.push({ id: r.id });
      const sk = DAT.getSkin ? DAT.getSkin(r.id) : null;
      return sk ? sk.name : r.id;
    }
    if (r.type === 'hat' && r.id) {
      if (owns(data.hatsOwned, r.id)) return null;
      data.hatsOwned.push({ id: r.id });
      const h = DAT.getHat ? DAT.getHat(r.id) : null;
      return h ? h.name : r.id;
    }
    if (r.type === 'fx' && r.id) {
      if (owns(data.fxOwned, r.id)) return null;
      data.fxOwned.push({ id: r.id });
      const f = DAT.getFx ? DAT.getFx(r.id) : null;
      return f ? f.name : r.id;
    }
    if (r.type === 'tool' && r.id) {
      const qty = Math.max(1, Math.min(20, Number(r.qty) || 1));
      data.items[r.id] = (data.items[r.id] || 0) + qty;
      const t = DAT.getTool ? DAT.getTool(r.id) : null;
      return (t ? t.name : r.id) + ' x' + qty;
    }
    return null;
  }
  // El canje del cupón ya se validó y marcó usado en la nube (cloud.js,
  // transaccional); aquí solo se aplica el resultado a la partida local,
  // igual que con los eventos.
  function applyCouponResult(res) {
    if (!res || !res.ok) return null;
    const coins = Math.max(0, Number(res.coins) || 0);
    const xp = Math.max(0, Number(res.xp) || 0);
    const rewardsIn = Array.isArray(res.rewards) ? res.rewards : [];
    if (coins) addCoins(coins);
    if (xp) addXp(xp);
    const granted = [];
    rewardsIn.forEach((r) => {
      const label = grantCatalogReward(r);
      if (label) granted.push(label);
    });
    save();
    return { coins: coins, xp: xp, items: granted };
  }
  function claimEvent(ev) {
    if (!ev || !ev.id) return null;
    if (!Array.isArray(data.eventsClaimed)) data.eventsClaimed = [];
    if (eventClaimed(ev)) return null;
    if (ev.needsAll && eventInfo(ev).prize.left) return null;
    const coins = Math.max(0, Number(ev.coins) || 0);
    const xp = Math.max(0, Number(ev.xp) || 0);
    const rewardsIn = Array.isArray(ev.rewards) ? ev.rewards : [];
    if (!coins && !xp && !rewardsIn.length) return null;
    data.eventsClaimed.push(eventKey(ev));
    if (data.eventsClaimed.length > 200) data.eventsClaimed.shift();
    if (coins) addCoins(coins);
    if (xp) addXp(xp);
    const granted = [];
    rewardsIn.forEach((r) => {
      const label = grantCatalogReward(r);
      if (label) granted.push(label);
    });
    save();
    return { coins: coins, xp: xp, items: granted };
  }
  // Meta comunitaria de un evento (reto especial): cada tramo se reclama una
  // sola vez por jugador, igual que los niveles del Pase. El progreso real
  // (cuánto ha sumado TODA la comunidad) vive en la nube; aquí solo se
  // guarda qué tramos ya cobró este jugador para no duplicar la recompensa.
  function communityTierClaimed(eventId, tierIdx) {
    if (!Array.isArray(data.communityClaimed)) data.communityClaimed = [];
    const key = eventId + ':' + tierIdx;
    return data.communityClaimed.indexOf(key) !== -1;
  }
  function claimCommunityTier(eventId, tierIdx, reward) {
    if (!eventId || !reward) return null;
    if (!Array.isArray(data.communityClaimed)) data.communityClaimed = [];
    const key = eventId + ':' + tierIdx;
    if (data.communityClaimed.indexOf(key) !== -1) return null;
    if (reward.xp) addXp(reward.xp);
    data.communityClaimed.push(key);
    if (data.communityClaimed.length > 300) data.communityClaimed.shift();
    grantReward(reward);
    save();
    return true;
  }
  // Contribución de esta partida a las metas comunitarias activas: se llama
  // una vez al terminar cada partida (ver js/game.js endRun). No concede
  // nada localmente; solo evita mandar contribuciones de partidas "vacías".
  function communityMetricValue(metric, runInfo) {
    if (!runInfo) return 0;
    if (metric === 'runs') return 1;
    if (metric === 'pipes') return Math.max(0, Math.floor(runInfo.pipes) || 0);
    if (metric === 'coins') return Math.max(0, Math.floor(runInfo.coins) || 0);
    return 0;
  }
  function adminSetStreak() {
    const now = new Date();
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    data.lastDaily = todayStr(y);
    data.dailyStreak = 6;
    save();
    return true;
  }

  /* --- Panel de administración local (v3.5.0) -------------------------
   * Rol, auditoría, sanciones y eventos se guardan en este dispositivo.
   * No conceden permisos de servidor: son herramientas de operación local. */
  function adminStore() {
    if (!data.admin || typeof data.admin !== 'object')
      data.admin = { role: 'admin', log: [], sanctions: [], events: [] };
    if (['admin', 'moderador', 'soporte'].indexOf(data.admin.role) === -1)
      data.admin.role = 'admin';
    if (!Array.isArray(data.admin.log)) data.admin.log = [];
    if (!Array.isArray(data.admin.sanctions)) data.admin.sanctions = [];
    if (!Array.isArray(data.admin.events)) data.admin.events = [];
    return data.admin;
  }
  function getAdmin() {
    const a = adminStore();
    return {
      role: a.role,
      log: a.log.slice(0, 80),
      sanctions: a.sanctions.slice(0, 80),
      events: a.events.slice(0, 40),
    };
  }
  function setAdminRole(role) {
    const r = String(role || '').toLowerCase();
    if (['admin', 'moderador', 'soporte'].indexOf(r) === -1) return adminStore().role;
    adminStore().role = r;
    adminAudit('rol', 'Rol cambiado a ' + r);
    return r;
  }
  // Auditoría: deja constancia de cada acción del panel (máx. 80 entradas).
  function adminAudit(action, detail) {
    const a = adminStore();
    a.log.unshift({
      at: Date.now(),
      action: String(action || 'accion').slice(0, 24),
      detail: String(detail || '').slice(0, 140),
      role: a.role,
    });
    if (a.log.length > 80) a.log.length = 80;
    save();
    return true;
  }
  function getAdminLog(limit) {
    const n = Math.max(1, Math.floor(num(limit) || 20));
    return adminStore().log.slice(0, n);
  }
  function addSanction(s) {
    const src = s && typeof s === 'object' ? s : {};
    const now = Date.now();
    const item = {
      id: 'sc-' + now + '-' + Math.floor(Math.random() * 1000),
      uid: String(src.uid || '').slice(0, 64),
      name: String(src.name || 'Jugador').slice(0, 16),
      type: ['aviso', 'silencio', 'suspension'].indexOf(src.type) !== -1 ? src.type : 'aviso',
      reason: String(src.reason || '').slice(0, 120),
      until: Math.max(0, Math.floor(num(src.until) || 0)),
      at: now,
    };
    const a = adminStore();
    a.sanctions.unshift(item);
    if (a.sanctions.length > 80) a.sanctions.length = 80;
    adminAudit('sancion', item.type + ' a ' + item.name + (item.reason ? ' · ' + item.reason : ''));
    return item;
  }
  function getSanctions() {
    return adminStore().sanctions.slice(0, 80);
  }
  function addEvent(ev) {
    const src = ev && typeof ev === 'object' ? ev : {};
    const now = Date.now();
    const item = {
      id: 'ev-' + now + '-' + Math.floor(Math.random() * 1000),
      name: String(src.name || 'Evento').slice(0, 32),
      desc: String(src.desc || '').slice(0, 140),
      kind:
        ['temporada', 'reto', 'bonus', 'comunidad'].indexOf(src.kind) !== -1
          ? src.kind
          : 'comunidad',
      start: Math.max(0, Math.floor(num(src.start) || now)),
      end: Math.max(0, Math.floor(num(src.end) || 0)),
      at: now,
    };
    const a = adminStore();
    a.events.unshift(item);
    if (a.events.length > 40) a.events.length = 40;
    adminAudit('evento', item.name);
    return item;
  }
  function getEvents() {
    return adminStore().events.slice(0, 40);
  }

  /* --- Desafío diario 🌙 --- */
  // El panel puede publicar el reto del día (semilla, objetivo y recompensa).
  // Sin conexión se usa el desafío local de siempre.
  let remoteDaily = null;
  function setRemoteDailyChallenge(c) {
    if (!c || c.active === false || c.date !== todayStr(new Date())) {
      remoteDaily = null;
      return null;
    }
    remoteDaily = {
      date: c.date,
      seed: Math.max(1, Math.floor(Number(c.seed) || 1)),
      target: Math.max(1, Math.floor(Number(c.target) || 30)),
      coins: Math.max(0, Math.floor(Number(c.coins) || 0)),
      mode: ['zen', 'boss', 'wind'].indexOf(c.mode) !== -1 ? c.mode : '',
    };
    return Object.assign({}, remoteDaily);
  }
  function getRemoteDailyChallenge() {
    return remoteDaily ? Object.assign({}, remoteDaily) : null;
  }

  function chalToday() {
    const today = todayStr(new Date());
    if (data.dailyC.date !== today) {
      data.dailyC.date = today;
      data.dailyC.best = 0;
      data.dailyC.played = false;
      save();
    }
    return data.dailyC;
  }
  function challengePlayedToday() {
    return chalToday().played === true;
  }
  function recordChallenge(score) {
    const dc = chalToday();
    const isBest = score > dc.best;
    const firstRunToday = !dc.played; // solo cuenta 1 semilla por día (logros de constancia)
    if (isBest) dc.best = score;
    dc.played = true;
    if (firstRunToday) {
      data.stats.challengePlayed = (data.stats.challengePlayed || 0) + 1;
      data.stats.seedDays = (data.stats.seedDays || 0) + 1;
    }
    const today = todayStr(new Date());
    if (!data.dailyH[today] || score > data.dailyH[today]) data.dailyH[today] = score;
    const localBonus = score >= 35 ? 150 : score >= 15 ? 75 : score >= 5 ? 30 : 5;
    const bonus = remoteDaily
      ? Math.max(1, Math.round(remoteDaily.coins * Math.min(1, score / remoteDaily.target)))
      : localBonus;
    addCoins(bonus);
    save();
    return { bonus: bonus, best: dc.best, isBest: isBest, score: score };
  }
  /* --- Rompe récords 🎯: récord personal de enemigos eliminados --- */
  function killRecord() {
    return {
      best: Math.max(0, Math.floor(data.stats.recordBest || 0)),
      name: data.stats.recordName || '',
      runs: Math.max(0, Math.floor(data.stats.recordRuns || 0)),
      total: Math.max(0, Math.floor(data.stats.recordKills || 0)),
    };
  }
  function recordKillsRun(kills) {
    const k = Math.max(0, Math.floor(num(kills)));
    const prev = Math.max(0, Math.floor(data.stats.recordBest || 0));
    const name = data.profile.name || 'Jugador';
    data.stats.recordRuns = (data.stats.recordRuns || 0) + 1;
    data.stats.recordKills = (data.stats.recordKills || 0) + k;
    const isRecord = k > prev;
    if (isRecord) {
      data.stats.recordBest = k;
      data.stats.recordName = name;
    }
    save();
    return {
      prev: prev,
      next: Math.max(prev, k),
      kills: k,
      isRecord: isRecord,
      name: isRecord ? name : data.stats.recordName || name,
    };
  }

  function dailyHistory() {
    const o = data.dailyH || {};
    return Object.keys(o)
      .sort()
      .slice(-7)
      .map((k) => ({ key: k, best: o[k] }));
  }
  function seedToday() {
    const now = new Date();
    const p = (n) => (n < 10 ? '0' : '') + n;
    return now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());
  }

  /* --- Replay 🎬 --- */
  function storeReplay(score, seed, taps, mapId) {
    const payload = {
      score: score,
      seed: seed,
      taps: (taps || []).slice(0, 5000),
      date: Date.now(),
      map: mapId,
    };
    if (!data.replay) {
      data.replay = payload;
      save();
      return true;
    }
    if (score > data.replay.score) {
      data.replay = payload;
      save();
      return true;
    }
    // a igual puntuación gana el vuelo más largo (más aleteos grabados), el otro descarta
    if (score === data.replay.score && payload.taps.length > (data.replay.taps || []).length) {
      data.replay = payload;
      save();
      return true;
    }
    return false;
  }
  function getReplay() {
    return data.replay;
  }
  function markReplayWatched() {
    data.stats.replaysWatched = (data.stats.replaysWatched || 0) + 1;
    save();
  }

  /* --- Misiones diarias/semanales 📋 --- */
  function dzi() {
    const today = todayStr(new Date());
    if (data.dailyM.date !== today) {
      data.dailyM.date = today;
      data.dailyM.claimed = [];
      // base de hoy: las misiones cuentan el progreso DESDE hoy (sin reciclable infinito)
      const nb = {};
      DAT.MISSIONS.forEach((m) => {
        if (!m.weekly && !m.special) nb[m.id] = m.metric(SAVE) || 0;
      });
      data.dailyBase = nb;
      save();
    }
    return data.dailyM;
  }
  function weekStr(d) {
    const c = new Date(d);
    const wd = (c.getDay() + 6) % 7; // lunes = 0
    c.setDate(c.getDate() - wd);
    return todayStr(c);
  }
  function wz() {
    const w = weekStr(new Date());
    if (data.weeklyM.week !== w) {
      data.weeklyM.week = w;
      data.weeklyM.claimed = [];
      // base de la semana: el progreso semanal arranca en 0 al rotar
      const nb = {};
      DAT.MISSIONS.forEach((m) => {
        if (m.weekly && !m.special) nb[m.id] = m.metric(SAVE) || 0;
      });
      data.weeklyBase = nb;
      save();
    }
    return data.weeklyM;
  }
  function missionBase(m) {
    const store = m.special ? data.specialBase : m.weekly ? data.weeklyBase : data.dailyBase;
    return (store || {})[m.id] || 0;
  }
  function missionProgress(m) {
    return Math.max(0, (m.metric(SAVE) || 0) - missionBase(m));
  }
  function missionDoneToday(m) {
    if (m.special) {
      if (!data.specialM || !Array.isArray(data.specialM.claimed)) data.specialM = { claimed: [] };
      return data.specialM.claimed.indexOf(m.id) !== -1;
    }
    const z = m.weekly ? wz() : dzi();
    return z.claimed.indexOf(m.id) !== -1;
  }
  function claimMission(m) {
    if (missionDoneToday(m) || missionProgress(m) < m.target) return null;
    if (m.special) {
      if (!data.specialM || !Array.isArray(data.specialM.claimed)) data.specialM = { claimed: [] };
      data.specialM.claimed.push(m.id);
    } else {
      (m.weekly ? wz() : dzi()).claimed.push(m.id);
    }
    grantReward(m.reward);
    data.stats.missionsDone = (data.stats.missionsDone || 0) + 1;
    save();
    return m;
  }
  function grantReward(r) {
    if (typeof r === 'number') {
      addCoins(r);
      return;
    }
    if (r && r.coins) addCoins(r.coins);
    if (r && r.parts) addParts(r.parts);
    if (r && r.item) data.items[r.item] = (data.items[r.item] || 0) + r.n;
    if (r && r.shields) data.shields = shieldCount() + Math.max(0, Math.floor(num(r.shields)));
    if (r && r.hat && !owns(data.hatsOwned, r.hat)) {
      data.hatsOwned.push({ id: r.hat });
      if (!data.hat) data.hat = r.hat;
    }
    if (r && r.fx && !owns(data.fxOwned, r.fx)) {
      data.fxOwned.push({ id: r.fx });
      if (!data.fx || data.fx === 'fx-none') data.fx = r.fx;
    }
    if (r && r.map && !owns(data.mapsOwned, r.map)) {
      data.mapsOwned.push({ id: r.map });
      if (!data.map || data.map === 'day') data.map = r.map;
    }
    if (r && r.skin && !owns(data.skinsOwned, r.skin)) {
      data.skinsOwned.push({ id: r.skin });
    }
    // Pases armados desde el panel: varios objetos de catálogo a la vez.
    if (r && Array.isArray(r.items)) {
      r.items.forEach((it) => grantCatalogReward(it));
    }
  }

  /* --- Pase de Vuelo 🎫 (rota automáticamente por temporada real) --- */
  function ensurePassSeason() {
    const k = DAT.seasonKey();
    if (data.passSeason !== k) {
      data.passSeason = k;
      data.passClaimed = [];
      // 3.14.0: el pase solo cuenta la XP ganada DESDE que empezó la
      // temporada, no toda la XP acumulada en la vida de la cuenta. Sin
      // esta base, cualquier jugador con algo de nivel completaba el pase
      // entero al instante apenas rotaba la temporada, porque su XP total
      // de siempre ya superaba todos los umbrales. Al guardar la base aquí,
      // cada temporada hay que ganar de nuevo la XP de cada tramo.
      data.passSeasonBaseXp = totalXp();
      // El Pase Prémium es por temporada: al rotar hay que comprarlo de nuevo.
      data.passPremiumSeason = '';
      data.passPremiumClaimed = [];
      save();
    }
  }
  function totalXp() {
    let sum = 0;
    for (let l = 1; l < data.level; l++) sum += xpFor(l);
    return sum + data.xp;
  }
  // XP "de esta temporada" para el Pase de Vuelo / Pase Prémium (ver nota en
  // ensurePassSeason). Si una partida vieja todavía no tiene la base
  // guardada (se actualizó a mitad de temporada), se usa 0 solo por esta
  // vez: no le quita de golpe el progreso ya ganado, y en la próxima
  // rotación ya queda con su propia base correcta.
  function passSeasonXp() {
    return Math.max(0, totalXp() - (data.passSeasonBaseXp || 0));
  }
  function passReached() {
    ensurePassSeason();
    const tiers = DAT.passTiers();
    const tx = passSeasonXp();
    let i = -1;
    tiers.forEach((t, idx) => {
      if (tx >= t.xp) i = idx;
    });
    return i + 1;
  }
  function passClaimedCount() {
    return (data.passClaimed || []).length;
  }
  function claimPassTier(idx) {
    ensurePassSeason();
    const tiers = DAT.passTiers();
    if (idx < 0 || idx >= tiers.length) return null;
    if (data.passClaimed.indexOf(idx) !== -1) return null;
    if (passSeasonXp() < tiers[idx].xp) return null;
    data.passClaimed.push(idx);
    grantReward(tiers[idx].reward);
    save();
    return tiers[idx];
  }
  function passSeasonName() {
    const si = DAT.seasonIndex();
    const s = DAT.SEASONS[si];
    return s.icon + ' ' + s.pass.name + ' · ' + DAT.seasonKey();
  }

  /* --- Pase Prémium: compra por temporada y recompensas exclusivas --- */
  function passPremiumActive() {
    ensurePassSeason();
    return data.passPremiumSeason === DAT.seasonKey();
  }
  function passPremiumReached() {
    return passPremiumActive() ? passReached() : 0;
  }
  function passPremiumClaimedCount() {
    return (data.passPremiumClaimed || []).length;
  }
  function buyPassPremium() {
    ensurePassSeason();
    if (passPremiumActive()) return { ok: false, msg: 'active' };
    const price = DAT.passPremiumPrice();
    if (data.coins < price) return { ok: false, msg: 'no_money' };
    data.coins -= price;
    data.stats.spent = (data.stats.spent || 0) + price;
    data.passPremiumSeason = DAT.seasonKey();
    data.passPremiumClaimed = [];
    pushHistory('pase', 'Pase Prémium ' + DAT.seasonKey(), price + ' 🪙');
    save();
    return { ok: true, price };
  }
  function premiumRewardOwned(r) {
    if (!r) return false;
    if (r.skin) return owns(data.skinsOwned, r.skin);
    if (r.hat) return owns(data.hatsOwned, r.hat);
    if (r.fx) return owns(data.fxOwned, r.fx);
    if (r.map) return owns(data.mapsOwned, r.map);
    // La Reliquia del Pase es permanente: si ya se tiene, reclamarla de nuevo
    // se convierte en monedas en lugar de sumar stock infinito. Los objetos
    // consumibles (si alguna vez se añaden) sí deben acumularse.
    if (r.item) {
      const tool = DAT.getTool(r.item);
      return !!(tool && tool.permanent && ((data.items && data.items[r.item]) || 0) > 0);
    }
    return false;
  }
  function claimPassPremiumTier(idx) {
    ensurePassSeason();
    if (!passPremiumActive()) return null;
    const tiers = DAT.passPremiumTiers();
    if (idx < 0 || idx >= tiers.length) return null;
    if (data.passPremiumClaimed.indexOf(idx) !== -1) return null;
    if (passSeasonXp() < tiers[idx].xp) return null;
    const rw = tiers[idx].reward;
    let converted = false;
    if (premiumRewardOwned(rw)) {
      addCoins(250);
      converted = true;
    } // repetido → 250 🪙
    else grantReward(rw);
    data.passPremiumClaimed.push(idx);
    save();
    return {
      reward: converted ? { coins: 250 } : rw,
      converted: converted,
      tier: tiers[idx],
    };
  }
  function claimPassPremiumAll() {
    ensurePassSeason();
    if (!passPremiumActive()) return 0;
    const tiers = DAT.passPremiumTiers();
    let n = 0;
    tiers.forEach((t, idx) => {
      if (data.passPremiumClaimed.indexOf(idx) === -1 && passSeasonXp() >= t.xp) {
        if (claimPassPremiumTier(idx)) n++;
      }
    });
    return n;
  }

  /* --- Temporada 2026 🗓 (misma XP del jugador) --- */
  function seasonReached() {
    const tx = totalXp();
    let i = -1;
    DAT.SEASON_TIERS.forEach((t, idx) => {
      if (tx >= t.xp) i = idx;
    });
    return i + 1;
  }
  function seasonClaimCount() {
    return (data.seasonClaimed || []).length;
  }
  function claimSeasonTier(idx) {
    if (idx < 0 || idx >= DAT.SEASON_TIERS.length) return null;
    if (data.seasonClaimed.indexOf(idx) !== -1) return null;
    if (totalXp() < DAT.SEASON_TIERS[idx].xp) return null;
    data.seasonClaimed.push(idx);
    grantReward(DAT.SEASON_TIERS[idx].reward);
    save();
    return DAT.SEASON_TIERS[idx];
  }

  /* --- Helpers admin --- */
  function setLevel(n) {
    const v = Math.floor(Number(n));
    data.level = Math.min(999, Math.max(1, isNaN(v) ? 1 : v));
    data.xp = 0;
    save();
    return data.level;
  }
  function claimPassAll() {
    ensurePassSeason();
    const tiers = DAT.passTiers();
    let n = 0;
    tiers.forEach((t, idx) => {
      if (data.passClaimed.indexOf(idx) === -1 && passSeasonXp() >= t.xp) {
        data.passClaimed.push(idx);
        grantReward(t.reward);
        n++;
      }
    });
    if (n) save();
    return n;
  }
  function claimSeasonAll() {
    let n = 0;
    DAT.SEASON_TIERS.forEach((t, idx) => {
      if (data.seasonClaimed.indexOf(idx) === -1 && totalXp() >= t.xp) {
        data.seasonClaimed.push(idx);
        grantReward(t.reward);
        n++;
      }
    });
    if (n) save();
    return n;
  }

  /* --- Reset --- */
  function reset() {
    const nm = data && data.profile ? cleanName(data.profile.name) : '';
    const created = data && data.profile ? num(data.profile.created) : 0;
    data = defaults();
    if (nm) data.profile.name = nm; // el nombre elegido se conserva
    if (created > 0) data.profile.created = created;
    ensureIdentity();
    ensurePassSeason();
    save();
    return data;
  }

  /* --- Nido / huevos / decoración 🪺 --- */
  function nestDecor() {
    return data.nest.decor || defaults().nest.decor;
  }
  function isDecorOwned(id) {
    return owns(data.nest.decorOwned, id);
  }
  function buyDecor(id) {
    if (maintenanceShop)
      return {
        ok: false,
        msg: maintMsg('La tienda está en mantenimiento. Vuelve en un rato.'),
      };
    const d = DAT.getDecor(id);
    if (!d) return { ok: false, msg: 'No existe' };
    if (d.adminDisabled) return { ok: false, msg: 'No disponible' };
    if (d.theme && !DAT.themeActive(d.theme))
      return { ok: false, msg: 'Fuera de temporada' };
    if (owns(data.nest.decorOwned, id)) return { ok: false, msg: 'Ya lo tienes' };
    if (data.coins < d.price) return { ok: false, msg: 'no_money' };
    data.coins -= d.price;
    data.stats.spent = (data.stats.spent || 0) + d.price;
    data.nest.decorOwned.push(id);
    pushHistory('compra', d.name, d.price + ' 🪙');
    save();
    if (window.CLOUD && typeof CLOUD.recordPurchase === 'function')
      CLOUD.recordPurchase('decor', d.id || id, d.price);
    return { ok: true, item: d };
  }
  function equipDecor(cat, id) {
    const d = DAT.getDecor(id);
    if (!d || d.cat !== cat) return false;
    if (!owns(data.nest.decorOwned, id)) return false;
    data.nest.decor[cat] = id;
    save();
    return true;
  }

  /* Huevos: empiezan a incubar con tiempo real (Date.now) y continúan
     aunque no vuelvas a jugar; eclosionan solos cuando pasa el tiempo. */
  const NEST_MAX_EGGS = 2; // huevos incubando a la vez
  function eggSlotsFree() {
    return Math.max(0, NEST_MAX_EGGS - (data.nest.eggs || []).length);
  }
  function eggIncubating() {
    return (data.nest.eggs || []).map((e) => ({
      id: e.id,
      start: e.start,
      dur: e.dur,
      done: e.start + e.dur - Date.now() <= 0,
      leftMs: Math.max(0, e.start + e.dur - Date.now()),
      pct: e.dur ? Math.min(100, Math.round(((Date.now() - e.start) / e.dur) * 100)) : 0,
    }));
  }
  function buyEgg(id) {
    const def = DAT.getEgg(id);
    if (!def) return { ok: false, msg: 'No existe' };
    if (def.adminDisabled) return { ok: false, msg: 'No disponible' };
    if ((data.nest.eggs || []).length >= NEST_MAX_EGGS)
      return { ok: false, msg: 'Incubadora llena: 2 huevos como máximo 🥚' };
    if (data.coins < def.price) return { ok: false, msg: 'no_money' };
    const pool = DAT.eggPool(SAVE);
    if (!pool.length) return { ok: false, msg: 'Ya tienes todas las aves y estelas 🎉' };
    // el premio no se decide hasta eclosionar (determinista con el id, pero variado)
    data.coins -= def.price;
    data.stats.spent = (data.stats.spent || 0) + def.price;
    data.nest.eggs.push({
      id: def.id,
      start: Date.now(),
      dur: def.mins * 60000,
    });
    pushHistory('compra', def.name, def.price + ' 🪙 · incubando');
    save();
    return { ok: true, item: def };
  }
  function hatchEgg(idx) {
    const eggs = data.nest.eggs || [];
    const e = eggs[idx];
    if (!e) return null;
    if (e.start + e.dur - Date.now() > 0) return null; // aún no está listo
    const pool = DAT.eggPool(SAVE);
    eggs.splice(idx, 1);
    if (!pool.length) {
      data.coins += 100; // consolación: ya lo tienes todo
      save();
      return { kind: 'coins', amount: 100 };
    }
    const r = pool[Math.floor(Math.random() * pool.length)];
    const item = r.kind === 'skin' ? DAT.getSkin(r.item.id) : DAT.getFx(r.item.id);
    if (r.kind === 'skin') {
      if (!owns(data.skinsOwned, r.item.id)) data.skinsOwned.push({ id: r.item.id });
      if (!data.skin) data.skin = r.item.id;
    } else {
      if (!owns(data.fxOwned, r.item.id)) data.fxOwned.push({ id: r.item.id });
      if (!data.fx || data.fx === 'fx-none') data.fx = r.item.id;
    }
    save();
    return { kind: r.kind, item: item };
  }

  function get() {
    return data;
  }

  /* --- Copia de seguridad manual: exportar e importar el progreso --- */
  function exportData() {
    return JSON.stringify({ app: 'pio-vuelo', v: 1, exported: Date.now(), data: data }, null, 2);
  }
  function importData(text) {
    let parsed;
    try {
      parsed = JSON.parse(String(text || ''));
    } catch (e) {
      return { ok: false, msg: 'json' };
    }
    const obj = parsed && typeof parsed === 'object' && parsed.data ? parsed.data : parsed;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, msg: 'formato' };
    // Rechaza archivos que no parezcan un guardado de Pío Vuelo.
    if (typeof obj.coins !== 'number' || !obj.stats || typeof obj.stats !== 'object' || !obj.set) {
      return { ok: false, msg: 'formato' };
    }
    try {
      localStorage.setItem(KEY + '_import_bak', localStorage.getItem(KEY) || '');
      localStorage.setItem(KEY, JSON.stringify(obj));
    } catch (e) {
      return { ok: false, msg: 'storage' };
    }
    load();
    return { ok: true };
  }

  const SAVE = {
    load,
    save,
    get,
    defaults,
    exportData,
    importData,
    applyPanelOps,
    addCoins,
    spendCoins,
    addXp,
    xpFor,
    xpAmount,
    partsCount,
    addParts,
    spendParts,
    skinXp,
    addSkinXp,
    skinStage,
    openBox,
    endRun,
    setCombo,
    buy,
    equip,
    checkAch,
    setSetting,
    reset,
    owns,
    buyTool,
    itemCount,
    toolLevel,
    toolUpPrice,
    toolUpParts,
    upToolLevel,
    toolModeVal,
    toolEquipped,
    toolEquipList,
    equipTool,
    unequipTool,
    MAX_TOOL_EQUIP,
    setToolMode,
    noteToolUse,
    toolMaxDur,
    toolWear,
    toolDur,
    toolDurInfo,
    toolUsable,
    wearTool,
    toolRepairCost,
    repairTool,
    toolStats,
    getHistory,
    resetSettings,
    defaultSettings,
    finishTutorial,
    markRegistrationPrompted,
    unlockAll,
    giveTools,
    giveAllUpg,
    achAll,
    chalReset,
    adminSetStreak,
    getAdmin,
    setAdminRole,
    adminAudit,
    getAdminLog,
    addSanction,
    getSanctions,
    addEvent,
    getEvents,
    dailyInfo,
    dailyReward,
    claimDaily,
    claimEvent,
    applyCouponResult,
    eventClaimed,
    trackEvents,
    eventInfo,
    eventsReady,
    claimEventMission,
    tourState,
    tourNote,
    claimTour,
    setEventBoost,
    getEventBoost,
    isShopMaintenance,
    isMapMaintenance,
    goldenChance,
    equipEventMap,
    ensureMapOwnershipOrFallback,
    communityTierClaimed,
    claimCommunityTier,
    communityMetricValue,
    addBest,
    challengePlayedToday,
    recordChallenge,
    dailyHistory,
    seedToday,
    killRecord,
    recordKillsRun,
    levelReward,
    lastLevelUps,
    getTuning,
    setTuning,
    storeReplay,
    getReplay,
    markReplayWatched,
    missionProgress,
    missionDoneToday,
    claimMission,
    totalXp,
    passSeasonXp,
    passReached,
    passClaimedCount,
    claimPassTier,
    passSeasonName,
    passPremiumActive,
    passPremiumReached,
    passPremiumClaimedCount,
    buyPassPremium,
    claimPassPremiumTier,
    claimPassPremiumAll,
    premiumRewardOwned,
    seasonReached,
    seasonClaimCount,
    claimSeasonTier,
    setLevel,
    claimPassAll,
    claimSeasonAll,
    nestDecor,
    isDecorOwned,
    buyDecor,
    themeInfo,
    recordH2H,
    getH2H,
    themeAddCoins,
    weekKeyOf,
    clanAddCoins,
    clanInfo,
    albumFind,
    albumInfo,
    albumClaim,
    claimClanReward,
    claimThemeTier,
    buyTheme,
    equipDecor,
    eggSlotsFree,
    eggIncubating,
    buyEgg,
    hatchEgg,
    // perfil, ranking local y escudos persistentes
    getProfile,
    rename,
    setProfileName,
    checkName,
    nameKey,
    randomName,
    cleanName,
    leaderboard,
    shieldCount,
    addShield,
    useShield,
    getRadar,
    setRadar,
    resetRadar,
    getGoalPipes,
    setGoalPipes,
    getMatches,
    logMatch,
    normalizeRadar,
    GOAL_PIPES,
    lastSaveError,
    lastLoadError,
    applyRemoteConfig,
    setRemoteDailyChallenge,
    getRemoteDailyChallenge,
  };
  return SAVE;
})();
