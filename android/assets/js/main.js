/* Arranque: carga, entrada, botones y puente con Android */
window.APP = (function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  /* --- Carga con barra de progreso --- */
  const TIPS = [
    'Toca la pantalla para hacer volar a Pío.',
    'Cruza entre los tubos para sumar puntos.',
    'Recoge monedas 💰 para la tienda.',
    'Cada 8 puntos el juego se vuelve más rápido.',
    '¡Cuidado! Un solo choque acaba la partida.',
    'Esquiva tubos y enemigos: no hay segundas oportunidades.',
    'Atrapa poder: ✨ doble puntos, 💰 doble monedas, 🧲 imán y ⏳ cámara lenta.',
    'Modo JEFE 👹: vence al jefe antes de que se acabe el tiempo.',
    'Desbloquea mapas alcanzando nuevos récords.',
    'El desafío del día 🌙 cambia cada día: ¡vuelve mañana!',
  ];

  function runLoading() {
    UI.showLoading();
    let p = 0;
    let tipIdx = 0;
    const tipEl = $('loadTip');
    const fill = $('loadFill');
    tipEl.textContent = TIPS[0];
    const iv = setInterval(() => {
      p += 4 + Math.random() * 9;
      if (p >= 100) {
        p = 100;
        clearInterval(iv);
        finishLoading();
        return;
      }
      fill.style.width = Math.min(100, p) + '%';
      if (Math.random() < 0.18) {
        tipIdx = (tipIdx + 1) % TIPS.length;
        tipEl.textContent = TIPS[tipIdx];
      }
      // carga "real" del logo animado
      drawLoadBird(p / 100);
    }, 60);
  }

  function drawLoadBird(progress) {
    const c = $('loadBird').getContext('2d');
    c.clearRect(0, 0, 120, 100);
    const skin = DAT.getSkin('classic');
    const flap = 0.5 + 0.4 * Math.sin(Date.now() / 90);
    ENTS.drawBird(c, 60, 50, {
      skin,
      hat: null,
      t: Date.now() / 700,
      wingPhase: flap,
      squash: 1,
      rot: Math.sin(Date.now() / 200) * 0.08,
      r: 20,
    });
  }

  /* --- Avisos reales de la nube (récords superados y panel admin) --- */
  let notificationStop = null;
  let banStop = null;
  const seenNotifications = new Set();
  function startNotifications() {
    if (!window.CLOUD || typeof CLOUD.watchNotifications !== 'function') return;
    if (notificationStop) {
      try {
        notificationStop();
      } catch (e) {}
      notificationStop = null;
    }
    notificationStop = CLOUD.watchNotifications(function (list) {
      let shown = 0;
      (list || [])
        .slice()
        .reverse()
        .forEach(function (n) {
          if (!n || !n.id || n.read === true || seenNotifications.has(n.id) || shown >= 3) return;
          shown++;
          seenNotifications.add(n.id);
          const title = String(n.title || 'Pío Vuelo').slice(0, 64);
          const body = String(n.body || '').slice(0, 160);
          const icon = n.type === 'record' ? '🏆 ' : n.type === 'event' ? '🎪 ' : '🔔 ';
          UI.toast(
            icon + title + (body ? ' · ' + body : ''),
            n.type === 'record' ? 'good' : 'info',
          );
          if (typeof CLOUD.markNotificationRead === 'function') {
            CLOUD.markNotificationRead(n.id);
          }
        });
    });
  }

  // El panel puede bloquear una cuenta en tiempo real. Si el jugador está
  // volando, lo devolvemos al menú y mostramos el motivo.
  function applyBanState(ban) {
    const b =
      ban && ban.active
        ? { active: true, reason: String(ban.reason || '') }
        : { active: false, reason: '' };
    if (UI.setRemoteState) UI.setRemoteState({ ban: b });
    if (b.active) {
      UI.toast('⛔ Tu cuenta está bloqueada' + (b.reason ? ': ' + b.reason : ''), 'warning');
      if (G.isPlay && G.isPlay()) {
        try {
          G.goMenu();
        } catch (e) {}
      }
    }
    if (UI.refreshHome) UI.refreshHome();
  }

  function startBanWatch() {
    if (!window.CLOUD || typeof CLOUD.watchMyBan !== 'function') return;
    if (banStop) {
      try {
        banStop();
      } catch (e) {}
      banStop = null;
    }
    banStop = CLOUD.watchMyBan(applyBanState);
  }

  // Lo que el equipo entrega o cambia en el progreso llega con el juego abierto.
  let accountStop = null;
  function startAccountWatch() {
    if (!window.CLOUD || typeof CLOUD.watchMyAccount !== 'function') return;
    if (accountStop) accountStop();
    accountStop = CLOUD.watchMyAccount(showPanelGrant);
  }
  function showPanelGrant() {
    UI.toast('🎁 El equipo actualizó tu progreso', 'good');
    rerenderOpenScreenIfAny();
    if (UI.refreshHome) UI.refreshHome();
  }

  function localDateStr() {
    const d = new Date();
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  }

  // El estado remoto se relee cada 45 s: cada aviso del panel se muestra una
  // sola vez, y vuelve a salir solo si cambia su texto.
  let lastConfigNotice = '';
  function showConfigNotices(cfg) {
    const maint = cfg && cfg.maintenance
      ? '🛠️ ' + (cfg.maintenanceMsg || 'Mantenimiento en curso. Algunas funciones pueden fallar.')
      : '';
    const notice = cfg && cfg.notice ? '📢 ' + String(cfg.notice).slice(0, 120) : '';
    const sig = maint + '|' + notice;
    if (sig === lastConfigNotice) return;
    lastConfigNotice = sig;
    if (maint) UI.toast(maint, 'warning');
    if (notice) UI.toast(notice, 'info');
  }

  // Multiplicador de monedas de los eventos activos (1 si el panel apagó los eventos).
  function applyEventBoost() {
    if (typeof SAVE.setEventBoost !== 'function' || !UI.activeRemoteEvents) return;
    const evs = UI.activeRemoteEvents();
    const top = (k) => evs.reduce((m, e) => Math.max(m, Number(e[k]) || 1), 1);
    SAVE.setEventBoost(top('mult'), top('xpMult'));
    SAVE.trackEvents(evs);
  }

  // Catálogo del panel. Se guarda la última copia en el dispositivo para
  // aplicarla antes de leer el progreso: los objetos creados desde el panel no
  // existen en el código del juego y, sin esto, se perderían al reabrir.
  const CATALOG_KEY = 'piovuelo_catalogo_panel';
  let lastCatalog = null;
  let catalogLive = false;
  function applyCatalog(catalog, cfg) {
    if (!catalog || !window.DAT || typeof DAT.applyAdminCatalog !== 'function') return;
    lastCatalog = catalog;
    const on = !cfg || !cfg.features || cfg.features.catalog !== false;
    DAT.applyAdminCatalog(on ? catalog : createdOnly(catalog));
    try {
      localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog));
    } catch (e) {}
  }
  // Con el catálogo remoto apagado rigen los valores de fábrica, pero lo que
  // ya compró un jugador debe seguir existiendo (oculto en la tienda).
  function createdOnly(catalog) {
    const out = {};
    DAT.applyAdminCatalog({});
    [['skins', DAT.SKINS], ['hats', DAT.HATS], ['effects', DAT.EFFECTS]].forEach((p) => {
      out[p[0]] = {};
      Object.keys(catalog[p[0]] || {}).forEach((id) => {
        if (!p[1].some((x) => x.id === id))
          out[p[0]][id] = Object.assign({}, catalog[p[0]][id], { enabled: false });
      });
    });
    return out;
  }
  function applyCachedCatalog() {
    try {
      const c = JSON.parse(localStorage.getItem(CATALOG_KEY) || 'null');
      if (c && typeof c === 'object') applyCatalog(c, null);
    } catch (e) {}
  }

  // Configuración global, eventos activos y bloqueo publicados por el panel.
  async function refreshRemoteState() {
    if (!window.CLOUD || typeof CLOUD.configured !== 'function' || !CLOUD.configured()) return;
    try {
      // Cada dato se aplica en cuanto se lee: si se esperara al final, un cambio
      // en vivo llegado mientras tanto quedaría pisado por la lectura vieja.
      if (typeof CLOUD.fetchAppConfig === 'function') await CLOUD.fetchAppConfig(true);
      let cfg = CLOUD.getAppConfig();
      SAVE.applyRemoteConfig(cfg);
      if (UI.setRemoteState) UI.setRemoteState({ config: cfg });
      let events =
        typeof CLOUD.fetchActiveEvents === 'function' ? await CLOUD.fetchActiveEvents(8) : [];
      if (events && UI.setRemoteState) {
        const ids = (l) => l.map((e) => e.id + (e.win ? e.win.start : '')).join();
        const changed = ids(events) !== ids(UI.activeRemoteEvents());
        UI.setRemoteState({ events: events });
        // Empezó o terminó un evento con la pantalla abierta.
        if (changed && UI.current && UI.current() === 'events') rerenderOpenScreenIfAny();
      } else events = UI.activeRemoteEvents();
      applyEventBoost();
      const ban = typeof CLOUD.getMyBan === 'function' ? await CLOUD.getMyBan() : { active: false };
      if (UI.setRemoteState) UI.setRemoteState({ ban: ban || { active: false } });
      if (ban && ban.active) applyBanState(ban);
      const daily =
        typeof CLOUD.fetchDailyChallenge === 'function'
          ? await CLOUD.fetchDailyChallenge(localDateStr())
          : null;
      if (typeof SAVE.setRemoteDailyChallenge === 'function') SAVE.setRemoteDailyChallenge(daily);
      // Mapa exclusivo de eventos con reto especial: si el evento que lo
      // concedía ya no está activo, se revierte el mapa equipado si hace
      // falta (ver SAVE.equipEventMap / js/ui.js renderMaps).
      if (typeof SAVE.ensureMapOwnershipOrFallback === 'function') {
        const exclusiveIds = (events || []).map((e) => e.exclusiveMapId).filter(Boolean);
        SAVE.ensureMapOwnershipOrFallback(exclusiveIds);
      }
      // Con la escucha en vivo ya activa no hace falta releer todo el catálogo.
      if (!catalogLive && typeof CLOUD.fetchAdminCatalog === 'function') {
        const catalog = await CLOUD.fetchAdminCatalog();
        if (!catalogLive) applyCatalog(catalog, CLOUD.getAppConfig());
      }
      if (
        typeof CLOUD.fetchActiveSeason === 'function' &&
        window.DAT &&
        typeof DAT.applyAdminSeason === 'function'
      ) {
        const season = await CLOUD.fetchActiveSeason();
        DAT.applyAdminSeason(season);
      }
      cfg = CLOUD.getAppConfig();
      if (UI.setRemoteState) UI.setRemoteState({ config: cfg });
      showConfigNotices(cfg);
      if (UI.refreshHome) UI.refreshHome();
    } catch (e) {
      /* sin red: se juega igual */
    }
  }

  // Lo que se configura en el panel de admin (precios, catálogo, eventos,
  // dificultades, avisos) debe notarse en el juego sin tener que reiniciarlo.
  // Antes solo se leía una vez al arrancar; ahora se refresca sola cada rato
  // mientras la pestaña está activa (se pausa en segundo plano para no gastar
  // batería/datos sin necesidad).
  let remoteRefreshTimer = null;
  let lastRemoteRefreshAt = 0;
  function throttledRefreshRemoteState() {
    const now = Date.now();
    if (now - lastRemoteRefreshAt < 8000) return; // evita ráfagas si se abre/cierra rápido
    lastRemoteRefreshAt = now;
    refreshRemoteState();
  }
  function startRemoteRefreshLoop() {
    if (remoteRefreshTimer) return;
    window.addEventListener('piovuelo:eventend', refreshRemoteState);
    remoteRefreshTimer = setInterval(() => {
      if (!document.hidden) throttledRefreshRemoteState();
    }, 45000);
    window.addEventListener('piovuelo:openstore', throttledRefreshRemoteState);
  }

  // Si hay una pantalla de tienda/mapas/pase/eventos abierta cuando llega un
  // cambio en vivo del panel, se vuelve a dibujar con los datos nuevos al
  // instante (en vez de esperar a que el jugador la cierre y la reabra).
  function rerenderOpenScreenIfAny() {
    if (window.UI && UI.refreshOpenPanel) UI.refreshOpenPanel();
  }

  // Tiempo real: todo lo que se cree/edite/active en el panel de admin se
  // aplica en el juego en cuanto Firestore lo propaga, sin esperar al
  // refresco periódico (que se deja como red de seguridad) ni recargar la
  // página. Extiende el mismo patrón de watch* ya usado por las notificaciones
  // y el estado de baneo (ver startNotifications/startBanWatch).
  let liveSyncStarted = false;
  function startLiveAdminSync() {
    if (liveSyncStarted) return;
    if (!window.CLOUD || typeof CLOUD.configured !== 'function' || !CLOUD.configured()) return;
    liveSyncStarted = true;
    let firstConfig = true;
    if (typeof CLOUD.watchAppConfig === 'function') {
      CLOUD.watchAppConfig((cfg) => {
        if (cfg && typeof SAVE.applyRemoteConfig === 'function') SAVE.applyRemoteConfig(cfg);
        if (UI.setRemoteState) UI.setRemoteState({ config: cfg || {} });
        applyEventBoost();
        applyCatalog(lastCatalog, cfg);
        // El primer aviso llega justo al conectar (refreshRemoteState() ya
        // mostró el mantenimiento/aviso en el arranque); solo se avisa de
        // nuevo si cambia mientras se está jugando.
        if (!firstConfig) {
          showConfigNotices(cfg);
          rerenderOpenScreenIfAny();
        }
        firstConfig = false;
        if (UI.refreshHome) UI.refreshHome();
      });
    }
    let firstEvents = true;
    if (typeof CLOUD.watchActiveEvents === 'function') {
      CLOUD.watchActiveEvents((events) => {
        if (typeof SAVE.ensureMapOwnershipOrFallback === 'function') {
          const exclusiveIds = (events || []).map((e) => e.exclusiveMapId).filter(Boolean);
          SAVE.ensureMapOwnershipOrFallback(exclusiveIds);
        }
        if (UI.setRemoteState) UI.setRemoteState({ events: events || [] });
        applyEventBoost();
        if (!firstEvents) rerenderOpenScreenIfAny();
        firstEvents = false;
        if (UI.refreshHome) UI.refreshHome();
      }, 8);
    }
    if (typeof CLOUD.watchTournaments === 'function') CLOUD.watchTournaments(UI.setTours);
    // Novedades: noticias e información que publica el panel. La primera
    // lectura solo actualiza el distintivo; lo que llega después, con el juego
    // abierto, avisa con un mensaje breve.
    let firstNews = true;
    const knownNews = new Set();
    if (typeof CLOUD.watchAnnouncements === 'function') {
      CLOUD.watchAnnouncements((news) => {
        const fresh = (news || []).filter((n) => !knownNews.has(n.id));
        (news || []).forEach((n) => knownNews.add(n.id));
        if (UI.setRemoteState) UI.setRemoteState({ news: news || [] });
        if (!firstNews) {
          fresh.slice(0, 2).forEach((n) => {
            UI.toast((n.icon || '🔔') + ' ' + n.title, 'info');
          });
          rerenderOpenScreenIfAny();
        }
        firstNews = false;
        if (UI.refreshHome) UI.refreshHome();
      });
    }
    let firstCatalog = true;
    if (typeof CLOUD.watchAdminCatalog === 'function') {
      CLOUD.watchAdminCatalog((catalog) => {
        catalogLive = true;
        applyCatalog(catalog, UI.getRemoteConfig ? UI.getRemoteConfig() : null);
        if (!firstCatalog) {
          rerenderOpenScreenIfAny();
          if (UI.refreshHome) UI.refreshHome();
        }
        firstCatalog = false;
      });
    }
    if (typeof CLOUD.watchDailyChallenge === 'function') {
      CLOUD.watchDailyChallenge(localDateStr, (daily) => {
        if (typeof SAVE.setRemoteDailyChallenge === 'function') SAVE.setRemoteDailyChallenge(daily);
        rerenderOpenScreenIfAny();
        if (UI.refreshHome) UI.refreshHome();
      });
    }
    let firstSeason = true;
    if (typeof CLOUD.watchActiveSeason === 'function') {
      CLOUD.watchActiveSeason((season) => {
        if (window.DAT && typeof DAT.applyAdminSeason === 'function') DAT.applyAdminSeason(season);
        if (!firstSeason) {
          rerenderOpenScreenIfAny();
          if (UI.refreshHome) UI.refreshHome();
        }
        firstSeason = false;
      });
    }
  }

  function finishLoading() {
    $('loadFill').style.width = '100%';
    SND.ensure();
    applyCachedCatalog();
    const first = SAVE.load();
    // Avisos de almacenamiento: nunca fallar en silencio
    let lastSaveWarn = 0;
    window.addEventListener('piovuelo:saveerror', () => {
      const now = Date.now();
      if (now - lastSaveWarn < 8000) return;
      lastSaveWarn = now;
      UI.toast('⚠️ No se pudo guardar el progreso (almacenamiento lleno o bloqueado).', 'warning');
    });
    if (SAVE.lastLoadError && SAVE.lastLoadError()) {
      setTimeout(
        () => UI.toast('⚠️ No se pudo leer el progreso guardado; se empieza de cero.', 'warning'),
        1200,
      );
    } else if (SAVE.lastSaveError && SAVE.lastSaveError()) {
      setTimeout(
        () => UI.toast('⚠️ El progreso no se está guardando en este dispositivo.', 'warning'),
        1200,
      );
    }
    // La nube avisa si el nombre de la cuenta ya estaba reservado.
    window.addEventListener('piovuelo:nameconflict', (ev) => {
      const d = (ev && ev.detail) || {};
      setTimeout(() => {
        UI.toast(
          '⚠️ El nombre «' + (d.name || SAVE.getProfile().name) + '» ya lo usa otro jugador.',
          'warning',
        );
      }, 1400);
    });
    // Hay dos progresos distintos (dispositivo y cuenta): se pregunta cuál usar.
    window.addEventListener('piovuelo:accountchoice', (ev) => {
      UI.accountChoice((ev && ev.detail) || {});
    });
    // La sesión cambió (registro o cierre): refresca el perfil si está abierto
    // y vuelve a escuchar el buzón de la cuenta activa.
    window.addEventListener('piovuelo:accountchanged', () => {
      if (UI.current() === 'profile') UI.openGeneric('profile');
      startNotifications();
      startBanWatch();
      startAccountWatch();
      refreshRemoteState();
    });
    // Escucha el buzón privado: el backend entrega ahí los avisos de récord
    // y los mensajes del panel. Sin nube configurada no se hace ninguna red.
    startNotifications();
    startBanWatch();
    startAccountWatch();
    window.addEventListener('piovuelo:panelgrant', showPanelGrant);
    refreshRemoteState();
    startLiveAdminSync();
    const st = SAVE.get().set;
    SND.setSfx(st.sfx);
    SND.setMusic(st.music);
    SND.setVolumes(st.volS, st.volM, st.volG);
    FX.setReduced(!!st.reduced);
    ENTS.setHC(!!st.hc);
    if (ENTS.setArtStyle) ENTS.setArtStyle(st.artStyle || 'classic');
    if (window.PERF) {
      PERF.setMode(st.lowpower || 'auto');
      PERF.onChange((low, why) => {
        if (why === 'slow') UI.toast('🔋 Modo ahorro activado: el juego va justo en este equipo', 'info');
        else if (why === 'battery' && low) UI.toast('🔋 Batería baja: modo ahorro activado', 'info');
      });
    }
    if (window.BG && BG.setOnFind) BG.setOnFind((id) => SAVE.albumFind(id));
    document.body.classList.toggle('no-ui-anim', st.uiAnim === false);
    G.setMode(st.mode || 'free');
    G.resize();
    G.goMenu();
    if (first) {
      setTimeout(() => {
        UI.toast('¡Bienvenido! Tienes ' + SAVE.get().coins + ' monedas para empezar 🎁', 'good');
      }, 500);
    }
    requestAnimationFrame(G.loop);
    setTimeout(() => {
      $('screen-loading').classList.add('hidden');
    }, 260);
  }

  /* --- Entrada --- */
  function bindInput() {
    const canvas = G.canvas;
    const down = (e) => {
      e.preventDefault();
      SND.unlock();
      if (!G.isPlay() && G.petBird) {
        G.petBird(e.clientX, e.clientY);
        return;
      }
      if (!G.isPlay() || G.isPaused()) return;
      // Ratón: clic derecho dispara igual que F/J y el botón de disparo.
      if (e.pointerType === 'mouse' && e.button === 2) {
        G.shoot();
        return;
      }
      if (SAVE.get().set.lift !== true) G.flap();
    };
    const up = (e) => {
      SND.unlock();
      if (!G.isPlay() || G.isPaused()) return;
      if (SAVE.get().set.lift === true) G.flap();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointerup', up);
    window.addEventListener('keydown', (e) => {
      // escribiendo en un campo de texto: no secuestrar espacio, flechas ni letras
      const tg = e.target;
      if (
        tg &&
        (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)
      )
        return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        e.preventDefault();
      }
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        SND.unlock();
        if (G.isPlay() && !G.isPaused()) G.flap();
        if (e.code === 'Space' && UI.current() === null && G.getState() === 'menu')
          UI.showModePick();
      }
      if (e.code === 'KeyF' || e.code === 'KeyJ') {
        if (G.isPlay() && !G.isPaused()) {
          e.preventDefault();
          SND.unlock();
          G.shoot();
        }
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (G.isPlay()) {
          SND.sfx.click();
          G.togglePause();
        }
      }
    });
    const shootBtn = document.getElementById('btnShoot');
    if (shootBtn) {
      shootBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        SND.unlock();
        if (G.isPlay() && !G.isPaused()) G.shoot();
      });
    }
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // Solo bloquear el scroll del navegador sobre el canvas (durante el juego).
    // Las pantallas (tienda, mapas, progreso, ajustes) quedan libres para desplazarse.
    canvas.addEventListener('touchmove', (e) => e.preventDefault(), {
      passive: false,
    });

    // primer gesto desbloquea audio
    window.addEventListener(
      'pointerdown',
      () => {
        SND.unlock();
      },
      { once: false },
    );
  }

  /* --- Aviso de registro en el primer vuelo --- */
  let pendingFirstRun = null;

  // Un bloqueo del panel impide iniciar cualquier partida, incluso sin red
  // (mientras la sesión siga siendo la del jugador sancionado).
  function isBanned() {
    const ban = (UI.getRemoteBan && UI.getRemoteBan()) || {};
    return ban.active === true;
  }

  function warnBan() {
    const ban = (UI.getRemoteBan && UI.getRemoteBan()) || {};
    UI.toast('⛔ Tu cuenta está bloqueada' + (ban.reason ? ': ' + ban.reason : ''), 'warning');
  }

  function isMaintenance() {
    const cfg = (UI.getRemoteConfig && UI.getRemoteConfig()) || {};
    return cfg.maintenance === true;
  }

  function canPlay() {
    if (isBanned()) {
      warnBan();
      return false;
    }
    if (UI.isAppOutdated && UI.isAppOutdated()) {
      UI.toast('⬆️ Hay una nueva versión disponible. Actualiza para poder jugar.', 'warning');
      if (UI.confirm)
        UI.confirm(
          '⬆️ Actualización necesaria',
          UI.isInstalledApp()
            ? 'Hay una nueva versión de Pío Vuelo. Descarga el APK nuevo e instálalo para poder seguir jugando.'
            : 'Hay una nueva versión de Pío Vuelo. Actualiza la página para poder seguir jugando.',
          [
            {
              label: UI.isInstalledApp() ? 'Entendido' : 'Actualizar ahora',
              style: 'btn-play',
              cb: () => UI.updateApp(),
            },
          ],
        );
      return false;
    }
    if (isMaintenance()) {
      const cfg = (UI.getRemoteConfig && UI.getRemoteConfig()) || {};
      UI.toast(
        '🛠️ ' +
          (cfg.maintenanceMsg ||
            'El juego está en mantenimiento. Inténtalo de nuevo en unos minutos.'),
        'warning',
      );
      return false;
    }
    return true;
  }

  function startPlaySafe(mode) {
    // «Otra vez» tras un torneo: se vuelve a su pantalla, donde se ven los intentos.
    if (mode === undefined && G.getMode() === 'tour') {
      G.goMenu();
      UI.openGeneric('tour');
      return false;
    }
    if (!canPlay()) return false;
    G.startPlay(mode);
    return true;
  }

  // Solo para usuarios nuevos de verdad: sin cuenta, sin vuelos y sin haber
  // visto ya el aviso. No exige que la sesión de invitado esté lista todavía,
  // para que el aviso no se pierda si el jugador pulsa Jugar muy rápido.
  function firstRunNeedsAccount() {
    if (!window.CLOUD || typeof CLOUD.session !== 'function') return false;
    if (typeof CLOUD.configured === 'function' && !CLOUD.configured()) return false;
    const sess = CLOUD.session();
    if (sess.account) return false;
    const s = SAVE.get();
    if (s.registrationPrompted === true) return false;
    return (s.stats.flights || 0) === 0;
  }

  // Si es su primer vuelo, muestra el aviso y guarda la acción pendiente.
  function guardFirstRun(next) {
    if (!canPlay()) return true;
    if (!firstRunNeedsAccount()) {
      next();
      return false;
    }
    pendingFirstRun = next;
    $('registerPrompt').classList.remove('hidden');
    SND.sfx.click();
    return true;
  }

  function closeRegisterPrompt() {
    $('registerPrompt').classList.add('hidden');
  }

  function bindRegistrationPrompt() {
    const goAccount = () => {
      SND.sfx.click();
      SAVE.markRegistrationPrompted();
      pendingFirstRun = null;
      closeRegisterPrompt();
      UI.openGeneric('profile');
    };
    $('regPromptCreate').onclick = goAccount;
    $('regPromptLogin').onclick = goAccount;
    $('regPromptGuest').onclick = () => {
      SND.sfx.click();
      SAVE.markRegistrationPrompted();
      closeRegisterPrompt();
      const next = pendingFirstRun;
      pendingFirstRun = null;
      if (typeof next === 'function') next();
      else UI.showModePick();
    };
  }

  function bindButtons() {
    const startMode = (m) => {
      SND.sfx.click();
      if (!canPlay()) return;
      G.setMode(m);
      startPlaySafe();
    };
    $('btnPlay').onclick = () => {
      SND.sfx.click();
      guardFirstRun(() => UI.showModePick());
    };
    $('mpFree').onclick = () => startMode('free');
    // Con metas, Rompe récords y Duelo (vs IA) quedan ocultos y sin acceso.
    // Multijugador online se reactivó en v3.17.1: abre el lobby de salas.
    if ($('mpPvp'))
      $('mpPvp').onclick = () => {
        SND.sfx.click();
        UI.openMultiplayer();
      };
    UI.setTourGate(guardFirstRun);
    $('mpTour').onclick = () => {
      SND.sfx.click();
      UI.openGeneric('tour');
    };
    $('mpDaily').onclick = () => {
      if (SAVE.challengePlayedToday()) {
        UI.toast('Ya jugaste el desafío de hoy 🌙 ¡Vuelve mañana!', 'info');
        return;
      }
      startMode('challenge');
    };
    $('mpZen').onclick = () => startMode('zen');
    $('mpBoss').onclick = () => startMode('boss');
    $('mpWind').onclick = () => startMode('wind');
    $('btnModeBack').onclick = () => {
      SND.sfx.click();
      UI.closeModePick();
    };
    const btnReplay = document.getElementById('btnReplay');
    if (btnReplay)
      btnReplay.onclick = () => {
        SND.sfx.click();
        startPlaySafe('replay');
      };
    const btnContinue = document.getElementById('btnContinue');
    if (btnContinue)
      btnContinue.onclick = () => {
        SND.sfx.click();
        const m = SAVE.get().set.mode || 'free';
        const safeMode =
          ['free', 'challenge', 'zen', 'boss', 'wind'].indexOf(m) !== -1 ? m : 'free';
        if (safeMode === 'challenge' && SAVE.challengePlayedToday()) {
          UI.toast('Ya jugaste el desafío de hoy 🌙 Elige otro modo', 'info');
          UI.showModePick();
          return;
        }
        guardFirstRun(() => {
          G.setMode(safeMode);
          startPlaySafe();
        });
      };
    const tutPlay = document.getElementById('btnTutorialPlay');
    if (tutPlay) tutPlay.onclick = () => UI.startTutorialPlay();
    const tutGuide = document.getElementById('btnTutorialGuide');
    if (tutGuide)
      tutGuide.onclick = () => {
        SND.sfx.click();
        UI.openGeneric('help');
      };
    const tutDone = document.getElementById('btnTutorialDone');
    if (tutDone)
      tutDone.onclick = () => {
        SND.sfx.click();
        SAVE.finishTutorial();
        UI.refreshHome();
        UI.toast('¡Listo! Pulsa JUGAR para empezar 🐤', 'good');
      };
    $('btnNextLevel').onclick = () => {
      SND.sfx.click();
      if (UI.rematchPending && UI.rematchPending()) {
        UI.rematchGo();
        return;
      }
      startPlaySafe();
    };
    $('btnClearHome').onclick = () => {
      SND.sfx.click();
      if (UI.rematchStop) UI.rematchStop();
      G.goMenu();
    };
    $('btnPause').onclick = () => {
      SND.sfx.click();
      G.togglePause();
    };
    $('btnResume').onclick = () => {
      SND.sfx.click();
      G.togglePause();
    };
    $('btnRestart').onclick = () => {
      G.setPaused(false);
      SND.sfx.click();
      startPlaySafe();
    };
    $('btnExit').onclick = () => {
      G.setPaused(false);
      SND.sfx.click();
      G.goMenu();
    };
    $('btnRetry').onclick = () => {
      SND.sfx.click();
      startPlaySafe();
    };
    $('btnOverHome').onclick = () => {
      SND.sfx.click();
      G.goMenu();
    };
    $('btnShare').onclick = () => {
      SND.sfx.click();
      shareScore();
    };
    $('btnGenBack').onclick = () => {
      SND.sfx.click();
      UI.closeGeneric();
    };
    $('btnHomeSound').onclick = () => {
      SND.sfx.click();
      const cur = SAVE.get().set.sfx;
      const next = !cur;
      SAVE.setSetting('sfx', next);
      SND.setSfx(next);
      UI.refreshHome();
    };
    $('dailyPill').onclick = () => UI.openDailyStreak();
    $('dailyRunPill').onclick = () => {
      if (SAVE.challengePlayedToday()) {
        UI.toast('Ya jugaste el desafío de hoy 🌙 ¡Vuelve mañana!', 'info');
        return;
      }
      SND.sfx.click();
      guardFirstRun(() => startPlaySafe('challenge'));
    };
    document.querySelectorAll('[data-nav]').forEach((b) => {
      b.onclick = () => {
        SND.sfx.click();
        UI.openGeneric(b.getAttribute('data-nav'), b.getAttribute('data-tab'));
      };
    });

    // cerrar modal con click fuera
    $('modal').addEventListener('click', (e) => {
      if (e.target === $('modal')) $('modal').classList.add('hidden');
    });

    // PWA: el service worker ya hace skipWaiting()+clients.claim(), pero sin
    // esto la pestaña abierta seguía usando los archivos viejos ya cargados
    // en memoria hasta que el jugador cerraba y abría todo de nuevo a mano
    // (por eso una actualización podía "no notarse"). Con este aviso, en
    // cuanto el nuevo service worker toma el control se recarga una sola vez.
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker
        .register('sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          if (reg && reg.update) reg.update().catch(() => {});
        })
        .catch(() => {});
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading) return;
        reloading = true;
        if (sessionStorage.getItem('swReloaded') === '1') return; // evita bucles
        sessionStorage.setItem('swReloaded', '1');
        location.reload();
      });
      window.addEventListener('load', () => {
        setTimeout(() => sessionStorage.removeItem('swReloaded'), 4000);
      });
    }
  }

  function shareScore() {
    const s = SAVE.get();
    const msg =
      '🐤 Pío Vuelo: marqué ' +
      G.getScore() +
      ' pts 🏆 y volé ' +
      Math.floor(G.getDist()) +
      ' m. ¡Rétame!';
    const done = () => {
      if (!s.stats.shared) {
        s.stats.shared = 1;
        SAVE.save();
      }
      SAVE.checkAch().forEach((a) => UI.popAch(a));
    };
    if (navigator.share) {
      navigator
        .share({ title: 'Pío Vuelo', text: msg })
        .then(done)
        .catch(() => UI.toast('Compartir cancelado', 'info'));
    } else {
      done();
      UI.copyText(msg, '📋 Marcador copiado al portapapeles', msg);
    }
  }

  /* --- Puente Android --- */
  window.__appBack = function () {
    const mp = document.getElementById('screen-modepick');
    if (mp && !mp.classList.contains('hidden')) {
      UI.closeModePick();
      return 'handled';
    }
    if (!$('registerPrompt').classList.contains('hidden')) {
      closeRegisterPrompt();
      return 'handled';
    }
    if (!$('modal').classList.contains('hidden')) {
      $('modal').classList.add('hidden');
      return 'handled';
    }
    if (G.getState() === 'cleared') {
      G.goMenu();
      return 'handled';
    }
    if (G.isPlay()) {
      G.togglePause();
      return 'handled';
    }
    if (UI.current()) {
      UI.closeGeneric();
      return 'handled';
    }
    const st = G.getState();
    if (st === 'menu') return 'exit';
    if (st === 'over') {
      G.goMenu();
      return 'handled';
    }
    return 'handled';
  };
  window.__appShouldExit = function () {
    const mp = document.getElementById('screen-modepick');
    return G.getState() === 'menu' && !UI.current() && (!mp || mp.classList.contains('hidden'));
  };

  function boot() {
    bindButtons();
    bindRegistrationPrompt();
    bindInput();
    if (window.RADAR && RADAR.init) RADAR.init();
    // La portada también puede iniciar el desafío diario desde un aviso.
    window.__pioFirstRunGuard = guardFirstRun;
    runLoading();
    window.addEventListener('resize', () => G.resize());

    // Pantalla apagada / app en segundo plano: paralizar bucle + música, y reanudar al volver
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) G.suspend();
      else {
        G.resumeLoop();
        throttledRefreshRemoteState(); // al volver, que la config/eventos/catálogo estén al día
      }
    });
    startRemoteRefreshLoop();
    window.addEventListener('pagehide', () => {
      G.suspend();
    });
    window.addEventListener('pageshow', () => {
      G.resumeLoop();
    });
  }

  return { boot };
})();

document.addEventListener('DOMContentLoaded', APP.boot);
