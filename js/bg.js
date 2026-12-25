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

  function getMap() {
    return map;
  }

  return { init, resize, update, draw, getMap, reset };
})();
