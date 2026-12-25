/* Entidades: pajarito, obstáculos (tubos) y monedas + dibujado de skins/sombreros */
window.ENTS = (function () {
  'use strict';

  let HC = false; // contraste alto (ajustes)
  function setHC(v) {
    HC = !!v;
  }

  // Edad de los tubos (0..1): musgo, grietas y enredaderas aparecen con la puntuación.
  let PIPE_AGE = 0;
  let SNOW = 0; // nieve acumulada (0..1) que viene del clima
  function setSnow(v) {
    SNOW = Math.max(0, Math.min(1, v || 0));
  }
  let LOWFX = false; // modo bajo consumo: sin texturas finas
  function setPipeAge(v) {
    PIPE_AGE = Math.max(0, Math.min(1, v || 0));
  }
  function setLowFx(v) {
    LOWFX = !!v;
  }
  function seedOf(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function rnd01(seed, k) {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  /* Plumaje: plumitas en forma de escama en pecho y lomo, penacho, y un diseño
   * propio por ave (manchas, listas, pecas o liso) derivado de su id. */
  function drawPlumage(ctx, r, skin, body, belly, wingC, t) {
    const sd = seedOf(String(skin.id || skin.name || 'x'));
    const pat = sd % 4; // 0 liso, 1 manchas, 2 listas, 3 pecas
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.98, r * 0.92, 0, 0, Math.PI * 2);
    ctx.clip();
    // escamas del pecho (filas de arcos que se solapan)
    ctx.strokeStyle = 'rgba(0,0,0,0.13)';
    ctx.lineWidth = r * 0.05;
    ctx.lineCap = 'round';
    for (let row = 0; row < 3; row++) {
      const yy = r * (0.2 + row * 0.2);
      const n = 3 - (row === 2 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const xx = -r * 0.42 + (i + (row % 2) * 0.5) * r * 0.34;
        ctx.beginPath();
        ctx.arc(xx, yy, r * 0.13, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }
    // plumitas del lomo (más claras al sol)
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 5; i++) {
      const xx = -r * 0.7 + i * r * 0.3;
      ctx.beginPath();
      ctx.arc(xx, -r * 0.5 - (i % 2) * r * 0.08, r * 0.12, 1.1 * Math.PI, 1.9 * Math.PI);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    // diseño propio del ave
    if (pat === 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.ellipse(-r * 0.6 + rnd01(sd, k) * r * 1.1, -r * 0.55 + rnd01(sd, k + 9) * r * 0.5, r * 0.1, r * 0.07, rnd01(sd, k + 3) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pat === 2) {
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = r * 0.09;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.2 + k * r * 0.22, -r * 0.95);
        ctx.quadraticCurveTo(-r * 0.05 + k * r * 0.22, -r * 0.45, -r * 0.3 + k * r * 0.22, -r * 0.05);
        ctx.stroke();
      }
    } else if (pat === 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let k = 0; k < 8; k++) {
        ctx.beginPath();
        ctx.arc(-r * 0.7 + rnd01(sd, k) * r * 1.3, -r * 0.7 + rnd01(sd, k + 20) * r * 0.7, r * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    // penacho de plumas sobre la cabeza que se agita con el aire
    ctx.save();
    ctx.translate(r * 0.18, -r * 0.88);
    for (let f = 0; f < 3; f++) {
      ctx.save();
      ctx.rotate(-0.35 + f * 0.28 + Math.sin(t * 5 + f) * 0.08);
      ctx.fillStyle = f === 1 ? wingC : lighten(wingC, 8);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-r * 0.1, -r * 0.3, 0, -r * (0.34 + f * 0.04));
      ctx.quadraticCurveTo(r * 0.12, -r * 0.2, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /* Edad del tubo: musgo, grietas, manchas de óxido (dentro del recorte). */
  function agePipeBody(ctx, pipe, pw, topH, botY, botH, age, H) {
    if (pipe._s === undefined) pipe._s = (Math.random() * 1e6) | 0;
    const sd = pipe._s;
    ctx.save();
    // musgo que sube desde la base de cada tubo
    const mossA = 0.12 + age * 0.34;
    ctx.fillStyle = 'rgba(58,128,52,' + mossA.toFixed(2) + ')';
    const n = 3 + Math.floor(age * 9);
    for (let k = 0; k < n; k++) {
      const up = rnd01(sd, k) * age * 0.6;
      const yy = botY + botH * (1 - up) - 6;
      ctx.beginPath();
      ctx.ellipse(pipe.x + rnd01(sd, k + 40) * pw, Math.min(H, yy), 6 + rnd01(sd, k + 80) * 10, 3 + rnd01(sd, k + 5) * 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pipe.x + rnd01(sd, k + 140) * pw, Math.max(0, topH - 14 - rnd01(sd, k + 90) * age * 60), 5 + rnd01(sd, k + 7) * 8, 3 + rnd01(sd, k + 8) * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // grietas
    if (age > 0.25) {
      ctx.strokeStyle = 'rgba(30,20,10,' + (0.18 + age * 0.22).toFixed(2) + ')';
      ctx.lineWidth = 1.4;
      const nc = 1 + Math.floor(age * 3);
      for (let c = 0; c < nc; c++) {
        const top = rnd01(sd, c + 200) < 0.5;
        let x = pipe.x + pw * (0.2 + rnd01(sd, c + 210) * 0.6);
        let y = top ? topH * (0.2 + rnd01(sd, c + 220) * 0.5) : botY + botH * (0.1 + rnd01(sd, c + 230) * 0.5);
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let q = 0; q < 5; q++) {
          x += (rnd01(sd, c * 9 + q + 300) - 0.5) * 14;
          y += 9 + rnd01(sd, c * 9 + q + 400) * 9;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    // óxido que gotea
    if (age > 0.6) {
      ctx.fillStyle = 'rgba(120,70,30,' + (0.10 + (age - 0.6) * 0.25).toFixed(2) + ')';
      for (let k = 0; k < 3; k++) {
        const x = pipe.x + pw * (0.15 + rnd01(sd, k + 500) * 0.7);
        ctx.fillRect(x, botY + 4, 3, botH * (0.15 + rnd01(sd, k + 510) * 0.3));
      }
    }
    ctx.restore();
  }

  /* Enredaderas que cuelgan del borde del tubo superior y se mecen. */
  function agePipeVines(ctx, pipe, pw, capBottomY, age, t) {
    if (age < 0.4) return;
    const sd = pipe._s || 1;
    const n = age > 0.75 ? 3 : 2;
    ctx.save();
    ctx.lineCap = 'round';
    for (let v = 0; v < n; v++) {
      const x0 = pipe.x + pw * (0.15 + 0.35 * v) + rnd01(sd, v) * 6;
      const len = 24 + (age - 0.4) * 70 + rnd01(sd, v + 5) * 18;
      const sw = Math.sin(t * 1.8 + pipe.x * 0.04 + v) * 5;
      ctx.strokeStyle = '#3d8a36';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x0, capBottomY - 2);
      ctx.quadraticCurveTo(x0 + sw * 0.6, capBottomY + len * 0.5, x0 + sw, capBottomY + len);
      ctx.stroke();
      ctx.fillStyle = '#62bd55';
      for (let l = 1; l <= 3; l++) {
        const k = l / 3.4;
        ctx.beginPath();
        ctx.ellipse(x0 + sw * k * k + (l % 2 ? 4 : -4), capBottomY + len * k, 4.4, 2.2, l % 2 ? 0.7 : -0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      if (age > 0.85 && v === 0) {
        ctx.fillStyle = '#ff8fb1';
        ctx.beginPath();
        ctx.arc(x0 + sw, capBottomY + len, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  let ART_STYLE = 'classic'; // 'classic' (vectorial, de siempre) o 'pixel' (retro pixel-art HD)
  function setArtStyle(v) {
    ART_STYLE = v === 'pixel' ? 'pixel' : 'classic';
  }

  /* ---------- Sprite retro "pixel-art HD" del ave ----------
   * No se reescribe el dibujo vectorial: se renderiza una vez a un canvas
   * aparte, se reduce a una grilla pequeña (promediando colores) y se vuelve
   * a ampliar sin suavizado, lo que da el típico bloque de píxel duro sin
   * tener que mantener un pipeline de dibujo nuevo ni perder rendimiento
   * (el resultado se cachea por skin + postura del ala, no se recalcula
   * fotograma a fotograma). */
  const _pixelBirdCache = new Map();
  function getPixelBirdSprite(skin, r, wingPhase) {
    const wingBucket = Math.round(wingPhase * 9) / 9;
    const skinKey =
      (skin && (skin.id || skin.key)) ||
      [skin && skin.body, skin && skin.belly, skin && skin.wing].join(',');
    const cacheKey = skinKey + '|' + wingBucket + '|' + Math.round(r);
    const hit = _pixelBirdCache.get(cacheKey);
    if (hit) return hit;

    const size = Math.max(24, Math.ceil(r * 2.8));
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    octx.translate(size / 2, size / 2);
    drawBird(octx, 0, 0, {
      skin: skin,
      t: 0,
      wingPhase: wingBucket,
      squash: 1,
      scale: 1,
      rot: 0,
      r: r,
      forceVector: true, // evita recursión: dibuja siempre la versión suave aquí dentro
    });

    // reduce a una grilla de "mega-píxeles" (promedia colores al achicar)...
    const blocks = Math.max(9, Math.round(size / 6));
    const small = document.createElement('canvas');
    small.width = blocks;
    small.height = blocks;
    const sctx = small.getContext('2d');
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(off, 0, 0, size, size, 0, 0, blocks, blocks);

    // ...y vuelve a ampliar SIN suavizar, para que el borde quede duro.
    const big = document.createElement('canvas');
    big.width = size;
    big.height = size;
    const bctx = big.getContext('2d');
    bctx.imageSmoothingEnabled = false;
    bctx.drawImage(small, 0, 0, blocks, blocks, 0, 0, size, size);

    const out = { canvas: big, size: size };
    if (_pixelBirdCache.size > 240) _pixelBirdCache.clear(); // evita fugas con muchas skins/fases
    _pixelBirdCache.set(cacheKey, out);
    return out;
  }

  /* ---------- Caché de gradientes (optimización para gama baja) ----------
   * Crear un CanvasGradient tiene un coste real y antes se repetía cada
   * fotograma por cada ave y por cada tubo visible (hasta ~10-12 por
   * fotograma). El cuerpo del ave y los tubos se pintan en coordenadas
   * LOCALES (el contexto ya está trasladado antes de rellenar), así que el
   * mismo gradiente sirve mientras no cambie el color o el tamaño: solo se
   * recrea cuando cambia esa combinación, no en cada fotograma. */
  const _birdGradCache = new Map();
  function getBirdBodyGradient(ctx, body, r) {
    const key = body + '|' + r.toFixed(1);
    let g = _birdGradCache.get(key);
    if (!g) {
      g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r * 1.15);
      g.addColorStop(0, lighten(body, 25));
      g.addColorStop(1, body);
      if (_birdGradCache.size > 48) _birdGradCache.clear(); // tope de seguridad
      _birdGradCache.set(key, g);
    }
    return g;
  }

  const _pipeGradCache = new Map();
  function getPipeBodyGradient(ctx, col, w) {
    const key = 'b|' + col + '|' + w;
    let g = _pipeGradCache.get(key);
    if (!g) {
      g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.18)');
      g.addColorStop(0.18, col);
      g.addColorStop(0.45, lighten(col, 24));
      g.addColorStop(0.72, col);
      g.addColorStop(1, 'rgba(0,0,0,0.22)');
      if (_pipeGradCache.size > 48) _pipeGradCache.clear();
      _pipeGradCache.set(key, g);
    }
    return g;
  }
  function getPipeCapGradient(ctx, rim, cap) {
    const key = 'c|' + rim + '|' + cap;
    let g = _pipeGradCache.get(key);
    if (!g) {
      g = ctx.createLinearGradient(0, 0, 0, cap);
      g.addColorStop(0, lighten(rim, 18));
      g.addColorStop(0.5, rim);
      g.addColorStop(1, 'rgba(0,0,0,0.18)');
      if (_pipeGradCache.size > 48) _pipeGradCache.clear();
      _pipeGradCache.set(key, g);
    }
    return g;
  }

  /* ============ PAJARITO ============ */
  function drawBird(ctx, x, y, opts) {
    const skin = opts.skin;
    const t = opts.t; // tiempo global
    const wing = opts.wingPhase; // 0..1
    const squash = opts.squash || 1;
    const scale = opts.scale || 1;
    const rot = opts.rot || 0;
    const r = opts.r || 17; // radio visual de referencia

    // Estilo retro "pixel-art HD": usa el sprite cacheado y sale, sin tocar
    // el dibujo vectorial de abajo (que sigue siendo el de siempre).
    if (ART_STYLE === 'pixel' && !opts.forceVector && !skin.rainbow && !skin.nebula) {
      const sprite = getPixelBirdSprite(skin, r, wing);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(scale / squash, scale * squash);
      if (opts.ghost) ctx.globalAlpha *= 0.68;
      if (skin.ghost) ctx.globalAlpha *= 0.82;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite.canvas, -sprite.size / 2, -sprite.size / 2, sprite.size, sprite.size);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale / squash, scale * squash);
    if (opts.ghost) ctx.globalAlpha *= 0.68; // modo fantasma: semi-transparente

    // color body (especiales)
    let body = skin.body,
      belly = skin.belly,
      wingC = skin.wing;
    if (skin.rainbow) {
      const h = (t * 220) % 360;
      body = 'hsl(' + h + ',90%,62%)';
      belly = 'hsl(' + ((h + 40) % 360) + ',90%,80%)';
      wingC = 'hsl(' + ((h + 120) % 360) + ',90%,55%)';
    } else if (skin.nebula) {
      body = 'hsl(' + ((220 + t * 60) % 360) + ',70%,60%)';
      belly = '#ede7f6';
      wingC = '#27166b';
    }

    if (skin.golden) {
      body = '#ffd54f';
      belly = '#fff7cc';
      wingC = '#ffab00';
    } // variante dorada: paleta de oro

    if (skin.ghost) ctx.globalAlpha *= 0.82; // la skin fantasma resta opacidad sin pisar la del modo fantasma

    // cola: abanico de 3 plumas que se agita al volar
    ctx.save();
    ctx.translate(-r * 0.95, r * 0.15);
    for (let f = -1; f <= 1; f++) {
      ctx.save();
      ctx.rotate(-0.5 + f * 0.34 + Math.sin(t * 6 + f * 0.9) * 0.14);
      ctx.fillStyle = f === 0 ? wingC : lighten(wingC, f < 0 ? 10 : -8);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-r * 0.3, -r * 0.5, -r * 0.62 - (f === 0 ? r * 0.08 : 0), -r * 0.28);
      ctx.quadraticCurveTo(-r * 0.42, r * 0.08, 0, r * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // cuerpo (elipse)
    let bg;
    if (skin.rainbow) {
      // Color animado con el tiempo: no se puede cachear, se recrea cada fotograma.
      bg = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r * 1.15);
      const h = (t * 220 + 40) % 360;
      bg.addColorStop(0, 'hsl(' + h + ',90%,74%)');
      bg.addColorStop(0.5, 'hsl(' + ((h + 90) % 360) + ',90%,66%)');
      bg.addColorStop(1, 'hsl(' + ((h + 200) % 360) + ',90%,74%)');
    } else if (skin.nebula) {
      // También animado (el color "body" ya lleva el tono del momento arriba):
      // mismo degradado de siempre, pero sin cachear porque cambia cada fotograma.
      bg = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r * 1.15);
      bg.addColorStop(0, lighten(body, 25));
      bg.addColorStop(1, body);
    } else {
      // Color fijo de la skin: se reutiliza el mismo CanvasGradient entre fotogramas.
      bg = getBirdBodyGradient(ctx, body, r);
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.98, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // panza
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(-r * 0.12, r * 0.35, r * 0.62, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!HC && !LOWFX) drawPlumage(ctx, r, skin, body, belly, wingC, t);

    // brillo brillante (luz arriba-izquierda) y luz de borde abajo
    if (!HC) {
      ctx.save();
      ctx.globalAlpha *= 0.28;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-r * 0.22, -r * 0.55, r * 0.42, r * 0.17, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha *= 0.55;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.9, 0.35, 1.25);
      ctx.stroke();
      ctx.restore();
    }

    // ala (bate)
    ctx.fillStyle = wingC;
    ctx.save();
    ctx.translate(-r * 0.28, -r * 0.05);
    ctx.rotate(Math.sin(wing * Math.PI * 2) * 0.85 - 0.2);
    ctx.beginPath();
    ctx.ellipse(-r * 0.85, 0, r * 0.6, r * 0.34, -0.35, 0, Math.PI * 2);
    ctx.fill();
    if (!HC) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = r * 0.06;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.12);
      ctx.lineTo(-r * 1.25, -r * 0.2);
      ctx.moveTo(-r * 0.55, r * 0.04);
      ctx.lineTo(-r * 1.3, r * 0.02);
      ctx.moveTo(-r * 0.6, r * 0.18);
      ctx.lineTo(-r * 1.15, r * 0.24);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    ctx.restore();

    // ojo: parpadea cada pocos segundos y mira hacia donde se mueve
    const eyeX = r * 0.45;
    const blink = t % 3.7 < 0.13 ? 0.1 : 1;
    const look = Math.max(-1, Math.min(1, rot * 1.6));
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(eyeX, -r * 0.28, r * 0.32, r * 0.32 * blink, 0, 0, Math.PI * 2);
    ctx.fill();
    if (blink > 0.5) {
      ctx.fillStyle = '#20242c';
      ctx.beginPath();
      ctx.arc(eyeX + r * 0.1, -r * 0.28 + look * r * 0.07, r * (look > 0.5 ? 0.13 : 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(eyeX + r * 0.14, -r * 0.33 + look * r * 0.07, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#20242c';
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.moveTo(eyeX - r * 0.25, -r * 0.28);
      ctx.lineTo(eyeX + r * 0.25, -r * 0.28);
      ctx.stroke();
    }

    // pico
    ctx.fillStyle = skin.beak;
    ctx.beginPath();
    ctx.moveTo(eyeX + r * 0.25, -r * 0.06);
    ctx.lineTo(eyeX + r * 0.85, r * 0.08);
    ctx.lineTo(eyeX + r * 0.25, r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = HC ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.18)';
    ctx.lineWidth = HC ? 2.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(eyeX + r * 0.3, r * 0.06);
    ctx.lineTo(eyeX + r * 0.72, r * 0.085);
    ctx.stroke();

    // mejilla
    if (skin.blush || skin.lindo) {
      ctx.fillStyle = 'rgba(240,80,120,0.5)';
      ctx.beginPath();
      ctx.arc(r * 0.3, r * 0.3, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-r * 0.55, r * 0.28, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    } else if (skin.cheek) {
      ctx.globalAlpha *= 0.55;
      ctx.fillStyle = skin.cheek;
      ctx.beginPath();
      ctx.arc(r * 0.3, r * 0.3, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha *= 1 / 0.55; // deshacer el velo de la mejilla sin pisar modo/skin fantasma
    }

    // brillo especiales
    if (skin.shine || skin.sparkle || skin.ice) {
      ctx.fillStyle = skin.shine ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.4, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    // estrella Hada
    if (skin.sparkle) {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 2; i++) {
        const ss = Math.sin(t * 4 + i * 2.4);
        ctx.globalAlpha *= 0.6 + 0.4 * ss;
        ctx.beginPath();
        ctx.arc(-r * (0.9 + i * 0.3), r * (0.6 - i * 0.3), 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha /= 0.6 + 0.4 * ss; // revertir sin pisar modo/skin fantasma
      }
    }

    // skate (gorrito visera) como detalle de skin
    if (skin.skate) {
      ctx.fillStyle = '#ff6e40';
      ctx.beginPath();
      ctx.arc(0, -r * 0.78, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(eyeX - r * 0.1, -r * 0.95);
      ctx.lineTo(eyeX - r * 0.1 + r * 0.3, -r * 0.95 - r * 0.16);
      ctx.lineTo(eyeX - r * 0.1, -r * 0.95 - r * 0.32);
      ctx.closePath();
      ctx.fill();
    }

    // Tigre: rayas oscuras
    if (skin.tiger) {
      ctx.strokeStyle = '#6d4c2a';
      ctx.lineWidth = r * 0.09;
      ctx.globalAlpha = 0.6;
      for (let i = -1; i <= 1; i++) {
        const yy = r * 0.05 + i * r * 0.36;
        ctx.beginPath();
        ctx.moveTo(-r * 0.92, yy);
        ctx.quadraticCurveTo(r * 0.1, yy - r * 0.1, r * 0.86, yy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Michi: orejas + bigotes
    if (skin.kitty) {
      ctx.fillStyle = wingC;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.35);
      ctx.lineTo(-r * 0.3, -r * 1.0);
      ctx.lineTo(-r * 0.02, -r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.35, -r * 0.35);
      ctx.lineTo(r * 0.6, -r * 1.0);
      ctx.lineTo(r * 0.85, -r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f48fb1';
      ctx.beginPath();
      ctx.moveTo(-r * 0.43, -r * 0.4);
      ctx.lineTo(-r * 0.3, -r * 0.78);
      ctx.lineTo(-r * 0.14, -r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.45, -r * 0.4);
      ctx.lineTo(r * 0.6, -r * 0.78);
      ctx.lineTo(r * 0.72, -r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6d7d8a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.5, r * 0.22);
      ctx.lineTo(r * 1.05, r * 0.18);
      ctx.moveTo(r * 0.52, r * 0.32);
      ctx.lineTo(r * 1.1, r * 0.36);
      ctx.stroke();
    }

    // Cacto: púas
    if (skin.cactus) {
      ctx.strokeStyle = '#d5f5d9';
      ctx.lineWidth = 1.4;
      const spikes = [0.4, 1.1, 1.9, 2.6, 3.4, 4.4, 5.0];
      for (let i = 0; i < spikes.length; i++) {
        const a = spikes[i] - Math.PI / 2;
        const x1 = Math.cos(a) * r * 0.98,
          y1 = Math.sin(a) * r * 0.92;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(a) * r * 0.2, y1 + Math.sin(a) * r * 0.2);
        ctx.stroke();
      }
    }

    // Marciano: antena con esfera
    if (skin.alien) {
      ctx.strokeStyle = '#37474f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.28, -r * 0.4);
      ctx.lineTo(r * 0.28, -r * 0.95);
      ctx.stroke();
      ctx.fillStyle = '#ffb300';
      ctx.beginPath();
      ctx.arc(r * 0.28, -r * 1.0, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cuernos (Minotauro, Triceratops, Quimera): tres puntas en la cabeza.
    if (skin.horns) {
      ctx.fillStyle = skin.beak || '#5d4037';
      [-r * 0.3, 0, r * 0.3].forEach((hx, i) => {
        const hh = i === 1 ? r * 0.55 : r * 0.4;
        ctx.beginPath();
        ctx.moveTo(hx - r * 0.12, -r * 0.75);
        ctx.lineTo(hx, -r * 0.75 - hh);
        ctx.lineTo(hx + r * 0.12, -r * 0.75);
        ctx.closePath();
        ctx.fill();
      });
    }

    // Orejas de búho: penachos triangulares + disco facial.
    if (skin.owlEars) {
      ctx.fillStyle = wingC;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.55);
      ctx.lineTo(-r * 0.68, -r * 1.08);
      ctx.lineTo(-r * 0.18, -r * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.1, -r * 0.62);
      ctx.lineTo(r * 0.02, -r * 1.12);
      ctx.lineTo(r * 0.48, -r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = r * 0.08;
      ctx.beginPath();
      ctx.arc(eyeX, -r * 0.28, r * 0.52, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Orejas de zorro + cola esponjosa de punta clara (Zorro Ártico, Kitsune, Yeti).
    if (skin.foxEars) {
      ctx.fillStyle = wingC;
      ctx.beginPath();
      ctx.moveTo(-r * 0.35, -r * 0.6);
      ctx.lineTo(-r * 0.5, -r * 1.15);
      ctx.lineTo(-r * 0.05, -r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.65);
      ctx.lineTo(r * 0.4, -r * 1.15);
      ctx.lineTo(r * 0.6, -r * 0.68);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(-r * 0.46, -r * 0.95);
      ctx.lineTo(-r * 0.5, -r * 1.15);
      ctx.lineTo(-r * 0.32, -r * 0.98);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-r * 1.15, r * 0.35, r * 0.22, r * 0.18, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pico de rapaz: ceja marcada + pico ganchudo (Halcón, Cóndor, Cuervo, Milano).
    if (skin.raptorBeak) {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = r * 0.1;
      ctx.beginPath();
      ctx.moveTo(eyeX - r * 0.2, -r * 0.5);
      ctx.lineTo(eyeX + r * 0.35, -r * 0.58);
      ctx.stroke();
      ctx.fillStyle = skin.beak;
      ctx.beginPath();
      ctx.moveTo(eyeX + r * 0.25, -r * 0.1);
      ctx.quadraticCurveTo(eyeX + r * 0.95, r * 0.0, eyeX + r * 0.5, r * 0.22);
      ctx.quadraticCurveTo(eyeX + r * 0.3, r * 0.12, eyeX + r * 0.25, -r * 0.1);
      ctx.closePath();
      ctx.fill();
    }

    // Cuello largo + cresta de nuca (Garza, Cisne, Flamenco, Faisán).
    if (skin.longNeck) {
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, -r * 0.7);
      ctx.quadraticCurveTo(r * 0.2, -r * 1.15, r * 0.42, -r * 1.35);
      ctx.quadraticCurveTo(r * 0.58, -r * 1.15, r * 0.35, -r * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = wingC;
      ctx.lineWidth = r * 0.06;
      ctx.beginPath();
      ctx.moveTo(r * 0.4, -r * 1.3);
      ctx.lineTo(r * 0.55, -r * 1.48);
      ctx.moveTo(r * 0.46, -r * 1.26);
      ctx.lineTo(r * 0.66, -r * 1.4);
      ctx.stroke();
    }

    // Pico enorme de colores (Tucán, Pelícano, Loro, Martín Pescador).
    if (skin.bigBeak) {
      ctx.fillStyle = skin.beak;
      ctx.beginPath();
      ctx.moveTo(eyeX + r * 0.2, -r * 0.18);
      ctx.lineTo(eyeX + r * 1.15, r * 0.02);
      ctx.lineTo(eyeX + r * 0.2, r * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(eyeX + r * 0.25, r * 0.07);
      ctx.lineTo(eyeX + r * 0.95, r * 0.09);
      ctx.stroke();
    }

    // Tentáculos ondulantes (Kraken, Medusa, Pulpo).
    if (skin.tentacles) {
      ctx.strokeStyle = wingC;
      ctx.lineWidth = r * 0.14;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        const bx = i * r * 0.45;
        ctx.beginPath();
        ctx.moveTo(bx, r * 0.55);
        ctx.quadraticCurveTo(
          bx + Math.sin(t * 3 + i) * r * 0.25,
          r * 0.95,
          bx + Math.sin(t * 3 + i + 1) * r * 0.15,
          r * 1.3,
        );
        ctx.stroke();
      }
    }

    // Grandes alas emplumadas desplegadas (Valkiria, Grifo, Arpía, Quimera).
    if (skin.wingsFeather) {
      ctx.save();
      ctx.fillStyle = wingC;
      ctx.globalAlpha *= 0.9;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.1);
      ctx.quadraticCurveTo(-r * 1.2, -r * 0.4, -r * 1.35, r * 0.15);
      ctx.quadraticCurveTo(-r * 1.0, r * 0.05, -r * 0.7, r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.55, -r * 0.1);
      ctx.quadraticCurveTo(r * 1.15, -r * 0.36, r * 1.3, r * 0.2);
      ctx.quadraticCurveTo(r * 0.95, r * 0.08, r * 0.65, r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Cola de sirena en vez de patas (Sirena).
    if (skin.mermaidTail) {
      ctx.fillStyle = wingC;
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, r * 0.55);
      ctx.quadraticCurveTo(0, r * 1.05, r * 0.35, r * 0.95);
      ctx.quadraticCurveTo(r * 0.1, r * 1.3, -r * 0.3, r * 1.25);
      ctx.quadraticCurveTo(-r * 0.5, r * 0.9, -r * 0.2, r * 0.55);
      ctx.closePath();
      ctx.fill();
    }

    // EVOLUCIÓN: etapa 2 añade un penacho dorado; etapa 3 (y toda dorada) añade aura y chispas
    if (opts.stage >= 2) {
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.moveTo(-r * 0.12, r * 0.1);
      ctx.lineTo(-r * 0.05, -r * 0.75);
      ctx.quadraticCurveTo(-r * 0.42, -r * 0.62, -r * 0.42, -r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.moveTo(-r * 0.05, -r * 0.75);
      ctx.lineTo(-r * 0.24, -r * 1.02);
      ctx.quadraticCurveTo(-r * 0.55, -r * 1.0, -r * 0.52, -r * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    if (opts.golden || opts.stage >= 3) {
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 8);
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,224,102,0.95)';
      const gx = r * 0.72 + Math.sin(t * 6) * r * 0.12;
      ctx.beginPath();
      ctx.arc(-gx, -r * 0.55, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx * 0.15, -r * 0.85, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }

    // sombrero elegido
    if (opts.hat) drawHat(ctx, opts.hat, r, t);

    ctx.restore();
  }

  function drawHat(ctx, hat, r, t) {
    ctx.save();
    ctx.translate(0, -r * 0.78);
    const h = DAT.getHat(hat);
    if (!h) {
      ctx.restore();
      return;
    }
    switch (h.type) {
      case 'crown': {
        ctx.fillStyle = '#ffca28';
        ctx.strokeStyle = '#c8910f';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, 0);
        ctx.lineTo(-r * 0.5, -r * 0.35);
        ctx.lineTo(-r * 0.28, -r * 0.12);
        ctx.lineTo(0, -r * 0.42);
        ctx.lineTo(r * 0.28, -r * 0.12);
        ctx.lineTo(r * 0.5, -r * 0.35);
        ctx.lineTo(r * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e53935';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(i * r * 0.2, -r * 0.1, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'xmas': {
        ctx.fillStyle = '#ef5350';
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, 0);
        ctx.lineTo(0, -r * 0.85);
        ctx.lineTo(r * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, -r * 0.85, r * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-r * 0.3, -r * 0.25, r * 0.18, 2.4);
        break;
      }
      case 'cowboy': {
        ctx.fillStyle = '#6d4c41';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.75, r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill(); // ala
        ctx.beginPath();
        ctx.moveTo(-r * 0.38, 0);
        ctx.lineTo(0, -r * 0.55);
        ctx.lineTo(r * 0.38, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#5d4037';
        ctx.beginPath();
        ctx.moveTo(-r * 0.05, -r * 0.55);
        ctx.lineTo(r * 0.05, -r * 0.55);
        ctx.lineTo(r * 0.2, -r * 0.05);
        ctx.lineTo(-r * 0.2, -r * 0.05);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'headphones': {
        ctx.strokeStyle = '#455a64';
        ctx.lineWidth = r * 0.16;
        ctx.beginPath();
        ctx.arc(0, -r * 0.06, r * 0.5, Math.PI * 0.95, Math.PI * 2.05);
        ctx.stroke();
        ctx.fillStyle = '#e53935';
        ctx.beginPath();
        ctx.arc(-r * 0.5, r * 0.05, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.5, r * 0.05, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#455a64';
        ctx.beginPath();
        ctx.arc(-r * 0.5, r * 0.05, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.5, r * 0.05, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'halo': {
        ctx.strokeStyle = '#ffd54f';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.16, r * 0.42, r * 0.12, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'vr': {
        const gy = r * 0.2;
        ctx.fillStyle = '#141a24';
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 2;
        ctx.fillRect(-r * 0.6, -gy, r * 0.4, r * 0.28);
        ctx.strokeRect(-r * 0.6, -gy, r * 0.4, r * 0.28);
        ctx.fillRect(r * 0.2, -gy, r * 0.4, r * 0.28);
        ctx.strokeRect(r * 0.2, -gy, r * 0.4, r * 0.28);
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -gy + r * 0.05);
        ctx.lineTo(r * 0.2, -gy + r * 0.05);
        ctx.stroke();
        ctx.fillStyle = 'rgba(0,229,255,0.4)';
        ctx.beginPath();
        ctx.arc(r * 0.4, -gy + r * 0.13, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-r * 0.4, -gy + r * 0.13, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'party': {
        ctx.fillStyle = '#ab47bc';
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, 0);
        ctx.lineTo(0, -r * 0.5);
        ctx.lineTo(r * 0.34, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath();
        ctx.arc(0, -r * 0.5, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'propeller': {
        ctx.fillStyle = '#78909c';
        ctx.beginPath();
        ctx.arc(0, -r * 0.12, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#37474f';
        ctx.lineWidth = 2.2;
        const a = t * 16;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5 * Math.cos(a), -r * 0.5 * Math.sin(a) - r * 0.12);
        ctx.lineTo(r * 0.5 * Math.cos(a), r * 0.5 * Math.sin(a) - r * 0.12);
        ctx.stroke();
        break;
      }
      case 'piracy': {
        ctx.fillStyle = '#37474f';
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, 0);
        ctx.lineTo(-r * 0.5, -r * 0.4);
        ctx.quadraticCurveTo(0, -r * 0.62, r * 0.5, -r * 0.4);
        ctx.lineTo(r * 0.62, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffe082';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, 0);
        ctx.lineTo(r * 0.62, 0);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, -r * 0.26, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#455a64';
        ctx.beginPath();
        ctx.fillRect(-r * 0.05, -r * 0.34, r * 0.1, r * 0.16);
        ctx.beginPath();
        ctx.arc(0, -r * 0.34, r * 0.05, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#263238';
        ctx.beginPath();
        ctx.arc(-r * 0.05, -r * 0.28, 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.05, -r * 0.28, 1.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'flower': {
        ctx.fillStyle = '#f06292';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(
            Math.cos(a) * r * 0.14,
            Math.sin(a) * r * 0.14 - r * 0.14,
            r * 0.16,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath();
        ctx.arc(0, -r * 0.14, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'bonnet': {
        ctx.fillStyle = '#7e57c2';
        ctx.beginPath();
        ctx.arc(0, -r * 0.15, r * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#b39ddb';
        ctx.beginPath();
        ctx.arc(0, -r * 0.15 - r * 0.52 + r * 0.1, r * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -r * 0.15, r * 0.52, Math.PI * 1.05, Math.PI * 1.1);
        ctx.stroke();
        // estrellitas
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-r * 0.24, -r * 0.42, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.1, -r * 0.56, 1.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'wizard': {
        ctx.fillStyle = '#5c6bc0';
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, 0);
        ctx.quadraticCurveTo(0, -r * 1.02, r * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#7986cb';
        ctx.fillRect(-r * 0.5, -r * 0.08, r * 1.0, r * 0.2);
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath();
        ctx.arc(0, -r * 0.68, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-r * 0.18, -r * 0.42, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.2, -r * 0.2, r * 0.05, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'ears': {
        ctx.fillStyle = '#8d6e63';
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, -r * 0.1);
        ctx.lineTo(-r * 0.28, -r * 0.8);
        ctx.lineTo(-r * 0.02, -r * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(r * 0.35, -r * 0.1);
        ctx.lineTo(r * 0.6, -r * 0.8);
        ctx.lineTo(r * 0.85, -r * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f48fb1';
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.16);
        ctx.lineTo(-r * 0.3, -r * 0.58);
        ctx.lineTo(-r * 0.16, -r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(r * 0.45, -r * 0.16);
        ctx.lineTo(r * 0.58, -r * 0.58);
        ctx.lineTo(r * 0.72, -r * 0.16);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'mushroom': {
        ctx.fillStyle = '#ab6e4d';
        ctx.beginPath();
        ctx.moveTo(-r * 0.22, 0);
        ctx.lineTo(-r * 0.18, -r * 0.55);
        ctx.lineTo(r * 0.18, -r * 0.55);
        ctx.lineTo(r * 0.22, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e53935';
        ctx.beginPath();
        ctx.arc(0, -r * 0.6, r * 0.55, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-r * 0.2, -r * 0.62, r * 0.09, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.08, -r * 0.48, r * 0.07, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.24, -r * 0.68, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'star': {
        ctx.fillStyle = '#ffd54f';
        ctx.strokeStyle = '#f9a825';
        ctx.lineWidth = 1.6;
        const sx = r * 0.48;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          const rad = k % 2 === 0 ? sx : sx * 0.44;
          const px = Math.cos(a) * rad,
            py = Math.sin(a) * rad - r * 0.34;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, -r * 0.34 - r * 0.02, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'band': {
        ctx.fillStyle = '#37474f';
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, -r * 0.05);
        ctx.quadraticCurveTo(0, -r * 0.62, r * 0.6, -r * 0.05);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#1e88e5';
        ctx.beginPath();
        ctx.arc(0, -r * 0.14, r * 0.34, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(-r * 0.6, -r * 0.07, r * 1.2, r * 0.07);
        break;
      }
      case 'house': {
        ctx.fillStyle = '#ffcc80';
        ctx.beginPath();
        ctx.moveTo(-r * 0.58, r * 0.02);
        ctx.lineTo(-r * 0.58, -r * 0.34);
        ctx.lineTo(0, -r * 0.78);
        ctx.lineTo(r * 0.58, -r * 0.34);
        ctx.lineTo(r * 0.58, r * 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#8d6e63';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.58, -r * 0.34);
        ctx.lineTo(0, -r * 0.78);
        ctx.lineTo(r * 0.58, -r * 0.34);
        ctx.stroke();
        ctx.fillStyle = '#8d6e63';
        ctx.fillRect(-r * 0.13, -r * 0.28, r * 0.26, r * 0.3);
        ctx.fillStyle = '#fff';
        ctx.fillRect(-r * 0.02, -r * 0.18, r * 0.04, r * 0.2);
        break;
      }
      case 'antenna': {
        ctx.strokeStyle = '#455a64';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r * 0.9);
        ctx.stroke();
        ctx.fillStyle = '#e53935';
        ctx.beginPath();
        ctx.arc(0, -r * 0.9 - r * 0.08, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'bow': {
        ctx.fillStyle = '#ec407a';
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -r * 0.12);
        ctx.quadraticCurveTo(-r * 0.75, -r * 0.5, -r * 0.55, 0);
        ctx.quadraticCurveTo(-r * 0.75, r * 0.32, -r * 0.2, -r * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(r * 0.2, -r * 0.12);
        ctx.quadraticCurveTo(r * 0.75, -r * 0.5, r * 0.55, 0);
        ctx.quadraticCurveTo(r * 0.75, r * 0.32, r * 0.2, -r * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f48fb1';
        ctx.beginPath();
        ctx.arc(0, -r * 0.12, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'horns': {
        ctx.fillStyle = '#f5e7c8';
        ctx.strokeStyle = '#c9b089';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, 0);
        ctx.quadraticCurveTo(-r * 0.55, -r * 0.55, -r * 0.3, -r * 0.78);
        ctx.quadraticCurveTo(-r * 0.42, -r * 0.5, -r * 0.28, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.42, 0);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.55, r * 0.3, -r * 0.78);
        ctx.quadraticCurveTo(r * 0.42, -r * 0.5, r * 0.28, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'mask': {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.08, r * 0.58, r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e53935';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -r * 0.08, r * 0.58, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        ctx.fillStyle = '#e53935';
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, -r * 0.06, r * 0.12, r * 0.055, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(r * 0.22, -r * 0.06, r * 0.12, r * 0.055, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-r * 0.12, -r * 0.22, r * 0.24, r * 0.1);
        ctx.fillStyle = '#455a64';
        ctx.beginPath();
        ctx.arc(-r * 0.22, -r * 0.06, r * 0.045, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.22, -r * 0.06, r * 0.045, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 0.2);
        ctx.lineTo(-r * 0.3, -r * 0.6);
        ctx.lineTo(-r * 0.12, -r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(r * 0.5, -r * 0.2);
        ctx.lineTo(r * 0.3, -r * 0.6);
        ctx.lineTo(r * 0.12, -r * 0.18);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'helmet': {
        ctx.fillStyle = '#b0bec5';
        ctx.beginPath();
        ctx.arc(0, -r * 0.1, r * 0.55, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#90a4ae';
        ctx.fillRect(-r * 0.62, -r * 0.08, r * 1.24, r * 0.16);
        ctx.beginPath();
        ctx.arc(0, -r * 0.55, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#546e7a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.1);
        ctx.lineTo(0, -r * 0.6);
        ctx.stroke();
        ctx.fillStyle = '#ff7043';
        ctx.beginPath();
        ctx.moveTo(-r * 0.1, -r * 0.1);
        ctx.lineTo(0, -r * 0.45);
        ctx.lineTo(r * 0.1, -r * 0.1);
        ctx.closePath();
        ctx.fill();
        break;
      }
      default: {
        // Sombreros creados desde el panel de admin (sin dibujo propio en
        // código): se muestran con su emoji para que no queden invisibles.
        if (h.emoji) {
          ctx.font = Math.round(r * 0.9) + 'px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(h.emoji, 0, -r * 0.1);
        }
        break;
      }
    }
    ctx.restore();
  }

  function lighten(hex, amt) {
    if (typeof hex !== 'string' || hex[0] !== '#') return hex;
    const c = hex.replace('#', '');
    const r = parseInt(c.substr(0, 2), 16),
      g = parseInt(c.substr(2, 2), 16),
      b = parseInt(c.substr(4, 2), 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) return hex;
    return (
      'rgb(' +
      Math.min(255, r + amt) +
      ',' +
      Math.min(255, g + amt) +
      ',' +
      Math.min(255, b + amt) +
      ')'
    );
  }

  // Contorno de un hexágono (patrón de panal en tubos estilo 'hex')
  function drawHexOutline(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI / 3) * k - Math.PI / 6;
      const px = cx + Math.cos(ang) * r,
        py = cy + Math.sin(ang) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  /* ============ OBSTÁCULOS (tubos) ============ */
  // Material del tubo por mapa (si el mapa no define pipeStyle): variedad sin tocar el catálogo.
  function pipeMaterial(map) {
    const id = String((map && map.id) || '');
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return ['stripes', 'brick', 'bamboo'][h % 3];
  }

  function drawPipe(ctx, pipe, map, groundH, W, H, t) {
    const _pipeGlowT = t || 0;
    const pw = pipe.w;
    const col = map.pipe,
      rim = map.pipeRim;
    const topH = pipe.gap - pipe.gapHalf;
    const botY = pipe.gap + pipe.gapHalf;
    const botH = H - groundH - botY;

    const paintBody = (x, y, w, h) => {
      // El gradiente se define en espacio local (0..w) y se reutiliza entre
      // fotogramas: trasladamos el contexto en vez de recrearlo en cada tubo.
      ctx.save();
      ctx.translate(x, 0);
      ctx.fillStyle = getPipeBodyGradient(ctx, col, w);
      ctx.fillRect(0, y, w, h);
      // brillo suave
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(w * 0.16, y, w * 0.14, h);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(w * 0.58, y, w * 0.08, h);
      // sombra interior
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.fillRect(w - 7, y, 7, h);
      if (!HC && h > 20) {
        // destello suave que baja por el tubo
        const ph = (_pipeGlowT * 0.28 + pipe.x * 0.0021) % 1.6;
        const sy = ph * (H + 120) - 120;
        const y0 = Math.max(y, sy),
          y1 = Math.min(y + h, sy + 70);
        if (y1 > y0) {
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(w * 0.1, y0, w * 0.8, y1 - y0);
        }
      }
      ctx.restore();
    };

    // superior / inferior
    paintBody(pipe.x, 0, pw, topH);
    paintBody(pipe.x, botY, pw, botH);

    // resplandor de neón en el borde del tubo (mapas con pipeGlow)
    if (map.pipeGlow && !HC) {
      ctx.save();
      ctx.shadowColor = map.pipeGlow;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = map.pipeGlow;
      ctx.globalAlpha = 0.55 + Math.sin(_pipeGlowT) * 0.15;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(pipe.x + 1, 1, pw - 2, Math.max(0, topH - 2));
      ctx.strokeRect(pipe.x + 1, botY + 1, pw - 2, Math.max(0, botH - 2));
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // patrón del cuerpo: según map.pipeStyle (por defecto, franjas diagonales)
    const style = map.pipeStyle || 'classic';
    ctx.save();
    ctx.beginPath();
    ctx.rect(pipe.x, 0, pw, topH);
    ctx.rect(pipe.x, botY, pw, botH);
    ctx.clip();
    if (style === 'hex') {
      // panal: hexágonos suaves (mapas tipo colmena)
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.lineWidth = 2;
      const hs = 16;
      for (let y = -hs; y < H + hs; y += hs * 1.5) {
        for (let x = pipe.x - hs; x < pipe.x + pw + hs; x += hs * 1.7) {
          const ox = (Math.floor(y / (hs * 1.5)) % 2) * hs * 0.85;
          drawHexOutline(ctx, x + ox, y, hs * 0.8);
        }
      }
    } else if (style === 'circuit') {
      // circuitos: líneas rectas + nodos (mapas tipo estación/tecnológicos)
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      ctx.fillStyle = map.pipeGlow || 'rgba(255,255,255,0.35)';
      for (let y = -20; y < H + 20; y += 26) {
        ctx.beginPath();
        ctx.moveTo(pipe.x, y);
        ctx.lineTo(pipe.x + pw, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pipe.x + pw * 0.5, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style === 'glow') {
      // brasas bioluminiscentes: puntos suaves que titilan
      ctx.fillStyle = map.pipeGlow || 'rgba(255,255,255,0.4)';
      const seed = Math.floor(pipe.x / 7);
      for (let y = 10; y < H - 10; y += 34) {
        const px = pipe.x + 8 + ((seed + y) % Math.max(1, pw - 16));
        const tw = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(_pipeGlowT * 2 + y * 0.3));
        ctx.globalAlpha = tw;
        ctx.beginPath();
        ctx.arc(px, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      const mat = pipeMaterial(map);
      if (mat === 'brick') {
        // ladrillos: juntas horizontales y verticales alternadas
        ctx.strokeStyle = 'rgba(0,0,0,0.16)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const bh = 20;
        for (let y = 0, row = 0; y < H; y += bh, row++) {
          ctx.moveTo(pipe.x, y);
          ctx.lineTo(pipe.x + pw, y);
          const off = row % 2 ? pw / 4 : 0;
          for (let x = pipe.x + off; x < pipe.x + pw; x += pw / 2) {
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + bh);
          }
        }
        ctx.stroke();
      } else if (mat === 'bamboo') {
        // bambú: nudos horizontales y vetas verticales
        ctx.strokeStyle = 'rgba(0,0,0,0.13)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let y = 14; y < H; y += 54) {
          ctx.moveTo(pipe.x, y);
          ctx.lineTo(pipe.x + pw, y);
        }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let x = pipe.x + pw * 0.3; x < pipe.x + pw; x += pw * 0.28) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
        }
        ctx.stroke();
      } else {
        // clásico: franjas diagonales de advertencia
        ctx.strokeStyle = 'rgba(0,0,0,0.10)';
        ctx.lineWidth = 18;
        ctx.beginPath();
        for (let x = pipe.x - 80; x < pipe.x + pw + 80; x += 38) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x - 140, H);
        }
        ctx.stroke();
      }
      if (!HC) {
        // manchas de musgo fijas por tubo
        ctx.fillStyle = 'rgba(70,140,60,0.20)';
        if (pipe._s === undefined) pipe._s = (Math.random() * 1e6) | 0;
        const sd = pipe._s;
        for (let k = 0; k < 6; k++) {
          const my = ((sd * 37 + k * 131) % 997) / 997;
          ctx.beginPath();
          ctx.ellipse(pipe.x + (((sd * 13 + k * 29) % pw) + pw) % pw, my * H, 7 + (k % 3) * 3, 4 + (k % 2) * 2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (!HC && !LOWFX && PIPE_AGE > 0.04) agePipeBody(ctx, pipe, pw, topH, botY, botH, PIPE_AGE, H);
    ctx.restore();

    // contorno
    ctx.strokeStyle = HC ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.24)';
    ctx.lineWidth = HC ? 4.5 : 2.5;
    ctx.strokeRect(pipe.x + 0.5, 0.5, pw - 1, Math.max(0, topH - 1));
    ctx.strokeRect(pipe.x + 0.5, botY + 0.5, pw - 1, Math.max(0, botH - 1));

    // borde / cap remarcado
    const cap = 30;
    const drawCap = (x, y) => {
      // Igual que paintBody: gradiente local cacheado + traslación del contexto.
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = getPipeCapGradient(ctx, rim, cap);
      ctx.fillRect(0, 0, pw + 10, cap);
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.fillRect(6, 4, pw * 0.22, 4);
      ctx.strokeStyle = HC ? 'rgba(0,0,0,0.58)' : 'rgba(0,0,0,0.30)';
      ctx.lineWidth = HC ? 4 : 2.2;
      ctx.strokeRect(0.5, 0.5, pw + 9, cap - 1);
      ctx.restore();
    };
    drawCap(pipe.x - 5, pipe.gap - pipe.gapHalf - cap);
    drawCap(pipe.x - 5, pipe.gap + pipe.gapHalf);

    if (!HC && !LOWFX && PIPE_AGE > 0.4) agePipeVines(ctx, pipe, pw, pipe.gap + pipe.gapHalf + cap, PIPE_AGE, _pipeGlowT);

    if (!HC) {
      // remaches en los bordes del borde y hojas que cuelgan y se mecen
      const capY1 = pipe.gap - pipe.gapHalf - cap,
        capY2 = pipe.gap + pipe.gapHalf;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      [capY1, capY2].forEach((cy) => {
        ctx.beginPath();
        ctx.arc(pipe.x + 2, cy + cap / 2, 1.8, 0, Math.PI * 2);
        ctx.arc(pipe.x + pw - 2, cy + cap / 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
      const sw = Math.sin(_pipeGlowT * 2.2 + pipe.x * 0.05);
      ctx.strokeStyle = '#3f8f3a';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pipe.x + pw * 0.3, capY2 + cap);
      ctx.quadraticCurveTo(pipe.x + pw * 0.3 + sw * 3, capY2 + cap + 12, pipe.x + pw * 0.3 + sw * 6, capY2 + cap + 24);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = '#5fbf55';
      [0.4, 0.8].forEach((k) => {
        ctx.beginPath();
        ctx.ellipse(pipe.x + pw * 0.3 + sw * 6 * k + 3, capY2 + cap + 24 * k, 4.2, 2.2, 0.6 + sw * 0.3, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // nieve acumulada sobre el borde del tubo de abajo
    if (SNOW > 0.04 && !HC && !LOWFX) {
      const sy = pipe.gap + pipe.gapHalf;
      const sh = 3 + SNOW * 9;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.moveTo(pipe.x - 6, sy + 2);
      ctx.quadraticCurveTo(pipe.x - 4, sy - sh, pipe.x + pw * 0.25, sy - sh * 0.8);
      ctx.quadraticCurveTo(pipe.x + pw * 0.5, sy - sh * 1.3, pipe.x + pw * 0.75, sy - sh * 0.8);
      ctx.quadraticCurveTo(pipe.x + pw + 4, sy - sh, pipe.x + pw + 6, sy + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(190,210,235,0.55)';
      ctx.fillRect(pipe.x - 4, sy, pw + 8, 2);
    }

    // boca del tubo (acabado interior hacia el hueco)
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(pipe.x - 2, pipe.gap - pipe.gapHalf - 4, pw + 4, 4);
    ctx.fillRect(pipe.x - 2, pipe.gap + pipe.gapHalf, pw + 4, 4);
  }

  /* ============ ENEMIGOS (diablillos / murciélagos) ============ */
  function drawEnemy(ctx, e, t) {
    if (e.type === 'bat') {
      drawBat(ctx, e, t);
      return;
    }
    const r = e.r,
      x = e.x,
      y = e.y;
    const flap = Math.sin(t * e.wf + e.ph);
    const tier = e.tier;
    const body = tier >= 3 ? '#e53935' : tier === 2 ? '#37474f' : '#8e44ad';
    const belly = tier >= 3 ? '#ffcdd2' : tier === 2 ? '#90a4ae' : '#d7bde2';
    const wing = tier >= 3 ? '#b71c1c' : tier === 2 ? '#263238' : '#6c3483';

    ctx.save();
    ctx.translate(x, y);
    if (!HC) {
      const pa = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.9);
      pa.addColorStop(0, tier >= 3 ? 'rgba(255,40,60,0.38)' : tier === 2 ? 'rgba(120,160,200,0.26)' : 'rgba(180,90,230,0.3)');
      pa.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 5 + e.ph);
      ctx.fillStyle = pa;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // alas (a ambos lados, batiendo)
    ctx.fillStyle = wing;
    ctx.save();
    ctx.rotate(-0.5 + flap * 0.75);
    ctx.beginPath();
    ctx.moveTo(r * 0.1, 0);
    ctx.lineTo(-r * 1.15, -r * 0.6);
    ctx.lineTo(-r * 0.8, r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.rotate(0.5 - flap * 0.75);
    ctx.beginPath();
    ctx.moveTo(r * 0.1, 0);
    ctx.lineTo(-r * 1.15, r * 0.6);
    ctx.lineTo(-r * 0.8, -r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // cuerpo
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.02, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(-r * 0.12, r * 0.32, r * 0.58, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    // cuerno / mechón (tier 3 = demonio)
    if (tier >= 3) {
      ctx.fillStyle = '#fbc531';
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.7);
      ctx.lineTo(-r * 0.18, -r * 1.35);
      ctx.lineTo(r * 0.05, -r * 0.7);
      ctx.closePath();
      ctx.fill();
    }

    // ojo enojado
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(r * 0.4, -r * 0.32, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tier >= 3 ? '#ff1744' : '#e53935';
    ctx.beginPath();
    ctx.arc(r * 0.47, -r * 0.32, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(r * 0.5, -r * 0.32, r * (0.07 + 0.02 * Math.sin(t * 8 + e.ph)), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(r * 0.53, -r * 0.36, r * 0.03, 0, Math.PI * 2);
    ctx.fill();

    // ceja enojada
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.18, -r * 0.6);
    ctx.lineTo(r * 0.62, -r * 0.42);
    ctx.stroke();

    // pico
    ctx.fillStyle = '#ffb300';
    ctx.beginPath();
    ctx.moveTo(r * 0.6, -r * 0.05);
    ctx.lineTo(r * 1.12, r * 0.12);
    ctx.lineTo(r * 0.6, r * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.68, r * 0.08);
    ctx.lineTo(r * 1.0, r * 0.1);
    ctx.stroke();

    // dientes (tier 2+)
    if (tier >= 2) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(r * 0.28, r * 0.3);
      ctx.lineTo(r * 0.38, r * 0.55);
      ctx.lineTo(r * 0.48, r * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.5, r * 0.3);
      ctx.lineTo(r * 0.6, r * 0.55);
      ctx.lineTo(r * 0.7, r * 0.3);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  /* Murciélago 🦇: más rápido, alas enormes */
  function drawBat(ctx, e, t) {
    const r = e.r,
      x = e.x,
      y = e.y;
    const flap = Math.sin(t * e.wf * 1.6 + e.ph);
    ctx.save();
    ctx.translate(x, y + Math.sin(t * e.wf + e.ph) * e.amp * 0.15);
    ctx.fillStyle = '#5d3a85';
    ctx.save();
    ctx.rotate(-0.5 + flap * 0.9);
    ctx.beginPath();
    ctx.moveTo(r * 0.2, 0);
    ctx.quadraticCurveTo(-r * 1.3, -r * 0.9, -r * 1.5, -r * 0.25);
    ctx.quadraticCurveTo(-r * 1.0, -r * 0.15, -r * 1.1, r * 0.4);
    ctx.quadraticCurveTo(-r * 0.5, r * 0.25, -r * 0.3, r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.rotate(0.5 - flap * 0.9);
    ctx.beginPath();
    ctx.moveTo(r * 0.2, 0);
    ctx.quadraticCurveTo(-r * 1.3, r * 0.9, -r * 1.5, r * 0.25);
    ctx.quadraticCurveTo(-r * 1.0, r * 0.15, -r * 1.1, -r * 0.4);
    ctx.quadraticCurveTo(-r * 0.5, -r * 0.25, -r * 0.3, -r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2d1b4e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.35);
    ctx.lineTo(-r * 0.45, -r * 1.05);
    ctx.lineTo(-r * 0.05, -r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.5, -r * 0.35);
    ctx.lineTo(r * 0.45, -r * 1.05);
    ctx.lineTo(r * 0.05, -r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.85, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.25, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(r * 0.3, -r * 0.25, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7c0a02';
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.25, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(r * 0.32, -r * 0.25, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, r * 0.35);
    ctx.lineTo(-r * 0.08, r * 0.62);
    ctx.lineTo(0, r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.15, r * 0.35);
    ctx.lineTo(r * 0.08, r * 0.62);
    ctx.lineTo(0, r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ============ MONEDA ============ */
  function drawCoin(ctx, c, t) {
    if (c.big) {
      drawBigCoin(ctx, c, t);
      return;
    }
    const spin = Math.cos(t * 5 + c.ph);
    const w = Math.abs(spin) * 0.85 + 0.15;
    const cy = c.y + Math.sin(t * 3 + c.ph) * 6;
    // halo suave que late
    if (!HC) {
      ctx.save();
      ctx.globalAlpha = 0.1 + 0.06 * Math.sin(t * 4 + c.ph);
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.arc(c.x, cy, c.r * 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(c.x, cy);
    ctx.scale(w, 1);
    const g = ctx.createRadialGradient(-c.r * 0.35, -c.r * 0.4, c.r * 0.1, 0, 0, c.r);
    g.addColorStop(0, '#fff0a8');
    g.addColorStop(0.55, '#ffd54f');
    g.addColorStop(1, '#f2a100');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8780a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#ffb300';
    ctx.beginPath();
    ctx.arc(0, 0, c.r - 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d99a14';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, c.r - 5.2, 0, Math.PI * 2);
    ctx.stroke();
    if (w > 0.55) {
      ctx.fillStyle = '#c8851a';
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
    }
    // destello que cruza la moneda
    const sw = ((t * 0.9 + c.ph) % 2.2) - 0.6;
    if (sw > -0.5 && sw < 1.1 && !HC) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, c.r - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#fff';
      ctx.translate((sw - 0.25) * c.r * 2.6, 0);
      ctx.rotate(0.5);
      ctx.fillRect(-2.5, -c.r * 1.6, 5, c.r * 3.2);
      ctx.restore();
    }
    ctx.restore();
    // chispa que titila
    if (!HC) {
      const tw = Math.sin(t * 6 + c.ph * 3);
      if (tw > 0.55) {
        const k = (tw - 0.55) / 0.45;
        ctx.save();
        ctx.translate(c.x + c.r * 0.7, cy - c.r * 0.8);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.4 + 0.5 * k).toFixed(2) + ')';
        ctx.beginPath();
        const s0 = 2 + 3 * k;
        ctx.moveTo(0, -s0);
        ctx.lineTo(s0 * 0.3, -s0 * 0.3);
        ctx.lineTo(s0, 0);
        ctx.lineTo(s0 * 0.3, s0 * 0.3);
        ctx.lineTo(0, s0);
        ctx.lineTo(-s0 * 0.3, s0 * 0.3);
        ctx.lineTo(-s0, 0);
        ctx.lineTo(-s0 * 0.3, -s0 * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawBigCoin(ctx, c, t) {
    const pul = 1 + 0.12 * Math.sin(t * 5 + c.ph);
    const r = c.r * pul;
    const bob = Math.sin(t * 3 + c.ph) * 7;
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    ctx.globalAlpha = 0.32 + 0.15 * Math.sin(t * 5 + c.ph);
    ctx.fillStyle = '#ffca28';
    ctx.beginPath();
    ctx.arc(0, 0, r + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    const w = Math.abs(Math.cos(t * 4 + c.ph)) * 0.9 + 0.1;
    ctx.scale(w, 1);
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb300';
    ctx.beginPath();
    ctx.arc(0, 0, r - 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.3, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c8910f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#6d4a00';
    ctx.font = '900 ' + r * 0.95 + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('10', 0, 1);
    ctx.restore();
  }

  /* ============ POWER-UP ============ */
  function drawPower(ctx, pw, t) {
    const bob = Math.sin(t * 4 + pw.ph) * 5;
    ctx.save();
    ctx.translate(pw.x, pw.y + bob);
    const r = pw.r || 16;
    const pul = 1 + 0.12 * Math.sin(t * 6 + pw.ph);
    const g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.6 * pul);
    g.addColorStop(0, pw.color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.6 * pul, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (!HC) {
      // anillo punteado que gira
      ctx.save();
      ctx.rotate(t * 1.6 + pw.ph);
      ctx.strokeStyle = pw.color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // chispas orbitando
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 3; i++) {
        const a = t * 2.4 + pw.ph + (i * Math.PI * 2) / 3;
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8 + i);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pw.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.scale(1 + 0.06 * Math.sin(t * 6 + pw.ph), 1 + 0.06 * Math.sin(t * 6 + pw.ph));
    ctx.font = r * 0.62 + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pw.icon, 0, 1);
    ctx.restore();
    ctx.restore();
  }

  return {
    drawBird,
    drawHat,
    drawPipe,
    drawEnemy,
    drawCoin,
    drawPower,
    lighten,
    setHC,
    setArtStyle,
    setPipeAge,
    setSnow,
    setLowFx,
  };
})();
