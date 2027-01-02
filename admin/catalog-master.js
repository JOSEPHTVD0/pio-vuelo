/* Catálogo de objetos del panel. Sale directamente de los datos del juego
   (admin/game/data.js, copia de js/data.js que hace tools/sync-android-assets.js)
   con los cambios publicados en catalog/{tipo}/items ya aplicados, así que
   nombres, colores, exclusividad y objetos nuevos son los mismos en ambos. */
const DAT = window.DAT;
export const MASTER_CATALOG = { skins: [], hats: [], fx: [], tools: [] };
const LISTS = {
  skins: ['skin', () => DAT.SKINS, '🐤'],
  hats: ['hat', () => DAT.HATS, '🎩'],
  fx: ['fx', () => DAT.EFFECTS, '💫'],
  tools: ['tool', () => DAT.TOOLS, '🎒'],
};
export function refreshMaster() {
  Object.keys(LISTS).forEach((k) => {
    const [type, list, icon] = LISTS[k];
    MASTER_CATALOG[k] = list().map((o) => ({
      type,
      id: type === 'tool' ? o.key : o.id,
      name: o.name,
      icon: (type === 'tool' && o.icon) || (type === 'hat' && o.emoji) || icon,
      exclusive: !!(o.exclusive || o.theme),
      special: DAT.isSpecial(o), // exclusivo de origen, aunque ahora esté a la venta
      reserved: DAT.isReserved(o),
      origin: DAT.originOf(o),
      season: o.origin || '',
      off: o.adminDisabled === true,
      def: o,
    }));
  });
}
refreshMaster();

/* Dibujo de un artículo tal como se ve en el juego. type: skin|hat|fx|tool|map|decor|egg */
export function drawItem(cv, type, def, w, h) {
  const k = Math.min(2, window.devicePixelRatio || 1);
  cv.width = w * k;
  cv.height = h * k;
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  const c = cv.getContext('2d');
  c.scale(k, k);
  const r = h * (type === 'hat' ? 0.27 : 0.3);
  if (type === 'map') {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, def.sky[0]);
    g.addColorStop(1, def.sky[1]);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = def.hill2;
    c.beginPath();
    c.ellipse(w * 0.25, h, w * 0.4, h * 0.42, 0, 0, 7);
    c.ellipse(w * 0.8, h, w * 0.42, h * 0.34, 0, 0, 7);
    c.fill();
    c.fillStyle = def.pipe;
    c.fillRect(w * 0.62, 0, w * 0.13, h * 0.3);
    c.fillRect(w * 0.62, h * 0.66, w * 0.13, h * 0.34);
    c.fillStyle = def.pipeRim;
    c.fillRect(w * 0.6, h * 0.24, w * 0.17, h * 0.07);
    c.fillRect(w * 0.6, h * 0.65, w * 0.17, h * 0.07);
    c.fillStyle = def.ground;
    c.fillRect(0, h * 0.88, w, h * 0.12);
    return cv;
  }
  if (type === 'skin' || type === 'hat' || type === 'fx') {
    const x = type === 'fx' ? w * 0.72 : w / 2 + r * 0.15;
    const y = h / 2 + (type === 'hat' ? r * 0.62 : r * 0.15);
    if (type === 'fx') window.FX.trailPreview(c, def, x - r * 0.8, y, w * 0.6, Math.max(3, r * 0.26));
    window.ENTS.drawBird(c, x, y, {
      skin: type === 'skin' ? def : DAT.SKINS[0],
      hat: type === 'hat' ? def : null,
      t: 1,
      wingPhase: 0.5,
      r,
    });
    return cv;
  }
  c.font = Math.round(h * 0.5) + 'px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(def.icon || def.art || '🎁', w / 2, h / 2);
  return cv;
}
