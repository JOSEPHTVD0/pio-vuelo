/* Partículas, sacudida de pantalla y textos flotantes */
window.FX = (function () {
  'use strict';

  let parts = [];
  let texts = [];
  let shakeMag = 0;
  let shakeX = 0,
    shakeY = 0;
  let RED = false; // "reducir movimiento" (accesibilidad)
  let budget = 420; // presupuesto máximo de partículas (se ajusta por FPS)

  function setReduced(v) {
    RED = !!v;
  }
  function isReduced() {
    return RED;
  }
  function fxN(n) {
    return RED ? Math.min(4, n / 3) : n;
  }
  function setBudget(n) {
    budget = Math.max(60, Math.min(900, Math.floor(n) || 420));
    trim();
  }
  function getBudget() {
    return budget;
  }
  // Recorta las partículas más antiguas cuando se supera el presupuesto.
  // Figuras de las estelas exclusivas. También las usa el panel para la vista
  // previa, así que solo dependen del contexto.
  const SHAPES = {
    flake(c, z) {
      c.strokeStyle = c.fillStyle;
      c.lineWidth = Math.max(0.9, z * 0.28);
      c.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        c.moveTo(-Math.cos(a) * z * 1.3, -Math.sin(a) * z * 1.3);
        c.lineTo(Math.cos(a) * z * 1.3, Math.sin(a) * z * 1.3);
      }
      c.stroke();
    },
    petal(c, z) {
      c.beginPath();
      c.moveTo(-z * 1.2, 0);
      c.bezierCurveTo(-z * 0.4, -z * 1.3, z * 1.2, -z * 0.9, z * 0.9, 0);
      c.bezierCurveTo(z * 1.2, z * 0.9, -z * 0.4, z * 1.1, -z * 1.2, 0);
      c.fill();
    },
    heart(c, z) {
      c.beginPath();
      c.moveTo(0, z * 1.1);
      c.bezierCurveTo(-z * 2, -z * 0.2, -z, -z * 1.6, 0, -z * 0.5);
      c.bezierCurveTo(z, -z * 1.6, z * 2, -z * 0.2, 0, z * 1.1);
      c.fill();
    },
    note(c, z) {
      c.beginPath();
      c.ellipse(-z * 0.4, z * 0.8, z * 0.6, z * 0.42, -0.4, 0, Math.PI * 2);
      c.fill();
      c.fillRect(0, -z * 1.2, z * 0.24, z * 2);
      c.fillRect(0, -z * 1.2, z * 0.95, z * 0.42);
    },
    star5(c, z) {
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const q = k % 2 ? z * 0.55 : z * 1.35;
        if (k) c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        else c.moveTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      c.fill();
    },
    coin(c, z) {
      c.beginPath();
      c.arc(0, 0, z, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(120,70,0,0.55)';
      c.lineWidth = Math.max(0.8, z * 0.22);
      c.beginPath();
      c.arc(0, 0, z * 0.6, 0, Math.PI * 2);
      c.stroke();
    },
    bolt(c, z) {
      c.beginPath();
      [[0.3, -1.4], [-0.8, 0.2], [-0.1, 0.2], [-0.4, 1.4], [0.8, -0.3], [0.1, -0.3]].forEach((q, i) =>
        i ? c.lineTo(q[0] * z, q[1] * z) : c.moveTo(q[0] * z, q[1] * z),
      );
      c.fill();
    },
    shard(c, z) {
      c.beginPath();
      c.moveTo(0, -z * 1.4);
      c.lineTo(z * 0.6, 0);
      c.lineTo(0, z * 1.1);
      c.lineTo(-z * 0.5, 0);
      c.fill();
    },
    clover(c, z) {
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        c.beginPath();
        c.arc(Math.cos(a) * z * 0.62, Math.sin(a) * z * 0.62, z * 0.6, 0, Math.PI * 2);
        c.fill();
      }
      c.fillRect(-z * 0.1, z * 0.4, z * 0.2, z * 1.1);
    },
    gem(c, z) {
      c.beginPath();
      c.moveTo(-z * 0.7, -z);
      c.lineTo(z * 0.7, -z);
      c.lineTo(z * 1.25, -z * 0.3);
      c.lineTo(0, z * 1.25);
      c.lineTo(-z * 1.25, -z * 0.3);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.45)';
      c.beginPath();
      c.moveTo(-z * 0.45, -z * 0.3);
      c.lineTo(z * 0.45, -z * 0.3);
      c.lineTo(0, z * 1.1);
      c.fill();
    },
    moon(c, z) {
      c.beginPath();
      c.arc(0, 0, z * 1.25, Math.PI * 0.35, Math.PI * 1.65);
      c.quadraticCurveTo(-z * 0.75, 0, z * 0.57, z * 1.11);
      c.fill();
    },
    butterfly(c, z) {
      [-1, 1].forEach((d) => {
        c.beginPath();
        c.ellipse(d * z * 0.75, -z * 0.45, z * 0.8, z * 0.6, d * -0.6, 0, Math.PI * 2);
        c.ellipse(d * z * 0.55, z * 0.55, z * 0.55, z * 0.45, d * 0.6, 0, Math.PI * 2);
        c.fill();
      });
      c.fillStyle = 'rgba(30,20,40,0.7)';
      c.fillRect(-z * 0.12, -z * 0.8, z * 0.24, z * 1.7);
    },
    paw(c, z) {
      c.beginPath();
      c.ellipse(0, z * 0.45, z * 0.8, z * 0.62, 0, 0, Math.PI * 2);
      c.fill();
      [[-0.95, -0.2], [-0.36, -0.82], [0.36, -0.82], [0.95, -0.2]].forEach((q) => {
        c.beginPath();
        c.arc(q[0] * z, q[1] * z, z * 0.31, 0, Math.PI * 2);
        c.fill();
      });
    },
    fish(c, z) {
      c.beginPath();
      c.ellipse(z * 0.25, 0, z * 1.1, z * 0.62, 0, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(-z * 0.6, 0);
      c.lineTo(-z * 1.55, -z * 0.75);
      c.lineTo(-z * 1.55, z * 0.75);
      c.fill();
      c.fillStyle = 'rgba(20,20,30,0.85)';
      c.beginPath();
      c.arc(z * 0.8, -z * 0.12, z * 0.16, 0, Math.PI * 2);
      c.fill();
    },
    ring(c, z) {
      c.strokeStyle = c.fillStyle;
      c.lineWidth = Math.max(1, z * 0.36);
      c.beginPath();
      c.arc(0, 0, z * 1.15, 0, Math.PI * 2);
      c.stroke();
    },
    flame(c, z) {
      c.beginPath();
      c.moveTo(0, -z * 1.7);
      c.bezierCurveTo(z * 0.3, -z * 0.8, z * 1.2, -z * 0.3, z * 0.85, z * 0.6);
      c.bezierCurveTo(z * 0.55, z * 1.3, -z * 0.55, z * 1.3, -z * 0.85, z * 0.6);
      c.bezierCurveTo(-z * 1.1, -z * 0.1, -z * 0.3, -z * 0.5, 0, -z * 1.7);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.5)';
      c.beginPath();
      c.ellipse(0, z * 0.5, z * 0.35, z * 0.5, 0, 0, Math.PI * 2);
      c.fill();
    },
    pixel(c, z) {
      c.fillRect(-z, -z, z, z);
      c.fillRect(0, 0, z, z);
      c.globalAlpha *= 0.55;
      c.fillRect(0, -z, z, z);
    },
    skull(c, z) {
      c.beginPath();
      c.arc(0, -z * 0.25, z, 0, Math.PI * 2);
      c.fill();
      c.fillRect(-z * 0.55, z * 0.4, z * 1.1, z * 0.75);
      c.fillStyle = 'rgba(20,12,35,0.9)';
      [-0.4, 0.4].forEach((x) => {
        c.beginPath();
        c.arc(x * z, -z * 0.2, z * 0.27, 0, Math.PI * 2);
        c.fill();
      });
      c.fillRect(-z * 0.25, z * 0.72, z * 0.12, z * 0.43);
      c.fillRect(z * 0.13, z * 0.72, z * 0.12, z * 0.43);
    },
    arrow(c, z) {
      [-0.7, 0.35].forEach((x) => {
        c.beginPath();
        c.moveTo((x - 0.6) * z, -z);
        c.lineTo(x * z, -z);
        c.lineTo((x + 0.9) * z, 0);
        c.lineTo(x * z, z);
        c.lineTo((x - 0.6) * z, z);
        c.lineTo((x + 0.3) * z, 0);
        c.fill();
      });
    },
    spiral(c, z) {
      c.strokeStyle = c.fillStyle;
      c.lineWidth = Math.max(1, z * 0.3);
      c.beginPath();
      for (let k = 0; k <= 22; k++) {
        const a = k * 0.55;
        const q = (k / 22) * z * 1.45;
        if (k) c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        else c.moveTo(0, 0);
      }
      c.stroke();
    },
    plume(c, z) {
      c.beginPath();
      c.ellipse(0, 0, z * 1.6, z * 0.5, 0, 0, Math.PI * 2);
      c.fill();
    },
  };
  // Dibujos que se leen mal girados.
  const UPRIGHT = { heart: 1, note: 1, clover: 1, gem: 1, butterfly: 1, paw: 1, fish: 1, flame: 1, skull: 1, arrow: 1 };
  function trim() {
    const over = parts.length - budget;
    if (over > 0) parts.splice(0, over);
    if (texts.length > 40) texts.splice(0, texts.length - 40);
  }

  function burst(x, y, color, n, speed, opts) {
    opts = opts || {};
    const q = (window.SAVE && SAVE.get().set.gfx) || 'high';
    n = fxN(Math.max(1, Math.round(n * (q === 'high' ? 1 : q === 'medium' ? 0.55 : 0.3))));
    // Si el presupuesto ya está lleno, no se acumulan más partículas.
    if (parts.length >= budget) return;
    n = Math.min(n, budget - parts.length);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.9);
      parts.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.6,
        max: 1.1,
        size: 2 + Math.random() * (opts.big ? 5 : 3),
        color,
        grav: opts.grav !== undefined ? opts.grav : 600,
        shape: opts.shape || 'circle',
        rot: Math.random() * Math.PI,
      });
    }
  }

  // Tipo de estela: el que declara el artículo o, en las de siempre, uno fijo según su id.
  function trailKind(fx) {
    if (fx.kind) return fx.kind;
    const id = String(fx.id || fx.name || '');
    if (fx.rainbow || fx.stars) return 'streamer';
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return ['streamer', 'leaf', 'bubble', 'dust', 'ember'][h % 5];
  }
  // Dibujo fijo de una estela (tienda, pase, panel): de la cola del ave (x,y) hacia la izquierda.
  function trailPreview(ctx, fx, x, y, len, z) {
    if (!fx || !fx.color) return;
    const kind = trailKind(fx);
    const n = kind === 'streamer' ? 9 : 8;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      const px = x - k * len;
      const py = y + Math.sin(i * 2.3) * z * (1 + k * 1.6);
      const col = fx.rainbow ? 'hsl(' + ((i * 360) / n) + ',95%,62%)' : fx.color2 && i % 2 ? fx.color2 : fx.color;
      ctx.globalAlpha = 1 - k * 0.55;
      ctx.fillStyle = ctx.strokeStyle = col;
      if (SHAPES[kind]) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(UPRIGHT[kind] ? Math.sin(i) * 0.3 : i * 0.9);
        SHAPES[kind](ctx, z * (1.15 - k * 0.3));
        ctx.restore();
      } else if (kind === 'confetti') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(i);
        ctx.fillRect(-z, -z * 0.45, z * 2, z * 0.9);
        ctx.restore();
      } else if (kind === 'leaf') {
        ctx.beginPath();
        ctx.ellipse(px, py, z * 1.4, z * 0.65, i, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'bubble') {
        ctx.lineWidth = Math.max(1, z * 0.3);
        ctx.beginPath();
        ctx.arc(px, py, z * (0.7 + (i % 3) * 0.25), 0, Math.PI * 2);
        ctx.stroke();
      } else if (kind === 'streamer') {
        ctx.lineCap = 'round';
        ctx.lineWidth = z * (1.1 - k * 0.6);
        ctx.beginPath();
        ctx.moveTo(px + len / n, py - z * 0.4);
        ctx.lineTo(px - len / n / 2, py + z * 0.4);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, z * (kind === 'ember' ? 0.6 : 0.9) * (1 + k * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      if (fx.stars && i % 2) {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.translate(px + z, py - z * 1.8);
        SHAPES.star5(ctx, z * 0.55);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function puff(x, y, color, n) {
    burst(x, y, color, n, 90, { grav: 120, big: true });
  }

  // Estela: partículas alargadas que quedan "pegadas" detrás del pájaro.
  // kind: streamer (cinta) | leaf (hojas) | bubble (burbujas) | dust (polvo) | ember (brasas)
  function trail(x, y, color, n, stars, kind, color2) {
    const q = (window.SAVE && SAVE.get().set.gfx) || 'high';
    n = fxN(Math.max(2, Math.round(n * (q === 'high' ? 1 : q === 'medium' ? 0.6 : 0.35))));
    if (parts.length >= budget) return;
    n = Math.min(n, budget - parts.length);
    if (kind && kind !== 'streamer') {
      const spec = {
        leaf: { shape: 'leaf', vy: 18, grav: 70, size: 4.2, life: 0.9 },
        bubble: { shape: 'bubble', vy: -34, grav: -46, size: 3.6, life: 0.8 },
        dust: { shape: 'dust', vy: -6, grav: 10, size: 3.4, life: 0.7 },
        ember: { shape: 'dust', vy: -40, grav: -80, size: 2.4, life: 0.55 },
        flake: { shape: 'flake', vy: 10, grav: 34, size: 4.4, life: 0.95 },
        petal: { shape: 'petal', vy: 14, grav: 52, size: 4.6, life: 0.95 },
        heart: { shape: 'heart', vy: -26, grav: -30, size: 4.6, life: 0.9 },
        note: { shape: 'note', vy: -30, grav: -24, size: 4.8, life: 0.9 },
        star5: { shape: 'star5', vy: -8, grav: 40, size: 4.4, life: 0.85 },
        coin: { shape: 'coin', vy: -40, grav: 190, size: 4.2, life: 0.8 },
        bolt: { shape: 'bolt', vy: 0, grav: 0, size: 5.4, life: 0.45 },
        shard: { shape: 'shard', vy: -10, grav: 80, size: 4.4, life: 0.75 },
        plume: { shape: 'plume', vy: 8, grav: 40, size: 4, life: 1 },
        confetti: { shape: 'rect', vy: -40, grav: 200, size: 7, life: 0.9 },
        clover: { shape: 'clover', vy: -6, grav: 46, size: 4.2, life: 0.95 },
        gem: { shape: 'gem', vy: -24, grav: 120, size: 4, life: 0.85 },
        moon: { shape: 'moon', vy: -12, grav: -10, size: 4.2, life: 0.95 },
        butterfly: { shape: 'butterfly', vy: -28, grav: -20, size: 4, life: 1 },
        paw: { shape: 'paw', vy: 6, grav: 20, size: 4.2, life: 0.9 },
        fish: { shape: 'fish', vy: 0, grav: 14, size: 4, life: 0.95 },
        ring: { shape: 'ring', vy: 0, grav: 0, size: 4.4, life: 0.7 },
        flame: { shape: 'flame', vy: -34, grav: -90, size: 4, life: 0.65 },
        pixel: { shape: 'pixel', vy: -10, grav: 60, size: 3.4, life: 0.8 },
        skull: { shape: 'skull', vy: -22, grav: -18, size: 4.2, life: 0.95 },
        arrow: { shape: 'arrow', vy: 0, grav: 0, size: 4, life: 0.55 },
        spiral: { shape: 'spiral', vy: -8, grav: 0, size: 4.6, life: 0.85 },
      }[kind];
      if (spec) {
        for (let i = 0; i < n; i++) {
          parts.push({
            x: x - (4 + Math.random() * 16),
            y: y + (Math.random() - 0.5) * 14,
            vx: -(30 + Math.random() * 50),
            vy: spec.vy + (Math.random() - 0.5) * 26,
            life: spec.life * (0.7 + Math.random() * 0.5),
            max: spec.life * 1.2,
            size: spec.size * (0.7 + Math.random() * 0.7),
            color: color2 && i % 2 ? color2 : color,
            grav: spec.grav,
            shape: spec.shape,
            rot: UPRIGHT[kind] ? (Math.random() - 0.5) * 0.6 : Math.random() * 6.28,
            spin: (Math.random() - 0.5) * (UPRIGHT[kind] ? 1 : 6),
          });
        }
        if (stars) spark(x - Math.random() * 20, y + (Math.random() - 0.5) * 18, color);
        return;
      }
    }
    for (let i = 0; i < n; i++) {
      parts.push({
        x: x - (4 + Math.random() * 22),
        y: y + (Math.random() - 0.5) * 16,
        vx: -(40 + Math.random() * 70),
        vy: -14 - Math.random() * 30,
        life: 0.24 + Math.random() * 0.42,
        max: 0.66,
        size: 2.2 + Math.random() * 3.2,
        color,
        grav: -26,
        shape: 'streamer',
      });
    }
    if (stars) {
      for (let i = 0; i < 2; i++)
        spark(x - Math.random() * 26, y + (Math.random() - 0.5) * 20, color);
    }
  }


  // Plumas que caen girando (muerte del ave, derrota del jefe)
  function feathers(x, y, color, n) {
    if (RED) return;
    n = Math.min(n || 10, Math.max(0, budget - parts.length));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 180;
      parts.push({
        x: x,
        y: y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 90,
        life: 1.3 + Math.random() * 0.9,
        max: 2.2,
        size: 5 + Math.random() * 4,
        color: i % 3 === 0 ? '#ffffff' : color,
        grav: 70,
        shape: 'feather',
        rot: Math.random() * 6.28,
        spin: (Math.random() - 0.5) * 7,
        drag: 1.6,
      });
    }
  }

  // Halo dorado que sube al revivir (Fénix, Flotador)
  function halo(x, y, color) {
    color = color || '#ffe082';
    if (ring) ring(x, y, color, 70);
    const n = Math.min(14, Math.max(0, budget - parts.length));
    for (let i = 0; i < n; i++) {
      const a = (i / 14) * Math.PI * 2;
      parts.push({
        x: x + Math.cos(a) * 26,
        y: y + Math.sin(a) * 26,
        vx: Math.cos(a) * 18,
        vy: -50 - Math.random() * 60,
        life: 0.9 + Math.random() * 0.5,
        max: 1.4,
        size: 2.2 + Math.random() * 2,
        color: color,
        grav: -30,
        shape: 'star',
        rot: Math.random() * 3,
      });
    }
  }

  // Aleteo: un par de plumitas/motas que caen despacio bajo el ala
  function flapPuff(x, y) {
    if (RED || parts.length >= budget - 4) return;
    const q = (window.SAVE && SAVE.get().set.gfx) || 'high';
    const n = q === 'low' ? 1 : 3;
    for (let i = 0; i < n; i++) {
      parts.push({
        x: x - 10 - Math.random() * 8,
        y: y + 6 + Math.random() * 8,
        vx: -30 - Math.random() * 40,
        vy: 20 + Math.random() * 40,
        life: 0.35 + Math.random() * 0.3,
        max: 0.65,
        size: 1.8 + Math.random() * 1.8,
        color: 'rgba(255,255,255,0.9)',
        grav: -40,
        shape: 'circle',
        rot: Math.random() * Math.PI,
      });
    }
  }

  // Chispa en forma de estrella de 4 puntas
  function spark(x, y, color) {
    parts.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 60,
      vy: -20 - Math.random() * 40,
      life: 0.5 + Math.random() * 0.3,
      max: 0.8,
      size: 1.6 + Math.random() * 1.4,
      color,
      grav: -10,
      shape: 'star',
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 8,
    });
  }

  function confetti(x, y) {
    if (RED) return;
    const colors = ['#ffd54f', '#ff7043', '#4fc3f7', '#69f0ae', '#f06292', '#b388ff'];
    const q = (window.SAVE && SAVE.get().set.gfx) || 'high';
    const n = Math.max(1, Math.round(18 * (q === 'high' ? 1 : q === 'medium' ? 0.55 : 0.3)));
    for (let i = 0; i < n; i++) {
      parts.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 320,
        vy: -180 - Math.random() * 260,
        life: 0.8 + Math.random() * 0.7,
        max: 1.5,
        size: 3 + Math.random() * 4,
        color: colors[i % colors.length],
        grav: 480,
        shape: 'rect',
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
      });
    }
  }

  function text(x, y, str, size, color) {
    texts.push({
      x,
      y,
      str,
      size: size || 18,
      color: color || '#fff',
      life: 1.1,
      max: 1.1,
    });
  }

  function shake(amount) {
    if (amount <= 0) {
      shakeMag = 0;
      shakeX = shakeY = 0;
      return;
    }
    if (RED) return;
    shakeMag = Math.max(shakeMag, amount);
  }

  function update(dt) {
    trim();
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        parts.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.vr) p.rot += p.vr * dt;
      if (p.spin) p.rot += p.spin * dt;
      if (p.drag) p.vx *= Math.max(0, 1 - p.drag * dt);
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.life -= dt;
      t.y -= 46 * dt;
      if (t.life <= 0) texts.splice(i, 1);
    }
    if (shakeMag > 0.2) {
      shakeX = (Math.random() - 0.5) * shakeMag;
      shakeY = (Math.random() - 0.5) * shakeMag;
      shakeMag *= Math.pow(0.02, dt); // decae rápido
      if (shakeMag < 0.2) {
        shakeMag = 0;
        shakeX = shakeY = 0;
      }
    } else {
      shakeX = shakeY = 0;
    }
  }

  function draw(ctx, useShake) {
    ctx.save();
    if (useShake !== false) ctx.translate(shakeX, shakeY);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const alpha = Math.max(0, Math.min(1, p.life / (p.max * 0.5)));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (SHAPES[p.shape]) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        SHAPES[p.shape](ctx, p.size);
        ctx.restore();
      } else if (p.shape === 'rect') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else if (p.shape === 'streamer') {
        const dx = p.vx * 0.28,
          dy = p.vy * 0.28;
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = p.size * 0.9;
        ctx.beginPath();
        ctx.moveTo(p.x - dx, p.y - dy);
        ctx.lineTo(p.x + dx, p.y + dy);
        ctx.stroke();
      } else if (p.shape === 'feather') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.7, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-p.size * 1.7, 0);
        ctx.lineTo(p.size * 1.7, 0);
        ctx.stroke();
        ctx.restore();
      } else if (p.shape === 'leaf') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.beginPath();
        ctx.moveTo(-p.size * 1.4, 0);
        ctx.quadraticCurveTo(0, -p.size * 1.1, p.size * 1.4, 0);
        ctx.quadraticCurveTo(0, p.size * 1.1, -p.size * 1.4, 0);
        ctx.fill();
        ctx.restore();
      } else if (p.shape === 'bubble') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.7;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(p.x - p.size * 0.35, p.y - p.size * 0.35, p.size * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'dust') {
        ctx.globalAlpha = alpha * 0.6;
        const r = p.size * (1.4 - (p.life / p.max) * 0.5);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.6);
        g.addColorStop(0, p.color);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 1.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'star') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const rad = k % 2 === 0 ? p.size * 2.4 : p.size * 0.9;
          const px = Math.cos(ang) * rad,
            py = Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - (p.life / p.max) * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, t.life / (t.max * 0.6)));
      ctx.font = '900 ' + t.size + 'px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,.45)';
      ctx.strokeText(t.str, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    return { x: shakeX, y: shakeY };
  }

  function getShake() {
    return { x: shakeX, y: shakeY };
  }

  function clear() {
    parts.length = 0;
    texts.length = 0;
    rings.length = 0;
  }

  // Onda de choque: un aro que se expande y se desvanece. Es aparte del
  // sistema de partículas (no cuenta contra "budget") porque es un solo
  // trazo por aro, así que es barato incluso en gama baja.
  let rings = [];
  function ring(x, y, color, maxR) {
    if (RED) return;
    rings.push({
      x,
      y,
      color: color || '#fff',
      r: 6,
      maxR: maxR || 70,
      life: 0.4,
      max: 0.4,
    });
  }
  function updateRings(dt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.max;
      r.r = 6 + (r.maxR - 6) * t;
    }
  }
  function drawRings(ctx) {
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      ctx.globalAlpha = Math.max(0, r.life / r.max) * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const _update = update;
  function updateAll(dt) {
    _update(dt);
    updateRings(dt);
  }
  const _draw = draw;
  function drawAll(ctx, useShake) {
    const s = _draw(ctx, useShake);
    drawRings(ctx);
    return s;
  }

  return {
    burst,
    puff,
    trail,
    trailKind,
    trailPreview,
    feathers,
    halo,
    flapPuff,
    spark,
    confetti,
    text,
    shake,
    ring,
    update: updateAll,
    draw: drawAll,
    getShake,
    clear,
    setReduced,
    isReduced,
    setBudget,
    getBudget,
    count: () => parts.length,
  };
})();
