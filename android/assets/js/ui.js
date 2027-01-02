/* Interfaz: pantallas, tienda, mapas, progreso, ajustes, modales, toasts */
window.UI = (function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  let currentGeneric = null;

  function hideAllScreens() {
    [
      'screen-loading',
      'screen-home',
      'screen-pause',
      'screen-over',
      'screen-cleared',
      'screen-generic',
      'screen-modepick',
    ].forEach((id) => {
      $(id).classList.add('hidden');
    });
  }

  // Animación del ave + nido en la pantalla de inicio
  let homeRaF = null;
  function startHomeAnim() {
    const cv = document.getElementById('homeBird');
    if (!cv || homeRaF) return;
    const c = cv.getContext('2d');
    const frame = (ms) => {
      const home = document.getElementById('screen-home');
      if (!home || home.classList.contains('hidden') || !document.getElementById('homeBird')) {
        homeRaF = null;
        return;
      }
      drawNestScene(c, Math.max(1, Math.round(cv.width / NW)), ms);
      homeRaF = requestAnimationFrame(frame);
    };
    homeRaF = requestAnimationFrame(frame);
  }

  // Escena del hogar (v3.21): cielo con colinas, nubes y astros animados, suelo con
  // textura, nido tejido que evoluciona (techo, árbol, torres), plantas, adornos,
  // luces animadas, huevos incubando y el ave posada. Lógica 360x240, lienzo x2.
  let nestStatic = null;
  const NW = 360,
    NH = 240;
  function hexRgb(h) {
    h = String(h || '#000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixHex(a, b, t) {
    const A = hexRgb(a),
      B = hexRgb(b);
    return (
      'rgb(' +
      Math.round(A[0] + (B[0] - A[0]) * t) +
      ',' +
      Math.round(A[1] + (B[1] - A[1]) * t) +
      ',' +
      Math.round(A[2] + (B[2] - A[2]) * t) +
      ')'
    );
  }
  function lumHex(h) {
    const c = hexRgb(h);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function rngMk(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function roundRectP(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function nestBase(level) {
    return 20 + Math.min(9, level) * 4;
  }
  function drawFloorTexture(c, fl, fy, w, h, rnd) {
    const id = fl.id;
    if (id === 'fl-pasto' || id === 'fl-petalo') {
      for (let i = 0; i < 160; i++) {
        const x = rnd() * w,
          y = fy + 2 + rnd() * (h - fy);
        const g = 6 + rnd() * 7;
        c.strokeStyle = mixHex(fl.bg1, rnd() < 0.5 ? '#ffffff' : '#1d5a1d', 0.25 + rnd() * 0.3);
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + (rnd() - 0.5) * 4, y - g * 0.6, x + (rnd() - 0.5) * 6, y - g);
        c.stroke();
      }
      if (id === 'fl-petalo') {
        c.font = '8px sans-serif';
        for (let i = 0; i < 18; i++) c.fillText('🌸', rnd() * w, fy + 8 + rnd() * (h - fy - 8));
      }
    } else if (id === 'fl-madera') {
      c.strokeStyle = 'rgba(60,30,10,.35)';
      c.lineWidth = 1;
      for (let y = fy + 12; y < h; y += 12) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
      for (let y = fy, r = 0; y < h; y += 12, r++)
        for (let x = (r % 2) * 30; x < w; x += 60) {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x, Math.min(h, y + 12));
          c.stroke();
        }
    } else if (id === 'fl-marmol') {
      c.strokeStyle = 'rgba(120,130,150,.35)';
      c.lineWidth = 1;
      for (let x = -20; x < w + 40; x += 36) {
        c.beginPath();
        c.moveTo(x + 18, fy);
        c.lineTo(x, h);
        c.stroke();
      }
      for (let y = fy + 14; y < h; y += 14) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
    } else if (id === 'fl-lava') {
      c.strokeStyle = 'rgba(255,230,120,.7)';
      c.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        let x = rnd() * w,
          y = fy + 4;
        c.beginPath();
        c.moveTo(x, y);
        for (let k = 0; k < 4; k++) c.lineTo((x += (rnd() - 0.5) * 30), (y += 8 + rnd() * 4));
        c.stroke();
      }
    } else {
      // arena, nieve, nubes…: granulado suave
      for (let i = 0; i < 140; i++) {
        c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.08)';
        c.beginPath();
        c.arc(rnd() * w, fy + 4 + rnd() * (h - fy), 0.6 + rnd() * 1.4, 0, 7);
        c.fill();
      }
    }
  }
  function drawHills(c, bg, fy, w) {
    const dark = lumHex(bg.bg1) < 110;
    const ocean = bg.id === 'bg-oceano';
    const col1 = ocean ? mixHex(bg.bg2, '#1a6aa8', 0.55) : mixHex(bg.bg2, dark ? '#10122a' : '#4a8a58', 0.5);
    const col2 = ocean ? mixHex(bg.bg2, '#0e4f88', 0.7) : mixHex(bg.bg2, dark ? '#0a0c1e' : '#2f6a40', 0.65);
    c.fillStyle = col1;
    c.beginPath();
    c.moveTo(0, fy);
    for (let x = 0; x <= w; x += 12) c.lineTo(x, fy - 26 - Math.sin(x / 46) * 14 - Math.sin(x / 17) * 3);
    c.lineTo(w, fy);
    c.fill();
    c.fillStyle = col2;
    c.beginPath();
    c.moveTo(0, fy);
    for (let x = 0; x <= w; x += 12) c.lineTo(x, fy - 12 - Math.sin(x / 31 + 2) * 9);
    c.lineTo(w, fy);
    c.fill();
  }
  function drawNestBody(c, ni, rnd) {
    const L = ni.level;
    const base = nestBase(L);
    const ry = base * 0.42;
    // sombra
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.beginPath();
    c.ellipse(0, 10, base + 8, 8, 0, 0, 7);
    c.fill();
    // árbol (nivel 5+)
    if (L >= 5) {
      const tx = base + 26;
      c.fillStyle = '#6b4220';
      c.beginPath();
      c.moveTo(tx - 13, 26);
      c.quadraticCurveTo(tx - 9, -40, tx - 5, -120);
      c.lineTo(tx + 9, -120);
      c.quadraticCurveTo(tx + 11, -40, tx + 15, 26);
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,.18)';
      c.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.moveTo(tx - 6 + i * 3, 20);
        c.lineTo(tx - 4 + i * 2.4, -110);
        c.stroke();
      }
      // rama bajo el nido
      c.strokeStyle = '#6b4220';
      c.lineWidth = 7;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(tx - 8, -6);
      c.quadraticCurveTo(base * 0.4, 14, -base * 0.9, 8);
      c.stroke();
      c.lineCap = 'butt';
      ['#3f9a4a', '#4cb05a', '#58c068'].forEach((col, k) => {
        c.fillStyle = col;
        for (let i = 0; i < 7; i++) {
          c.beginPath();
          c.arc(tx + 2 + Math.cos(i * 1.3 + k) * (22 + k * 6), -124 + Math.sin(i * 1.3 + k) * (14 + k * 4), 20 - k * 2, 0, 7);
          c.fill();
        }
      });
    }
    // torretas de piedra (nivel 7+)
    if (L >= 7) {
      const tw = 16 + (L - 7) * 3;
      const th = 46 + (L - 7) * 10;
      [-1, 1].forEach((sd) => {
        const x = sd * (base + 6);
        const g = c.createLinearGradient(x - tw / 2, 0, x + tw / 2, 0);
        g.addColorStop(0, '#9aa3b0');
        g.addColorStop(1, '#c9d0d9');
        c.fillStyle = g;
        c.fillRect(x - tw / 2, -th, tw, th + 14);
        c.fillStyle = '#8a93a0';
        for (let k = 0; k < 3; k++) c.fillRect(x - tw / 2 + k * (tw / 3), -th - 5, tw / 3 - 2, 6);
        c.strokeStyle = 'rgba(0,0,0,.15)';
        c.lineWidth = 1;
        for (let y = -th + 8; y < 12; y += 9) {
          c.beginPath();
          c.moveTo(x - tw / 2, y);
          c.lineTo(x + tw / 2, y);
          c.stroke();
        }
        c.fillStyle = '#ffd666';
        c.fillRect(x - 2, -th + 14, 4, 8);
        if (L >= 9) {
          c.fillStyle = '#ffcf33';
          c.beginPath();
          c.arc(x, -th - 8, tw * 0.5, Math.PI, 0);
          c.fill();
          c.fillRect(x - 1, -th - 24, 2, 8);
        }
      });
    }
    // nido: borde trasero
    c.strokeStyle = '#5e3818';
    c.lineWidth = 6;
    c.beginPath();
    c.ellipse(0, 0, base, ry, 0, Math.PI, 0);
    c.stroke();
    // interior con profundidad
    const ig = c.createRadialGradient(0, -2, 2, 0, 0, base);
    ig.addColorStop(0, '#d9a766');
    ig.addColorStop(1, '#7a4a22');
    c.fillStyle = ig;
    c.beginPath();
    c.ellipse(0, 0, base - 3, ry - 1, 0, 0, 7);
    c.fill();
    // plumas del forro
    for (let i = 0; i < 6 + L * 2; i++) {
      const a = rnd() * 6.28,
        r = rnd() * (base - 12);
      c.save();
      c.translate(Math.cos(a) * r, Math.sin(a) * r * 0.4);
      c.rotate(rnd() * 3);
      c.fillStyle = ['#fff4d6', '#ffe0b0', '#f5f0ff'][i % 3];
      c.globalAlpha = 0.8;
      c.beginPath();
      c.ellipse(0, 0, 5, 1.7, 0, 0, 7);
      c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
  }
  function drawNestFront(c, ni, rnd) {
    const L = ni.level;
    const base = nestBase(L);
    const ry = base * 0.42;
    // pared tejida: muchas ramitas
    const pal = ['#6e421c', '#8a5a2b', '#a87238', '#5a3516', '#c08a45'];
    const n = Math.round(base * 3.2);
    for (let i = 0; i < n; i++) {
      const t = rnd();
      const th = t * Math.PI;
      const r = 0.82 + rnd() * 0.22;
      const x = Math.cos(th) * base * r;
      const y = Math.sin(th) * ry * r + rnd() * 5;
      const len = 9 + rnd() * 9;
      const ang = (rnd() - 0.5) * 0.9 + (th - Math.PI / 2) * -0.25;
      c.strokeStyle = pal[(rnd() * pal.length) | 0];
      c.lineWidth = 1.4 + rnd() * 1.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x - Math.cos(ang) * len * 0.5, y - Math.sin(ang) * len * 0.5);
      c.lineTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5);
      c.stroke();
    }
    c.lineCap = 'butt';
    // brillo del borde delantero
    c.strokeStyle = 'rgba(255,225,160,.55)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.ellipse(0, 0, base - 1, ry - 0.5, 0, 0.12, Math.PI - 0.12);
    c.stroke();
    // musgo y florecitas
    if (L >= 2) {
      for (let i = 0; i < 4 + L * 2; i++) {
        const th = rnd() * Math.PI;
        c.fillStyle = rnd() < 0.7 ? '#5fae52' : '#7fd06a';
        c.beginPath();
        c.arc(Math.cos(th) * base * 0.97, Math.sin(th) * ry * 0.95 + 1, 2 + rnd() * 2.2, 0, 7);
        c.fill();
      }
    }
    if (L >= 3) {
      c.font = '9px sans-serif';
      c.textAlign = 'center';
      for (let i = 0; i < 3; i++) c.fillText(['🌸', '🌼', '🍃'][i], (i - 1) * base * 0.55, ry * 0.9 + 3);
    }
    // techo (nivel 4+)
    if (L >= 4) {
      const rw = base + 14;
      const rh = 30 + Math.min(L - 4, 5) * 3;
      c.fillStyle = '#7a5230';
      c.fillRect(-rw + 8, -rh - 4, 4, rh + 4);
      c.fillRect(rw - 12, -rh - 4, 4, rh + 4);
      const rg = c.createLinearGradient(0, -rh - 22, 0, -rh + 8);
      rg.addColorStop(0, L >= 8 ? '#8f4adf' : '#d9553a');
      rg.addColorStop(1, L >= 8 ? '#6a2fb0' : '#a83a26');
      c.fillStyle = rg;
      c.beginPath();
      c.moveTo(-rw - 4, -rh + 6);
      c.lineTo(0, -rh - 26);
      c.lineTo(rw + 4, -rh + 6);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,.2)';
      c.lineWidth = 1;
      for (let k = 1; k < 4; k++) {
        c.beginPath();
        c.moveTo(-rw - 4 + k * 5, -rh + 6 - k * 8);
        c.lineTo(rw + 4 - k * 5, -rh + 6 - k * 8);
        c.stroke();
      }
      if (L >= 6) {
        c.strokeStyle = '#5a3a1c';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(0, -rh - 26);
        c.lineTo(0, -rh - 44);
        c.stroke();
        c.fillStyle = '#ff5a5a';
        c.beginPath();
        c.moveTo(1, -rh - 44);
        c.lineTo(15, -rh - 39);
        c.lineTo(1, -rh - 34);
        c.fill();
        c.fillStyle = '#ffe28a';
        c.fillRect(-5, -rh - 12, 10, 9);
      }
    }
  }
  function drawProp(c, d, x, y, big) {
    // sombra + pieza con borde luminoso
    c.save();
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.beginPath();
    c.ellipse(x, y + 3, big * 0.5, big * 0.14, 0, 0, 7);
    c.fill();
    c.font = big + 'px sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#000';
    c.globalAlpha = 1;
    c.shadowColor = 'rgba(0,0,0,.3)';
    c.shadowBlur = 4;
    c.fillText(d.art, x, y - 2);
    c.restore();
  }
  function renderStaticLayer(S, bg, fl, po, rg, pl, pr, ni) {
    const off = document.createElement('canvas');
    off.width = NW * S;
    off.height = NH * S;
    const c = off.getContext('2d');
    c.scale(S, S);
    const w = NW,
      h = NH;
    const rnd = rngMk(1234 + ni.level * 77);
    const fy = h - 48;
    // (el cielo se pinta animado en drawNestScene)
    // arte temático del fondo, grande y suave
    c.globalAlpha = 0.22;
    c.font = '54px sans-serif';
    c.textAlign = 'center';
    c.fillText(bg.art, w * 0.84, 62);
    c.globalAlpha = 1;
    drawHills(c, bg, fy, w);
    // suelo
    const fG = c.createLinearGradient(0, fy, 0, h);
    fG.addColorStop(0, fl.bg1);
    fG.addColorStop(1, fl.bg2);
    c.fillStyle = fG;
    c.fillRect(0, fy, w, h - fy);
    drawFloorTexture(c, fl, fy, w, h, rnd);
    c.fillStyle = 'rgba(255,255,255,.45)';
    c.fillRect(0, fy, w, 2);
    c.fillStyle = 'rgba(0,0,0,.12)';
    c.fillRect(0, fy + 2, w, 3);
    // póster colgado
    if (po.art) {
      c.save();
      c.translate(14, 12);
      c.shadowColor = 'rgba(0,0,0,.35)';
      c.shadowBlur = 6;
      c.shadowOffsetY = 2;
      c.fillStyle = '#f6e9cf';
      roundRectP(c, 0, 0, 50, 44, 6);
      c.fill();
      c.shadowColor = 'transparent';
      const pg = c.createLinearGradient(0, 0, 0, 44);
      pg.addColorStop(0, po.bg1);
      pg.addColorStop(1, po.bg2);
      c.fillStyle = pg;
      roundRectP(c, 4, 4, 42, 36, 4);
      c.fill();
      c.strokeStyle = '#8a5a2b';
      c.lineWidth = 2;
      roundRectP(c, 0, 0, 50, 44, 6);
      c.stroke();
      c.font = '22px sans-serif';
      c.textAlign = 'center';
      c.fillText(po.art, 25, 31);
      c.restore();
    }
    // alfombra con flecos
    if (rg.art) {
      c.save();
      c.translate(w / 2, h - 15);
      c.fillStyle = 'rgba(0,0,0,.18)';
      c.beginPath();
      c.ellipse(0, 3, 74, 14, 0, 0, 7);
      c.fill();
      c.fillStyle = rg.bg1;
      c.beginPath();
      c.ellipse(0, 0, 70, 13, 0, 0, 7);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.55)';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(0, -1, 58, 10, 0, 0, 7);
      c.stroke();
      c.fillStyle = rg.bg2;
      c.beginPath();
      c.ellipse(0, -2, 46, 7.5, 0, 0, 7);
      c.fill();
      c.font = '12px sans-serif';
      c.textAlign = 'center';
      c.fillText(rg.art, -34, 3);
      c.fillText(rg.art, 34, 3);
      c.restore();
    }
    // plantas a la izquierda, adornos a la derecha
    if (pl.id !== 'pl-nada') drawProp(c, pl, 62, fy + 12, 34);
    if (pr.id !== 'pr-nada') drawProp(c, pr, w - 62, fy + 12, 38);
    // nido
    c.save();
    c.translate(w / 2, fy - 30);
    const nr = rngMk(99 + ni.level);
    drawNestBody(c, ni, nr);
    // objetos decorativos del nido (uno por moneda ganada)
    c.font = '11px sans-serif';
    c.textAlign = 'center';
    const OBJ_ART = ['🌼', '🪨', '🪶', '🍒', '⭐', '🌿', '🫐', '🍀'];
    for (let i = 0; i < ni.objCount; i++) {
      const p2 = DAT.nestObjPos(i);
      c.fillText(OBJ_ART[p2.t], p2.x + (i % 3) * 3, p2.y + 4);
    }
    drawNestFront(c, ni, nr);
    c.restore();
    return off;
  }
  function drawDynamicSky(c, bg, ms, ni) {
    const dark = lumHex(bg.bg1) < 110;
    if (dark) {
      for (let i = 0; i < 26; i++) {
        const x = (i * 97.3) % NW,
          y = (i * 53.7) % 120;
        c.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(ms / 700 + i));
        c.fillStyle = '#fff';
        c.fillRect(x, y, i % 4 === 0 ? 2 : 1.2, i % 4 === 0 ? 2 : 1.2);
      }
      c.globalAlpha = 1;
    } else {
      c.fillStyle = 'rgba(255,255,255,.75)';
      for (let k = 0; k < 3; k++) {
        const x = ((ms / (70 + k * 30) + k * 140) % (NW + 90)) - 45;
        const y = 22 + k * 24;
        c.beginPath();
        c.arc(x, y, 9, 0, 7);
        c.arc(x + 11, y - 4, 12, 0, 7);
        c.arc(x + 24, y, 9, 0, 7);
        c.fill();
      }
    }
    // chispas alrededor de nidos de nivel alto
    if (ni.level >= 8) {
      for (let i = 0; i < 7; i++) {
        const a = ms / 900 + i * 0.9;
        c.globalAlpha = 0.5 + 0.5 * Math.sin(ms / 250 + i * 2);
        c.fillStyle = '#ffe9a0';
        c.font = '9px sans-serif';
        c.fillText('✦', NW / 2 + Math.cos(a) * 90, 110 + Math.sin(a * 1.3) * 40);
      }
      c.globalAlpha = 1;
    }
  }
  function drawLights(c, li, ms) {
    if (!li || li.id === 'li-nada') return;
    const fy = NH - 48;
    c.save();
    c.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, col, a) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.globalAlpha = a;
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    if (li.id === 'li-farol') {
      const f = 0.55 + 0.15 * Math.sin(ms / 190);
      glow(30, fy - 20, 52, 'rgba(255,190,80,.9)', f);
      glow(NW - 30, fy - 20, 52, 'rgba(255,190,80,.9)', f);
    } else if (li.id === 'li-guirnalda') {
      const cols = ['#ff7ac8', '#ffd54a', '#6ad0ff', '#9bff7a', '#ff9a5a'];
      for (let i = 0; i < 14; i++) {
        const x = 8 + i * 25.5;
        const y = 8 + Math.sin(i * 0.5) * 3 + (i % 2 ? 5 : 0) + Math.pow((i - 6.5) / 6.5, 2) * 10;
        glow(x, y, 16, cols[i % 5], 0.35 + 0.5 * Math.abs(Math.sin(ms / 420 + i)));
      }
    } else if (li.id === 'li-luciernagas') {
      for (let i = 0; i < 14; i++) {
        const x = 20 + ((i * 47) % (NW - 40)) + Math.sin(ms / 900 + i) * 14;
        const y = 70 + ((i * 29) % 110) + Math.cos(ms / 1100 + i * 2) * 10;
        glow(x, y, 9, 'rgba(190,255,90,1)', 0.35 + 0.6 * Math.abs(Math.sin(ms / 500 + i * 1.7)));
      }
    } else if (li.id === 'li-vela') {
      for (let i = 0; i < 4; i++) {
        const x = NW / 2 + (i - 1.5) * 52;
        glow(x, fy - 6, 26, 'rgba(255,170,60,1)', 0.45 + 0.25 * Math.sin(ms / 130 + i * 3));
      }
    } else if (li.id === 'li-neon') {
      const hue = (ms / 20) % 360;
      c.globalAlpha = 0.5;
      c.lineWidth = 4;
      c.strokeStyle = 'hsl(' + hue + ',100%,60%)';
      c.beginPath();
      c.arc(NW / 2, fy + 20, 118, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
      c.strokeStyle = 'hsl(' + ((hue + 120) % 360) + ',100%,60%)';
      c.beginPath();
      c.arc(NW / 2, fy + 20, 108, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
    }
    c.restore();
  }


  /* ---------- v3.29: ambiente del nido (luz, rayos, luciérnagas, hierba) ---------- */
  function nestDayPhase() {
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    if (h >= 20.5 || h < 5.5) return 'night';
    if (h >= 18 && h < 20.5) return 'dusk';
    if (h >= 5.5 && h < 7.5) return 'dawn';
    return 'day';
  }
  function nestAmbientBack(c, bg, ms, ni, nx, ny) {
    const dark = lumHex(bg.bg1) < 110;
    const ph = nestDayPhase();
    // tinte según la hora real: noche azul, atardecer naranja, amanecer rosa
    if (!dark && ph !== 'day') {
      c.fillStyle = ph === 'night' ? 'rgba(12,22,70,0.42)' : ph === 'dusk' ? 'rgba(255,120,40,0.16)' : 'rgba(255,150,170,0.14)';
      c.fillRect(0, 0, NW, NH);
      if (ph === 'night') {
        for (let i = 0; i < 22; i++) {
          c.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(ms / 650 + i * 1.7));
          c.fillStyle = '#fff';
          c.fillRect((i * 83.1) % NW, (i * 47.3) % 100, i % 5 === 0 ? 2 : 1.2, i % 5 === 0 ? 2 : 1.2);
        }
        c.globalAlpha = 1;
        const mg = c.createRadialGradient(NW - 50, 38, 2, NW - 50, 38, 38);
        mg.addColorStop(0, 'rgba(255,255,230,0.95)');
        mg.addColorStop(0.35, 'rgba(255,255,220,0.5)');
        mg.addColorStop(1, 'rgba(255,255,220,0)');
        c.fillStyle = mg;
        c.fillRect(NW - 100, 0, 100, 90);
      }
    }
    // rayos de luz (de día / amanecer)
    if (!dark && (ph === 'day' || ph === 'dawn')) {
      for (let i = 0; i < 3; i++) {
        const sway = Math.sin(ms / 2600 + i * 1.9) * 10;
        const a = 0.07 + 0.04 * Math.sin(ms / 1700 + i);
        const x0 = NW * (0.55 + i * 0.16) + sway;
        const g = c.createLinearGradient(x0, 0, x0 - 70, NH - 40);
        g.addColorStop(0, 'rgba(255,248,210,' + (a * 2).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,248,210,0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x0 - 12, 0);
        c.lineTo(x0 + 22, 0);
        c.lineTo(x0 - 48, NH - 40);
        c.lineTo(x0 - 112, NH - 40);
        c.closePath();
        c.fill();
      }
    }
    // resplandor cálido bajo el nido + sombra de contacto
    const gl = c.createRadialGradient(nx, ny + 14, 4, nx, ny + 14, 70 + 6 * Math.sin(ms / 900));
    gl.addColorStop(0, ph === 'night' || dark ? 'rgba(255,190,90,0.38)' : 'rgba(255,230,150,0.28)');
    gl.addColorStop(1, 'rgba(255,200,100,0)');
    c.fillStyle = gl;
    c.fillRect(nx - 90, ny - 70, 180, 150);
    c.fillStyle = 'rgba(0,0,0,0.22)';
    c.beginPath();
    c.ellipse(nx, ny + 20, nestBase(ni.level) * 1.05, 6, 0, 0, Math.PI * 2);
    c.fill();
    // luciérnagas (noche/oscuro) o motas de polen (día)
    const glow = dark || ph === 'night' || ph === 'dusk';
    const n = glow ? 16 : 10;
    for (let i = 0; i < n; i++) {
      const bx = (i * 61.7 + Math.sin(ms / 1900 + i * 2.3) * 24 + ms / (glow ? 90 : 60)) % (NW + 20) - 10;
      const by = 70 + ((i * 37.3) % 120) + Math.sin(ms / 1300 + i * 1.7) * 14;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(ms / (glow ? 480 : 900) + i * 1.3));
      if (glow) {
        const fg = c.createRadialGradient(bx, by, 0, bx, by, 7);
        fg.addColorStop(0, 'rgba(255,255,150,' + (0.9 * tw).toFixed(2) + ')');
        fg.addColorStop(1, 'rgba(255,255,100,0)');
        c.fillStyle = fg;
        c.fillRect(bx - 7, by - 7, 14, 14);
      } else {
        c.fillStyle = 'rgba(255,255,255,' + (0.55 * tw).toFixed(2) + ')';
        c.beginPath();
        c.arc(bx, by, 1.5, 0, Math.PI * 2);
        c.fill();
      }
    }
    // mariposa de día
    if (ph === 'day' && !dark) {
      const bx = NW * 0.5 + Math.cos(ms / 2300) * 120;
      const by = 90 + Math.sin(ms / 1500) * 22 + Math.sin(ms / 3100) * 10;
      const w = Math.abs(Math.sin(ms / 70)) * 5 + 1;
      c.fillStyle = '#ff8ad8';
      c.beginPath();
      c.ellipse(bx - 2, by, w, 4, -0.5, 0, Math.PI * 2);
      c.ellipse(bx + 2, by, w, 4, 0.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#4a2a60';
      c.fillRect(bx - 0.6, by - 3, 1.2, 6);
    }
  }
  function nestAmbientFront(c, bg, ms) {
    // hierba en primer plano que se mece
    const dark = lumHex(bg.bg1) < 110;
    c.fillStyle = dark ? 'rgba(20,60,50,0.9)' : 'rgba(46,125,50,0.85)';
    const baseY = NH - 6;
    for (let x = -4; x < NW + 6; x += 7) {
      const h = 14 + ((x * 13) % 11);
      const sw = Math.sin(ms / 700 + x * 0.21) * 3;
      c.beginPath();
      c.moveTo(x, baseY + 8);
      c.quadraticCurveTo(x + sw * 0.5, baseY - h * 0.5, x + sw, baseY - h);
      c.quadraticCurveTo(x + 3 + sw * 0.4, baseY - h * 0.4, x + 5, baseY + 8);
      c.closePath();
      c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,0.18)';
    for (let x = 3; x < NW; x += 29) {
      const sw = Math.sin(ms / 700 + x * 0.21) * 3;
      c.fillRect(x + sw * 0.8, baseY - 14 - ((x * 13) % 11) * 0.5, 1.2, 8);
    }
    // viñeta suave
    const vg = c.createRadialGradient(NW / 2, NH / 2, NH * 0.45, NW / 2, NH / 2, NW * 0.65);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,10,30,0.28)');
    c.fillStyle = vg;
    c.fillRect(0, 0, NW, NH);
  }

  function drawNestScene(c, S, ms) {
    const s = SAVE.get();
    const dc = s.nest.decor;
    const bg = DAT.getDecor(dc.bg);
    const fl = DAT.getDecor(dc.floor);
    const po = DAT.getDecor(dc.poster);
    const rg = DAT.getDecor(dc.rug);
    const pl = DAT.getDecor(dc.plant || 'pl-nada');
    const pr = DAT.getDecor(dc.prop || 'pr-nada');
    const li = DAT.getDecor(dc.light || 'li-nada');
    const ni = DAT.nestInfo(s.stats.coinsGot || 0);
    const k = [bg.id, fl.id, po.id, rg.id, pl.id, pr.id, ni.level, ni.objCount, S].join('|');
    if (!nestStatic || nestStatic.k !== k)
      nestStatic = { k: k, off: renderStaticLayer(S, bg, fl, po, rg, pl, pr, ni) };
    c.setTransform(S, 0, 0, S, 0, 0);
    c.clearRect(0, 0, NW, NH);
    // cielo animado detrás de la capa estática: se pinta primero el degradado y las nubes
    const sky = c.createLinearGradient(0, 0, 0, NH - 48);
    sky.addColorStop(0, bg.bg1);
    sky.addColorStop(1, bg.bg2);
    c.fillStyle = sky;
    c.fillRect(0, 0, NW, NH);
    drawDynamicSky(c, bg, ms, ni);
    c.drawImage(nestStatic.off, 0, 0, NW, NH);
    drawLights(c, li, ms);
    const nx = NW / 2;
    const ny = NH - 48 - 30;
    const base = nestBase(ni.level);
    nestAmbientBack(c, bg, ms, ni, nx, ny);

    // huevos incubando junto al nido (tiempo real)
    c.save();
    c.translate(nx, ny);
    SAVE.eggIncubating().forEach((e, i) => {
      const ex = -base - 2 - i * 16;
      const busy = Math.sin(ms / 300 + i) * 2;
      c.font = '13px sans-serif';
      c.textAlign = 'center';
      c.fillText(e.done ? '🐣' : '🥚', ex, -6 - i * 4 + busy);
      c.globalAlpha = e.done ? 1 : 0.55;
      c.fillStyle = '#cdefff';
      c.fillRect(ex - 7, 6 - i * 4 + busy, 14, 3);
      c.fillStyle = '#ffd54f';
      c.fillRect(ex - 7, 6 - i * 4 + busy, 14 * (e.pct / 100), 3);
      c.globalAlpha = 1;
    });
    c.restore();

    // estela del ave equipada (FX) detrás del ave
    const skin = DAT.getSkin(s.skin);
    const hat = s.hat ? DAT.getHat(s.hat) : null;
    const fx = DAT.getFx(s.fx);
    const bob = Math.sin(ms / 240) * 4;
    if (fx && fx.color) {
      c.globalAlpha = 0.2;
      for (let i = 1; i <= 5; i++) {
        c.fillStyle = fx.color;
        c.beginPath();
        c.arc(nx - 8 - i * 10, ny + bob * 0.4 + (i % 2 ? -4 : 5), 11 - i * 1.7, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    const flap = 0.62 + 0.38 * Math.sin(ms / 95);
    ENTS.drawBird(c, nx, ny - 6 + bob, {
      skin: skin,
      hat: hat,
      t: ms / 600,
      wingPhase: flap,
      squash: 1,
      rot: Math.sin(ms / 420) * 0.05,
      r: 20,
      stage: SAVE.skinStage(s.skin),
      golden: !!skin.golden,
      ghost: false,
    });
    nestAmbientFront(c, bg, ms);
  }

  function showLoading() {
    hideAllScreens();
    $('screen-loading').classList.remove('hidden');
  }

  function showHome() {
    hideAllScreens();
    $('screen-home').classList.remove('hidden');
    refreshHome();
    startHomeAnim();
    setTimeout(startFriendsWatch, 2500);
    $('screen-generic').classList.add('hidden');
  }

  function refreshHome() {
    const s = SAVE.get();
    const best = (s.stats && s.stats.best) || 0;
    const flights = (s.stats && s.stats.flights) || 0;
    const streak = SAVE.dailyInfo ? SAVE.dailyInfo().streak || 0 : s.dailyStreak || 0;
    $('homeCoins').textContent = s.coins;
    try {
      applyThemeLook();
      paintHomeTheme();
    } catch (e) {}
    $('homeBest').textContent = best;
    const hb = document.getElementById('homeBestHero');
    if (hb) hb.textContent = best;
    const hf = document.getElementById('homeFlightsHero');
    if (hf) hf.textContent = flights;
    const hs = document.getElementById('homeStreakHero');
    if (hs) hs.textContent = streak;
    const ps = document.getElementById('btnPlaySub');
    if (ps)
      ps.textContent = best
        ? 'Récord: ' + best + ' pts · Nivel ' + s.level
        : 'Elige un modo y supera tu récord.';
    $('homeLevel').textContent = 'Nv. ' + s.level;
    const cur = SAVE.xpFor(s.level);
    $('homeXp').style.width = Math.min(100, Math.round((s.xp / cur) * 100)) + '%';
    const partsEl = document.getElementById('homeParts');
    if (partsEl) partsEl.textContent = SAVE.partsCount();
    // saludo emotivo según la hora, el récord y la racha
    const tg = document.getElementById('homeTagline');
    if (tg) {
      const hr = new Date().getHours();
      const hi = hr < 6 ? '🌙 Vuelo nocturno' : hr < 12 ? '☀️ Buenos días' : hr < 19 ? '🌤️ Buenas tardes' : '🌆 Buenas noches';
      const nm = (s.name || s.playerName || '').toString().slice(0, 16);
      let msg = hi + (nm ? ', ' + nm : '') + '.';
      if (streak >= 2) msg += ' 🔥 Racha de ' + streak + ' días.';
      else if (best > 0) msg += ' ¿Superas tu récord de ' + best + '?';
      else msg += ' Tu primer vuelo te espera.';
      const rb = effectiveUi().homeBanner;
      tg.textContent = rb ? '📣 ' + rb : msg;
      tg.classList.toggle('has-banner', !!rb); // el aviso del equipo también se ve en móviles
    }
    const nmEl = document.getElementById('homeName');
    if (nmEl) nmEl.textContent = SAVE.getProfile().name || 'Jugador';
    const shEl = document.getElementById('homeShields');
    if (shEl) {
      const stock = SAVE.shieldCount();
      shEl.textContent = '🛡️ ' + stock;
      shEl.title =
        'Escudos guardados: ' +
        stock +
        '. Se acumulan entre compras, pero cada partida solo puede gastar 1 al bloquear un choque. Los 🛡️ que recoges en vuelo son aparte y solo duran esa partida.';
    }
    const stop = document.getElementById('homeSoundIco');
    stop.textContent = s.set.sfx ? '🔊' : '🔇';
    const btnReplay = document.getElementById('btnReplay');
    if (btnReplay) {
      const rp = s.replay;
      if (rp) {
        btnReplay.classList.remove('hidden');
        btnReplay.textContent = '🎬 Replay · ' + rp.score + ' pts';
      } else {
        btnReplay.classList.add('hidden');
      }
    }
    // Continuar: retoma el último modo guardado (el progreso meta ya está a salvo)
    const cont = document.getElementById('btnContinue');
    if (cont) {
      const label =
        { free: 'Vuelo libre', zen: 'Zen', boss: 'Jefe', wind: 'Viento' }[s.set.mode] ||
        'Vuelo libre';
      cont.querySelector('.bc-title').textContent = 'Continuar · ' + label;
      cont.querySelector('.bc-sub').textContent = s.stats.flights
        ? 'Récord ' + s.stats.best + ' pts · Nv. ' + s.level
        : 'Tu primer vuelo te espera';
    }
    // Avisos importantes (recompensas, misiones, herramientas rotas)
    const notice = document.getElementById('homeNotice');
    if (notice) {
      const alerts = homeAlerts(s);
      if (alerts.length) {
        notice.classList.remove('hidden');
        notice.innerHTML = alerts
          .slice(0, 2)
          .map(
            (a) =>
              '<button class="home-alert ' +
              a.kind +
              '" data-alert="' +
              a.action +
              '"><span>' +
              a.icon +
              '</span><b>' +
              a.text +
              '</b></button>',
          )
          .join('');
        notice.querySelectorAll('[data-alert]').forEach((b) => {
          b.onclick = () => {
            SND.sfx.click();
            handleAlert(b.getAttribute('data-alert'));
          };
        });
      } else {
        notice.classList.add('hidden');
        notice.innerHTML = '';
      }
    }
    // Tutorial de bienvenida (solo hasta que el jugador lo cierra)
    const tut = document.getElementById('homeTutorial');
    if (tut) tut.classList.toggle('hidden', s.tutorialDone === true);
    updateHomeBadges(s);
    drawDaily();
    drawDailyRun();
    drawHomeTools();
    drawNestStatus();
    startEggTick();
  }

  // Estado remoto publicado por el panel de administración (config, eventos, bloqueo).
  let remoteEvents = [];
  let remoteNews = [];
  let remoteConfig = {};
  let remoteBan = { active: false, reason: '' };

  /* Interfaz remota efectiva: ajustes fijos + cambios programados activos ahora. */
  function effectiveUi() {
    const base = (remoteConfig && remoteConfig.ui) || {};
    const out = {
      homeBanner: base.homeBanner || '',
      forceLite: !!base.forceLite,
      world: Object.assign({}, base.world || {}),
      sectionsOff: Object.assign({}, base.sectionsOff || {}),
      sectionsMsg: base.sectionsMsg || '',
      panelNotes: Object.assign({}, base.panelNotes || {}),
      themeForce: base.themeForce || '',
      themeOff: !!base.themeOff,
    };
    const now = Date.now();
    (base.schedule || []).forEach((e) => {
      if (now < e.from || now >= e.to) return;
      if (e.type === 'banner') out.homeBanner = e.text;
      else if (e.type === 'lite') out.forceLite = true;
      else if (e.type === 'theme' && e.kind) out.themeForce = e.kind;
      else if (e.type === 'off' && e.kind) {
        out.sectionsOff[e.kind] = true;
        if (e.text) out.sectionsMsg = e.text;
      } else if (e.type === 'note' && e.kind && e.text) out.panelNotes[e.kind] = e.text;
    });
    return out;
  }

  /* =================== TEMPORADAS TEMÁTICAS (v3.24) =================== */
  function applyThemeLook() {
    const a = DAT.activeTheme && DAT.activeTheme();
    const root = document.documentElement;
    DAT.THEMES.forEach((t) => root.classList.toggle('season-' + t.id, !!a && a.theme.id === t.id));
    let fx = document.getElementById('themeFx');
    if (!a || root.classList.contains('pv-lite')) {
      if (fx) fx.remove();
      return;
    }
    if (fx && fx.dataset.t === a.theme.id) return;
    if (fx) fx.remove();
    fx = document.createElement('div');
    fx.id = 'themeFx';
    fx.className = 'theme-fx';
    fx.dataset.t = a.theme.id;
    fx.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 14; i++) {
      const sp = document.createElement('span');
      sp.textContent = a.theme.fx[i % a.theme.fx.length];
      sp.style.left = Math.round((i / 14) * 100 + Math.random() * 6) + '%';
      sp.style.animationDuration = 9 + Math.random() * 9 + 's';
      sp.style.animationDelay = -Math.random() * 14 + 's';
      sp.style.fontSize = 12 + Math.round(Math.random() * 12) + 'px';
      fx.appendChild(sp);
    }
    document.body.appendChild(fx);
  }
  function fmtThemeLeft(ms) {
    const d = Math.floor(ms / 86400000);
    const h = Math.floor((ms % 86400000) / 3600000);
    return d > 0 ? d + ' d ' + h + ' h' : h + ' h ' + Math.floor((ms % 3600000) / 60000) + ' min';
  }
  // Evento del panel en la portada: el que tenga premios listos o el primero.
  function paintHomeEvent() {
    const ref = document.getElementById('homeTutorial');
    if (!ref || !ref.parentNode) return;
    let el = document.getElementById('homeEventCard');
    const list = activeRemoteEvents();
    const ev = list.find((e) => SAVE.eventsReady([e])) || list[0];
    if (!ev) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('button');
      el.id = 'homeEventCard';
      el.className = 'home-theme';
      el.onclick = () => {
        SND.sfx.click();
        openGeneric('events');
      };
      ref.parentNode.insertBefore(el, ref.nextSibling);
    }
    const sty = EVT.STYLES[ev.style];
    el.style.setProperty('--ac', sty.c[0]);
    el.style.setProperty('--ac2', sty.c[1]);
    const ready = SAVE.eventsReady([ev]);
    const info = SAVE.eventInfo(ev);
    const doneN = ev.missions.filter((m) => info.missions[m.id].done).length;
    const bits = [];
    if (ready) bits.push('🎁 ' + (ready === 1 ? '1 premio por reclamar' : ready + ' premios por reclamar'));
    else if (ev.missions.length) bits.push('🎯 ' + doneN + ' / ' + ev.missions.length + ' misiones');
    else bits.push(ev.desc || EVT.KINDS[ev.kind].what);
    if (ev.win && ev.win.end) bits.push('quedan ' + EVT.left(ev.win.end - Date.now()));
    el.innerHTML = '<span class="ht-ico">' + esc(ev.icon) + '</span><span class="ht-txt"><b>' + esc(ev.name) + '</b><small>' + esc(bits.join(' · ')) + '</small></span><span class="ht-go">›</span>';
  }
  /* ---------- Torneos ---------- */
  let tours = [];
  let tourGate = (next) => next();
  let tourUnsubs = [];
  let tourBusy = '';
  const tourData = {}; // tabla → { me, rows, rank, err } ya leída de la nube
  const tourAsked = {}; // tablas pedidas en esta sesión para avisar de premios
  const tourNow = () => (window.CLOUD && CLOUD.serverNow ? CLOUD.serverNow() : Date.now());
  function setTours(list) {
    tours = list || [];
    flushTours();
    checkTourPrizes();
    refreshHome();
    if (currentGeneric === 'tour') keepPlace(renderTours);
  }
  function applyTourBoard(t, ed, d) {
    const rows = TOUR.rank(t, ed, d.rows);
    const me = d.me && TOUR.valid(t, ed, d.me) ? d.me : null;
    const row = me && rows.find((r) => r.uid === me.uid);
    tourData[ed.board] = { me: d.me, rows: rows, rank: row ? row.rank : me ? d.ahead + 1 : 0 };
  }
  function loadTour(t, ed) {
    return CLOUD.tourBoard(ed.board, 100).then(
      (d) => applyTourBoard(t, ed, d),
      () => (tourData[ed.board] = Object.assign({ rows: [] }, tourData[ed.board], { err: true })),
    );
  }
  function findEdition(board) {
    for (const t of tours) {
      const e = TOUR.editions(t, tourNow());
      const ed = [e.now, e.prev].find((x) => x && x.board === board);
      if (ed) return { t: t, ed: ed };
    }
    return null;
  }
  // Marcas que no se pudieron subir por falta de conexión.
  function flushTours() {
    const all = SAVE.get().tours || {};
    Object.keys(all).forEach((board) => {
      const score = all[board].p;
      const hit = score > 0 && findEdition(board);
      if (!hit) return;
      // Fuera de plazo no se sube: borraría la fecha válida de la mejor marca.
      if (tourNow() > hit.ed.end + 240000) return SAVE.tourNote(board, { p: 0 });
      CLOUD.tourWrite(board, hit.t.attempts, score).then(() => SAVE.tourNote(board, { p: 0 }), () => {});
    });
  }
  function tourPrize(t) {
    const ed = TOUR.editions(t, tourNow()).prev;
    const d = ed && tourData[ed.board];
    if (!ed || !d || d.err || !TOUR.claimable(ed, tourNow())) return null;
    const st = SAVE.tourState(ed.board);
    return { ed: ed, rank: d.rank, best: d.me ? d.me.best : 0, rows: d.rows, prize: TOUR.prizeFor(t, d.rank), claimed: !!(st && st.c) };
  }
  const toursReady = () =>
    tours.filter((t) => {
      const p = tourPrize(t);
      return p && p.prize && !p.claimed;
    }).length;
  // Solo se consulta una edición terminada si este jugador la jugó.
  function checkTourPrizes() {
    tours.forEach((t) => {
      const ed = TOUR.editions(t, tourNow()).prev;
      const st = ed && SAVE.tourState(ed.board);
      if (!st || st.c || tourAsked[ed.board] || !TOUR.claimable(ed, tourNow())) return;
      tourAsked[ed.board] = true;
      loadTour(t, ed).then(() => {
        if (tourData[ed.board].err) tourAsked[ed.board] = false;
        refreshHome();
      });
    });
  }
  const liveTour = () => tours.find((t) => TOUR.status(t, tourNow()) === 'live');
  function tourStop() {
    tourUnsubs.forEach((f) => f());
    tourUnsubs = [];
  }
  function visibleTours() {
    const now = tourNow();
    const order = { live: 0, soon: 1, end: 2 };
    return tours
      .map((t) => ({ t: t, s: TOUR.status(t, now), e: TOUR.editions(t, now) }))
      .filter((x) => x.s === 'live' || x.s === 'soon' || (x.s === 'end' && x.e.prev && (now - x.e.prev.end < 7 * 86400000 || (SAVE.tourState(x.e.prev.board) && TOUR.claimable(x.e.prev, now)))))
      .sort((a, b) => order[a.s] - order[b.s] || ((a.e.now || a.e.next || a.e.prev).start - (b.e.now || b.e.next || b.e.prev).start));
  }
  function tourCard(x) {
    const ed = x.e.now;
    const d = (ed && tourData[ed.board]) || { rows: [] };
    const local = (ed && SAVE.tourState(ed.board)) || { n: 0 };
    const uid = window.CLOUD ? CLOUD.status().uid : '';
    const last = tourPrize(x.t);
    return TOUR.card(
      x.t,
      {
        uid: uid,
        rows: d.rows,
        used: Math.max(d.me ? d.me.games : 0, local.n),
        best: d.me ? d.me.best : 0,
        rank: d.rank,
        busy: tourBusy === x.t.id || (!!ed && !tourData[ed.board]),
        offline: !!d.err || !window.CLOUD || !CLOUD.status().ready,
        banned: x.t.banned.indexOf(uid) !== -1,
        last: last && (last.rank || tourNow() - last.ed.end < 7 * 86400000) ? last : null,
      },
      { now: tourNow(), art: (type, def, w, h) => itemCanvas(type, def, w, h, h * 0.29), on: tourAction },
    );
  }
  function repaintTour(id) {
    if (currentGeneric !== 'tour') return;
    const old = $('genBody').querySelector('.tr[data-tour="' + CSS.escape(id) + '"]');
    const x = visibleTours().find((v) => v.t.id === id);
    if (old && x) old.replaceWith(tourCard(x));
  }
  function renderTours() {
    const body = $('genBody');
    body.innerHTML = '';
    tourStop();
    const list = visibleTours();
    list.forEach((x) => {
      body.appendChild(tourCard(x));
      const e = x.e;
      const jobs = [];
      if (e.now) jobs.push(loadTour(x.t, e.now));
      if (e.prev && TOUR.claimable(e.prev, tourNow()) && (!tourData[e.prev.board] || tourData[e.prev.board].err)) jobs.push(loadTour(x.t, e.prev));
      Promise.all(jobs).then(() => {
        repaintTour(x.t.id);
        refreshHome();
      });
      if (!e.now || !window.CLOUD) return;
      // Tabla en vivo: los 20 primeros. El resto del puesto llega con cada recarga.
      let first = true;
      tourUnsubs.push(
        CLOUD.watchTourBoard(e.now.board, 20, (rows) => {
          const d = tourData[e.now.board];
          if (first || !d || d.err) return (first = false);
          const mine = rows.find((r) => d.me && r.uid === d.me.uid);
          const top = TOUR.rank(x.t, e.now, rows);
          const in20 = mine && top.find((r) => r.uid === mine.uid);
          d.rows = top.concat(d.rows.filter((r) => !top.some((n) => n.uid === r.uid) && r.rank > top.length));
          if (in20) {
            d.me = mine;
            d.rank = in20.rank;
          }
          repaintTour(x.t.id);
        }),
      );
    });
    if (!list.length) {
      const d = document.createElement('div');
      d.className = 'evx-empty';
      d.innerHTML = '<span style="font-size:40px">🏆</span><b>No hay torneos ahora mismo</b>Cuando empiece uno lo verás aquí y en la portada.';
      body.appendChild(d);
    }
    EVT.tick(() => {
      if (currentGeneric === 'tour') keepPlace(renderTours);
    });
  }
  function tourAction(act, t) {
    SND.sfx.click();
    if (act === 'claim') {
      const p = tourPrize(t);
      const got = p && p.prize && SAVE.claimTour(p.ed.board, t.name, p.rank, p.prize.reward);
      if (!got) return toast('Este premio ya no está disponible', 'info');
      SND.sfx.power();
      toast('🎁 ' + EVT.rewardList(got).map((i) => i.name).join(' · '), 'good');
      $('genCoins').textContent = SAVE.get().coins;
      repaintTour(t.id);
      refreshHome();
      return;
    }
    if (act === 'play') tourGate(() => playTour(t));
  }
  function playTour(t) {
    const ed = TOUR.editions(t, tourNow()).now;
    if (!ed || tourBusy) return;
    tourBusy = t.id;
    repaintTour(t.id);
    CLOUD.tourWrite(ed.board, t.attempts).then(
      (r) => {
        tourBusy = '';
        if (!r) {
          toast('Ya usaste todos tus intentos', 'info');
          return loadTour(t, ed).then(() => repaintTour(t.id));
        }
        SAVE.tourNote(ed.board, { n: r.used });
        // Si salió de la pantalla mientras se preparaba, el vuelo empieza igual:
        // el intento ya está gastado.
        currentGeneric = null;
        tourStop();
        const cfg = { seed: ed.seed, map: TOUR.mapOf(t).id, diff: t.diff, rules: t.rules, enemies: t.enemies, powers: t.powers, done: (score) => tourDone(t, ed, r, score) };
        if (G.getState() !== 'menu') G.goMenu();
        G.startTour(cfg);
      },
      () => {
        tourBusy = '';
        toast('No se pudo empezar: revisa tu conexión. No gastaste ningún intento.', 'warn');
        repaintTour(t.id);
      },
    );
  }
  function tourDone(t, ed, r, score) {
    const best = Math.max(r.best, score);
    toast('🏆 Intento ' + r.used + ' de ' + t.attempts + ': ' + score + ' puntos · mejor marca ' + best, 'good');
    if (score <= r.best) return; // no mejora: no hay nada que subir
    const prev = SAVE.tourState(ed.board);
    score = Math.max(score, (prev && prev.p) || 0);
    SAVE.tourNote(ed.board, { p: score });
    if (tourNow() > ed.end + 240000) return toast('El torneo terminó antes de este vuelo', 'info');
    CLOUD.tourWrite(ed.board, t.attempts, score).then(
      () => {
        SAVE.tourNote(ed.board, { p: 0 });
        loadTour(t, ed).then(() => repaintTour(t.id));
      },
      () => toast('Tu marca se subirá cuando vuelva la conexión', 'warn'),
    );
  }
  function paintHomeTour() {
    const ref = document.getElementById('homeTutorial');
    if (!ref || !ref.parentNode) return;
    let el = document.getElementById('homeTourCard');
    const ready = toursReady();
    const t = tours.find((x) => (ready ? (tourPrize(x) || {}).prize && !tourPrize(x).claimed : false)) || liveTour();
    const badge = document.getElementById('badgeTour');
    if (badge) {
      badge.textContent = ready ? '🎁' : '1';
      badge.classList.toggle('hidden', !t);
    }
    if (!t) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('button');
      el.id = 'homeTourCard';
      el.className = 'home-theme';
      el.onclick = () => {
        SND.sfx.click();
        openGeneric('tour');
      };
      ref.parentNode.insertBefore(el, ref.nextSibling);
    }
    const sty = EVT.STYLES[t.style];
    el.style.setProperty('--ac', sty.c[0]);
    el.style.setProperty('--ac2', sty.c[1]);
    const ed = TOUR.editions(t, tourNow()).now;
    const used = ed && SAVE.tourState(ed.board) ? SAVE.tourState(ed.board).n : 0;
    const left = Math.max(0, t.attempts - used);
    const bits = ready ? ['🎁 Tienes un premio por reclamar'] : ['🏆 Torneo', left === 1 ? 'te queda 1 intento' : left ? 'te quedan ' + left + ' intentos' : 'ya jugaste tus intentos', 'termina en ' + EVT.left(ed.end - tourNow())];
    el.innerHTML = '<span class="ht-ico">' + esc(t.icon) + '</span><span class="ht-txt"><b>' + esc(t.name) + '</b><small>' + esc(bits.join(' · ')) + '</small></span><span class="ht-go">›</span>';
  }
  function paintHomeTheme() {
    const home = document.getElementById('screen-home');
    if (!home) return;
    paintHomeEvent();
    paintHomeTour();
    let el = document.getElementById('homeThemeCard');
    const a = DAT.activeTheme && DAT.activeTheme();
    if (!a) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('button');
      el.id = 'homeThemeCard';
      el.className = 'home-theme';
      el.onclick = () => {
        SND.sfx.click();
        openGeneric('events');
      };
      const ref = document.getElementById('homeTutorial');
      if (ref && ref.parentNode) ref.parentNode.insertBefore(el, ref.nextSibling);
      else home.appendChild(el);
    }
    const info = SAVE.themeInfo();
    const left = Math.max(0, a.end - Date.now());
    el.style.setProperty('--ac', a.theme.accent);
    el.style.setProperty('--ac2', a.theme.accent2);
    el.innerHTML =
      '<span class="ht-ico">' + a.theme.icon + '</span><span class="ht-txt"><b>Evento de ' + esc(a.theme.name) + '</b><small>' +
      esc(a.theme.blurb) + ' · ' + (info ? info.coins : 0) + ' 🪙 recogidas · quedan ' + fmtThemeLeft(left) + '</small></span><span class="ht-go">›</span>';
  }
  function themeItemArt(kind, item) {
    const box = document.createElement('div');
    box.className = 'th-art';
    if (kind === 'decor') {
      box.textContent = item.art || '🎁';
      box.style.fontSize = '30px';
    } else box.appendChild(itemCanvas(kind, item, 88, 60, 16));
    return box;
  }
  function themeCard() {
    const a = DAT.activeTheme && DAT.activeTheme();
    const card = document.createElement('div');
    card.className = 'prog-card theme-card';
    if (!a) {
      const nx = DAT.nextTheme();
      card.innerHTML = '<h3>🎭 EVENTOS DE TEMPORADA</h3><div class="set-note">' +
        (nx ? 'Próximo: ' + nx.theme.icon + ' ' + esc(nx.theme.name) + ' en ' + fmtThemeLeft(nx.at - Date.now()) + '.' : 'Pronto habrá un nuevo evento.') + '</div>';
      return card;
    }
    const th = a.theme;
    card.style.setProperty('--ac', th.accent);
    card.style.setProperty('--ac2', th.accent2);
    const info = SAVE.themeInfo();
    const coins = info ? info.coins : 0;
    const max = th.tiers[th.tiers.length - 1].need;
    card.className = 'evx';
    card.style.setProperty('--e1', th.accent2);
    card.style.setProperty('--e2', th.accent);
    card.style.setProperty('--e3', '#ffd54a');
    const next = th.tiers.find((t, i) => coins < t.need && info.claimed.indexOf(i) === -1);
    card.innerHTML =
      EVT.banner({ icon: th.icon, name: 'Evento de ' + th.name, desc: th.blurb, tags: ['🎪 Temporada'], c: [th.accent2, th.accent, '#ffd54a'], fx: th.fx, until: a.end }) +
      '<div class="evx-body"><h4>📖 Qué hacer</h4><ol class="evx-steps">' +
      '<li><i>🪙</i><div><b>Recoge monedas en vuelo</b><p>Cada moneda que ganas jugando suma para el evento, en cualquier modo. No se gastan.</p></div></li>' +
      '<li><i>🎁</i><div><b>Reclama cada premio</b><p>Al llegar a cada meta, toca su casilla. Hazlo antes de que termine la cuenta atrás.</p></div></li></ol>' +
      '<h4>🎯 Tu progreso <span class="evx-count">' + coins + ' / ' + max + ' 🪙</span></h4>' +
      '<div class="th-bar"><i style="width:' + Math.min(100, Math.round((coins / max) * 100)) + '%"></i><span>' +
      (next ? 'Te faltan ' + (next.need - coins) + ' 🪙 para el próximo premio' : '¡Todos los premios alcanzados!') + '</span></div></div>';
    const inner = card.querySelector('.evx-body');
    const tiers = document.createElement('div');
    tiers.className = 'th-tiers';
    th.tiers.forEach((t, i) => {
      const got = info.claimed.indexOf(i) !== -1;
      const ready = !got && coins >= t.need;
      const b = document.createElement('button');
      b.className = 'th-tier' + (got ? ' got' : ready ? ' ready' : '');
const rw = rewardParts(t)[0];
      const what = esc(rw.name);
      b.innerHTML = '<small>' + t.need + ' 🪙</small><b>' + what + '</b><em>' + (got ? '✔ Reclamado' : ready ? 'Reclamar' : '🔒') + '</em>';
      if (['skin', 'hat', 'fx'].indexOf(rw.type) !== -1 && rw.def) b.prepend(itemCanvas(rw.type, rw.def, 72, 48, 13));
      else b.querySelector('b').textContent = rw.icon + ' ' + rw.name;
      b.disabled = !ready;
      b.onclick = () => {
        if (SAVE.claimThemeTier(i)) {
          SND.sfx.power();
          toast('🎁 ¡Recompensa reclamada!', 'good');
          keepPlace(renderEvents);
          refreshHome();
        }
      };
      tiers.appendChild(b);
    });
    inner.appendChild(tiers);
    const sh = document.createElement('div');
    sh.className = 'th-shop';
    sh.innerHTML = '<h4>🛍️ Tienda de temporada</h4><p class="set-note">Estos artículos se compran con tus monedas y solo están a la venta mientras dura el evento. Lo que compres es tuyo para siempre.</p>';
    const grid = document.createElement('div');
    grid.className = 'th-grid';
    const s = SAVE.get();
    [['skin', DAT.SKINS, s.skinsOwned], ['hat', DAT.HATS, s.hatsOwned], ['fx', DAT.EFFECTS, s.fxOwned], ['decor', DAT.DECOR, s.nest.decorOwned.map((id) => ({ id }))]].forEach(([kind, list, owned]) => {
      list.filter((i) => i.theme === th.id).forEach((item) => {
        const have = SAVE.owns(owned, item.id);
        const c = document.createElement('div');
        c.className = 'th-item' + (have ? ' have' : '');
        c.appendChild(themeItemArt(kind, item));
        const n = document.createElement('div');
        n.className = 'th-name';
        n.textContent = item.name;
        c.appendChild(n);
        if (kind === 'skin') {
          const pk = DAT.skinPerk(item.id);
          if (pk) {
            const p = document.createElement('div');
            p.className = 'th-perk';
            p.textContent = pk.icon + ' ' + pk.text;
            c.appendChild(p);
          }
        }
        const b = document.createElement('button');
        b.className = 'btn btn-small';
        b.disabled = have;
        b.textContent = have ? '✔ Tuyo' : item.price + ' 🪙';
        b.onclick = () => {
          const r = SAVE.buyTheme(kind, item.id);
          if (r.ok) {
            SND.sfx.buy && SND.sfx.buy();
            toast('🎉 ¡' + item.name + ' es tuyo!', 'good');
            keepPlace(renderEvents);
            refreshHome();
          } else toast(r.msg === 'no_money' ? 'Te faltan monedas' : r.msg, 'warn');
        };
        c.appendChild(b);
        grid.appendChild(c);
      });
    });
    sh.appendChild(grid);
    if (grid.children.length) inner.appendChild(sh);
    return card;
  }

  /* =================== TUTORIAL JUGABLE (v3.24) =================== */
  let tutTimer = 0;
  function startTutorialPlay() {
    if (!window.G || G.getState() === 'play') return;
    SND.sfx.click();
    G.startTutorial();
    if (!G.getTutorial()) return;
    let ov = document.getElementById('tutOverlay');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'tutOverlay';
    ov.className = 'tut-overlay';
    ov.innerHTML = '<div class="to-card"><div class="to-step" id="toStep"></div><div class="to-bar"><i id="toBar"></i></div></div><button class="btn btn-small to-skip" id="toSkip">Saltar</button>';
    document.body.appendChild(ov);
    const STEPS = [
      { t: '👆 Toca la pantalla (o Espacio) para aletear', ok: (g) => g.flaps >= 4, n: (g) => Math.min(4, g.flaps) + '/4 aleteos' },
      { t: '🟩 Cruza 3 tubos sin miedo: aquí no puedes morir', ok: (g) => g.pipes >= 3, n: (g) => Math.min(3, g.pipes) + '/3 tubos' },
      { t: '🪙 Recoge 2 monedas doradas', ok: (g) => g.coins >= 2, n: (g) => Math.min(2, g.coins) + '/2 monedas' },
    ];
    let step = 0;
    let stepSince = Date.now();
    const finish = (skipped) => {
      clearInterval(tutTimer);
      tutTimer = 0;
      ov.remove();
      G.endTutorial();
      G.goMenu();
      if (!skipped && !SAVE.get().tutorialDone) {
        SAVE.addCoins(50);
        toast('🎓 ¡Tutorial completado! +50 🪙', 'good');
      }
      SAVE.finishTutorial();
      refreshHome();
    };
    $('toSkip').onclick = () => finish(true);
    const paint = () => {
      const g = G.getTutorial();
      if (!g) {
        clearInterval(tutTimer);
        ov.remove();
        return;
      }
      if (step < STEPS.length && (STEPS[step].ok(g) || Date.now() - stepSince > 25000)) {
        step++;
        stepSince = Date.now();
        SND.sfx.power && SND.sfx.power();
      }
      if (step >= STEPS.length) {
        $('toStep').textContent = '🎉 ¡Listo, ya sabes volar!';
        $('toBar').style.width = '100%';
        clearInterval(tutTimer);
        setTimeout(() => finish(false), 1200);
        return;
      }
      $('toStep').textContent = STEPS[step].t + ' · ' + STEPS[step].n(g);
      $('toBar').style.width = Math.round((step / STEPS.length) * 100) + '%';
    };
    paint();
    clearInterval(tutTimer);
    tutTimer = setInterval(paint, 200);
  }

  let schedSig = '';
  function applyScheduleTick() {
    try {
      const eu = effectiveUi();
      const sig = JSON.stringify([eu.homeBanner, eu.forceLite, eu.sectionsOff, eu.themeForce, eu.themeOff]);
      const root = document.documentElement;
      if (root.classList.contains('pv-forcelite') && !eu.forceLite) root.classList.remove('pv-lite');
      root.classList.toggle('pv-forcelite', !!eu.forceLite);
      window.PV_WORLD = eu.world || {};
      if (window.DAT && DAT.setThemeOverride) DAT.setThemeOverride({ force: eu.themeForce, off: eu.themeOff });
      applyThemeLook();
      if (eu.forceLite) document.documentElement.classList.add('pv-lite');
      if (sig !== schedSig) {
        schedSig = sig;
        if ($('screen-home') && !$('screen-home').classList.contains('hidden')) refreshHome();
      }
    } catch (e) {}
  }
  setInterval(applyScheduleTick, 30000);

  function setRemoteState(next) {
    setTimeout(applyScheduleTick, 0);
    if (next && Array.isArray(next.events)) remoteEvents = next.events.slice();
    if (next && Array.isArray(next.news)) remoteNews = next.news.slice();
    if (next && next.config && typeof next.config === 'object')
      remoteConfig = Object.assign({}, next.config);
    if (next && next.ban && typeof next.ban === 'object')
      remoteBan = Object.assign({ active: false, reason: '' }, next.ban);
    updateEventBadge();
    updateNewsBadge();
    schedSig = '';
    applyScheduleTick();
  }
  function getRemoteConfig() {
    return remoteConfig || {};
  }
  function getRemoteBan() {
    return remoteBan || { active: false, reason: '' };
  }
  function eventsEnabled() {
    return !remoteConfig || remoteConfig.events !== false;
  }
  function activeRemoteEvents() {
    return eventsEnabled() && Array.isArray(remoteEvents) ? remoteEvents : [];
  }
  // Evento de reto especial con mapa exclusivo: mientras esté activo, ese
  // mapa se puede jugar gratis sin comprarlo (ver renderMaps más abajo).
  function eventMapUnlock(mapId) {
    return activeRemoteEvents().find((e) => e.exclusiveMapId === mapId) || null;
  }
  function updateEventBadge() {
    const nav = document.querySelector('[data-nav="events"]');
    if (nav) nav.classList.toggle('hidden', !eventsEnabled());
    const el = document.getElementById('badgeEvents');
    if (!el) return;
    const ready = SAVE.get && SAVE.get() ? SAVE.eventsReady(activeRemoteEvents()) : 0;
    const n = ready || activeRemoteEvents().length;
    el.textContent = n > 99 ? '99+' : ready ? '🎁' + ready : String(n);
    el.classList.toggle('hidden', !n);
  }

  // Compara versiones tipo "3.16.0" número a número (no alfabéticamente,
  // para que "3.9.0" no parezca mayor que "3.10.0"). true si a < b.
  function versionOlder(a, b) {
    const pa = String(a || '0')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const x = pa[i] || 0;
      const y = pb[i] || 0;
      if (x !== y) return x < y;
    }
    return false;
  }
  function isAppOutdated() {
    return !!(
      remoteConfig &&
      remoteConfig.minVersion &&
      window.PIO_VERSION &&
      versionOlder(window.PIO_VERSION, remoteConfig.minVersion)
    );
  }

  // Avisos de la portada, ordenados por importancia.
  function homeAlerts(s) {
    const out = [];
    if (isAppOutdated())
      out.push({
        icon: '⬆️',
        text: 'Hay una nueva versión disponible. Toca para actualizar.',
        kind: 'warn',
        action: 'updateapp',
      });
    if (remoteBan && remoteBan.active)
      out.push({
        icon: '⛔',
        text: 'Cuenta bloqueada: ' + (remoteBan.reason || 'contacta al equipo'),
        kind: 'warn',
        action: 'events',
      });
    if (remoteConfig && remoteConfig.maintenance)
      out.push({
        icon: '🛠️',
        text:
          remoteConfig.maintenanceMsg || 'Mantenimiento activo: algunas funciones pueden fallar',
        kind: 'warn',
        action: 'events',
      });
    if (remoteConfig && !remoteConfig.maintenance && remoteConfig.maintenanceShop)
      out.push({
        icon: '🛒',
        text: remoteConfig.maintenanceMsg || 'Tienda en mantenimiento: no se puede comprar ahora',
        kind: 'warn',
        action: 'events',
      });
    if (remoteConfig && !remoteConfig.maintenance && remoteConfig.maintenanceMaps)
      out.push({
        icon: '🗺️',
        text: remoteConfig.maintenanceMsg || 'Mapas en mantenimiento: no se pueden cambiar ahora',
        kind: 'warn',
        action: 'events',
      });
    if (remoteConfig && remoteConfig.notice)
      out.push({
        icon: '📢',
        text: String(remoteConfig.notice).slice(0, 120),
        kind: 'info',
        action: 'events',
      });
    const unreadNews = newsUnreadCount();
    if (unreadNews > 0)
      out.push({
        icon: '🔔',
        text: unreadNews === 1 ? '1 novedad sin leer' : unreadNews + ' novedades sin leer',
        kind: 'info',
        action: 'news',
      });
    const events = activeRemoteEvents();
    const ready = SAVE.eventsReady(events); // sin premios basta con la tarjeta de la portada
    if (ready) {
      out.push({
        icon: '🎁',
        text: ready === 1 ? 'Tienes 1 premio de evento por reclamar' : 'Tienes ' + ready + ' premios de evento por reclamar',
        kind: 'good',
        action: 'events',
      });
    }
    const daily = SAVE.dailyInfo();
    if (daily.ready)
      out.push({
        icon: '🎁',
        text: 'Recompensa diaria disponible',
        kind: 'good',
        action: 'daily',
      });
    const claim = DAT.MISSIONS.filter(
      (m) => !m.adminDisabled && SAVE.missionProgress(m) >= m.target && !SAVE.missionDoneToday(m),
    ).length;
    if (claim)
      out.push({
        icon: '📋',
        text: claim + ' misión' + (claim === 1 ? '' : 'es') + ' por reclamar',
        kind: 'info',
        action: 'missions',
      });
    const broken = DAT.TOOLS.filter((t) => SAVE.itemCount(t.key) > 0 && !SAVE.toolUsable(t.key));
    if (broken.length)
      out.push({
        icon: '🔧',
        text:
          broken.length + ' herramienta' + (broken.length === 1 ? '' : 's') + ' sin durabilidad',
        kind: 'warn',
        action: 'tools',
      });
    if (!SAVE.challengePlayedToday()) {
      const rc =
        (typeof SAVE.getRemoteDailyChallenge === 'function' && SAVE.getRemoteDailyChallenge()) ||
        null;
      const maxCoins = rc && rc.coins > 0 ? rc.coins : 150;
      const rules = { zen: ' en Zen', boss: ' con jefes', wind: ' con viento' }[rc && rc.mode] || '';
      out.push({
        icon: '🌙',
        text:
          'Desafío diario' +
          rules +
          (rc ? ' · llega a ' + rc.target + ' puntos' : ' sin jugar · hasta') +
          (rc ? ' y gana ' : ' ') +
          maxCoins +
          ' monedas',
        kind: 'info',
        action: 'dailyrun',
      });
    }
    return out;
  }

  /* Racha diaria: muestra la semana y permite reclamar */
  function openDailyStreak() {
    const info = SAVE.dailyInfo();
    const cards = [];
    for (let d = 1; d <= 7; d++) {
      const r = SAVE.dailyReward(d + Math.floor((info.streak - 1) / 7) * 7).reward;
      const done = d < info.day || (d === info.day && !info.ready);
      const cur = d === info.day && info.ready;
      cards.push(
        '<div class="dr-card' + (done ? ' done' : '') + (cur ? ' cur' : '') + (d === 7 ? ' big' : '') + '">' +
          '<span class="dr-day">Día ' + d + '</span>' +
          '<span class="dr-ico">' + (done ? '✅' : d === 7 ? '🏆' : cur ? '🎁' : '🪙') + '</span>' +
          '<span class="dr-val">' + r.coins + ' 🪙</span>' +
          (r.shields ? '<span class="dr-extra">🛡️ 🔩</span>' : '') +
        '</div>',
      );
    }
    const claim = () => {
      const r = SAVE.claimDaily();
      if (!r) return;
      SND.sfx.level();
      FX.confetti(400, 150);
      toast('🎁 +' + r.reward + ' 🪙' + (r.full.shields ? ' +🛡️' : '') + ' · racha 🔥' + r.streak + (r.graced ? ' (perdoné 1 día)' : ''), 'good');
      refreshHome();
      SAVE.checkAch().forEach((a) => popAch(a));
    };
    confirm(
      '🔥 Racha de ' + info.streak + ' día' + (info.streak === 1 ? '' : 's'),
      '',
      info.ready ? [{ label: '🎁 Reclamar hoy', style: 'btn-play', cb: claim }, { label: 'Luego', cb: () => {} }] : [{ label: '¡Vuelve mañana!', cb: () => {} }],
    );
    const mt = $('modalText');
    mt.innerHTML =
      '<div class="dr-grid">' + cards.join('') + '</div>' +
      '<p class="dr-note">Cada semana completa, los premios suben un 10 por ciento</p><p class="dr-note">Si faltas un día, se perdona (1 vez por semana)</p>';
  }

  function handleAlert(action) {
    if (action === 'daily') {
      openDailyStreak();
      return;
    }
    if (action === 'daily-old') {
      const r = SAVE.claimDaily();
      if (r) {
        SND.sfx.achieve();
        FX.confetti(400, 150);
        toast('🎁 +' + r.reward + ' monedas · racha ' + r.streak, 'good');
      }
      refreshHome();
    } else if (action === 'missions') openGeneric('missions');
    else if (action === 'tools') openGeneric('shop', 'tools');
    else if (action === 'events') openGeneric('events');
    else if (action === 'news') openGeneric('news');
    else if (action === 'dailyrun') {
      if (SAVE.challengePlayedToday()) {
        toast('Ya jugaste el desafío de hoy', 'info');
        return;
      }
      const start = () => {
        if (getRemoteBan && getRemoteBan().active) {
          toast('Tu cuenta está bloqueada', 'warning');
          return;
        }
        if (getRemoteConfig && getRemoteConfig().maintenance) {
          toast(getRemoteConfig().maintenanceMsg || 'Juego en mantenimiento', 'warning');
          return;
        }
        if (isAppOutdated()) {
          updateApp();
          return;
        }
        G.setMode('challenge');
        G.startPlay();
      };
      if (typeof window.__pioFirstRunGuard === 'function') window.__pioFirstRunGuard(start);
      else start();
    } else if (action === 'inventory') openGeneric('inventory');
    else if (action === 'updateapp') updateApp();
  }

  // En la web basta con recargar; la app instalada (APK) no puede actualizarse
  // sola: hay que instalar el APK nuevo encima.
  function isInstalledApp() {
    return location.protocol === 'file:' || / wv\)/.test(navigator.userAgent || '');
  }
  function updateApp() {
    if (isInstalledApp())
      toast('⬆️ Descarga el APK nuevo de Pío Vuelo e instálalo para seguir jugando', 'info');
    else location.reload();
  }

  // Pequeños contadores de novedad en los accesos rápidos.
  function updateHomeBadges(s) {
    const set = (id, n) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = n > 99 ? '99+' : String(n);
      el.classList.toggle('hidden', !n);
    };
    const claim = DAT.MISSIONS.filter(
      (m) => !m.adminDisabled && SAVE.missionProgress(m) >= m.target && !SAVE.missionDoneToday(m),
    ).length;
    set('badgeMissions', claim);
    let passN = (SAVE.passReached ? SAVE.passReached() - SAVE.passClaimedCount() : 0) || 0;
    if (SAVE.passPremiumActive && SAVE.passPremiumActive()) {
      passN += Math.max(0, SAVE.passPremiumReached() - SAVE.passPremiumClaimedCount());
    }
    set('badgePass', Math.max(0, passN));
    const readyEggs = SAVE.eggIncubating().filter((e) => e.done).length;
    set('badgeHome', readyEggs);
    const lowTools = DAT.TOOLS.filter(
      (t) => SAVE.itemCount(t.key) > 0 && SAVE.toolDurInfo(t.key).pct <= 25,
    ).length;
    set('badgeTools', lowTools);
    updateEventBadge();
  }

  // Resumen del nido + incubadora con tiempo real en la pantalla de inicio
  let eggTick = null;
  function startEggTick() {
    if (eggTick) return;
    eggTick = setInterval(() => {
      if (!$('screen-home') || !$('homeNest')) return;
      if ($('screen-home').classList.contains('hidden')) return;
      const eggs = SAVE.eggIncubating();
      const el = $('homeNest');
      if (!el) return;
      el.querySelectorAll('.eggpill').forEach((pill, i) => {
        const e = eggs[i];
        if (!e) return;
        const bar = pill.querySelector('.eggbar.sm i');
        if (bar) bar.style.width = e.pct + '%';
        const time = pill.querySelector('.eggpill-time');
        if (time) time.textContent = fmtLeft(e.leftMs);
        if (e.done && !pill.classList.contains('ready')) {
          pill.classList.add('ready');
          const ico = pill.querySelector('.eggpill-ico');
          if (ico) ico.textContent = '🐣';
          if (time) {
            time.remove();
            const btn = document.createElement('button');
            btn.className = 'eggpill-btn';
            btn.setAttribute('data-hatch', String(i));
            btn.textContent = 'Eclosionar';
            btn.onclick = () => {
              SND.sfx.click();
              hatchEggAction(i);
            };
            pill.appendChild(btn);
          }
        }
      });
    }, 1000);
  }
  function drawNestStatus() {
    const el = $('homeNest');
    if (!el) return;
    const s = SAVE.get();
    const ni = DAT.nestInfo(s.stats.coinsGot || 0);
    const html = [];
    html.push(
      '<div class="nest-line"><span class="nest-ico">🪺</span><span class="nest-lvl">' +
        ni.name +
        '</span><span class="nest-pct">' +
        ni.objCount +
        ' objetos</span></div>',
    );
    html.push('<div class="eggbar"><i style="width:' + ni.pct + '%"></i></div>');
    if (ni.next)
      html.push(
        '<div class="nest-sub">Nivel ' +
          (ni.level + 2) +
          ': ' +
          ni.next.name +
          ' con ' +
          ni.next.coins +
          ' monedas en vuelo</div>',
      );
    else html.push('<div class="nest-sub">¡Nido legendario! 🎉</div>');
    const eggs = SAVE.eggIncubating();
    if (eggs.length) {
      eggs.forEach((e, i) => {
        const d = DAT.getEgg(e.id);
        html.push(
          '<div class="eggpill' +
            (e.done ? ' ready' : '') +
            '">' +
            '<span class="eggpill-ico">' +
            (e.done ? '🐣' : '🥚') +
            '</span>' +
            '<span class="eggpill-name">' +
            (d ? d.name : 'Huevo') +
            '</span>' +
            '<span class="eggbar sm"><i style="width:' +
            e.pct +
            '%"></i></span>' +
            (e.done
              ? '<button class="eggpill-btn" data-hatch="' + i + '">Eclosionar</button>'
              : '<span class="eggpill-time">' + fmtLeft(e.leftMs) + '</span>') +
            '</div>',
        );
      });
    } else {
      const slots = SAVE.eggSlotsFree();
      html.push(
        '<div class="nest-sub">Sin huevos incubando · ' +
          slots +
          ' hueco' +
          (slots === 1 ? '' : 's') +
          ' libre' +
          (slots === 1 ? '' : 's') +
          ' en la incubadora</div>',
      );
    }
    el.innerHTML = html.join('');
    el.querySelectorAll('[data-hatch]').forEach((b) => {
      b.onclick = () => {
        SND.sfx.click();
        hatchEggAction(parseInt(b.getAttribute('data-hatch'), 10));
      };
    });
  }

  function fmtLeft(ms) {
    const m = Math.floor(ms / 60000);
    if (m < 1) return '≤ 1 min';
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' h ' + (m % 60) + ' min';
    return Math.floor(h / 24) + ' d ' + (h % 24) + ' h';
  }

  // Eclosiona el huevo ya listo: da un ave o una estela
  function hatchEggAction(idx) {
    const r = SAVE.hatchEgg(idx);
    if (!r) return;
    if (r.kind === 'coins') {
      toast('Eclosionó en monedas (+' + r.amount + ' 🪙) — ¡ya lo tienes todo!', 'good');
    } else if (r.kind === 'skin') {
      toast('🐣 ¡Eclosionó ' + r.item.name + '! Pío la usa', 'good');
    } else {
      toast('🐣 ¡Eclosionó ' + r.item.name + '! Estela equipada', 'good');
    }
    SND.sfx.achieve();
    refreshHome();
    SAVE.checkAch().forEach((a) => popAch(a));
  }

  /* Popup de elección de modo: JUGAR en la pantalla principal */
  let modePickOpen = false;
  function showModePick() {
    modePickOpen = true;
    refreshModePick();
    hideAllScreens();
    $('screen-modepick').classList.remove('hidden');
  }
  function closeModePick() {
    modePickOpen = false;
    $('screen-modepick').classList.add('hidden');
    showHome();
  }
  function isModePickOpen() {
    return modePickOpen;
  }
  function refreshModePick() {
    const setTag = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    const s = SAVE.get();
    setTag('mpFreeSub', s.stats.best ? '· Récord ' + s.stats.best + ' pts' : '');
    setTag('mpGoalSub', '· Meta ' + SAVE.getGoalPipes() + ' tubos');
    const rec = SAVE.killRecord ? SAVE.killRecord() : { best: 0 };
    setTag(
      'mpRecordSub',
      rec.best > 0 ? '· 🎯 ' + rec.best + ' eliminados' : '· Dispara y rompe el récord',
    );
    setTag('mpDuelSub', s.stats.duelWins || 0 ? '· 🏆 ' + s.stats.duelWins : '');
    setTag(
      'mpPvpSub',
      s.stats.mpWins || 0
        ? '· 🌐 ' + s.stats.mpWins + ' victorias'
        : s.stats.mpMatches
          ? '· ' + s.stats.mpMatches + ' carreras'
          : '· Online 1v1',
    );
    const lt = liveTour();
    setTag('mpTourSub', lt ? '· ' + lt.name : '');
    setTag('mpDailySub', SAVE.challengePlayedToday() ? '🌙 Ya jugaste hoy' : '');
    setTag('mpZenSub', s.stats.zenBest || 0 ? '· Mejor ' + s.stats.zenBest + ' m' : '');
    setTag(
      'mpBossSub',
      s.stats.bossDefeated || 0 ? '· 👹 ' + s.stats.bossDefeated + ' derrotados' : '',
    );
    setTag('mpWindSub', s.stats.windZones || 0 ? '· 💨 ' + s.stats.windZones + ' tramos' : '');
    const m = G.getMode();
    [
      ['mpFree', 'free'],
      ['mpGoal', 'goal'],
      ['mpRecord', 'record'],
      ['mpDuel', 'duel'],
      ['mpDaily', 'challenge'],
      ['mpZen', 'zen'],
      ['mpBoss', 'boss'],
      ['mpWind', 'wind'],
    ].forEach((pair) => {
      const el = document.getElementById(pair[0]);
      if (el) el.classList.toggle('active', m === pair[1]);
    });
  }

  /* ---------- MULTIJUGADOR ONLINE ---------- */
  let mpRoom = null;
  let mpStopWatch = null;
  let mpCountdownTimer = null;
  let mpAutoTimer = null;
  let mpAutoCode = '';
  let mpAutoStarting = false;
  let mpAutoRetryAt = 0;
  let mpAutoStuckSince = 0;
  let mpLaunching = false;

  function mpServerReady() {
    return !!(window.CLOUD && CLOUD.configured && CLOUD.configured());
  }

  // Hora "real" para comparar contra startAt/updatedAt de la sala: evita que
  // un reloj de móvil mal puesto haga que host e invitado vean cuentas atrás
  // distintas y no arranquen la carrera en el mismo instante.
  function mpNow() {
    return window.CLOUD && typeof CLOUD.serverNow === 'function' ? CLOUD.serverNow() : Date.now();
  }

  function mpOpts() {
    return {
      maps: window.DAT && DAT.MAPS ? DAT.MAPS.map((m) => m.id) : [],
      diffs: window.DAT && DAT.DIFFS ? DAT.DIFFS.map((d) => d.id) : [],
    };
  }

  function mpSelect(parent, label, id, options, value) {
    const row = document.createElement('label');
    row.className = 'set-row mp-row';
    const span = document.createElement('span');
    span.textContent = label;
    const sel = document.createElement('select');
    sel.id = id;
    sel.className = 'mp-input';
    options.forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o[0];
      opt.textContent = o[1];
      if (String(o[0]) === String(value)) opt.selected = true;
      sel.appendChild(opt);
    });
    row.appendChild(span);
    row.appendChild(sel);
    parent.appendChild(row);
    return sel;
  }

  function mpVal(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }

  function mpCreate(btn) {
    if (btn && btn.disabled) return;
    SND.sfx.click();
    const winBy = mpVal('mpWinBy') || 'survival';
    const checked = (id) => !!(document.getElementById(id) && document.getElementById(id).checked);
    const raw = {
      mode: winBy === 'goal' ? 'goal' : 'free',
      winBy: winBy,
      pipes: mpVal('mpPipes'),
      time: mpVal('mpTime'),
      map: mpVal('mpMap'),
      diff: mpVal('mpDiff'),
      tools: checked('mpTools'),
      enemies: checked('mpEnemies'),
      powers: checked('mpPowers'),
      seedMode: mpVal('mpSeedMode') || 'daily',
      seed: mpVal('mpSeed'),
    };
    const cfg = MP.normalizeConfig(raw, mpOpts());
    const nPlayers = Math.max(2, Math.min(4, parseInt(mpVal('mpPlayers'), 10) || 2));
    const listed = !!(document.getElementById('mpListed') && document.getElementById('mpListed').checked);
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'CREANDO…';
    }
    (nPlayers > 2
      ? CLOUD.createRoom({ kind: 'squad', max: nPlayers, config: cfg, listed: listed })
      : CLOUD.createDuel(cfg)
    )
      .then((room) => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'CREAR SALA';
        }
        if (!room) {
          toast('No se pudo crear la sala', 'warning');
          return;
        }
        SND.sfx.level();
        mpRememberCode(room.code);
        mpRoom = room;
        mpWatch();
        renderMultiplayer();
      })
      .catch((err) => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'CREAR SALA';
        }
        toast('⚠️ ' + ((err && err.message) || 'No se pudo crear la sala'), 'warning');
      });
  }

  function mpJoin(btn) {
    if (btn && btn.disabled) return;
    SND.sfx.click();
    const code = MP.cleanCode(mpVal('mpJoinCode'));
    if (!MP.isValidCode(code)) {
      SND.sfx.deny();
      toast('Escribe un código de 6 caracteres', 'warning');
      return;
    }
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'ENTRANDO…';
    }
    (CLOUD.getRoom
      ? CLOUD.getRoom(code).then((r) => (r ? CLOUD.joinRoom(code) : CLOUD.joinDuel(code)))
      : CLOUD.joinDuel(code)
    )
      .then((room) => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'UNIRSE';
        }
        SND.sfx.level();
        mpRememberCode(room.code);
        mpRoom = room;
        mpWatch();
        renderMultiplayer();
      })
      .catch((err) => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'UNIRSE';
        }
        toast('⚠️ ' + ((err && err.message) || 'No se pudo entrar en la sala'), 'warning');
      });
  }

  function mpWatch() {
    if (!mpRoom || !CLOUD.watchDuel) return;
    if (mpStopWatch) {
      try {
        mpStopWatch();
      } catch (e) {}
      mpStopWatch = null;
    }
    const code = mpRoom.code;
    const multi = mpIsMulti(mpRoom);
    const meUid = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
    mpStopWatch = (multi && CLOUD.watchRoom ? CLOUD.watchRoom : CLOUD.watchDuel)(code, (room) => {
      if (!mpRoom || mpRoom.code !== code) return;
      if (multi && room && room.state === 'waiting' && room.players && !room.players[meUid]) {
        // El anfitrión te sacó de la sala.
        mpMultiStop();
        mpStopWatch = null;
        mpRoom = null;
        toast('Saliste de la sala', 'info');
        if (currentGeneric === 'pvp') renderMultiplayer();
        return;
      }
      mpRoom = room;
      if (!room) {
        mpStopWatch = null;
        mpRoom = null;
        mpRematchAuto = false;
        mpRematchStarting = false;
        rematchWaitHide();
        toast('La sala se cerró', 'info');
        if (currentGeneric === 'pvp') renderMultiplayer();
        return;
      }
      mpHandleRoom(room);
    });
  }

  function mpHandleRoom(room) {
    if (!room || !mpRoom) return;
    if (mpIsMulti(room)) {
      if (room.state === 'playing') {
        mpMultiStop();
        mpLaunch(room);
      } else if (currentGeneric === 'pvp') renderMultiplayer();
      return;
    }
    if (room.state === 'playing') {
      // Se entra al mapa de inmediato: la cuenta atrás de salida corre dentro
      // del mapa (sincronizada con room.startAt) y los dos salen a la vez.
      mpAutoStartStop();
      mpLaunch(room);
      return;
    }
    if (mpRematchAuto && MP.isReady(room) && room.state === 'waiting') {
      const me = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
      const iHost = !!(room.host && room.host.uid === me);
      rematchWaitText(
        iHost
          ? '¡' + ((room.guest && room.guest.name) || 'Tu rival') + ' aceptó! Entrando al mapa…'
          : 'Entrando al mapa…',
      );
      if (iHost && !mpRematchStarting) {
        mpRematchStarting = true;
        CLOUD.startDuel(room.code)
          .then((ok) => {
            if (!ok) mpRematchStarting = false;
          })
          .catch(() => {
            mpRematchStarting = false;
          });
      }
      return;
    }
    if (mpCountdownTimer) {
      clearInterval(mpCountdownTimer);
      mpCountdownTimer = null;
    }
    mpBigCountHide();
    if (room.state === 'finished') mpAutoStartStop();
    else mpAutoStartWatch(room);
    if (currentGeneric === 'pvp') renderMultiplayer();
  }

  /* Arranque automático: cuando entra el rival, la carrera empieza sola a los
     10 s. El anfitrión puede adelantarla; el invitado solo espera. La hora se
     deduce de updatedAt (la unión del rival), así ambos ven casi lo mismo. */
  function mpAutoStartStop() {
    if (mpAutoTimer) {
      clearInterval(mpAutoTimer);
      mpAutoTimer = null;
    }
    mpAutoCode = '';
    mpAutoStarting = false;
    mpAutoRetryAt = 0;
    mpAutoStuckSince = 0;
  }

  function mpAutoStartText(left, isHost, stuckMs) {
    if (left > 0) {
      return (
        '🕒 Rival listo · empieza en ' +
        Math.max(1, Math.ceil(left / 1000)) +
        ' s' +
        (isHost ? ' (puedes empezar ya)' : '…')
      );
    }
    // Si el invitado lleva demasiado esperando, el anfitrión probablemente
    // se desconectó antes de poder arrancar la carrera (solo él puede
    // hacerlo). Antes se quedaba en "esperando" para siempre sin explicar
    // nada; ahora se avisa y se señala la salida.
    if (!isHost && stuckMs > 12000) {
      return '⚠️ El anfitrión no respondió. Puedes salir de la sala.';
    }
    return isHost
      ? '🕒 Rival listo · ¡ya! Preparando la salida…'
      : '🕒 Rival listo · esperando al anfitrión…';
  }

  function mpAutoStartTick() {
    const room = mpRoom;
    if (!room || mpAutoCode !== room.code) {
      mpAutoStartStop();
      return;
    }
    if (!window.MP || !MP.isReady(room) || room.state !== 'waiting') {
      mpAutoStartStop();
      return;
    }
    const me = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
    const isHost = !!(room.host && room.host.uid === me);
    const left = MP.autoStartLeft(room, mpNow());
    if (left > 0) mpAutoStuckSince = 0;
    else if (!mpAutoStuckSince) mpAutoStuckSince = mpNow();
    const el = document.getElementById('mpCount');
    if (el) el.textContent = mpAutoStartText(left, isHost, mpNow() - (mpAutoStuckSince || mpNow()));
    const ringNum = document.getElementById('mpRingNum');
    const ring = document.getElementById('mpRing');
    const ringLbl = document.getElementById('mpRingLbl');
    if (ringNum) ringNum.textContent = left > 0 ? String(Math.max(1, Math.ceil(left / 1000))) : '¡YA!';
    if (ringLbl) ringLbl.textContent = left > 0 ? 'segundos' : 'salida';
    if (ring) ring.style.setProperty('--p', String(1 - Math.max(0, left) / 10000));
    // Solo el anfitrión puede arrancar, y solo si sigue en la sala: si se fue
    // a otra pantalla no se le lanza una carrera por sorpresa.
    if (!isHost || left > 0 || currentGeneric !== 'pvp') return;
    if (mpAutoStarting || Date.now() < mpAutoRetryAt) return;
    mpAutoStarting = true;
    CLOUD.startDuel(room.code)
      .then((ok) => {
        if (ok) return;
        mpAutoStarting = false;
        mpAutoRetryAt = Date.now() + 3000;
      })
      .catch(() => {
        mpAutoStarting = false;
        mpAutoRetryAt = Date.now() + 3000;
      });
  }

  function mpAutoStartWatch(room) {
    if (!room || room.state !== 'waiting' || !window.MP || !MP.isReady(room)) {
      mpAutoStartStop();
      return;
    }
    if (mpAutoTimer && mpAutoCode === room.code) {
      mpAutoStartTick();
      return;
    }
    mpAutoStartStop();
    mpAutoCode = room.code;
    mpAutoStartTick();
    mpAutoTimer = setInterval(mpAutoStartTick, 250);
  }

  /* Cuenta atrás grande en pantalla (5…1 ¡YA!) para que los dos jugadores
     arranquen a la vez. Se muestra encima de todo hasta que empieza la carrera. */
  let mpBigLast = '';
  function mpBigCount(text, ingame) {
    let el = document.getElementById('mpBigCount');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mpBigCount';
      el.className = 'mp-bigcount' + (ingame ? ' ingame' : '');
      el.innerHTML = '<div class="mp-bigcount-lbl">¡PREPÁRATE!</div><div class="mp-bigcount-num"></div>';
      document.body.appendChild(el);
    }
    const num = el.querySelector('.mp-bigcount-num');
    if (mpBigLast !== text) {
      mpBigLast = text;
      num.textContent = text;
      num.classList.remove('pop');
      void num.offsetWidth;
      num.classList.add('pop');
      try {
        if (text === '¡YA!') SND.sfx.level();
        else SND.sfx.click();
      } catch (e) {}
    }
  }
  // Cuenta atrás dentro del mapa (la llama game.js): n>0 número, 0 = ¡YA!, -1 oculta.
  let mpYaTimer = null;
  function pvpCountdown(n) {
    if (mpYaTimer) {
      clearTimeout(mpYaTimer);
      mpYaTimer = null;
    }
    if (n > 0) mpBigCount(String(n), true);
    else if (n === 0) {
      mpBigCount('¡YA!', true);
      mpYaTimer = setTimeout(mpBigCountHide, 700);
    } else mpBigCountHide();
  }
  function mpBigCountHide() {
    mpBigLast = '';
    const el = document.getElementById('mpBigCount');
    if (el) el.remove();
  }

  function mpLaunch(room) {
    if (mpLaunching || !room) return;
    mpLaunching = true;
    mpBigCountHide();
    mpWaitStop();
    mpRematchAuto = false;
    mpRematchStarting = false;
    rematchWaitHide();
    if (mpCountdownTimer) {
      clearInterval(mpCountdownTimer);
      mpCountdownTimer = null;
    }
    mpAutoStartStop();
    if (mpStopWatch) {
      try {
        mpStopWatch();
      } catch (e) {}
      mpStopWatch = null;
    }
    mpRoom = null;
    currentGeneric = null; // el juego toma el control de la pantalla
    // Si se cae la conexión durante la carrera, RTDB marcará la caída y el
    // rival podrá terminar sin esperar eternamente.
    mpMultiStop();
    if (!mpIsMulti(room) && window.CLOUD && CLOUD.armDuelDisconnect) {
      try {
        CLOUD.armDuelDisconnect(room.code);
      } catch (e) {}
    }
    G.startPvp(room);
    mpLaunching = false;
  }

  function mpLeaveRoom() {
    mpBigCountHide();
    mpWaitStop();
    mpRematchAuto = false;
    mpRematchStarting = false;
    rematchWaitHide();
    if (mpCountdownTimer) {
      clearInterval(mpCountdownTimer);
      mpCountdownTimer = null;
    }
    mpAutoStartStop();
    if (mpStopWatch) {
      try {
        mpStopWatch();
      } catch (e) {}
      mpStopWatch = null;
    }
    mpMultiStop();
    mpPubUnwatch();
    const code = mpRoom && mpRoom.code;
    const wasMulti = mpIsMulti(mpRoom);
    mpRoom = null;
    if (window.CLOUD && CLOUD.disarmDuelDisconnect) {
      try {
        CLOUD.disarmDuelDisconnect();
      } catch (e) {}
    }
    if (code && wasMulti && window.CLOUD && CLOUD.leaveRoom) {
      try {
        CLOUD.leaveRoom(code);
      } catch (e) {}
    } else if (code && window.CLOUD && CLOUD.leaveDuel) {
      try {
        CLOUD.leaveDuel(code);
      } catch (e) {}
    }
  }

  function openMultiplayer() {
    openGeneric('pvp');
  }

  /* ---------- MODO CON METAS (individual) ---------- */
  function openGoalMode() {
    if (typeof toast === 'function') toast('Con metas ya no está disponible', 'info');
    return;
    // CÓDIGO DORMIDO — modo retirado. Conservado solo por compatibilidad.
    modePickOpen = false;
    $('screen-modepick').classList.add('hidden');
    openGeneric('goal');
  }

  function renderGoalMode() {
    const body = $('genBody');
    body.innerHTML = '';
    const cur = SAVE.getGoalPipes();
    const card = document.createElement('div');
    card.className = 'prog-card';
    card.innerHTML =
      '<h3>🎯 CARRERA CON METAS</h3>' +
      '<div class="set-note">Elige cuántos tubos hay que cruzar. La carrera termina al alcanzar la meta y queda un récord propio separado del modo Libre.</div>';
    const grid = document.createElement('div');
    grid.className = 'goal-grid';
    const info = document.createElement('div');
    info.className = 'set-note goal-info';
    const paintInfo = (n) => {
      info.textContent =
        'Meta actual: ' + n + ' tubos · el progreso se ve en el HUD y en el mapa táctico.';
    };
    SAVE.GOAL_PIPES.forEach((n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'goal-pick' + (n === cur ? ' active' : '');
      b.innerHTML = '<b>' + n + '</b><span>tubos</span>';
      b.onclick = () => {
        SND.sfx.click();
        const v = SAVE.setGoalPipes(n);
        grid.querySelectorAll('.goal-pick').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        paintInfo(v);
      };
      grid.appendChild(b);
    });
    card.appendChild(grid);
    paintInfo(cur);
    card.appendChild(info);
    body.appendChild(card);

    const tips = document.createElement('div');
    tips.className = 'prog-card';
    tips.innerHTML =
      '<h3>📋 CÓMO FUNCIONA</h3>' +
      '<div class="stat-row"><span>Fin de carrera</span><b>Al cruzar la meta</b></div>' +
      '<div class="stat-row"><span>Récord</span><b>Solo modo Con metas</b></div>' +
      '<div class="stat-row"><span>Radar</span><b>Activo durante el vuelo</b></div>' +
      '<div class="stat-row"><span>Mapas</span><b>Solo los desbloqueados</b></div>';
    body.appendChild(tips);

    const go = document.createElement('button');
    go.className = 'btn btn-play';
    go.textContent = '🎯 EMPEZAR META';
    go.onclick = () => {
      SND.sfx.click();
      const start = () => {
        G.setMode('goal');
        G.startPlay('goal');
      };
      if (typeof window.__pioFirstRunGuard === 'function') window.__pioFirstRunGuard(start);
      else start();
    };
    body.appendChild(go);

    const back = document.createElement('button');
    back.className = 'btn btn-small';
    back.textContent = '↩ ELEGIR OTRO MODO';
    back.onclick = () => {
      SND.sfx.click();
      showModePick();
    };
    body.appendChild(back);
  }

  /* ====================================================================
     MULTIJUGADOR · menú de salas (crear / unirse / sala en espera)
     ==================================================================== */
  let mpTab = 'arena'; // 'arena' | 'create' | 'join' | 'public'
  let mpWaitTimer = null;
  let mpRematchAuto = false; // la revancha arranca sola en cuanto entra el rival
  let mpRematchStarting = false;
  const MP_ROOM_LIFE_MS = 20 * 60 * 1000; // igual que DUEL_ABANDONED_MS de cloud.js
  const MP_PRESETS = [
    { id: 'survival', icon: '🛡️', name: 'Supervivencia', sub: 'Gana el último vivo', raw: { winBy: 'survival', time: 0 } },
    { id: 'quick', icon: '⚡', name: 'Rápida', sub: 'Primero a 10 tubos', raw: { winBy: 'goal', pipes: 10, time: 0 } },
    { id: 'marathon', icon: '🏁', name: 'Maratón', sub: 'Primero a 20 tubos', raw: { winBy: 'goal', pipes: 20, time: 0 } },
    { id: 'score', icon: '🏆', name: 'Puntos 60 s', sub: 'Mejor marca en 1 min', raw: { winBy: 'score', time: 60 } },
  ];

  function mpRecentCodes() {
    try {
      const arr = JSON.parse(localStorage.getItem('pio.mp.recent') || '[]');
      return Array.isArray(arr) ? arr.filter((c) => MP.isValidCode(c)).slice(0, 4) : [];
    } catch (e) {
      return [];
    }
  }
  function mpRememberCode(code) {
    if (!MP.isValidCode(code)) return;
    try {
      const list = [code].concat(mpRecentCodes().filter((c) => c !== code)).slice(0, 4);
      localStorage.setItem('pio.mp.recent', JSON.stringify(list));
    } catch (e) {}
  }

  function mpRuleChips(cfg) {
    const mapName = DAT.getMap(cfg.map).name;
    const diffName = DAT.getDiff(cfg.diff).name;
    const win =
      cfg.winBy === 'goal'
        ? '🏁 Meta ' + (cfg.pipes > 0 ? cfg.pipes + ' tubos' : '')
        : cfg.winBy === 'score'
          ? '🏆 Puntuación'
          : '🛡️ Supervivencia';
    const chips = [
      win,
      cfg.time > 0 ? '⏱️ ' + cfg.time + ' s' : '⏱️ Sin límite',
      '🗺️ ' + esc(mapName),
      '🎚️ ' + esc(diffName),
      cfg.tools ? '🛠 Herramientas' : '🚫 Sin herramientas',
      cfg.enemies ? '👾 Enemigos' : '🚫 Sin enemigos',
      cfg.powers ? '⚡ Power-ups' : '🚫 Sin power-ups',
    ];
    return chips.map((c) => '<span class="mpx-chip">' + c + '</span>').join('');
  }

  function mpFormRaw() {
    const checked = (id) => !!(document.getElementById(id) && document.getElementById(id).checked);
    const winBy = mpVal('mpWinBy') || 'survival';
    return {
      mode: winBy === 'goal' ? 'goal' : 'free',
      winBy: winBy,
      pipes: mpVal('mpPipes'),
      time: mpVal('mpTime'),
      map: mpVal('mpMap'),
      diff: mpVal('mpDiff'),
      tools: checked('mpTools'),
      enemies: checked('mpEnemies'),
      powers: checked('mpPowers'),
      seedMode: mpVal('mpSeedMode') || 'daily',
      seed: mpVal('mpSeed'),
    };
  }

  function mpSharePrompt(code) {
    const text = '🐤 ¡Te reto a una carrera en Pío Vuelo! Entra en Multijugador → Unirse con el código ' + code;
    SND.sfx.click();
    try {
      if (navigator.share) {
        navigator.share({ title: 'Pío Vuelo · Carrera 1v1', text: text }).catch(() => {});
        return;
      }
    } catch (e) {}
    copyText(text, 'Invitación copiada, pégala en tu chat', text);
  }

  // Copia un texto en cualquier entorno. En la app instalada no existe
  // navigator.clipboard, así que se usa la copia clásica; si nada funciona,
  // el texto se muestra en pantalla.
  function copyText(text, okMsg, failMsg) {
    const classic = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;top:0';
      document.body.appendChild(ta);
      ta.select();
      let done = false;
      try {
        done = document.execCommand('copy');
      } catch (e) {}
      ta.remove();
      toast(done ? okMsg : failMsg, done ? 'good' : 'info');
    };
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(() => toast(okMsg, 'good'), classic);
    else classic();
  }


  /* ---------- AMIGOS 👥 (v3.23) ---------- */
  let friendsData = { friends: [], requests: [], invites: [] };
  let friendsPanelUn = null;
  let friendWatchOn = false;
  const friendInviteSeen = {};

  function friendsRoomInfo() {
    if (!mpRoom || mpRoom.state === 'playing' || mpRoom.state === 'finished') return null;
    return { code: mpRoom.code, kind: mpIsMulti(mpRoom) ? mpRoom.kind || 'squad' : 'duel' };
  }
  function updateFriendsBadge() {
    const b = $('badgeFriends');
    if (!b) return;
    const n = (friendsData.requests || []).length + (friendsData.invites || []).length;
    b.textContent = String(n);
    b.classList.toggle('hidden', n === 0);
  }
  function mpJoinFromInvite(code) {
    const go = (CLOUD.getRoom
      ? CLOUD.getRoom(code).then((r) => (r ? CLOUD.joinRoom(code) : CLOUD.joinDuel(code)))
      : CLOUD.joinDuel(code));
    go.then((room) => {
      SND.sfx.level();
      mpRememberCode(room.code);
      mpRoom = room;
      mpWatch();
      openGeneric('pvp');
    }).catch((err) => toast('⚠️ ' + ((err && err.message) || 'La sala ya no está disponible'), 'warning'));
  }
  function onFriendsData(d) {
    friendsData = d;
    updateFriendsBadge();
    if (currentGeneric === 'friends') {
      paintFriendsList();
      decoratePanel('friends');
    }
    // invitaciones nuevas: se muestran una sola vez y no durante una partida
    d.invites.forEach((inv) => {
      const key = inv.from + ':' + inv.code + ':' + inv.at;
      if (friendInviteSeen[key]) return;
      if (G.getState() === 'play') return;
      friendInviteSeen[key] = true;
      SND.sfx.level();
      const what = inv.kind === 'arena' ? 'a la Arena' : inv.kind === 'squad' ? 'a su sala' : 'a una carrera 1v1';
      confirm('👥 ' + inv.name + ' te invita', 'Quiere que te unas ' + what + '. ¿Entras ahora?', [
        { label: 'Ahora no', cb: () => CLOUD.friendsDismissInvite(inv.from) },
        {
          label: '¡Unirme!',
          style: 'btn-play',
          cb: () => {
            CLOUD.friendsDismissInvite(inv.from);
            mpJoinFromInvite(inv.code);
          },
        },
      ]);
    });
  }
  function startFriendsWatch() {
    if (friendWatchOn || !window.CLOUD || !CLOUD.friendsWatch) return;
    friendWatchOn = true;
    CLOUD.friendsWatch(onFriendsData);
  }
  function friendsSnapshot() {
    return Promise.resolve(friendsData);
  }
  function friendsInvitePicker() {
    const info = friendsRoomInfo();
    if (!info) {
      toast('Crea una sala primero para poder invitar', 'info');
      return;
    }
    const online = (friendsData.friends || []).filter((f) => f.online).slice(0, 5);
    if (!online.length) {
      toast('Ningún amigo está conectado ahora. Usa 📤 Invitar para compartir el código.', 'info');
      return;
    }
    confirm('👥 Invitar amigos', 'Elige a quién invitar a la sala ' + info.code + '.', online
      .map((f) => ({
        label: '🟢 ' + f.name,
        cb: () =>
          CLOUD.friendsInvite(f.uid, info.code, info.kind)
            .then(() => toast('Invitación enviada a ' + f.name, 'good'))
            .catch((e) => toast('⚠️ ' + ((e && e.message) || 'No se pudo invitar'), 'warning')),
      }))
      .concat([{ label: 'Cerrar', cb: () => {} }]));
  }
  /* Retar a un amigo conectado a un duelo 1 contra 1 */
  function challengeFriend(f, btn) {
    if (!window.CLOUD || !CLOUD.createDuel) return;
    if (mpRoom) {
      toast('Ya tienes una sala abierta. Usa Invitar.', 'info');
      return;
    }
    if (btn) btn.disabled = true;
    let cfg;
    try {
      cfg = MP.normalizeConfig({}, mpOpts());
    } catch (e) {
      cfg = undefined;
    }
    CLOUD.createDuel(cfg)
      .then((room) => {
        if (!room) throw new Error('No se pudo crear la sala');
        return CLOUD.friendsInvite(f.uid, room.code, 'duel').then(() => room);
      })
      .then((room) => {
        SND.sfx.level();
        mpRememberCode(room.code);
        mpRoom = room;
        mpWatch();
        openGeneric('pvp');
        toast('⚔️ Reto enviado a ' + f.name, 'good');
      })
      .catch((e) => toast('⚠️ ' + ((e && e.message) || 'No se pudo retar'), 'warning'))
      .then(() => btn && (btn.disabled = false));
  }
  function friendsStopPanel() {
    friendsPanelUn = null;
  }
  function paintFriendsList() {
    const box = document.getElementById('friendsList');
    if (!box) return;
    const d = friendsData;
    box.innerHTML = '';
    const room = friendsRoomInfo();
    if (d.requests.length) {
      const h = document.createElement('div');
      h.className = 'shop-sec';
      h.textContent = '📨 Solicitudes · ' + d.requests.length;
      box.appendChild(h);
      d.requests.forEach((q) => {
        const row = document.createElement('div');
        row.className = 'fr-row';
        row.innerHTML = '<span class="fr-av">🙂</span><div class="fr-main"><b>' + esc(q.name) + '</b><small>quiere ser tu amigo</small></div>';
        const ok = document.createElement('button');
        ok.className = 'btn btn-small btn-play';
        ok.textContent = 'Aceptar';
        ok.onclick = () => {
          ok.disabled = true;
          CLOUD.friendsAccept(q.uid).then(() => toast('¡Ahora son amigos!', 'good')).catch((e) => toast('⚠️ ' + e.message, 'warning'));
        };
        const no = document.createElement('button');
        no.className = 'btn btn-small btn-ghost';
        no.textContent = 'Rechazar';
        no.onclick = () => CLOUD.friendsDecline(q.uid);
        row.append(ok, no);
        box.appendChild(row);
      });
    }
    const h2 = document.createElement('div');
    h2.className = 'shop-sec';
    const on = d.friends.filter((f) => f.online).length;
    h2.textContent = '👥 Amigos · ' + on + ' conectados de ' + d.friends.length;
    box.appendChild(h2);
    if (!d.friends.length) {
      const e = document.createElement('div');
      e.className = 'panel-note';
      e.textContent = 'Aún no tienes amigos. Comparte tu código o escribe el de un amigo arriba.';
      box.appendChild(e);
    }
    d.friends.forEach((f) => {
      const row = document.createElement('div');
      row.className = 'fr-row' + (f.online ? ' on' : '');
      row.innerHTML =
        '<span class="fr-av">' + (f.online ? '🟢' : '⚪') + '</span><div class="fr-main"><b>' + esc(f.name) + '</b><small>Nv. ' + f.level +
        (f.online ? ' · conectado' : f.lastSeen ? ' · visto ' + fmtAgo(f.lastSeen) : '') +
        (SAVE.getH2H(f.uid) ? ' · 🆚 ' + SAVE.getH2H(f.uid).w + '-' + SAVE.getH2H(f.uid).l : '') + '</small></div>';
      if (f.online && !room) {
        const ch = document.createElement('button');
        ch.className = 'btn btn-small btn-play';
        ch.textContent = '⚔️ Retar';
        ch.onclick = () => challengeFriend(f, ch);
        row.appendChild(ch);
      }
      if (f.online && room) {
        const inv = document.createElement('button');
        inv.className = 'btn btn-small btn-play';
        inv.textContent = 'Invitar';
        inv.onclick = () => {
          inv.disabled = true;
          CLOUD.friendsInvite(f.uid, room.code, room.kind)
            .then(() => toast('Invitación enviada a ' + f.name, 'good'))
            .catch((e) => toast('⚠️ ' + ((e && e.message) || 'No se pudo invitar'), 'warning'))
            .then(() => (inv.disabled = false));
        };
        row.appendChild(inv);
      }
      const rep = document.createElement('button');
      rep.className = 'btn btn-small btn-ghost';
      rep.textContent = '🚩';
      rep.title = 'Reportar';
      rep.onclick = () => reportPlayerUi(f.uid, f.name);
      row.appendChild(rep);
      const del = document.createElement('button');
      del.className = 'btn btn-small btn-ghost';
      del.textContent = '✕';
      del.title = 'Quitar amigo';
      del.onclick = () =>
        confirmAction('Quitar amigo', '¿Quitar a ' + f.name + ' de tu lista?', () => CLOUD.friendsRemove(f.uid));
      row.appendChild(del);
      box.appendChild(row);
    });
  }
  function fmtAgo(ms) {
    const m = Math.max(1, Math.round((Date.now() - ms) / 60000));
    if (m < 60) return 'hace ' + m + ' min';
    if (m < 1440) return 'hace ' + Math.round(m / 60) + ' h';
    return 'hace ' + Math.round(m / 1440) + ' d';
  }
  function renderFriends() {
    const body = $('genBody');
    body.innerHTML = '';
    if (!window.CLOUD || !CLOUD.friendsWatch || !mpServerReady()) {
      const n = document.createElement('div');
      n.className = 'panel-note';
      n.textContent = '🌐 Necesitas conexión y tu cuenta para usar la lista de amigos.';
      body.appendChild(n);
      return;
    }
    startFriendsWatch();
    const me = document.createElement('div');
    me.className = 'fr-me';
    me.innerHTML = '<div class="fr-melbl">TU CÓDIGO DE AMIGO</div><div class="fr-code" id="frMyCode">······</div>';
    const acts = document.createElement('div');
    acts.className = 'mpx-row';
    const cp = document.createElement('button');
    cp.className = 'btn btn-small';
    cp.textContent = '📋 Copiar';
    const sh = document.createElement('button');
    sh.className = 'btn btn-small';
    sh.textContent = '📤 Compartir';
    acts.append(cp, sh);
    const cl = document.createElement('button');
    cl.className = 'btn btn-small';
    cl.textContent = '🛡️ Mi clan';
    cl.onclick = () => {
      SND.sfx.click();
      openGeneric('clan');
    };
    acts.appendChild(cl);
    me.appendChild(acts);
    body.appendChild(me);
    CLOUD.friendsMyCode()
      .then((code) => {
        const el = document.getElementById('frMyCode');
        if (el) el.textContent = code;
        const txt = '🐤 Agrégame en Pío Vuelo: Amigos → escribe mi código ' + code;
        cp.onclick = () => {
          SND.sfx.click();
          copyText(code, 'Código copiado: ' + code, 'Tu código: ' + code);
        };
        sh.onclick = () => {
          SND.sfx.click();
          if (navigator.share) return navigator.share({ title: 'Pío Vuelo', text: txt }).catch(() => {});
          copyText(txt, 'Invitación copiada', txt);
        };
      })
      .catch((e) => toast('⚠️ ' + ((e && e.message) || 'No se pudo cargar tu código'), 'warning'));
    const add = document.createElement('div');
    add.className = 'fr-add';
    add.innerHTML = '<input id="frAddCode" maxlength="6" placeholder="Código de tu amigo" autocomplete="off" autocapitalize="characters" /><button class="btn btn-play" id="frAddBtn">Agregar</button>';
    body.appendChild(add);
    const btn = add.querySelector('#frAddBtn');
    const inp = add.querySelector('#frAddCode');
    const doAdd = () => {
      if (btn.disabled) return;
      btn.disabled = true;
      CLOUD.friendsRequest(inp.value)
        .then((r) => {
          inp.value = '';
          toast(r && r.accepted ? '¡Ahora son amigos!' : 'Solicitud enviada ✔', 'good');
        })
        .catch((e) => toast('⚠️ ' + ((e && e.message) || 'No se pudo enviar'), 'warning'))
        .then(() => (btn.disabled = false));
    };
    btn.onclick = doAdd;
    inp.onkeydown = (e) => {
      if (e.key === 'Enter') doAdd();
    };
    const list = document.createElement('div');
    list.id = 'friendsList';
    body.appendChild(list);
    paintFriendsList();
  }


  /* ---------- v3.26: ofertas del día, ave del mes ---------- */
  function buildDealsBar() {
    const wrap = document.createElement('div');
    wrap.className = 'deals-bar';
    const s = SAVE.get();
    const dd = DAT.dailyDeals();
    const ownedOf = (type) => (type === 'hat' ? s.hatsOwned : type === 'fx' ? s.fxOwned : s.skinsOwned);
    const itemOf = (type, id) => (type === 'hat' ? DAT.getHat(id) : type === 'fx' ? DAT.getFx(id) : DAT.getSkin(id));
    const catOf = (type) => (type === 'hat' ? 'hats' : type === 'fx' ? 'fx' : 'skins');
    const mk = (d, flash) => {
      const it = itemOf(d.type, d.id);
      const own = SAVE.owns(ownedOf(d.type), d.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'deal' + (flash ? ' flash' : '') + (own ? ' own' : '');
      const live = flash ? d.active : true;
      b.innerHTML =
        '<span class="d-tag">' + (flash ? '⚡ -' + d.pct + '%' : '-' + d.pct + '%') + '</span>' +
        '<span class="d-name"></span>' +
        '<span class="d-price">' + (own ? '✔ Ya lo tienes' : live ? '<s>' + d.base + '</s> ' + d.price + ' 🪙' : '🕐 ' + d.hour + ':00') + '</span>';
      b.querySelector('.d-name').textContent = (d.type === 'hat' ? '🎩 ' : d.type === 'fx' ? '💫 ' : '🐤 ') + d.name;
      b.onclick = () => {
        SND.sfx.click();
        if (own) return toast('Ya tienes ' + d.name, 'info');
        if (!live) return toast('⚡ La oferta relámpago empieza a las ' + d.hour + ':00 y dura 1 hora', 'info');
        buyItem(catOf(d.type), Object.assign({}, it, { price: d.base }), ownedOf(d.type));
      };
      return b;
    };
    const head = document.createElement('div');
    head.className = 'deals-head';
    head.textContent = '🔥 Ofertas de hoy · cambian a medianoche';
    wrap.appendChild(head);
    const row = document.createElement('div');
    row.className = 'deals-row';
    dd.deals.forEach((d) => row.appendChild(mk(d, false)));
    if (dd.flash) row.appendChild(mk(dd.flash, true));
    wrap.appendChild(row);
    const bom = DAT.birdOfMonth();
    if (bom) {
      const pk = DAT.skinPerk(bom.id);
      const m = document.createElement('div');
      m.className = 'bom';
      m.textContent = '⭐ Ave del mes: ' + bom.name + (pk ? ' · pasiva doble (' + pk.text + ')' : '') + ' · -20% en la tienda';
      wrap.appendChild(m);
    }
    return wrap;
  }

  /* ---------- v3.26: clanes ---------- */
  let clanUn = null;
  let clanSnap = undefined;
  function clanGoal(n) {
    return Math.max(2400, 1200 * n);
  }
  /* Tarjetas de la tienda/inventario que se inclinan hacia el dedo o el cursor (v3.30) */
  (function initTilt() {
    let cur = null;
    const clear = (el) => {
      if (!el) return;
      el.classList.remove('tilting');
      el.style.removeProperty('--rx');
      el.style.removeProperty('--ry');
    };
    document.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'touch' && !e.buttons) return;
        let it = null;
        try {
          const st = SAVE.get().set;
          if (st.reduced || (window.PERF && PERF.isLow())) {
            clear(cur);
            cur = null;
            return;
          }
          it = e.target && e.target.closest ? e.target.closest('#genBody .item') : null;
        } catch (err) {}
        if (cur && cur !== it) clear(cur);
        cur = it;
        if (!it) return;
        const r = it.getBoundingClientRect();
        const px = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
        const py = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
        it.style.setProperty('--rx', (-py * 9).toFixed(2) + 'deg');
        it.style.setProperty('--ry', (px * 11).toFixed(2) + 'deg');
        it.classList.add('tilting');
      },
      { passive: true },
    );
    ['pointerup', 'pointercancel'].forEach((ev) =>
      document.addEventListener(ev, () => {
        clear(cur);
        cur = null;
      }),
    );
    document.addEventListener('pointerleave', () => {
      clear(cur);
      cur = null;
    });
  })();

  /* ---------- Celebraciones (v3.30): confeti y sello sobre cualquier pantalla ---------- */
  function celebrate(title, icon, big) {
    try {
      const st = SAVE.get().set;
      if (st.reduced) {
        toast((icon || '🎉') + ' ' + title, 'good');
        return;
      }
      const low = window.PERF && PERF.isLow();
      const root = document.createElement('div');
      root.className = 'pv-celebrate';
      const n = low ? 18 : big ? 70 : 42;
      const cols = ['#ffd54f', '#ff7043', '#4fc3f7', '#69f0ae', '#f06292', '#b388ff', '#fff176'];
      for (let i = 0; i < n; i++) {
        const c = document.createElement('i');
        c.className = 'pv-conf';
        c.style.left = Math.random() * 100 + '%';
        c.style.background = cols[i % cols.length];
        c.style.setProperty('--d', 1.8 + Math.random() * 1.6 + 's');
        c.style.setProperty('--dx', (Math.random() - 0.5) * 160 + 'px');
        c.style.setProperty('--r', (Math.random() * 900 - 450).toFixed(0) + 'deg');
        c.style.animationDelay = Math.random() * 0.5 + 's';
        if (i % 3 === 0) c.style.borderRadius = '50%';
        root.appendChild(c);
      }
      const stamp = document.createElement('div');
      stamp.className = 'pv-stamp';
      stamp.textContent = (icon || '🎉') + ' ' + title;
      root.appendChild(stamp);
      document.body.appendChild(root);
      setTimeout(() => root.remove(), 3800);
    } catch (e) {}
  }
  const ALBUM_NAMES = {};
  function albumToast(id) {
    try {
      if (inFlight()) {
        heldAlbum++;
        waitLanding();
        return;
      }
      if (!Object.keys(ALBUM_NAMES).length) {
        DAT.albumSets().forEach((st) => st.items.forEach((it) => (ALBUM_NAMES[it.id] = it)));
      }
      const it = ALBUM_NAMES[id];
      if (it) toast('📖 Álbum: ' + it.icon + ' ' + it.name + ' descubierto', 'good');
    } catch (e) {}
  }
  function renderAlbum() {
    const body = $('genBody');
    body.innerHTML = '';
    const sets = SAVE.albumInfo();
    const have = sets.reduce((a, x) => a + x.have, 0);
    const total = sets.reduce((a, x) => a + x.total, 0);
    const hero = document.createElement('div');
    hero.className = 'mpx-card album-hero';
    hero.innerHTML =
      '<h4>📖 Álbum de hallazgos</h4><p class="mpx-note">Descubre la fauna, el clima, las corrientes de aire, los mapas y las aves mientras vuelas. Cada colección completa da premio.</p>' +
      '<div class="clan-bar"><i style="width:' + Math.round((have / Math.max(1, total)) * 100) + '%"></i></div>' +
      '<div class="clan-goal"><b>' + have + '</b> / ' + total + ' hallazgos</div>';
    body.appendChild(hero);
    sets.forEach((st) => {
      const card = document.createElement('div');
      card.className = 'mpx-card album-set';
      const head = document.createElement('h4');
      head.textContent = st.icon + ' ' + st.name + ' · ' + st.have + '/' + st.total;
      card.appendChild(head);
      const grid = document.createElement('div');
      grid.className = 'album-grid';
      st.items.forEach((it) => {
        const c = document.createElement('div');
        c.className = 'album-item' + (it.found ? ' found' : '');
        c.title = it.found ? it.name : it.hint;
        c.innerHTML = '<span class="ai-ico"></span><span class="ai-name"></span>';
        c.querySelector('.ai-ico').textContent = it.found ? it.icon : '❔';
        c.querySelector('.ai-name').textContent = it.found ? it.name : '???';
        grid.appendChild(c);
      });
      card.appendChild(grid);
      const nextHint = st.items.find((it) => !it.found);
      if (nextHint) {
        const h = document.createElement('div');
        h.className = 'mpx-note';
        h.textContent = '💡 Pista: ' + nextHint.hint;
        card.appendChild(h);
      }
      st.tiers.forEach((t) => {
        const row = document.createElement('div');
        row.className = 'mpx-row album-tier';
        const lab = document.createElement('span');
        lab.textContent = t.n + ' hallazgos → +' + t.coins + ' 🪙' + (t.parts ? ' +' + t.parts + ' 🔩' : '');
        const b = document.createElement('button');
        b.className = 'btn btn-small' + (t.done && !t.claimed ? ' btn-play' : '');
        b.disabled = !t.done || t.claimed;
        b.textContent = t.claimed ? '✓ Reclamado' : t.done ? 'Reclamar' : st.have + '/' + t.n;
        b.onclick = () => {
          const r = SAVE.albumClaim(st.id, t.key);
          if (r) {
            SND.sfx.level();
            celebrate('¡Colección: ' + st.name + '!', st.icon, true);
            toast('📖 +' + r.coins + ' 🪙' + (r.parts ? ' +' + r.parts + ' 🔩' : ''), 'good');
            $('genCoins').textContent = SAVE.get().coins;
            keepPlace(renderAlbum);
          }
        };
        row.append(lab, b);
        card.appendChild(row);
      });
      body.appendChild(card);
    });
  }

  function renderClan() {
    const body = $('genBody');
    body.innerHTML = '';
    if (!window.CLOUD || !CLOUD.clanWatch || !mpServerReady()) {
      const n = document.createElement('div');
      n.className = 'panel-note';
      n.textContent = '🌐 Necesitas conexión y tu cuenta para usar los clanes.';
      body.appendChild(n);
      return;
    }
    const box = document.createElement('div');
    box.id = 'clanBox';
    box.innerHTML = '<div class="panel-note">Cargando tu clan…</div>';
    body.appendChild(box);
    if (clanUn) clanUn();
    clanUn = CLOUD.clanWatch((snap) => {
      if (currentGeneric !== 'clan') {
        if (clanUn) clanUn();
        clanUn = null;
        return;
      }
      clanSnap = snap;
      paintClan();
    });
    try {
      const ci = SAVE.clanInfo();
      CLOUD.clanSync(ci.wk, ci.coins, true);
    } catch (e) {}
  }
  function paintClan() {
    const box = document.getElementById('clanBox');
    if (!box) return;
    box.innerHTML = '';
    const ci = SAVE.clanInfo();
    const err = (e) => toast('⚠️ ' + ((e && e.message) || 'No se pudo completar'), 'warning');
    if (!clanSnap) {
      const c = document.createElement('div');
      c.className = 'mpx-card';
      c.innerHTML =
        '<h4>🛡️ Crea tu clan</h4><p class="mpx-note">Hasta 20 jugadores suman monedas cada semana. Si llegan a la meta, todos cobran premio.</p>' +
        '<div class="fr-add"><input id="clanName" maxlength="16" placeholder="Nombre del clan" autocomplete="off" /><button class="btn btn-play" id="clanCreate">Crear</button></div>';
      const j = document.createElement('div');
      j.className = 'mpx-card';
      j.innerHTML =
        '<h4>🔑 Unirme con un código</h4><div class="fr-add"><input id="clanCode" maxlength="6" placeholder="Código del clan" autocomplete="off" autocapitalize="characters" /><button class="btn btn-play" id="clanJoin">Unirme</button></div>';
      box.append(c, j);
      c.querySelector('#clanCreate').onclick = () =>
        CLOUD.clanCreate(c.querySelector('#clanName').value, ci.wk, ci.coins)
          .then(() => {
            toast('🛡️ ¡Clan creado!', 'good');
            SND.sfx.buy();
          })
          .catch(err);
      j.querySelector('#clanJoin').onclick = () =>
        CLOUD.clanJoin(j.querySelector('#clanCode').value, ci.wk, ci.coins)
          .then(() => toast('🛡️ ¡Te uniste al clan!', 'good'))
          .catch(err);
      return;
    }
    const cs = clanSnap;
    const week = cs.members.filter((m) => m.wk === ci.wk);
    const total = week.reduce((a, m) => a + (Number(m.coins) || 0), 0);
    const goal = clanGoal(cs.members.length);
    const pct = Math.min(100, Math.round((total / goal) * 100));
    const hero = document.createElement('div');
    hero.className = 'mpx-card clan-hero';
    hero.innerHTML =
      '<h4></h4><div class="clan-code">Código: <b></b> · ' + cs.members.length + '/20 jugadores</div>' +
      '<div class="clan-bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="clan-goal">Meta de la semana: <b>' + total + '</b> / ' + goal + ' 🪙 (' + pct + '%)</div>';
    hero.querySelector('h4').textContent = '🛡️ ' + cs.info.name;
    hero.querySelector('.clan-code b').textContent = cs.id;
    const acts = document.createElement('div');
    acts.className = 'mpx-row';
    const done = total >= goal;
    const claim = document.createElement('button');
    claim.className = 'btn btn-small ' + (done && !ci.claimed ? 'btn-play' : '');
    claim.textContent = ci.claimed ? '✔ Premio cobrado' : done ? '🎁 Cobrar premio (+150 🪙 +1 🔩)' : '🔒 Faltan ' + (goal - total) + ' 🪙';
    claim.disabled = !done || ci.claimed;
    claim.onclick = () => {
      const r = SAVE.claimClanReward(total, goal);
      if (r) {
        SND.sfx.buy();
        FX.confetti(400, 150);
        toast('🎁 ¡Premio del clan! +150 🪙 +1 🔩', 'good');
        $('genCoins').textContent = SAVE.get().coins;
        paintClan();
      }
    };
    const cp = document.createElement('button');
    cp.className = 'btn btn-small';
    cp.textContent = '📤 Invitar';
    cp.onclick = () => {
      const txt = '🛡️ Únete a mi clan en Pío Vuelo: Amigos → Clan → código ' + cs.id;
      if (navigator.share) navigator.share({ text: txt }).catch(() => {});
      else copyText(txt, 'Invitación copiada', txt);
    };
    const lv = document.createElement('button');
    lv.className = 'btn btn-small';
    lv.textContent = '🚪 Salir';
    lv.onclick = () =>
      confirmAction('Salir del clan', '¿Seguro que quieres salir de ' + cs.info.name + '?', () =>
        CLOUD.clanLeave().then(() => toast('Saliste del clan', 'info')).catch(err),
      );
    acts.append(claim, cp, lv);
    hero.appendChild(acts);
    box.appendChild(hero);
    const lst = document.createElement('div');
    lst.className = 'mpx-card';
    lst.innerHTML = '<h4>👥 Aporte de esta semana</h4>';
    cs.members
      .slice()
      .sort((a, b) => (b.wk === ci.wk ? b.coins : 0) - (a.wk === ci.wk ? a.coins : 0))
      .forEach((m, i) => {
        const r = document.createElement('div');
        r.className = 'clan-row' + (m.uid === cs.info.owner ? ' owner' : '');
        const nm = document.createElement('span');
        nm.textContent = (i + 1) + '. ' + m.name + (m.uid === cs.info.owner ? ' 👑' : '');
        const cn = document.createElement('b');
        cn.textContent = (m.wk === ci.wk ? m.coins : 0) + ' 🪙';
        r.append(nm, cn);
        lst.appendChild(r);
      });
    box.appendChild(lst);
  }

  /* ---------- v3.26: soporte ---------- */
  function renderSupport() {
    const body = $('genBody');
    body.innerHTML = '';
    if (!window.CLOUD || !CLOUD.supportSend || !mpServerReady()) {
      const n = document.createElement('div');
      n.className = 'panel-note';
      n.textContent = '🌐 Necesitas conexión y tu cuenta para escribir al equipo.';
      body.appendChild(n);
      return;
    }
    const card = document.createElement('div');
    card.className = 'mpx-card';
    card.innerHTML =
      '<h4>💬 Cuéntanos</h4><p class="mpx-note">Envía una sugerencia o un problema. El equipo te responderá aquí mismo.</p>' +
      '<div class="mpx-row" id="spKind"></div>' +
      '<textarea id="spText" maxlength="300" rows="4" placeholder="Escribe tu mensaje (máx. 300 letras)" class="sp-text"></textarea>' +
      '<button class="btn btn-play" id="spSend">Enviar</button>';
    body.appendChild(card);
    let kind = 'sugerencia';
    const kinds = card.querySelector('#spKind');
    [['sugerencia', '💡 Sugerencia'], ['problema', '🐞 Problema'], ['otro', '❓ Otro']].forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mpx-tab' + (kind === k[0] ? ' on' : '');
      b.textContent = k[1];
      b.onclick = () => {
        kind = k[0];
        kinds.querySelectorAll('.mpx-tab').forEach((x) => x.classList.toggle('on', x === b));
      };
      kinds.appendChild(b);
    });
    const mine = document.createElement('div');
    mine.id = 'spMine';
    body.appendChild(mine);
    const load = () =>
      CLOUD.supportMine()
        .then((list) => {
          mine.innerHTML = '';
          if (!list.length) return;
          const c = document.createElement('div');
          c.className = 'mpx-card';
          c.innerHTML = '<h4>📨 Tus mensajes</h4>';
          list.forEach((t) => {
            const r = document.createElement('div');
            r.className = 'sp-msg';
            const q = document.createElement('div');
            q.textContent = (t.kind === 'problema' ? '🐞 ' : t.kind === 'sugerencia' ? '💡 ' : '❓ ') + t.text;
            r.appendChild(q);
            const a = document.createElement('div');
            a.className = 'sp-reply';
            a.textContent = t.reply ? '💬 Equipo: ' + t.reply : '⏳ Pendiente de respuesta';
            r.appendChild(a);
            c.appendChild(r);
          });
          mine.appendChild(c);
        })
        .catch(() => {});
    card.querySelector('#spSend').onclick = (ev) => {
      const btn = ev.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      CLOUD.supportSend(kind, card.querySelector('#spText').value)
        .then(() => {
          card.querySelector('#spText').value = '';
          toast('📨 ¡Mensaje enviado! Gracias.', 'good');
          return load();
        })
        .catch((e) => toast('⚠️ ' + ((e && e.message) || 'No se pudo enviar'), 'warning'))
        .then(() => (btn.disabled = false));
    };
    load();
  }

  function renderMultiplayer() {
    mpWaitStop();
    mpMultiStop();
    mpPubUnwatch();
    const body = $('genBody');
    body.innerHTML = '';
    if (mpRoom) {
      mpRoomView();
      return;
    }
    const online = mpServerReady();

    const hero = document.createElement('div');
    hero.className = 'mpx-hero';
    hero.innerHTML =
      '<div class="mpx-hero-ico">🆚</div>' +
      '<div class="mpx-hero-txt"><h3>MULTIJUGADOR ONLINE</h3>' +
      '<p>Duelo 1v1, salas de hasta 4 amigos o la Arena de 15 jugadores sin códigos. Mismo mapa y mismas reglas para todos.</p></div>' +
      '<span class="mpx-status ' +
      (online ? 'on' : 'off') +
      '">' +
      (online ? '● En línea' : '● Sin conexión') +
      '</span>';
    body.appendChild(hero);

    if (!online) {
      const warn = document.createElement('div');
      warn.className = 'mpx-card';
      warn.innerHTML =
        '<h4>⚠️ Sin conexión</h4><p class="mpx-note">El multijugador necesita Firebase. Comprueba tu conexión y vuelve a intentarlo.</p>';
      body.appendChild(warn);
      return;
    }

    // Modos que el panel de administración tiene abiertos en este momento.
    const open = mpModes();
    if (!open.arena && !open.duels && !open.squad) {
      const off = document.createElement('div');
      off.className = 'mpx-card';
      off.innerHTML =
        '<h4>🛠️ Multijugador cerrado</h4><p class="mpx-note">Los modos online están desactivados temporalmente. Vuelve en un rato.</p>';
      body.appendChild(off);
      return;
    }

    const tabs = document.createElement('div');
    tabs.className = 'mpx-tabs';
    [
      ['arena', '⚔️ Arena'],
      ['create', '➕ Crear'],
      ['join', '🔑 Código'],
      ['public', '🌐 Salas'],
    ].forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mpx-tab' + (mpTab === t[0] ? ' on' : '');
      b.textContent = t[1];
      b.onclick = () => {
        SND.sfx.click();
        mpTab = t[0];
        renderMultiplayer();
      };
      tabs.appendChild(b);
    });
    body.appendChild(tabs);

    if (mpTab === 'join') mpRenderJoin(body);
    else if (mpTab === 'arena') mpRenderArena(body);
    else if (mpTab === 'public') mpRenderPublic(body);
    else mpRenderCreate(body);
  }

  function mpField(parent, label, el, wide) {
    const row = document.createElement('label');
    row.className = 'mpx-field' + (wide ? ' wide' : '');
    const span = document.createElement('span');
    span.textContent = label;
    row.appendChild(span);
    row.appendChild(el);
    parent.appendChild(row);
    return row;
  }
  function mpSelectEl(id, options, value) {
    const sel = document.createElement('select');
    sel.id = id;
    sel.className = 'mpx-select';
    options.forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o[0];
      opt.textContent = o[1];
      if (String(o[0]) === String(value)) opt.selected = true;
      sel.appendChild(opt);
    });
    return sel;
  }

  function mpModes() {
    const on = (k) => !window.CLOUD || !CLOUD.featureEnabled || CLOUD.featureEnabled(k);
    return { arena: on('arena'), duels: on('duels'), squad: on('squad') };
  }
  function mpClosedCard(body, text) {
    const card = document.createElement('div');
    card.className = 'mpx-card';
    card.innerHTML = '<h4>🛠️ Cerrado por ahora</h4><p class="mpx-note">' + esc(text) + '</p>';
    body.appendChild(card);
  }

  function mpRenderCreate(body) {
    const open = mpModes();
    if (!open.duels && !open.squad) {
      mpClosedCard(body, 'Los duelos y las salas están desactivados temporalmente. La Arena sigue abierta.');
      return;
    }
    const s = SAVE.get();
    const ownedMaps = DAT.MAPS.filter((m) => SAVE.owns(s.mapsOwned, m.id));
    const mapOpts = (ownedMaps.length ? ownedMaps : [DAT.getMap('day')]).map((m) => [
      m.id,
      m.icon + ' ' + m.name,
    ]);
    const defMap = mapOpts.some((o) => o[0] === s.map) ? s.map : mapOpts[0][0];
    const def = MP.normalizeConfig(
      {
        mode: 'free',
        winBy: 'survival',
        pipes: SAVE.getGoalPipes(),
        time: 0,
        map: defMap,
        diff: s.set.diff,
        tools: true,
        enemies: true,
        powers: true,
        seedMode: 'daily',
      },
      mpOpts(),
    );

    const presets = document.createElement('div');
    presets.className = 'mpx-card';
    presets.innerHTML = '<h4>🎮 Tipo de carrera</h4>';
    const grid = document.createElement('div');
    grid.className = 'mpx-presets';
    presets.appendChild(grid);
    body.appendChild(presets);

    const rules = document.createElement('div');
    rules.className = 'mpx-card';
    rules.innerHTML = '<h4>⚙️ Reglas</h4>';
    const form = document.createElement('div');
    form.className = 'mpx-form';
    rules.appendChild(form);

    const winSel = mpSelectEl(
      'mpWinBy',
      [
        ['survival', '🛡️ Supervivencia · gana el último vivo'],
        ['goal', '🏁 Meta · cruza primero'],
        ['score', '🏆 Puntuación · mejor marca'],
      ],
      def.winBy || 'survival',
    );
    const playersSel = mpSelectEl(
      'mpPlayers',
      [
        ['2', '🆚 2 jugadores · duelo'],
        ['3', '👥 3 jugadores'],
        ['4', '👥 4 jugadores'],
      ].filter((o) => (o[0] === '2' ? open.duels : open.squad)),
      open.duels ? '2' : '3',
    );
    mpField(form, 'Jugadores', playersSel, true);
    const listedLab = document.createElement('label');
    listedLab.className = 'mpx-switch';
    listedLab.innerHTML =
      '<input type="checkbox" id="mpListed"><span>🌐 Sala pública (aparece en la lista de cualquier dispositivo)</span>';
    mpField(form, 'Visibilidad', listedLab, true);
    mpField(form, 'Regla de victoria', winSel, true);
    const pipesSel = mpSelectEl('mpPipes', MP.PIPE_GOALS.map((n) => [n, n + ' tubos']), def.pipes);
    const pipesRow = mpField(form, 'Meta de tubos', pipesSel);
    mpField(form, 'Duración', mpSelectEl('mpTime', MP.TIME_LIMITS.map((n) => [n, n ? n + ' s' : 'Sin límite']), def.time));
    mpField(form, 'Mapa', mpSelectEl('mpMap', mapOpts, def.map));
    mpField(form, 'Dificultad', mpSelectEl('mpDiff', DAT.DIFFS.map((d) => [d.id, d.name]), def.diff));
    const seedSel = mpSelectEl(
      'mpSeedMode',
      [
        ['daily', 'Del día'],
        ['manual', 'Manual'],
      ],
      'daily',
    );
    mpField(form, 'Semilla', seedSel);
    const seedInput = document.createElement('input');
    seedInput.id = 'mpSeed';
    seedInput.className = 'mpx-select';
    seedInput.placeholder = 'p. ej. 2026';
    seedInput.maxLength = 24;
    const seedRow = mpField(form, 'Semilla manual', seedInput);

    const toggles = document.createElement('div');
    toggles.className = 'mpx-toggles';
    [
      ['mpTools', '🛠 Herramientas', def.tools],
      ['mpEnemies', '👾 Enemigos', def.enemies],
      ['mpPowers', '⚡ Power-ups', def.powers],
    ].forEach((t) => {
      const lab = document.createElement('label');
      lab.className = 'mpx-switch';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = t[0];
      input.checked = t[2] !== false;
      const span = document.createElement('span');
      span.textContent = t[1];
      lab.appendChild(input);
      lab.appendChild(span);
      toggles.appendChild(lab);
    });
    rules.appendChild(toggles);

    const sum = document.createElement('div');
    sum.className = 'mpx-chips';
    sum.id = 'mpSummary';
    rules.appendChild(sum);
    body.appendChild(rules);

    const refresh = () => {
      listedLab.style.display = playersSel.value === '2' ? 'none' : '';
      pipesRow.style.display = winSel.value === 'goal' ? '' : 'none';
      seedRow.style.display = seedSel.value === 'manual' ? '' : 'none';
      try {
        sum.innerHTML = mpRuleChips(MP.normalizeConfig(mpFormRaw(), mpOpts()));
      } catch (e) {}
    };
    const markPreset = (id) => {
      grid.querySelectorAll('.mpx-preset').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    };
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && v !== undefined) el.value = String(v);
    };
    MP_PRESETS.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mpx-preset';
      b.dataset.id = p.id;
      b.innerHTML = '<span class="ico">' + p.icon + '</span><b>' + p.name + '</b><small>' + p.sub + '</small>';
      b.onclick = () => {
        SND.sfx.click();
        setVal('mpWinBy', p.raw.winBy);
        setVal('mpPipes', p.raw.pipes !== undefined ? p.raw.pipes : def.pipes);
        setVal('mpTime', p.raw.time);
        markPreset(p.id);
        refresh();
      };
      grid.appendChild(b);
    });
    markPreset('survival');
    form.querySelectorAll('select,input').forEach((el) => {
      el.addEventListener('change', () => {
        markPreset('');
        refresh();
      });
    });
    toggles.querySelectorAll('input').forEach((el) => el.addEventListener('change', refresh));
    refresh();

    const btnCreate = document.createElement('button');
    btnCreate.className = 'btn btn-play mpx-cta';
    btnCreate.textContent = 'CREAR SALA';
    btnCreate.onclick = () => mpCreate(btnCreate);
    playersSel.addEventListener('change', refresh);
    body.appendChild(btnCreate);
    const note = document.createElement('p');
    note.className = 'mpx-note center';
    note.textContent =
      'Solo salen los mapas que tienes. Tu rival juega en el tuyo aunque no lo tenga desbloqueado.';
    body.appendChild(note);
  }

  function mpRenderJoin(body) {
    const card = document.createElement('div');
    card.className = 'mpx-card';
    card.innerHTML = '<h4>🔑 Código de la sala</h4><p class="mpx-note">Escribe los 6 caracteres que te pasó el anfitrión.</p>';
    const codeInput = document.createElement('input');
    codeInput.id = 'mpJoinCode';
    codeInput.className = 'mp-code-input';
    codeInput.maxLength = 6;
    codeInput.placeholder = 'ABC234';
    codeInput.autocapitalize = 'characters';
    codeInput.autocomplete = 'off';
    codeInput.oninput = () => {
      codeInput.value = MP.cleanCode(codeInput.value);
    };
    card.appendChild(codeInput);
    const row = document.createElement('div');
    row.className = 'mpx-row';
    const paste = document.createElement('button');
    paste.type = 'button';
    paste.className = 'btn btn-small';
    paste.textContent = '📋 Pegar';
    paste.onclick = () => {
      SND.sfx.click();
      try {
        navigator.clipboard
          .readText()
          .then((t) => {
            codeInput.value = MP.cleanCode(t);
          })
          .catch(() => toast('Mantén pulsado el cuadro para pegar', 'info'));
      } catch (e) {
        toast('Mantén pulsado el cuadro para pegar', 'info');
      }
    };
    row.appendChild(paste);
    card.appendChild(row);
    const btnJoin = document.createElement('button');
    btnJoin.className = 'btn btn-play mpx-cta';
    btnJoin.textContent = 'UNIRSE';
    btnJoin.onclick = () => mpJoin(btnJoin);
    card.appendChild(btnJoin);
    body.appendChild(card);

    const recent = mpRecentCodes();
    if (recent.length) {
      const rc = document.createElement('div');
      rc.className = 'mpx-card';
      rc.innerHTML = '<h4>🕘 Salas recientes</h4>';
      const chips = document.createElement('div');
      chips.className = 'mpx-chips';
      recent.forEach((c) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mpx-chip btn-chip';
        b.textContent = c;
        b.onclick = () => {
          SND.sfx.click();
          codeInput.value = c;
        };
        chips.appendChild(b);
      });
      rc.appendChild(chips);
      body.appendChild(rc);
    }
  }

  /* ---------- Salas de 4 y Arena de 15 ---------- */
  let mpMultiTimer = null;
  let mpPubStop = null;
  let mpArenaBusy = false;

  function mpIsMulti(room) {
    return !!(room && room.players && typeof room.players === 'object' && room.kind);
  }

  function mpMultiStop() {
    if (mpMultiTimer) {
      clearInterval(mpMultiTimer);
      mpMultiTimer = null;
    }
  }

  function mpPubUnwatch() {
    if (mpPubStop) {
      try {
        mpPubStop();
      } catch (e) {}
      mpPubStop = null;
    }
  }

  // Entrar a la Arena: sala pública con hueco o una nueva, sin escribir códigos.
  function mpArenaGo(btn) {
    if (mpArenaBusy) return;
    mpArenaBusy = true;
    SND.sfx.click();
    if (btn) {
      btn.disabled = true;
      btn.textContent = '🔎 BUSCANDO ARENA…';
    }
    CLOUD.quickArena()
      .then((room) => {
        mpArenaBusy = false;
        if (!room) throw new Error('No se pudo entrar en la Arena');
        SND.sfx.level();
        mpPubUnwatch();
        mpRoom = room;
        mpWatch();
        renderMultiplayer();
      })
      .catch((err) => {
        mpArenaBusy = false;
        if (btn) {
          btn.disabled = false;
          btn.textContent = '⚔️ ENTRAR A LA ARENA';
        }
        toast('⚠️ ' + ((err && err.message) || 'No se pudo entrar en la Arena'), 'warning');
      });
  }

  function mpJoinPublic(id, btn) {
    if (btn && btn.disabled) return;
    SND.sfx.click();
    if (btn) btn.disabled = true;
    CLOUD.joinRoom(id)
      .then((room) => {
        SND.sfx.level();
        mpPubUnwatch();
        mpRoom = room;
        mpWatch();
        renderMultiplayer();
      })
      .catch((err) => {
        if (btn) btn.disabled = false;
        toast('⚠️ ' + ((err && err.message) || 'No se pudo entrar'), 'warning');
      });
  }

  function mpRenderArena(body) {
    if (!mpModes().arena) {
      mpClosedCard(body, 'La Arena está desactivada temporalmente. Vuelve en un rato.');
      return;
    }
    const set = window.CLOUD && CLOUD.arenaSettings ? CLOUD.arenaSettings() : { max: 15, min: 2, lobbySec: 25 };
    const card = document.createElement('div');
    card.className = 'mpx-arena';
    card.innerHTML =
      '<div class="mpx-arena-ico">⚔️</div><h3>ARENA · ÚLTIMO EN PIE</h3>' +
      '<p>Hasta <b>' +
      set.max +
      ' jugadores</b> en el mismo mapa. Sin códigos: pulsa entrar y te metemos en una arena abierta de cualquier dispositivo. ' +
      'Cae quien choca; gana el último que sigue volando.</p>' +
      '<div class="mpx-arena-live" id="mpArenaLive">🔎 Buscando arenas abiertas…</div>';
    const go = document.createElement('button');
    go.className = 'btn btn-play mpx-cta';
    go.textContent = '⚔️ ENTRAR A LA ARENA';
    go.onclick = () => mpArenaGo(go);
    card.appendChild(go);
    body.appendChild(card);

    const how = document.createElement('div');
    how.className = 'mpx-card';
    how.innerHTML =
      '<h4>📋 Cómo funciona</h4><ul class="mpx-how">' +
      '<li>Con <b>' +
      set.min +
      '</b> jugadores empieza la cuenta del lobby (' +
      set.lobbySec +
      ' s). Si se llena, sale en 5 s.</li>' +
      '<li>Todos vuelan con la misma semilla: mismos tubos, mismos enemigos.</li>' +
      '<li>Quien cae pasa a espectador. Premio mayor cuanto más aguantes y a más rivales superes.</li></ul>';
    body.appendChild(how);

    mpPubUnwatch();
    if (window.CLOUD && CLOUD.watchPublicRooms)
      mpPubStop = CLOUD.watchPublicRooms((list) => {
        const el = document.getElementById('mpArenaLive');
        if (!el) return;
        const arenas = list.filter((r) => r.kind === 'arena');
        const people = arenas.reduce((n, r) => n + r.count, 0);
        el.textContent = arenas.length
          ? '🟢 ' + arenas.length + (arenas.length === 1 ? ' arena abierta' : ' arenas abiertas') + ' · ' + people + ' jugando/esperando'
          : '🌙 Ahora no hay arenas abiertas: serás el primero y esperamos a los demás.';
      });
  }

  function mpRenderPublic(body) {
    const card = document.createElement('div');
    card.className = 'mpx-card';
    card.innerHTML = '<h4>🌐 Salas públicas</h4><p class="mpx-note">Salas abiertas ahora mismo en cualquier dispositivo. Entra a la que quieras.</p>';
    const box = document.createElement('div');
    box.className = 'mpx-publist';
    box.id = 'mpPubList';
    box.innerHTML = '<div class="mpx-note center">Cargando…</div>';
    card.appendChild(box);
    body.appendChild(card);
    mpPubUnwatch();
    if (!window.CLOUD || !CLOUD.watchPublicRooms) return;
    mpPubStop = CLOUD.watchPublicRooms((list) => {
      const el = document.getElementById('mpPubList');
      if (!el) return;
      el.innerHTML = '';
      if (!list.length) {
        el.innerHTML = '<div class="mpx-note center">No hay salas públicas abiertas. Crea una (pestaña Crear → Sala pública) o entra a la Arena.</div>';
        return;
      }
      list.forEach((r) => {
        const row = document.createElement('div');
        row.className = 'mpx-pubrow';
        const cfg = r.config || {};
        const rule = cfg.winBy === 'goal' ? '🏁 Meta ' + (cfg.pipes || '') : cfg.winBy === 'score' ? '🏆 Puntos' : '🛡️ Último en pie';
        row.innerHTML =
          '<div class="pub-ico">' +
          (r.kind === 'arena' ? '⚔️' : '👥') +
          '</div><div class="pub-txt"><b>' +
          (r.kind === 'arena' ? 'Arena' : 'Sala de ' + esc(r.hostName || 'Jugador')) +
          '</b><small>' +
          rule +
          ' · ' +
          esc((window.DAT && DAT.getMap ? DAT.getMap(cfg.map).name : cfg.map) || '') +
          '</small></div><div class="pub-cnt">' +
          r.count +
          '/' +
          r.max +
          '</div>';
        const b = document.createElement('button');
        b.className = 'btn btn-small btn-play';
        b.textContent = r.count >= r.max ? 'Llena' : 'Entrar';
        b.disabled = r.count >= r.max;
        b.onclick = () => mpJoinPublic(r.id, b);
        row.appendChild(b);
        el.appendChild(row);
      });
    });
  }

  function mpMultiPaint(room) {
    if (!mpRoom || mpRoom.code !== room.code) {
      mpMultiStop();
      return;
    }
    const r = mpRoom;
    const players = MP.multiPlayers(r);
    const n = players.length;
    const max = r.max || 4;
    const min = r.min || 2;
    const left = MP.multiLobbyLeft(r, mpNow());
    const ringNum = document.getElementById('mpRingNum');
    const ringLbl = document.getElementById('mpRingLbl');
    const ring = document.getElementById('mpRing');
    const count = document.getElementById('mpCount');
    const me = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
    const isHost = r.host === me;
    if (r.state === 'playing') {
      if (ringNum) ringNum.textContent = '¡YA!';
      if (ringLbl) ringLbl.textContent = 'entrando';
      if (count) count.textContent = 'Entrando al mapa…';
      return;
    }
    if (left > 0) {
      const total = (r.lobbyEndsAt && r.lobbyMs ? r.lobbyMs : 25000);
      if (ringNum) ringNum.textContent = String(Math.max(1, Math.ceil(left / 1000)));
      if (ringLbl) ringLbl.textContent = 'segundos';
      if (ring) ring.style.setProperty('--p', String(Math.max(0, Math.min(1, 1 - left / Math.max(5000, total)))));
      if (count)
        count.textContent =
          '🕒 ' + n + '/' + max + ' jugadores · empieza en ' + Math.max(1, Math.ceil(left / 1000)) + ' s' + (n < max ? ' (entran más hasta entonces)' : '');
    } else {
      if (ringNum) ringNum.textContent = n + '/' + max;
      if (ringLbl) ringLbl.textContent = 'jugadores';
      if (ring) ring.style.setProperty('--p', String(n / max));
      if (count)
        count.textContent =
          n < min
            ? '⏳ Esperando jugadores… faltan ' + (min - n) + ' para empezar.'
            : r.kind === 'arena'
              ? '⏳ Preparando la salida…'
              : isHost
                ? 'Ya sois ' + n + '. Empieza cuando quieras o espera a que se llene.'
                : 'Esperando al anfitrión (empieza solo si se llena).';
    }
  }

  function mpMultiRoomView(room) {
    const body = $('genBody');
    const me = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
    const isHost = room.host === me;
    const cfg = MP.normalizeConfig(room.config, mpOpts());
    const arena = room.kind === 'arena';
    const max = room.max || 4;
    const players = MP.multiPlayers(room);

    const top = document.createElement('div');
    top.className = 'mpx-codecard';
    top.innerHTML = arena
      ? '<div class="mpx-codelbl">ARENA PÚBLICA</div><div class="mp-code" id="mpRoomCode" style="font-size:22px;letter-spacing:2px">⚔️ ÚLTIMO EN PIE</div>'
      : '<div class="mpx-codelbl">CÓDIGO DE LA SALA · ' +
        max +
        ' JUGADORES' +
        (room.listed ? ' · 🌐 PÚBLICA' : '') +
        '</div><div class="mp-code" id="mpRoomCode">' +
        esc(room.code) +
        '</div>';
    if (!arena) {
      const acts = document.createElement('div');
      acts.className = 'mpx-row';
      const copy = document.createElement('button');
      copy.className = 'btn btn-small';
      copy.textContent = '📋 Copiar';
      copy.onclick = () => {
        SND.sfx.click();
        copyText(room.code, 'Código copiado: ' + room.code, 'Código de sala: ' + room.code);
      };
      const share = document.createElement('button');
      share.className = 'btn btn-small';
      share.textContent = '📤 Invitar';
      share.onclick = () => mpSharePrompt(room.code);
      const frb = document.createElement('button');
      frb.className = 'btn btn-small';
      frb.textContent = '👥 Amigos';
      frb.onclick = () => {
        SND.sfx.click();
        friendsInvitePicker();
      };
      acts.appendChild(copy);
      acts.appendChild(share);
      acts.appendChild(frb);
      top.appendChild(acts);
    }
    body.appendChild(top);

    const mid = document.createElement('div');
    mid.className = 'mpx-multi-mid';
    mid.innerHTML =
      '<div class="mpx-ring" id="mpRing" style="--p:0"><div class="mpx-ring-in"><b id="mpRingNum">' +
      players.length +
      '/' +
      max +
      '</b><small id="mpRingLbl">jugadores</small></div></div>';
    body.appendChild(mid);
    const status = document.createElement('div');
    status.className = 'mpx-status-line';
    status.innerHTML = '<span id="mpCount"></span>';
    body.appendChild(status);

    const grid = document.createElement('div');
    grid.className = 'mpx-roster' + (max > 6 ? ' dense' : '');
    for (let i = 0; i < max; i++) {
      const p = players[i];
      const slot = document.createElement('div');
      slot.className = 'mpx-slot' + (p ? ' here' : ' empty') + (p && p.uid === me ? ' me' : '');
      if (p) {
        const initial = esc(String(p.name || '?').trim().charAt(0).toUpperCase() || '?');
        slot.innerHTML =
          '<div class="mpx-avatar">' +
          initial +
          '</div><div class="mpx-pname">' +
          esc(p.name || 'Jugador') +
          (p.uid === me ? ' <em>(tú)</em>' : '') +
          '</div><div class="mpx-prole">' +
          (p.uid === room.host && !arena ? '👑 Anfitrión' : '✅ Listo') +
          '</div>';
        if (p.uid !== me) {
          const rp = document.createElement('button');
          rp.className = 'mpx-report';
          rp.type = 'button';
          rp.title = 'Reportar jugador';
          rp.textContent = '🚩';
          rp.onclick = () => {
            SND.sfx.click();
            reportPlayerUi(p.uid, p.name);
          };
          slot.appendChild(rp);
        }
        if (isHost && !arena && p.uid !== me && room.state === 'waiting') {
          const kick = document.createElement('button');
          kick.className = 'mpx-kick';
          kick.type = 'button';
          kick.title = 'Echar de la sala';
          kick.textContent = '✖';
          kick.onclick = () => {
            SND.sfx.click();
            CLOUD.kickFromRoom(room.code, p.uid);
          };
          slot.appendChild(kick);
        }
      } else {
        slot.innerHTML = '<div class="mpx-avatar">?</div><div class="mpx-pname">Libre</div>';
      }
      grid.appendChild(slot);
    }
    body.appendChild(grid);

    const rules = document.createElement('div');
    rules.className = 'mpx-card';
    rules.innerHTML = '<h4>⚙️ Reglas</h4><div class="mpx-chips">' + mpRuleChips(cfg) + '</div>';
    body.appendChild(rules);

    if (isHost && !arena && room.state === 'waiting' && players.length >= 2) {
      const start = document.createElement('button');
      start.className = 'btn btn-play mpx-cta';
      start.textContent = '▶ EMPEZAR AHORA (' + players.length + ')';
      start.onclick = () => {
        SND.sfx.click();
        start.disabled = true;
        CLOUD.startRoom(room.code).then((ok) => {
          if (!ok) {
            start.disabled = false;
            toast('No se pudo empezar la partida', 'warning');
          }
        });
      };
      body.appendChild(start);
    }
    const leave = document.createElement('button');
    leave.className = 'btn btn-danger';
    leave.textContent = '✖ Salir de la sala';
    leave.onclick = () => {
      SND.sfx.click();
      mpLeaveRoom();
      renderMultiplayer();
    };
    body.appendChild(leave);

    if (room.state === 'playing') {
      setTimeout(() => {
        if (mpRoom && mpRoom.code === room.code) mpLaunch(mpRoom);
      }, 100);
      return;
    }
    mpMultiStop();
    mpMultiPaint(room);
    mpMultiTimer = setInterval(() => mpMultiPaint(room), 250);
  }

  function mpWaitStop() {
    if (mpWaitTimer) {
      clearInterval(mpWaitTimer);
      mpWaitTimer = null;
    }
  }
  // Mientras no entra el rival: cuenta atrás de vida de la sala (mm:ss).
  function mpWaitStart(room) {
    mpWaitStop();
    const paint = () => {
      const num = document.getElementById('mpRingNum');
      const ring = document.getElementById('mpRing');
      const lbl = document.getElementById('mpRingLbl');
      if (!mpRoom || mpRoom.code !== room.code || (mpRoom.guest && mpRoom.guest.uid)) {
        mpWaitStop();
        return;
      }
      const base = Number(mpRoom.updatedAt) || Number(mpRoom.createdAt) || mpNow();
      const left = Math.max(0, MP_ROOM_LIFE_MS - (mpNow() - base));
      const sec = Math.ceil(left / 1000);
      if (num) num.textContent = Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
      if (lbl) lbl.textContent = left > 0 ? 'sala abierta' : 'caducada';
      if (ring) ring.style.setProperty('--p', String(1 - left / MP_ROOM_LIFE_MS));
    };
    paint();
    mpWaitTimer = setInterval(paint, 1000);
  }

  function mpPlayerCard(side, p, me, isHostSide) {
    const present = !!(p && p.uid);
    const name = present ? p.name || 'Jugador' : 'Esperando rival…';
    const initial = present ? esc(String(name).trim().charAt(0).toUpperCase() || '?') : '?';
    return (
      '<div class="mpx-player ' +
      side +
      (present ? ' here' : ' empty') +
      '"><div class="mpx-avatar">' +
      initial +
      '</div><div class="mpx-pname">' +
      esc(name) +
      (present && p.uid === me ? ' <em>(tú)</em>' : '') +
      '</div><div class="mpx-prole">' +
      (isHostSide ? '👑 Anfitrión' : '🎯 Invitado') +
      '</div><div class="mpx-pready">' +
      (present ? '✅ Listo' : '⏳ …') +
      '</div></div>'
    );
  }

  function mpRoomView() {
    const room = mpRoom;
    const body = $('genBody');
    body.innerHTML = '';
    if (!room) {
      renderMultiplayer();
      return;
    }
    if (mpIsMulti(room)) {
      mpMultiRoomView(room);
      return;
    }
    const me = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
    const isHost = !!(room.host && room.host.uid === me);
    const cfg = MP.normalizeConfig(room.config, mpOpts());
    const full = !!(room.guest && room.guest.uid);

    // Código + compartir
    const top = document.createElement('div');
    top.className = 'mpx-codecard';
    top.innerHTML =
      '<div class="mpx-codelbl">CÓDIGO DE LA SALA</div><div class="mp-code" id="mpRoomCode">' +
      esc(room.code) +
      '</div>';
    const acts = document.createElement('div');
    acts.className = 'mpx-row';
    const copy = document.createElement('button');
    copy.className = 'btn btn-small';
    copy.textContent = '📋 Copiar';
    copy.onclick = () => {
      SND.sfx.click();
      copyText(room.code, 'Código copiado: ' + room.code, 'Código de sala: ' + room.code);
    };
    const share = document.createElement('button');
    share.className = 'btn btn-small';
    share.textContent = '📤 Invitar';
    share.onclick = () => mpSharePrompt(room.code);
    const frb = document.createElement('button');
    frb.className = 'btn btn-small';
    frb.textContent = '👥 Amigos';
    frb.onclick = () => {
      SND.sfx.click();
      friendsInvitePicker();
    };
    acts.appendChild(copy);
    acts.appendChild(share);
    acts.appendChild(frb);
    top.appendChild(acts);
    body.appendChild(top);

    // Jugadores + cuenta atrás central
    const vs = document.createElement('div');
    vs.className = 'mpx-vs';
    vs.innerHTML =
      mpPlayerCard('host', room.host, me, true) +
      '<div class="mpx-mid"><div class="mpx-ring" id="mpRing" style="--p:0"><div class="mpx-ring-in"><b id="mpRingNum">' +
      (full ? '…' : '–') +
      '</b><small id="mpRingLbl">' +
      (full ? 'listos' : 'espera') +
      '</small></div></div><div class="mpx-vslbl">VS</div></div>' +
      mpPlayerCard('guest', room.guest, me, false);
    body.appendChild(vs);

    const statusText =
      room.state === 'finished'
        ? 'La carrera ya terminó.'
        : room.state === 'playing'
          ? 'Entrando al mapa…'
          : full
            ? isHost
              ? 'Rival listo. Empieza sola en unos segundos; también puedes empezar ya.'
              : 'Rival listo. La carrera empezará automáticamente.'
            : 'Comparte el código y espera a que entre tu rival.';
    const status = document.createElement('div');
    status.className = 'mpx-status-line';
    status.innerHTML = '<span id="mpCount">' + statusText + '</span>';
    body.appendChild(status);

    const rules = document.createElement('div');
    rules.className = 'mpx-card';
    rules.innerHTML =
      '<h4>⚙️ Reglas de la carrera</h4><div class="mpx-chips">' +
      mpRuleChips(cfg) +
      (SAVE.owns(SAVE.get().mapsOwned, cfg.map) ? '' : '<span class="mpx-chip warn">Mapa del anfitrión</span>') +
      '</div>';
    body.appendChild(rules);

    if (isHost && full && room.state === 'waiting') {
      const start = document.createElement('button');
      start.className = 'btn btn-play mpx-cta';
      start.textContent = '▶ EMPEZAR AHORA';
      start.onclick = () => {
        SND.sfx.click();
        start.disabled = true;
        start.textContent = 'PREPARANDO…';
        mpAutoStarting = true;
        CLOUD.startDuel(room.code).then((ok) => {
          if (!ok) {
            mpAutoStarting = false;
            mpAutoRetryAt = 0;
            start.disabled = false;
            start.textContent = '▶ EMPEZAR AHORA';
            toast('No se pudo empezar la carrera', 'warning');
          }
        });
      };
      body.appendChild(start);
    }

    const leave = document.createElement('button');
    leave.className = 'btn btn-danger';
    leave.textContent = '✖ Salir de la sala';
    leave.onclick = () => {
      SND.sfx.click();
      mpLeaveRoom();
      renderMultiplayer();
    };
    body.appendChild(leave);

    if (room.state === 'playing') {
      setTimeout(() => {
        if (mpRoom && mpRoom.code === room.code) mpLaunch(room);
      }, 100);
    } else if (!full) {
      mpWaitStart(room);
    } else {
      mpAutoStartWatch(room);
    }
  }

  function drawDailyRun() {
    const el = document.getElementById('dailyRunPill');
    if (!el) return;
    if (SAVE.challengePlayedToday()) {
      el.textContent =
        '🌱 Semilla ' + SAVE.seedToday() + ' · Récord: ' + SAVE.get().dailyC.best + ' pts';
      el.classList.add('done');
    } else {
      el.textContent = '🌱 Semilla del día · +hasta 150 🪙';
      el.classList.remove('done');
    }
  }

  function drawHomeTools() {
    const el = document.getElementById('homeTools');
    if (!el) return;
    const it = SAVE.get().items || {};
    const parts = [];
    let warn = 0;
    DAT.TOOLS.forEach((t) => {
      if ((it[t.key] || 0) > 0) {
        const d = SAVE.toolDurInfo(t.key);
        const icon = d.broken ? '🔧' : t.icon;
        if (!d.broken && d.pct <= 25) warn++;
        parts.push(
          icon + ' x' + it[t.key] + (d.broken ? '(rota)' : d.pct <= 25 ? '(' + d.pct + '%)' : ''),
        );
      }
    });
    if (parts.length) {
      el.innerHTML =
        '<span class="ht-label">🎒 Bolsa</span><span class="ht-list">' +
        parts.join(' · ') +
        '</span>' +
        (warn
          ? '<button class="ht-warn" id="htWarn">⚠️ ' + warn + ' al desgaste · revisar</button>'
          : '');
      el.classList.remove('hidden');
      const w = document.getElementById('htWarn');
      if (w)
        w.onclick = () => {
          SND.sfx.click();
          openGeneric('inventory');
        };
    } else {
      el.innerHTML = '';
      el.classList.add('hidden');
    }
  }

  function drawDaily() {
    const el = $('dailyPill');
    if (!el) return;
    const info = SAVE.dailyInfo();
    if (info.ready) {
      el.classList.remove('hidden');
      el.textContent = '🎁 Racha de ' + info.streak + ' día' + (info.streak === 1 ? '' : 's') + ' · día ' + info.day + '/7: +' + info.reward.coins + ' 🪙' + (info.reward.shields ? ' + 🛡️' : '') + (info.graced ? ' (día perdonado)' : '');
    } else {
      el.classList.add('hidden');
    }
  }

  /* ---------- HUD ---------- */
  function setHudVisible(v) {
    $('hud').classList.toggle('hidden', !v);
    const b = $('btnPause');
    const pause = !(window.G && G.canPause && !G.canPause());
    b.textContent = pause ? '❚❚' : '✕';
    b.setAttribute('aria-label', pause ? 'Pausa' : 'Salir de la partida');
  }
  // Multijugador: no hay pausa. Se puede abandonar, pero el juego sigue
  // corriendo mientras se decide.
  function askLeaveMatch() {
    confirm('¿Salir de la partida?', 'En multijugador no hay pausa: el juego sigue. Si sales, abandonas la partida.', [
      { label: 'Seguir jugando', style: 'btn-play', cb: () => {} },
      {
        label: 'Salir',
        style: 'btn-danger',
        cb: () => {
          if (G.isPlay() && !G.canPause()) G.goMenu();
        },
      },
    ]);
  }
  function showStartHint(v) {
    $('start-hint').classList.toggle('hidden', !v);
  }

  /* Barra de herramientas manuales en vuelo (un botón por herramienta armada).
   Solo se reconstruye cuando cambia la lista o su cantidad (no en cada frame). */
  function refreshHudTools() {
    const bar = document.getElementById('hudTools');
    if (!bar) return;
    const list = G && G.manualToolList ? G.manualToolList() : [];
    if (G && G.isPlay() && list.length) {
      const sig = list
        .map((t) => {
          const d = SAVE.toolDurInfo(t.key);
          return t.key + ':' + SAVE.itemCount(t.key) + ':' + d.pct + ':' + (d.broken ? 1 : 0);
        })
        .join('|');
      bar.classList.remove('hidden');
      if (bar._sig === sig) return;
      bar._sig = sig;
      bar.innerHTML = '';
      list.forEach((t) => {
        const d = SAVE.toolDurInfo(t.key);
        const b = document.createElement('button');
        b.className =
          'hud-btn hud-tb' + (d.broken ? ' broken' : '') + (d.pct <= 25 && !d.broken ? ' low' : '');
        b.setAttribute('aria-label', t.name + ' · durabilidad ' + d.pct + '%');
        b.innerHTML =
          t.icon +
          '<span class="t-cnt">' +
          SAVE.itemCount(t.key) +
          '</span>' +
          '<span class="t-dur"><i style="width:' +
          d.pct +
          '%"></i></span>';
        b.onclick = () => {
          SND.sfx.click();
          G.useBagTool(t.key);
        };
        bar.appendChild(b);
      });
    } else {
      bar._sig = '';
      bar.classList.add('hidden');
    }
  }

  /* Cronómetros de habilidades: una ficha por efecto activo, sin duplicados.
   Solo se reconstruye el DOM cuando cambia la lista; el texto/anchura solo
   cuando cambia el valor mostrado (una décima de segundo). */
  let effSig = '';
  function updateEffectTimers(timers) {
    const bar = document.getElementById('hudEffects');
    if (!bar) return;
    const list = Array.isArray(timers) ? timers : [];
    if (!list.length) {
      if (effSig !== '') {
        bar.innerHTML = '';
        bar.classList.add('hidden');
        effSig = '';
      }
      return;
    }
    bar.classList.remove('hidden');
    const sig = list.map((e) => e.key).join('|');
    if (sig !== effSig) {
      bar.innerHTML = '';
      list.forEach((e) => {
        const chip = document.createElement('div');
        chip.className = 'eff-chip';
        chip.dataset.key = e.key;
        chip.title = e.label;
        chip.innerHTML =
          '<span class="eff-ico">' +
          e.icon +
          '</span>' +
          '<span class="eff-time">0s</span>' +
          '<span class="eff-bar"><i></i></span>';
        bar.appendChild(chip);
      });
      effSig = sig;
    }
    const chips = bar.children;
    for (let i = 0; i < chips.length; i++) {
      const chip = chips[i];
      const e = list[i];
      if (!e) continue;
      const left = Math.max(0, e.left);
      const shown = Math.ceil(left) + 's';
      if (chip._shown !== shown) {
        const tm = chip.querySelector('.eff-time');
        if (tm) tm.textContent = shown;
        chip._shown = shown;
      }
      const pct = Math.round(Math.max(0, Math.min(1, e.pct)) * 100);
      if (chip._pct !== pct) {
        const fill = chip.querySelector('.eff-bar i');
        if (fill) fill.style.width = pct + '%';
        chip._pct = pct;
      }
      const state = left <= 2 ? 'expiring' : 'active';
      if (chip._state !== state) {
        chip.classList.toggle('expiring', state === 'expiring');
        chip.classList.toggle('active', state === 'active');
        chip._state = state;
      }
    }
  }

  /* ---------- Cuenta atrás al reanudar ---------- */
  function setResumeCountdown(n) {
    const el = document.getElementById('resumeCountdown');
    if (!el) return;
    const num = Math.max(0, Math.floor(n) || 0);
    if (num <= 0) {
      if (el._n !== 0) {
        el.classList.add('hidden');
        el._n = 0;
      }
      return;
    }
    if (el._n === num && !el.classList.contains('hidden')) return;
    el.classList.remove('hidden');
    const span = document.getElementById('resumeCountNum');
    if (span) span.textContent = num;
    el._n = num;
    // Reinicia la animación solo cuando cambia el número (3 → 2 → 1).
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  /* ---------- Pausa ---------- */
  function setPaused(p) {
    $('screen-pause').classList.toggle('hidden', !p);
    showStartHint(p ? false : !!(G.waitingFly && G.waitingFly()));
    if (p) {
      const ps = $('pauseStats');
      if (ps) ps.textContent = '🪙 ' + G.getScore() + ' pts · ' + G.getDist() + ' m';
    }
  }

  /* ---------- Game over ---------- */
  function showGameOver(score, best, coinsGot, pipesPassed, dist, isRecord, ach, levelUps) {
    $('overScore').textContent = score;
    $('overBest').textContent = best;
    $('overCoins').textContent = coinsGot;
    $('overDist').textContent = dist + ' m';
    const msgEl = document.getElementById('overMsg');
    const titleEl = $('screen-over').querySelector('h2');
    titleEl.textContent = 'GAME OVER';
    if (score >= 50) msgEl.textContent = '¡Leyenda del cielo! 🌟';
    else if (score >= 30) msgEl.textContent = '¡Vuelo dominado! 🏆';
    else if (score >= 15) msgEl.textContent = '¡Buen vuelo! 👏';
    else if (score >= 5) msgEl.textContent = '¡Buen comienzo! 🌱';
    else msgEl.textContent = '¡Sigue practicando! 💪';
    const medal = document.getElementById('overMedal');
    if (isRecord) {
      medal.textContent = '👑';
      SND.sfx.medal();
    } else if (score >= 50) medal.textContent = '🥇';
    else if (score >= 30) medal.textContent = '🥈';
    else if (score >= 15) medal.textContent = '🥉';
    else medal.textContent = '';
    const lu = document.getElementById('overLevelup');
    lu.classList.toggle('hidden', !(levelUps > 0));
    $('screen-over').classList.remove('hidden');
    if (isRecord) celebrate('¡NUEVO RÉCORD!', '👑', true);
    else if (levelUps > 0) celebrate('¡Subiste de nivel!', '⚡', false);
    ach.forEach((a) => popAch(a));
  }

  /* Pantalla de victoria genérica (Duelo) */
  function showModeClear(o) {
    buildClear(o);
  }

  /* ---------- Revancha del multijugador ---------- */
  let clearRematch = null; // { code, cfg, rival, rivalUid, incoming }
  let clearMulti = null; // { kind } tras una sala de 4 / Arena
  let rematchUnsub = null;
  let rematchTimer = null;
  function rematchStop() {
    if (rematchUnsub) {
      try {
        rematchUnsub();
      } catch (e) {}
      rematchUnsub = null;
    }
    if (rematchTimer) {
      clearTimeout(rematchTimer);
      rematchTimer = null;
    }
  }
  function rematchPending() {
    return !!clearRematch || !!clearMulti;
  }
  function rematchLabel() {
    const next = document.getElementById('btnNextLevel');
    if (!next || !clearRematch) return;
    next.textContent = clearRematch.incoming ? '✅ ACEPTAR REVANCHA' : '🔁 REVANCHA';
  }
  function rematchWatchStart() {
    rematchStop();
    if (!clearRematch || !window.CLOUD || !CLOUD.watchRematch) return;
    const me = CLOUD.session ? CLOUD.session().uid || '' : '';
    rematchUnsub = CLOUD.watchRematch(clearRematch.code, (room) => {
      if (!clearRematch) return;
      const wasIncoming = clearRematch.incoming;
      // El rival ya creó la sala de revancha y espera: aviso y botón de aceptar.
      clearRematch.incoming = !!(
        room &&
        room.state === 'waiting' &&
        room.host &&
        room.host.uid !== me &&
        !(room.guest && room.guest.uid)
      );
      rematchLabel();
      if (clearRematch.incoming && !wasIncoming) {
        SND.sfx.level();
        toast('🔁 ' + (clearRematch.rival || 'Tu rival') + ' quiere la revancha', 'good');
      }
    });
    // No se queda escuchando para siempre si nadie la pide.
    rematchTimer = setTimeout(rematchStop, 10 * 60 * 1000);
  }
  function rematchGo() {
    if (clearMulti && !clearRematch) {
      const kind = clearMulti.kind;
      clearMulti = null;
      G.goMenu();
      setTimeout(() => {
        mpTab = kind === 'arena' ? 'arena' : 'create';
        openMultiplayer();
        if (kind === 'arena') {
          const go = document.querySelector('.mpx-arena .mpx-cta');
          mpArenaGo(go);
        }
      }, 60);
      return;
    }
    const r = clearRematch;
    const btn = document.getElementById('btnNextLevel');
    if (!r || !window.CLOUD || !CLOUD.rematchDuel) return;
    if (btn && btn.disabled) return;
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ PREPARANDO…';
    }
    CLOUD.rematchDuel(r.code, r.cfg)
      .then((room) => {
        if (btn) btn.disabled = false;
        if (!room) {
          rematchLabel();
          toast('No se pudo preparar la revancha', 'warning');
          return;
        }
        rematchStop();
        SND.sfx.level();
        // Se queda en la pantalla de resultados y entra directo al mapa en
        // cuanto los dos estén en la sala nueva (sin pasar por el menú de salas).
        mpRematchAuto = true;
        mpRematchStarting = false;
        mpRoom = room;
        mpWatch();
        const me = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
        const iAmHost = !!(room.host && room.host.uid === me);
        rematchWaitShow(
          iAmHost && !(room.guest && room.guest.uid)
            ? '⏳ Esperando a que ' + (r.rival || 'tu rival') + ' acepte la revancha…'
            : 'Entrando a la revancha…',
        );
        mpHandleRoom(room);
      })
      .catch((err) => {
        if (btn) btn.disabled = false;
        rematchLabel();
        toast('⚠️ ' + ((err && err.message) || 'No se pudo preparar la revancha'), 'warning');
      });
  }

  /* Panel de espera de la revancha (encima de los resultados). */
  function rematchWaitShow(text) {
    let el = document.getElementById('rematchWait');
    if (!el) {
      el = document.createElement('div');
      el.id = 'rematchWait';
      el.className = 'mpx-wait';
      el.innerHTML =
        '<div class="mpx-wait-card"><div class="mpx-spin"></div><div class="mpx-wait-txt" id="rematchWaitTxt"></div>' +
        '<button class="btn btn-danger" id="rematchWaitCancel" type="button">Cancelar</button></div>';
      document.body.appendChild(el);
      document.getElementById('rematchWaitCancel').onclick = () => {
        SND.sfx.click();
        mpLeaveRoom();
        rematchWaitHide();
        if (clearRematch) {
          rematchLabel();
          rematchWatchStart();
        }
      };
    }
    rematchWaitText(text);
  }
  function rematchWaitText(text) {
    const t = document.getElementById('rematchWaitTxt');
    if (t) t.textContent = text;
  }
  function rematchWaitHide() {
    const el = document.getElementById('rematchWait');
    if (el) el.remove();
  }

  function buildClear(o) {
    rematchStop();
    clearRematch = o.rematch ? Object.assign({ incoming: false }, o.rematch) : null;
    clearMulti = o.multi || null;
    if (clearRematch) rematchWatchStart();
    let boardEl = document.getElementById('clearBoard');
    if (boardEl) boardEl.remove();
    if (o.board && o.board.length) {
      boardEl = document.createElement('div');
      boardEl.id = 'clearBoard';
      boardEl.className = 'clear-board';
      o.board.forEach((r) => {
        const row = document.createElement('div');
        row.className = 'cb-row' + (r.me ? ' me' : '') + (r.alive === false ? ' dead' : '');
        row.innerHTML =
          '<span class="cb-rank">' +
          (r.medal || '#' + r.rank) +
          '</span><span class="cb-name">' +
          esc(r.name) +
          (r.me ? ' <em>(tú)</em>' : '') +
          '</span><span class="cb-det">' +
          esc(r.detail) +
          '</span>';
        boardEl.appendChild(row);
      });
      const stars = document.getElementById('clearStars');
      if (stars && stars.parentNode) stars.parentNode.insertBefore(boardEl, stars.nextSibling);
    }
    $('clearTitle').textContent = o.title;
    $('clearStars').textContent = o.stars;
    const lvL = document.getElementById('clearLbl');
    const tgL = document.getElementById('clearTgtLbl');
    if (lvL) lvL.textContent = o.lvLbl;
    if (tgL) tgL.textContent = o.tgtLbl;
    $('clearLevel').textContent = o.lv;
    $('clearTarget').textContent = o.tgt;
    $('clearReward').textContent = '+' + o.reward + ' 🪙';
    $('clearXp').textContent = '+' + o.xp + ' XP';
    const lu = document.getElementById('clearLevelup');
    lu.classList.toggle('hidden', !(o.lvUps > 0));
    const next = $('btnNextLevel');
    next.disabled = false;
    next.textContent = o.btn || '🔄 VOLVER A VOLAR';
    SND.sfx.achieve();
    hideAllScreens();
    $('screen-cleared').classList.remove('hidden');
    (o.ach || []).forEach((a) => popAch(a));
  }

  /* ---------- Popup de logros: encima de todo, uno a uno ---------- */
  const achQueue = [];
  let achBusy = false;

  function popAch(ach) {
    achQueue.push(ach);
    if (!achBusy) nextAch();
  }

  function nextAch() {
    if (!achQueue.length) {
      achBusy = false;
      return;
    }
    achBusy = true;
    if (inFlight()) {
      setTimeout(nextAch, 1000);
      return;
    }
    const a = achQueue.shift();
    const el = $('achPopup');
    const nm = el.querySelector('.ach-name');
    const sb = el.querySelector('.ach-sub');
    if (nm) nm.textContent = a.name;
    if (sb) sb.textContent = (a.desc ? a.desc + ' · ' : '') + '+' + a.reward + ' 🪙';
    SND.sfx.achieve();
    el.classList.remove('hidden');
    el.classList.remove('pop-in');
    void el.offsetWidth;
    el.classList.add('pop-in');
    setTimeout(() => {
      el.classList.add('hidden');
      setTimeout(nextAch, 300);
    }, 2800);
  }

  /* ---------- Toast ---------- */
  const MAX_TOASTS = 3; // máx. visibles para no llenar la pantalla
  // En pleno vuelo no se tapa la pantalla: los avisos de progreso (álbum,
  // novedades, logros…) esperan a la pausa o al final de la partida. Solo
  // salen al momento las advertencias y lo que se pide con `live`.
  const heldToasts = [];
  let heldAlbum = 0;
  let heldTimer = 0;
  function inFlight() {
    return !!(window.G && G.isPlay && G.isPlay() && !G.isPaused());
  }
  function holdToast(msg, type) {
    if (!heldToasts.some((h) => h.msg === msg)) heldToasts.push({ msg: msg, type: type });
    if (heldToasts.length > MAX_TOASTS) heldToasts.shift();
    waitLanding();
  }
  function waitLanding() {
    if (!heldTimer) heldTimer = setInterval(releaseToasts, 600);
  }
  function releaseToasts() {
    if (inFlight()) return;
    clearInterval(heldTimer);
    heldTimer = 0;
    if (heldAlbum > 1) {
      heldToasts.push({ msg: '📖 Álbum: ' + heldAlbum + ' hallazgos nuevos', type: 'good' });
    } else if (heldAlbum === 1) {
      heldToasts.push({ msg: '📖 Álbum: 1 hallazgo nuevo', type: 'good' });
    }
    heldAlbum = 0;
    heldToasts.splice(0).slice(-MAX_TOASTS).forEach((h) => toast(h.msg, h.type));
  }

  function toast(msg, type, live) {
    if (!live && type !== 'warning' && inFlight()) {
      holdToast(msg, type);
      return;
    }
    // Notificaciones desactivadas: se silencian los avisos informativos,
    // pero nunca los errores/avisos críticos (good/warning/'').
    try {
      if (window.SAVE && SAVE.get && SAVE.get().set.notif === false && (!type || type === 'info'))
        return;
    } catch (e) {}
    const wrap = $('toastWrap');
    // quitar los más antiguos sobrantes de golpe (sin acumular cosas viejas)
    while (wrap.childElementCount >= MAX_TOASTS) {
      const old = wrap.firstElementChild;
      if (old) old.remove();
    }
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .4s, transform .4s';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-14px)';
      setTimeout(() => el.remove(), 400);
    }, 2400);
  }

  /* ---------- Modal ---------- */
  function confirmAction(title, text, cb) {
    confirm(title, text, [
      { label: 'Cancelar', cb: () => {} },
      { label: 'Confirmar', style: 'btn-play', cb: cb },
    ]);
  }
  function confirmIfNeeded(title, text, cb) {
    if (SAVE.get().set.confirmBuy === true) confirmAction(title, text, cb);
    else cb();
  }

  /* Reportar a un jugador (trampas, insultos, abandono, otro) */
  function reportPlayerUi(uid, name) {
    if (!uid || !window.CLOUD || !CLOUD.reportPlayer) return;
    const send = (reason) => () =>
      CLOUD.reportPlayer(uid, name, reason, '')
        .then(() => toast('🚩 Reporte enviado. ¡Gracias por cuidar la comunidad!', 'good'))
        .catch((e) => toast('⚠️ ' + ((e && e.message) || 'No se pudo enviar el reporte'), 'warning'));
    confirm('🚩 Reportar a ' + (name || 'jugador'), '¿Qué pasó? El equipo lo revisará.', [
      { label: '🎮 Trampas', cb: send('trampas') },
      { label: '🤬 Insultos', cb: send('insultos') },
      { label: '🚪 Abandona partidas', cb: send('abandona') },
      { label: '❓ Otro motivo', cb: send('otro') },
      { label: 'Cancelar', cb: () => {} },
    ]);
  }

  function confirm(title, text, actions) {
    $('modalTitle').textContent = title;
    $('modalText').textContent = text;
    const box = $('modalActions');
    box.innerHTML = '';
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.style || '');
      b.textContent = a.label;
      b.onclick = () => {
        $('modal').classList.add('hidden');
        if (a.cb) a.cb();
      };
      box.appendChild(b);
    });
    $('modal').classList.remove('hidden');
  }

  /* Elección entre el progreso local y el de la cuenta al iniciar sesión. */
  function accountChoice(detail) {
    const d = detail || {};
    const fmt = (s) => {
      const x = s || {};
      return (
        'Nivel ' +
        (x.level || 1) +
        ' · ' +
        (x.flights || 0) +
        ' vuelos · récord ' +
        (x.best || 0) +
        ' · ' +
        (x.coins || 0) +
        ' 🪙'
      );
    };
    confirm(
      '☁️ Elige tu progreso',
      'En este dispositivo:\n' +
        fmt(d.local) +
        '\n\nEn tu cuenta:\n' +
        fmt(d.cloud) +
        '\n\nEl progreso que no elijas se perderá. Esta decisión no se puede deshacer.',
      [
        {
          label: '☁️ El de mi cuenta',
          style: 'btn-play',
          cb: () => {
            CLOUD.resolveLogin('cloud')
              .then((r) => {
                if (r && !r.ok) toast('❌ ' + r.msg, 'warning');
              })
              .catch(() => toast('❌ No se pudo cargar el progreso de la cuenta.', 'warning'));
          },
        },
        {
          label: '📱 El de este dispositivo',
          cb: () => {
            CLOUD.resolveLogin('local')
              .then((r) => {
                if (r && !r.ok) toast('❌ ' + r.msg, 'warning');
              })
              .catch(() => toast('❌ No se pudo subir el progreso.', 'warning'));
          },
        },
      ],
    );
  }

  /* ---------- Navegación genérica ---------- */
  // Pestaña abierta en cada panel (tienda, nido, inventario): permite volver a
  // dibujarlo sin sacar al jugador de la sección en la que está.
  const panelTab = {};

  // Redibuja (parte de) el panel abierto conservando el desplazamiento y el
  // texto del buscador.
  function keepPlace(draw) {
    const body = $('genBody');
    const top = body.scrollTop;
    draw();
    const inp = $('genSearch');
    const meta = PANEL_META[currentGeneric];
    if (inp && inp.value && meta && meta.search) applyPanelFilter(inp.value, meta.search);
    body.scrollTop = top;
  }

  // Actualiza el panel abierto con datos nuevos del servidor, en su sitio.
  let refreshRetry = 0;
  function refreshOpenPanel() {
    const kind = currentGeneric;
    if (!kind) return;
    const el = document.activeElement;
    const typing = el && $('genBody').contains(el) && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
    if (typing) {
      // Se está escribiendo: se espera para no borrar el texto.
      clearTimeout(refreshRetry);
      refreshRetry = setTimeout(refreshOpenPanel, 3000);
      return;
    }
    const old = $('genSearch');
    const query = old ? old.value : '';
    const focused = !!old && el === old;
    keepPlace(() => {
      openGeneric(kind, panelTab[kind]);
      const inp = $('genSearch');
      if (inp && query) inp.value = query;
      if (inp && focused) inp.focus({ preventScroll: true });
    });
  }

  function openGeneric(kind, tab) {
    // Secciones retiradas del juego: Estadísticas, Progreso y "con metas".
    // El multijugador ("pvp") se reactivó en v3.17.1.
    if (kind === 'stats' || kind === 'progress' || kind === 'goal') {
      toast('Esa sección ya no está disponible', 'info');
      return;
    }
    {
      const ru = effectiveUi();
      if (ru.sectionsOff && ru.sectionsOff[kind]) {
        toast('🛠️ ' + (ru.sectionsMsg || 'Esta sección está en mantenimiento. Vuelve en un rato.'), 'info');
        return;
      }
    }
    tourStop();
    if (currentGeneric === 'records') {
      const oldCloud = $('genBody').querySelector('.lb-cloud');
      if (oldCloud && oldCloud.__stopCloud) oldCloud.__stopCloud();
    }
    if (kind !== 'clan' && clanUn) {
      try {
        clanUn();
      } catch (e) {}
      clanUn = null;
    }
    currentGeneric = kind;
    // La elección de modo queda por encima (z-index 55 frente a 50): si no se
    // cierra, tapa la pantalla recién abierta y el botón parece no hacer nada.
    modePickOpen = false;
    $('screen-modepick').classList.add('hidden');
    $('screen-generic').classList.remove('hidden');
    $('screen-generic').classList.toggle('is-shop', kind === 'shop');
    $('screen-generic').classList.toggle('is-pass', kind === 'pass');
    $('screen-generic').setAttribute('data-panel', kind);
    // Que el admin pueda cambiar precios/objetos y se note al instante al
    // abrir la tienda, sin esperar al refresco periódico de fondo.
    if (kind === 'shop' || kind === 'maps')
      window.dispatchEvent(new CustomEvent('piovuelo:openstore'));
    $('genBody').innerHTML = '';
    const titles = {
      shop: 'TIENDA',
      maps: 'MAPAS',
      settings: 'AJUSTES',
      ach: 'LOGROS',
      missions: 'MISIONES',
      pass: 'PASE DE VUELO',
      home: 'HOGAR',
      records: 'RÉCORDS',
      profile: 'PERFIL',
      inventory: 'INVENTARIO',
      help: 'AYUDA',
      events: 'EVENTOS',
      tour: 'TORNEOS',
      news: 'NOVEDADES',
      pvp: 'MULTIJUGADOR',
      friends: 'AMIGOS',
      clan: 'CLAN',
      album: 'ÁLBUM',
      support: 'SOPORTE',
    };
    $('genTitle').textContent = titles[kind] || '';
    $('genCoins').textContent = SAVE.get().coins;
    switch (kind) {
      case 'shop':
        renderShop(tab);
        break;
      case 'maps':
        renderMaps();
        break;
      case 'settings':
        renderSettings();
        break;
      case 'missions':
        renderMissions();
        break;
      case 'pass':
        renderPass();
        break;
      case 'home':
        renderHome(tab);
        break;
      case 'records':
        renderRecords();
        break;
      case 'profile':
        renderProfile();
        break;
      case 'inventory':
        renderInventory(tab);
        break;
      case 'help':
        renderHelp();
        break;
      case 'events':
        renderEvents();
        break;
      case 'tour':
        renderTours();
        break;
      case 'news':
        renderNews();
        break;
      case 'pvp':
        renderMultiplayer();
        break;
      case 'friends':
        renderFriends();
        break;
      case 'clan':
        renderClan();
        break;
      case 'album':
        renderAlbum();
        break;
      case 'support':
        renderSupport();
        break;
      default:
        break;
    }
    $('genBody').scrollTop = 0;
    decoratePanel(kind);
  }


  /* ---------- Cabecera moderna + buscador de los paneles (v3.22) ---------- */
  const PANEL_META = {
    shop: { ico: '🛒', t: 'Tienda', search: '.item, .shop-sec' },
    maps: { ico: '🗺️', t: 'Mapas', search: '.item' },
    settings: { ico: '⚙️', t: 'Ajustes', search: '.set-row, .set-group' },
    missions: { ico: '📋', t: 'Misiones' },
    pass: { ico: '🎫', t: 'Pase de vuelo' },
    home: { ico: '🪺', t: 'Nido' },
    records: { ico: '🏆', t: 'Récords' },
    profile: { ico: '👤', t: 'Perfil' },
    inventory: { ico: '🎒', t: 'Inventario', search: '.inv-card' },
    help: { ico: '❓', t: 'Ayuda', search: '.help-sec' },
    events: { ico: '🎉', t: 'Eventos' },
    tour: { ico: '🏆', t: 'Torneos' },
    news: { ico: '🔔', t: 'Novedades', search: '.news-card' },
    friends: { ico: '👥', t: 'Amigos' },
    clan: { ico: '🛡️', t: 'Clan' },
    album: { ico: '📖', t: 'Álbum', search: '.album-item' },
    support: { ico: '💬', t: 'Soporte' },
  };
  let panelObs = null;
  function panelSummary(kind) {
    const s = SAVE.get();
    const chips = [];
    let sub = '';
    try {
      if (kind === 'shop') {
        sub = 'Aves, sombreros, estelas y herramientas para volar con estilo.';
        chips.push(['🐤', s.skinsOwned.length + ' aves'], ['🎩', s.hatsOwned.length + ' sombreros'], ['💫', s.fxOwned.length + ' estelas']);
      } else if (kind === 'maps') {
        sub = 'Elige dónde volar: cada mapa tiene su propio estilo.';
        chips.push(['🗺️', (s.mapsOwned || []).length + ' desbloqueados']);
      } else if (kind === 'settings') {
        sub = 'Sonido, gráficos, controles y cuenta.';
        chips.push(['🎚️', 'Calidad: ' + (s.set && s.set.gfx === 'low' ? 'baja' : s.set && s.set.gfx === 'medium' ? 'media' : 'alta')]);
      } else if (kind === 'missions') {
        const all = DAT.MISSIONS.filter((m) => !m.adminDisabled);
        let ready = 0,
          doneN = 0;
        all.forEach((m) => {
          if (SAVE.missionDoneToday(m)) doneN++;
          else if (SAVE.missionProgress(m) >= m.target) ready++;
        });
        sub = 'Completa objetivos y reclama monedas, piezas y más.';
        chips.push(['✅', doneN + '/' + all.length + ' reclamadas'], ['🎁', ready + ' listas']);
      } else if (kind === 'pass') {
        sub = 'Sube de nivel jugando y desbloquea recompensas de temporada.';
      } else if (kind === 'home') {
        const ni = DAT.nestInfo(s.stats.coinsGot || 0);
        sub = 'Tu hogar crece con cada moneda que recoges en vuelo.';
        chips.push(['🏠', ni.name], ['🧩', ni.objCount + ' objetos'], ['📈', ni.pct + '%']);
      } else if (kind === 'records') {
        sub = 'Tus mejores marcas y el ranking mundial.';
        chips.push(['🏆', 'Récord ' + ((s.stats && s.stats.best) || 0)], ['🛫', ((s.stats && s.stats.flights) || 0) + ' vuelos']);
      } else if (kind === 'profile') {
        sub = 'Tu nombre, estadísticas y cuenta en la nube.';
        chips.push(['🙂', SAVE.getProfile().name || 'Jugador']);
      } else if (kind === 'inventory') {
        sub = 'Tus herramientas, escudos y piezas listas para usar.';
        chips.push(['🛡️', SAVE.shieldCount() + ' escudos'], ['🔩', (s.parts || 0) + ' piezas']);
      } else if (kind === 'help') {
        sub = 'Guía rápida: controles, modos y trucos.';
      } else if (kind === 'events') {
        sub = 'Eventos con premios por tiempo limitado.';
      } else if (kind === 'tour') {
        sub = 'Compite en el mismo recorrido que todos y gana premios por puesto.';
      } else if (kind === 'friends') {
        sub = 'Agrega amigos con su código e invítalos directo a tus salas.';
        chips.push(['🟢', friendsData.friends.filter((f) => f.online).length + ' conectados'], ['👥', friendsData.friends.length + ' amigos']);
      } else if (kind === 'news') {
        sub = 'Lo último del juego: actualizaciones, avisos y eventos.';
      }
    } catch (e) {}
    return { sub: sub, chips: chips };
  }
  function applyPanelFilter(q, sel) {
    const body = $('genBody');
    if (!body) return;
    const needle = (q || '').trim().toLowerCase();
    body.querySelectorAll(sel).forEach((el) => {
      if (el.classList.contains('shop-sec') || el.classList.contains('set-group')) return;
      const hit = !needle || el.textContent.toLowerCase().indexOf(needle) !== -1;
      el.style.display = hit ? '' : 'none';
    });
  }
  function decoratePanel(kind) {
    const hero = $('genHero');
    if (!hero) return;
    if (panelObs) {
      panelObs.disconnect();
      panelObs = null;
    }
    const meta = PANEL_META[kind];
    if (!meta) {
      hero.classList.add('hidden');
      hero.innerHTML = '';
      return;
    }
    const sm = panelSummary(kind);
    hero.classList.remove('hidden');
    hero.innerHTML =
      '<div class="gh-main"><div class="gh-ico">' +
      meta.ico +
      '</div><div class="gh-txt"><b>' +
      meta.t +
      '</b><span>' +
      sm.sub +
      '</span></div></div>' +
      (sm.chips.length
        ? '<div class="gh-chips">' +
          sm.chips.map((c) => '<i><em>' + c[0] + '</em>' + c[1] + '</i>').join('') +
          '</div>'
        : '') +
      (meta.search
        ? '<label class="gh-search"><span>🔍</span><input type="search" id="genSearch" placeholder="Buscar en ' +
          meta.t.toLowerCase() +
          '…" autocomplete="off" /></label>'
        : '');
    const ru = effectiveUi();
    if (ru.panelNotes && ru.panelNotes[kind]) {
      const n = document.createElement('div');
      n.className = 'gh-note';
      n.textContent = '📣 ' + ru.panelNotes[kind];
      hero.appendChild(n);
    }
    const inp = $('genSearch');
    if (inp) {
      const run = () => applyPanelFilter(inp.value, meta.search);
      inp.addEventListener('input', run);
      // al cambiar de pestaña el contenido se vuelve a dibujar: se reaplica el filtro
      panelObs = new MutationObserver(() => {
        if (inp.value) run();
      });
      panelObs.observe($('genBody'), { childList: true });
    }
  }

  function closeGeneric() {
    const inGame = G.getState() === 'play';
    tourStop();
    if (currentGeneric === 'records') {
      const oldCloud = $('genBody').querySelector('.lb-cloud');
      if (oldCloud && oldCloud.__stopCloud) oldCloud.__stopCloud();
    }
    if (currentGeneric === 'pvp') mpLeaveRoom();
    currentGeneric = null;
    hideAllScreens();
    if (inGame) {
      // Se entró a ajustes desde la pausa: el juego queda donde estaba, sin reiniciarse
      if (G.isPaused()) $('screen-pause').classList.remove('hidden');
    } else {
      showHome();
    }
  }

  /* ---------- TIENDA ---------- */
  function nextWeekPreview() {
    const wk = DAT.curWeek() + 1;
    const acc = [];
    DAT.SKINS.forEach((o) => {
      if (o.week === wk) acc.push({ i: '🐤', n: o.name });
    });
    DAT.HATS.forEach((o) => {
      if (o.week === wk) acc.push({ i: '👒', n: o.name });
    });
    DAT.EFFECTS.forEach((o) => {
      if (o.week === wk) acc.push({ i: '✨', n: o.name });
    });
    DAT.TOOLS.forEach((o) => {
      if (o.week === wk) acc.push({ i: o.icon, n: o.name });
    });
    DAT.MAPS.forEach((o) => {
      if (o.week === wk) acc.push({ i: o.icon, n: o.name });
    });
    if (!acc.length) return null;
    return '📅 Próxima semana (Semana ' + wk + '): ' + acc.map((x) => x.i + ' ' + x.n).join(' · ');
  }

  function renderShop(initialCat) {
    const body = $('genBody');
    if (remoteConfig && (remoteConfig.maintenance || remoteConfig.maintenanceShop)) {
      const note = document.createElement('div');
      note.className = 'panel-note';
      note.style.borderLeft = '4px solid #f59e0b';
      note.textContent =
        '🛒 ' +
        (remoteConfig.maintenanceMsg ||
          'La tienda está en mantenimiento. No se puede comprar ahora.');
      body.appendChild(note);
    }
    const tabs = document.createElement('div');
    tabs.className = 'tabs shop-tabs';
    const cats = [
      ['skins', '🐤', 'Aves'],
      ['hats', '🎩', 'Sombreros'],
      ['fx', '💫', 'Estelas'],
      ['tools', '🎒', 'Herramientas'],
      ['box', '🥚', 'Cajas'],
    ];
    let activeCat = initialCat && cats.some((c) => c[0] === initialCat) ? initialCat : 'skins';
    panelTab.shop = activeCat;
    const tabEls = [];
    cats.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'tab' + (c[0] === activeCat ? ' active' : '');
      const ownedCount =
        c[0] === 'skins'
          ? SAVE.get().skinsOwned.length
          : c[0] === 'hats'
            ? SAVE.get().hatsOwned.length
            : c[0] === 'fx'
              ? SAVE.get().fxOwned.length
              : c[0] === 'box'
                ? SAVE.get().stats.boxesBought || 0
                : itemTotal();
      b.innerHTML =
        '<span class="tab-ico">' +
        c[1] +
        '</span><span class="tab-t">' +
        c[2] +
        '</span><span class="tab-cnt">' +
        ownedCount +
        '</span>';
      b.dataset.cat = c[0];
      b.onclick = () => {
        activeCat = panelTab.shop = c[0];
        tabEls.forEach((x) => x.classList.toggle('active', x === b));
        drawShopPrev(activeCat, equippedFor(activeCat));
        drawShopItems(activeCat);
        $('genBody').scrollTop = 0;
        SND.sfx.click();
      };
      tabEls.push(b);
      tabs.appendChild(b);
    });
    body.appendChild(tabs);

    // Mi equipo: acceso rápido a lo equipado (avisar ya / cambiarlo)
    const s = SAVE.get();
    const load = document.createElement('div');
    load.className = 'shop-load';
    const mkChip = (cat, ico, name) => {
      const c = document.createElement('button');
      c.className = 'sl-chip';
      c.innerHTML = '<span class="sl-ico">' + ico + '</span><span class="sl-name"></span>';
      c.dataset.cat = cat;
      c.onclick = () => {
        activeCat = panelTab.shop = cat;
        tabEls.forEach((x) => x.classList.toggle('active', x.dataset.cat === cat));
        drawShopPrev(activeCat, equippedFor(activeCat));
        drawShopItems(activeCat);
        $('genBody').scrollTop = 0;
        SND.sfx.click();
      };
      c.querySelector('.sl-name').textContent = name;
      load.appendChild(c);
      return c;
    };
    mkChip('skins', '🐤', DAT.getSkin(s.skin).name);
    mkChip('hats', '🎩', s.hat ? DAT.getHat(s.hat).name : 'Sin sombrero');
    mkChip('fx', '💫', DAT.getFx(s.fx).name);
    body.appendChild(load);

    const info = document.createElement('div');
    info.className = 'panel-note week-note';
    info.textContent =
      nextWeekPreview() ||
      '📅 Hoy es la Semana ' + DAT.curWeek() + ' · cada semana se habilitan 2 ítems nuevos.';
    body.appendChild(info);
    body.appendChild(buildDealsBar());

    const panel = document.createElement('div');
    panel.className = 'shop-prev';
    panel.innerHTML =
      '<canvas id="shopPrevCv" width="150" height="112"></canvas>' +
      '<div class="shop-prev-i"><div id="shopPrevName" class="shop-prev-name"></div>' +
      '<div id="shopPrevSub" class="shop-prev-sub"></div></div>';
    body.appendChild(panel);
    drawShopPrev(activeCat, equippedFor(activeCat));

    const grid = document.createElement('div');
    grid.className = 'items';
    grid.id = 'shopGrid';
    body.appendChild(grid);
    drawShopItems(activeCat);
  }

  // ítem equipado para previsualizar al cambiar de pestaña
  function equippedFor(cat) {
    const s = SAVE.get();
    if (cat === 'skins') return DAT.getSkin(s.skin);
    if (cat === 'hats') return s.hat ? DAT.getHat(s.hat) : null;
    if (cat === 'fx') return DAT.getFx(s.fx);
    return null;
  }

  // actualiza la barra "Mi equipo" tras equipar/comprar
  function updateShopLoad() {
    const s = SAVE.get();
    document.querySelectorAll('.sl-chip').forEach((ch) => {
      const c = ch.dataset.cat;
      const nm =
        c === 'skins'
          ? DAT.getSkin(s.skin).name
          : c === 'hats'
            ? s.hat
              ? DAT.getHat(s.hat).name
              : 'Sin sombrero'
            : DAT.getFx(s.fx).name;
      const e = ch.querySelector('.sl-name');
      if (e) e.textContent = nm;
    });
  }

  function drawShopPrev(cat, item) {
    const s = SAVE.get();
    const cv = $('shopPrevCv');
    const c = cv.getContext('2d');
    const w = cv.width,
      h = cv.height;
    c.clearRect(0, 0, w, h);
    if (cat === 'box') {
      const def = DAT.boxDef();
      ENTS.drawBird(c, w / 2, h / 2 + 2, {
        skin: DAT.getSkin(s.skin),
        hat: 'hat-huevo',
        t: 1.2,
        wingPhase: 1.1,
        squash: 1,
        rot: 0,
        r: 17,
      });
      $('shopPrevName').textContent = '🥚 ' + def.name;
      $('shopPrevSub').textContent = def.desc;
      return;
    }
    const skin = cat === 'skins' ? item || DAT.getSkin(s.skin) : DAT.getSkin(s.skin);
    const hatId = cat === 'hats' ? (item ? item.id : s.hat) : s.hat;
    const hat = hatId ? DAT.getHat(hatId) : null;
    const fx = cat === 'fx' ? item || DAT.getFx(s.fx) : DAT.getFx(s.fx);
    if (fx && fx.color) {
      c.globalAlpha = 0.16;
      c.fillStyle = fx.color;
      for (let i = 1; i <= 5; i++) {
        c.beginPath();
        c.arc(w / 2 - 7 - i * 10, h / 2 + (i % 2 === 0 ? -3 : 5), 15 - i * 2.4, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      if (fx.stars) {
        c.globalAlpha = 0.95;
        c.fillStyle = '#fff';
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          c.arc(w / 2 - 56 + i * 40, 10 + (i % 2) * 12, 1.7, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }
    }
    ENTS.drawBird(c, w / 2, h / 2 + 2, {
      skin,
      hat: hatId,
      t: 1.2,
      wingPhase: 1.1,
      squash: 1,
      rot: 0,
      r: 17,
      stage: SAVE.skinStage(skin.id),
      golden: !!skin.golden,
    });
    const equals = cat === 'skins' ? s.skin : cat === 'hats' ? s.hat : s.fx;
    const isEquipped = item ? equals === item.id : true;
    let name;
    if (cat === 'tools') name = item ? item.name : 'Bolsa de herramientas';
    else if (item) name = item.name;
    else if (cat === 'skins') name = skin.name;
    else if (cat === 'hats') name = hat ? hat.name : 'Sin sombrero';
    else name = fx.name;
    $('shopPrevName').textContent = (item && isEquipped ? '✔ ' : '') + name;
    let sub;
    if (cat === 'tools') {
      sub = item
        ? item.desc + ' · 🎒 x' + SAVE.itemCount(item.key)
        : DAT.TOOLS.filter((tn) => !DAT.isExclusive(tn) || SAVE.itemCount(tn.key)).map((tn) => tn.icon + ' x' + SAVE.itemCount(tn.key)).join('  ');
    } else if (item) {
      sub =
        cat === 'skins'
          ? item.desc || ''
          : cat === 'fx'
            ? fx.color
              ? 'Deja un rastro de color al volar.'
              : 'Vuela sin dejar estela.'
            : 'El toque perfecto para Pío.';
      if (
        item.week &&
        !DAT.isUnlocked(item) &&
        !SAVE.owns(
          cat === 'skins' ? s.skinsOwned : cat === 'hats' ? s.hatsOwned : s.fxOwned,
          item.id,
        )
      ) {
        sub += ' · 🔒 Se habilita en la ' + DAT.weekLabel(item);
      } else if (!isEquipped) sub += ' · 👆 Toca la figura para probarla gratis';
    } else {
      sub = 'En uso: ' + skin.name + ' · ' + (hat ? hat.name : 'Sin sombrero') + ' · ' + fx.name;
    }
    if (cat === 'skins') {
      const cur = item || skin;
      const badges = statBadges(cur.id);
      if (badges) sub += (sub ? ' · ' : '') + badges;
      if (SAVE.owns(s.skinsOwned, cur.id))
        sub +=
          (sub ? ' · ' : '') +
          '⭐ Etapa ' +
          SAVE.skinStage(cur.id) +
          ' (XP ' +
          SAVE.skinXp(cur.id) +
          ')';
      if (cur.golden) sub += (sub ? ' · ' : '') + '✨ Dorada';
    }
    $('shopPrevSub').textContent = sub;
  }

  // Insignias de atributos del ave (data.js SKIN_STATS)
  function statBadges(id) {
    const st = DAT.skinStats[id];
    if (!st) return '';
    const MET = {
      spd: '⚡ Vel',
      flap: '🪶 Aleteo',
      grav: '🪂 Caída',
      gap: '⭕ Huecos',
    };
    const parts = [];
    Object.keys(st).forEach((k) => {
      const v = st[k] || 1;
      if (v !== 1) {
        const pct = Math.round(Math.abs(v - 1) * 100);
        parts.push(MET[k] + ' ' + (v > 1 ? '+' : '-') + pct + '%');
      }
    });
    return parts.join(' · ');
  }

  function drawShopItems(cat) {
    const grid = $('shopGrid');
    grid.innerHTML = '';
    if (cat === 'tools') {
      drawToolsItems();
      return;
    }
    if (cat === 'box') {
      drawBoxItems();
      return;
    }
    const s = SAVE.get();
    const fullList = cat === 'skins' ? DAT.SKINS : cat === 'hats' ? DAT.HATS : DAT.EFFECTS;
    const ownedList = cat === 'skins' ? s.skinsOwned : cat === 'hats' ? s.hatsOwned : s.fxOwned;
    // Los exclusivos del Pase Prémium no se venden: solo aparecen si ya se poseen.
    const list = fullList.filter(
      (i) => !i.adminDisabled && ((!DAT.isExclusive(i) && !i.theme) || SAVE.owns(ownedList, i.id)),
    );
    const equals = cat === 'skins' ? s.skin : cat === 'hats' ? s.hat : s.fx;

    // Organización: colección (en uso primero) · disponibles para comprar · bloqueadas por semana
    const owned = [],
      avail = [],
      lockedByWeek = {};
    list.forEach((item) => {
      if (SAVE.owns(ownedList, item.id)) owned.push(item);
      // Objeto sin precio y que aún no se posee: nunca debería poder "comprarse"
      // gratis (p.ej. restos de catálogo mal configurados). Se oculta.
      else if (!(item.price > 0)) return;
      else if (item.week && !DAT.isUnlocked(item))
        (lockedByWeek[item.week] = lockedByWeek[item.week] || []).push(item);
      else avail.push(item);
    });
    owned.sort((a, b) => (a.id === equals ? -1 : b.id === equals ? 1 : 0));
    avail.sort((a, b) => a.price - b.price);
    const weekKeys = Object.keys(lockedByWeek).sort((a, b) => +a - +b);

    function addHeader(text, cls) {
      const h = document.createElement('div');
      h.className = 'shop-sec' + (cls ? ' ' + cls : '');
      h.textContent = text;
      grid.appendChild(h);
    }

    // Orden de entrada escalonado: cada tarjeta aparece un pelín después que
    // la anterior, para que la tienda se sienta viva en vez de estática.
    let animIdx = 0;

    const vt0 = cat === 'hats' ? 'hat' : cat === 'fx' ? 'fx' : 'skin';
    const bom = cat === 'skins' ? DAT.birdOfMonth() : null;
    function addItem(item) {
      const isEquipped = equals === item.id;
      const locked = lockedByWeek[item.week];
      const div = document.createElement('div');
      const rk = DAT.rarityKey ? DAT.rarityKey(item) : 'common';
      div.className =
        'item rarity-' +
        rk +
        (isEquipped ? ' equipped' : '') +
        (locked ? ' locked-week' : '') +
        (DAT.isSpecial(item) ? ' exclusive-item' : '') +
        (DAT.isNewThisWeek && DAT.isNewThisWeek(item) ? ' new-item' : '') +
        (!SAVE.owns(ownedList, item.id) && s.coins < DAT.dealPrice(vt0, item) ? ' cant-afford' : '');
      div.style.animationDelay = Math.min(animIdx++, 14) * 0.035 + 's';
      const art = document.createElement('div');
      art.className = 'i-art';
      const cv = document.createElement('canvas');
      cv.width = 104;
      cv.height = 68;
      const c = cv.getContext('2d');
      const skin = cat === 'skins' ? item : DAT.getSkin(s.skin);
      const hat = cat === 'hats' ? item.id : cat === 'skins' && s.hat ? s.hat : null;
      if (cat === 'fx') FX.trailPreview(c, item, 52, 42, 46, 4);
      ENTS.drawBird(c, cat === 'fx' ? 68 : 52, 40, {
        skin,
        hat: hat,
        t: 1,
        wingPhase: 0.5,
        squash: 1,
        rot: 0,
        r: 19,
        stage: cat === 'skins' ? SAVE.skinStage(item.id) : 0,
        golden: !!skin.golden,
      });
      art.appendChild(cv);
      art.onclick = (ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        drawShopPrev(cat, item);
        SND.sfx.click();
      };
      div.appendChild(art);
      const nm = document.createElement('div');
      nm.className = 'i-name';
      nm.textContent =
        item.name +
        (cat === 'skins' &&
        SAVE.owns(ownedList, item.id) &&
        !item.golden &&
        SAVE.skinStage(item.id) >= 2
          ? ' ⭐' + SAVE.skinStage(item.id)
          : '');
      div.appendChild(nm);
      if (bom && bom.id === item.id) nm.textContent += ' ⭐';
      const rar = document.createElement('div');
      rar.className = 'i-rarity' + (DAT.isSpecial(item) ? ' excl' : '');
      rar.textContent = DAT.rarityOf(item) + (DAT.isSpecial(item) ? ' · ' + DAT.originOf(item) : '');
      div.appendChild(rar);
      if (cat === 'skins') {
        const pk = DAT.skinPerk(item.id);
        if (pk) {
          const pe = document.createElement('div');
          pe.className = 'i-perk';
          pe.textContent = pk.icon + ' ' + pk.text;
          div.appendChild(pe);
        }
      }
      const pr = document.createElement('div');
      pr.className = 'i-price';
      if (locked) {
        pr.innerHTML = '🔒 Semana ' + item.week;
        pr.style.color = '#8aa0cc';
        div.appendChild(pr);
        div.onclick = (ev) => {
          if (ev && ev.stopPropagation) ev.stopPropagation();
          toast('Se habilitará en la Semana ' + item.week, 'info');
        };
      } else if (!SAVE.owns(ownedList, item.id)) {
        const dp = DAT.dealPrice(vt0, item);
        pr.innerHTML =
          '<div class="coin-ico"></div> ' +
          (dp < item.price ? '<s class="old-price">' + item.price + '</s> ' + dp : dp) +
          ' · Comprar';
        if (s.coins < dp) pr.style.color = '#ff8a80';
        div.appendChild(pr);
        div.onclick = () => buyItem(cat, item, ownedList);
      } else if (isEquipped) {
        pr.innerHTML = '✔ En uso';
        pr.style.color = '#69f0ae';
        div.appendChild(pr);
      } else {
        pr.innerHTML = '👆 Usar';
        pr.style.color = '#cdefff';
        div.appendChild(pr);
        div.onclick = () => {
          SAVE.equip(cat === 'hats' ? 'hat' : cat === 'fx' ? 'fx' : 'skin', item.id);
          SND.sfx.click();
          keepPlace(() => drawShopItems(cat));
          drawShopPrev(cat, item);
          updateShopLoad();
          refreshHome();
          toast('✓ ' + item.name + ' equipado', 'good');
        };
      }
      grid.appendChild(div);
    }

    function drawGroup(group, header, cls) {
      if (!group || !group.length) return;
      addHeader((header || '') + ' · ' + group.length, cls);
      group.forEach(addItem);
    }

    // Lo exclusivo va siempre aparte de lo normal, se tenga o esté a la venta.
    const normal = (i) => !DAT.isSpecial(i);
    drawGroup(avail.filter(DAT.isSpecial), '💎 Exclusivos a la venta', 'shop-sec-excl');
    drawGroup(owned.filter(DAT.isSpecial), '💎 Mis exclusivos', 'shop-sec-excl');
    drawGroup(owned.filter(normal), '⭐ Colección', 'shop-sec-own');
    drawGroup(avail.filter(normal), '🛒 Comprar');
    weekKeys.forEach((w) => drawGroup(lockedByWeek[w], '🔒 Semana ' + w, 'shop-sec-lock'));

    // Variantes doradas conseguidas (año de oro)
    if (cat === 'skins') {
      const golds = (s.skinsOwned || []).filter((e) => /-gold$/.test(e.id));
      if (golds.length) {
        addHeader('✨ Doradas · ' + golds.length, 'shop-sec-gold');
        golds.forEach((e) => {
          const g = DAT.getSkin(e.id);
          if (!g) return;
          const isEq = s.skin === g.id;
          const dv = document.createElement('div');
          dv.className = 'item gold-item' + (isEq ? ' equipped' : '');
          dv.style.animationDelay = Math.min(animIdx++, 14) * 0.035 + 's';
          const art2 = document.createElement('div');
          art2.className = 'i-art';
          const cv2 = document.createElement('canvas');
          cv2.width = 104;
          cv2.height = 68;
          const c2 = cv2.getContext('2d');
          const goldStage = SAVE.skinStage(g.id);
          ENTS.drawBird(c2, 52, 40, {
            skin: g,
            hat: s.hat || null,
            t: 1,
            wingPhase: 0.5,
            squash: 1,
            rot: 0,
            r: 19,
            stage: goldStage,
            golden: true,
          });
          art2.appendChild(cv2);
          art2.onclick = (ev) => {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            drawShopPrev('skins', g);
            SND.sfx.click();
          };
          dv.appendChild(art2);
          const nm2 = document.createElement('div');
          nm2.className = 'i-name';
          nm2.textContent = g.name + (goldStage >= 2 ? ' ⭐' + goldStage : '');
          dv.appendChild(nm2);
          const pr2 = document.createElement('div');
          pr2.className = 'i-price';
          if (isEq) {
            pr2.innerHTML = '✔ En uso';
            pr2.style.color = '#69f0ae';
          } else {
            pr2.innerHTML = '👆 Usar';
            pr2.style.color = '#ffe066';
            dv.onclick = () => {
              SAVE.equip('skin', g.id);
              SND.sfx.click();
              keepPlace(() => drawShopItems(cat));
              drawShopPrev('skins', g);
              updateShopLoad();
              refreshHome();
              toast('✓ ' + g.name + ' equipada', 'good');
            };
          }
          dv.appendChild(pr2);
          grid.appendChild(dv);
        });
      }
    }
  }

  function drawBoxItems() {
    const grid = $('shopGrid');
    grid.innerHTML = '';
    const def = DAT.boxDef();
    const s = SAVE.get();
    const nGold = (s.skinsOwned || []).filter((e) => /-gold$/.test(e.id)).length;
    // Solo cuenta lo que la caja puede dar: los exclusivos no salen aquí.
    const left = (list, mine) => list.filter((i) => !DAT.isSpecial(i) && !SAVE.owns(mine, i.id)).length;
    const falta = left(DAT.SKINS, s.skinsOwned) + left(DAT.HATS, s.hatsOwned) + left(DAT.EFFECTS, s.fxOwned);
    const dv = document.createElement('div');
    dv.className = 'item item-tool gold-item shop-box';
    const art = document.createElement('div');
    art.className = 'i-art i-art-tool box-ico';
    art.textContent = '🥚';
    dv.appendChild(art);
    const nm = document.createElement('div');
    nm.className = 'i-name';
    nm.textContent = def.name;
    dv.appendChild(nm);
    const ds = document.createElement('div');
    ds.className = 'i-desc';
    ds.textContent = def.desc;
    dv.appendChild(ds);
    const stats = document.createElement('div');
    stats.className = 'shop-box-stats';
    stats.innerHTML =
      '<span class="bs b1">🎁 Abiertas <b>' +
      (s.stats.boxesBought || 0) +
      '</b></span>' +
      '<span class="bs b2">✨ Doradas <b>' +
      nGold +
      '</b></span>' +
      '<span class="bs b3">💤 Faltan <b>' +
      falta +
      '</b></span>';
    dv.appendChild(stats);
    const bb = document.createElement('button');
    bb.className = 'btn btn-small btn-buy box-buy';
    bb.innerHTML = '<div class="coin-ico"></div> ' + def.price + ' · 🎁 Abrir';
    bb.onclick = (ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      buyBox();
    };
    dv.appendChild(bb);
    grid.appendChild(dv);
  }

  function buyBox(confirmed) {
    const def = DAT.boxDef();
    const s = SAVE.get();
    if (s.coins < def.price) {
      SND.sfx.deny();
      toast('No te alcanzan las monedas para la ' + def.name + ' (' + def.price + ' 🪙)', 'info');
      return;
    }
    if (!confirmed && s.set.confirmBuy) {
      confirmAction(
        'Abrir ' + def.name,
        'Precio: ' + def.price + ' 🪙 · Saldo: ' + s.coins + ' 🪙\nEl contenido es aleatorio.',
        () => buyBox(true),
      );
      return;
    }
    const r = SAVE.openBox();
    if (!r || !r.ok) {
      toast('Algo salió mal abriendo la caja', '');
      return;
    }
    SND.sfx.buy();
    FX.confetti(400, 150);
    if (r.kind === 'gold') {
      SAVE.equip('skin', r.item.id);
      toast('🏆 ¡' + r.item.name + '! Variante dorada ✨ (equipada)', 'good');
      updateShopLoad();
      refreshHome();
    } else if (r.kind === 'coins') {
      toast('🎁 Consolación: +' + r.amount + ' 🪙 (ya lo tienes todo)', 'good');
    } else {
      const pfx = r.kind === 'skin' ? '🐤 ' : r.kind === 'hat' ? '🎩 ' : '💫 ';
      toast('🥚 ¡Conseguiste ' + pfx + r.item.name + '!', 'good');
    }
    keepPlace(() => drawShopItems('box'));
    drawShopPrev('box', null);
    refreshHome();
    $('genCoins').textContent = SAVE.get().coins;
    SAVE.checkAch().forEach((a) => popAch(a));
  }

  function itemTotal() {
    const it = SAVE.get().items || {};
    let n = 0;
    DAT.TOOLS.forEach((t) => {
      n += it[t.key] || 0;
    });
    return n;
  }

  function drawToolsItems() {
    const grid = $('shopGrid');
    grid.innerHTML = ''; // la grilla se rellena de cero (compra/mejora re-invocan esto)
    const s = SAVE.get();
    let animIdx = 0;
    // Las herramientas exclusivas del Pase no se venden: solo se ven en el inventario.
    const onSale = DAT.TOOLS.filter((t) => !t.adminDisabled && !DAT.isExclusive(t));
    const special = onSale.filter(DAT.isSpecial);
    const header = (text, cls) => {
      const h = document.createElement('div');
      h.className = 'shop-sec ' + cls;
      h.textContent = text;
      grid.appendChild(h);
    };
    if (special.length) header('💎 Exclusivas a la venta · ' + special.length, 'shop-sec-excl');
    special.concat(onSale.filter((t) => !DAT.isSpecial(t))).forEach((tool, i) => {
      if (special.length && i === special.length) header('🎒 Herramientas', '');
      const div = document.createElement('div');
      div.className = 'item item-tool';
      div.style.animationDelay = Math.min(animIdx++, 14) * 0.035 + 's';
      const art = document.createElement('div');
      art.className = 'i-art i-art-tool';
      art.textContent = tool.icon;
      art.onclick = (ev) => {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        drawShopPrev('tools', tool);
        SND.sfx.click();
      };
      div.appendChild(art);
      const nm = document.createElement('div');
      nm.className = 'i-name';
      nm.textContent = tool.name + levelStars(tool.key);
      div.appendChild(nm);
      const ds = document.createElement('div');
      ds.className = 'i-desc';
      ds.textContent = tool.desc + upgradeHint(tool.key);
      div.appendChild(ds);

      // Durabilidad: barra, estado y resistencia al desgaste
      const dur = SAVE.toolDurInfo(tool.key);
      const durBox = document.createElement('div');
      durBox.className = 'tool-dur' + (dur.broken ? ' broken' : dur.pct <= 25 ? ' low' : '');
      durBox.innerHTML =
        '<div class="td-top"><span>🔧 ' +
        (dur.broken ? 'Rota' : Math.round(dur.cur) + '/' + dur.max) +
        '</span>' +
        '<span class="td-pct">' +
        dur.pct +
        '% · desgaste -' +
        Math.round((1 - dur.wear) * 100) +
        '%</span></div>' +
        '<div class="td-bar"><i style="width:' +
        dur.pct +
        '%"></i></div>';
      div.appendChild(durBox);

      if (tool.week && !DAT.isUnlocked(tool)) {
        const lk = document.createElement('div');
        lk.className = 'i-price';
        lk.innerHTML = '🔒 Semana ' + tool.week;
        lk.style.color = '#8aa0cc';
        div.appendChild(lk);
        grid.appendChild(div);
        return;
      }

      const buyBtn = document.createElement('button');
      buyBtn.className = 'btn btn-small btn-buy';
      const pos = SAVE.itemCount(tool.key);
      buyBtn.innerHTML = '<div class="coin-ico"></div> ' + tool.price + ' · +1 🎒x' + pos;
      buyBtn.onclick = (ev) => {
        if (ev.stopPropagation) ev.stopPropagation();
        buyToolItem(tool);
      };
      div.appendChild(buyBtn);

      const modeRow = document.createElement('div');
      modeRow.className = 'tool-row';
      const autoB = document.createElement('button');
      const manB = document.createElement('button');
      autoB.className = 'chip' + (SAVE.toolModeVal(tool.key) === 'auto' ? ' on' : '');
      manB.className = 'chip' + (SAVE.toolModeVal(tool.key) === 'manual' ? ' on' : '');
      autoB.textContent = '🅰 Auto (al inicio)';
      manB.textContent = '👆 Manual (en vuelo)';
      autoB.onclick = (ev) => {
        if (ev.stopPropagation) ev.stopPropagation();
        SAVE.setToolMode(tool.key, 'auto');
        keepPlace(drawToolsItems);
        refreshHome();
        SND.sfx.click();
        toast(tool.name + ': se activa sola al empezar', 'info');
      };
      manB.onclick = (ev) => {
        if (ev.stopPropagation) ev.stopPropagation();
        SAVE.setToolMode(tool.key, 'manual');
        keepPlace(drawToolsItems);
        refreshHome();
        SND.sfx.click();
        toast(tool.name + ': la activas tú con el botón 🛠', 'info');
      };
      modeRow.appendChild(autoB);
      modeRow.appendChild(manB);
      div.appendChild(modeRow);

      if (dur.missing > 0) {
        const repRow = document.createElement('div');
        repRow.className = 'tool-row';
        const rep = document.createElement('button');
        rep.className = 'chip chip-repair';
        rep.innerHTML =
          '🔧 Reparar · <div class="coin-ico"></div> ' + SAVE.toolRepairCost(tool.key);
        rep.onclick = (ev) => {
          if (ev.stopPropagation) ev.stopPropagation();
          confirmAction(
            'Reparar ' + tool.name,
            'Recuperará ' +
              dur.max +
              ' de durabilidad (' +
              Math.round(dur.missing) +
              ' puntos) por ' +
              SAVE.toolRepairCost(tool.key) +
              ' 🪙.',
            () => {
              const r = SAVE.repairTool(tool.key);
              if (!r.ok) {
                SND.sfx.deny();
                toast(
                  r.msg === 'no_money'
                    ? 'No tienes suficientes monedas 💤'
                    : 'No necesita reparación',
                  '',
                );
                return;
              }
              SND.sfx.buy();
              FX.confetti(400, 150);
              keepPlace(drawToolsItems);
              refreshHome();
              const gc = $('genCoins');
              if (gc) gc.textContent = SAVE.get().coins;
              toast('🔧 ' + tool.name + ' reparada al 100% · -' + r.price + ' 🪙', 'good');
            },
          );
        };
        repRow.appendChild(rep);
        div.appendChild(repRow);
      }

      const upRow = document.createElement('div');
      upRow.className = 'tool-row';
      const lv = SAVE.toolLevel(tool.key);
      const upBtn = document.createElement('button');
      if (lv >= DAT.TOOL_MAX_LEVEL) {
        upBtn.className = 'chip chip-max';
        upBtn.textContent = '⭐ Nivel MAX';
      } else {
        upBtn.className = 'chip chip-up';
        const parts = SAVE.toolUpParts(tool.key);
        upBtn.innerHTML =
          '⬆ Nv ' +
          lv +
          ' → ' +
          (lv + 1) +
          ' · <div class="coin-ico"></div> ' +
          SAVE.toolUpPrice(tool.key) +
          (parts ? ' · 🔩 ' + parts : '');
      }
      upBtn.onclick = (ev) => {
        if (ev.stopPropagation) ev.stopPropagation();
        const st = SAVE.toolStats(tool.key);
        if (!st.next) {
          toast(tool.name + ' ya está al máximo ⭐', 'info');
          return;
        }
        confirmAction(
          'Mejorar ' + tool.name,
          'Nivel ' +
            st.now.level +
            ' → ' +
            st.next.level +
            '\n' +
            'Durabilidad máx: ' +
            st.now.max +
            ' → ' +
            st.next.max +
            '\n' +
            'Desgaste por uso: ' +
            st.now.wear.toFixed(2) +
            ' → ' +
            st.next.wear.toFixed(2) +
            '\n' +
            'Coste: ' +
            st.price +
            ' 🪙' +
            (st.parts ? ' + ' + st.parts + ' 🔩' : '') +
            '\n' +
            'Tienes: ' +
            SAVE.get().coins +
            ' 🪙 · ' +
            SAVE.partsCount() +
            ' 🔩',
          () => {
            const res = SAVE.upToolLevel(tool.key);
            if (!res.ok) {
              SND.sfx.deny();
              if (res.msg === 'max') toast(tool.name + ' ya está al máximo ⭐', 'info');
              else if (res.msg === 'no_parts')
                toast('Faltan piezas 🔩 (' + res.parts + ' necesarias)', '');
              else toast('No tienes suficientes monedas 💤', '');
              return;
            }
            SND.sfx.buy();
            FX.confetti(400, 150);
            keepPlace(drawToolsItems);
            refreshHome();
            const gc = $('genCoins');
            if (gc) gc.textContent = SAVE.get().coins;
            toast('⬆ ' + tool.name + ' nivel ' + res.level + ' · durabilidad ' + res.max, 'good');
            SAVE.checkAch().forEach((a) => popAch(a));
          },
        );
      };
      upRow.appendChild(upBtn);
      div.appendChild(upRow);

      grid.appendChild(div);
    });
  }

  function levelStars(key) {
    const lv = SAVE.toolLevel(key);
    return lv > 0 ? ' ' + '⭐'.repeat(lv) : '';
  }
  function upgradeHint(key) {
    const lv = SAVE.toolLevel(key);
    if (lv <= 0) return '';
    const lvTxt =
      {
        magnet: ' · Más duración y atracción',
        slow: ' · Más duración',
        coins: ' · Más duración y +monedas',
        luck: ' · +más monedas',
        boost: ' · +más puntos',
        start: ' · +más puntos',
        score: ' · +más puntos',
        sprint: ' · Caída aún más ligera',
        treasure: ' · +más monedas',
        clock: ' · Más duración',
        turbo: ' · Más duración y velocidad',
        combo: ' · Más duración y +puntos',
        shield: ' · (siempre igual)',
        ghost: ' · Más duración',
        frenzy: ' · Más duración',
        eco: ' · +más monedas',
        hype: ' · (siempre igual)',
        bomb: ' · Más duración',
        aura: ' · Más duración',
        twin: ' · +más puntos',
        oasis: ' · (siempre igual)',
        doble: ' · (siempre igual)',
        runa: ' · +más XP',
        titan: ' · (siempre igual)',
        fenix: ' · (sin cambios)',
        bateria: ' · +más puntos',
        cris: ' · +más monedas',
        magnetx: ' · Más duración y atracción',
        slowx: ' · Más duración',
        coinsx: ' · Más duración',
        shieldx: ' · (siempre igual)',
        ghostx: ' · Más duración',
        frenzyx: ' · Más duración',
      }[key] || '';
    return lvTxt;
  }

  function buyToolItem(tool, confirmed) {
    const s = SAVE.get();
    if (s.coins < tool.price) {
      SND.sfx.deny();
      toast('No tienes suficientes monedas 💤', '');
      return;
    }
    if (!confirmed && s.set.confirmBuy) {
      confirmAction(
        'Comprar ' + tool.name,
        'Precio: ' + tool.price + ' 🪙 · Saldo: ' + s.coins + ' 🪙\nRecibirás 1 uso adicional.',
        () => buyToolItem(tool, true),
      );
      return;
    }
    const res = SAVE.buyTool(tool.id);
    if (res.ok) {
      SND.sfx.buy();
      FX.confetti(400, 150);
      keepPlace(drawToolsItems);
      drawShopPrev('tools', tool);
      refreshHome();
      const gc = $('genCoins');
      if (gc) gc.textContent = SAVE.get().coins;
      toast('🛠 +1 ' + tool.name + ' (🎒 x' + res.owned + ')', 'good');
      SAVE.checkAch().forEach((a) => popAch(a));
    } else if (res.msg && res.msg !== 'no_money') {
      SND.sfx.deny();
      toast(res.msg, 'warning');
    }
  }

  function buyItem(cat, item, ownedList, confirmed) {
    const s = SAVE.get();
    const vt = cat === 'hats' ? 'hat' : cat === 'fx' ? 'fx' : 'skin';
    const dprice = DAT.dealPrice(vt, item);
    if (s.coins < dprice) {
      SND.sfx.deny();
      toast('No tienes suficientes monedas 💤', '');
      return;
    }
    if (!confirmed && s.set.confirmBuy) {
      confirmAction(
        'Comprar ' + item.name,
        'Precio: ' + dprice + ' 🪙' + (dprice < item.price ? ' (antes ' + item.price + ')' : '') + ' · Saldo: ' + s.coins + ' 🪙\nSe equipará automáticamente.',
        () => buyItem(cat, item, ownedList, true),
      );
      return;
    }
    const res = SAVE.buy(vt, item.id);
    if (res.ok) {
      SAVE.equip(vt, item.id);
      SND.sfx.buy();
      FX.confetti(400, 150);
      keepPlace(() => {
        // Una oferta puede ser de otra categoría: se queda la pestaña abierta.
        drawShopItems(panelTab.shop || cat);
        const deals = $('genBody').querySelector('.deals-bar');
        if (deals) deals.replaceWith(buildDealsBar());
      });
      updateShopLoad();
      refreshHome();
      $('genCoins').textContent = SAVE.get().coins;
      toast('¡Compraste ' + item.name + '!', 'good');
      SAVE.checkAch().forEach((a) => popAch(a));
    } else if (res.msg && res.msg !== 'no_money') {
      SND.sfx.deny();
      toast(res.msg, 'warning');
    }
  }

  /* ---------- MAPAS ---------- */
  function renderMaps() {
    const body = $('genBody');
    body.innerHTML = ''; // re-entradas (comprar/usar) reconstruyen desde cero
    if (remoteConfig && (remoteConfig.maintenance || remoteConfig.maintenanceMaps)) {
      const note = document.createElement('div');
      note.className = 'panel-note';
      note.style.borderLeft = '4px solid #f59e0b';
      note.textContent =
        '🗺️ ' +
        (remoteConfig.maintenanceMsg ||
          'Los mapas están en mantenimiento. No se pueden cambiar ahora.');
      body.appendChild(note);
    }
    const info = document.createElement('div');
    info.className = 'panel-note week-note';
    info.textContent =
      nextWeekPreview() ||
      '📅 Hoy es la Semana ' +
        DAT.curWeek() +
        ' · en su semana, los mapas se desbloquean solos aquí.';
    body.appendChild(info);
    const grid = document.createElement('div');
    grid.className = 'items';
    const s = SAVE.get();
    DAT.MAPS.filter(
      (m) => !m.adminDisabled || SAVE.owns(s.mapsOwned, m.id) || eventMapUnlock(m.id),
    ).forEach((m) => {
      const div = document.createElement('div');
      div.className = 'item' + (DAT.isExclusive(m) ? ' exclusive-item' : '');
      const prev = document.createElement('div');
      prev.className = 'map-preview';
      prev.style.background = 'linear-gradient(180deg,' + m.sky[0] + ',' + m.sky[1] + ')';
      const nm = document.createElement('div');
      nm.className = 'm-name';
      nm.textContent = m.icon + ' ' + m.name + (s.map === m.id ? '  ✔' : '');
      prev.appendChild(nm);
      div.appendChild(prev);
      const owned = SAVE.owns(s.mapsOwned, m.id);
      const eventUnlock = !owned ? eventMapUnlock(m.id) : null;
      const exclusiveLocked = !owned && !eventUnlock && DAT.isExclusive(m);
      const locked = !owned && !eventUnlock && m.week && !DAT.isUnlocked(m);
      if (eventUnlock) {
        const tag = document.createElement('div');
        tag.className = 'map-lock';
        tag.style.background = 'rgba(255,183,77,.92)';
        tag.innerHTML =
          '<div class="lock-ico">' +
          (eventUnlock.icon || '🎉') +
          '</div><div class="ml-t">Evento</div>';
        prev.appendChild(tag);
        if (s.map === m.id) {
          const pr = document.createElement('div');
          pr.className = 'i-price';
          pr.innerHTML = 'En uso';
          pr.style.color = '#69f0ae';
          div.appendChild(pr);
        } else {
          const pr = document.createElement('div');
          pr.className = 'i-price';
          pr.innerHTML = 'Gratis mientras dure el evento';
          pr.style.color = '#ffd54f';
          div.appendChild(pr);
          div.onclick = () => {
            SAVE.equipEventMap(m.id);
            BG.init(m.id);
            BG.reset();
            if (SND.setMapTheme) SND.setMapTheme(m.id);
            SND.sfx.click();
            keepPlace(renderMaps);
            toast('Mapa de evento: ' + m.name, 'info');
          };
        }
      } else if (exclusiveLocked) {
        const lock = document.createElement('div');
        lock.className = 'map-lock';
        lock.innerHTML = '<div class="lock-ico">🎫</div><div class="ml-t">Pase Prémium</div>';
        prev.appendChild(lock);
        div.onclick = () => {
          SND.sfx.deny();
          toast(m.name + ' es exclusivo del Pase Prémium de esta temporada', 'info');
          openGeneric('pass');
        };
      } else if (locked) {
        const lock = document.createElement('div');
        lock.className = 'map-lock';
        lock.innerHTML =
          '<div class="lock-ico">📅</div><div class="ml-t">Semana ' + m.week + '</div>';
        prev.appendChild(lock);
        div.onclick = () => {
          SND.sfx.click();
          toast('Se habilitará en la Semana ' + m.week, 'info');
        };
      } else if (owned && s.map === m.id) {
        const pr = document.createElement('div');
        pr.className = 'i-price';
        pr.innerHTML = 'En uso';
        pr.style.color = '#69f0ae';
        div.appendChild(pr);
      } else if (owned) {
        const pr = document.createElement('div');
        pr.className = 'i-price';
        pr.innerHTML = 'Toque para usar';
        pr.style.color = '#cdefff';
        div.appendChild(pr);
        div.onclick = () => {
          if (remoteConfig && remoteConfig.maintenanceMaps) {
            SND.sfx.deny();
            toast(
              remoteConfig.maintenanceMsg || 'Los mapas están en mantenimiento. Vuelve en un rato.',
              'warning',
            );
            return;
          }
          SAVE.equip('map', m.id);
          BG.init(m.id);
          BG.reset();
          if (SND.setMapTheme) SND.setMapTheme(m.id);
          SND.sfx.click();
          keepPlace(renderMaps);
          toast('Mapa: ' + m.name, 'info');
        };
      } else {
        const canBuy = s.stats.best >= m.minScore;
        if (!canBuy) {
          const lock = document.createElement('div');
          lock.className = 'map-lock';
          lock.innerHTML =
            '<div class="lock-ico">🔒</div><div class="ml-t">Alcanza ' + m.minScore + ' pts</div>';
          prev.appendChild(lock);
          div.onclick = () => {
            SND.sfx.deny();
            toast('Desbloquea ' + m.name + ' con ' + m.minScore + ' pts', '');
          };
        } else {
          const pr = document.createElement('div');
          pr.className = 'i-price';
          pr.innerHTML = '<div class="coin-ico"></div> ' + m.price;
          div.appendChild(pr);
          div.onclick = () => {
            if (s.coins < m.price) {
              SND.sfx.deny();
              toast('Necesitas más monedas para ' + m.name, '');
              return;
            }
            const doBuy = () => {
              const res = SAVE.buy('map', m.id);
              if (res.ok) {
                SAVE.equip('map', m.id);
                BG.init(m.id);
                BG.reset();
                if (SND.setMapTheme) SND.setMapTheme(m.id);
                SND.sfx.buy();
                keepPlace(renderMaps);
                $('genCoins').textContent = SAVE.get().coins;
                toast('¡Mapa desbloqueado: ' + m.name + '!', 'good');
              } else {
                SND.sfx.deny();
                toast(
                  res.msg && res.msg !== 'no_money' ? res.msg : 'No se pudo comprar el mapa',
                  '',
                );
              }
            };
            if (s.set.confirmBuy) {
              confirmAction(
                'Comprar mapa ' + m.name,
                'Precio: ' + m.price + ' 🪙 · Saldo: ' + s.coins + ' 🪙\nSe equipará al comprarlo.',
                doBuy,
              );
            } else doBuy();
          };
        }
      }
      grid.appendChild(div);
    });
    body.appendChild(grid);
  }

  /* ---------- PROGRESO ---------- */
  function renderProgress() {
    const body = $('genBody');
    body.innerHTML = ''; // re-entradas (reclamar caja) no duplican
    const s = SAVE.get();
    const html = [];
    const top3 = s.best3 || [];
    html.push(
      '<div class="prog-card prog-lv"><h3>NIVEL DE JUGADOR</h3><div class="big">' +
        s.level +
        '</div>' +
        '<div class="player-level" style="width:100%;margin-top:10px"><span>' +
        rankName(s.level) +
        '</span>' +
        '<div class="xpbar"><div id="pxp" style="height:100%;width:' +
        Math.min(100, (s.xp / SAVE.xpFor(s.level)) * 100) +
        '%;background:linear-gradient(90deg,#69f0ae,#00c853);border-radius:6px"></div></div></div></div>',
    );
    html.push(
      '<div class="prog-card"><h3>🏆 MEJORES VUELOS</h3>' +
        (top3.length
          ? top3
              .map(
                (e, i) =>
                  '<div class="stat-row"><span>' +
                  (i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉') +
                  ' ' +
                  (i + 1) +
                  '.º</span><span><b>' +
                  e.s +
                  ' pts</b></span></div>',
              )
              .join('')
          : '<div class="stat-row"><span>Sin vuelos aún…</span><span>💭</span></div>') +
        '</div>',
    );
    html.push(seedCard(s));
    html.push(replayCard(s));
    html.push(
      '<div class="prog-card"><h3>ESTADÍSTICAS</h3>' +
        statRow('Partidas jugadas', s.stats.flights) +
        statRow('Récord de puntos', s.stats.best) +
        statRow('Obstáculos superados', s.stats.pipes) +
        statRow('Distancia volada', s.stats.dist + ' m') +
        statRow('Power-ups recogidos', s.stats.powersGot || 0) +
        statRow('Monedas de oro 🪙', s.stats.megaGot || 0) +
        statRow('Doble monedas 💰', s.stats.xcGot || 0) +
        statRow('Enemigos esquivados', s.stats.enemiesGot || 0) +
        statRow('Murciélagos 🦇', s.stats.batsGot || 0) +
        statRow('Diamantes 💎', s.stats.gemsGot || 0) +
        statRow('Monedas de cadena 🍒', s.stats.chainGot || 0) +
        statRow('Choques absorbidos 🛡️', s.stats.shieldAbsorbed || 0) +
        statRow('Obstáculos fantasma 👻', s.stats.ghostPassed || 0) +
        statRow('Tubos gigantes pasados 🏗️', s.stats.giantPassed || 0) +
        statRow('Zonas de viento 🌬️', s.stats.windZones || 0) +
        statRow('Duelos ganados 🆚', s.stats.duelWins || 0) +
        statRow('Vuelos de fin de semana ⚡', s.stats.weekendRuns || 0) +
        statRow('Mejor semilla 🌱', (s.dailyC && s.dailyC.best) || 0) +
        statRow('Semillas jugadas', s.stats.seedDays || 0) +
        statRow(
          'Vuelo más largo sin chocar 🛩️',
          s.stats.maxDistNoHit ? s.stats.maxDistNoHit + ' m' : '—',
        ) +
        statRow('Vuelos sin monedas 🚫', s.stats.zeroCoinRuns || 0) +
        statRow('Replays grabados 🎬', s.stats.replaysWatched || 0) +
        statRow('Herramientas usadas 🎒', s.stats.toolsUsed || 0) +
        statRow('Herramientas compradas', s.stats.toolsBought || 0) +
        statRow('Recompensas diarias', s.stats.dailyClaimed || 0) +
        statRow('Monedas recolectadas', s.stats.coinsGot) +
        statRow('Monedas gastadas', s.stats.spent || 0) +
        statRow('Tiempo de vuelo', fmtTime(s.stats.timePlayed)) +
        '</div>',
    );
    body.innerHTML = html.join('');
    renderSeason(body);
    const achTitle = document.createElement('h3');
    achTitle.style.cssText = 'color:#ffe066;font-size:15px;margin:6px 0 10px;letter-spacing:1px';
    const achList = DAT.ACH.filter((a) => !a.adminDisabled);
    achTitle.textContent = '🏅 LOGROS (' + s.achieved.length + '/' + achList.length + ')';
    body.appendChild(achTitle);
    achList.forEach((a) => {
      const got = s.achieved.indexOf(a.id) !== -1;
      const d = document.createElement('div');
      d.className = 'achv' + (got ? ' unlocked' : '');
      d.innerHTML =
        '<div class="a-ico">' +
        (got ? '🏅' : '🎯') +
        '</div>' +
        '<div class="a-t"><div class="a-name">' +
        a.name +
        '</div><div class="a-desc">' +
        a.desc +
        '</div>' +
        '<div class="a-reward">+' +
        a.reward +
        ' monedas</div></div>' +
        '<div>' +
        (got ? '✔' : '🔒') +
        '</div>';
      body.appendChild(d);
    });
  }

  function statRow(k, v) {
    return '<div class="stat-row"><span>' + k + '</span><span><b>' + v + '</b></span></div>';
  }

  /* Tarjeta líder de la Semilla diaria (récords locales por día) */
  function seedCard(s) {
    const h = SAVE.dailyHistory();
    let rows =
      '<div class="stat-row"><span>No has jugado ninguna semilla aún</span><span>🌱</span></div>';
    if (h.length) {
      rows =
        h
          .map(
            (e) =>
              '<div class="stat-row"><span>🌱 ' +
              e.key +
              '</span><span><b>' +
              e.best +
              ' pts</b></span></div>',
          )
          .join('') +
        '<div style="font-size:11px;color:#8aa0cc;margin-top:4px">Últimos 7 días</div>';
    }
    return (
      '<div class="prog-card"><h3>🌱 LÍDER DE SEMILLA</h3>' +
      '<div style="font-size:12px;color:#dbe7ff;margin-bottom:8px">Todos juegan la misma partida cada día. Tu mejor marca queda registrada aquí.</div>' +
      rows +
      '</div>'
    );
  }

  /* Tarjeta del mejor vuelo guardado (Replay) */
  function replayCard(s) {
    const rp = s.replay;
    if (!rp) return '';
    return (
      '<div class="prog-card"><h3>🎬 TU MEJOR VUELO</h3>' +
      '<div class="stat-row"><span>Puntos</span><span><b>' +
      rp.score +
      ' pts</b></span></div>' +
      '<div class="stat-row"><span>Fecha</span><span><b>' +
      rp.date +
      '</b></span></div>' +
      '<div class="stat-row"><span>Toques grabados</span><span><b>' +
      (rp.taps ? rp.taps.length : 0) +
      '</b></span></div>' +
      '<div style="font-size:12px;color:#8aa0cc;margin-top:6px">Pulsa «Replay» en el menú para volver a verlo y exportarlo como video.</div></div>'
    );
  }

  /* Texto de recompensa (el Pase también regala cosméticos: sombrero/estela/mapa/ave) */
  function rewardText(t) {
    return rewardParts(t.reward).map((p) => p.icon + ' ' + (p.n > 1 ? p.n + ' × ' : '') + p.name).join(' · ');
  }

  /* ---------- TEMPORADA 2026 🗓 ---------- */
  function renderSeason(body) {
    const sx = SAVE.totalXp();
    const srl = SAVE.seasonReached();
    const card = document.createElement('div');
    card.className = 'prog-card';
    card.innerHTML =
      '<h3>🗓 TEMPORADA 2026</h3>' +
      '<div style="font-size:13px;color:#dbe7ff">Cada vuelo suma XP (×1,5 los fines de semana ⚡). Reclama tu caja de temporada.</div>' +
      '<div style="font-size:22px;font-weight:900;color:#7ee0ff;margin:6px 0">' +
      sx +
      ' XP</div>' +
      '<div style="font-size:12px;color:#bcd0ff">Nivel de temporada: ' +
      srl +
      ' / ' +
      DAT.SEASON_TIERS.length +
      '</div>';
    body.appendChild(card);
    DAT.SEASON_TIERS.forEach((t, idx) => {
      const claimed = SAVE.get().seasonClaimed.indexOf(idx) !== -1;
      const can = !claimed && srl > idx;
      const c2 = document.createElement('div');
      c2.className = 'prog-card';
      const rw = rewardText(t);
      const st = claimed
        ? '<span style="color:#7dffa0">✓ Reclamada</span>'
        : can
          ? '<span style="color:#ffd54f">Disponible</span>'
          : '<span style="color:#8aa0cc">Bloqueada</span>';
      c2.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
        '<b>🗓 ' +
        t.xp +
        ' XP</b>' +
        st +
        '</div>' +
        '<div style="font-size:13px;color:#dbe7ff">Recompensa: <b style="color:#7ee0ff">' +
        rw +
        '</b></div>';
      const btn = document.createElement('button');
      btn.className = 'btn ' + (claimed ? 'btn-ghost' : '');
      btn.disabled = claimed || !can;
      btn.textContent = claimed ? 'Reclamada' : can ? 'Reclamar' : 'Necesitas ' + t.xp + ' XP';
      btn.onclick = () => {
        const r = SAVE.claimSeasonTier(idx);
        if (r) {
          toast('🎁 ¡Caja de Temporada 2026!', 'good');
          SND.sfx.level();
          renderProgress();
        }
        SAVE.checkAch().forEach((a) => popAch(a));
      };
      c2.appendChild(btn);
      body.appendChild(c2);
    });
  }

  function rankName(lv) {
    if (lv >= 20) return '🌌 Leyenda del Cielo';
    if (lv >= 12) return '👑 As del Vuelo';
    if (lv >= 8) return '⚡ Veloz';
    if (lv >= 5) return '🪽 Explorador';
    if (lv >= 3) return '🐣 Aprendiz';
    return '🐤 Novato';
  }
  function fmtTime(sec) {
    const m = Math.floor(sec / 60),
      s = Math.floor(sec % 60);
    return m + 'm ' + s + 's';
  }

  /* ---------- AJUSTES ---------- */
  /* ---------- Récords locales ---------- */
  function esc(v) {
    return String(v == null ? '' : v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c],
    );
  }
  function fmtDate(ts) {
    if (!ts) return '—';
    try {
      const d = new Date(ts);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString(undefined, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch (e) {
      return '—';
    }
  }
  const MODE_LABEL = {
    free: 'Vuelo libre',
    goal: 'Con metas 🎯',
    pvp: 'Online 🌐',
    zen: 'Zen 🧘',
    boss: 'Boss 👹',
    wind: 'Viento 💨',
    challenge: 'Semilla 🌱',
    duel: 'Duelo 🆚',
    tour: 'Torneo 🏆',
    replay: 'Replay 🎬',
  };

  // Clasificación del modo Rompe récords: marca local + tabla global.
  function renderKillBoard(body) {
    const rec = SAVE.killRecord ? SAVE.killRecord() : { best: 0, total: 0, name: '' };
    const myUid = window.CLOUD && CLOUD.session ? CLOUD.session().uid || '' : '';
    const head = document.createElement('div');
    head.className = 'lb-banner';
    head.innerHTML =
      '<div class="lb-banner-ico">🎯</div><div class="lb-banner-txt">' +
      '<div class="lb-banner-title">RÉCORDS DE ELIMINACIONES</div>' +
      '<div class="lb-banner-sub">Tu mejor marca: <b>' +
      (rec.best || 0) +
      '</b>' +
      (rec.name ? ' · ' + esc(rec.name) : '') +
      ' · Total eliminados: ' +
      (rec.total || 0) +
      '</div></div>';
    body.appendChild(head);

    if (!(window.CLOUD && typeof CLOUD.getKillBoard === 'function')) return;
    const box = document.createElement('div');
    box.className = 'lb-list';
    const wait = document.createElement('div');
    wait.className = 'lb-empty lb-empty-sm';
    wait.textContent = 'Cargando clasificación global…';
    box.appendChild(wait);
    body.appendChild(box);

    CLOUD.getKillBoard(10)
      .then((board) => {
        if (!document.body.contains(box)) return;
        box.innerHTML = '';
        if (!board || !board.length) {
          box.innerHTML =
            '<div class="lb-empty lb-empty-sm">Aún no hay récords globales. ¡Sé el primero en romperlo!</div>';
          return;
        }
        board.forEach((p, i) => {
          const rank = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1;
          const row = document.createElement('div');
          row.className =
            'lb-row' +
            (i < 3 ? ' lb-top lb-top' + (i + 1) : '') +
            (myUid && p.uid === myUid ? ' lb-me' : '');
          row.innerHTML =
            '<div class="lb-rank">' +
            rank +
            '</div>' +
            '<div class="lb-who">' +
            '<div class="lb-name">' +
            esc(p.name) +
            (myUid && p.uid === myUid ? ' <span class="lb-you">TÚ</span>' : '') +
            '</div>' +
            '<div class="lb-meta">récord ' +
            fmtDate(p.at) +
            '</div>' +
            '</div>' +
            '<div class="lb-nums"><div class="lb-best">' +
            p.kills +
            '<small>kills</small></div></div>';
          box.appendChild(row);
        });
      })
      .catch(() => {
        if (document.body.contains(box)) {
          box.innerHTML =
            '<div class="lb-empty lb-empty-sm">No se pudo cargar la clasificación global.</div>';
        }
      });
  }

  function renderRecords() {
    const body = $('genBody');
    body.innerHTML = '';
    const lb = SAVE.leaderboard();
    const prof = SAVE.getProfile();
    const players = lb.players || [];
    const runs = lb.runs || [];
    const cloudOn = !!(
      window.CLOUD &&
      typeof CLOUD.configured === 'function' &&
      CLOUD.configured()
    );

    /* El ranking online va primero: es la respuesta a "quién tiene la mejor
       marca". Si Firebase falla, la parte local sigue funcionando igual. */
    if (cloudOn) renderCloudBoard(body, prof);
    renderKillBoard(body);

    const head = document.createElement('div');
    head.className = 'lb-banner' + (cloudOn ? ' lb-banner-local' : '');
    head.innerHTML =
      '<div class="lb-banner-ico">🏆</div><div class="lb-banner-txt">' +
      '<div class="lb-banner-title">' +
      (cloudOn ? 'TU TABLA LOCAL' : 'RÉCORDS LOCALES') +
      '</div>' +
      '<div class="lb-banner-sub">Se guardan <b>solo en este dispositivo</b>. Tu nombre: <b>' +
      esc(prof.name) +
      '</b></div>' +
      '</div>';
    body.appendChild(head);

    if (lb.error) {
      const err = document.createElement('div');
      err.className = 'lb-empty lb-error';
      err.innerHTML =
        '<div class="lb-empty-ico">⚠️</div><div>No se pudo leer la tabla de récords.<br><span class="lb-empty-sub">Los datos locales no se han modificado. Vuelve a abrir esta pantalla o revisa el espacio de almacenamiento.</span></div>';
      body.appendChild(err);
      return;
    }

    const hasData = runs.length > 0 || players.some((p) => (p.games || 0) > 0 || (p.best || 0) > 0);
    if (!hasData) {
      const empty = document.createElement('div');
      empty.className = 'lb-empty';
      empty.innerHTML =
        '<div class="lb-empty-ico">🪁</div><div>Aún no hay récords en este dispositivo.<br><span class="lb-empty-sub">Termina tu primer vuelo y aparecerá aquí automáticamente.</span></div>';
      body.appendChild(empty);
    } else {
      const title = document.createElement('h3');
      title.className = 'lb-title';
      title.textContent = '🏅 CLASIFICACIÓN LOCAL';
      body.appendChild(title);

      const list = document.createElement('div');
      list.className = 'lb-list';
      players.forEach((p, i) => {
        const rank = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1;
        const row = document.createElement('div');
        row.className =
          'lb-row' + (i < 3 ? ' lb-top lb-top' + (i + 1) : '') + (p.me ? ' lb-me' : '');
        row.innerHTML =
          '<div class="lb-rank">' +
          rank +
          '</div>' +
          '<div class="lb-who">' +
          '<div class="lb-name">' +
          esc(p.name) +
          (p.me ? ' <span class="lb-you">TÚ</span>' : '') +
          '</div>' +
          '<div class="lb-meta">' +
          (p.games || 0) +
          ' vuelo' +
          ((p.games || 0) === 1 ? '' : 's') +
          ' · récord ' +
          fmtDate(p.bestDate) +
          '</div>' +
          '</div>' +
          '<div class="lb-nums">' +
          '<div class="lb-best">' +
          (p.best || 0) +
          '<small>pts</small></div>' +
          '<div class="lb-last">último ' +
          (p.last || 0) +
          '</div>' +
          '</div>';
        list.appendChild(row);
      });
      body.appendChild(list);

      if (runs.length) {
        const h2 = document.createElement('h3');
        h2.className = 'lb-title';
        h2.textContent = '✈️ MEJORES VUELOS';
        body.appendChild(h2);
        const rl = document.createElement('div');
        rl.className = 'lb-runs';
        runs.forEach((r, i) => {
          const row = document.createElement('div');
          row.className = 'lb-run' + (i === 0 ? ' lb-top1' : '');
          row.innerHTML =
            '<div class="lb-rank sm">' +
            (i + 1) +
            '</div>' +
            '<div class="lb-run-mid"><b>' +
            (r.score || 0) +
            ' pts</b>' +
            '<span>' +
            esc(MODE_LABEL[r.mode] || r.mode || 'Vuelo libre') +
            ' · ' +
            (r.pipes || 0) +
            ' tubos · ' +
            (r.dist || 0) +
            ' m</span></div>' +
            '<div class="lb-run-date">' +
            fmtDate(r.date) +
            '</div>';
          rl.appendChild(row);
        });
        body.appendChild(rl);
      }
    }

    /* ---- Récords completos por modo (historial separado de los vuelos) ---- */
    const matches = SAVE.getMatches ? SAVE.getMatches('all') : [];
    const logWrap = document.createElement('section');
    logWrap.className = 'lb-log';
    const logTitle = document.createElement('h3');
    logTitle.className = 'lb-title';
    logTitle.textContent = '🗂 RÉCORDS POR MODO';
    logWrap.appendChild(logTitle);

    if (!matches.length) {
      const emptyLog = document.createElement('div');
      emptyLog.className = 'lb-empty lb-empty-sm';
      emptyLog.innerHTML =
        '<div class="lb-empty-ico">📝</div><div>Aquí se guardará cada carrera con su modo, mapa y resultado.<br><span class="lb-empty-sub">Juega Libre, Con metas u Online y aparecerá automáticamente.</span></div>';
      logWrap.appendChild(emptyLog);
    } else {
      // Resumen por modo: cuántas carreras y la mejor marca
      const summary = document.createElement('div');
      summary.className = 'lb-mode-sum';
      const order = ['free', 'goal', 'pvp', 'challenge', 'duel', 'zen', 'boss', 'wind'];
      const used = [];
      matches.forEach((m) => {
        if (used.indexOf(m.mode) === -1) used.push(m.mode);
      });
      order.forEach((k) => {
        if (used.indexOf(k) !== -1) used.push(used.splice(used.indexOf(k), 1)[0]);
      });
      used.forEach((k) => {
        const list = matches.filter((m) => m.mode === k);
        const best = list.reduce((a, b) => (b.score > a ? b.score : a), 0);
        const chip = document.createElement('div');
        chip.className = 'lb-mode-chip' + (k === 'goal' ? ' goal' : k === 'pvp' ? ' online' : '');
        chip.innerHTML =
          '<b>' +
          esc(MODE_LABEL[k] || k) +
          '</b><span>' +
          list.length +
          ' · mejor ' +
          best +
          ' pts</span>';
        summary.appendChild(chip);
      });
      logWrap.appendChild(summary);

      const filters = document.createElement('div');
      filters.className = 'lb-filters';
      const fdefs = [
        ['all', 'Todos'],
        ['free', 'Libre'],
        ['goal', 'Con metas'],
        ['online', 'Online'],
        ['other', 'Otros'],
      ];
      const activeFilter = 'all';
      const listBox = document.createElement('div');
      listBox.className = 'lb-matches';

      const showMatches = (filter) => {
        const rows = matches.filter((m) => {
          if (filter === 'all') return true;
          if (filter === 'online') return m.online || m.mode === 'pvp';
          if (filter === 'goal') return m.mode === 'goal' || m.variant === 'goal';
          if (filter === 'free') return m.mode === 'free' && m.variant !== 'goal';
          return ['free', 'goal', 'pvp'].indexOf(m.mode) === -1;
        });
        listBox.innerHTML = '';
        if (!rows.length) {
          const none = document.createElement('div');
          none.className = 'lb-empty lb-empty-sm';
          none.innerHTML =
            '<div class="lb-empty-ico">🔎</div><div>No hay carreras con este filtro.</div>';
          listBox.appendChild(none);
          return;
        }
        rows.slice(0, 40).forEach((m) => {
          const row = document.createElement('div');
          row.className =
            'lb-match' +
            (m.mode === 'goal' ? ' lb-match-goal' : '') +
            (m.online ? ' lb-match-online' : '');
          const mapName = window.DAT && DAT.getMap ? DAT.getMap(m.map).name : m.map;
          const parts = (m.participants || [])
            .map(
              (p) =>
                '<span class="lb-part' +
                (p.online ? ' on' : '') +
                '">' +
                esc(p.name) +
                ' · ' +
                (p.pipes || 0) +
                ' tubos' +
                (p.finished ? ' 🏁' : '') +
                '</span>',
            )
            .join('');
          row.innerHTML =
            '<div class="lb-match-top"><b>' +
            esc(MODE_LABEL[m.mode] || m.mode) +
            '</b>' +
            '<span class="lb-match-score">' +
            (m.score || 0) +
            ' pts</span></div>' +
            '<div class="lb-match-result">' +
            esc(m.result || '') +
            '</div>' +
            '<div class="lb-match-meta">' +
            esc(mapName) +
            ' · ' +
            (m.pipes || 0) +
            ' tubos · ' +
            Math.round((m.time || 0) * 10) / 10 +
            ' s · ' +
            (m.dist || 0) +
            ' m · ' +
            fmtDate(m.date) +
            '</div>' +
            (parts ? '<div class="lb-match-parts">' + parts + '</div>' : '');
          listBox.appendChild(row);
        });
      };

      fdefs.forEach((f) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lb-chip' + (f[0] === activeFilter ? ' active' : '');
        b.textContent = f[1];
        b.onclick = () => {
          SND.sfx.click();
          filters.querySelectorAll('.lb-chip').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          showMatches(f[0]);
        };
        filters.appendChild(b);
      });
      logWrap.appendChild(filters);
      showMatches(activeFilter);
      logWrap.appendChild(listBox);
    }
    body.appendChild(logWrap);

    const note = document.createElement('div');
    note.className = 'panel-note lb-note';
    note.innerHTML = cloudOn
      ? '☁️ Solo se publica tu nombre, nivel y mejor marca. El progreso completo sigue guardado en este dispositivo y se sincroniza cuando hay conexión.'
      : 'ℹ️ Sin servidor ni cuentas: el ranking es de este navegador. Si borras los datos del sitio o usas otro dispositivo, la tabla no se comparte.';
    body.appendChild(note);
  }

  /* Ranking global opcional (Firebase Firestore). Si la nube está apagada,
     esta sección no se dibuja y la pantalla sigue siendo 100 % local. */
  function renderCloudBoard(body, prof) {
    const s = SAVE.get();
    const localBest = (s.stats && s.stats.best) || 0;
    const section = document.createElement('section');
    section.className = 'lb-cloud';
    section.innerHTML =
      '<div class="lb-cloud-head">' +
      '<div class="lb-cloud-title"><span aria-hidden="true">🌍</span><div><b>RÉCORDS ONLINE</b><small>Quién tiene la mejor marca</small></div></div>' +
      '<span class="lb-cloud-state" data-state="loading">Conectando…</span>' +
      '</div>' +
      '<div class="lb-cloud-me">Tu mejor marca: <b>' +
      localBest +
      ' pts</b><span>' +
      esc(prof.name) +
      '</span></div>' +
      '<div class="lb-list lb-cloud-list" aria-live="polite"></div>' +
      '<div class="lb-cloud-actions"><button class="btn btn-small lb-retry" type="button">Actualizar</button></div>';
    body.appendChild(section);

    const stateEl = section.querySelector('.lb-cloud-state');
    const list = section.querySelector('.lb-cloud-list');
    const retryBtn = section.querySelector('.lb-retry');
    let stopped = false;

    function setState(kind, text) {
      stateEl.setAttribute('data-state', kind);
      stateEl.textContent = text;
    }

    function empty(text, sub) {
      list.innerHTML =
        '<div class="lb-empty"><div class="lb-empty-ico">☁️</div><div>' +
        text +
        '<br><span class="lb-empty-sub">' +
        sub +
        '</span></div></div>';
    }

    function paint(rows, cached) {
      if (stopped) return;
      const noNet = typeof navigator !== 'undefined' && navigator.onLine === false;
      const stale = cached || noNet;
      list.innerHTML = '';
      if (!rows || !rows.length) {
        empty(
          'Aún no hay marcas online.',
          noNet
            ? 'Recupera la conexión y pulsa Reintentar.'
            : 'Termina un vuelo con puntos y aparecerás aquí.',
        );
        setState(
          stale ? 'offline' : 'ok',
          noNet ? 'Sin conexión' : cached ? 'Sin conexión · caché' : 'En vivo',
        );
        return;
      }
      rows.forEach(function (p, i) {
        const rank = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1;
        const row = document.createElement('div');
        row.className =
          'lb-row' + (i < 3 ? ' lb-top lb-top' + (i + 1) : '') + (p.me ? ' lb-me' : '');
        row.innerHTML =
          '<div class="lb-rank">' +
          rank +
          '</div>' +
          '<div class="lb-who">' +
          '<div class="lb-name">' +
          esc(p.name || 'Jugador') +
          (p.me ? ' <span class="lb-you">TÚ</span>' : '') +
          '</div>' +
          '<div class="lb-meta">Nivel ' +
          (p.level || 1) +
          ' · ' +
          (p.games || 0) +
          ' vuelo' +
          ((p.games || 0) === 1 ? '' : 's') +
          '</div>' +
          '</div>' +
          '<div class="lb-nums">' +
          '<div class="lb-best">' +
          (p.best || 0) +
          '<small>pts</small></div>' +
          '<div class="lb-last">último ' +
          (p.last || 0) +
          '</div>' +
          '</div>';
        list.appendChild(row);
      });
      setState(
        stale ? 'offline' : 'ok',
        noNet ? 'Sin conexión · última tabla' : cached ? 'Sin conexión · última tabla' : 'En vivo',
      );
    }

    function onError(err, cachedRows) {
      if (stopped) return;
      const rows =
        cachedRows ||
        (window.CLOUD && CLOUD.cachedLeaderboard ? CLOUD.cachedLeaderboard('global') : []);
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      retryBtn.textContent = 'Reintentar';
      retryBtn.disabled = false;
      if (rows.length) {
        paint(rows, true);
        setState('offline', offline ? 'Sin conexión' : 'Error de red · caché');
      } else {
        list.innerHTML = '';
        empty(
          offline ? 'No hay conexión.' : 'No se pudo cargar el ranking.',
          offline
            ? 'Puedes seguir jugando; tu marca se subirá al recuperar la red.'
            : 'Revisa tu conexión y pulsa Reintentar.',
        );
        setState(offline ? 'offline' : 'error', offline ? 'Sin conexión' : 'Error');
      }
    }

    function load() {
      if (stopped) return;
      retryBtn.disabled = true;
      retryBtn.textContent = 'Actualizando…';
      setState('loading', 'Conectando…');
      /* Si el navegador ya sabe que no hay red, no se lanza una consulta
         condenada a esperar: se muestra la última tabla y se deja reintentar. */
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        onError(
          new Error('Sin conexión'),
          window.CLOUD && CLOUD.cachedLeaderboard ? CLOUD.cachedLeaderboard('global') : [],
        );
        return;
      }
      try {
        if (typeof CLOUD.watchLeaderboard === 'function') {
          CLOUD.watchLeaderboard(
            'global',
            function (rows) {
              retryBtn.disabled = false;
              retryBtn.textContent = 'Actualizar';
              paint(rows, false);
            },
            25,
            onError,
          );
        } else {
          CLOUD.leaderboard('global', 25)
            .then(function (rows) {
              retryBtn.disabled = false;
              retryBtn.textContent = 'Actualizar';
              paint(rows, false);
            })
            .catch(onError);
        }
      } catch (e) {
        onError(e);
      }
    }

    retryBtn.onclick = function () {
      SND.sfx.click();
      retryBtn.disabled = true;
      retryBtn.textContent = 'Reintentando…';
      const done = function () {
        if (!stopped) load();
      };
      try {
        if (window.CLOUD && typeof CLOUD.retry === 'function')
          CLOUD.retry()
            .then(done)
            .catch(function (e) {
              onError(e);
            });
        else done();
      } catch (e) {
        onError(e);
      }
    };

    /* Muestra de inmediato la última tabla guardada, luego intenta la red. */
    let cachedRows = [];
    try {
      if (window.CLOUD && typeof CLOUD.cachedLeaderboard === 'function')
        cachedRows = CLOUD.cachedLeaderboard('global') || [];
    } catch (e) {
      cachedRows = [];
    }
    if (cachedRows.length) paint(cachedRows, true);
    load();

    /* Se detiene al salir de la pantalla para no dejar listeners vivos. */
    section.__stopCloud = function () {
      stopped = true;
      try {
        if (window.CLOUD && CLOUD.stopWatchLeaderboard) CLOUD.stopWatchLeaderboard();
      } catch (e) {}
    };
  }

  /* ---------- Cuenta: acceso, registro y sesión ---------- */
  function profileAccount(prof) {
    const panel = document.createElement('div');
    panel.className = 'profile-panel';
    const h = document.createElement('h3');
    panel.appendChild(h);

    const sess =
      window.CLOUD && typeof CLOUD.session === 'function'
        ? CLOUD.session()
        : { account: false, anonymous: false, signedIn: false, username: '' };

    if (sess.account) {
      h.textContent = '🔐 TU CUENTA';
      const line = document.createElement('div');
      line.className = 'profile-account-line';
      const ico = document.createElement('span');
      ico.className = 'profile-account-ico';
      ico.textContent = '👤';
      const info = document.createElement('div');
      info.className = 'profile-account-info';
      const uname = document.createElement('b');
      uname.textContent = sess.username || prof.name;
      const ok = document.createElement('span');
      ok.className = 'profile-ok';
      ok.textContent = 'Sesión iniciada';
      info.appendChild(uname);
      info.appendChild(ok);
      line.appendChild(ico);
      line.appendChild(info);
      panel.appendChild(line);

      const hint = document.createElement('div');
      hint.className = 'profile-hint';
      hint.textContent =
        'Tu nombre es tu usuario. Todo tu progreso (monedas, nivel, aves, Pase, récords…) se guarda en tu cuenta y se recupera al iniciar sesión en otro dispositivo.';
      panel.appendChild(hint);

      const actions = document.createElement('div');
      actions.className = 'profile-actions';
      const out = document.createElement('button');
      out.className = 'btn btn-ghost';
      out.textContent = '🚪 Cerrar sesión';
      out.onclick = () => {
        SND.sfx.click();
        confirmAction(
          'Cerrar sesión',
          'Tu progreso quedará guardado en tu cuenta. En este dispositivo seguirás pudiendo jugar, pero sin copia en la nube hasta que vuelvas a entrar.',
          async () => {
            out.disabled = true;
            const r = await CLOUD.logout();
            if (r && r.ok) {
              toast('Has cerrado sesión. Tu progreso sigue en tu cuenta.', 'good');
              setTimeout(() => {
                try {
                  location.reload();
                } catch (e) {}
              }, 400);
            } else {
              out.disabled = false;
              toast('No se pudo cerrar sesión. Inténtalo de nuevo.', 'warning');
            }
          },
        );
      };
      actions.appendChild(out);
      panel.appendChild(actions);
      return panel;
    }

    h.textContent = '🔐 INICIA SESIÓN O CREA TU CUENTA';
    const intro = document.createElement('div');
    intro.className = 'profile-hint';
    intro.textContent = sess.anonymous
      ? 'Estás jugando como invitado. Crea una cuenta para que tu nombre quede registrado y no perder tu progreso al cambiar de dispositivo.'
      : 'Inicia sesión para recuperar tu nombre, monedas, nivel y todo tu progreso en cualquier dispositivo.';
    panel.appendChild(intro);

    /* --- Entrar --- */
    const login = document.createElement('div');
    login.className = 'profile-account-block';
    login.innerHTML =
      '<div class="profile-field-label">Ya tengo cuenta</div>' +
      '<input class="profile-input" type="text" maxlength="16" autocomplete="username" placeholder="Usuario">' +
      '<input class="profile-input" type="password" maxlength="128" autocomplete="current-password" placeholder="Contraseña">' +
      '<div class="profile-msg"></div>' +
      '<div class="profile-actions"><button class="btn btn-primary">Entrar</button></div>';
    const loginUser = login.querySelectorAll('input')[0];
    const loginPass = login.querySelectorAll('input')[1];
    const loginMsg = login.querySelector('.profile-msg');
    const loginBtn = login.querySelector('button');
    loginUser.value = prof.name;
    let loginBusy = false;
    const doLogin = async () => {
      if (loginBusy) return;
      loginBusy = true;
      loginBtn.disabled = true;
      const old = loginBtn.textContent;
      loginBtn.textContent = '⏳ Entrando…';
      loginMsg.className = 'profile-msg';
      loginMsg.textContent = 'Comprobando tu cuenta…';
      try {
        const r = await CLOUD.login(loginUser.value, loginPass.value);
        if (!r.ok) {
          loginMsg.className = 'profile-msg bad';
          loginMsg.textContent = '❌ ' + r.msg;
          loginPass.value = '';
          SND.sfx.deny();
          return;
        }
        if (r.restored) return; // la nube recarga la página
        if (r.needsChoice) {
          accountChoice({ local: r.local, cloud: r.cloud, reason: 'login' });
          return;
        }
        toast('✅ Sesión iniciada como ' + r.username, 'good');
        SND.sfx.level();
        setTimeout(() => {
          try {
            location.reload();
          } catch (e) {}
        }, 400);
      } catch (err) {
        loginMsg.className = 'profile-msg bad';
        loginMsg.textContent = '❌ No se pudo iniciar sesión. Revisa tu conexión.';
        SND.sfx.deny();
      } finally {
        loginBusy = false;
        loginBtn.disabled = false;
        loginBtn.textContent = old;
      }
    };
    loginBtn.onclick = () => {
      SND.sfx.click();
      doLogin();
    };
    [loginUser, loginPass].forEach((el) =>
      el.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          SND.sfx.click();
          doLogin();
        }
      }),
    );
    panel.appendChild(login);

    const sep = document.createElement('div');
    sep.className = 'profile-sep';
    panel.appendChild(sep);

    /* --- Crear cuenta --- */
    const reg = document.createElement('div');
    reg.className = 'profile-account-block';
    reg.innerHTML =
      '<div class="profile-field-label">Crear cuenta nueva</div>' +
      '<input class="profile-input" type="text" maxlength="16" autocomplete="username" placeholder="Tu nombre de jugador">' +
      '<input class="profile-input" type="password" maxlength="128" autocomplete="new-password" placeholder="Contraseña (mínimo 6)">' +
      '<input class="profile-input" type="password" maxlength="128" autocomplete="new-password" placeholder="Repite la contraseña">' +
      '<div class="profile-msg"></div>' +
      '<div class="profile-actions"><button class="btn btn-play">Crear mi cuenta</button></div>' +
      '<div class="profile-warn">⚠️ Sin correo no hay recuperación de contraseña. Apunta tu usuario y contraseña en un lugar seguro.</div>';
    const regUser = reg.querySelectorAll('input')[0];
    const regPass = reg.querySelectorAll('input')[1];
    const regPass2 = reg.querySelectorAll('input')[2];
    const regMsg = reg.querySelector('.profile-msg');
    const regBtn = reg.querySelector('button');
    regUser.value = prof.name;
    let regBusy = false;
    const doRegister = async () => {
      if (regBusy) return;
      regMsg.className = 'profile-msg';
      if (regPass.value !== regPass2.value) {
        regMsg.className = 'profile-msg bad';
        regMsg.textContent = '❌ Las contraseñas no coinciden.';
        SND.sfx.deny();
        return;
      }
      regBusy = true;
      regBtn.disabled = true;
      const old = regBtn.textContent;
      regBtn.textContent = '⏳ Creando…';
      regMsg.textContent = 'Reservando tu nombre y creando la cuenta…';
      try {
        const r = await CLOUD.register(regUser.value, regPass.value);
        if (!r.ok) {
          regMsg.className = 'profile-msg bad';
          regMsg.textContent = '❌ ' + r.msg;
          SND.sfx.deny();
          return;
        }
        regMsg.className = 'profile-msg good';
        regMsg.textContent = '✅ Cuenta creada. Tu progreso ya está vinculado.';
        SND.sfx.level();
        toast(
          r.warning === 'name_taken'
            ? '⚠️ Cuenta creada, pero tu nombre está reservado por otro jugador.'
            : '✅ Cuenta creada como ' + r.username,
          r.warning === 'name_taken' ? 'warning' : 'good',
        );
        setTimeout(() => {
          try {
            location.reload();
          } catch (e) {}
        }, 600);
      } catch (err) {
        regMsg.className = 'profile-msg bad';
        regMsg.textContent = '❌ No se pudo crear la cuenta. Revisa tu conexión.';
        SND.sfx.deny();
      } finally {
        regBusy = false;
        regBtn.disabled = false;
        regBtn.textContent = old;
      }
    };
    regBtn.onclick = () => {
      SND.sfx.click();
      doRegister();
    };
    [regUser, regPass, regPass2].forEach((el) =>
      el.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          SND.sfx.click();
          doRegister();
        }
      }),
    );
    panel.appendChild(reg);

    return panel;
  }

  /* ---------- Perfil / identidad local ---------- */
  function renderProfile() {
    const body = $('genBody');
    body.innerHTML = '';
    const s = SAVE.get();
    const prof = SAVE.getProfile();

    const card = document.createElement('div');
    card.className = 'profile-card';
    card.innerHTML =
      '<div class="profile-avatar">🐤</div>' +
      '<div class="profile-id">' +
      '<div class="profile-name">' +
      esc(prof.name) +
      '</div>' +
      '<div class="profile-sub">ID ' +
      esc(String(prof.id).slice(-8)) +
      ' · desde ' +
      fmtDate(prof.created) +
      '</div>' +
      '</div>';
    body.appendChild(card);

    const stats = document.createElement('div');
    stats.className = 'profile-stats';
    stats.innerHTML =
      '<div class="profile-stat"><b>' +
      (s.stats.best || 0) +
      '</b><span>🏆 Récord</span></div>' +
      '<div class="profile-stat"><b>' +
      (s.stats.flights || 0) +
      '</b><span>✈️ Vuelos</span></div>' +
      '<div class="profile-stat"><b>' +
      SAVE.shieldCount() +
      '</b><span>🛡️ Guardados</span></div>' +
      '<div class="profile-stat"><b>' +
      s.coins +
      '</b><span>🪙 Monedas</span></div>';
    body.appendChild(stats);
    {
      const ab = document.createElement('button');
      ab.className = 'btn btn-play';
      ab.style.cssText = 'width:100%;margin:6px 0 10px';
      const ai = SAVE.albumInfo();
      ab.textContent = '📖 Álbum de hallazgos (' + ai.reduce((a, x) => a + x.have, 0) + '/' + ai.reduce((a, x) => a + x.total, 0) + ')';
      ab.onclick = () => {
        SND.sfx.click();
        openGeneric('album');
      };
      body.appendChild(ab);
    }

    const sess =
      window.CLOUD && typeof CLOUD.session === 'function'
        ? CLOUD.session()
        : { account: false, anonymous: false, signedIn: false, username: '' };
    body.appendChild(profileAccount(prof));

    const sh = document.createElement('div');
    sh.className = 'profile-panel';
    sh.innerHTML =
      '<h3>🛡️ INVENTARIO DE ESCUDOS</h3>' +
      '<div class="profile-shield-line"><span class="profile-shield-ico">🛡️</span><b>' +
      SAVE.shieldCount() +
      '</b><span>guardado' +
      (SAVE.shieldCount() === 1 ? '' : 's') +
      '</span></div>' +
      '<div class="profile-hint">Los escudos comprados se acumulan aquí y no tienen tope, pero cada partida solo puede gastar <b>1</b> al bloquear un choque (tubo, enemigo o suelo). Si no lo usas, sigue guardado para otro vuelo. Los 🛡️ que recoges durante la partida son aparte: se acumulan solo en ese vuelo, se gastan antes que los guardados y desaparecen al terminar.</div>';
    body.appendChild(sh);

    // Cupones canjeables publicados desde el panel de admin (código promo).
    const cp = document.createElement('div');
    cp.className = 'profile-panel';
    cp.innerHTML =
      '<h3>🎟️ CANJEAR CÓDIGO</h3>' +
      '<div class="coupon-row">' +
      '<input id="couponInput" class="coupon-input" maxlength="24" placeholder="Ej: VERANO2026" />' +
      '<button class="btn" id="couponBtn">Canjear</button>' +
      '</div>' +
      '<div class="profile-hint">Códigos promocionales publicados por el equipo del juego: eventos, colaboraciones o regalos puntuales.</div>';
    body.appendChild(cp);
    const couponBtn = cp.querySelector('#couponBtn');
    const couponInput = cp.querySelector('#couponInput');
    couponBtn.onclick = async () => {
      const code = couponInput.value.trim();
      if (!code) return;
      if (!window.CLOUD || typeof CLOUD.redeemCoupon !== 'function') {
        toast('Necesitas conexión para canjear un código', 'warning');
        return;
      }
      couponBtn.disabled = true;
      couponBtn.textContent = 'Canjeando…';
      try {
        const res = await CLOUD.redeemCoupon(code);
        if (!res || !res.ok) {
          toast('⚠️ ' + ((res && res.msg) || 'No se pudo canjear ese código'), 'warning');
          return;
        }
        const applied =
          typeof SAVE.applyCouponResult === 'function' ? SAVE.applyCouponResult(res) : null;
        const bits = [];
        if (applied && applied.coins) bits.push('+' + applied.coins + ' 🪙');
        if (applied && applied.xp) bits.push('+' + applied.xp + ' XP');
        if (applied && applied.items && applied.items.length) bits.push(applied.items.join(', '));
        toast('🎉 Código canjeado: ' + (bits.join(' · ') || '¡listo!'), 'good');
        couponInput.value = '';
        if (UI.refreshHome) UI.refreshHome();
      } catch (e) {
        toast('No se pudo canjear. Intenta de nuevo.', 'warning');
      } finally {
        couponBtn.disabled = false;
        couponBtn.textContent = 'Canjear';
      }
    };

    const note = document.createElement('div');
    note.className = 'panel-note';
    const cloudProfile = !!(
      window.CLOUD &&
      typeof CLOUD.configured === 'function' &&
      CLOUD.configured()
    );
    note.innerHTML = sess.account
      ? '☁️ Cuenta vinculada: tu nombre y todo tu progreso se guardan en tu cuenta y se restauran al iniciar sesión en cualquier dispositivo. La copia local de este navegador se mantiene como respaldo.'
      : cloudProfile
        ? '☁️ Perfil con Firebase opcional: se usa una sesión anónima (sin correo ni contraseña). El progreso local sigue guardándose en este dispositivo y se sincroniza cuando hay conexión.'
        : '🔒 Perfil local sin cuentas ni contraseñas. El nombre y el récord viven en este navegador; si borras los datos del sitio, se pierden. No se envía nada a ningún servidor.';
    body.appendChild(note);
  }

  /* ---------- INVENTARIO ---------- */
  function renderInventory(initialCat) {
    const body = $('genBody');
    body.innerHTML = '';
    const s = SAVE.get();

    const head = document.createElement('div');
    head.className = 'inv-head';
    head.innerHTML =
      '<div class="inv-wallet"><span class="coin-ico"></span><b>' +
      s.coins +
      '</b><span>monedas</span></div>' +
      '<div class="inv-wallet"><span class="parts-ico">🔩</span><b>' +
      SAVE.partsCount() +
      '</b><span>piezas</span></div>' +
      '<div class="inv-wallet"><span>🛡️</span><b>' +
      SAVE.shieldCount() +
      '</b><span>escudos</span></div>';
    body.appendChild(head);

    /* Panel "Tu equipo": vista grande del ave + 3 casillas de herramientas */
    const loadout = document.createElement('div');
    loadout.className = 'inv-loadout';
    const lcv = document.createElement('canvas');
    lcv.width = 220;
    lcv.height = 130;
    lcv.className = 'inv-lcv';
    const ltxt = document.createElement('div');
    ltxt.className = 'inv-ltxt';
    const slotsBox = document.createElement('div');
    slotsBox.className = 'inv-slots';
    loadout.appendChild(lcv);
    loadout.appendChild(ltxt);
    loadout.appendChild(slotsBox);
    body.appendChild(loadout);
    let previewSel = null; // { skin?, hat?, fx? } lo que se está probando

    function drawBirdPrev(c, w, h, o, r) {
      const sk = o.skin ? DAT.getSkin(o.skin) : DAT.getSkin(s.skin);
      const hatId = o.hat !== undefined ? o.hat : s.hat;
      const fx = o.fx ? DAT.getFx(o.fx) : DAT.getFx(s.fx);
      c.clearRect(0, 0, w, h);
      if (fx && fx.color) {
        c.fillStyle = fx.color;
        for (let i = 1; i <= 5; i++) {
          c.globalAlpha = 0.2;
          c.beginPath();
          c.arc(w / 2 - r * 0.6 - i * r * 0.62, h / 2 + (i % 2 ? 4 : -3), r * (0.95 - i * 0.14), 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }
      ENTS.drawBird(c, w / 2 + r * 0.3, h / 2 + 2, {
        skin: sk,
        hat: hatId,
        t: 1.2,
        wingPhase: 1.1,
        squash: 1,
        rot: 0,
        r: r,
        stage: SAVE.skinStage(sk.id),
        golden: !!sk.golden,
      });
    }

    function pv(sel, r) {
      const f = (c, w, h) => drawBirdPrev(c, w, h, Object.assign({ fx: 'fx-none' }, sel), r || 20);
      f.pick = sel;
      return f;
    }

    function drawLoadout() {
      const c = lcv.getContext('2d');
      drawBirdPrev(c, lcv.width, lcv.height, previewSel || {}, 30);
      const sk = DAT.getSkin(previewSel && previewSel.skin ? previewSel.skin : s.skin);
      const hid = previewSel && previewSel.hat !== undefined ? previewSel.hat : s.hat;
      const ht = hid ? DAT.getHat(hid) : null;
      const fxo = DAT.getFx(previewSel && previewSel.fx ? previewSel.fx : s.fx);
      ltxt.innerHTML =
        '<b>' + (previewSel ? '👀 Probando' : '✔ Tu equipo') + '</b>' +
        '<span>🐤 ' + esc(sk.name) + '</span>' +
        '<span>🎩 ' + esc(ht ? ht.name : 'Sin sombrero') + '</span>' +
        '<span>💫 ' + esc(fxo ? fxo.name : 'Sin estela') + '</span>';
      slotsBox.innerHTML = '';
      const eq = SAVE.toolEquipList();
      const maxT = SAVE.MAX_TOOL_EQUIP || 3;
      const title = document.createElement('div');
      title.className = 'inv-slots-t';
      title.textContent = '🛠 Herramientas equipadas ' + eq.length + '/' + maxT;
      slotsBox.appendChild(title);
      const row = document.createElement('div');
      row.className = 'inv-slot-row';
      for (let i = 0; i < maxT; i++) {
        const t = eq[i] ? DAT.TOOLS.find((x) => x.key === eq[i]) : null;
        const b = document.createElement('button');
        b.className = 'inv-slot' + (t ? ' full' : '');
        if (t) {
          const d = SAVE.toolDurInfo(t.key);
          b.innerHTML =
            '<span class="is-ico">' + t.icon + '</span><span class="is-n">' + esc(t.name) + '</span>' +
            '<span class="td-bar inv-dur' + (d.broken ? ' broken' : d.pct <= 25 ? ' low' : '') + '"><i style="width:' + d.pct + '%"></i></span>';
          b.onclick = () => {
            SAVE.unequipTool(t.key);
            SND.sfx.click();
            toast(t.name + ' guardada en la bolsa', 'info');
            drawLoadout();
            drawGrid();
          };
        } else {
          b.innerHTML = '<span class="is-ico">＋</span><span class="is-n">Libre</span>';
          b.onclick = () => {
            active = 'tools';
            SND.sfx.click();
            drawTabs();
            drawGrid();
          };
        }
        row.appendChild(b);
      }
      slotsBox.appendChild(row);
    }

    const cats = [
      ['all', '📦', 'Todo'],
      ['skins', '🐤', 'Aves'],
      ['hats', '🎩', 'Sombreros'],
      ['fx', '💫', 'Estelas'],
      ['maps', '🗺', 'Mapas'],
      ['tools', '🛠', 'Herramientas'],
    ];
    let active = initialCat && cats.some((c) => c[0] === initialCat) ? initialCat : 'all';
    panelTab.inventory = active;
    const tabs = document.createElement('div');
    tabs.className = 'tabs shop-tabs';
    const tabEls = [];
    const grid = document.createElement('div');
    grid.className = 'inv-grid';
    const history = document.createElement('div');
    history.className = 'inv-history';

    function drawTabs() {
      tabs.innerHTML = '';
      tabEls.length = 0;
      cats.forEach((c) => {
        const b = document.createElement('button');
        b.className = 'tab' + (c[0] === active ? ' active' : '');
        b.innerHTML =
          '<span class="tab-ico">' + c[1] + '</span><span class="tab-t">' + c[2] + '</span>';
        b.onclick = () => {
          active = panelTab.inventory = c[0];
          SND.sfx.click();
          drawTabs();
          drawGrid();
        };
        tabEls.push(b);
        tabs.appendChild(b);
      });
    }

    function card(emoji, name, sub, equipped, actions, opts) {
      opts = opts || {};
      const d = document.createElement('div');
      d.className = 'inv-card' + (equipped ? ' equipped' : '') + (opts.wide ? ' wide' : '');
      let ico;
      if (typeof emoji === 'function') {
        if (emoji.pick && !opts.onPick)
          opts.onPick = () => {
            previewSel = emoji.pick;
            drawLoadout();
            lcv.scrollIntoView && lcv.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          };
        ico = document.createElement('canvas');
        ico.width = 112;
        ico.height = 76;
        ico.className = 'inv-pv';
        emoji(ico.getContext('2d'), ico.width, ico.height);
        if (opts.onPick) {
          ico.title = 'Toca para ver cómo se ve';
          ico.onclick = () => {
            SND.sfx.click();
            opts.onPick();
          };
        }
        d.appendChild(ico);
      } else {
        const e = document.createElement('div');
        e.className = 'inv-ico';
        e.textContent = emoji;
        d.appendChild(e);
      }
      const tx = document.createElement('div');
      tx.className = 'inv-txt';
      tx.innerHTML = '<b>' + esc(name) + '</b><span>' + sub + '</span>';
      d.appendChild(tx);
      if (equipped) {
        const q = document.createElement('span');
        q.className = 'inv-eq';
        q.textContent = '✔ En uso';
        d.appendChild(q);
      }
      if (actions && actions.length) {
        const row = document.createElement('div');
        row.className = 'inv-actions';
        actions.forEach((a) => {
          const b = document.createElement('button');
          b.className = 'chip ' + (a.style || '');
          b.innerHTML = a.label;
          b.onclick = () => {
            SND.sfx.click();
            a.cb();
          };
          row.appendChild(b);
        });
        d.appendChild(row);
      }
      return d;
    }

    // Dentro de cada categoría, los exclusivos primero y con su propio título.
    function split(list, name, cb) {
      const special = list.filter(DAT.isSpecial);
      const normal = list.filter((i) => !DAT.isSpecial(i));
      [[special, '💎 ' + name + ' · exclusivos', ' excl'], [normal, name, '']].forEach((g) => {
        if (!g[0].length) return;
        const h = document.createElement('div');
        h.className = 'shop-sec inv-sec' + (g[2] ? ' shop-sec-excl' : '');
        h.textContent = g[1] + ' · ' + g[0].length;
        grid.appendChild(h);
        g[0].forEach((it) => {
          const before = grid.lastChild;
          cb(it);
          if (g[2] && grid.lastChild !== before) grid.lastChild.classList.add('excl');
        });
      });
    }

    function drawGrid() {
      grid.innerHTML = '';
      let shown = 0;
      drawLoadout();
      if (active === 'all' || active === 'skins') {
        const list = s.skinsOwned.map((o) => DAT.getSkin(o.id)).filter(Boolean);
        split(list, 'Aves', (it) => {
          shown++;
          grid.appendChild(
            card(
              pv({ skin: it.id, hat: null }),
              it.name,
              esc(it.desc || '') + (it.golden ? ' ✨' : ''),
              s.skin === it.id,
              s.skin === it.id
                ? []
                : [
                    {
                      label: 'Usar',
                      cb: () => {
                        SAVE.equip('skin', it.id);
                        SND.sfx.click();
                        drawTabs();
                        drawGrid();
                        refreshHome();
                      },
                    },
                  ],
            ),
          );
        });
      }
      if (active === 'all' || active === 'hats') {
        const list = s.hatsOwned.map((o) => DAT.getHat(o.id)).filter(Boolean);
        if (!list.length)
          grid.appendChild(emptyNote('Aún no tienes sombreros. Se compran en la tienda.'));
        split(list, 'Sombreros', (it) => {
          shown++;
          grid.appendChild(
            card(
              pv({ hat: it.id }),
              it.name,
              'Sombrero',
              s.hat === it.id,
              s.hat === it.id
                ? [
                    {
                      label: 'Quitar',
                      cb: () => {
                        s.hat = null;
                        SAVE.save();
                        drawGrid();
                        refreshHome();
                      },
                    },
                  ]
                : [
                    {
                      label: 'Usar',
                      cb: () => {
                        SAVE.equip('hat', it.id);
                        drawGrid();
                        refreshHome();
                      },
                    },
                  ],
            ),
          );
        });
      }
      if (active === 'all' || active === 'fx') {
        const list = s.fxOwned.map((o) => DAT.getFx(o.id)).filter(Boolean);
        split(list, 'Estelas', (it) => {
          shown++;
          grid.appendChild(
            card(
              pv({ fx: it.id }),
              it.name,
              'Estela',
              s.fx === it.id,
              s.fx === it.id
                ? []
                : [
                    {
                      label: 'Usar',
                      cb: () => {
                        SAVE.equip('fx', it.id);
                        drawGrid();
                        refreshHome();
                      },
                    },
                  ],
            ),
          );
        });
      }
      if (active === 'all' || active === 'maps') {
        const list = s.mapsOwned.map((o) => DAT.getMap(o.id)).filter(Boolean);
        split(list, 'Mapas', (it) => {
          shown++;
          grid.appendChild(
            card(
              (c, w, h) => {
                c.clearRect(0, 0, w, h);
                const m = it.sky || it.colors || null;
                const g = c.createLinearGradient(0, 0, 0, h);
                const top = (it.bg && it.bg[0]) || (Array.isArray(m) && m[0]) || '#5aa9ff';
                const bot = (it.bg && it.bg[1]) || (Array.isArray(m) && m[1]) || '#b6e3ff';
                g.addColorStop(0, top);
                g.addColorStop(1, bot);
                c.fillStyle = g;
                c.fillRect(0, 0, w, h);
                c.font = '34px serif';
                c.textAlign = 'center';
                c.textBaseline = 'middle';
                c.fillText(it.icon || '🗺', w / 2, h / 2 + 2);
              },
              it.name,
              'Escenario',
              s.map === it.id,
              s.map === it.id
                ? []
                : [
                    {
                      label: 'Usar',
                      cb: () => {
                        if (remoteConfig && remoteConfig.maintenanceMaps) {
                          toast(
                            remoteConfig.maintenanceMsg ||
                              'Los mapas están en mantenimiento. Vuelve en un rato.',
                            'warning',
                          );
                          return;
                        }
                        SAVE.equip('map', it.id);
                        drawGrid();
                        refreshHome();
                      },
                    },
                  ],
            ),
          );
        });
      }
      if (active === 'all' || active === 'tools') {
        const repairables = DAT.TOOLS.filter(
          (t) => SAVE.itemCount(t.key) > 0 && SAVE.toolDurInfo(t.key).missing > 0,
        );
        if (repairables.length) {
          const total = repairables.reduce((acc, t) => acc + SAVE.toolRepairCost(t.key), 0);
          const box = document.createElement('div');
          box.className = 'inv-repair-all';
          const allBtn = document.createElement('button');
          allBtn.className = 'chip chip-repair';
          allBtn.textContent = '🔧 Reparar todas (' + repairables.length + ') · ' + total + ' 🪙';
          allBtn.onclick = () => {
            SND.sfx.click();
            confirmAction(
              'Reparar herramientas',
              'Se intentarán reparar ' +
                repairables.length +
                ' herramienta' +
                (repairables.length === 1 ? '' : 's') +
                ' por ' +
                total +
                ' 🪙 en total.\nSaldo actual: ' +
                SAVE.get().coins +
                ' 🪙. Si no alcanza, se repararán solo las que puedas pagar.',
              () => {
                let spent = 0,
                  done = 0;
                repairables.forEach((t) => {
                  const r = SAVE.repairTool(t.key);
                  if (r.ok) {
                    spent += r.price;
                    done++;
                  }
                });
                if (!done) {
                  SND.sfx.deny();
                  toast('No tienes monedas suficientes para reparar 💤', '');
                  return;
                }
                SND.sfx.buy();
                toast(
                  '🔧 ' +
                    done +
                    ' herramienta' +
                    (done === 1 ? '' : 's') +
                    ' reparada' +
                    (done === 1 ? '' : 's') +
                    ' · -' +
                    spent +
                    ' 🪙',
                  'good',
                );
                keepPlace(() => renderInventory(active));
                refreshHome();
              },
            );
          };
          box.appendChild(allBtn);
          grid.appendChild(box);
        }
        split(DAT.TOOLS.filter((t) => SAVE.itemCount(t.key)), 'Herramientas', (t) => {
          const count = SAVE.itemCount(t.key);
          shown++;
          const d = SAVE.toolDurInfo(t.key);
          const lv = SAVE.toolLevel(t.key);
          const sub =
            (d.broken ? '🔧 Rota · ' : '🔧 ' + Math.round(d.cur) + '/' + d.max + ' · ') +
            (t.permanent ? '♾ permanente' : 'x' + count) +
            (lv ? ' · ⭐' + lv : '') +
            ' · ' +
            (SAVE.toolModeVal(t.key) === 'manual' ? 'manual' : 'auto');
          const acts = [];
          if (d.missing > 0) {
            acts.push({
              label: '🔧 Reparar · ' + SAVE.toolRepairCost(t.key),
              style: 'chip-repair',
              cb: () =>
                confirmAction(
                  'Reparar ' + t.name,
                  'Coste: ' +
                    SAVE.toolRepairCost(t.key) +
                    ' 🪙 · Saldo: ' +
                    SAVE.get().coins +
                    ' 🪙\nRecuperará ' +
                    Math.round(d.missing) +
                    ' puntos de durabilidad.',
                  () => {
                    const r = SAVE.repairTool(t.key);
                    if (!r.ok) {
                      SND.sfx.deny();
                      toast(
                        r.msg === 'no_money'
                          ? 'No tienes suficientes monedas 💤'
                          : 'No necesita reparación',
                        '',
                      );
                      return;
                    }
                    SND.sfx.buy();
                    toast('🔧 ' + t.name + ' reparada · -' + r.price + ' 🪙', 'good');
                    keepPlace(() => renderInventory(active));
                    refreshHome();
                  },
                ),
            });
          }
          if (DAT.isSpecial(t)) {
            // La Reliquia no se vende en la tienda: su mejora se gestiona aquí.
            const tlv = SAVE.toolLevel(t.key);
            if (tlv < DAT.TOOL_MAX_LEVEL) {
              acts.push({
                label:
                  '⬆ Nv ' +
                  tlv +
                  '→' +
                  (tlv + 1) +
                  ' · ' +
                  SAVE.toolUpPrice(t.key) +
                  ' 🪙' +
                  (SAVE.toolUpParts(t.key) ? ' + ' + SAVE.toolUpParts(t.key) + ' 🔩' : ''),
                cb: () => {
                  const st = SAVE.toolStats(t.key);
                  confirmAction(
                    'Mejorar ' + t.name,
                    'Nivel ' +
                      st.now.level +
                      ' → ' +
                      st.next.level +
                      '\n' +
                      'Durabilidad máx: ' +
                      st.now.max +
                      ' → ' +
                      st.next.max +
                      '\n' +
                      'Coste: ' +
                      st.price +
                      ' 🪙' +
                      (st.parts ? ' + ' + st.parts + ' 🔩' : '') +
                      '\n' +
                      'Tienes: ' +
                      SAVE.get().coins +
                      ' 🪙 · ' +
                      SAVE.partsCount() +
                      ' 🔩',
                    () => {
                      const res = SAVE.upToolLevel(t.key);
                      if (!res.ok) {
                        SND.sfx.deny();
                        if (res.msg === 'no_parts')
                          toast('Faltan piezas 🔩 (' + res.parts + ' necesarias)', '');
                        else toast('No tienes suficientes monedas 💤', '');
                        return;
                      }
                      SND.sfx.buy();
                      FX.confetti(400, 150);
                      toast(
                        '⬆ ' + t.name + ' nivel ' + res.level + ' · durabilidad ' + res.max,
                        'good',
                      );
                      keepPlace(() => renderInventory(active));
                      refreshHome();
                    },
                  );
                },
              });
            }
          } else {
            acts.push({
              label: '⬆ Mejorar',
              cb: () => openGeneric('shop', 'tools'),
            });
          }
          const eqd = SAVE.toolEquipped(t.key);
          acts.unshift({
            label: eqd ? '✖ Quitar del equipo' : '✔ Equipar',
            style: eqd ? '' : 'chip-repair',
            cb: () => {
              if (eqd) {
                SAVE.unequipTool(t.key);
                toast(t.name + ' guardada en la bolsa', 'info');
              } else {
                const r = SAVE.equipTool(t.key);
                if (!r.ok) {
                  SND.sfx.deny();
                  toast('Solo puedes llevar ' + SAVE.MAX_TOOL_EQUIP + ' herramientas distintas. Quita una primero.', 'warning');
                  return;
                }
                SND.sfx.buy();
                toast('✔ ' + t.name + ' equipada', 'good');
              }
              refreshHome();
              drawGrid();
            },
          });
          acts.push({
            label: SAVE.toolModeVal(t.key) === 'manual' ? '🅰 Pasar a auto' : '👆 Pasar a manual',
            cb: () => {
              SAVE.setToolMode(t.key, SAVE.toolModeVal(t.key) === 'manual' ? 'auto' : 'manual');
              drawGrid();
            },
          });
          const c = card(t.icon, t.name, esc(t.desc || '') + '<br>' + sub, eqd, acts, { wide: true });
          if (eqd) {
            const q = c.querySelector('.inv-eq');
            if (q) q.textContent = '✔ Equipada';
          }
          c.classList.add('inv-tool');
          const bar = document.createElement('div');
          bar.className = 'td-bar inv-dur' + (d.broken ? ' broken' : d.pct <= 25 ? ' low' : '');
          bar.innerHTML = '<i style="width:' + d.pct + '%"></i>';
          c.appendChild(bar);
          grid.appendChild(c);
        });
        if (!shown)
          grid.appendChild(
            emptyNote('No tienes herramientas. Cómpralas en Tienda → Herramientas.'),
          );
      }
      if (active === 'all') {
        const eggs = SAVE.eggIncubating();
        if (eggs.length) {
          const box = document.createElement('div');
          box.className = 'inv-sub';
          box.innerHTML = '<h3>🥚 INCUBADORA</h3>';
          eggs.forEach((e) => {
            const line = document.createElement('div');
            line.className = 'inv-line';
            line.innerHTML =
              '<span>🥚 ' +
              esc((DAT.getEgg(e.id) || {}).name || 'Huevo') +
              '</span><span>' +
              (e.done ? '🐣 listo' : fmtLeft(e.leftMs)) +
              '</span>';
            box.appendChild(line);
          });
          grid.appendChild(box);
        }
        const dec = s.nest.decorOwned || [];
        if (dec.length) {
          const box = document.createElement('div');
          box.className = 'inv-sub';
          box.innerHTML = '<h3>🪺 DECORACIÓN</h3>';
          dec.forEach((id) => {
            const d = DAT.getDecor(id);
            if (!d) return;
            const line = document.createElement('div');
            line.className = 'inv-line';
            line.innerHTML = '<span>' + esc(d.name) + '</span><span>' + esc(d.cat) + '</span>';
            box.appendChild(line);
          });
          grid.appendChild(box);
        }
      }
      if (!shown && active !== 'all') grid.appendChild(emptyNote('Nada por aquí todavía.'));
    }

    function emptyNote(txt) {
      const d = document.createElement('div');
      d.className = 'panel-note';
      d.textContent = txt;
      return d;
    }

    function drawHistory() {
      const list = SAVE.getHistory();
      history.innerHTML = '<h3>🧾 HISTORIAL RECIENTE</h3>';
      if (!list.length) {
        history.innerHTML += '<div class="panel-note">Sin compras ni mejoras todavía.</div>';
        return;
      }
      list.slice(0, 12).forEach((h) => {
        const row = document.createElement('div');
        row.className = 'hist-row h-' + (h.k || 'otros');
        const ico =
          h.k === 'mejora' ? '⬆' : h.k === 'reparacion' ? '🔧' : h.k === 'rotura' ? '💥' : '🛒';
        row.innerHTML =
          '<span class="hist-ico">' +
          ico +
          '</span><span class="hist-name">' +
          esc(h.n) +
          '</span>' +
          '<span class="hist-d">' +
          esc(h.d || '') +
          '</span><span class="hist-t">' +
          fmtDate(h.t) +
          '</span>';
        history.appendChild(row);
      });
    }

    drawTabs();
    body.appendChild(tabs);
    body.appendChild(grid);
    body.appendChild(history);
    drawGrid();
    drawHistory();

    const note = document.createElement('div');
    note.className = 'panel-note';
    note.textContent =
      'Las herramientas rotas no se consumen ni se pierden: sigue en tu bolsa hasta que la repares. El desgaste baja con cada uso y la mejora aumenta la durabilidad máxima.';
    body.appendChild(note);
  }

  /* ---------- ESTADÍSTICAS ---------- */
  function renderStats() {
    const body = $('genBody');
    body.innerHTML = '';
    const s = SAVE.get();
    const st = s.stats || {};
    const numOr = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
    const mins = Math.floor(numOr(st.timePlayed) / 60);
    const timeTxt =
      mins >= 60 ? Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min' : mins + ' min';
    const rows = [
      ['🏆 Mejor puntuación', numOr(st.best)],
      ['✈️ Vuelos', numOr(st.flights)],
      ['🎯 Tubos superados', numOr(st.pipes)],
      ['📏 Distancia total', Math.floor(numOr(st.dist)) + ' m'],
      ['🪙 Monedas recogidas', numOr(st.coinsGot)],
      ['💸 Monedas gastadas', numOr(st.spent)],
      ['🛠 Herramientas usadas', numOr(st.toolsUsed)],
      ['👆 Herramientas manuales', numOr(st.manualUses)],
      ['⬆ Mejoras compradas', numOr(st.upgs)],
      ['🔧 Reparaciones', numOr(st.toolsRepaired)],
      ['🔩 Piezas ganadas', numOr(st.partsEarned)],
      ['🛡 Escudos absorbidos', numOr(st.shieldAbsorbed)],
      ['👾 Enemigos esquivados', numOr(st.enemiesGot)],
      ['🌟 Poderes recogidos', numOr(st.powersGot)],
      ['🏅 Logros', (s.achieved || []).length],
      ['📋 Misiones completadas', numOr(st.missionsDone)],
      ['🌙 Desafíos jugados', numOr(st.challengePlayed)],
      ['⚔️ Duelos ganados', numOr(st.duelWins)],
      ['👹 Jefes derrotados', numOr(st.bossDefeated)],
      ['💨 Tramos de viento', numOr(st.windZones)],
      ['🧘 Mejor marca Zen', numOr(st.zenBest) + ' m'],
      ['⏱ Tiempo de vuelo', timeTxt],
    ];

    const grid = document.createElement('div');
    grid.className = 'stats-cards';
    rows.forEach((r) => {
      const d = document.createElement('div');
      d.className = 'stat-card';
      d.innerHTML = '<span class="sc-l">' + r[0] + '</span><b class="sc-v">' + r[1] + '</b>';
      grid.appendChild(d);
    });
    body.appendChild(grid);

    const top = document.createElement('div');
    top.className = 'inv-sub';
    top.innerHTML = '<h3>🏅 TUS MEJORES VUELOS</h3>';
    const best3 = (s.best3 || []).slice(0, 3);
    if (!best3.length)
      top.innerHTML += '<div class="panel-note">Juega tu primer vuelo para ver marcas aquí.</div>';
    best3.forEach((r, i) => {
      const line = document.createElement('div');
      line.className = 'inv-line';
      line.innerHTML =
        '<span>' + (i + 1) + '. ' + r.score + ' pts</span><span>' + fmtDate(r.t) + '</span>';
      top.appendChild(line);
    });
    body.appendChild(top);

    const note = document.createElement('div');
    note.className = 'panel-note';
    note.textContent =
      'Estas cifras salen directamente del progreso guardado en este navegador. Se actualizan al terminar cada vuelo.';
    body.appendChild(note);
  }

  /* ---------- NOVEDADES: noticias, información y eventos nuevos ----------
     Mezcla tres fuentes: lo que publica el panel (announcements), los eventos
     activos y el aviso global del panel, más las notas de versión locales. */
  const RELEASE_NOTES = [
    {
      id: 'rel-3.32.0',
      type: 'update',
      icon: '🛠️',
      title: 'Versión 3.32: ajustes del mundo desde el panel',
      body: 'El equipo puede apagar clima, ciclo de día y noche, fauna o corrientes de aire en todos los dispositivos si hace falta. Mejoras internas y de estabilidad.',
      createdAt: Date.UTC(2026, 11, 25),
      link: '',
    },
    {
      id: 'rel-3.31.0',
      type: 'update',
      icon: '🌙',
      title: 'Versión 3.31: día y noche, estelas y más vida',
      body: 'Ciclo de día y noche mientras vuelas (atardecer, luna, luciérnagas), estelas distintas por efecto (hojas, burbujas, polvo, brasas), muerte con plumas y cámara lenta, halo al revivir, golpes de zoom y jefes más dramáticos.',
      createdAt: Date.UTC(2026, 11, 25),
      link: '',
    },
    {
      id: 'rel-3.30.0',
      type: 'update',
      icon: '🌦️',
      title: 'Versión 3.30: clima, fauna y álbum',
      body: 'Clima dinámico (lluvia, tormenta, niebla, nieve), 4 capas de fondo, tubos que envejecen, aves con plumaje, fauna que huye de ti, corrientes de aire, álbum de hallazgos, celebraciones, sonido ambiente por mapa y modo ahorro.',
      createdAt: Date.UTC(2026, 11, 25),
      link: '',
    },
    {
      id: 'rel-3.29.0',
      type: 'update',
      icon: '🪺',
      title: 'Nido renovado y nueva mecánica: Roce',
      body: 'El nido ahora cambia con la hora real (amanecer, día, atardecer y noche con luna, estrellas y luciérnagas), con rayos de luz, mariposa, hierba que se mece, resplandor bajo el nido y un marco dorado. Nueva mecánica 😮 Roce: cruza los tubos rozando el borde para ganar monedas extra en racha. Además, revisión general de errores.',
      createdAt: Date.UTC(2026, 11, 25, 8),
      link: 'home',
    },
    {
      id: 'rel-3.28.0',
      type: 'update',
      icon: '🎨',
      title: 'Nuevas texturas y más animación',
      body: 'Tubos de ladrillo, bambú o rayas según el mapa, con musgo, remaches y hojas que se mecen. Enemigos con aura pulsante y mirada brillante. Estrellas con destellos y estrellas fugaces de noche, florecitas en el suelo, colinas con borde de luz, chispas al recoger monedas y un "toca para volar" que late.',
      createdAt: Date.UTC(2026, 11, 25, 7),
      link: 'news',
    },
    {
      id: 'rel-3.27.0',
      type: 'update',
      icon: '✨',
      title: 'Más vida y color en el juego',
      body: 'Aves renovadas: cola de plumas, brillo, plumas en el ala, parpadeo y mirada que sigue el vuelo. Monedas con destello y chispas, poderes con anillo giratorio y estrellitas, tubos con luz que los recorre, nubes que flotan con sombra, bandadas lejanas, hierba que se mece y plumitas al aletear.',
      createdAt: Date.UTC(2026, 11, 25, 6),
      link: 'news',
    },
    {
      id: 'rel-3.26.1',
      type: 'update',
      icon: '❓',
      title: 'Ayuda renovada',
      body: 'La ayuda ahora explica todo el juego en secciones desplegables: modos, multijugador y retos, amigos, clanes, racha, pasivas, ofertas, temporadas, cuenta e idioma, con accesos directos a cada panel.',
      createdAt: Date.UTC(2026, 11, 25, 5),
      link: 'help',
    },
    {
      id: 'rel-3.26.0',
      type: 'update',
      icon: '🛡️',
      title: 'Clanes, ofertas del día y ave del mes',
      body: 'Crea o únete a un clan de hasta 20 jugadores: sumáis monedas cada semana y, si llegáis a la meta, todos cobran premio (Amigos → Mi clan). La tienda estrena 3 ofertas del día con 25% menos y una oferta relámpago de 1 hora al 40%. Cada mes hay un Ave del mes con la pasiva al doble y 20% de descuento. Y en Ajustes puedes escribir al equipo con sugerencias o problemas y recibir respuesta.',
      createdAt: Date.UTC(2026, 11, 25, 4),
      link: 'shop',
    },
    {
      id: 'rel-3.25.0',
      type: 'update',
      icon: '🔥',
      title: 'Racha de 7 días, retos a amigos e idiomas',
      body: 'La racha diaria ahora es un ciclo de 7 días con premio creciente (el día 7 trae escudo y piezas) y te perdona un día fallado por semana. Puedes retar a un amigo conectado a un duelo con un toque y ver vuestro marcador. Y ya puedes cambiar el idioma a English o Português en Ajustes (menús y textos principales).',
      createdAt: Date.UTC(2026, 11, 25, 3),
      link: 'friends',
    },
    {
      id: 'rel-3.24.0',
      type: 'update',
      icon: '🎄',
      title: 'Eventos de temporada, pasivas y tutorial jugable',
      body: 'Navidad, Halloween y San Valentín traen aves, sombreros, estelas y piezas del nido propias, con premios por monedas recogidas. Cada ave tiene ahora una pequeña pasiva (monedas, XP, poderes o alcance). Y el nuevo tutorial se juega de verdad: pulsa Practicar ahora. Ya puedes reportar jugadores desde las salas.',
      createdAt: Date.UTC(2026, 11, 25, 1),
      link: 'events',
    },
    {
      id: 'rel-3.23.0',
      type: 'update',
      icon: '👥',
      title: 'Lista de amigos e invitaciones',
      body: 'Nuevo panel Amigos: comparte tu código, agrega amigos, mira quién está conectado e invítalo directo a tu sala o a la Arena con un toque. Les llega un aviso para unirse al instante.',
      createdAt: Date.UTC(2026, 11, 24, 23, 30),
      link: 'friends',
    },
    {
      id: 'rel-3.22.0',
      type: 'update',
      icon: '🎨',
      title: 'Paneles con diseño nuevo',
      body: 'Nido, tienda, inventario, misiones, pase, mapas, récords, eventos, novedades, ayuda, perfil y ajustes estrenan cabecera con color propio y resumen. Nuevo buscador en tienda, mapas, inventario, ajustes, ayuda y novedades, y botón para reclamar todas las misiones a la vez.',
      createdAt: Date.UTC(2026, 11, 24, 23),
      link: 'shop',
    },
    {
      id: 'rel-3.21.0',
      type: 'update',
      icon: '🪺',
      title: 'Nido renovado y portada nueva',
      body: 'El nido ahora es un hogar vivo: ramitas tejidas, colinas, nubes y estrellas animadas, techo, árbol y torres según su nivel. Nuevas plantas, adornos y luces para decorarlo, y 2 niveles más. La portada web estrena diseño en dos columnas con saludo según la hora.',
      createdAt: Date.UTC(2026, 11, 24, 21),
      link: 'home',
    },
    {
      id: 'rel-3.20.0',
      type: 'update',
      icon: '✨',
      title: 'Menús renovados y más fluidez',
      body: 'Diseño moderno en inicio y paneles, botón JUGAR siempre visible, tarjetas más claras y listas largas más ligeras. El juego ajusta solo los efectos si tu dispositivo va justo.',
      createdAt: Date.UTC(2026, 11, 24, 18),
      link: 'settings',
    },
    {
      id: 'rel-3.19.0',
      type: 'update',
      icon: '⚔️',
      title: 'Arena de 15 y salas de 4',
      body: 'Nuevo en Multijugador: la Arena de hasta 15 jugadores (sin códigos, entra desde cualquier dispositivo y gana el último en pie), salas de 3 o 4 amigos y una lista de salas públicas.',
      createdAt: Date.UTC(2026, 11, 24, 12),
      link: 'pvp',
    },
    {
      id: 'rel-3.18.2',
      type: 'update',
      icon: '🔁',
      title: 'Multijugador: cuenta atrás y revancha',
      body: 'Menú de salas renovado: tipos de carrera listos, invitar por código y sala con cuenta atrás. Al entrar al mapa corre la cuenta atrás (5…1) y los dos salen a la vez. Con REVANCHA seguís en el mapa, sin pasar por la sala.',
      createdAt: Date.UTC(2026, 11, 24),
      link: 'pvp',
    },
    {
      id: 'rel-3.18.0',
      type: 'update',
      icon: '✨',
      title: 'Novedades 3.18.0',
      body: 'Estrenamos la bandeja de Novedades: noticias, información y eventos nuevos en un solo lugar. Además, los Pases de temporada traen más niveles y recompensas.',
      createdAt: Date.UTC(2026, 11, 23),
      link: 'pass',
    },
  ];
  const NEWS_TYPE_LABEL = {
    news: 'Noticia',
    info: 'Información',
    event: 'Evento',
    update: 'Actualización',
  };
  const NEWS_TYPE_ICON = { news: '📰', info: 'ℹ️', event: '🎪', update: '✨' };
  const NEWS_LINK_LABEL = {
    events: 'Ver eventos',
    pass: 'Ver el pase',
    shop: 'Ir a la tienda',
    missions: 'Ver misiones',
    maps: 'Ver mapas',
    records: 'Ver récords',
    tour: 'Ver torneos',
    profile: 'Abrir perfil',
    pvp: 'Ir al multijugador',
    friends: 'Ver amigos',
    clan: 'Ver el clan',
    album: 'Ver el álbum',
    home: 'Ir al nido',
    inventory: 'Ver el inventario',
    support: 'Escribir a soporte',
  };
  const NEWS_SEEN_KEY = 'pio.news.seen';
  function newsSeenSet() {
    try {
      const raw = JSON.parse(localStorage.getItem(NEWS_SEEN_KEY) || '[]');
      return new Set(Array.isArray(raw) ? raw : []);
    } catch (e) {
      return new Set();
    }
  }
  function newsMarkSeen(ids) {
    try {
      const seen = newsSeenSet();
      ids.forEach((id) => seen.add(id));
      localStorage.setItem(NEWS_SEEN_KEY, JSON.stringify(Array.from(seen).slice(-200)));
    } catch (e) {}
  }
  function newsHash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Math.abs(h).toString(36);
  }
  function newsFeed() {
    const out = [];
    const notice = remoteConfig && remoteConfig.notice ? String(remoteConfig.notice).trim() : '';
    if (notice)
      out.push({
        id: 'notice-' + newsHash(notice),
        type: 'info',
        icon: '📢',
        title: 'Aviso del equipo',
        body: notice.slice(0, 300),
        pinned: true,
        createdAt: Date.now(),
        link: '',
      });
    remoteNews.forEach((n) => out.push(n));
    activeRemoteEvents().forEach((ev) => {
      const bits = [];
      if (ev.coins) bits.push('+' + ev.coins + ' monedas');
      if (ev.xp) bits.push('+' + ev.xp + ' XP');
      if (Number(ev.mult) > 1) bits.push('x' + Number(ev.mult) + ' monedas en partidas');
      out.push({
        id: 'ev-' + ev.id,
        type: 'event',
        icon: ev.icon || '🎪',
        title: ev.name || 'Evento',
        body: String(ev.desc || ev.description || '') || (bits.length ? bits.join(' · ') : 'Evento activo ahora.'),
        pinned: false,
        createdAt: Number(ev.start) || Number(ev.startsAt) || 0,
        link: 'events',
      });
    });
    RELEASE_NOTES.forEach((n) => out.push(n));
    out.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt - a.createdAt);
    return out;
  }
  function newsUnreadCount() {
    const seen = newsSeenSet();
    return newsFeed().filter((n) => !seen.has(n.id)).length;
  }
  function updateNewsBadge() {
    const el = document.getElementById('badgeNews');
    if (!el) return;
    const n = newsUnreadCount();
    el.textContent = n > 99 ? '99+' : String(n);
    el.classList.toggle('hidden', !n);
  }
  function newsDateLabel(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const diff = Math.floor((Date.now() - ms) / 864e5);
    if (diff <= 0 && ms <= Date.now()) return 'Hoy';
    if (diff === 1) return 'Ayer';
    if (diff > 1 && diff < 7) return 'Hace ' + diff + ' días';
    return d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function renderNews() {
    const body = $('genBody');
    body.innerHTML = '';
    const feed = newsFeed();
    const seen = newsSeenSet();
    const wrap = document.createElement('div');
    wrap.className = 'news-list';
    if (!feed.length) {
      wrap.innerHTML = '<div class="set-note">Todavía no hay novedades. Vuelve pronto.</div>';
    }
    feed.forEach((n) => {
      const unread = !seen.has(n.id);
      const card = document.createElement('article');
      card.className = 'news-card news-' + n.type + (unread ? ' is-new' : '') + (n.pinned ? ' is-pinned' : '');
      const label = NEWS_TYPE_LABEL[n.type] || 'Noticia';
      const date = newsDateLabel(n.createdAt);
      card.innerHTML =
        '<div class="news-ico">' + esc(n.icon || NEWS_TYPE_ICON[n.type] || '📰') + '</div>' +
        '<div class="news-main">' +
        '<div class="news-meta"><span class="news-chip">' + esc(label) + '</span>' +
        (n.pinned ? '<span class="news-pin">📌 Fijada</span>' : '') +
        (unread ? '<span class="news-new">Nuevo</span>' : '') +
        (date ? '<span class="news-date">' + esc(date) + '</span>' : '') +
        '</div>' +
        '<h3 class="news-title">' + esc(n.title) + '</h3>' +
        (n.body ? '<p class="news-body">' + esc(n.body) + '</p>' : '') +
        (n.link && NEWS_LINK_LABEL[n.link]
          ? '<button class="btn btn-small news-go" data-go="' + esc(n.link) + '">' + esc(NEWS_LINK_LABEL[n.link]) + '</button>'
          : '') +
        '</div>';
      wrap.appendChild(card);
    });
    body.appendChild(wrap);
    body.querySelectorAll('.news-go').forEach((b) => {
      b.onclick = () => {
        SND.sfx.click();
        openGeneric(b.getAttribute('data-go'));
      };
    });
    // Se marcan como leídas al abrir; el distintivo "Nuevo" de esta vista se queda.
    newsMarkSeen(feed.map((n) => n.id));
    updateNewsBadge();
    if (refreshHome) refreshHome();
  }

  /* ---------- AYUDA ---------- */
  // Progreso de las metas comunitarias ya leído de la nube, por evento.
  const communityProg = {};
  function evCard(ev, soon) {
    const st = soon ? {} : SAVE.eventInfo(ev);
    if (ev.communityGoal) {
      st.community = soon ? null : communityProg[ev.id];
      st.tiersClaimed = ev.communityGoal.tiers.map((t, i) => SAVE.communityTierClaimed(ev.id, i));
    }
    return EVT.card(ev, st, { soon: soon, art: (type, def, w, h) => itemCanvas(type, def, w, h, h * 0.29), on: evAction });
  }
  function evAction(act, id, ev) {
    SND.sfx.click();
    if (act === 'go') {
      if (id === 'play') {
        closeGeneric();
        showModePick();
      } else if (id === 'daily') {
        closeGeneric();
        openDailyStreak();
      } else openGeneric(id);
      return;
    }
    if (act === 'map') {
      if (SAVE.get().map === ev.exclusiveMapId) return toast('Ya estás usando este mapa', 'info');
      SAVE.equipEventMap(ev.exclusiveMapId);
      refreshHome();
      toast('🗺️ Mapa listo: ' + DAT.getMap(ev.exclusiveMapId).name, 'good');
      return;
    }
    // El evento pudo terminar o cambiar con la pantalla abierta.
    const live = activeRemoteEvents().find((e) => e.id === ev.id);
    if (!live || (live.win && live.win.end && live.win.end < Date.now())) {
      toast('Este evento ya terminó', 'info');
      return keepPlace(renderEvents);
    }
    let r = null;
    if (act === 'mission') r = SAVE.claimEventMission(live, id);
    else if (act === 'prize') r = SAVE.claimEvent(live) && live;
    else if (act === 'tier') {
      const t = live.communityGoal && live.communityGoal.tiers[Number(id)];
      r = t && communityProg[live.id] >= t.at && SAVE.claimCommunityTier(live.id, Number(id), t.reward) && t.reward;
    }
    if (!r) return toast('Esta recompensa todavía no está lista', 'info');
    SND.sfx.power();
    toast('🎁 ' + EVT.rewardList(r).map((p) => p.name).join(' · '), 'good');
    keepPlace(renderEvents);
    $('genCoins').textContent = SAVE.get().coins;
    refreshHome();
    updateEventBadge();
  }
  function renderEvents() {
    const body = $('genBody');
    body.innerHTML = '';
    const list = activeRemoteEvents();
    const soon = eventsEnabled() && window.CLOUD && CLOUD.upcomingEvents ? CLOUD.upcomingEvents() : [];
    const cfg = remoteConfig || {};
    const theme = DAT.activeTheme && DAT.activeTheme();
    const add = (cls, html) => {
      const d = document.createElement('div');
      d.className = cls;
      d.innerHTML = html;
      body.appendChild(d);
      return d;
    };
    const note = (color, text) => (add('set-note', text).style.borderLeft = '4px solid ' + color);
    if (remoteBan && remoteBan.active)
      note('#ef4444', '⛔ Tu cuenta está bloqueada. ' + (remoteBan.reason ? 'Motivo: ' + esc(remoteBan.reason) : 'Contacta al equipo.'));
    if (cfg.maintenance) note('#f59e0b', '🛠️ ' + esc(cfg.maintenanceMsg || 'El juego está en mantenimiento. Algunas funciones pueden no estar disponibles.'));
    else {
      if (cfg.maintenanceShop) note('#f59e0b', '🛒 ' + esc(cfg.maintenanceMsg || 'La tienda está en mantenimiento por ahora.'));
      if (cfg.maintenanceMaps) note('#f59e0b', '🗺️ ' + esc(cfg.maintenanceMsg || 'Los mapas están en mantenimiento por ahora.'));
    }
    if (cfg.notice) note('#4ea1ff', '📢 ' + esc(cfg.notice));
    if (!eventsEnabled()) note('#f59e0b', 'Los eventos especiales están en pausa por ahora.');

    const ready = SAVE.eventsReady(list);
    const total = list.length + (theme ? 1 : 0);
    add('evx-sum',
      '<span>🎪 ' + (total === 1 ? '1 evento en curso' : total + ' eventos en curso') + '</span>' +
      (ready ? '<span class="hot">🎁 ' + (ready === 1 ? '1 premio por reclamar' : ready + ' premios por reclamar') + '</span>' : '') +
      (soon.length ? '<span>📅 ' + (soon.length === 1 ? '1 próximo' : soon.length + ' próximos') + '</span>' : ''));

    // Con premios listos primero; el resto conserva su orden.
    list
      .map((ev, i) => ({ ev: ev, i: i, r: SAVE.eventsReady([ev]) ? 0 : 1 }))
      .sort((a, b) => a.r - b.r || a.i - b.i)
      .forEach((x) => body.appendChild(evCard(x.ev)));
    try {
      if (theme) body.appendChild(themeCard());
    } catch (e) {}
    if (!total) add('evx-empty', '<span style="font-size:40px">🎪</span><b>No hay eventos en curso</b>Los eventos aparecen aquí con sus misiones y premios. Mientras tanto, completa las misiones diarias.');
    if (soon.length) {
      add('evx-title', '📅 Próximamente');
      soon.forEach((ev) => body.appendChild(evCard(ev, true)));
    }
    if (!theme && DAT.nextTheme && DAT.nextTheme()) body.appendChild(themeCard());
    EVT.tick(() => window.dispatchEvent(new CustomEvent('piovuelo:eventend')));

    // Metas comunitarias: el progreso es de TODOS los jugadores, así que se pide
    // a la nube y solo se redibuja la tarjeta si cambió.
    if (window.CLOUD && typeof CLOUD.fetchEventCommunityProgress === 'function')
      list.filter((ev) => ev.communityGoal).forEach((ev) => {
        CLOUD.fetchEventCommunityProgress(ev.id).then((n) => {
          if (communityProg[ev.id] === n) return;
          communityProg[ev.id] = n;
          const old = body.querySelector('.evx[data-ev="' + CSS.escape(ev.id) + '"]:not(.soon)');
          if (old && currentGeneric === 'events') old.replaceWith(evCard(ev));
        });
      });
  }

  function renderHelp() {
    const body = $('genBody');
    body.innerHTML = '';
    const ver = window.PIO_VERSION || '';
    const sec = (title, html, go, goLabel, open) => {
      const d = document.createElement('details');
      d.className = 'help-sec';
      if (open) d.open = true;
      d.innerHTML = '<summary><h3>' + title + '</h3></summary><div class="help-in">' + html + '</div>';
      if (go) {
        const bt = document.createElement('button');
        bt.className = 'btn btn-small';
        bt.textContent = goLabel || 'Abrir';
        bt.onclick = () => {
          SND.sfx.click();
          openGeneric(go);
        };
        d.querySelector('.help-in').appendChild(bt);
      }
      body.appendChild(d);
    };
    sec(
      '🐤 Cómo jugar',
      '<ul>' +
        '<li>Toca la pantalla o pulsa <kbd>Espacio</kbd> / <kbd>↑</kbd> para aletear.</li>' +
        '<li>Pasa entre los tubos: cada uno suma puntos y distancia.</li>' +
        '<li>Recoge monedas 🪙 y poderes; esquiva enemigos y obstáculos.</li>' +
        '<li>😮 <b>Roce</b>: si cruzas un tubo rozando el borde (casi sin espacio) ganas monedas extra, y cada roce seguido paga más (hasta +5).</li>' +
        '<li>Al chocar termina el vuelo y se guardan monedas, XP, piezas y récord.</li>' +
        '<li>¿Primera vez? Repite el <b>tutorial jugable</b> desde Ajustes cuando quieras.</li>' +
        '</ul>',
      null,
      null,
      true,
    );
    sec(
      '🎮 Modos de juego',
      '<ul>' +
        '<li><b>Libre</b>: el clásico, sin límite de tiempo.</li>' +
        '<li><b>Rompe récords</b>: ve a por tu mejor marca y a eliminaciones récord.</li>' +
        '<li><b>Duelo</b>: compite contra la marca de otro jugador.</li>' +
        '<li><b>Desafío diario</b>: una partida especial al día con premio.</li>' +
        '<li><b>Zen</b>: sin monedas ni presión, solo tu mejor distancia.</li>' +
        '<li><b>Jefe</b> y <b>Viento</b>: variantes con enemigos grandes y corrientes de aire.</li>' +
        '<li><b>Multijugador</b>: duelo 1v1, salas de hasta 4 amigos y la Arena de 15 jugadores. Mismo mapa y mismas reglas para todos.</li>' +
        '</ul>',
      'pvp',
      '🆚 Ir al multijugador',
    );
    sec(
      '🆚 Multijugador y retos',
      '<ul>' +
        '<li>Crea una sala, comparte el <b>código</b> o entra a una pública. Hay cuenta atrás y revancha al terminar.</li>' +
        '<li>Desde la lista de amigos pulsa <b>⚔️ Retar</b> a un amigo conectado: se abre un duelo y se guarda vuestro marcador 🆚.</li>' +
        '<li>En las partidas online las pasivas de las aves no se aplican: es justo para todos.</li>' +
        '<li>Si alguien hace trampas o insulta, usa 🚩 para reportarlo; el equipo lo revisa.</li>' +
        '</ul>',
    );
    sec(
      '👥 Amigos',
      '<ul>' +
        '<li>Comparte tu <b>código de amigo</b> (📋 Copiar / 📤 Compartir) o escribe el de otro jugador.</li>' +
        '<li>Verás quién está conectado, podrás invitarlo a tu sala y retarlo a un duelo.</li>' +
        '<li>Necesitas conexión y tu cuenta vinculada.</li>' +
        '</ul>',
      'friends',
      '👥 Abrir amigos',
    );
    sec(
      '🛡️ Clanes',
      '<ul>' +
        '<li>Crea un clan o únete con su código (desde Amigos → <b>Mi clan</b>). Hasta 20 jugadores.</li>' +
        '<li>Cada semana todos suman las monedas que ganan jugando. La barra muestra la meta común.</li>' +
        '<li>Meta: 1200 🪙 por miembro (mínimo 2400). Al cumplirla cada uno cobra <b>150 🪙 y 1 pieza</b>, una vez por semana.</li>' +
        '<li>La semana empieza el lunes. Puedes salir del clan cuando quieras.</li>' +
        '</ul>',
      'clan',
      '🛡️ Abrir clan',
    );
    sec(
      '📖 Álbum, clima y corrientes',
      '<ul>' +
        '<li>El cielo cambia mientras vuelas: lluvia, tormenta con rayos, niebla y nieve en mapas fríos. Con nieve, los tubos se cubren de blanco.</li>' +
        '<li>Los tubos envejecen con tu puntuación: aparecen musgo, grietas y enredaderas. Cada ~180 de puntuación pasa un día entero: atardecer, noche con luna y luciérnagas, y amanecer.</li>' +
        '<li>Las <b>corrientes de aire</b> son columnas con flechas: las azules te empujan hacia arriba y las naranjas hacia abajo. No salen en Zen ni en multijugador.</li>' +
        '<li>Mariposas, libélulas, luciérnagas y peces huyen si te acercas. Cada hallazgo, mapa y ave que pruebas se anota en el <b>Álbum</b> (Perfil → Álbum); completar colecciones da monedas y piezas.</li>' +
        '<li>Toca al ave en el menú: se acicala, mira alrededor y salta. El sonido ambiente cambia con el mapa y el clima, y la música acelera con el nivel.</li>' +
        '<li><b>Modo ahorro</b> (Ajustes): apaga clima, fauna y texturas finas. En Auto se activa solo si el equipo va justo o tiene poca batería.</li>' +
        '</ul>',
      'album',
      '📖 Abrir álbum',
    );
    sec(
      '🔥 Racha diaria',
      '<ul>' +
        '<li>Entra cada día y reclama el premio: crece durante 7 días y el día 7 trae escudo y piezas.</li>' +
        '<li>Cada semana completa suma +10% a los premios (hasta +50%).</li>' +
        '<li>Si fallas un día, se te perdona una vez cada 7 días. Si faltas más, la racha vuelve a empezar.</li>' +
        '</ul>',
    );
    sec(
      '🐦 Aves y pasivas',
      '<ul>' +
        '<li>Cada ave tiene una <b>pasiva</b>: más monedas, más XP, poderes más largos o más alcance. La ves en su tarjeta de la tienda.</li>' +
        '<li>Las aves doradas mejoran su pasiva (×1.5) y las de temporada tienen la mejor.</li>' +
        '<li>⭐ <b>Ave del mes</b>: cada mes rota un ave comprable; su pasiva vale el doble y cuesta 20% menos.</li>' +
        '<li>Las pasivas no actúan en el tutorial ni en las partidas online.</li>' +
        '</ul>',
      'shop',
      '🛒 Ir a la tienda',
    );
    sec(
      '🛒 Tienda y ofertas',
      '<ul>' +
        '<li>Aves, sombreros, estelas, herramientas y cajas sorpresa. Cada semana se habilitan ítems nuevos.</li>' +
        '<li>🔥 <b>Ofertas de hoy</b>: 3 artículos con 25% menos que cambian a medianoche.</li>' +
        '<li>⚡ <b>Relámpago</b>: un artículo al 40% menos durante 1 hora al día (la hora aparece en su tarjeta).</li>' +
        '<li>Los ítems del Pase Prémium y de temporada no se venden: se consiguen jugando.</li>' +
        '<li>Puedes activar la <b>confirmación de compras</b> en Ajustes.</li>' +
        '</ul>',
      'shop',
      '🛒 Abrir tienda',
    );
    sec(
      '🛠 Herramientas y durabilidad',
      '<ul>' +
        '<li>Se compran en la tienda y se activan en <b>auto</b> al empezar o en <b>manual</b> desde la barra del HUD.</li>' +
        '<li>Cada uso consume 1 unidad y desgasta la herramienta.</li>' +
        '<li>Si llega a 0 queda <b>rota</b>: no se gasta ni se pierde, pero no funciona hasta repararla.</li>' +
        '<li><b>Mejorar</b> sube la durabilidad máxima y reduce el desgaste; los niveles altos piden piezas 🔩.</li>' +
        '</ul>',
      'inventory',
      '📦 Abrir inventario',
    );
    sec(
      '🔩 Piezas, monedas y economía',
      '<ul>' +
        '<li>Ganas 1 pieza por vuelo, +1 al llegar a 20 puntos y +1 si bates tu récord.</li>' +
        '<li>Los precios de la tienda ya incluyen el reequilibrio de la Temporada 2026.</li>' +
        '<li>Nunca puedes gastar más de lo que tienes: las compras se validan antes de cobrar.</li>' +
        '</ul>',
    );
    sec(
      '🏡 Nido',
      '<ul>' +
        '<li>Tu nido se decora con fondos y objetos que compras o ganas en eventos.</li>' +
        '<li>Los fondos de temporada solo se pueden comprar mientras dura su evento.</li>' +
        '</ul>',
      'home',
      '🏡 Ir al nido',
    );
    sec(
      '🎭 Eventos y temporadas',
      '<ul>' +
        '<li>🎄 <b>Navidad</b> (1 dic – 6 ene), 🎃 <b>Halloween</b> (15 oct – 2 nov) y 💘 <b>San Valentín</b> (1 – 16 feb) cambian la interfaz y traen aves, sombreros, estelas y decoración propios.</li>' +
        '<li>Junta monedas durante la temporada para reclamar los niveles de premio.</li>' +
        '<li>El equipo también lanza eventos con premio por tiempo limitado: míralos en <b>Eventos</b>.</li>' +
        '</ul>',
      'events',
      '🎪 Ver eventos',
    );
    sec(
      '🎯 Misiones, pase y logros',
      '<ul>' +
        '<li><b>Misiones</b>: objetivos diarios y semanales que dan monedas, XP y piezas.</li>' +
        '<li><b>Pase de vuelo</b>: sube de nivel jugando y reclama recompensas; el Prémium añade ítems exclusivos.</li>' +
        '<li><b>Logros</b> y <b>Récords</b>: tu mejor marca y el ranking de la comunidad.</li>' +
        '</ul>',
      'missions',
      '🎯 Ver misiones',
    );
    sec(
      '📰 Novedades y avisos',
      '<ul>' +
        '<li>En <b>Novedades</b> verás las actualizaciones y los avisos del equipo.</li>' +
        '<li>Si hay mantenimiento, la sección afectada muestra un aviso y vuelve sola al terminar.</li>' +
        '</ul>',
      'news',
      '📰 Abrir novedades',
    );
    sec(
      '👤 Cuenta y guardado',
      '<ul>' +
        '<li>Tu progreso se guarda en este dispositivo al instante.</li>' +
        '<li>Vincula tu <b>cuenta</b> para guardarlo en la nube, jugar online, usar amigos, clanes y récords, y recuperarlo en otro dispositivo.</li>' +
        '<li>Si borras los datos del sitio o usas modo incógnito sin cuenta vinculada, el progreso local se pierde.</li>' +
        '</ul>',
      'profile',
      '👤 Abrir perfil',
    );
    sec(
      '⚙️ Ajustes e idioma',
      '<ul>' +
        '<li>Volumen general, efectos y música; sensibilidad, límite de FPS y pantalla completa.</li>' +
        '<li>Notificaciones, animaciones de interfaz y confirmación de compras.</li>' +
        '<li><b>Idioma</b>: Español, English o Português (menús y textos principales).</li>' +
        '</ul>',
      'settings',
      '⚙️ Abrir ajustes',
    );
    sec(
      '💬 Soporte y reportes',
      '<ul>' +
        '<li>¿Tienes una idea o un problema? En Ajustes → <b>Escribir al equipo</b> envía tu mensaje y verás la respuesta ahí mismo.</li>' +
        '<li>Para reportar a un jugador usa el botón 🚩 en las salas o en la lista de amigos.</li>' +
        '<li>Si algo falla, indica en tu mensaje qué estabas haciendo' +
        (ver ? ' y la versión (' + ver + ')' : '') +
        '.</li>' +
        '</ul>',
      'support',
      '💬 Escribir al equipo',
    );

    const actions = document.createElement('div');
    actions.className = 'help-actions';
    const b1 = document.createElement('button');
    b1.className = 'btn';
    b1.textContent = '📦 Abrir inventario';
    b1.onclick = () => {
      SND.sfx.click();
      openGeneric('inventory');
    };
    const b2 = document.createElement('button');
    b2.className = 'btn';
    b2.textContent = '🎓 Repetir tutorial';
    b2.onclick = () => {
      SND.sfx.click();
      if (window.UI && UI.startTutorialPlay) UI.startTutorialPlay();
    };
    actions.appendChild(b1);
    actions.appendChild(b2);
    body.appendChild(actions);
  }

  function renderSettings() {
    const body = $('genBody');
    const s = SAVE.get();
    body.innerHTML = '';
    const groupTitle = (t) => {
      const g = document.createElement('div');
      g.className = 'set-group';
      g.innerHTML = '<div class="set-group-title">' + t + '</div>';
      return g;
    };

    const gSound = groupTitle('🎧 Sonido');
    gSound.appendChild(
      switchRow('🔊 Sonido', 'sfx', s.set.sfx, (v) => {
        SND.setSfx(v);
        if (v) SND.sfx.click();
        else toast('Sonido desactivado', 'info');
      }),
    );
    gSound.appendChild(
      switchRow('🎵 Música', 'music', s.set.music, (v) => {
        if (v) {
          SND.setMusic(true);
          SND.sfx.level();
        } else {
          SND.setMusic(false);
          toast('Música desactivada', 'info');
        }
      }),
    );
    gSound.appendChild(
      sliderRow('🔊 Volumen efectos', 'volS', s.set.volS, (v) => {
        SND.setSfxVol(v);
        if (v > 0.05) SND.sfx.click();
      }),
    );
    gSound.appendChild(
      sliderRow('🎵 Volumen música', 'volM', s.set.volM, (v) => {
        SND.setMusicVol(v);
      }),
    );
    gSound.appendChild(
      sliderRow('🔉 Volumen general', 'volG', s.set.volG, (v) => {
        if (SND.setMasterVol) SND.setMasterVol(v);
        if (v > 0.05) SND.sfx.click();
      }),
    );
    body.appendChild(gSound);

    const gCom = groupTitle('🛋 Comodidad');
    gCom.appendChild(
      switchRow('📳 Vibración', 'vib', s.set.vib, (v) => {
        if (v && navigator.vibrate) {
          try {
            navigator.vibrate(60);
          } catch (e) {}
        } else toast('Vibración desactivada', 'info');
      }),
    );
    gCom.appendChild(
      switchRow('💥 Sacudida de pantalla', 'shake', s.set.shake !== false, (v) => {
        if (!v) FX.shake(0);
        toast(v ? 'Sacudida activada' : 'Sacudida desactivada', 'info');
      }),
    );
    gCom.appendChild(
      switchRow('♿ Reducir movimiento', 'reduced', s.set.reduced === true, (v) => {
        FX.setReduced(v);
        toast(v ? 'Movimiento reducido (accesibilidad)' : 'Movimiento completo', 'info');
      }),
    );
    gCom.appendChild(
      switchRow('🔔 Notificaciones', 'notif', s.set.notif !== false, (v) => {
        toast(
          v
            ? 'Avisos informativos activados'
            : 'Avisos informativos silenciados (los errores siguen apareciendo)',
          'info',
        );
      }),
    );
    gCom.appendChild(
      switchRow('🎞 Animaciones de interfaz', 'uiAnim', s.set.uiAnim !== false, (v) => {
        document.body.classList.toggle('no-ui-anim', !v);
        toast(
          v ? 'Animaciones de interfaz activadas' : 'Animaciones de interfaz desactivadas',
          'info',
        );
      }),
    );
    gCom.appendChild(
      switchRow('🛒 Confirmar compras', 'confirmBuy', s.set.confirmBuy === true, (v) => {
        toast(
          v ? 'Se pedirá confirmación antes de comprar' : 'Compras directas (sin confirmación)',
          'info',
        );
      }),
    );
    body.appendChild(gCom);

    const gCtrl = groupTitle('🐤 Control');
    gCtrl.appendChild(
      sliderRow(
        '👆 Sensibilidad de aleteo',
        'sens',
        s.set.sens,
        (v) => {
          toast('Sensibilidad: ' + Math.round(v * 100) + '%', 'info');
        },
        {
          min: 0.5,
          max: 1.5,
          step: 0.05,
          format: (v) => Math.round(v * 100) + '%',
        },
      ),
    );
    gCtrl.appendChild(
      switchRow('👆 Flap al soltar', 'lift', s.set.lift === true, (v) => {
        toast(v ? 'Flap también al soltar el dedo' : 'Flap solo al tocar', 'info');
      }),
    );
    gCtrl.appendChild(
      switchRow('🌙 Gravedad lunar', 'moon', s.set.moon === true, (v) => {
        toast(v ? 'Caes más suave: ¡modo luna! 🌙' : 'Gravedad normal', 'info');
      }),
    );
    gCtrl.appendChild(
      switchRow('🗿 Contraste alto', 'hc', s.set.hc === true, (v) => {
        ENTS.setHC(v);
        toast(v ? 'Bordes más definidos' : 'Contraste normal', 'info');
      }),
    );
    body.appendChild(gCtrl);

    const gGame = groupTitle('🎯 Juego');
    const difRow = document.createElement('div');
    difRow.className = 'set-row';
    difRow.innerHTML = '<span>🎯 Dificultad</span>';
    const pick = document.createElement('div');
    pick.className = 'set-pick';
    DAT.DIFFS.forEach((d) => {
      const b = document.createElement('button');
      b.textContent = d.name;
      b.className = s.set.diff === d.id ? 'active' : '';
      b.onclick = () => {
        SAVE.setSetting('diff', d.id);
        renderSettings();
        SND.sfx.click();
        toast('Dificultad: ' + d.name + ' (para tu próximo vuelo)', 'info');
      };
      pick.appendChild(b);
    });
    difRow.appendChild(pick);
    gGame.appendChild(difRow);

    const gfxRow = document.createElement('div');
    gfxRow.className = 'set-row';
    gfxRow.innerHTML = '<span>✨ Efectos visuales</span>';
    const pick2 = document.createElement('div');
    pick2.className = 'set-pick';
    [
      ['low', 'Bajo'],
      ['medium', 'Medio'],
      ['high', 'Alto'],
    ].forEach((g) => {
      const b = document.createElement('button');
      b.textContent = g[1];
      b.className = s.set.gfx === g[0] ? 'active' : '';
      b.onclick = () => {
        SAVE.setSetting('gfx', g[0]);
        renderSettings();
        SND.sfx.click();
        toast('Efectos visuales: ' + g[1], 'info');
      };
      pick2.appendChild(b);
    });
    gfxRow.appendChild(pick2);
    gGame.appendChild(gfxRow);

    // Modo ahorro: apaga adornos pesados (clima, fauna, texturas finas)
    const lpRow = document.createElement('div');
    lpRow.className = 'set-row';
    lpRow.innerHTML = '<span>🔋 Modo ahorro</span>';
    const lpPick = document.createElement('div');
    lpPick.className = 'set-pick';
    [
      ['auto', 'Auto'],
      ['on', 'Siempre'],
      ['off', 'Nunca'],
    ].forEach((g) => {
      const b = document.createElement('button');
      b.textContent = g[1];
      b.className = (s.set.lowpower || 'auto') === g[0] ? 'active' : '';
      b.onclick = () => {
        SAVE.setSetting('lowpower', g[0]);
        if (window.PERF) PERF.setMode(g[0]);
        renderSettings();
        SND.sfx.click();
        toast('Modo ahorro: ' + g[1], 'info');
      };
      lpPick.appendChild(b);
    });
    lpRow.appendChild(lpPick);
    gGame.appendChild(lpRow);

    // Estilo artístico del ave/escenario: vectorial clásico o retro pixel-art HD
    const styleRow = document.createElement('div');
    styleRow.className = 'set-row';
    styleRow.innerHTML = '<span>🎨 Estilo visual</span>';
    const stylePick = document.createElement('div');
    stylePick.className = 'set-pick';
    [
      ['classic', 'Clásico'],
      ['pixel', 'Pixel-art'],
    ].forEach((st) => {
      const b = document.createElement('button');
      b.textContent = st[1];
      b.className = (s.set.artStyle || 'classic') === st[0] ? 'active' : '';
      b.onclick = () => {
        SAVE.setSetting('artStyle', st[0]);
        if (ENTS.setArtStyle) ENTS.setArtStyle(st[0]);
        renderSettings();
        SND.sfx.click();
        toast('Estilo visual: ' + st[1], 'info');
      };
      stylePick.appendChild(b);
    });
    styleRow.appendChild(stylePick);
    gGame.appendChild(styleRow);

    // Límite de FPS (0 = automático). Se aplica en el bucle real del juego.
    const fpsRow = document.createElement('div');
    fpsRow.className = 'set-row';
    fpsRow.innerHTML = '<span>🖥 Límite de FPS</span>';
    const fpsPick = document.createElement('div');
    fpsPick.className = 'set-pick';
    [0, 30, 60, 120].forEach((f) => {
      const b = document.createElement('button');
      b.textContent = f ? String(f) : 'Auto';
      b.className = (s.set.fps | 0) === f ? 'active' : '';
      b.onclick = () => {
        SAVE.setSetting('fps', f);
        renderSettings();
        SND.sfx.click();
        toast(f ? 'FPS limitados a ' + f : 'FPS automáticos (sin límite artificial)', 'info');
      };
      fpsPick.appendChild(b);
    });
    fpsRow.appendChild(fpsPick);
    gGame.appendChild(fpsRow);
    const fpsNote = document.createElement('div');
    fpsNote.className = 'set-note';
    fpsNote.textContent =
      'La sincronización vertical y la resolución dependen del navegador o del dispositivo. El límite de FPS sí se aplica; no se muestran controles que no se puedan cumplir.';
    gGame.appendChild(fpsNote);

    // Pantalla completa real (si el navegador la permite)
    const fsRow = document.createElement('div');
    fsRow.className = 'set-row';
    fsRow.appendChild(
      Object.assign(document.createElement('span'), {
        textContent: '🖵 Pantalla completa',
      }),
    );
    const fsWrap = document.createElement('div');
    fsWrap.className = 'set-pick';
    const fsBtn = document.createElement('button');
    const fsSupported = !!(document.documentElement && document.documentElement.requestFullscreen);
    fsBtn.textContent = !fsSupported
      ? 'No disponible'
      : document.fullscreenElement
        ? 'Salir'
        : 'Activar';
    fsBtn.disabled = !fsSupported;
    fsBtn.onclick = () => {
      if (!fsSupported) return;
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else
          document.documentElement
            .requestFullscreen()
            .catch(() => toast('El navegador bloqueó la pantalla completa', 'warning'));
      } catch (e) {
        toast('Pantalla completa no disponible aquí', 'warning');
      }
      setTimeout(() => {
        try {
          renderSettings();
        } catch (e) {}
      }, 350);
    };
    fsWrap.appendChild(fsBtn);
    fsRow.appendChild(fsWrap);
    gGame.appendChild(fsRow);

    // Idioma: solo español por ahora (se muestra deshabilitado, sin simularlo)
    const langRow = document.createElement('div');
    langRow.className = 'set-row';
    langRow.innerHTML = '<span>🌐 Idioma</span>';
    const langWrap = document.createElement('div');
    langWrap.className = 'set-pick';
    [['es', 'Español'], ['en', 'English'], ['pt', 'Português']].forEach((l) => {
      const lb = document.createElement('button');
      lb.textContent = l[1];
      lb.setAttribute('data-noi18n', '1');
      lb.className = window.I18N && I18N.lang === l[0] ? 'active' : '';
      lb.onclick = () => {
        if (window.I18N) I18N.set(l[0]);
        SND.sfx.click();
        renderSettings();
      };
      langWrap.appendChild(lb);
    });
    langRow.appendChild(langWrap);
    gGame.appendChild(langRow);
    const supRow = document.createElement('div');
    supRow.className = 'set-row';
    supRow.innerHTML = '<span>💬 Soporte y sugerencias</span>';
    const supBtn = document.createElement('button');
    supBtn.className = 'btn btn-small';
    supBtn.textContent = 'Escribir al equipo';
    supBtn.onclick = () => {
      SND.sfx.click();
      openGeneric('support');
    };
    supRow.appendChild(supBtn);
    gGame.appendChild(supRow);
    const langNote = document.createElement('div');
    langNote.className = 'set-note';
    langNote.textContent =
      'Este juego solo incluye textos en español. No se muestra un selector falso de idiomas.';
    gGame.appendChild(langNote);
    body.appendChild(gGame);

    /* ---- Radar / mapa táctico (personalización persistente) ---- */
    const gRadar = groupTitle('🗺️ Radar / mapa táctico');
    const rcfg = SAVE.getRadar();
    const applyRadar = (patch) => {
      SAVE.setRadar(patch);
      if (window.RADAR) RADAR.refresh();
    };
    const radarSwitch = (label, key, val) => {
      const row = document.createElement('div');
      row.className = 'set-row';
      row.innerHTML =
        '<span>' + label + '</span><div class="switch' + (val ? ' on' : '') + '"></div>';
      const sw = row.querySelector('.switch');
      sw.onclick = () => {
        const on = !sw.classList.contains('on');
        sw.classList.toggle('on', on);
        applyRadar({ [key]: on });
        SND.sfx.click();
      };
      return row;
    };
    const radarPick = (label, opts, val, key) => {
      const row = document.createElement('div');
      row.className = 'set-row';
      row.innerHTML = '<span>' + label + '</span>';
      const wrap = document.createElement('div');
      wrap.className = 'set-pick';
      opts.forEach((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = o[1];
        b.className = String(val) === String(o[0]) ? 'active' : '';
        b.onclick = () => {
          applyRadar({ [key]: o[0] });
          wrap.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          SND.sfx.click();
        };
        wrap.appendChild(b);
      });
      row.appendChild(wrap);
      return row;
    };
    const radarColor = (label, key, val) => {
      const row = document.createElement('div');
      row.className = 'set-row';
      row.innerHTML = '<span>' + label + '</span>';
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.className = 'radar-color';
      inp.value = val;
      inp.oninput = () => applyRadar({ [key]: inp.value });
      row.appendChild(inp);
      return row;
    };

    gRadar.appendChild(radarSwitch('👁 Mostrar en el vuelo', 'on', rcfg.on));
    gRadar.appendChild(
      radarPick(
        '📐 Tamaño',
        [
          ['sm', 'Pequeño'],
          ['md', 'Medio'],
          ['lg', 'Grande'],
        ],
        rcfg.size,
        'size',
      ),
    );
    gRadar.appendChild(
      radarPick(
        '📍 Posición',
        [
          ['tl', 'Arriba izq.'],
          ['tr', 'Arriba der.'],
          ['bl', 'Abajo izq.'],
          ['br', 'Abajo der.'],
        ],
        rcfg.pos,
        'pos',
      ),
    );
    gRadar.appendChild(
      radarPick(
        '🎨 Estilo',
        [
          ['tactical', 'Táctico'],
          ['minimal', 'Mínimo'],
          ['neon', 'Neón'],
        ],
        rcfg.style,
        'style',
      ),
    );

    const opRow = document.createElement('div');
    opRow.className = 'set-row';
    opRow.innerHTML = '<span>🌫 Transparencia</span>';
    const opWrap = document.createElement('div');
    opWrap.className = 'set-slider';
    const opInput = document.createElement('input');
    opInput.type = 'range';
    opInput.min = '25';
    opInput.max = '100';
    opInput.step = '1';
    opInput.value = String(Math.round(rcfg.opacity * 100));
    const opVal = document.createElement('span');
    opVal.className = 'set-val';
    opVal.textContent = Math.round(rcfg.opacity * 100) + '%';
    opInput.oninput = () => {
      const v = parseInt(opInput.value, 10);
      opVal.textContent = v + '%';
      applyRadar({ opacity: v / 100 });
    };
    opWrap.appendChild(opInput);
    opWrap.appendChild(opVal);
    opRow.appendChild(opWrap);
    gRadar.appendChild(opRow);

    gRadar.appendChild(radarSwitch('— Estela del recorrido', 'trail', rcfg.trail));
    gRadar.appendChild(radarSwitch('▮ Marcas de tubos', 'pipes', rcfg.pipes));
    gRadar.appendChild(radarSwitch('🪙 Monedas cercanas', 'coins', rcfg.coins));
    gRadar.appendChild(radarSwitch('🧭 Brújula de progreso', 'compass', rcfg.compass));
    gRadar.appendChild(radarSwitch('🏷 Nombres y etiquetas', 'labels', rcfg.labels));
    gRadar.appendChild(radarColor('🔵 Color propio', 'me', rcfg.me));
    gRadar.appendChild(radarColor('🟠 Color del rival', 'rival', rcfg.rival));
    gRadar.appendChild(radarColor('🔷 Color de rejilla', 'grid', rcfg.grid));

    const radarReset = document.createElement('button');
    radarReset.className = 'btn btn-ghost';
    radarReset.style.marginTop = '8px';
    radarReset.textContent = '↩ Restablecer radar';
    radarReset.onclick = () => {
      SND.sfx.click();
      SAVE.resetRadar();
      if (window.RADAR) RADAR.refresh();
      renderSettings();
      toast('🗺️ Radar restablecido', 'good');
    };
    gRadar.appendChild(radarReset);
    const radarNote = document.createElement('div');
    radarNote.className = 'set-note';
    radarNote.textContent =
      'Los cambios se guardan al instante y se aplican en la siguiente carrera. Durante el vuelo puedes minimizar u ocultar el radar con sus botones.';
    gRadar.appendChild(radarNote);
    body.appendChild(gRadar);

    const gData = groupTitle('💾 Datos');
    const resetBtn = document.createElement('button');
    resetBtn.className = 'btn btn-danger';
    resetBtn.style.marginTop = '2px';
    resetBtn.textContent = '🗑 Reiniciar todo el progreso';
    resetBtn.onclick = () => {
      SND.sfx.click();
      confirm(
        '¿Reiniciar progreso?',
        'Se borrarán monedas, aves, mapas y logros. Esta acción no se puede deshacer.',
        [
          { label: 'Cancelar', cb: () => {} },
          {
            label: 'Sí, borrar',
            style: 'btn-danger',
            cb: () => {
              SAVE.reset();
              SND.stopMusic();
              location.reload();
            },
          },
        ],
      );
    };
    gData.appendChild(resetBtn);
    const defSet = document.createElement('button');
    defSet.className = 'btn btn-ghost';
    defSet.style.marginTop = '8px';
    defSet.textContent = '↩ Restaurar ajustes predeterminados';
    defSet.onclick = () => {
      SND.sfx.click();
      confirmAction(
        'Restaurar ajustes',
        'Volverán el volumen, control, efectos y accesibilidad a sus valores de fábrica. El progreso NO se borra.',
        () => {
          const st = SAVE.resetSettings();
          SND.setSfx(st.sfx);
          SND.setMusic(st.music);
          SND.setVolumes(st.volS, st.volM);
          if (SND.setMasterVol) SND.setMasterVol(st.volG);
          FX.setReduced(!!st.reduced);
          ENTS.setHC(!!st.hc);
          if (ENTS.setArtStyle) ENTS.setArtStyle(st.artStyle || 'classic');
          document.body.classList.toggle('no-ui-anim', st.uiAnim === false);
          renderSettings();
          toast('↩ Ajustes restaurados', 'good');
        },
      );
    };
    gData.appendChild(defSet);

    // Copia de seguridad manual del progreso (exportar / importar JSON local)
    const expBtn = document.createElement('button');
    expBtn.className = 'btn btn-ghost';
    expBtn.style.marginTop = '8px';
    expBtn.textContent = '📤 Exportar copia del progreso';
    expBtn.onclick = () => {
      SND.sfx.click();
      try {
        const blob = new Blob([SAVE.exportData()], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'pio-vuelo-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => {
          try {
            URL.revokeObjectURL(url);
          } catch (e) {}
        }, 2000);
        toast('📤 Copia exportada al dispositivo', 'good');
      } catch (e) {
        toast('No se pudo exportar el progreso en este navegador', 'warning');
      }
    };
    gData.appendChild(expBtn);

    const impBtn = document.createElement('button');
    impBtn.className = 'btn btn-ghost';
    impBtn.style.marginTop = '8px';
    impBtn.textContent = '📥 Importar copia del progreso';
    impBtn.onclick = () => {
      SND.sfx.click();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.style.display = 'none';
      input.onchange = () => {
        const f = input.files && input.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          confirm(
            'Importar progreso',
            'Se reemplazará el progreso actual por el de la copia. Se guarda una copia de seguridad antes de importar y la página se recargará.',
            [
              { label: 'Cancelar', cb: () => {} },
              {
                label: 'Importar',
                style: 'btn-play',
                cb: () => {
                  const r = SAVE.importData(reader.result);
                  if (!r.ok) {
                    SND.sfx.deny();
                    toast(
                      r.msg === 'storage'
                        ? 'No se pudo escribir en el almacenamiento'
                        : 'El archivo no es una copia válida de Pío Vuelo',
                      'warning',
                    );
                    return;
                  }
                  toast('📥 Progreso importado · recargando…', 'good');
                  setTimeout(() => {
                    try {
                      location.reload();
                    } catch (e) {}
                  }, 600);
                },
              },
            ],
          );
        };
        reader.onerror = () => toast('No se pudo leer el archivo', 'warning');
        reader.readAsText(f);
      };
      document.body.appendChild(input);
      input.click();
    };
    gData.appendChild(impBtn);

    const saveInfo = document.createElement('div');
    saveInfo.className = 'set-note';
    saveInfo.textContent =
      (SAVE.lastSaveError()
        ? '⚠️ El último guardado falló. Revisa el almacenamiento del navegador. '
        : '💾 Guardado local activo (localStorage) · se guarda al cambiar cualquier ajuste y al terminar cada vuelo. ') +
      'Usa Exportar para conservar una copia fuera del navegador.';
    gData.appendChild(saveInfo);
    body.appendChild(gData);

    const about = document.createElement('div');
    about.className = 'prog-card';
    about.style.textAlign = 'center';
    about.innerHTML =
      '<h3>ACERCA DE</h3><div style="font-size:13px;color:#dbe7ff">Pío Vuelo v3.4.2 · Temporada ' +
      DAT.seasonInfo().name +
      ' 🌍<br>Toca la pantalla para volar y esquivar obstáculos.<br><b style="color:#ffe066">Creado por Joseph Games</b> 🐤</div>';
    body.appendChild(about);
  }

  function switchRow(label, key, initVal, onChange) {
    const row = document.createElement('div');
    row.className = 'set-row';
    row.innerHTML =
      '<span>' +
      label +
      '</span><div class="switch' +
      (initVal ? ' on' : '') +
      '" id="sw-' +
      key +
      '"></div>';
    const sw = row.querySelector('.switch');
    sw.onclick = () => {
      const on = !sw.classList.contains('on');
      sw.classList.toggle('on', on);
      SAVE.setSetting(key, on);
      onChange(on);
      SND.sfx.click();
    };
    return row;
  }

  function sliderRow(label, key, initVal, onChange, opts) {
    opts = opts || {};
    const row = document.createElement('div');
    row.className = 'set-row';
    row.innerHTML = '<span>' + label + '</span>';
    const wrap = document.createElement('div');
    wrap.className = 'set-slider';
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(opts.min === undefined ? 0 : opts.min);
    input.max = String(opts.max === undefined ? 1 : opts.max);
    input.step = String(opts.step === undefined ? 0.05 : opts.step);
    input.value = String(initVal);
    const val = document.createElement('span');
    val.className = 'set-val';
    const fmt = (v) => (opts.format ? opts.format(v) : Math.round(v * 100) + '%');
    val.textContent = fmt(initVal);
    input.oninput = () => {
      const v = parseFloat(input.value);
      val.textContent = fmt(v);
      SAVE.setSetting(key, v);
      onChange(v);
    };
    wrap.appendChild(input);
    wrap.appendChild(val);
    row.appendChild(wrap);
    return row;
  }

  /* ---------- MISIONES 📋 ---------- */
  function missionRewardText(r) {
    if (typeof r === 'number') return '+' + r + ' 🪙';
    if (!r || typeof r !== 'object') return 'Recompensa';
    const bits = [];
    if (r.coins) bits.push('+' + r.coins + ' 🪙');
    if (r.parts) bits.push('+' + r.parts + ' 🔩');
    if (r.item) {
      const tk = DAT.TOOLS.find((x) => x.key === r.item);
      bits.push('+' + (r.n || 1) + ' ' + (tk ? tk.icon + ' ' + tk.name : r.item));
    }
    if (r.shields) bits.push('+' + r.shields + ' 🛡️');
    if (r.hat) bits.push('+' + (DAT.getHat(r.hat) || { name: 'Sombrero' }).name);
    if (r.fx) bits.push('+' + (DAT.getFx(r.fx) || { name: 'Estela' }).name);
    return bits.join(' · ') || 'Recompensa';
  }

  function renderMissions() {
    const body = $('genBody');
    body.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'prog-card';
    head.style.textAlign = 'center';
    const done = SAVE.get().stats.missionsDone || 0;
    head.innerHTML =
      '<h3>MISIONES DIARIAS, SEMANALES Y ESPECIALES</h3><div style="font-size:13px;color:#dbe7ff">Completa misiones y reclama recompensas 🪙. <b>Hechas: ' +
      done +
      '</b></div>';
    const readyList = DAT.MISSIONS.filter(
      (m) => !m.adminDisabled && !SAVE.missionDoneToday(m) && SAVE.missionProgress(m) >= m.target,
    );
    if (readyList.length) {
      const all = document.createElement('button');
      all.className = 'btn btn-play';
      all.style.marginTop = '8px';
      all.textContent = '🎁 Reclamar todo (' + readyList.length + ')';
      all.onclick = () => {
        let n = 0;
        readyList.forEach((m) => {
          if (SAVE.claimMission(m)) n++;
        });
        if (n) {
          toast('¡' + n + ' misiones reclamadas!', 'good');
          SND.sfx.level();
          celebrate('¡' + n + ' misiones!', '📋', n > 2);
          SAVE.checkAch().forEach((a) => popAch(a));
          refreshHome();
          keepPlace(renderMissions);
          decoratePanel('missions');
        }
      };
      head.appendChild(all);
    }
    body.appendChild(head);

    const groups = [
      {
        key: 'daily',
        title: '📌 DIARIAS',
        list: DAT.MISSIONS.filter((m) => !m.weekly && !m.special && !m.adminDisabled),
      },
      {
        key: 'weekly',
        title: '🎖 SEMANALES',
        list: DAT.MISSIONS.filter((m) => m.weekly && !m.special && !m.adminDisabled),
      },
      {
        key: 'special',
        title: '⭐ ESPECIALES · no rotan',
        list: DAT.MISSIONS.filter((m) => m.special && !m.adminDisabled),
      },
    ];
    groups.forEach((g) => {
      if (!g.list.length) return;
      const gh = document.createElement('div');
      gh.className = 'prog-card';
      gh.innerHTML = '<h3>' + g.title + '</h3>';
      body.appendChild(gh);
      g.list.forEach((m) => {
        const cur = SAVE.missionProgress(m);
        const target = m.target;
        const pct = Math.min(100, Math.round((cur / target) * 100));
        const claimed = SAVE.missionDoneToday(m);
        const card = document.createElement('div');
        card.className = 'prog-card';
        const ico = m.special ? '⭐ ' : m.weekly ? '🎖 ' : '📌 ';
        card.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<b style="color:#ffe066">' +
          ico +
          m.name +
          '</b>' +
          '<span style="font-size:13px;color:#dbe7ff">' +
          cur +
          ' / ' +
          target +
          '</span></div>' +
          '<div style="font-size:12px;color:#bcd0ff">' +
          m.desc +
          '</div>' +
          '<div class="bar"><i style="width:' +
          pct +
          '%"></i></div>';
        const btn = document.createElement('button');
        btn.className = 'btn ' + (claimed ? 'btn-ghost' : pct >= 100 ? '' : 'btn-ghost');
        btn.disabled = claimed || pct < 100;
        btn.textContent = claimed
          ? '✓ Reclamada'
          : pct >= 100
            ? 'Reclamar ' + missionRewardText(m.reward)
            : 'Faltan ' + (target - cur);
        btn.onclick = () => {
          const r = SAVE.claimMission(m);
          if (r) {
            toast('¡Misión completada! ' + missionRewardText(r.reward), 'good');
            SND.sfx.level();
            celebrate('¡Misión cumplida!', '✅', false);
            keepPlace(renderMissions);
            refreshHome();
          }
          SAVE.checkAch().forEach((a) => popAch(a));
        };
        card.appendChild(btn);
        body.appendChild(card);
      });
    });
  }

  /* ---------- PASE DE VUELO 🎫 ---------- */
  // Todo lo que entrega un nivel, sea de fábrica ({skin:'x'}) o armado en el
  // panel ({coins, items:[{type,id,qty}]}): lista de {type, def, icon, name, n}.
  function rewardParts(r) {
    const out = [];
    const add = (type, id, n) => {
      const def =
        type === 'skin' ? DAT.getSkin(id) : type === 'hat' ? DAT.getHat(id) : type === 'fx' ? DAT.getFx(id) : type === 'map' ? DAT.getMap(id) : type === 'decor' ? DAT.getDecor(id) : DAT.getTool(id);
      const icon = { skin: '🐤', hat: '👒', fx: '✨', map: (def && def.icon) || '🗺', tool: (def && def.icon) || '🎒', decor: (def && def.art) || '🏡' }[type];
      out.push({ type: type, def: def, icon: icon, name: def ? def.name : id, n: n || 1 });
    };
    if (!r) return out;
    ['skin', 'hat', 'fx', 'map', 'decor'].forEach((k) => {
      if (r[k]) add(k, r[k], 1);
    });
    if (r.item) add('tool', r.item, r.n);
    (r.items || []).forEach((it) => add(it.type, it.id, it.type === 'tool' ? it.qty : 1));
    if (r.parts) out.push({ type: 'parts', icon: '🔩', name: r.parts + ' piezas', n: 1 });
    if (r.shields) out.push({ type: 'shields', icon: '🛡️', name: r.shields + ' escudos', n: 1 });
    if (r.coins || !out.length) out.push({ type: 'coins', icon: '🪙', name: (r.coins || 0) + ' monedas', n: 1 });
    return out;
  }
  function passRewardIco(t) {
    const parts = rewardParts(t.reward);
    return Object.assign({}, parts[0], { name: parts.map((p) => p.name + (p.n > 1 && parts.length > 1 ? ' ×' + p.n : '')).join(' + ') });
  }
  // Dibuja un ave, sombrero o estela tal como se ve en vuelo.
  function itemCanvas(type, def, w, h, r) {
    const cv = document.createElement('canvas');
    const k = Math.min(2, window.devicePixelRatio || 1);
    cv.width = w * k;
    cv.height = h * k;
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    const c = cv.getContext('2d');
    c.scale(k, k);
    const isFx = type === 'fx';
    const x = isFx ? w * 0.72 : w / 2 + r * 0.15;
    const y = h / 2 + (type === 'hat' ? r * 0.55 : r * 0.2);
    if (isFx) FX.trailPreview(c, def, x - r * 0.8, y, w * 0.6, Math.max(2.4, r * 0.24));
    ENTS.drawBird(c, x, y, { skin: type === 'skin' ? def : DAT.getSkin('classic'), hat: type === 'hat' ? def.id : null, t: 1, wingPhase: 0.5, r: r });
    return cv;
  }

  function passTrack(title, tiers, reached, claimedList, claimFn, premium, active) {
    const wrap = document.createElement('div');
    wrap.className = 'pass-block' + (premium ? ' premium' : '');
    const head = document.createElement('div');
    head.className = 'pass-block-head';
    const claimable = tiers.reduce(
      (n, t, idx) => n + (reached > idx && claimedList.indexOf(idx) === -1 ? 1 : 0),
      0,
    );
    head.innerHTML =
      '<span class="pass-block-t">' +
      (premium ? '💎 ' : '🎫 ') +
      title +
      '</span>' +
      '<span class="pass-block-sub">' +
      reached +
      '/' +
      tiers.length +
      (premium && !active ? ' · bloqueada' : '') +
      '</span>';
    if (claimable > 0) {
      const all = document.createElement('button');
      all.className = 'btn btn-small pass-all';
      all.textContent = 'Reclamar todo (' + claimable + ')';
      all.onclick = () => {
        let n = 0;
        for (let idx = 0; idx < tiers.length; idx++) {
          if (reached > idx && claimedList.indexOf(idx) === -1 && claimFn(idx)) n++;
        }
        if (n) {
          SND.sfx.level();
          toast('+' + n + ' recompensas reclamadas', 'good');
          keepPlace(renderPass);
          refreshHome();
        }
        SAVE.checkAch().forEach((a) => popAch(a));
      };
      head.appendChild(all);
    }
    wrap.appendChild(head);

    const track = document.createElement('div');
    track.className = 'pass-track';
    const scroll = document.createElement('div');
    scroll.className = 'pass-track-scroll';
    const curI = reached - 1;
    tiers.forEach((t, idx) => {
      const claimed = claimedList.indexOf(idx) !== -1;
      const can = active && !claimed && reached > idx;
      const rw = passRewardIco(t);
      const isExcl = rewardParts(t.reward).some((p) => p.def && (p.type !== 'tool' || DAT.isExclusive(p.def)));
      const cell = document.createElement('button');
      cell.className =
        'pass-cell' +
        (claimed ? ' claimed' : '') +
        (can ? ' avail' : '') +
        (idx === curI ? ' cur' : '') +
        (premium ? ' prem' : '') +
        (isExcl ? ' excl' : '');
      cell.disabled = claimed || !can;
      cell.innerHTML =
        '<div class="pass-cell-ico">' +
        (['skin', 'hat', 'fx'].indexOf(rw.type) !== -1 && rw.def ? '' : rw.icon) +
        (rw.n > 1 ? '<b>×' + rw.n + '</b>' : '') +
        '</div>' +
        '<div class="pass-cell-xp">' +
        t.xp +
        ' XP</div>' +
        '<div class="pass-cell-name">' +
        rw.name +
        '</div>' +
        (claimed
          ? '<div class="pass-cell-st ok">✓</div>'
          : can
            ? '<div class="pass-cell-st">Reclamar</div>'
            : premium && !active
              ? '<div class="pass-cell-st lock">🎫</div>'
              : '<div class="pass-cell-st lock">🔒</div>');
      if (['skin', 'hat', 'fx'].indexOf(rw.type) !== -1 && rw.def)
        cell.querySelector('.pass-cell-ico').prepend(itemCanvas(rw.type, rw.def, 72, 48, 13));
      cell.onclick = () => {
        if (premium && !active) {
          toast('Desbloquea el Pase Prémium para reclamar esta línea', 'info');
          return;
        }
        if (idx >= reached) {
          toast(
            'Necesitas ' + t.xp + ' XP (te faltan ' + (t.xp - SAVE.passSeasonXp()) + ')',
            'info',
          );
          return;
        }
        const r = claimFn(idx);
        if (r) {
          toast(
            r.converted
              ? 'Ya tenías esa recompensa: +250 🪙'
              : '¡Recompensa ' + (premium ? 'prémium' : 'del Pase') + '! 🎫',
            'good',
          );
          SND.sfx.level();
          keepPlace(renderPass);
          refreshHome();
        }
        SAVE.checkAch().forEach((a) => popAch(a));
      };
      scroll.appendChild(cell);
    });
    track.appendChild(scroll);
    wrap.appendChild(track);
    return wrap;
  }

  function renderPass() {
    const body = $('genBody');
    body.innerHTML = '';
    const se = DAT.seasonInfo();
    const tiers = DAT.passTiers();
    const ptiers = DAT.passPremiumTiers();
    const xp = SAVE.passSeasonXp();
    const tier = SAVE.passReached();
    const pc = SAVE.passClaimedCount();
    const active = SAVE.passPremiumActive();
    const ptier = SAVE.passPremiumReached();
    const ppc = SAVE.passPremiumClaimedCount();

    const head = document.createElement('div');
    head.className = 'prog-card';
    head.style.border = '2px solid ' + se.accent;
    head.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;justify-content:center;flex-wrap:wrap">' +
      '<span style="font-size:28px">' +
      se.pass.icon +
      ' ' +
      se.icon +
      '</span>' +
      '<div><h3 style="margin:0;color:' +
      se.accent +
      '">' +
      se.pass.name.toUpperCase() +
      '</h3>' +
      '<div style="font-size:12px;color:#dbe7ff">' +
      se.name +
      ' ' +
      DAT.seasonKey() +
      ' · ' +
      se.months +
      '</div></div></div>' +
      '<div style="font-size:20px;font-weight:900;color:#ffe066;margin:8px 0 4px">' +
      xp +
      ' XP' +
      '<span style="font-size:12px;color:#8aa0cc"> · Gratis nv ' +
      tier +
      '/' +
      tiers.length +
      ' · ' +
      pc +
      ' reclamadas</span></div>' +
      '<div class="pass-prog-bar"><div class="pass-prog-fill" style="width:' +
      Math.min(100, Math.round((tier / tiers.length) * 100)) +
      '%"></div></div>' +
      '<div style="font-size:11px;color:#8aa0cc;margin-top:6px">⚡ El Pase y el Prémium rotan cada temporada real.</div>';
    body.appendChild(head);

    /* Tarjeta de compra / estado del Pase Prémium */
    const prem = document.createElement('div');
    prem.className = 'pass-premium-card' + (active ? ' active' : '');
    if (active) {
      prem.innerHTML =
        '<div class="ppc-top"><span class="ppc-ico">💎</span><div>' +
        '<div class="ppc-title">PASE PRÉMIUM ACTIVO</div>' +
        '<div class="ppc-sub">' +
        ptier +
        '/' +
        ptiers.length +
        ' niveles · ' +
        ppc +
        ' recompensas exclusivas reclamadas</div></div></div>' +
        '<div class="ppc-note">Las recompensas 💎 solo se consiguen aquí: no se venden en la tienda ni salen en cajas.</div>';
    } else {
      prem.innerHTML =
        '<div class="ppc-top"><span class="ppc-ico">💎</span><div>' +
        '<div class="ppc-title">PASE PRÉMIUM · ' +
        se.name +
        '</div>' +
        '<div class="ppc-sub">Desbloquea ' +
        ptiers.length +
        ' recompensas exclusivas de esta temporada.</div></div></div>' +
        '<div class="ppc-price"><span class="coin-ico"></span> ' +
        DAT.passPremiumPrice() +
        ' 🪙 · dura toda la temporada</div>' +
        '<div class="ppc-note">Aves, sombreros, estelas, herramientas y un mapa exclusivos. Al cambiar de temporada se vuelve a comprar.</div>';
      const buy = document.createElement('button');
      buy.className = 'btn ppc-buy';
      buy.textContent = '💎 DESBLOQUEAR PASE PRÉMIUM';
      buy.onclick = () => {
        const doBuy = () => {
          const res = SAVE.buyPassPremium();
          if (res.ok) {
            SND.sfx.buy();
            toast('¡Pase Prémium desbloqueado! 💎', 'good');
            keepPlace(renderPass);
            refreshHome();
            $('genCoins').textContent = SAVE.get().coins;
          } else if (res.msg === 'no_money') {
            SND.sfx.deny();
            toast(
              'Necesitas ' + DAT.passPremiumPrice() + ' 🪙 (tienes ' + SAVE.get().coins + ')',
              '',
            );
          } else if (res.msg === 'active') {
            toast('El Pase Prémium ya está activo esta temporada', 'info');
          }
        };
        if (SAVE.get().set.confirmBuy) {
          confirmAction(
            'Pase Prémium ' + DAT.seasonKey(),
            'Precio: ' +
              DAT.passPremiumPrice() +
              ' 🪙 · Saldo: ' +
              SAVE.get().coins +
              ' 🪙\nSe activa para toda la temporada actual.',
            doBuy,
          );
        } else doBuy();
      };
      prem.appendChild(buy);
    }
    body.appendChild(prem);

    body.appendChild(
      passTrack(
        'Línea Gratuita',
        tiers,
        tier,
        SAVE.get().passClaimed,
        SAVE.claimPassTier,
        false,
        true,
      ),
    );
    body.appendChild(
      passTrack(
        'Línea Prémium',
        ptiers,
        ptier,
        SAVE.get().passPremiumClaimed,
        SAVE.claimPassPremiumTier,
        true,
        active,
      ),
    );

    const note = document.createElement('div');
    note.className = 'panel-note';
    note.textContent =
      '🎫 Sube de nivel jugador para avanzar en ambas líneas. El Prémium no caduca a mitad de temporada, pero sí al cambiar de estación.';
    body.appendChild(note);
  }

  /* ---------- HOGAR: nido, incubadora y decoración ---------- */
  function renderHome(initialTab) {
    const body = $('genBody');
    body.innerHTML = ''; // re-entradas (comprar/equipar) no duplican las pestañas
    const tabs = document.createElement('div');
    tabs.className = 'tabs shop-tabs';
    const cats = [
      ['nest', '🪺', 'Nido'],
      ['eggs', '🥚', 'Huevos'],
      ['decor', '🎨', 'Decoración'],
    ];
    let activeTab = initialTab && cats.some((c) => c[0] === initialTab) ? initialTab : 'nest';
    panelTab.home = activeTab;
    const mkTabs = () => {
      tabs.innerHTML = '';
      cats.forEach((c) => {
        const b = document.createElement('button');
        b.className = 'tab' + (c[0] === activeTab ? ' active' : '');
        b.innerHTML =
          '<span class="tab-ico">' + c[1] + '</span><span class="tab-t">' + c[2] + '</span>';
        b.onclick = () => {
          activeTab = panelTab.home = c[0];
          SND.sfx.click();
          mkTabs();
          drawTab();
        };
        tabs.appendChild(b);
      });
    };
    const drawTab = () => {
      body.querySelectorAll('.home-tab-body').forEach((x) => x.remove());
      const tb = document.createElement('div');
      tb.className = 'home-tab-body';
      if (activeTab === 'nest') drawNestTab(tb);
      else if (activeTab === 'eggs') drawEggsTab(tb);
      else drawDecorTab(tb);
      body.appendChild(tb);
      $('genBody').scrollTop = 0;
    };
    body.appendChild(tabs);
    mkTabs();
    drawTab();
  }

  function drawNestTab(tb) {
    const s = SAVE.get();
    const ni = DAT.nestInfo(s.stats.coinsGot || 0);
    const cv = document.createElement('canvas');
    cv.width = 720;
    cv.height = 480;
    cv.style.cssText =
      'width:100%;max-width:540px;height:auto;margin:0 auto;display:block;border-radius:22px;border:3px solid rgba(255,255,255,.85);box-shadow:0 12px 30px rgba(8,20,60,.45),0 0 0 4px rgba(255,214,102,.25),0 0 28px rgba(255,214,102,.25);';
    const c = cv.getContext('2d');
    drawNestScene(c, 2, performance.now());
    tb.appendChild(cv);
    const loop = (t) => {
      if (!cv.isConnected) return;
      drawNestScene(c, 2, t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    const info = document.createElement('div');
    info.className = 'panel-note';
    info.innerHTML =
      '<div class="nest-line"><span class="nest-ico">🪺</span><span class="nest-lvl">Nivel ' +
      (ni.level + 1) +
      ': ' +
      ni.name +
      '</span></div>' +
      '<div class="eggbar"><i style="width:' +
      ni.pct +
      '%"></i></div>' +
      '<div style="margin-top:6px;font-size:12px;color:#dbe7ff">' +
      'Cada moneda recogida en vuelo añade un objeto al nido (llevas <b>' +
      ni.objCount +
      '</b> de ' +
      DAT.NEST_MAX_OBJ +
      ').' +
      (ni.next
        ? '<br>Próximo nivel: <b>' +
          ni.next.name +
          '</b> con ' +
          ni.next.coins +
          ' monedas en vuelo.'
        : '<br>¡Nido legendario! 🎉') +
      '</div>';
    tb.appendChild(info);

    const note = document.createElement('div');
    note.className = 'panel-note';
    note.innerHTML =
      '🪺 El nido crece con tus vuelos y la incubadora funciona con tiempo real: los huevos eclosionan aunque no juegues.';
    tb.appendChild(note);
  }

  function drawEggsTab(tb) {
    const eggs = DAT.EGGS.filter((e) => !e.adminDisabled);
    const s = SAVE.get();
    // incubadora actual
    const incub = document.createElement('div');
    incub.className = 'panel-note';
    let html =
      '<div style="font-weight:900;color:#ffe066">🥚 INCUBADORA · ' +
      SAVE.eggSlotsFree() +
      ' hueco' +
      (SAVE.eggSlotsFree() === 1 ? '' : 's') +
      ' libre' +
      (SAVE.eggSlotsFree() === 1 ? '' : 's') +
      '</div>';
    const inc = SAVE.eggIncubating();
    if (!inc.length) {
      html +=
        '<div style="font-size:12px;color:#dbe7ff;margin-top:4px">Sin huevos incubando. Compra uno abajo y vuelve cuando eclosione.</div>';
    } else {
      inc.forEach((e, i) => {
        const d = DAT.getEgg(e.id);
        html +=
          '<div class="eggpill' +
          (e.done ? ' ready' : '') +
          '">' +
          '<span class="eggpill-ico">' +
          (e.done ? '🐣' : '🥚') +
          '</span>' +
          '<span class="eggpill-name">' +
          (d ? d.name : 'Huevo') +
          '</span>' +
          '<span class="eggbar sm"><i style="width:' +
          e.pct +
          '%"></i></span>' +
          (e.done
            ? '<button class="eggpill-btn" data-hatch="' + i + '">Eclosionar</button>'
            : '<span class="eggpill-time">' + fmtLeft(e.leftMs) + '</span>') +
          '</div>';
      });
    }
    incub.innerHTML = html;
    incub.querySelectorAll('[data-hatch]').forEach((b) => {
      b.onclick = () => {
        SND.sfx.click();
        hatchEggAction(parseInt(b.getAttribute('data-hatch'), 10));
        keepPlace(() => renderHome('eggs'));
      };
    });
    tb.appendChild(incub);

    // huevos a comprar
    const grid = document.createElement('div');
    grid.className = 'items';
    eggs.forEach((e) => {
      const card = document.createElement('div');
      card.className = 'item';
      const can = s.coins >= e.price && SAVE.eggSlotsFree() > 0;
      card.innerHTML =
        '<div class="i-art" style="font-size:40px">' +
        e.icon +
        '</div>' +
        '<div class="i-name">' +
        e.name +
        '</div>' +
        '<div class="i-desc">' +
        e.desc +
        '</div>' +
        '<button class="i-price" style="' +
        (can ? '' : 'opacity:.5') +
        '">🥚 ' +
        e.price +
        ' 🪙</button>';
      card.querySelector('.i-price').onclick = () => {
        SND.sfx.click();
        if (SAVE.eggSlotsFree() <= 0) {
          SND.sfx.deny();
          toast('Incubadora llena: eclosiona un huevo antes de comprar otro 🥚', 'info');
          return;
        }
        if (s.coins < e.price) {
          SND.sfx.deny();
          toast('No tienes suficientes monedas 💤', '');
          return;
        }
        const doBuy = () => {
          const r = SAVE.buyEgg(e.id);
          if (r.ok) {
            toast(
              '🥚 ' + e.name + ' incubando (' + e.mins + ' min) — vuelve luego para eclosionarlo',
              'good',
            );
            keepPlace(() => renderHome('eggs'));
            refreshHome();
            $('genCoins').textContent = SAVE.get().coins;
          } else {
            SND.sfx.deny();
            toast(r.msg === 'no_money' ? 'No tienes suficientes monedas 💤' : r.msg, '');
          }
        };
        if (s.set.confirmBuy) {
          confirmAction(
            'Comprar ' + e.name,
            'Precio: ' +
              e.price +
              ' 🪙 · Saldo: ' +
              s.coins +
              ' 🪙\nIncubará durante ' +
              e.mins +
              ' min.',
            doBuy,
          );
        } else doBuy();
      };
      grid.appendChild(card);
    });
    tb.appendChild(grid);
    const note = document.createElement('div');
    note.className = 'panel-note';
    note.textContent =
      'Los huevos eclosionan en un ave o una estela que aún no tengas. Cuanto mejor sea el huevo, más tiempo incuba.';
    tb.appendChild(note);
  }

  function drawDecorTab(tb) {
    const s = SAVE.get();
    const cats = [
      ['bg', '🖼️ Fondo'],
      ['floor', '🧺 Suelo'],
      ['poster', '🪧 Póster'],
      ['rug', '🧵 Alfombra'],
      ['plant', '🪴 Plantas'],
      ['prop', '🏡 Adornos'],
      ['light', '💡 Luces'],
    ];
    cats.forEach((cat) => {
      const sec = document.createElement('div');
      sec.className = 'shop-sec';
      sec.textContent = cat[1];
      tb.appendChild(sec);
      const grid = document.createElement('div');
      grid.className = 'items';
      DAT.decorsByCat(cat[0])
        .filter((d) => !d.adminDisabled && (!d.theme || SAVE.isDecorOwned(d.id) || DAT.themeActive(d.theme)))
        .forEach((d) => {
          const owned = SAVE.isDecorOwned(d.id);
          const equipped = s.nest.decor[cat[0]] === d.id;
          const card = document.createElement('div');
          card.className = 'item';
          card.innerHTML =
            '<div class="i-art" style="background:linear-gradient(165deg,' +
            d.bg1 +
            ', ' +
            d.bg2 +
            ')">' +
            '<span style="font-size:30px">' +
            (d.art || '⬜') +
            '</span></div>' +
            '<div class="i-name">' +
            d.name +
            '</div>' +
            '<button class="i-price" style="' +
            (owned ? '' : 'opacity:.85') +
            '">' +
            (equipped
              ? '✔ En uso'
              : owned
                ? 'Equipar'
                : d.price === 0
                  ? 'Gratis'
                  : d.price + ' 🪙') +
            '</button>';
          card.querySelector('.i-price').onclick = () => {
            SND.sfx.click();
            const doBuy = () => {
              if (!owned) {
                if (s.coins < d.price) {
                  SND.sfx.deny();
                  toast('No tienes suficientes monedas 💤', '');
                  return;
                }
                const r = SAVE.buyDecor(d.id);
                if (!r.ok) {
                  SND.sfx.deny();
                  toast(r.msg === 'no_money' ? 'No tienes suficientes monedas 💤' : r.msg, '');
                  return;
                }
                toast('🎨 ¡Decoración comprada!', 'good');
              }
              SAVE.equipDecor(cat[0], d.id);
              refreshHome();
              keepPlace(() => renderHome('decor'));
              $('genCoins').textContent = SAVE.get().coins;
            };
            if (!owned && d.price > 0 && s.set.confirmBuy) {
              confirmAction(
                'Comprar ' + d.name,
                'Precio: ' + d.price + ' 🪙 · Saldo: ' + s.coins + ' 🪙\nSe equipará en el nido.',
                doBuy,
              );
            } else doBuy();
          };
          grid.appendChild(card);
        });
      tb.appendChild(grid);
    });
  }

  return {
    hideAllScreens,
    showLoading,
    showHome,
    refreshHome,
    startTutorialPlay,
    openDailyStreak,
    applyThemeLook,
    setHudVisible,
    showStartHint,
    setPaused,
    askLeaveMatch,
    setResumeCountdown,
    refreshHudTools,
    updateEffectTimers,
    showGameOver,
    showModeClear,
    rematchPending,
    rematchGo,
    rematchStop,
    pvpCountdown,
    toast,
    celebrate,
    albumToast,
    confirm,
    openGeneric,
    refreshOpenPanel,
    closeGeneric,
    showModePick,
    setTours,
    setTourGate: (f) => (tourGate = f),
    closeModePick,
    isModePickOpen,
    openMultiplayer,
    leaveMultiplayer: mpLeaveRoom,
    refreshMultiplayer: renderMultiplayer,
    openGoalMode,
    accountChoice,
    popAch,
    setRemoteState,
    getRemoteConfig,
    isAppOutdated,
    copyText,
    updateApp,
    isInstalledApp,
    getRemoteBan,
    activeRemoteEvents,
    renderEvents,
    current: () => currentGeneric,
  };
})();
