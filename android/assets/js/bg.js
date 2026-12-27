/* Rendimiento: detecta equipos lentos o batería baja y apaga adornos pesados.
 * Ajuste "lowpower": auto (por defecto) | on | off. */
window.PERF = (function () {
  'use strict';
  let mode = 'auto';
  let auto = false;
  let battery = false;
  let acc = 0;
  let n = 0;
  let slowW = 0;
  let fastW = 0;
  const subs = [];
  function isLow() {
    return mode === 'on' || (mode === 'auto' && (auto || battery));
  }
  function apply(why) {
    try {
      if (window.ENTS && ENTS.setLowFx) ENTS.setLowFx(isLow());
    } catch (e) {}
    subs.forEach((f) => {
      try {
        f(isLow(), why);
      } catch (e) {}
    });
  }
  function setMode(m) {
    mode = m === 'on' || m === 'off' ? m : 'auto';
    auto = false;
    slowW = fastW = 0;
    apply('mode');
  }
  // dt real del fotograma (segundos); solo se mide mientras se juega
  function sample(dt) {
    if (mode !== 'auto' || !(dt > 0) || dt > 0.25) return;
    acc += dt;
    n++;
    if (acc < 2) return;
    const avg = acc / n;
    acc = 0;
    n = 0;
    if (avg > 0.027) {
      fastW = 0;
      slowW++;
      if (slowW >= 2 && !auto) {
        auto = true;
        apply('slow');
      }
    } else {
      slowW = 0;
      if (auto && avg < 0.02) {
        fastW++;
        if (fastW >= 20) {
          auto = false;
          fastW = 0;
          apply('recovered');
        }
      } else fastW = 0;
    }
  }
  function onChange(f) {
    subs.push(f);
  }
  try {
    if (navigator.getBattery) {
      navigator.getBattery().then((b) => {
        const upd = () => {
          const was = battery;
          battery = !b.charging && b.level <= 0.15;
          if (was !== battery) apply('battery');
        };
        b.addEventListener('levelchange', upd);
        b.addEventListener('chargingchange', upd);
        upd();
      });
    }
  } catch (e) {}
  return { isLow, setMode, sample, onChange, getMode: () => mode, isAuto: () => auto };
})();

/* Fondos por mapa con parallax y pre-render del cielo */
window.BG = (function () {
  'use strict';

  let map = null;
  let W = 0,
    H = 0;
  let skyCanvas = null;
  let scroll = 0;
  let clouds = [];
  let stars = [];
  let bubbles = [];
  let amb = [];
  let ambT = 0;
  let bgT = 0;
  let flock = null;
  let shoot = null;
  let flash = 0; // relámpago (tormenta): 0..1
  const baseSpeed = 60;

  // Efectos ambientales por mapa: lluvia, nieve, brasas, pétalos, motas de luz
  function ambStyle(id) {
    switch (id) {
      case 'tundra':
      case 'nevadoM':
        return { type: 'snow', n: 16, col: '#ffffff' };
      case 'aurora':
        return { type: 'snow', n: 10, col: '#d0f8ff' };
      case 'volcano':
        return { type: 'embers', n: 14, col: '#ffb300', col2: '#ff6e40' };
      case 'primavera':
      case 'candy':
        return { type: 'petals', n: 12, col: '#ff80ab', col2: '#ffd54f' };
      case 'forest':
      case 'selva':
        return { type: 'petals', n: 10, col: '#a5d6a7', col2: '#66bb6a' };
      case 'water':
      case 'esmeralda':
        return { type: 'motes', n: 12, col: '#80deea' };
      case 'space':
      case 'night':
      case 'magia':
        return { type: 'motes', n: 14, col: '#c5a8ff' };
      case 'desierto':
      case 'playa':
        return { type: 'motes', n: 10, col: '#ffe0a0' };
      case 'cyber':
      case 'arcade':
      case 'volt':
      case 'ciudad':
        return { type: 'rain', n: 16, col: 'rgba(170,215,255,0.65)' };
      case 'tormenta':
        return { type: 'rain', n: 22, col: 'rgba(210,230,255,0.8)' };
      case 'rubi':
        return { type: 'motes', n: 12, col: '#ff80ab' };
      case 'luna':
        return { type: 'motes', n: 12, col: '#c9a8ff' };
      case 'cafe':
        return { type: 'motes', n: 8, col: '#d7a86e' };
      case 'oceano':
        return { type: 'motes', n: 12, col: '#80deea' };
      case 'ruinas':
        return { type: 'motes', n: 10, col: '#d4a017' };
      case 'pantano':
        return { type: 'motes', n: 10, col: '#9ccc65' };
      case 'cometa':
        return { type: 'motes', n: 14, col: '#b388ff' };
      case 'premium':
        return { type: 'motes', n: 20, col: '#7de3ff', col2: '#c7a6ff' };
      case 'prisma':
        return { type: 'motes', n: 16, col: '#b388ff', col2: '#7de3ff' };
      case 'mitologia':
        return { type: 'motes', n: 14, col: '#18ffff', col2: '#ffd700' };
      case 'biolum':
        return { type: 'motes', n: 18, col: '#39ffc9', col2: '#ff7de9' };
      case 'orbital':
        return { type: 'motes', n: 12, col: '#4fe3ff', col2: '#bfe9ff' };
      case 'panal':
        return { type: 'motes', n: 10, col: '#fff2b0', col2: '#e8a93c' };
      default:
        // Mapas sin partículas propias: un toque ambiental genérico y sutil
        // tomado del color de acento del mapa, para que ninguno se sienta vacío.
        if (map && map.bubbles) return null; // las burbujas ya dan vida al agua
        if (map && map.accent) {
          return { type: 'motes', n: 6, col: map.accent };
        }
        return null;
    }
  }

  function spawnAmb(st) {
    amb = [];
    if (!st) return;
    for (let i = 0; i < st.n; i++) {
      amb.push({
        x: Math.random() * W,
        y: Math.random() * H,
        size: 1.6 + Math.random() * 2.6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 3,
        col: Math.random() < 0.5 ? st.col : st.col2 || st.col,
        ph: Math.random() * Math.PI * 2,
      });
    }
  }

  // Menos nubes/estrellas/burbujas en gama baja o media: son puro adorno y
  // cada una es una llamada de dibujo más por fotograma.
  function gfxDetailMul() {
    try {
      if (window.PERF && PERF.isLow()) return 0.5;
      const gfx = window.SAVE && SAVE.get && SAVE.get().set ? SAVE.get().set.gfx : 'high';
      return gfx === 'low' ? 0.5 : gfx === 'medium' ? 0.75 : 1;
    } catch (e) {
      return 1;
    }
  }

  function reset() {
    clouds = [];
    stars = [];
    bubbles = [];
    scroll = 0;
    const detailMul = gfxDetailMul();
    const n = Math.max(2, Math.round((Math.ceil(W / 260) + 1) * detailMul));
    for (let i = 0; i < n; i++) {
      clouds.push({
        x: i * 260 + Math.random() * 150,
        y: 40 + Math.random() * (H * 0.3),
        s: 0.7 + Math.random() * 0.9,
        v: 8 + Math.random() * 14,
      });
    }
    const ns = Math.max(6, Math.round(Math.floor(W / 40) * detailMul));
    for (let i = 0; i < ns; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H * 0.8,
        r: 0.5 + Math.random() * 1.6,
        ph: Math.random() * Math.PI * 2,
        sp: 1 + Math.random() * 3,
      });
    }
    if (map.bubbles) {
      const nb = Math.max(6, Math.round(Math.max(8, Math.floor(W / 60)) * detailMul));
      for (let i = 0; i < nb; i++) {
        bubbles.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 3 + Math.random() * 8,
          v: 14 + Math.random() * 26,
        });
      }
    }
    ambT = 0;
    flash = 0;
    resetLife();
    dayK = dayTarget = 0;
    spawnAmb(ambStyle(map.id));
  }

  function init(mapId) {
    map = DAT.getMap(mapId);
    skyCanvas = null;
    reset();
  }

  function resize(w, h) {
    const changed = w !== W || h !== H;
    W = w;
    H = h;
    if (changed) skyCanvas = null;
  }

  function buildSky() {
    if (skyCanvas) return;
    skyCanvas = document.createElement('canvas');
    skyCanvas.width = Math.max(16, Math.floor(W / 3));
    skyCanvas.height = Math.max(16, Math.floor(H / 2));
    const c = skyCanvas.getContext('2d');
    const grad = c.createLinearGradient(0, 0, 0, skyCanvas.height);
    grad.addColorStop(0, map.sky[0]);
    grad.addColorStop(1, map.sky[1]);
    c.fillStyle = grad;
    c.fillRect(0, 0, skyCanvas.width, skyCanvas.height);

    // Sol / luna
    const hideH = skyCanvas.height;
    const r = hideH * 0.16;
    const sx = skyCanvas.width * 0.78,
      sy = hideH * 0.34;
    if (map.stars) {
      const g = c.createRadialGradient(sx, sy, 2, sx, sy, r * 2);
      g.addColorStop(0, '#f5f7ff');
      g.addColorStop(1, 'rgba(245,247,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(sx, sy, r * 2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#f5f7ff';
      c.beginPath();
      c.arc(sx, sy, r, 0, Math.PI * 2);
      c.fill();
      // cráteres
      c.fillStyle = 'rgba(0,0,0,0.08)';
      c.beginPath();
      c.arc(sx - r * 0.3, sy - r * 0.2, r * 0.18, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(sx + r * 0.25, sy + r * 0.15, r * 0.13, 0, Math.PI * 2);
      c.fill();
    } else {
      const g = c.createRadialGradient(sx, sy, 2, sx, sy, r * 2.4);
      g.addColorStop(0, 'rgba(255,236,170,0.95)');
      g.addColorStop(0.35, 'rgba(255,230,180,0.55)');
      g.addColorStop(1, 'rgba(255,230,180,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(sx, sy, r * 2.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffe9a8';
      c.beginPath();
      c.arc(sx, sy, r * 0.8, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff6d8';
      c.beginPath();
      c.arc(sx - r * 0.2, sy - r * 0.25, r * 0.4, 0, Math.PI * 2);
      c.fill();
    }

    // Nebulosa para el espacio, neón y el Cielo Prémium
    if (map.id === 'space' || map.id === 'neon' || map.id === 'premium') {
      for (let i = 0; i < 3; i++) {
        const nx = Math.random() * skyCanvas.width,
          ny = Math.random() * skyCanvas.height;
        const gr = c.createRadialGradient(nx, ny, 4, nx, ny, skyCanvas.height * 0.28);
        const cols = ['rgba(180,120,255,0.16)', 'rgba(0,200,255,0.12)', 'rgba(255,90,180,0.12)'];
        gr.addColorStop(0, cols[i]);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gr;
        c.fillRect(0, 0, skyCanvas.width, skyCanvas.height);
      }
    }
    // Grid synthwave horizonte
    if (map.grid) {
      c.strokeStyle = 'rgba(255,80,180,0.25)';
      c.lineWidth = 1.5;
      const horizon = skyCanvas.height * 0.62;
      for (let x = 0; x < skyCanvas.width; x += 24) {
        c.beginPath();
        c.moveTo(x, horizon);
        c.lineTo(x, skyCanvas.height);
        c.stroke();
      }
      for (let y = horizon; y < skyCanvas.height; y += 18) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(skyCanvas.width, y);
        c.stroke();
      }
    }
  }

  function update(dt, worldSpeed) {
    // scroll se controla con la velocidad del juego o lento en menú
    const sp = worldSpeed !== undefined ? worldSpeed : baseSpeed * 0.5;
    const f = sp * dt;
    // scroll crece libremente (ciclo largo): las capas se desplazan con parallax real
    scroll = (scroll + f) % 2048;
    bgT += dt;
    if (!flock && !map.stars && !map.bubbles && gfxDetailMul() >= 0.75 && Math.random() < dt * 0.06) {
      flock = { x: W + 40, y: H * (0.1 + Math.random() * 0.25), v: 50 + Math.random() * 30, n: 4 + Math.floor(Math.random() * 3) };
    }
    if (map.stars && !shoot && gfxDetailMul() >= 0.75 && Math.random() < dt * 0.12) {
      shoot = { x: W * (0.4 + Math.random() * 0.6), y: H * Math.random() * 0.3, l: 0 };
    }
    if (shoot) {
      shoot.l += dt;
      shoot.x -= 380 * dt;
      shoot.y += 190 * dt;
      if (shoot.l > 0.9) shoot = null;
    }
    if (flock) {
      flock.x -= flock.v * dt;
      if (flock.x < -140) flock = null;
    }
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      cl.x -= cl.v * dt * (sp / 140);
      if (cl.x < -200) {
        cl.x += W + 420;
        cl.y = 30 + Math.random() * H * 0.35;
      }
    }
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      st.ph += st.sp * dt;
    }
    if (map && map.bubbles) {
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        b.y -= b.v * dt;
        b.x += Math.sin((b.y + i) * 0.03) * 6 * dt;
        if (b.y < -20) {
          b.y = H + 12;
          b.x = Math.random() * W;
        }
      }
    }
    const st = ambStyle(map.id);
    if (st) {
      ambT += dt;
      for (let i = 0; i < amb.length; i++) {
        const a = amb[i];
        const sway = Math.sin(ambT * 2 + a.ph) * 18 * dt;
        const sl = Math.sin(ambT * 1.4 + a.ph * 1.7) * 12 * dt;
        a.rot += a.vr * dt;
        if (st.type === 'rain') {
          a.y += 540 * dt;
          a.x -= 170 * dt;
          a.ph += 30 * dt;
          if (a.y > H + 16) {
            a.y = -16;
            a.x = Math.random() * W;
          }
        } else if (st.type === 'snow') {
          a.y += 55 * dt;
          a.x += sway;
          if (a.y > H + 12) {
            a.y = -12;
            a.x = Math.random() * W;
          }
        } else if (st.type === 'embers') {
          a.y -= 45 * dt;
          a.x += sl;
          if (a.y < -14) {
            a.y = H + 10;
            a.x = Math.random() * W;
          }
        } else if (st.type === 'petals') {
          a.y += 45 * dt;
          a.x += sway * 0.8;
          if (a.y > H + 12) {
            a.y = -12;
            a.x = Math.random() * W;
          }
        } else {
          // motes: flotan y titilan
          a.y -= 16 * dt;
          a.x += Math.sin(ambT * 1.1 + a.ph) * 8 * dt;
          if (a.y < -10) {
            a.y = H + 8;
            a.x = Math.random() * W;
          }
        }
      }
    }
    if (map.id === 'tormenta') {
      if (Math.random() < dt * 0.4) flash = Math.max(flash, 0.65 + Math.random() * 0.35);
      flash = Math.max(0, flash - dt * 2.4);
    }
    updateWeather(dt, sp);
    updateDay(dt);
    updateFauna(dt, sp);
  }

  function draw(ctx) {
    buildSky();
    // Cielo (estirar, con ligero parallax vertical 0)
    ctx.drawImage(skyCanvas, 0, 0, W, H);

    // Auroras boreales (Noche Polar / Aurora / Cielo Prémium)
    if (map.id === 'aurora' || map.id === 'nevadoM' || map.id === 'premium') drawAurora(ctx);

    // Estrellas
    if (map.stars) {
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(st.ph));
        ctx.globalAlpha = Math.max(0.1, tw);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
        if (st.r > 1.3 && tw > 0.85) {
          // destello en cruz de las estrellas grandes
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(st.x - st.r * 3, st.y);
          ctx.lineTo(st.x + st.r * 3, st.y);
          ctx.moveTo(st.x, st.y - st.r * 3);
          ctx.lineTo(st.x, st.y + st.r * 3);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      if (shoot) {
        const a = Math.max(0, 1 - shoot.l / 0.9);
        const g = ctx.createLinearGradient(shoot.x, shoot.y, shoot.x + 90, shoot.y - 45);
        g.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(2) + ')');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(shoot.x, shoot.y);
        ctx.lineTo(shoot.x + 90, shoot.y - 45);
        ctx.stroke();
      }
    }

    drawFarMountains(ctx);

    // Nubes (flotan suavemente y llevan sombra por debajo)
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      const cy = cl.y + Math.sin(bgT * 0.6 + i * 1.7) * 4;
      ctx.fillStyle = 'rgba(40,60,110,0.10)';
      ctx.globalAlpha = 0.7;
      drawCloud(ctx, cl.x + 2, cy + 7 * cl.s, cl.s * 0.96);
      ctx.fillStyle = map.cloud;
      drawCloud(ctx, cl.x, cy, cl.s);
    }
    ctx.globalAlpha = 1;
    drawOvercast(ctx);
    drawDayNight(ctx);

    // Bandada lejana
    if (flock) {
      ctx.strokeStyle = 'rgba(30,40,70,0.38)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let i = 0; i < flock.n; i++) {
        const bx = flock.x + i * 22 + (i % 2) * 8;
        const by = flock.y + Math.abs(i - flock.n / 2) * 7 + Math.sin(bgT * 2 + i) * 3;
        const fl = Math.sin(bgT * 9 + i * 1.3) * 5;
        ctx.beginPath();
        ctx.moveTo(bx - 7, by - fl);
        ctx.quadraticCurveTo(bx - 3, by - 2, bx, by);
        ctx.quadraticCurveTo(bx + 3, by - 2, bx + 7, by - fl);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }

    // Colinas lejanas
    drawHills(ctx, 1, map.hill1, 0.4);
    drawHills(ctx, 0.65, map.hill2, 0.7);

    // Estructuras características del escenario (siluetas con parallax)
    drawStructures(ctx);
    drawTreeline(ctx);
    drawDayShade(ctx);
    drawFauna(ctx);
    drawMist(ctx);
    drawFog(ctx);
    drawPrecip(ctx, false);

    // Partículas ambientales del mapa (lluvia, nieve, brasas, pétalos, motas)
    const st = ambStyle(map.id);
    if (st && amb.length) {
      ctx.save();
      if (st.type === 'motes' || st.type === 'embers') ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < amb.length; i++) {
        drawAmb(ctx, i, st);
      }
      ctx.restore();
    }

    // Destello de relámpago (tormenta)
    if (flash > 0) {
      ctx.fillStyle = 'rgba(235,245,255,' + Math.min(0.55, flash * 0.55).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // Burbujas (submarino)
    if (map.bubbles) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(b.x + b.r * 0.3, b.y - b.r * 0.3, b.r * 0.25, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Suelo
    drawGround(ctx);
  }

  /* Estructuras de fondo propias de cada familia de mapas. No son decorativas
   * del todo: refuerzan la identidad del escenario (ciudad, bosque, volcán,
   * desierto, hielo, cielo prémium) sin tapar los tubos ni al ave. */
  function drawStructures(ctx) {
    const id = map.id;
    const h = H - Math.max(64, H * 0.11);
    ctx.save();
    if (id === 'premium') {
      // Agujas de cristal flotantes con brillo prémium
      const off = (scroll * 300) % 240;
      for (let i = -1; i < Math.ceil(W / 240) + 1; i++) {
        const x = i * 240 - off + 60;
        const hh = 70 + ((i * 53) % 70);
        const gr = ctx.createLinearGradient(x, h, x, h - hh);
        gr.addColorStop(0, 'rgba(45,60,130,0.85)');
        gr.addColorStop(1, 'rgba(125,227,255,0.15)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(x - 26, h);
        ctx.lineTo(x - 6, h - hh);
        ctx.lineTo(x + 8, h - hh - 26);
        ctx.lineTo(x + 22, h - hh * 0.6);
        ctx.lineTo(x + 30, h);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(199,166,255,0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    } else if (
      ['ciudad', 'cyber', 'neon', 'arcade', 'volt', 'glitch', 'prisma'].indexOf(id) !== -1
    ) {
      // Skyline con ventanas encendidas
      const off = (scroll * 260) % 110;
      for (let i = -1; i < Math.ceil(W / 110) + 2; i++) {
        const x = i * 110 - off;
        const bh = 40 + ((i * 37) % 90);
        ctx.fillStyle = 'rgba(18,22,52,0.78)';
        ctx.fillRect(x, h - bh, 74, bh);
        ctx.fillStyle = 'rgba(255,224,102,0.35)';
        for (let wy = h - bh + 10; wy < h - 8; wy += 16) {
          for (let wx = x + 8; wx < x + 64; wx += 16) {
            if ((wx + wy) % 3 === 0) ctx.fillRect(wx, wy, 5, 7);
          }
        }
      }
    } else if (['forest', 'selva', 'selva2', 'pantano'].indexOf(id) !== -1) {
      // Línea de árboles
      const off = (scroll * 220) % 90;
      ctx.fillStyle = 'rgba(20,60,32,0.55)';
      for (let i = -1; i < Math.ceil(W / 90) + 1; i++) {
        const x = i * 90 - off;
        const th = 60 + ((i * 41) % 46);
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + 26, h - th);
        ctx.lineTo(x + 52, h);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(x + 20, h - 10, 12, 14);
      }
    } else if (['volcano', 'prehist', 'rubi'].indexOf(id) !== -1) {
      // Conos volcánicos con lava
      const off = (scroll * 240) % 320;
      for (let i = -1; i < Math.ceil(W / 320) + 1; i++) {
        const x = i * 320 - off + 40;
        ctx.fillStyle = 'rgba(60,26,30,0.8)';
        ctx.beginPath();
        ctx.moveTo(x - 110, h);
        ctx.lineTo(x, h - 150);
        ctx.lineTo(x + 110, h);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,110,64,0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 14, h - 136);
        ctx.quadraticCurveTo(x + 18, h - 90, x - 8, h);
        ctx.stroke();
      }
    } else if (['desierto', 'playa'].indexOf(id) !== -1) {
      // Dunas y cactus lejanos
      const off = (scroll * 180) % 220;
      ctx.fillStyle = 'rgba(255,214,140,0.28)';
      for (let i = -1; i < Math.ceil(W / 220) + 1; i++) {
        const x = i * 220 - off;
        ctx.beginPath();
        ctx.ellipse(x + 60, h, 150, 34, 0, Math.PI, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(60,90,50,0.6)';
      for (let i = -1; i < Math.ceil(W / 220) + 1; i++) {
        const x = i * 220 - off + 150;
        ctx.fillRect(x, h - 40, 7, 42);
        ctx.fillRect(x - 9, h - 30, 9, 6);
        ctx.fillRect(x + 7, h - 24, 8, 6);
      }
    } else if (['tundra', 'nevadoM', 'cristal'].indexOf(id) !== -1) {
      // Picos de hielo
      const off = (scroll * 200) % 260;
      for (let i = -1; i < Math.ceil(W / 260) + 1; i++) {
        const x = i * 260 - off + 40;
        ctx.fillStyle = 'rgba(205,240,255,0.38)';
        ctx.beginPath();
        ctx.moveTo(x - 90, h);
        ctx.lineTo(x, h - 120);
        ctx.lineTo(x + 90, h);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.moveTo(x - 22, h - 90);
        ctx.lineTo(x, h - 120);
        ctx.lineTo(x + 22, h - 90);
        ctx.closePath();
        ctx.fill();
      }
    } else if (id === 'biolum') {
      // Hongos gigantes luminosos con tallo oscuro
      const off = (scroll * 210) % 200;
      for (let i = -1; i < Math.ceil(W / 200) + 1; i++) {
        const x = i * 200 - off + 50;
        const hh = 54 + ((i * 29) % 36);
        ctx.fillStyle = 'rgba(10,20,30,0.7)';
        ctx.fillRect(x - 6, h - hh, 12, hh);
        const g = ctx.createRadialGradient(x, h - hh, 2, x, h - hh, 46);
        g.addColorStop(0, 'rgba(57,255,201,0.55)');
        g.addColorStop(1, 'rgba(57,255,201,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, h - hh, 46, 30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(20,40,40,0.75)';
        ctx.beginPath();
        ctx.ellipse(x, h - hh, 30, 18, 0, Math.PI, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'orbital') {
      // Estación espacial: módulos y antenas con ventanas iluminadas
      const off = (scroll * 230) % 180;
      for (let i = -1; i < Math.ceil(W / 180) + 1; i++) {
        const x = i * 180 - off;
        ctx.fillStyle = 'rgba(30,38,66,0.8)';
        ctx.fillRect(x, h - 46, 96, 46);
        ctx.strokeStyle = 'rgba(79,227,255,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, h - 46, 96, 46);
        ctx.fillStyle = 'rgba(79,227,255,0.55)';
        for (let wx = x + 10; wx < x + 86; wx += 18) {
          ctx.fillRect(wx, h - 34, 8, 8);
        }
        ctx.fillRect(x + 44, h - 70, 4, 24);
        ctx.beginPath();
        ctx.arc(x + 46, h - 72, 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(79,227,255,0.8)';
        ctx.fill();
      }
    } else if (id === 'panal') {
      // Celdas de panal dorado apiladas al fondo
      const off = (scroll * 190) % 68;
      ctx.strokeStyle = 'rgba(109,67,18,0.35)';
      ctx.lineWidth = 2;
      ctx.fillStyle = 'rgba(255,210,110,0.3)';
      for (let row = 0; row < 3; row++) {
        const ry = h - 14 - row * 34;
        const rowOff = row % 2 === 0 ? 0 : 29;
        for (let i = -1; i < Math.ceil(W / 58) + 1; i++) {
          const x = i * 58 - off + rowOff;
          drawHexOutlineBg(ctx, x, ry, 24);
        }
      }
    }
    ctx.restore();
  }

  // Hexágono relleno + contorno (panal), usado solo por drawStructures
  function drawHexOutlineBg(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI / 3) * k - Math.PI / 6;
      const px = cx + Math.cos(ang) * r,
        py = cy + Math.sin(ang) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function drawCloud(ctx, x, y, s) {
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 24 * s, y - 12 * s, 18 * s, 0, Math.PI * 2);
    ctx.arc(x + 46 * s, y, 20 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cortina de aurora boreal (ondas de luz verde/violeta)
  function drawAurora(ctx) {
    const cols = ['rgba(70,220,160,0.16)', 'rgba(140,110,255,0.14)', 'rgba(0,220,255,0.12)'];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      const baseY = H * (0.12 + b * 0.07);
      ctx.moveTo(-20, baseY + 12);
      for (let x = 0; x <= W + 40; x += 40) {
        const wob =
          Math.sin(scroll * 60 + x * 0.02 + b * 2.1) * 26 +
          Math.sin(x * 0.045 + ambT * 1.3 + b) * 14;
        ctx.lineTo(x, baseY + wob);
      }
      ctx.lineTo(W + 20, baseY + 46);
      ctx.lineTo(-20, baseY + 46);
      ctx.closePath();
      ctx.fillStyle = cols[b];
      ctx.fill();
    }
    ctx.restore();
  }

  // Dibuja una partícula ambiental según el tipo del mapa
  function drawAmb(ctx, i, st) {
    const a = amb[i];
    if (st.type === 'rain') {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = a.col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x + 8, a.y + 18);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (st.type === 'snow') {
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = a.col;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (st.type === 'petals') {
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = a.col;
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, a.size, a.size * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    } else {
      // motes / brasas: gloria luminosa que titila
      const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(ambT * 3 + a.ph));
      ctx.globalAlpha = tw * 0.9;
      ctx.fillStyle = a.col;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = tw * 0.28;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawHills(ctx, amp, color, layer) {
    const off = (scroll * 300 * layer) % (W + 120);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-off - 120, H);
    const step = 120;
    for (let x = -off - 120; x <= W + 220; x += step) {
      ctx.quadraticCurveTo(x + step / 2, H - amp * 90, x + step, H);
    }
    ctx.lineTo(W + 120, H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawGround(ctx) {
    const gh = Math.max(64, H * 0.11);
    const o = (scroll * 380) % 48;
    ctx.fillStyle = map.ground;
    ctx.fillRect(0, H - gh, W, gh + 2);
    // degradado de profundidad
    const dg = ctx.createLinearGradient(0, H - gh, 0, H);
    dg.addColorStop(0, 'rgba(255,255,255,0.10)');
    dg.addColorStop(0.15, 'rgba(0,0,0,0)');
    dg.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = dg;
    ctx.fillRect(0, H - gh, W, gh + 2);
    // franja superior de tierra
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, H - gh, W, 6);
    // patrón rayas
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const y1 = H - gh / 2;
    for (let x = -o - 48; x < W + 48; x += 48) {
      ctx.moveTo(x, y1);
      ctx.lineTo(x + 24, y1 - 18);
      ctx.lineTo(x + 48, y1);
    }
    ctx.stroke();
    // matas que se mecen con el viento y avanzan con el suelo
    if (gfxDetailMul() >= 0.75) {
      const o2 = (scroll * 380) % 36;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = -o2 - 36; x < W + 36; x += 36) {
        const k = Math.floor((x + scroll * 380) / 36);
        const h = 6 + ((k * 7) % 5);
        const sw = Math.sin(bgT * 2.4 + k * 0.9) * 3;
        ctx.moveTo(x, H - gh + 1);
        ctx.quadraticCurveTo(x + sw * 0.4, H - gh - h * 0.6, x + sw, H - gh - h);
        ctx.moveTo(x + 5, H - gh + 1);
        ctx.quadraticCurveTo(x + 5 + sw * 0.3, H - gh - h * 0.5, x + 7 + sw, H - gh - h * 0.8);
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
      // florecitas / piedritas que avanzan con el suelo
      if (!map.stars && !map.bubbles) {
        const sp = 97;
        const o3 = (scroll * 380) % sp;
        const cols = ['#ff8a80', '#fff176', '#ffffff', '#ce93d8'];
        for (let x = -o3 - sp; x < W + sp; x += sp) {
          const k = Math.floor((x + scroll * 380) / sp);
          if (k % 3 === 0) continue;
          const fy = H - gh + 10 + (k % 3) * 8;
          const sway = Math.sin(bgT * 2 + k) * 1.5;
          ctx.fillStyle = cols[((k % 4) + 4) % 4];
          ctx.beginPath();
          ctx.arc(x + sway, fy, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,200,0,0.9)';
          ctx.beginPath();
          ctx.arc(x + sway, fy, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }


  /* ================= Vida: clima dinámico, capas extra y fauna ================= */
  let wKind = 'clear';
  let wNext = null;
  let wK = 0; // intensidad actual 0..1
  let wTarget = 0;
  let wTimer = 18;
  let drops = [];
  let splashes = [];
  let bolt = null;
  let snowAcc = 0;
  let fogT = 0;
  const seenWeather = {};
  let fauna = [];
  let faunaT = 3;
  let birdPos = null;
  let onFind = null;

  function groundH() {
    return Math.max(64, H * 0.11);
  }
  function lowFx() {
    return !!(window.PERF && PERF.isLow());
  }
  function isOpenSky() {
    return map && !map.stars && !map.bubbles;
  }
  function coldMap() {
    return map && ['tundra', 'nevadoM', 'aurora'].indexOf(map.id) >= 0;
  }
  // Mapas con su propia precipitación (lluvia, nieve, brasas): no se les suma clima
  function ownPrecip() {
    const a = map && ambStyle(map.id);
    return !!a && (a.type === 'rain' || a.type === 'snow' || a.type === 'embers');
  }
  function pvWorld() {
    return window.PV_WORLD || {};
  }
  function weatherAllowed() {
    return map && !pvWorld().weatherOff && !lowFx() && !map.stars && !map.bubbles && !ownPrecip();
  }
  function pickWeather() {
    const opts = coldMap()
      ? [['clear', 30], ['snow', 40], ['fog', 30]]
      : [['clear', 34], ['rain', 28], ['fog', 18], ['storm', 12], ['clear', 8]];
    let tot = 0;
    opts.forEach((o) => (tot += o[1]));
    let r = Math.random() * tot;
    for (let i = 0; i < opts.length; i++) {
      r -= opts[i][1];
      if (r <= 0) return opts[i][0];
    }
    return 'clear';
  }

  /* ---- Ciclo día/noche durante la partida (v3.31) ---- */
  let dayTarget = 0; // 0..1 fase del ciclo (0 = mediodía)
  let dayK = 0;
  let dayStars = null;
  function setDay(v) {
    dayTarget = v || 0;
  }
  function dayInfo() {
    // night: 0..1 cuánta noche hay; tint: color/alpha del filtro
    const p = ((dayK % 1) + 1) % 1;
    let night = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    if (p < 0.5) {
      a = 0;
    } else if (p < 0.62) {
      const k = (p - 0.5) / 0.12;
      r = 255;
      g = 140;
      b = 60;
      a = 0.2 * k;
      night = 0.15 * k;
    } else if (p < 0.7) {
      const k = (p - 0.62) / 0.08;
      r = 255 - 205 * k;
      g = 140 - 90 * k;
      b = 60 + 100 * k;
      a = 0.2 + 0.16 * k;
      night = 0.15 + 0.85 * k;
    } else if (p < 0.88) {
      r = 50;
      g = 50;
      b = 160;
      a = 0.36;
      night = 1;
    } else {
      const k = (p - 0.88) / 0.12;
      r = 50 + 205 * k;
      g = 50 + 70 * k;
      b = 160 - 20 * k;
      a = 0.36 * (1 - k) + 0.12 * k * (1 - k);
      night = 1 - k;
    }
    return { night: night, r: r | 0, g: g | 0, b: b | 0, a: a };
  }
  function nightK() {
    return !map || map.stars || map.bubbles || pvWorld().dayNightOff ? 0 : dayInfo().night;
  }
  function updateDay(dt) {
    // suaviza saltos de puntuación: avanza hacia el objetivo por el camino corto hacia delante
    let d = dayTarget - dayK;
    if (d < -0.5) d += 1;
    if (Math.abs(d) < 0.0005) return;
    dayK += d * Math.min(1, dt * 1.2);
  }
  // Oscurece el paisaje (colinas, árboles) de noche
  function drawDayShade(ctx) {
    if (!map || map.stars || map.bubbles || lowFx() || pvWorld().dayNightOff) return;
    const di = dayInfo();
    if (di.night <= 0.05) return;
    ctx.fillStyle = 'rgba(18,24,70,' + (0.34 * di.night).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H - groundH());
  }
  function drawDayNight(ctx) {
    if (!map || map.stars || map.bubbles || lowFx() || pvWorld().dayNightOff) return;
    const di = dayInfo();
    if (di.a <= 0.005 && di.night <= 0.01) return;
    ctx.save();
    ctx.fillStyle = 'rgba(' + di.r + ',' + di.g + ',' + di.b + ',' + di.a.toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H - groundH());
    if (di.night > 0.05) {
      // cielo nocturno que tapa el sol y las nubes claras
      const sg = ctx.createLinearGradient(0, 0, 0, H - groundH());
      sg.addColorStop(0, 'rgba(10,14,48,' + (0.82 * di.night).toFixed(3) + ')');
      sg.addColorStop(1, 'rgba(34,40,100,' + (0.6 * di.night).toFixed(3) + ')');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, W, H - groundH());
    }
    if (di.night > 0.3) {
      if (!dayStars || dayStars.w !== W) {
        dayStars = { w: W, list: [] };
        for (let i = 0; i < 46; i++) dayStars.list.push([Math.random() * W, Math.random() * H * 0.55, 0.6 + Math.random() * 1.4, Math.random() * 6.28]);
      }
      ctx.fillStyle = '#fff';
      for (let i = 0; i < dayStars.list.length; i++) {
        const st = dayStars.list[i];
        ctx.globalAlpha = (di.night - 0.3) * (0.4 + 0.6 * Math.abs(Math.sin(bgT * 1.4 + st[3])));
        ctx.beginPath();
        ctx.arc(st[0], st[1], st[2], 0, Math.PI * 2);
        ctx.fill();
      }
      // luna llena con halo
      const mx = W * 0.8;
      const my = H * 0.14;
      const mg = ctx.createRadialGradient(mx, my, 6, mx, my, 54);
      mg.addColorStop(0, 'rgba(255,248,225,' + (0.5 * (di.night - 0.3)).toFixed(3) + ')');
      mg.addColorStop(1, 'rgba(255,248,225,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = mg;
      ctx.fillRect(mx - 60, my - 60, 120, 120);
      ctx.globalAlpha = (di.night - 0.3) * 1.2;
      ctx.fillStyle = '#fff8e1';
      ctx.beginPath();
      ctx.arc(mx, my, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = (di.night - 0.3) * 0.5;
      ctx.fillStyle = '#d7cfa8';
      [[-6, -4, 4], [5, 3, 3], [-2, 8, 2.4]].forEach((c) => {
        ctx.beginPath();
        ctx.arc(mx + c[0], my + c[1], c[2], 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();
  }

  function resetLife() {
    wKind = 'clear';
    wNext = null;
    wK = 0;
    wTarget = 0;
    wTimer = 14 + Math.random() * 16;
    drops = [];
    splashes = [];
    bolt = null;
    snowAcc = 0;
    fauna = [];
    faunaT = 2 + Math.random() * 2;
  }
  function weatherInfo() {
    return { kind: wKind, k: wK, snow: snowAcc, seen: seenWeather, bolt: !!bolt && bolt.l < 0.1 };
  }
  function setBird(x, y) {
    birdPos = x === null || x === undefined ? null : { x: x, y: y };
  }
  function setOnFind(f) {
    onFind = f;
  }
  function forceWeather(kind) {
    wNext = kind;
    wTarget = 0;
  }

  function updateWeather(dt, sp) {
    if (!weatherAllowed()) {
      if (wK > 0 || wKind !== 'clear') {
        wTarget = 0;
        wK = Math.max(0, wK - dt * 1.5);
        if (wK === 0) wKind = 'clear';
      }
      snowAcc = Math.max(0, snowAcc - dt * 0.05);
      return;
    }
    wTimer -= dt;
    if (wTimer <= 0 && !wNext) {
      wTimer = 26 + Math.random() * 26;
      const nk = pickWeather();
      if (nk !== wKind) {
        wNext = nk;
        wTarget = 0;
      } else wTimer = 8;
    }
    wK += (wTarget - wK) * Math.min(1, dt * 1.1);
    if (wNext && wK < 0.03) {
      wK = 0;
      wKind = wNext;
      wNext = null;
      wTarget = wKind === 'clear' ? 0 : 1;
      if (wKind !== 'clear') seenWeather[wKind] = true;
      if (onFind && wKind !== 'clear') onFind('w_' + wKind);
    }
    fogT += dt;
    const want = wKind === 'rain' ? 70 : wKind === 'storm' ? 100 : wKind === 'snow' ? 46 : 0;
    const nd = Math.round(want * Math.min(1, wK) * (lowFx() ? 0.5 : 1));
    while (drops.length < nd) {
      drops.push({ x: Math.random() * (W + 120), y: -Math.random() * H, v: 0.8 + Math.random() * 0.5, f: Math.random() < 0.3, ph: Math.random() * 6.28 });
    }
    if (drops.length > nd) drops.length = nd;
    const gh = groundH();
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (wKind === 'snow') {
        d.y += (38 + d.v * 30) * dt;
        d.x += Math.sin(fogT * 1.6 + d.ph) * 18 * dt - 12 * dt;
      } else {
        d.y += 620 * d.v * dt;
        d.x -= (wKind === 'storm' ? 230 : 120) * dt * d.v;
      }
      if (d.y > H - gh + (d.f ? 6 : 0) || d.x < -30) {
        if (wKind !== 'snow' && d.f && splashes.length < 14 && d.y > H - gh) splashes.push({ x: d.x, y: H - gh + 2, l: 0 });
        d.y = -10 - Math.random() * 40;
        d.x = Math.random() * (W + 120);
      }
    }
    for (let i = splashes.length - 1; i >= 0; i--) {
      splashes[i].l += dt;
      if (splashes[i].l > 0.28) splashes.splice(i, 1);
    }
    if (wKind === 'storm' && wK > 0.6) {
      if (Math.random() < dt * 0.22) {
        flash = Math.max(flash, 0.55 + Math.random() * 0.4);
        const bx = 40 + Math.random() * (W - 80);
        const pts = [[bx, 0]];
        let y = 0;
        let x = bx;
        while (y < H - groundH() - 30) {
          y += 30 + Math.random() * 40;
          x += (Math.random() - 0.5) * 50;
          pts.push([x, y]);
        }
        bolt = { pts: pts, l: 0 };
      }
      flash = Math.max(0, flash - dt * 2.4);
    }
    if (bolt) {
      bolt.l += dt;
      if (bolt.l > 0.22) bolt = null;
    }
    if (wKind === 'snow') snowAcc = Math.min(1, snowAcc + dt * wK / 55);
    else snowAcc = Math.max(0, snowAcc - dt / 70);
  }

  function drawOvercast(ctx) {
    if (wK <= 0.01) return;
    if (wKind === 'rain' || wKind === 'storm') {
      ctx.fillStyle = 'rgba(38,50,78,' + ((wKind === 'storm' ? 0.34 : 0.2) * wK).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    } else if (wKind === 'snow') {
      ctx.fillStyle = 'rgba(225,235,248,' + (0.14 * wK).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawFog(ctx) {
    if (wKind !== 'fog' || wK <= 0.01) return;
    const gh = groundH();
    ctx.save();
    ctx.fillStyle = 'rgba(235,242,250,' + (0.1 * wK).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) {
      const y = H - gh - 30 - i * (H * 0.16);
      const off = (fogT * (12 + i * 7) + i * 130) % (W + 400);
      const g = ctx.createLinearGradient(0, y - 60, 0, y + 60);
      g.addColorStop(0, 'rgba(240,246,252,0)');
      g.addColorStop(0.5, 'rgba(240,246,252,' + ((0.3 - i * 0.06) * wK).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(240,246,252,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-off, y - 60, W + 400, 120);
      ctx.fillRect(-off + W + 400, y - 60, W + 400, 120);
    }
    ctx.restore();
  }

  function drawPrecip(ctx, front) {
    if (wK <= 0.02 || !drops.length) return;
    ctx.save();
    if (wKind === 'snow') {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (!!d.f !== front) continue;
        ctx.globalAlpha = (front ? 0.9 : 0.6) * wK;
        ctx.beginPath();
        ctx.arc(d.x, d.y, front ? 2.8 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = wKind === 'storm' ? '#cfe3ff' : '#e4f1ff';
      ctx.lineCap = 'round';
      const sl = wKind === 'storm' ? 0.38 : 0.2;
      ctx.lineWidth = front ? 1.7 : 1;
      ctx.beginPath();
      ctx.globalAlpha = (front ? 0.55 : 0.32) * wK;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (!!d.f !== front) continue;
        const L = (front ? 20 : 13) * d.v;
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + L * sl, d.y - L);
      }
      ctx.stroke();
      if (front) {
        ctx.globalAlpha = 0.5 * wK;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let i = 0; i < splashes.length; i++) {
          const sp = splashes[i];
          const r = 2 + sp.l * 30;
          ctx.moveTo(sp.x + r, sp.y);
          ctx.arc(sp.x, sp.y, r, Math.PI, 0);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
    if (front && bolt) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,' + Math.max(0, 1 - bolt.l / 0.22).toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      ctx.shadowColor = '#b3d4ff';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      bolt.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ---- Capas de parallax extra ---- */
  function drawFarMountains(ctx) {
    if (!map || map.bubbles) return;
    const gh = groundH();
    const off = (scroll * 300 * 0.16) % 520;
    ctx.save();
    ctx.globalAlpha = map.stars ? 0.5 : 0.42;
    ctx.fillStyle = ENTS.lighten(map.hill1, map.stars ? -18 : 14);
    ctx.beginPath();
    ctx.moveTo(-off - 520, H);
    for (let x = -off - 520, k = 0; x <= W + 560; x += 130, k++) {
      const hh = 80 + ((k * 53) % 70) + (k % 3 === 0 ? 40 : 0);
      ctx.lineTo(x, H - gh - hh * 0.55);
      ctx.lineTo(x + 65, H - gh - 20);
    }
    ctx.lineTo(W + 560, H);
    ctx.closePath();
    ctx.fill();
    // nieve en las cumbres
    if (coldMap() || wKind === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let x = -off - 520, k = 0; x <= W + 560; x += 130, k++) {
        const hh = 80 + ((k * 53) % 70) + (k % 3 === 0 ? 40 : 0);
        const ty = H - gh - hh * 0.55;
        ctx.beginPath();
        ctx.moveTo(x - 12, ty + 14);
        ctx.lineTo(x, ty);
        ctx.lineTo(x + 12, ty + 14);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTreeline(ctx) {
    if (!map || map.stars || lowFx()) return;
    const gh = groundH();
    const base = H - gh + 2;
    const off = (scroll * 300 * 0.95) % 840;
    const col = ENTS.lighten(map.hill2, -26);
    ctx.save();
    ctx.fillStyle = col;
    if (map.bubbles) {
      // algas que ondulan
      ctx.strokeStyle = col;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.75;
      for (let x = -off - 120, k = 0; x < W + 200; x += 84, k++) {
        const h = 50 + ((k * 37) % 60);
        const sw = Math.sin(bgT * 1.6 + k) * 9;
        ctx.beginPath();
        ctx.moveTo(x, base);
        ctx.bezierCurveTo(x + sw, base - h * 0.35, x - sw, base - h * 0.7, x + sw * 1.2, base - h);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    ctx.globalAlpha = 0.85;
    for (let x = -off - 120, k = 0; x < W + 200; x += 84, k++) {
      const kk = k + Math.floor((scroll * 300 * 0.95) / 840) * 10;
      const h = 56 + ((Math.abs(kk) * 37) % 54);
      const round = Math.abs(kk) % 3 === 0;
      const sway = Math.sin(bgT * 1.3 + kk) * 1.6;
      ctx.fillRect(x - 3, base - h * 0.32, 6, h * 0.32);
      ctx.beginPath();
      if (round) {
        ctx.ellipse(x + sway, base - h * 0.62, h * 0.3, h * 0.36, 0, 0, Math.PI * 2);
      } else {
        for (let t2 = 0; t2 < 3; t2++) {
          const yy = base - h * (0.3 + t2 * 0.26);
          const ww = h * (0.34 - t2 * 0.08);
          ctx.moveTo(x - ww + sway * t2 * 0.3, yy);
          ctx.lineTo(x + sway * (t2 + 1) * 0.4, yy - h * 0.34);
          ctx.lineTo(x + ww + sway * t2 * 0.3, yy);
        }
      }
      ctx.fill();
      if (wKind === 'snow' || coldMap()) {
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + snowAcc * 0.4).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(x + sway, base - h * (round ? 0.9 : 0.96), h * 0.12, h * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
      }
    }
    ctx.restore();
  }

  function drawMist(ctx) {
    if (!map || map.stars || map.bubbles || lowFx()) return;
    const gh = groundH();
    const off = (scroll * 300 * 1.2) % 640;
    const g = ctx.createLinearGradient(0, H - gh - 70, 0, H - gh + 4);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0.22)');
    ctx.save();
    ctx.fillStyle = g;
    for (let x = -off - 320; x < W + 320; x += 320) {
      ctx.beginPath();
      ctx.ellipse(x + 160, H - gh - 6, 200, 34 + Math.sin(bgT * 0.6 + x * 0.01) * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Primer plano: matorrales y hojas que pasan MÁS rápido que el mundo.
  function drawFront(ctx) {
    if (!map) return;
    drawPrecip(ctx, true);
    if (lowFx()) return;
    const gh = groundH();
    if (!map.stars && !map.bubbles) {
      const sp = 210;
      const off = (scroll * 300 * 1.55) % sp;
      const col = ENTS.lighten(map.ground, -34);
      ctx.save();
      ctx.fillStyle = col;
      for (let x = -off - sp; x < W + sp; x += sp) {
        const k = Math.floor((x + scroll * 300 * 1.55) / sp);
        if (((k % 3) + 3) % 3 === 1) continue;
        const sw = Math.sin(bgT * 2.2 + k) * 2.4;
        const r = 16 + (((k * 7) % 5) + 5) % 5 * 3;
        const by = H - gh * 0.28;
        ctx.beginPath();
        ctx.ellipse(x + sw, by, r * 1.5, r * 0.7, 0, Math.PI, 0);
        ctx.ellipse(x + r * 1.1 + sw, by, r, r * 0.55, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(x - r * 1.5 + sw, by, r * 3.6, gh * 0.3);
      }
      ctx.restore();
    }
  }

  /* ---- Fauna ---- */
  function faunaKinds() {
    if (!map || ownPrecip()) return [];
    if (map.bubbles) return ['fish'];
    if (nightK() > 0.5 && !map.stars) return ['firefly', 'firefly', 'butterfly'].slice(0, 2);
    if (map.id === 'water' || map.id === 'esmeralda') return ['dragonfly'];
    if (map.stars) return map.id === 'space' ? [] : ['firefly'];
    return ['butterfly', 'butterfly', 'dragonfly'];
  }
  const BF_COLS = ['#ffb74d', '#f48fb1', '#81d4fa', '#ce93d8', '#fff176', '#a5d6a7'];
  function spawnFauna() {
    const kinds = faunaKinds();
    if (!kinds.length) return;
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    const gh = groundH();
    const y = k === 'fish' ? H * (0.25 + Math.random() * 0.5) : H * (0.2 + Math.random() * 0.45);
    const n = k === 'fish' ? 3 : 1;
    const dir = k === 'fish' && Math.random() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      fauna.push({
        kind: k,
        x: dir < 0 ? W + 30 + i * 26 : -30 - i * 26,
        y: y + i * 12 + (Math.random() - 0.5) * 14,
        vx: dir * (k === 'fish' ? 50 + Math.random() * 20 : 24 + Math.random() * 22),
        vy: 0,
        ph: Math.random() * 6.28,
        col: BF_COLS[Math.floor(Math.random() * BF_COLS.length)],
        s: k === 'fish' ? 0.8 + Math.random() * 0.5 : 0.8 + Math.random() * 0.4,
        scare: 0,
        found: false,
        base: y,
        gh: gh,
      });
    }
  }
  function updateFauna(dt, sp) {
    if (lowFx() || !map || pvWorld().faunaOff) {
      fauna.length = 0;
      return;
    }
    faunaT -= dt;
    const cap = Math.round(5 * gfxDetailMul());
    if (faunaT <= 0) {
      faunaT = 3 + Math.random() * 4;
      if (fauna.length < cap && !(wKind === 'rain' || wKind === 'storm')) spawnFauna();
    }
    const world = sp * 0.35;
    for (let i = fauna.length - 1; i >= 0; i--) {
      const c = fauna[i];
      c.ph += dt * (c.kind === 'butterfly' ? 9 : c.kind === 'dragonfly' ? 30 : c.kind === 'fish' ? 7 : 3);
      c.scare = Math.max(0, c.scare - dt * 1.4);
      let ax = 0;
      let ay = 0;
      if (c.kind === 'butterfly') {
        ay = Math.sin(c.ph * 0.35) * 70;
        ax = Math.cos(c.ph * 0.22) * 22;
      } else if (c.kind === 'dragonfly') {
        ay = Math.sin(c.ph * 0.12) * 40;
        ax = Math.sin(c.ph * 0.05) * 60;
      } else if (c.kind === 'firefly') {
        ay = Math.sin(c.ph * 0.9) * 26;
        ax = Math.cos(c.ph * 0.6) * 16;
      } else if (c.kind === 'fish') {
        ay = Math.sin(c.ph * 0.4) * 24;
      }
      c.vy += (ay - c.vy) * Math.min(1, dt * 2.5);
      let vx = c.vx + ax - world;
      let vy = c.vy;
      if (birdPos) {
        const dx = c.x - birdPos.x;
        const dy = c.y - birdPos.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 120) {
          if (d < 46 && !c.found) {
            c.found = true;
            if (onFind) onFind('f_' + c.kind);
          }
          const f = (1 - d / 120) * (c.kind === 'fish' ? 260 : 190);
          vx += (dx / (d || 1)) * f;
          vy += (dy / (d || 1)) * f;
          c.scare = 1;
        }
      }
      c.x += vx * dt;
      c.y += vy * dt;
      c.y = Math.min(c.y, H - c.gh - 14);
      if (c.x < -80 || c.x > W + 80 || c.y < -40) fauna.splice(i, 1);
    }
  }
  function drawFauna(ctx) {
    if (!fauna.length) return;
    ctx.save();
    for (let i = 0; i < fauna.length; i++) {
      const c = fauna[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      const face = c.vx < 0 ? -1 : 1;
      if (c.kind === 'butterfly') {
        const f = Math.abs(Math.sin(c.ph));
        ctx.scale(c.s, c.s);
        ctx.fillStyle = c.col;
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 0.8;
        for (let sd = -1; sd <= 1; sd += 2) {
          ctx.beginPath();
          ctx.ellipse(sd * 5 * f, -3, 6 * (0.3 + f * 0.7), 7, sd * 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(sd * 4 * f, 4, 4 * (0.3 + f * 0.7), 5, -sd * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#37293a';
        ctx.fillRect(-0.9, -6, 1.8, 13);
      } else if (c.kind === 'dragonfly') {
        ctx.scale(face * c.s, c.s);
        ctx.strokeStyle = '#2a7d8e';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-9, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        ctx.fillStyle = '#26c6da';
        ctx.beginPath();
        ctx.arc(8, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#e0f7fa';
        const wf = Math.sin(c.ph) * 0.5;
        for (let sd = -1; sd <= 1; sd += 2) {
          ctx.beginPath();
          ctx.ellipse(1, sd * (5 + wf * 2), 7, 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(-3, sd * (5 - wf * 2), 6, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (c.kind === 'firefly') {
        const gl = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(c.ph * 1.7));
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 14);
        g.addColorStop(0, 'rgba(255,245,150,' + (0.9 * gl).toFixed(2) + ')');
        g.addColorStop(1, 'rgba(255,245,150,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'fish') {
        ctx.scale(face * c.s, c.s);
        const sw = Math.sin(c.ph) * 3;
        ctx.fillStyle = c.col;
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(-15, -5 + sw);
        ctx.lineTo(-15, 5 + sw);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(4.5, -1.2, 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#222';
        ctx.beginPath();
        ctx.arc(4.8, -1.2, 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function getMap() {
    return map;
  }

  return { init, resize, update, draw, drawFront, getMap, reset, weatherInfo, setDay, setBird, setOnFind, forceWeather };
})();
