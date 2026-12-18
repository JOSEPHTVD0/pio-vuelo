/* Arranque: carga, entrada, botones y puente con Android */
window.APP = (function () {
  'use strict';

  const $ = id => document.getElementById(id);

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
    'El desafío del día 🌙 cambia cada día: ¡vuelve mañana!'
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
    ENTS.drawBird(c, 60, 50, { skin, hat: null, t: Date.now() / 700, wingPhase: flap, squash: 1, rot: Math.sin(Date.now() / 200) * 0.08, r: 20 });
  }

  /* --- Avisos reales de la nube (récords superados y panel admin) --- */
  let notificationStop = null;
  const seenNotifications = new Set();
  function startNotifications() {
    if (!window.CLOUD || typeof CLOUD.watchNotifications !== 'function') return;
    if (notificationStop) {
      try { notificationStop(); } catch (e) { }
      notificationStop = null;
    }
    notificationStop = CLOUD.watchNotifications(function (list) {
      let shown = 0;
      (list || []).slice().reverse().forEach(function (n) {
        if (!n || !n.id || n.read === true || seenNotifications.has(n.id) || shown >= 3) return;
        shown++;
        seenNotifications.add(n.id);
        const title = String(n.title || 'Pío Vuelo').slice(0, 64);
        const body = String(n.body || '').slice(0, 160);
        const icon = n.type === 'record' ? '🏆 ' : '🔔 ';
        UI.toast(icon + title + (body ? ' · ' + body : ''), n.type === 'record' ? 'good' : 'info');
        if (typeof CLOUD.markNotificationRead === 'function') {
          CLOUD.markNotificationRead(n.id);
        }
      });
    });
  }

  function finishLoading() {
    $('loadFill').style.width = '100%';
    SND.ensure();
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
      setTimeout(() => UI.toast('⚠️ No se pudo leer el progreso guardado; se empieza de cero.', 'warning'), 1200);
    } else if (SAVE.lastSaveError && SAVE.lastSaveError()) {
      setTimeout(() => UI.toast('⚠️ El progreso no se está guardando en este dispositivo.', 'warning'), 1200);
    }
    // La nube avisa si el nombre de la cuenta ya estaba reservado.
    window.addEventListener('piovuelo:nameconflict', (ev) => {
      const d = (ev && ev.detail) || {};
      setTimeout(() => {
        UI.toast('⚠️ El nombre «' + (d.name || SAVE.getProfile().name) +
          '» ya lo usa otro jugador.', 'warning');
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
    });
    // Escucha el buzón privado: el backend entrega ahí los avisos de récord
    // y los mensajes del panel. Sin nube configurada no se hace ninguna red.
    startNotifications();
    const st = SAVE.get().set;
    SND.setSfx(st.sfx);
    SND.setMusic(st.music);
    SND.setVolumes(st.volS, st.volM, st.volG);
    FX.setReduced(!!st.reduced);
    ENTS.setHC(!!st.hc);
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
    setTimeout(() => { $('screen-loading').classList.add('hidden'); }, 260);
  }

  /* --- Entrada --- */
  function bindInput() {
    const canvas = G.canvas;
    const down = e => {
      e.preventDefault();
      SND.unlock();
      if (!G.isPlay() || G.isPaused()) return;
      // Ratón: clic derecho dispara igual que F/J y el botón de disparo.
      if (e.pointerType === 'mouse' && e.button === 2) { G.shoot(); return; }
      if (SAVE.get().set.lift !== true) G.flap();
    };
    const up = e => {
      SND.unlock();
      if (!G.isPlay() || G.isPaused()) return;
      if (SAVE.get().set.lift === true) G.flap();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointerup', up);
    window.addEventListener('keydown', e => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        e.preventDefault();
      }
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        SND.unlock();
        if (G.isPlay() && !G.isPaused()) G.flap();
        if (e.code === 'Space' && UI.current() === null && G.getState() === 'menu') UI.showModePick();
      }
      if (e.code === 'KeyF' || e.code === 'KeyJ') {
        if (G.isPlay() && !G.isPaused()) { e.preventDefault(); SND.unlock(); G.shoot(); }
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (G.isPlay()) { SND.sfx.click(); G.togglePause(); }
      }
    });
    const shootBtn = document.getElementById('btnShoot');
    if (shootBtn) {
      shootBtn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        SND.unlock();
        if (G.isPlay() && !G.isPaused()) G.shoot();
      });
    }
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    // Solo bloquear el scroll del navegador sobre el canvas (durante el juego).
    // Las pantallas (tienda, mapas, progreso, ajustes) quedan libres para desplazarse.
    canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

    // primer gesto desbloquea audio
    window.addEventListener('pointerdown', () => { SND.unlock(); }, { once: false });

  }

  /* --- Aviso de registro en el primer vuelo --- */
  let pendingFirstRun = null;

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
    if (!firstRunNeedsAccount()) { next(); return false; }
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
    const startMode = m => {
      SND.sfx.click();
      G.setMode(m);
      G.startPlay();
    };
    $('btnPlay').onclick = () => { SND.sfx.click(); guardFirstRun(() => UI.showModePick()); };
    $('mpFree').onclick = () => startMode('free');
    // Con metas, Rompe récords, Duelo y Multijugador quedan ocultos y sin acceso.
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
    $('btnModeBack').onclick = () => { SND.sfx.click(); UI.closeModePick(); };
    const btnReplay = document.getElementById('btnReplay');
    if (btnReplay) btnReplay.onclick = () => { SND.sfx.click(); G.startPlay('replay'); };
    const btnContinue = document.getElementById('btnContinue');
    if (btnContinue) btnContinue.onclick = () => {
      SND.sfx.click();
      const m = SAVE.get().set.mode || 'free';
      const safeMode = ['free', 'challenge', 'zen', 'boss', 'wind'].indexOf(m) !== -1 ? m : 'free';
      if (safeMode === 'challenge' && SAVE.challengePlayedToday()) {
        UI.toast('Ya jugaste el desafío de hoy 🌙 Elige otro modo', 'info');
        UI.showModePick();
        return;
      }
      guardFirstRun(() => {
        G.setMode(safeMode);
        G.startPlay();
      });
    };
    const tutGuide = document.getElementById('btnTutorialGuide');
    if (tutGuide) tutGuide.onclick = () => { SND.sfx.click(); UI.openGeneric('help'); };
    const tutDone = document.getElementById('btnTutorialDone');
    if (tutDone) tutDone.onclick = () => {
      SND.sfx.click();
      SAVE.finishTutorial();
      UI.refreshHome();
      UI.toast('¡Listo! Pulsa JUGAR para empezar 🐤', 'good');
    };
    $('btnNextLevel').onclick = () => {
      SND.sfx.click();
      G.startPlay();
    };
    $('btnClearHome').onclick = () => { SND.sfx.click(); G.goMenu(); };
    $('btnPause').onclick = () => { SND.sfx.click(); G.togglePause(); };
    $('btnResume').onclick = () => { SND.sfx.click(); G.togglePause(); };
    $('btnRestart').onclick = () => {
      G.setPaused(false);
      SND.sfx.click();
      G.startPlay();
    };
    $('btnExit').onclick = () => { G.setPaused(false); SND.sfx.click(); G.goMenu(); };
    $('btnRetry').onclick = () => {
      SND.sfx.click();
      G.startPlay();
    };
    $('btnOverHome').onclick = () => { SND.sfx.click(); G.goMenu(); };
    $('btnShare').onclick = () => {
      SND.sfx.click();
      shareScore();
    };
    $('btnGenBack').onclick = () => { SND.sfx.click(); UI.closeGeneric(); };
    $('btnHomeSound').onclick = () => {
      SND.sfx.click();
      const cur = SAVE.get().set.sfx;
      const next = !cur;
      SAVE.setSetting('sfx', next);
      SND.setSfx(next);
      UI.refreshHome();
    };
    $('dailyPill').onclick = () => {
      const r = SAVE.claimDaily();
      if (!r) { UI.toast('Ya reclamaste tu recompensa de hoy 🎁', 'info'); return; }
      SND.sfx.level();
      UI.toast('🎁 Recompensa diaria: +' + r.reward + ' 🪙 (racha 🔥' + r.streak + ')', 'good');
      UI.refreshHome();
      SAVE.checkAch().forEach(a => UI.popAch(a));
    };
    $('dailyRunPill').onclick = () => {
      if (SAVE.challengePlayedToday()) {
        UI.toast('Ya jugaste el desafío de hoy 🌙 ¡Vuelve mañana!', 'info');
        return;
      }
      SND.sfx.click();
      guardFirstRun(() => G.startPlay('challenge'));
    };
    document.querySelectorAll('[data-nav]').forEach(b => {
      b.onclick = () => { SND.sfx.click(); UI.openGeneric(b.getAttribute('data-nav'), b.getAttribute('data-tab')); };
    });

    // cerrar modal con click fuera
    $('modal').addEventListener('click', e => { if (e.target === $('modal')) $('modal').classList.add('hidden'); });

    // PWA
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { });
    }
  }

  function shareScore() {
    const s = SAVE.get();
    const msg = '🐤 Pío Vuelo: marqué ' + G.getScore() + ' pts 🏆 y volé ' + Math.floor(G.getDist()) + ' m. ¡Rétame!';
    const done = () => {
      if (!s.stats.shared) { s.stats.shared = 1; SAVE.save(); }
      SAVE.checkAch().forEach(a => UI.popAch(a));
    };
    if (navigator.share) {
      navigator.share({ title: 'Pío Vuelo', text: msg })
        .then(done)
        .catch(() => UI.toast('Compartir cancelado', 'info'));
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg)
        .then(() => { done(); UI.toast('📋 Marcador copiado al portapapeles', 'good'); })
        .catch(() => UI.toast('No se pudo compartir', ''));
    } else {
      UI.toast('Compartir no disponible en este dispositivo', '');
    }
  }

  /* --- Puente Android --- */
  window.__appBack = function () {
    const mp = document.getElementById('screen-modepick');
    if (mp && !mp.classList.contains('hidden')) { UI.closeModePick(); return 'handled'; }
    if (!$('registerPrompt').classList.contains('hidden')) { closeRegisterPrompt(); return 'handled'; }
    if (!$('modal').classList.contains('hidden')) { $('modal').classList.add('hidden'); return 'handled'; }
    if (G.getState() === 'cleared') { G.goMenu(); return 'handled'; }
    if (G.isPlay()) {
      G.togglePause();
      return 'handled';
    }
    if (UI.current()) { UI.closeGeneric(); return 'handled'; }
    const st = G.getState();
    if (st === 'menu') return 'exit';
    if (st === 'over') { G.goMenu(); return 'handled'; }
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
      else G.resumeLoop();
    });
    window.addEventListener('pagehide', () => { G.suspend(); });
    window.addEventListener('pageshow', () => { G.resumeLoop(); });
  }

  return { boot };
})();

document.addEventListener('DOMContentLoaded', APP.boot);