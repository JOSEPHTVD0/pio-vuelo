/* Catálogo: aves, sombreros, efectos, mapas, logros, dificultades */
window.DAT = (function () {
  'use strict';

  /* ------------------------------------------------------------------
   * ECONOMÍA CENTRALIZADA
   * Todos los precios de tienda pasan por econPrice() una sola vez al
   * cargar el catálogo. Así la interfaz y el cobro usan SIEMPRE el mismo
   * número y el reequilibrio se ajusta desde aquí.
   * ------------------------------------------------------------------ */
  const ECONOMY = {
    // subida moderada: común +10 %, poco común +13 %, raro +16 %, especial +20 %
    mult: { common: 1.1, uncommon: 1.13, rare: 1.16, special: 1.2 },
    tier(base) {
      if (base < 120) return 'common';
      if (base < 300) return 'uncommon';
      if (base < 800) return 'rare';
      return 'special';
    },
    round5(n) {
      return Math.max(5, Math.round(n / 5) * 5);
    },
    price(base) {
      if (typeof base !== 'number' || !isFinite(base) || base <= 0) return 0;
      return this.round5(base * this.mult[this.tier(base)]);
    },
    // Mejora de herramienta: coste creciente por nivel, hasta el nivel 8.
    toolUpPrice(level) {
      const lv = Math.max(0, Math.min(7, level | 0));
      return this.round5(110 + lv * 95 + lv * lv * 10);
    },
    // Materiales (🔩) que pide cada nivel: 1→2 gratis, 2→3 una pieza, ...
    toolUpParts(level) {
      return [0, 0, 1, 2, 2, 3, 3, 4, 5][Math.max(0, Math.min(8, level | 0))] || 0;
    },
    repairPrice(tool, missing, max) {
      // Las herramientas exclusivas tienen precio de venta 0: usan un valor
      // de referencia para que repararlas no sea gratis.
      const raw = tool && (tool.repairValue || tool.basePrice || tool.price);
      const price = typeof raw === 'number' && raw > 0 ? raw : 100;
      const ratio = max > 0 ? Math.max(0, Math.min(1, missing / max)) : 1;
      return this.round5(Math.max(10, price * 0.35 * ratio));
    },
  };

  /* --- Durabilidad de herramientas (compartida por tipo) --------------- */
  const TOOL_DUR = { base: 14, perLevel: 4, wearPerLevel: 0.07, minWear: 0.4 };
  const TOOL_MAX_LEVEL = 8;
  function toolBaseDur(tool) {
    return (tool && tool.dur) || TOOL_DUR.base;
  }
  function toolMaxDur(key, level) {
    const t = getTool(key);
    return toolBaseDur(t) + Math.max(0, Math.min(TOOL_MAX_LEVEL, level | 0)) * TOOL_DUR.perLevel;
  }
  function toolWear(key, level) {
    return Math.max(
      TOOL_DUR.minWear,
      1 - Math.max(0, Math.min(TOOL_MAX_LEVEL, level | 0)) * TOOL_DUR.wearPerLevel,
    );
  }

  const SKINS = [
    {
      id: 'classic',
      name: 'Pío Clásico',
      desc: 'El legendario pajarito amarillo.',
      price: 0,
      body: '#ffd63f',
      wing: '#f4ad00',
      belly: '#fff3c0',
      beak: '#ff7b2e',
      cheek: '#ff8a5c',
    },
    {
      id: 'berry',
      name: 'Fruti Roja',
      desc: 'Roja como una fresa.',
      price: 150,
      body: '#ff5c5c',
      wing: '#d63131',
      belly: '#ffd6d6',
      beak: '#ffa02e',
      cheek: '#ffb3a8',
    },
    {
      id: 'azulito',
      name: 'Azulito',
      desc: 'Fresco como el cielo.',
      price: 150,
      body: '#4fc3f7',
      wing: '#1e88e5',
      belly: '#e3f7ff',
      beak: '#ff9d2e',
      cheek: '#a5d8ff',
    },
    {
      id: 'verdecito',
      name: 'Palta',
      desc: 'Aguacate con alas.',
      price: 200,
      body: '#7cb342',
      wing: '#4c8a1f',
      belly: '#eaffd6',
      beak: '#ff9d2e',
      cheek: '#b7e07a',
    },
    {
      id: 'pink',
      name: 'Chicle',
      desc: 'Dulce y esponjoso.',
      price: 200,
      body: '#ff8fd4',
      wing: '#f062b8',
      belly: '#ffe9f7',
      beak: '#ff7b2e',
      cheek: '#ffc4ea',
    },
    {
      id: 'night',
      name: 'Ninja',
      desc: 'Sigilosa bajo la luna.',
      price: 350,
      body: '#5d4e8c',
      wing: '#3d3370',
      belly: '#cfc4f4',
      beak: '#2e9eff',
      cheek: '#9a86d8',
    },
    {
      id: 'robot',
      name: 'Robo-Pío',
      desc: 'Unidad #17 lista para volar.',
      price: 500,
      body: '#90a4ae',
      wing: '#546e7a',
      belly: '#d5e1e6',
      beak: '#37474f',
      cheek: '#29b6f6',
    },
    {
      id: 'oro',
      name: 'Dorada',
      desc: 'Solo para campeones.',
      price: 1200,
      body: '#ffd54f',
      wing: '#ffab00',
      belly: '#fff7cc',
      beak: '#ff8f00',
      cheek: '#ffca28',
      shine: true,
    },
    {
      id: 'fantasma',
      name: 'Fantasma',
      desc: 'Flota entre mundos.',
      price: 700,
      body: '#e7ecf2',
      wing: '#b9c4d1',
      belly: '#ffffff',
      beak: '#9aa7b5',
      cheek: '#d3dce6',
      ghost: true,
    },
    {
      id: 'arcoiris',
      name: 'Arcoíris',
      desc: 'Todos los colores en uno.',
      price: 1500,
      body: '#fff',
      wing: '#fff',
      belly: '#fff',
      beak: '#ff8f00',
      cheek: '#fff',
      rainbow: true,
    },
    {
      id: 'hada',
      name: 'Hada',
      desc: 'Alas brillantes de luz.',
      price: 800,
      body: '#b388ff',
      wing: '#d1c4e9',
      belly: '#f0e7ff',
      beak: '#ffd54f',
      cheek: '#ffe0f0',
      sparkle: true,
    },
    {
      id: 'skate',
      name: 'Skater',
      desc: 'Vuela con actitud.',
      price: 600,
      body: '#6d4c41',
      wing: '#4e342e',
      belly: '#efe4d8',
      beak: '#8d6e63',
      cheek: '#ffb74d',
      skate: true,
    },
    {
      id: 'lindo',
      name: 'Lindo',
      desc: 'El más tierno de todos.',
      price: 250,
      body: '#ffe082',
      wing: '#ffca28',
      belly: '#fff8e1',
      beak: '#ff7043',
      cheek: '#f48fb1',
      blush: true,
    },
    {
      id: 'ice',
      name: 'Glaciar',
      desc: 'Fría como el hielo.',
      price: 900,
      body: '#b3e5fc',
      wing: '#4fc3f7',
      belly: '#e1f5fe',
      beak: '#29b6f6',
      cheek: '#81d4fa',
      ice: true,
    },
    {
      id: 'nebula',
      name: 'Nébula',
      desc: 'Nacida en el espacio profundo.',
      price: 2000,
      body: '#7e57c2',
      wing: '#4527a0',
      belly: '#ede7f6',
      beak: '#ffb300',
      cheek: '#7e57c2',
      nebula: true,
    },
    {
      id: 'tigre',
      name: 'Tigre',
      desc: 'Rugidos y rayas.',
      price: 1100,
      body: '#ff9d2e',
      wing: '#e07b00',
      belly: '#ffe9c4',
      beak: '#c0392b',
      cheek: '#ffd54f',
      tiger: true,
    },
    {
      id: 'gato',
      name: 'Michi',
      desc: 'Orejas de gato incluidas.',
      price: 900,
      body: '#9aa7b5',
      wing: '#6d7d8a',
      belly: '#eef2f5',
      beak: '#4a5560',
      cheek: '#ff9db0',
      kitty: true,
    },
    {
      id: 'cacto',
      name: 'Cacto',
      desc: 'Pica, pero vuela.',
      price: 800,
      body: '#66bb6a',
      wing: '#388e3c',
      belly: '#d6f5d8',
      beak: '#ff7043',
      cheek: '#a5d6a7',
      cactus: true,
    },
    {
      id: 'alien',
      name: 'Marciano',
      desc: 'Procede de otro planeta.',
      price: 1300,
      body: '#81c784',
      wing: '#4c8c5d',
      belly: '#c8e6c9',
      beak: '#37474f',
      cheek: '#c5e1a5',
      alien: true,
    },
    {
      id: 'cafe',
      name: 'Café',
      desc: 'Espresso y alas.',
      price: 450,
      body: '#8d6e63',
      wing: '#6d4c41',
      belly: '#efe4d8',
      beak: '#ff7043',
      cheek: '#d7ccc8',
      blush: true,
    },
    {
      id: 'marina',
      name: 'Marina',
      desc: 'Limpia como el océano.',
      price: 500,
      body: '#26a69a',
      wing: '#00897b',
      belly: '#e0f2f1',
      beak: '#ffb300',
      cheek: '#80cbc4',
      shine: true,
    },
    {
      id: 'sol',
      name: 'Solar',
      desc: 'Brilla como el mediodía.',
      price: 1600,
      body: '#ffee58',
      wing: '#fbc02d',
      belly: '#fff9c4',
      beak: '#fb8c00',
      cheek: '#fff176',
      shine: true,
    },
    {
      id: 'pantera',
      name: 'Pantera',
      desc: 'Rayas de silencio nocturno.',
      price: 1300,
      body: '#37474f',
      wing: '#263238',
      belly: '#cfd8dc',
      beak: '#ff5252',
      cheek: '#607d8b',
      tiger: true,
    },
    {
      id: 'lava',
      name: 'Lava',
      desc: 'Creada en el corazón del volcán.',
      price: 950,
      body: '#e64a19',
      wing: '#bf360c',
      belly: '#ffe0b2',
      beak: '#ffd54f',
      cheek: '#ff8a65',
      shine: true,
    },
    {
      id: 'nevado',
      name: 'Copo',
      desc: 'Suave como la nieve fresca.',
      price: 600,
      body: '#e3f2fd',
      wing: '#90caf9',
      belly: '#ffffff',
      beak: '#42a5f5',
      cheek: '#bbdefb',
      ice: true,
    },
    /* ---- DESBLOQUES SEMANALES (2 por semana): AVES ---- */
    {
      id: 'choco',
      name: 'Chocolate',
      desc: 'Corazón de cacao puro.',
      price: 400,
      body: '#6d4c41',
      wing: '#4e342e',
      belly: '#efe4d8',
      beak: '#ff8f00',
      cheek: '#a1887f',
      blush: true,
      week: 1,
    },
    {
      id: 'menta',
      name: 'Menta',
      desc: 'Fresca y refrescante.',
      price: 400,
      body: '#81c784',
      wing: '#4caf50',
      belly: '#e8f5e9',
      beak: '#388e3c',
      cheek: '#c8e6c9',
      ice: true,
      week: 1,
    },
    {
      id: 'zen',
      name: 'Zen',
      desc: 'Paz interior y alas.',
      price: 500,
      body: '#90a4ae',
      wing: '#78909c',
      belly: '#eceff1',
      beak: '#546e7a',
      cheek: '#b0bec5',
      shine: true,
      week: 6,
    },
    {
      id: 'fruta',
      name: 'Fruta Exótica',
      desc: 'Sabor tropical directo.',
      price: 500,
      body: '#ffb74d',
      wing: '#fb8c00',
      belly: '#fff3e0',
      beak: '#e53935',
      cheek: '#ffcc80',
      sparkle: true,
      week: 6,
    },
    {
      id: 'dragon',
      name: 'Dragón',
      desc: 'Escamas de campeón.',
      price: 700,
      body: '#e57373',
      wing: '#d32f2f',
      belly: '#ffcdd2',
      beak: '#c62828',
      cheek: '#ef9a9a',
      tiger: true,
      week: 11,
    },
    {
      id: 'pingu',
      name: 'Pingüino',
      desc: 'Elegante en el hielo.',
      price: 700,
      body: '#37474f',
      wing: '#263238',
      belly: '#ffffff',
      beak: '#ffb300',
      cheek: '#eceff1',
      ice: true,
      week: 11,
    },
    {
      id: 'unic',
      name: 'Unicornio',
      desc: 'Brillo de arcoíris.',
      price: 800,
      body: '#f8bbd0',
      wing: '#f48fb1',
      belly: '#fce4ec',
      beak: '#ffd54f',
      cheek: '#f8bbd0',
      sparkle: true,
      week: 15,
    },
    {
      id: 'abeja',
      name: 'Abejita',
      desc: 'Zumba como una flor.',
      price: 650,
      body: '#ffe082',
      wing: '#ffb300',
      belly: '#fff8e1',
      beak: '#4e342e',
      cheek: '#ffca28',
      tiger: true,
      week: 15,
    },
    {
      id: 'luxo',
      name: 'Lujo',
      desc: 'Solo oro y más oro.',
      price: 1300,
      body: '#ffca28',
      wing: '#ff8f00',
      belly: '#fff9c4',
      beak: '#8d6e63',
      cheek: '#ffe082',
      shine: true,
      week: 19,
    },
    {
      id: 'fenix',
      name: 'Fénix',
      desc: 'Renace entre las llamas.',
      price: 1200,
      body: '#ff7043',
      wing: '#e64a19',
      belly: '#ffe0b2',
      beak: '#ffd54f',
      cheek: '#ffab91',
      shine: true,
      week: 19,
    },
    {
      id: 'elfo',
      name: 'Elfo',
      desc: 'Ayudante de los regalos.',
      price: 600,
      body: '#66bb6a',
      wing: '#43a047',
      belly: '#e8f5e9',
      beak: '#6d4c41',
      cheek: '#a5d6a7',
      blush: true,
      week: 23,
    },
    {
      id: 'robotx',
      name: 'Robo-X',
      desc: 'La unidad definitiva.',
      price: 1000,
      body: '#263238',
      wing: '#37474f',
      belly: '#cfd8dc',
      beak: '#00e5ff',
      cheek: '#78909c',
      nebula: true,
      week: 23,
    },
    /* ---- OLEADA 2027: más aves (semanas 27-29) ---- */
    {
      id: 'jaguar',
      name: 'Jaguar',
      desc: 'Realeza de la selva.',
      price: 1000,
      body: '#ffb300',
      wing: '#e65100',
      belly: '#fff3e0',
      beak: '#37474f',
      cheek: '#ffe082',
      tiger: true,
      week: 27,
    },
    {
      id: 'nube',
      name: 'Nubecita',
      desc: 'Flota suave en el cielo.',
      price: 700,
      body: '#e3f2fd',
      wing: '#bbdefb',
      belly: '#ffffff',
      beak: '#90a4ae',
      cheek: '#e1f5fe',
      ice: true,
      week: 27,
    },
    {
      id: 'rana',
      name: 'Ranita',
      desc: 'Brinca de hoja en hoja.',
      price: 550,
      body: '#8bc34a',
      wing: '#689f38',
      belly: '#f1f8e9',
      beak: '#33691e',
      cheek: '#ffcc80',
      blush: true,
      week: 28,
    },
    {
      id: 'faro',
      name: 'Faro',
      desc: 'Guía entre la niebla.',
      price: 850,
      body: '#ffcc80',
      wing: '#ffa726',
      belly: '#fff8e1',
      beak: '#5d4037',
      cheek: '#ffb74d',
      shine: true,
      week: 28,
    },
    {
      id: 'marip',
      name: 'Mariposín',
      desc: 'Alas de mil colores.',
      price: 900,
      body: '#ce93d8',
      wing: '#ba68c8',
      belly: '#f3e5f5',
      beak: '#6a1b9a',
      cheek: '#e1bee7',
      rainbow: true,
      week: 29,
    },
    {
      id: 'sirena',
      name: 'Sirena',
      desc: 'Canta bajo el mar.',
      price: 1100,
      body: '#4db6ac',
      wing: '#009688',
      belly: '#e0f2f1',
      beak: '#ffb300',
      cheek: '#80cbc4',
      mermaidTail: true,
      week: 29,
    },
    /* ---- OLEADA 2027: más aves (semanas 30-33) ---- */
    {
      id: 'koi',
      name: 'Koi',
      desc: 'Pececito dorado con alas.',
      price: 900,
      body: '#ffb74d',
      wing: '#ef6c00',
      belly: '#fff3e0',
      beak: '#37474f',
      cheek: '#ffcc80',
      sparkle: true,
      week: 30,
    },
    {
      id: 'sakura',
      name: 'Sakura',
      desc: 'Pétalos de cerezo al vuelo.',
      price: 850,
      body: '#f8bbd0',
      wing: '#f06292',
      belly: '#fce4ec',
      beak: '#ad1457',
      cheek: '#f8bbd0',
      blush: true,
      week: 30,
    },
    {
      id: 'quetzal',
      name: 'Quetzal',
      desc: 'Plumas de jade real.',
      price: 1100,
      body: '#26a69a',
      wing: '#00897b',
      belly: '#e0f2f1',
      beak: '#ffb300',
      cheek: '#4db6ac',
      sparkle: true,
      week: 31,
    },
    {
      id: 'zombie',
      name: 'Pío Zombi',
      desc: 'Regresa de la tumba a volar.',
      price: 950,
      body: '#7cb342',
      wing: '#558b2f',
      belly: '#dcedc8',
      beak: '#33691e',
      cheek: '#aed581',
      ghost: true,
      week: 31,
    },
    {
      id: 'astro',
      name: 'Astronauta',
      desc: 'Listo para el espacio.',
      price: 1200,
      body: '#eceff1',
      wing: '#90a4ae',
      belly: '#ffffff',
      beak: '#546e7a',
      cheek: '#b0bec5',
      shine: true,
      week: 32,
    },
    {
      id: 'arandano',
      name: 'Arándano',
      desc: 'Pequeño y dulce.',
      price: 650,
      body: '#5c6bc0',
      wing: '#3949ab',
      belly: '#e8eaf6',
      beak: '#ff8f00',
      cheek: '#7986cb',
      sparkle: true,
      week: 32,
    },
    {
      id: 'pastel',
      name: 'Pastelito',
      desc: 'Relleno de crema y velitas.',
      price: 800,
      body: '#ffcc80',
      wing: '#ffb74d',
      belly: '#fff3e0',
      beak: '#8d6e63',
      cheek: '#f48fb1',
      blush: true,
      week: 33,
    },
    {
      id: 'rayo',
      name: 'Rayo',
      desc: 'Velocidad pura.',
      price: 1000,
      body: '#fff176',
      wing: '#ffd600',
      belly: '#fffde7',
      beak: '#37474f',
      cheek: '#ffff00',
      tiger: true,
      week: 33,
    },
    /* ---- OLEADA "VAPOR": semanas 39-42 ---- */
    {
      id: 'cobre',
      name: 'Cobre',
      desc: 'Engranajes de latón.',
      price: 950,
      body: '#b87333',
      wing: '#8b5a2b',
      belly: '#e8c9a0',
      beak: '#5d4037',
      cheek: '#ffb74d',
      shine: true,
      week: 39,
    },
    {
      id: 'engranaje',
      name: 'Engranaje',
      desc: 'Rueda dentada al vuelo.',
      price: 1050,
      body: '#78909c',
      wing: '#546e7a',
      belly: '#cfd8dc',
      beak: '#37474f',
      cheek: '#ffab00',
      shine: true,
      week: 39,
    },
    {
      id: 'kraken',
      name: 'Kraken',
      desc: 'Ocho brazos de tinta.',
      price: 1400,
      body: '#37474f',
      wing: '#263238',
      belly: '#80cbc4',
      beak: '#00bfa5',
      cheek: '#4dd0e1',
      tentacles: true,
      week: 40,
    },
    {
      id: 'medusa',
      name: 'Medusa',
      desc: 'Pulso luminoso en el abismo.',
      price: 1150,
      body: '#7e57c2',
      wing: '#5e35b1',
      belly: '#e1bee7',
      beak: '#f8bbd0',
      cheek: '#ce93d8',
      tentacles: true,
      week: 40,
    },
    {
      id: 'trex',
      name: 'T-Rex',
      desc: 'Rugido de dos metros.',
      price: 1600,
      body: '#66bb6a',
      wing: '#2e7d32',
      belly: '#c8e6c9',
      beak: '#fdd835',
      cheek: '#8d6e63',
      tiger: true,
      week: 41,
    },
    {
      id: 'trice',
      name: 'Triceratops',
      desc: 'Tres cuernos, cero dudas.',
      price: 1500,
      body: '#8d6e63',
      wing: '#5d4037',
      belly: '#d7ccc8',
      beak: '#ffe082',
      cheek: '#a1887f',
      horns: true,
      week: 41,
    },
    {
      id: 'kitsune',
      name: 'Kitsune',
      desc: 'Nueve colas de fuego.',
      price: 1450,
      body: '#ff7043',
      wing: '#d84315',
      belly: '#ffe0b2',
      beak: '#ffca28',
      cheek: '#ffab91',
      shine: true,
      foxEars: true,
      week: 42,
    },
    {
      id: 'saiyo',
      name: 'Saiyo',
      desc: 'Seda al viento.',
      price: 900,
      body: '#f06292',
      wing: '#ad1457',
      belly: '#fce4ec',
      beak: '#fff59d',
      cheek: '#f8bbd0',
      blush: true,
      week: 42,
    },
    /* ---- OLEADA "ANTIGUO": semanas 43-46 ---- */
    {
      id: 'escarab',
      name: 'Escarabajo',
      desc: 'Ojo de Horus en el caparazón.',
      price: 1100,
      body: '#2e7d32',
      wing: '#1b5e20',
      belly: '#a5d6a7',
      beak: '#f9a825',
      cheek: '#ffd54f',
      shine: true,
      week: 43,
    },
    {
      id: 'esfinge',
      name: 'Esfinge',
      desc: 'Guardiana de mil años.',
      price: 1650,
      body: '#d4a017',
      wing: '#a8790c',
      belly: '#f3e0b5',
      beak: '#4e342e',
      cheek: '#ffb300',
      wingsFeather: true,
      week: 43,
    },
    {
      id: 'valkiria',
      name: 'Valkiria',
      desc: 'Elige quién cae.',
      price: 1350,
      body: '#b0bec5',
      wing: '#78909c',
      belly: '#eceff1',
      beak: '#ff5252',
      cheek: '#e1bee7',
      wingsFeather: true,
      week: 44,
    },
    {
      id: 'cuervo',
      name: 'Cuervo',
      desc: 'Mensajero entre mundos.',
      price: 1200,
      body: '#37474f',
      wing: '#1a237e',
      belly: '#7986cb',
      beak: '#ffab00',
      cheek: '#9fa8da',
      raptorBeak: true,
      week: 44,
    },
    {
      id: 'saxo',
      name: 'Saxofón',
      desc: 'Nota golden en cada aleteo.',
      price: 1300,
      body: '#f9a825',
      wing: '#ef6c00',
      belly: '#fff3c0',
      beak: '#3e2723',
      cheek: '#ffca28',
      shine: true,
      week: 45,
    },
    {
      id: 'tamboril',
      name: 'Tamboril',
      desc: 'Ritmo de Shalme, tecleado a puro pico.',
      price: 1250,
      body: '#263238',
      wing: '#1a2327',
      belly: '#fafafa',
      beak: '#e53935',
      cheek: '#ffffff',
      bigBeak: true,
      week: 45,
    },
    {
      id: 'raquet',
      name: 'Ráquet',
      desc: 'Sin falta desde el tie-break.',
      price: 1000,
      body: '#c0ca33',
      wing: '#33691e',
      belly: '#f0f4c3',
      beak: '#ff6f00',
      cheek: '#dce775',
      shine: true,
      week: 46,
    },
    {
      id: 'bicis',
      name: 'Ciclista',
      desc: 'Pedalea contra el viento.',
      price: 1050,
      body: '#0288d1',
      wing: '#01579b',
      belly: '#e1f5fe',
      beak: '#ff6d00',
      cheek: '#4fc3f7',
      blush: true,
      week: 46,
    },
    /* ---- OLEADA "FAUNA": semanas 47-50 ---- */
    {
      id: 'libelula',
      name: 'Libélula',
      desc: 'Cuatro alas de cristal.',
      price: 1150,
      body: '#00bcd4',
      wing: '#0097a7',
      belly: '#e0f7fa',
      beak: '#ff6f00',
      cheek: '#4dd0e1',
      ice: true,
      week: 47,
    },
    {
      id: 'luciernaga',
      name: 'Luciérnaga',
      desc: 'Farol de la noche.',
      price: 1250,
      body: '#33691e',
      wing: '#1b5e20',
      belly: '#dcedc8',
      beak: '#ffee58',
      cheek: '#ffeb3b',
      sparkle: true,
      week: 47,
    },
    {
      id: 'halcon',
      name: 'Halcón',
      desc: 'Vista de águila.',
      price: 1700,
      body: '#5d4037',
      wing: '#3e2723',
      belly: '#d7ccc8',
      beak: '#ffb300',
      cheek: '#ff8f00',
      raptorBeak: true,
      week: 48,
    },
    {
      id: 'milano',
      name: 'Milano Real',
      desc: 'Planea sin aletear.',
      price: 1300,
      body: '#8d4a3d',
      wing: '#5d2e22',
      belly: '#e8c9a0',
      beak: '#c62828',
      cheek: '#a1887f',
      raptorBeak: true,
      week: 48,
    },
    {
      id: 'cheesecake',
      name: 'Cheesecake',
      desc: 'Básico de la casa.',
      price: 700,
      body: '#ffe0b2',
      wing: '#ffcc80',
      belly: '#fff8e1',
      beak: '#8d6e63',
      cheek: '#f48fb1',
      blush: true,
      week: 49,
    },
    {
      id: 'macaron',
      name: 'Macarón',
      desc: 'Dulce por fuera, duro por dentro.',
      price: 750,
      body: '#f8bbd0',
      wing: '#f06292',
      belly: '#fff0f5',
      beak: '#ad1457',
      cheek: '#ce93d8',
      sparkle: true,
      week: 49,
    },
    {
      id: 'grifo',
      name: 'Grifo',
      desc: 'Cabeza de león, alas de águila.',
      price: 1800,
      body: '#d4a017',
      wing: '#8d6e63',
      belly: '#f3e0b5',
      beak: '#ff6f00',
      cheek: '#ffca28',
      wingsFeather: true,
      raptorBeak: true,
      week: 50,
    },
    {
      id: 'ciclope',
      name: 'Cíclope',
      desc: 'Un ojo, mil Schottys.',
      price: 1750,
      body: '#6d4c41',
      wing: '#4e342e',
      belly: '#d7ccc8',
      beak: '#ffee58',
      cheek: '#9ccc65',
      ghost: true,
      week: 50,
    },
    /* ---- TIENDA AMPLIADA: aves disponibles ya (sin semana) ---- */
    {
      id: 'tucan',
      name: 'Tucán',
      desc: 'Pico enorme y colores de fiesta.',
      price: 1500,
      body: '#212121',
      wing: '#000000',
      belly: '#fff176',
      beak: '#ff8f00',
      cheek: '#ff7043',
      bigBeak: true,
    },
    {
      id: 'buho',
      name: 'Búho',
      desc: 'Vuela de noche y ve todo.',
      price: 1400,
      body: '#8d6e63',
      wing: '#5d4037',
      belly: '#efe4d8',
      beak: '#ffb300',
      cheek: '#bcaaa4',
      owlEars: true,
    },
    {
      id: 'colibri',
      name: 'Colibrí',
      desc: 'Aletea más rápido que el viento.',
      price: 1650,
      body: '#26c6da',
      wing: '#00838f',
      belly: '#e0f7fa',
      beak: '#ff5252',
      cheek: '#80deea',
      sparkle: true,
    },
    {
      id: 'pavo',
      name: 'Pavo Real',
      desc: 'Un despliegue de plumas.',
      price: 1800,
      body: '#1e88e5',
      wing: '#0d47a1',
      belly: '#e3f2fd',
      beak: '#ffb300',
      cheek: '#64b5f6',
      sparkle: true,
      shine: true,
    },
    {
      id: 'garza',
      name: 'Garza',
      desc: 'Elegante sobre cualquier cielo.',
      price: 1450,
      body: '#eceff1',
      wing: '#b0bec5',
      belly: '#ffffff',
      beak: '#ffb300',
      cheek: '#cfd8dc',
      longNeck: true,
    },
    {
      id: 'pelicano',
      name: 'Pelícano',
      desc: 'Siempre lleva la merienda.',
      price: 1550,
      body: '#eeeeee',
      wing: '#bdbdbd',
      belly: '#ffffff',
      beak: '#ff8f00',
      cheek: '#ffcc80',
      bigBeak: true,
    },
    /* ---- AMPLIACIÓN 3.3.3: aves disponibles ya ---- */
    {
      id: 'loro',
      name: 'Loro',
      desc: 'Habla más que vuela.',
      price: 1450,
      body: '#43a047',
      wing: '#2e7d32',
      belly: '#fff176',
      beak: '#ef6c00',
      cheek: '#ff5252',
      bigBeak: true,
    },
    {
      id: 'flamenco',
      name: 'Flamenco',
      desc: 'Rosa de cabeza a patas.',
      price: 1600,
      body: '#f48fb1',
      wing: '#ec407a',
      belly: '#fff0f5',
      beak: '#37474f',
      cheek: '#f8bbd0',
      longNeck: true,
    },
    {
      id: 'condor',
      name: 'Cóndor',
      desc: 'Planea sobre las montañas.',
      price: 1750,
      body: '#37474f',
      wing: '#263238',
      belly: '#eceff1',
      beak: '#ffb300',
      cheek: '#90a4ae',
      raptorBeak: true,
    },
    {
      id: 'cisne',
      name: 'Cisne',
      desc: 'Elegancia en cada aleteo.',
      price: 1550,
      body: '#fafafa',
      wing: '#e0e0e0',
      belly: '#ffffff',
      beak: '#ff8f00',
      cheek: '#f8bbd0',
      longNeck: true,
    },
    {
      id: 'emperador',
      name: 'Pingüino Emperador',
      desc: 'Rey de los hielos.',
      price: 1850,
      body: '#263238',
      wing: '#37474f',
      belly: '#fffde7',
      beak: '#ffb300',
      cheek: '#ffcc80',
      ice: true,
    },
    {
      id: 'martin',
      name: 'Martín Pescador',
      desc: 'Pesca en picado y sale volando.',
      price: 1500,
      body: '#039be5',
      wing: '#0277bd',
      belly: '#e1f5fe',
      beak: '#ff7043',
      cheek: '#4fc3f7',
      bigBeak: true,
    },
    /* ---- NUEVOS PERSONAJES: disponibles ya ---- */
    {
      id: 'panda',
      name: 'Pandita',
      desc: 'Bambú, siestas y buen humor.',
      price: 850,
      body: '#fafafa',
      wing: '#212121',
      belly: '#ffffff',
      beak: '#424242',
      cheek: '#ffccbc',
      blush: true,
    },
    {
      id: 'zorroartico',
      name: 'Zorro Ártico',
      desc: 'Astuto entre la nieve.',
      price: 1050,
      body: '#eceff1',
      wing: '#b0bec5',
      belly: '#ffffff',
      beak: '#ff7043',
      cheek: '#cfd8dc',
      ice: true,
      foxEars: true,
    },
    {
      id: 'mariquita',
      name: 'Mariquita',
      desc: 'Suerte con puntitos negros.',
      price: 700,
      body: '#e53935',
      wing: '#212121',
      belly: '#ffcdd2',
      beak: '#212121',
      cheek: '#ff8a80',
      sparkle: true,
    },
    {
      id: 'camaleon',
      name: 'Camaleón',
      desc: 'Cambia de color con el ánimo.',
      price: 1150,
      body: '#66bb6a',
      wing: '#2e7d32',
      belly: '#c8e6c9',
      beak: '#ffb300',
      cheek: '#a5d6a7',
      nebula: true,
    },
    /* ---- AMPLIACIÓN DE CATÁLOGO ---- */
    {
      id: 'tormenta',
      name: 'Tormenta',
      desc: 'Trae el rayo bajo el ala.',
      price: 980,
      body: '#37474f',
      wing: '#1a2327',
      belly: '#b0bec5',
      beak: '#ffd54f',
      cheek: '#78909c',
      sparkle: true,
    },
    {
      id: 'coral',
      name: 'Coral',
      desc: 'Pescada en un arrecife encantado.',
      price: 420,
      body: '#ff7a7a',
      wing: '#ff5252',
      belly: '#ffe0e0',
      beak: '#ffab40',
      cheek: '#ffb3b3',
    },
    {
      id: 'obsidiana',
      name: 'Obsidiana',
      desc: 'Volcánica, pulida como cristal negro.',
      price: 1450,
      exclusive: false,
      rarity: 'épica',
      body: '#1b1b1f',
      wing: '#0d0d10',
      belly: '#4a4a52',
      beak: '#ff6d00',
      cheek: '#2e2e35',
      shine: true,
    },
    /* ---- AMPLIACIÓN 3.10: más texturas ---- */
    {
      id: 'luciernaga2',
      name: 'Luciérnaga Dorada',
      desc: 'Deja una estela verde brillante al volar.',
      price: 690,
      body: '#2e3b2a',
      wing: '#1b241a',
      belly: '#39ffc9',
      beak: '#ffe066',
      cheek: '#39ffc9',
      sparkle: true,
    },
    {
      id: 'nebulosa',
      name: 'Nebulosa',
      desc: 'Un trozo de galaxia con plumas.',
      price: 1580,
      exclusive: false,
      rarity: 'épica',
      body: '#3a1a6e',
      wing: '#20103f',
      belly: '#b388ff',
      beak: '#ffd54f',
      cheek: '#7de3ff',
      nebula: true,
      shine: true,
    },
    {
      id: 'panal-ave',
      name: 'Abejorro',
      desc: 'Zumba fuerte y recolecta con estilo.',
      price: 540,
      body: '#2b2109',
      wing: '#1a1406',
      belly: '#ffcc33',
      beak: '#4a3a12',
      cheek: '#ffe066',
    },
    /* ---- NUEVAS FORMAS Y PERSONALIDADES (v3.17.4) ---- */
    {
      id: 'minotauro',
      name: 'Minotauro',
      desc: 'Fuerza bruta con cuernos de guerra.',
      price: 1050,
      body: '#795548',
      wing: '#4e342e',
      belly: '#d7ccc8',
      beak: '#3e2723',
      cheek: '#a1887f',
      horns: true,
    },
    {
      id: 'quimera',
      name: 'Quimera',
      desc: 'Tres bestias, un solo vuelo.',
      price: 2200,
      rarity: 'épica',
      body: '#8e24aa',
      wing: '#4a148c',
      belly: '#e1bee7',
      beak: '#ffd54f',
      cheek: '#ce93d8',
      horns: true,
      wingsFeather: true,
    },
    {
      id: 'arpia',
      name: 'Arpía',
      desc: 'Mitad ave, toda furia.',
      price: 1900,
      body: '#4a148c',
      wing: '#311b92',
      belly: '#d1c4e9',
      beak: '#ffca28',
      cheek: '#7e57c2',
      wingsFeather: true,
      raptorBeak: true,
    },
    {
      id: 'yeti',
      name: 'Yeti',
      desc: 'Leyenda blanca de las cumbres.',
      price: 1150,
      body: '#eceff1',
      wing: '#cfd8dc',
      belly: '#ffffff',
      beak: '#5d4037',
      cheek: '#b0bec5',
      ice: true,
      foxEars: true,
    },
    {
      id: 'pulpo',
      name: 'Pulpo',
      desc: 'Ocho razones para no acercarte.',
      price: 1250,
      body: '#7b1fa2',
      wing: '#4a148c',
      belly: '#e1bee7',
      beak: '#ff7043',
      cheek: '#ba68c8',
      tentacles: true,
    },
    {
      id: 'basilisco',
      name: 'Basilisco',
      desc: 'Una mirada y se acabó.',
      price: 1550,
      body: '#2e7d32',
      wing: '#1b5e20',
      belly: '#c8e6c9',
      beak: '#ffd54f',
      cheek: '#66bb6a',
      raptorBeak: true,
      tiger: true,
    },
    {
      id: 'faisan',
      name: 'Faisán',
      desc: 'Plumas que presumen solas.',
      price: 1400,
      body: '#00897b',
      wing: '#d84315',
      belly: '#ffccbc',
      beak: '#ffd54f',
      cheek: '#26a69a',
      longNeck: true,
    },
    {
      id: 'centinela',
      name: 'Centinela',
      desc: 'Vigía de acero, nunca parpadea.',
      price: 1600,
      body: '#37474f',
      wing: '#263238',
      belly: '#90a4ae',
      beak: '#00e5ff',
      cheek: '#546e7a',
      alien: true,
    },
  ];

  /* ---- RECOMPENSAS EXCLUSIVAS DEL PASE PRÉMIUM ----
   * Estos artículos NUNCA se venden en la tienda, ni salen en cajas.
   * Solo se obtienen reclamando la línea prémium del Pase de la temporada. */
  SKINS.push(
    {
      id: 'p-aurora',
      name: 'Aurora Polar',
      desc: 'Exclusiva del Pase Prémium: brilla con luz polar.',
      price: 0,
      exclusive: true,
      rarity: 'legendaria',
      body: '#7de3ff',
      wing: '#3aa0ff',
      belly: '#eaffff',
      beak: '#ffd54f',
      cheek: '#b3f0ff',
      sparkle: true,
      shine: true,
    },
    {
      id: 'p-crono',
      name: 'Cronos',
      desc: 'Exclusiva del Pase Prémium: el tiempo la obedece.',
      price: 0,
      exclusive: true,
      rarity: 'mítica',
      body: '#ffd54f',
      wing: '#ff8f00',
      belly: '#fff8e1',
      beak: '#ff6f00',
      cheek: '#ffe082',
      shine: true,
    },
    {
      id: 'p-sombra',
      name: 'Sombra Real',
      desc: 'Exclusiva del Pase Prémium: nadie más la tiene.',
      price: 0,
      exclusive: true,
      rarity: 'épica',
      body: '#3b2f63',
      wing: '#241a45',
      belly: '#b39ddb',
      beak: '#ffd54f',
      cheek: '#7e57c2',
      ghost: true,
    },
    {
      id: 'p-eterna',
      name: 'Eterna',
      desc: 'Exclusiva del Pase Prémium: renace en cada temporada.',
      price: 0,
      exclusive: true,
      rarity: 'legendaria',
      body: '#fff8e1',
      wing: '#ffd54f',
      belly: '#ffffff',
      beak: '#ff8f00',
      cheek: '#ffe082',
      sparkle: true,
      shine: true,
    },
  );

  /* Atributos por ave: multiplicadores de vuelo (spd=velocidad del mundo, flap=aleteo, grav=caída, gap=hueco).
   Valores por defecto 1. Solo se listan las que difieren. */
  const SKIN_STATS = {
    night: { spd: 0.98, grav: 0.92 }, // Ninja: cae más lento, más sigilosa
    robot: { spd: 1.06 }, // Robo-Pío: unidad veloz
    oro: { flap: 1.08 }, // Dorada: aleteo de campeón
    fantasma: { grav: 0.9 }, // Fantasma: flota
    hada: { grav: 0.96 },
    ice: { gap: 1.06, grav: 0.98 }, // Glaciar: huecos más amplios
    nebula: { gap: 1.05 },
    pantera: { spd: 1.04, grav: 0.95 },
    sol: { spd: 1.05 },
    dragon: { flap: 1.1 },
    abeja: { grav: 0.97, flap: 1.05 },
    zen: { gap: 1.05, grav: 0.97 },
    unic: { flap: 1.05 },
    fenix: { flap: 1.12 }, // Fénix: aletea más fuerte
    quetzal: { spd: 0.96 },
    astro: { grav: 0.9 },
    koi: { gap: 1.04 },
    rayo: { spd: 1.1 },
    sakura: { grav: 0.98 },
    lava: { flap: 1.08 },
    nube: { grav: 0.95, gap: 1.04 },
    /* ---- OLEADA "VAPOR": semanas 39-42 ---- */
    cobre: { spd: 1.03, flap: 1.04 },
    engranaje: { spd: 1.07, grav: 0.97 },
    kraken: { gap: 1.07, grav: 0.93 }, // el hueco generoso
    medusa: { grav: 0.9 },
    trex: { flap: 1.14, spd: 0.94 }, // potente pero lenta
    trice: { gap: 1.06 },
    kitsune: { flap: 1.09, spd: 1.03 },
    saiyo: { grav: 0.96 },
    /* ---- OLEADA "ANTIGUO": semanas 43-46 ---- */
    escarab: { gap: 1.05, grav: 0.98 },
    esfinge: { grav: 0.92, spd: 1.02 },
    valkiria: { flap: 1.07 },
    cuervo: { spd: 1.08, grav: 0.95 },
    saxo: { flap: 1.06 },
    tamboril: { flap: 1.05 },
    raquet: { flap: 1.08, grav: 0.96 },
    bicis: { spd: 1.05 },
    /* ---- OLEADA "FAUNA": semanas 47-50 ---- */
    libelula: { gap: 1.05, spd: 1.04 },
    luciernaga: { grav: 0.92 },
    halcon: { spd: 1.12, flap: 1.05 }, // el ave más rápida del juego
    milano: { spd: 1.06, grav: 0.94 },
    cheesecake: { gap: 1.05, grav: 0.95 },
    macaron: { grav: 0.98 },
    grifo: { flap: 1.11, gap: 1.04 },
    ciclope: { flap: 1.1, grav: 0.94 },
    /* ---- TIENDA AMPLIADA ---- */
    tucan: { gap: 1.05 },
    buho: { grav: 0.93, gap: 1.04 },
    colibri: { flap: 1.1, grav: 0.95 },
    pavo: { flap: 1.06, gap: 1.04 },
    garza: { grav: 0.96, spd: 1.03 },
    pelicano: { grav: 0.95 },
    /* ---- AMPLIACIÓN 3.3.3 ---- */
    loro: { flap: 1.05, gap: 1.04 },
    flamenco: { grav: 0.95 },
    condor: { grav: 0.9, spd: 1.04 },
    cisne: { gap: 1.05, grav: 0.97 },
    emperador: { grav: 0.94, flap: 1.06 },
    martin: { spd: 1.08, flap: 1.05 },
    /* ---- NUEVOS PERSONAJES ---- */
    panda: { grav: 0.96 },
    zorroartico: { spd: 1.04 },
    mariquita: { flap: 1.05 },
    camaleon: { gap: 1.04 },
    /* ---- NUEVAS FORMAS Y PERSONALIDADES (v3.17.4) ---- */
    minotauro: { grav: 1.05 },
    quimera: { flap: 1.05, gap: 1.03 },
    arpia: { spd: 1.08, flap: 1.04 },
    yeti: { grav: 1.04, gap: 1.03 },
    pulpo: { grav: 0.93 },
    basilisco: { spd: 1.05, grav: 0.95 },
    faisan: { flap: 1.06 },
    centinela: { spd: 1.04 },
    /* ---- EXCLUSIVAS DEL PASE PRÉMIUM ---- */
    'p-aurora': { gap: 1.05, grav: 0.93 },
    'p-crono': { flap: 1.12, spd: 1.02 },
    'p-sombra': { spd: 1.06, grav: 0.94 },
    'p-eterna': { spd: 1.04, gap: 1.06, grav: 0.92 },
  };
  const SKIN_STATS_DEF = { spd: 1, flap: 1, grav: 1, gap: 1 };
  function skinStats(id) {
    return Object.assign({}, SKIN_STATS_DEF, SKIN_STATS[id] || {});
  }

  /* Variantes doradas: se consiguen (5%) al abrir una Caja Sorpresa (huevo) */
  function makeGold(base) {
    return {
      id: base.id + '-gold',
      name: 'Dorada ' + base.name,
      desc: 'Variante dorada de ' + base.name + ' · brilla con luz propia.',
      price: 0,
      body: '#ffd54f',
      wing: '#ffab00',
      belly: '#fff7cc',
      beak: '#ff8f00',
      cheek: '#ffca28',
      shine: true,
      golden: true,
      baseOf: base.id,
    };
  }
  function boxDef() {
    return {
      name: 'Caja Sorpresa',
      price: ECONOMY.price(500),
      desc: 'Abre un huevo sorpresa: te lleva un ave, sombrero o estela que aún no tengas (5% de que salga una variante dorada con brillo ✨).',
    };
  }

  /* Evolución del ave: la XP acumulada al volar sube su etapa (1 → 2 → 3) */
  const SKIN_EVOLVE_XP = [0, 600, 1800];
  function evolveStage(xp) {
    return xp >= SKIN_EVOLVE_XP[2] ? 3 : xp >= SKIN_EVOLVE_XP[1] ? 2 : 1;
  }

  /* ---- NIDO (meta-juego: cada moneda ganada en vuelo añade un objeto decorativo) ---- */
  const NEST_MAX_OBJ = 48;
  const NEST_LEVELS = [
    { coins: 0, name: 'Ramas vacías' },
    { coins: 50, name: 'Nido' },
    { coins: 150, name: 'Nido de plumas' },
    { coins: 400, name: 'Nido acogedor' },
    { coins: 900, name: 'Mini-casita' },
    { coins: 1600, name: 'Casita del árbol' },
    { coins: 2600, name: 'Chalet de campo' },
    { coins: 4000, name: 'Mansión' },
    { coins: 6500, name: 'Castillo' },
    { coins: 10000, name: 'Palacio' },
    { coins: 15000, name: 'Ciudadela' },
    { coins: 25000, name: 'Nido legendario' },
  ];
  function nestInfo(co) {
    let i = 0;
    for (let k = NEST_LEVELS.length - 1; k >= 0; k--) {
      if (co >= NEST_LEVELS[k].coins) {
        i = k;
        break;
      }
    }
    const cur = NEST_LEVELS[i];
    const nxt = NEST_LEVELS[i + 1] || null;
    const pct = nxt
      ? Math.min(100, Math.round(((co - cur.coins) / (nxt.coins - cur.coins)) * 100))
      : 100;
    const objCount = Math.min(NEST_MAX_OBJ, co);
    return {
      level: i,
      name: cur.name,
      coins: co,
      cur: cur,
      next: nxt,
      pct: pct,
      objCount: objCount,
    };
  }
  /* posición pseudoaleatoria estable por objeto decorativo (mismo lugar cada frame) */
  function nestObjPos(i) {
    const a = (i * 137.508) % 360;
    const rr = 14 + (i % 9) * 5.5;
    const rad = (a * Math.PI) / 180;
    const wob = Math.sin(i * 12.9898) * 6;
    return {
      x: Math.cos(rad) * rr,
      y: Math.sin(rad) * rr * 0.62 + wob,
      t: i % 8,
    };
  }

  /* ---- CRÍA DE HUEVOS (incuban con tiempo real mientras no juegas) ---- */
  const EGGS = [
    {
      id: 'huevo-sencillo',
      name: 'Huevo Sencillo',
      price: 200,
      mins: 45,
      icon: '🥚',
      desc: 'En 45 min te da un ave o una estela nueva.',
    },
    {
      id: 'huevo-fino',
      name: 'Huevo Fino',
      price: 450,
      mins: 120,
      icon: '🐣',
      desc: 'En 2 h te da un ave o una estela nueva.',
    },
    {
      id: 'huevo-magico',
      name: 'Huevo Mágico',
      price: 900,
      mins: 300,
      icon: '⭐',
      desc: 'En 5 h te da un ave o una estela nueva.',
    },
    {
      id: 'huevo-legendario',
      name: 'Huevo Legendario',
      price: 1600,
      mins: 480,
      icon: '🌟',
      desc: 'En 8 h te da un ave o una estela nueva.',
    },
    {
      id: 'huevo-mitico',
      name: 'Huevo Mítico',
      price: 2500,
      mins: 720,
      icon: '✨',
      desc: 'En 12 h te da un ave o una estela nueva.',
    },
  ];
  function getEgg(id) {
    return EGGS.find((e) => e.id === id) || null;
  }
  /* premios posibles de los huevos: aves o estelas que aún no tengas */
  function eggPool(save) {
    const s = save.get();
    const pool = [];
    SKINS.forEach((sk) => {
      if (!sk.theme && !isSpecial(sk) && !save.owns(s.skinsOwned, sk.id)) pool.push({ kind: 'skin', item: sk });
    });
    EFFECTS.forEach((f) => {
      if (!f.theme && !isSpecial(f) && !save.owns(s.fxOwned, f.id)) pool.push({ kind: 'fx', item: f });
    });
    return pool;
  }

  /* ---- DECORACIÓN DEL HOGAR (fondo, suelo, póster, alfombra) ---- */
  const DECOR = [
    {
      id: 'bg-cielo',
      cat: 'bg',
      name: 'Cielo azul',
      price: 0,
      bg1: '#7ec8ff',
      bg2: '#cdeeff',
      art: '☁️',
    },
    {
      id: 'bg-tarde',
      cat: 'bg',
      name: 'Atardecer',
      price: 150,
      bg1: '#ff9a76',
      bg2: '#ffd9a0',
      art: '🌇',
    },
    {
      id: 'bg-noche',
      cat: 'bg',
      name: 'Noche',
      price: 250,
      bg1: '#232a56',
      bg2: '#5a3d7a',
      art: '🌌',
    },
    {
      id: 'bg-bosque',
      cat: 'bg',
      name: 'Bosque',
      price: 200,
      bg1: '#5fa86e',
      bg2: '#c9e8b0',
      art: '🌳',
    },
    {
      id: 'bg-aurora',
      cat: 'bg',
      name: 'Aurora',
      price: 500,
      bg1: '#12355d',
      bg2: '#2e6b6b',
      art: '🌠',
    },
    {
      id: 'fl-pasto',
      cat: 'floor',
      name: 'Pasto',
      price: 0,
      bg1: '#5f9e4e',
      bg2: '#7fc968',
      art: '🌿',
    },
    {
      id: 'fl-madera',
      cat: 'floor',
      name: 'Madera',
      price: 150,
      bg1: '#9a6a3f',
      bg2: '#b98a55',
      art: '🪵',
    },
    {
      id: 'fl-arena',
      cat: 'floor',
      name: 'Arena',
      price: 120,
      bg1: '#ecd9a0',
      bg2: '#f2e6be',
      art: '🏖️',
    },
    {
      id: 'fl-nieve',
      cat: 'floor',
      name: 'Nieve',
      price: 200,
      bg1: '#e8f4ff',
      bg2: '#ffffff',
      art: '❄️',
    },
    {
      id: 'fl-petalo',
      cat: 'floor',
      name: 'Pétalos',
      price: 250,
      bg1: '#f7b7d0',
      bg2: '#fbd9e8',
      art: '🌸',
    },
    {
      id: 'po-estrella',
      cat: 'poster',
      name: 'Póster estrella',
      price: 100,
      bg1: '#3d3d6b',
      bg2: '#5a5a96',
      art: '⭐',
    },
    {
      id: 'po-corazon',
      cat: 'poster',
      name: 'Póster corazón',
      price: 100,
      bg1: '#7a3350',
      bg2: '#a54a72',
      art: '💖',
    },
    {
      id: 'po-corona',
      cat: 'poster',
      name: 'Póster corona',
      price: 150,
      bg1: '#6b5a1e',
      bg2: '#9a842f',
      art: '👑',
    },
    {
      id: 'po-trofeo',
      cat: 'poster',
      name: 'Póster trofeo',
      price: 200,
      bg1: '#2e5a6b',
      bg2: '#3f7d94',
      art: '🏆',
    },
    {
      id: 'po-fiesta',
      cat: 'poster',
      name: 'Póster fiesta',
      price: 250,
      bg1: '#5a2e6b',
      bg2: '#8a3fa5',
      art: '🎉',
    },
    {
      id: 'rug-nada',
      cat: 'rug',
      name: 'Sin alfombra',
      price: 0,
      bg1: '',
      bg2: '',
      art: '',
    },
    {
      id: 'rug-roja',
      cat: 'rug',
      name: 'Alfombra roja',
      price: 150,
      bg1: '#b23a3a',
      bg2: '#d24a4a',
      art: '🔴',
    },
    {
      id: 'rug-azul',
      cat: 'rug',
      name: 'Alfombra azul',
      price: 150,
      bg1: '#2f5f9e',
      bg2: '#3f7fbe',
      art: '🔵',
    },
    {
      id: 'rug-dorada',
      cat: 'rug',
      name: 'Alfombra dorada',
      price: 250,
      bg1: '#b08a1e',
      bg2: '#d0aa2f',
      art: '🟡',
    },
    {
      id: 'rug-magica',
      cat: 'rug',
      name: 'Alfombra mágica',
      price: 500,
      bg1: '#5a3fbe',
      bg2: '#7f5fd0',
      art: '🌀',
    },
    /* ---- TIENDA AMPLIADA: más decoración ---- */
    {
      id: 'bg-oceano',
      cat: 'bg',
      name: 'Océano',
      price: 600,
      bg1: '#0b3d66',
      bg2: '#2aa7c9',
      art: '🌊',
    },
    {
      id: 'bg-galaxia',
      cat: 'bg',
      name: 'Galaxia',
      price: 750,
      bg1: '#12002e',
      bg2: '#5a2a9a',
      art: '🌌',
    },
    {
      id: 'fl-lava',
      cat: 'floor',
      name: 'Lava',
      price: 550,
      bg1: '#b23a1e',
      bg2: '#e2602f',
      art: '🌋',
    },
    {
      id: 'fl-nubes',
      cat: 'floor',
      name: 'Nubes',
      price: 400,
      bg1: '#dcefff',
      bg2: '#ffffff',
      art: '☁️',
    },
    {
      id: 'po-cohete',
      cat: 'poster',
      name: 'Póster cohete',
      price: 300,
      bg1: '#2e3a6b',
      bg2: '#4a5a9a',
      art: '🚀',
    },
    {
      id: 'po-mundo',
      cat: 'poster',
      name: 'Póster mundo',
      price: 350,
      bg1: '#1e5a4a',
      bg2: '#2f8a6a',
      art: '🌍',
    },
    {
      id: 'rug-verde',
      cat: 'rug',
      name: 'Alfombra verde',
      price: 200,
      bg1: '#2f6e3f',
      bg2: '#3f8f52',
      art: '🟢',
    },
    {
      id: 'rug-estelar',
      cat: 'rug',
      name: 'Alfombra estelar',
      price: 650,
      bg1: '#2a2a6b',
      bg2: '#4a4a9a',
      art: '✨',
    },
    /* ---- AMPLIACIÓN 3.3.3: más decoración ---- */
    {
      id: 'bg-desierto',
      cat: 'bg',
      name: 'Desierto',
      price: 650,
      bg1: '#ffca7a',
      bg2: '#ffe7bd',
      art: '🏜️',
    },
    {
      id: 'bg-selva',
      cat: 'bg',
      name: 'Selva',
      price: 620,
      bg1: '#1e5a3a',
      bg2: '#4a9a6a',
      art: '🌴',
    },
    {
      id: 'fl-marmol',
      cat: 'floor',
      name: 'Mármol',
      price: 700,
      bg1: '#d7dde3',
      bg2: '#f2f5f8',
      art: '⬜',
    },
    {
      id: 'po-luna',
      cat: 'poster',
      name: 'Póster luna',
      price: 380,
      bg1: '#1e2a5a',
      bg2: '#3a4a8a',
      art: '🌙',
    },
    {
      id: 'rug-celeste',
      cat: 'rug',
      name: 'Alfombra celeste',
      price: 450,
      bg1: '#1e6a9a',
      bg2: '#3a9ad0',
      art: '🔷',
    },
    {
      id: 'pl-nada',
      cat: 'plant',
      name: 'Sin planta',
      price: 0,
      bg1: '#ffffff',
      bg2: '#ffffff',
      art: '🚫',
    },
    {
      id: 'pl-margarita',
      cat: 'plant',
      name: 'Maceta de margaritas',
      price: 120,
      bg1: '#c8f0b0',
      bg2: '#8fd06a',
      art: '🌼',
    },
    {
      id: 'pl-cactus',
      cat: 'plant',
      name: 'Cactus simpático',
      price: 180,
      bg1: '#d8f0a8',
      bg2: '#a0d060',
      art: '🌵',
    },
    {
      id: 'pl-bonsai',
      cat: 'plant',
      name: 'Bonsái zen',
      price: 320,
      bg1: '#bfe6c4',
      bg2: '#6dbb8a',
      art: '🌳',
    },
    {
      id: 'pl-girasol',
      cat: 'plant',
      name: 'Girasoles',
      price: 260,
      bg1: '#fff0a0',
      bg2: '#ffd23f',
      art: '🌻',
    },
    {
      id: 'pl-helecho',
      cat: 'plant',
      name: 'Helecho del bosque',
      price: 200,
      bg1: '#b0e8b8',
      bg2: '#4fa86a',
      art: '🌿',
    },
    {
      id: 'pl-rosal',
      cat: 'plant',
      name: 'Rosal florido',
      price: 420,
      bg1: '#ffc4d0',
      bg2: '#e8607a',
      art: '🌹',
    },
    {
      id: 'li-nada',
      cat: 'light',
      name: 'Sin luces',
      price: 0,
      bg1: '#ffffff',
      bg2: '#ffffff',
      art: '🚫',
    },
    {
      id: 'li-farol',
      cat: 'light',
      name: 'Farolito cálido',
      price: 150,
      bg1: '#ffe9a8',
      bg2: '#ffbf47',
      art: '🏮',
    },
    {
      id: 'li-guirnalda',
      cat: 'light',
      name: 'Guirnalda de luces',
      price: 280,
      bg1: '#ffd0f0',
      bg2: '#ff7ac8',
      art: '✨',
    },
    {
      id: 'li-luciernagas',
      cat: 'light',
      name: 'Luciérnagas',
      price: 380,
      bg1: '#d8ffb0',
      bg2: '#8be04a',
      art: '💫',
    },
    {
      id: 'li-vela',
      cat: 'light',
      name: 'Velas encantadas',
      price: 240,
      bg1: '#ffe0b8',
      bg2: '#ff9a3c',
      art: '🕯️',
    },
    {
      id: 'li-neon',
      cat: 'light',
      name: 'Neón arcoíris',
      price: 520,
      bg1: '#c8b8ff',
      bg2: '#5ad0ff',
      art: '🌈',
    },
    {
      id: 'pr-nada',
      cat: 'prop',
      name: 'Sin adorno',
      price: 0,
      bg1: '#ffffff',
      bg2: '#ffffff',
      art: '🚫',
    },
    {
      id: 'pr-casita',
      cat: 'prop',
      name: 'Casita de pájaros',
      price: 200,
      bg1: '#ffd9b0',
      bg2: '#e08a4a',
      art: '🏠',
    },
    {
      id: 'pr-buzon',
      cat: 'prop',
      name: 'Buzón de cartas',
      price: 160,
      bg1: '#ffc4c4',
      bg2: '#e04a4a',
      art: '📮',
    },
    {
      id: 'pr-fuente',
      cat: 'prop',
      name: 'Fuente de agua',
      price: 360,
      bg1: '#c4e8ff',
      bg2: '#4aa8e0',
      art: '⛲',
    },
    {
      id: 'pr-telescopio',
      cat: 'prop',
      name: 'Telescopio',
      price: 420,
      bg1: '#d0d8ff',
      bg2: '#6a78d8',
      art: '🔭',
    },
    {
      id: 'pr-cofre',
      cat: 'prop',
      name: 'Cofre del tesoro',
      price: 480,
      bg1: '#ffe9a0',
      bg2: '#c8901e',
      art: '🧰',
    },
    {
      id: 'pr-carpa',
      cat: 'prop',
      name: 'Tienda de campaña',
      price: 300,
      bg1: '#ffd0a0',
      bg2: '#e8703a',
      art: '⛺',
    },
    {
      id: 'pr-globo',
      cat: 'prop',
      name: 'Globo aerostático',
      price: 560,
      bg1: '#ffc8e0',
      bg2: '#e8508a',
      art: '🎈',
    },
  ];
  function getDecor(id) {
    return DECOR.find((d) => d.id === id) || DECOR[0];
  }
  function decorsByCat(cat) {
    return DECOR.filter((d) => d.cat === cat);
  }

  /* =====================================================================
     TEMPORADAS TEMÁTICAS (v3.24): Navidad, San Valentín, Carnaval, verano y Halloween.
     Cada una trae aves, sombrero, estela y piezas del nido exclusivas que solo
     se compran mientras dura la temporada (se conservan para siempre), y una
     escalera de recompensas por monedas recogidas en vuelo.
     ===================================================================== */
  /* Muchos sombreros compartían forma y color y no se distinguían entre sí.
   * Aquí cada uno recibe lo suyo: [forma, colores] o ['emoji', dibujo]. */
  const HAT_LOOK = {
    'hat-fuego': ['flame', ['#ff7043', '#d84315', '#ffca28']], 'hat-cuernos': ['horns', ['#c62828', '#7f1d1d']],
    'hat-tiara': ['tiara', ['#cfd8ff', '#7986cb', '#ffffff']], 'hat-real': ['crown', ['#ffca28', '#8e24aa', '#6a1b9a']],
    'hat-yelmo': ['helmet', ['#ffd54f', '#c8910f', '#e53935']], 'hat-coral': ['crown', ['#ff8a80', '#fff3e0', '#d84363']],
    'hat-corona-hielo': ['crown', ['#b3e5fc', '#0288d1', '#4fc3f7']], 'hat-diadema': ['tiara', ['#3949ab', '#1a237e', '#ffd54f']],
    'hat-corona-oro': ['crown', ['#ffb300', '#43a047', '#8d6e00']], 'hat-corona-coral': ['crown', ['#ff7043', '#26c6da', '#bf360c']],
    'hat-corona-eterna': ['crown', ['#ffffff', '#7c4dff', '#ffca28']],
    'hat-duende': ['xmas', ['#43a047', '#ffd54f']], 'hat-santa': ['xmas', ['#c62828', '#ffe0b2']],
    'hat-vaquerox': ['cowboy', ['#eceff1', '#c8910f']], 'hat-neon-head': ['headphones', ['#1a1a2e', '#00e5ff']],
    'hat-sello-estelar': ['halo', ['#b388ff']], 'hat-aurora': ['halo', ['#64ffda']], 'hat-cupido': ['halo', ['#ff4f8b']],
    'hat-luces': ['party', ['#1e88e5', '#ff5252']], 'hat-huevo': ['emoji', '🎁'], 'hat-vela': ['emoji', '🕯️'],
    'hat-avion': ['emoji', '✈️'], 'hat-capitan': ['piracy', ['#f5f5f5', '#1565c0']], 'hat-bandana': ['piracy', ['#c62828', '#ffffff']],
    'hat-girasol': ['flower', ['#ffc107', '#6d4c41']], 'hat-arco': ['flowers', ['#ba68c8', '#81c784', '#fff176']],
    'hat-almohada': ['bonnet', ['#fafafa', '#90caf9']], 'hat-cometa': ['bonnet', ['#1a237e', '#ffd54f']],
    'hat-bufanda': ['emoji', '🧣'], 'hat-gorra-vapor': ['emoji', '🧢'], 'hat-medusa': ['bonnet', ['#80deea', '#f8bbd0']],
    'hat-fedora': ['cowboy', ['#455a64', '#263238']], 'hat-boina-roja': ['bonnet', ['#d32f2f', '#8e1c1c']],
    'hat-tigrito': ['ears', ['#fb8c00', '#3e2723']], 'hat-ala': ['ears', ['#ffffff', '#bbdefb']], 'hat-setas': ['mushroom', ['#7cb342']],
    'hat-brujo': ['wizard', ['#212121', '#e65100', '#69f0ae']], 'hat-turbante': ['bonnet', ['#ff8f00', '#fff3e0']],
    'hat-bruja2': ['wizard', ['#4a148c', '#7cb342', '#ffeb3b']],
    'hat-estrellita': ['star', ['#4fc3f7', '#0277bd']], 'hat-pin': ['star', ['#f8bbd0', '#ec407a']], 'hat-farol': ['emoji', '🏮'],
    'hat-anzuelo': ['emoji', '🎣'], 'hat-pluma-oro': ['emoji', '⚜️'],
    'hat-banda2': ['band', ['#7f1d1d', '#ffca28']], 'hat-cinta': ['band', ['#1b5e20', '#66bb6a']], 'hat-sombrero-f': ['band', ['#4a148c', '#ec407a']],
    'hat-punk': ['flame', ['#ec407a', '#7b1fa2', '#69f0ae']], 'hat-ancla': ['emoji', '⚓'], 'hat-antena2': ['antenna', ['#263238', '#00e676']],
    'hat-pluma-azul': ['tricorn', ['#1565c0', '#0d47a1', '#4fc3f7']], 'hat-antenas-luz': ['antenna', ['#ffb300', '#fff59d']],
    'hat-lentes': ['vr', ['#fff8e1', '#6d4c41']], 'hat-gafas-sol': ['vr', ['#000000', '#212121']],
    'hat-narval': ['horns', ['#b2ebf2', '#4dd0e1']], 'hat-nemes': ['helmet', ['#ffca28', '#1565c0', '#1565c0']],
    'hat-visera': ['emoji', '⛑️'], 'hat-bombin': ['topper', ['#4e342e', '#8d6e63', '#ffcc80']],
    'hat-casco-astro': ['helmet', ['#eceff1', '#42a5f5', '#42a5f5']], 'hat-casco-vikingo': ['horned', ['#8d9ba3', '#6d4c41', '#f5e7c8']],
    'hat-cosmico': ['helmet', ['#311b92', '#7c4dff', '#18ffff']],
  };
  const THEMES = [
    {
      id: 'navidad', name: 'Navidad', icon: '🎄', from: [12, 1], to: [1, 6],
      accent: '#ff5a5a', accent2: '#2fbf71', fx: ['❄️', '❄️', '⛄', '🎁', '⭐'],
      blurb: 'Nieve, regalos y piezas festivas para tu nido.',
      tiers: [
        { need: 60, coins: 120 },
        { need: 150, shields: 1 },
        { need: 300, coins: 300 },
        { need: 500, decor: 'pr-arbol' },
        { need: 800, skin: 'reno' },
        { need: 1200, hat: 'hx-navidad' },
        { need: 1700, fx: 'fxx-regalos' },
        { need: 2400, skin: 'x-krampy' },
      ],
    },
    {
      id: 'halloween', name: 'Halloween', icon: '🎃', from: [10, 15], to: [11, 2],
      accent: '#ff8a1f', accent2: '#8a4bff', fx: ['🦇', '🎃', '👻', '🦇', '🕸️'],
      blurb: 'Noche de sustos, calabazas y murciélagos.',
      tiers: [
        { need: 60, coins: 120 },
        { need: 150, shields: 1 },
        { need: 300, coins: 300 },
        { need: 500, decor: 'pr-tumba' },
        { need: 800, skin: 'calabaza' },
        { need: 1200, hat: 'hx-calabaza' },
        { need: 1700, fx: 'fxx-fuegofatuo' },
        { need: 2400, skin: 'x-espectro' },
      ],
    },
    {
      id: 'sanvalentin', name: 'San Valentín', icon: '💘', from: [2, 1], to: [2, 16],
      accent: '#ff4f8b', accent2: '#ff9ac0', fx: ['💗', '💘', '🌹', '💖', '✨'],
      blurb: 'Corazones, cartas y mucho amor en vuelo.',
      tiers: [
        { need: 60, coins: 120 },
        { need: 150, shields: 1 },
        { need: 300, coins: 300 },
        { need: 500, decor: 'pr-carta' },
        { need: 800, skin: 'corazon' },
        { need: 1200, hat: 'hx-corazones' },
        { need: 1700, fx: 'fxx-amor' },
        { need: 2400, skin: 'x-serafin' },
      ],
    },
    {
      id: 'carnaval', name: 'Carnaval', icon: '🎭', from: [2, 17], to: [3, 8],
      accent: '#ff2e93', accent2: '#8a3ffc', fx: ['🎊', '🎉', '🎭', '🎊', '✨'],
      blurb: 'Confeti, máscaras y premios que no vuelven a la tienda.',
      tiers: [
        { need: 60, coins: 120 },
        { need: 150, shields: 1 },
        { need: 300, coins: 300 },
        { need: 600, item: 'trofeo', n: 1 },
        { need: 1000, hat: 'hx-carnaval' },
        { need: 1600, fx: 'fxx-confeti' },
        { need: 2400, skin: 'x-carnaval' },
      ],
    },
    {
      id: 'playa', name: 'Fiesta de Verano', icon: '🏖️', from: [7, 1], to: [7, 24],
      accent: '#1fb6d9', accent2: '#ffb02e', fx: ['🐚', '🌊', '⭐', '🍹', '🐠'],
      blurb: 'Sol, olas y premios exclusivos del verano.',
      tiers: [
        { need: 60, coins: 120 },
        { need: 150, shields: 1 },
        { need: 300, coins: 300 },
        { need: 600, item: 'trofeo', n: 1 },
        { need: 1000, hat: 'hx-ola' },
        { need: 1600, fx: 'fxx-tropico' },
        { need: 2400, skin: 'x-marea' },
      ],
    },
  ];
  const THEME_ITEMS = {
    skin: [
      { id: 'noel', theme: 'navidad', name: 'Pío Noel', desc: 'Gorro rojo y barba de nieve: ¡jo, jo, jo!', price: 650, body: '#e8423f', wing: '#b52a2a', belly: '#ffffff', beak: '#ffb300', cheek: '#ff9a9a' },
      { id: 'reno', theme: 'navidad', name: 'Pío Reno', desc: 'Con astas y nariz roja brillante.', price: 500, body: '#a9713f', wing: '#7a4a26', belly: '#f1dcc0', beak: '#ff3b3b', cheek: '#ffb089' },
      { id: 'murcielago', theme: 'halloween', name: 'Pío Murciélago', desc: 'Vuela de noche, duerme de día.', price: 650, body: '#4a2a6b', wing: '#2a1540', belly: '#b99ae0', beak: '#ff8a1f', cheek: '#c779ff' },
      { id: 'calabaza', theme: 'halloween', name: 'Calabacito', desc: 'Redondo, naranja y un poco travieso.', price: 500, body: '#ff8a1f', wing: '#d96a00', belly: '#ffd08a', beak: '#6b8f1f', cheek: '#ffb347' },
      { id: 'cupido', theme: 'sanvalentin', name: 'Pío Cupido', desc: 'Apunta bien… al corazón.', price: 650, body: '#ffc0d6', wing: '#ff7aa8', belly: '#fff0f5', beak: '#ff4f8b', cheek: '#ff6f9f' },
      { id: 'corazon', theme: 'sanvalentin', name: 'Pío Corazón', desc: 'Late con cada aleteo.', price: 500, body: '#ff4f6d', wing: '#c92a4a', belly: '#ffd0da', beak: '#ffb300', cheek: '#ff8aa5' },
    ],
    hat: [
      { id: 'hat-santa', theme: 'navidad', name: 'Gorro de Santa', price: 280, type: 'xmas' },
      { id: 'hat-bruja2', theme: 'halloween', name: 'Sombrero de Bruja', price: 280, type: 'wizard' },
      { id: 'hat-cupido', theme: 'sanvalentin', name: 'Aureola de Cupido', price: 280, type: 'halo' },
    ],
    fx: [
      { id: 'fx-nieve', theme: 'navidad', name: 'Estela de Nieve', price: 380, color: '#e6f4ff', stars: true },
      { id: 'fx-fantasma', theme: 'halloween', name: 'Estela Fantasma', price: 380, color: '#c9a6ff', stars: true },
      { id: 'fx-corazones', theme: 'sanvalentin', name: 'Estela de Corazones', price: 380, color: '#ff7aa8', stars: true },
    ],
    decor: [
      { id: 'bg-navidad', cat: 'bg', theme: 'navidad', name: 'Noche nevada', price: 300, bg1: '#0b1d3a', bg2: '#2f6a9a', art: '🎄' },
      { id: 'po-navidad', cat: 'poster', theme: 'navidad', name: 'Póster de Santa', price: 150, bg1: '#ff8a8a', bg2: '#c62828', art: '🎅' },
      { id: 'pr-arbol', cat: 'prop', theme: 'navidad', name: 'Árbol de Navidad', price: 380, bg1: '#c8f0b0', bg2: '#2fbf71', art: '🎄' },
      { id: 'li-navidad', cat: 'light', theme: 'navidad', name: 'Luces de Navidad', price: 320, bg1: '#ffd0d0', bg2: '#2fbf71', art: '🎆' },
      { id: 'bg-halloween', cat: 'bg', theme: 'halloween', name: 'Noche embrujada', price: 300, bg1: '#1a0b2e', bg2: '#6b2fa0', art: '🌕' },
      { id: 'po-calabaza', cat: 'poster', theme: 'halloween', name: 'Póster de calabaza', price: 150, bg1: '#ffb347', bg2: '#d96a00', art: '🎃' },
      { id: 'pr-tumba', cat: 'prop', theme: 'halloween', name: 'Tumba misteriosa', price: 380, bg1: '#d8d8e8', bg2: '#6a6a88', art: '🪦' },
      { id: 'li-halloween', cat: 'light', theme: 'halloween', name: 'Luces embrujadas', price: 320, bg1: '#e0c0ff', bg2: '#ff8a1f', art: '👻' },
      { id: 'bg-amor', cat: 'bg', theme: 'sanvalentin', name: 'Atardecer rosa', price: 300, bg1: '#ff9ac0', bg2: '#ffd9e6', art: '💞' },
      { id: 'po-amor', cat: 'poster', theme: 'sanvalentin', name: 'Póster de corazones', price: 150, bg1: '#ffb3cc', bg2: '#ff4f8b', art: '💘' },
      { id: 'pr-carta', cat: 'prop', theme: 'sanvalentin', name: 'Carta de amor', price: 380, bg1: '#ffd0e0', bg2: '#ff4f8b', art: '💌' },
      { id: 'li-amor', cat: 'light', theme: 'sanvalentin', name: 'Luces de amor', price: 320, bg1: '#ffc0d6', bg2: '#ff4f8b', art: '💖' },
    ],
  };

  let THEME_OVERRIDE = { force: '', off: false };
  function setThemeOverride(o) {
    o = o || {};
    THEME_OVERRIDE = {
      force: THEMES.some((t) => t.id === o.force) ? o.force : '',
      off: o.off === true,
    };
  }
  function themeById(id) {
    return THEMES.find((t) => t.id === id) || null;
  }
  // Ventana [inicio, fin) en ms que contiene "now" (o la próxima) para el tema.
  function themeWindow(th, now) {
    const d = new Date(now);
    const y = d.getFullYear();
    const wrap = th.to[0] < th.from[0];
    const mk = (yy, m, dd, end) => new Date(yy, m - 1, dd + (end ? 1 : 0)).getTime();
    const tries = wrap ? [y - 1, y] : [y];
    for (let i = 0; i < tries.length; i++) {
      const a = mk(tries[i], th.from[0], th.from[1], false);
      const b = mk(wrap ? tries[i] + 1 : tries[i], th.to[0], th.to[1], true);
      if (now >= a && now < b) return { start: a, end: b, year: tries[i] };
    }
    return null;
  }
  // Tema activo ahora (con posibilidad de forzarlo o apagarlo desde el admin).
  function activeTheme(now) {
    now = now || Date.now();
    if (THEME_OVERRIDE.off) return null;
    if (THEME_OVERRIDE.force) {
      const th = themeById(THEME_OVERRIDE.force);
      const w = themeWindow(th, now);
      return { theme: th, start: w ? w.start : now, end: w ? w.end : now + 7 * 86400000, key: th.id + '-' + (w ? w.year : new Date(now).getFullYear()), forced: !w };
    }
    for (let i = 0; i < THEMES.length; i++) {
      const w = themeWindow(THEMES[i], now);
      if (w) return { theme: THEMES[i], start: w.start, end: w.end, key: THEMES[i].id + '-' + w.year, forced: false };
    }
    return null;
  }
  function themeActive(id) {
    const a = activeTheme();
    return !!(a && a.theme.id === id);
  }
  function nextTheme(now) {
    now = now || Date.now();
    let best = null;
    THEMES.forEach((th) => {
      const d = new Date(now);
      [d.getFullYear(), d.getFullYear() + 1].forEach((yy) => {
        const a = new Date(yy, th.from[0] - 1, th.from[1]).getTime();
        if (a > now && (!best || a < best.at)) best = { theme: th, at: a };
      });
    });
    return best;
  }

  /* ---- HABILIDADES PASIVAS POR AVE ---- */
  const PERK_KINDS = [
    { k: 'coin', icon: '🪙', label: 'monedas' },
    { k: 'xp', icon: '⭐', label: 'XP' },
    { k: 'power', icon: '⚡', label: 'duración de poderes' },
    { k: 'reach', icon: '🧲', label: 'alcance al recoger' },
  ];
  const PERK_FIXED = {
    oro: 'coin', luxo: 'coin', tucan: 'coin', cheesecake: 'coin',
    rayo: 'power', fenix: 'power', dragon: 'power', tormenta: 'power', 'p-crono': 'power',
    hada: 'reach', nebula: 'xp', astro: 'xp', buho: 'xp', 'p-aurora': 'xp', zen: 'xp',
    magnet: 'reach', colibri: 'reach', halcon: 'reach',
    noel: 'coin', reno: 'reach', murcielago: 'power', calabaza: 'xp', cupido: 'xp', corazon: 'coin',
  };
  function perkHash(id) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return h;
  }
  // Pasiva del ave: nunca afecta a la física ni a las carreras online (justo para todos).
  function skinPerk(id) {
    let base = String(id || 'classic');
    const gold = /-gold$/.test(base);
    if (gold) base = base.slice(0, -5);
    if (base === 'classic') return null;
    const sk = SKINS.find((x) => x.id === base);
    if (!sk) return null;
    const kind = PERK_FIXED[base] || PERK_KINDS[perkHash(base) % PERK_KINDS.length].k;
    const price = sk.basePrice || sk.price || 0;
    let pct = price >= 1500 || sk.theme ? 10 : price >= 600 ? 7 : price >= 250 ? 5 : 3;
    if (gold) pct = Math.round(pct * 1.5);
    const bom = birdOfMonth();
    const star = !!(bom && bom.id === base);
    if (star) pct = Math.min(20, pct * 2);
    const meta = PERK_KINDS.find((p) => p.k === kind);
    return { kind: kind, pct: pct, icon: meta.icon, text: '+' + pct + '% ' + meta.label + (star ? ' ⭐' : ''), month: star };
  }

  /* ---------- v3.26: Ave del mes y ofertas del día ---------- */
  function dayKeyLocal(now) {
    const d = new Date(now || Date.now());
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function seedOf(str) {
    return perkHash(String(str));
  }
  function pickSeeded(list, seed, n) {
    const arr = list.slice();
    const out = [];
    let h = seed >>> 0;
    while (out.length < n && arr.length) {
      h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
      out.push(arr.splice(h % arr.length, 1)[0]);
    }
    return out;
  }
  function sellable(i, now) {
    if (!i || i.adminDisabled || i.theme || !(i.price > 0)) return false;
    if (isSpecial(i)) return false; // puesto a la venta, se vende solo a su precio
    if (i.week && !isUnlocked(i)) return false;
    return true;
  }
  // Ave del mes: una skin comprable que rota cada mes; su pasiva vale el doble.
  function birdOfMonth(now) {
    const d = new Date(now || Date.now());
    const pool = SKINS.filter((x) => x.id !== 'classic' && !x.golden && sellable(x) && (x.basePrice || x.price) >= 250)
      .map((x) => x.id)
      .sort();
    if (!pool.length) return null;
    const idx = (d.getFullYear() * 12 + d.getMonth()) % pool.length;
    return SKINS.find((x) => x.id === pool[idx]) || null;
  }
  // Ofertas del día: 1 ave, 1 sombrero y 1 estela con 25% menos + 1 relámpago (40%, 1 hora).
  function dailyDeals(now) {
    now = now || Date.now();
    const key = dayKeyLocal(now);
    const mk = (type, list, salt) => {
      const pool = list.filter((x) => sellable(x) && x.price >= 100 && !x.golden);
      const it = pickSeeded(pool, seedOf(key + salt), 1)[0];
      return it ? { type: type, id: it.id, name: it.name, base: it.price, pct: 25, price: Math.max(1, Math.round(it.price * 0.75)) } : null;
    };
    const deals = [mk('skin', SKINS, 's'), mk('hat', HATS, 'h'), mk('fx', EFFECTS, 'f')].filter(Boolean);
    const all = [].concat(SKINS, HATS, EFFECTS).filter((x) => sellable(x) && x.price >= 200 && !x.golden && !deals.some((d) => d.id === x.id));
    const fi = pickSeeded(all, seedOf(key + 'flash'), 1)[0];
    let flash = null;
    if (fi) {
      const type = SKINS.indexOf(fi) >= 0 ? 'skin' : HATS.indexOf(fi) >= 0 ? 'hat' : 'fx';
      const hour = 12 + (seedOf(key + 'hr') % 8);
      const d0 = new Date(now);
      const from = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate(), hour, 0, 0, 0).getTime();
      flash = { type: type, id: fi.id, name: fi.name, base: fi.price, pct: 40, price: Math.max(1, Math.round(fi.price * 0.6)), from: from, to: from + 3600000, hour: hour, active: now >= from && now < from + 3600000 };
    }
    return { key: key, deals: deals, flash: flash };
  }
  // La tienda pide el precio de cientos de artículos seguidos: las ofertas se
  // calculan una vez por tanda (se olvidan en cuanto termina la tarea actual).
  let dealBatch = null;
  function dealsOfBatch(now) {
    if (now) return { dd: dailyDeals(now), bird: birdOfMonth(now) };
    if (!dealBatch) {
      dealBatch = { dd: dailyDeals(), bird: birdOfMonth() };
      Promise.resolve().then(() => (dealBatch = null));
    }
    return dealBatch;
  }
  // Precio real hoy de un objeto (aplica oferta del día, relámpago o ave del mes).
  function dealPrice(type, item, now) {
    if (!item) return 0;
    let best = item.price;
    const { dd, bird: b } = dealsOfBatch(now);
    dd.deals.forEach((d) => {
      if (d.type === type && d.id === item.id) best = Math.min(best, Math.max(1, Math.round(item.price * (1 - d.pct / 100))));
    });
    const f = dd.flash;
    if (f && f.active && f.type === type && f.id === item.id) best = Math.min(best, Math.max(1, Math.round(item.price * (1 - f.pct / 100))));
    if (type === 'skin') {
      if (b && b.id === item.id) best = Math.min(best, Math.max(1, Math.round(item.price * 0.8)));
    }
    return best;
  }

  const HATS = [
    { id: 'hat-crown', name: 'Corona', price: 400, type: 'crown' },
    { id: 'hat-xmas', name: 'Gorro Navideño', price: 300, type: 'xmas' },
    { id: 'hat-cowboy', name: 'Sombrero Vaquero', price: 300, type: 'cowboy' },
    { id: 'hat-head', name: 'Audífonos', price: 350, type: 'headphones' },
    { id: 'hat-halo', name: 'Halo', price: 450, type: 'halo' },
    { id: 'hat-party', name: 'Sombrerito Fiesta', price: 250, type: 'party' },
    { id: 'hat-prop', name: 'Hélice', price: 500, type: 'propeller' },
    { id: 'hat-pirate', name: 'Sombrero Pirata', price: 550, type: 'piracy' },
    { id: 'hat-flower', name: 'Florcita', price: 200, type: 'flower' },
    { id: 'hat-cool', name: 'Gorro de Noche', price: 320, type: 'bonnet' },
    { id: 'hat-ears', name: 'Orejitas de Gato', price: 220, type: 'ears' },
    { id: 'hat-mushroom', name: 'Champiñón', price: 280, type: 'mushroom' },
    { id: 'hat-wizard', name: 'Gorro de Mago', price: 420, type: 'wizard' },
    { id: 'hat-star', name: 'Estrella', price: 350, type: 'star' },
    { id: 'hat-band', name: 'Cinta Deportiva', price: 150, type: 'band' },
    { id: 'hat-house', name: 'Casita', price: 500, type: 'house' },
    { id: 'hat-antenna', name: 'Antena', price: 180, type: 'antenna' },
    { id: 'hat-bow', name: 'Lazo', price: 160, type: 'bow' },
    { id: 'hat-vr', name: 'Gafas Neón 2026', price: 550, type: 'vr' },
    /* ---- DESBLOQUES SEMANALES (2 por semana): SOMBREROS ---- */
    {
      id: 'hat-tigrito',
      name: 'Orejitas Tigre',
      price: 260,
      type: 'ears',
      week: 2,
    },
    {
      id: 'hat-duende',
      name: 'Gorrito Duende',
      price: 300,
      type: 'xmas',
      week: 2,
    },
    {
      id: 'hat-fuego',
      name: 'Diadema de Fuego',
      price: 480,
      type: 'crown',
      week: 7,
    },
    {
      id: 'hat-almohada',
      name: 'Almohadita',
      price: 340,
      type: 'bonnet',
      week: 7,
    },
    {
      id: 'hat-punk',
      name: 'Cresta Punk',
      price: 320,
      type: 'antenna',
      week: 12,
    },
    {
      id: 'hat-avion',
      name: 'Avioncito',
      price: 420,
      type: 'propeller',
      week: 12,
    },
    {
      id: 'hat-girasol',
      name: 'Girasol',
      price: 280,
      type: 'flower',
      week: 16,
    },
    {
      id: 'hat-estrellita',
      name: 'Estrellita',
      price: 300,
      type: 'star',
      week: 16,
    },
    {
      id: 'hat-banda2',
      name: 'Cinta Campeón',
      price: 200,
      type: 'band',
      week: 20,
    },
    {
      id: 'hat-capitan',
      name: 'Gorra Capitán',
      price: 440,
      type: 'piracy',
      week: 20,
    },
    {
      id: 'hat-luces',
      name: 'Luces de Feria',
      price: 360,
      type: 'party',
      week: 24,
    },
    {
      id: 'hat-vaquerox',
      name: 'Rancho Élite',
      price: 380,
      type: 'cowboy',
      week: 24,
    },
    /* ---- OLEADA 2027: más sombreros (semanas 27-28) ---- */
    {
      id: 'hat-cuernos',
      name: 'Cuernos de Dragón',
      price: 500,
      type: 'crown',
      week: 27,
    },
    {
      id: 'hat-bandana',
      name: 'Bandana Pirata',
      price: 320,
      type: 'piracy',
      week: 27,
    },
    {
      id: 'hat-huevo',
      name: 'Caja Sorpresa',
      price: 300,
      type: 'party',
      week: 28,
    },
    {
      id: 'hat-pin',
      name: 'Pasador de Luz',
      price: 280,
      type: 'star',
      week: 28,
    },
    /* ---- OLEADA 2027: más sombreros (semanas 34-35) ---- */
    {
      id: 'hat-brujo',
      name: 'Sombrero de Brujo',
      price: 450,
      type: 'wizard',
      week: 34,
    },
    {
      id: 'hat-setas',
      name: 'Honguito',
      price: 420,
      type: 'mushroom',
      week: 35,
    },
    /* ---- OLEADA 2027: más sombreros (semanas 29-33) ---- */
    {
      id: 'hat-cinta',
      name: 'Cinta de Vuelo',
      price: 180,
      type: 'band',
      week: 29,
    },
    {
      id: 'hat-cometa',
      name: 'Gorro Cometa',
      price: 340,
      type: 'bonnet',
      week: 29,
    },
    {
      id: 'hat-lentes',
      name: 'Anteojos Redondos',
      price: 300,
      type: 'vr',
      week: 30,
    },
    {
      id: 'hat-tiara',
      name: 'Tiara Lunar',
      price: 450,
      type: 'crown',
      week: 30,
    },
    {
      id: 'hat-bufanda',
      name: 'Bufanda Roja',
      price: 260,
      type: 'bonnet',
      week: 31,
    },
    {
      id: 'hat-real',
      name: 'Corona Real',
      price: 550,
      type: 'crown',
      week: 31,
    },
    {
      id: 'hat-arco',
      name: 'Arco Floral',
      price: 280,
      type: 'flower',
      week: 32,
    },
    {
      id: 'hat-vela',
      name: 'Velita de Cumple',
      price: 300,
      type: 'party',
      week: 32,
    },
    {
      id: 'hat-farol',
      name: 'Farol Mágico',
      price: 360,
      type: 'star',
      week: 33,
    },
    {
      id: 'hat-yelmo',
      name: 'Yelmo Dorado',
      price: 500,
      type: 'crown',
      week: 33,
    },
    /* ---- OLEADA "VAPOR→FAUNA": más sombreros (semanas 39-46) ---- */
    {
      id: 'hat-gorra-vapor',
      name: 'Gorra Chula',
      price: 320,
      type: 'bonnet',
      week: 39,
    },
    { id: 'hat-anzuelo', name: 'Anzuelo', price: 380, type: 'star', week: 39 },
    {
      id: 'hat-coral',
      name: 'Corona de Coral',
      price: 520,
      type: 'crown',
      week: 40,
    },
    {
      id: 'hat-medusa',
      name: 'Campana de Medusa',
      price: 460,
      type: 'bonnet',
      week: 40,
    },
    { id: 'hat-dino', name: 'Colmillo', price: 400, type: 'horns', week: 41 },
    {
      id: 'hat-pluma-oro',
      name: 'Penacho Dorado',
      price: 500,
      type: 'star',
      week: 41,
    },
    {
      id: 'hat-mascara',
      name: 'Máscara Kitsune',
      price: 480,
      type: 'mask',
      week: 42,
    },
    { id: 'hat-samurai', name: 'Kabura', price: 620, type: 'helmet', week: 42 },
    { id: 'hat-nemes', name: 'Nemes', price: 540, type: 'helmet', week: 43 },
    { id: 'hat-ancla', name: 'Ancla', price: 420, type: 'antenna', week: 43 },
    { id: 'hat-ala', name: 'Alas', price: 480, type: 'ears', week: 44 },
    { id: 'hat-narval', name: 'Colmillo', price: 440, type: 'horns', week: 44 },
    { id: 'hat-sombrero-f', name: 'Faja', price: 300, type: 'band', week: 45 },
    {
      id: 'hat-antena2',
      name: 'Antena Doble',
      price: 340,
      type: 'antenna',
      week: 45,
    },
    { id: 'hat-visera', name: 'Visera', price: 560, type: 'helmet', week: 46 },
    {
      id: 'hat-turbante',
      name: 'Turbante',
      price: 600,
      type: 'wizard',
      week: 46,
    },
    /* ---- TIENDA AMPLIADA: sombreros disponibles ya ---- */
    { id: 'hat-bombin', name: 'Bombín', price: 420, type: 'helmet' },
    { id: 'hat-pluma-azul', name: 'Pluma Azul', price: 480, type: 'antenna' },
    {
      id: 'hat-corona-hielo',
      name: 'Corona de Hielo',
      price: 640,
      type: 'crown',
    },
    { id: 'hat-casco-astro', name: 'Casco Astral', price: 700, type: 'helmet' },
    {
      id: 'hat-neon-head',
      name: 'Auriculares Neón',
      price: 560,
      type: 'headphones',
    },
    /* ---- AMPLIACIÓN 3.3.3: más sombreros disponibles ya ---- */
    { id: 'hat-fedora', name: 'Fedora', price: 460, type: 'bonnet' },
    { id: 'hat-diadema', name: 'Diadema Estelar', price: 620, type: 'crown' },
    { id: 'hat-gafas-sol', name: 'Gafas de Sol', price: 540, type: 'vr' },
    { id: 'hat-corona-oro', name: 'Corona Dorada', price: 720, type: 'crown' },
    {
      id: 'hat-casco-vikingo',
      name: 'Casco Vikingo',
      price: 680,
      type: 'helmet',
    },
    /* ---- AMPLIACIÓN DE CATÁLOGO ---- */
    { id: 'hat-boina-roja', name: 'Boina Roja', price: 390, type: 'bonnet' },
    {
      id: 'hat-antenas-luz',
      name: 'Antenas de Luz',
      price: 560,
      type: 'antenna',
    },
    {
      id: 'hat-corona-coral',
      name: 'Corona Coral',
      price: 760,
      type: 'crown',
    },
  ];
  HATS.push(
    {
      id: 'hat-corona-eterna',
      name: 'Corona Eterna',
      price: 0,
      exclusive: true,
      rarity: 'legendaria',
      type: 'crown',
    },
    {
      id: 'hat-sello-estelar',
      name: 'Sello Estelar',
      price: 0,
      exclusive: true,
      rarity: 'épica',
      type: 'halo',
    },
    {
      id: 'hat-aurora',
      name: 'Aurora Boreal',
      price: 0,
      exclusive: true,
      rarity: 'legendaria',
      type: 'halo',
    },
    {
      id: 'hat-cosmico',
      name: 'Yelmo Cósmico',
      price: 0,
      exclusive: true,
      rarity: 'mítica',
      type: 'helmet',
    },
  );

  const EFFECTS = [
    { id: 'fx-none', name: 'Sin estela', price: 0, color: null },
    { id: 'fx-marip', name: 'Estela Dorada', price: 250, color: '#ffd54f' },
    { id: 'fx-flame', name: 'Estela de Fuego', price: 450, color: '#ff7043' },
    { id: 'fx-cyan', name: 'Estela Cósmica', price: 400, color: '#29b6f6' },
    { id: 'fx-rosado', name: 'Estela Rosa', price: 300, color: '#ff8fd4' },
    { id: 'fx-verde', name: 'Estela Mágica', price: 350, color: '#69f0ae' },
    {
      id: 'fx-star',
      name: 'Polvo de Estrellas',
      price: 800,
      color: '#fff9c4',
      stars: true,
    },
    { id: 'fx-vaper', name: 'Estela Oscura', price: 500, color: '#b39ddb' },
    {
      id: 'fx-galaxy',
      name: 'Estela Galaxia',
      price: 950,
      color: '#7e57c2',
      stars: true,
    },
    { id: 'fx-neon', name: 'Estela Neón', price: 650, color: '#22e4ff' },
    {
      id: 'fx-perla',
      name: 'Estela Perla',
      price: 1000,
      color: '#b2dfdb',
      stars: true,
    },
    { id: 'fx-burbuja', name: 'Burbujas', price: 750, color: '#7ff3ff' },
    { id: 'fx-laser', name: 'Láser', price: 550, color: '#eeff41' },
    {
      id: 'fx-oro',
      name: 'Estela 24k',
      price: 1200,
      color: '#c8910f',
      stars: true,
    },
    { id: 'fx-llama', name: 'Llama Viva', price: 350, color: '#ff7043' },
    {
      id: 'fx-mistico',
      name: 'Brillo Místico',
      price: 550,
      color: '#ce93d8',
      stars: true,
    },
    {
      id: 'fx-arcoiris',
      name: 'Arcoíris',
      price: 750,
      color: '#ffca28',
      rainbow: true,
    },
    /* ---- DESBLOQUES SEMANALES (2 por semana): ESTELAS ---- */
    { id: 'fx-miel', name: 'Melaza', price: 300, color: '#ffab00', week: 3 },
    {
      id: 'fx-lava',
      name: 'Lava Viva',
      price: 450,
      color: '#ff3d00',
      stars: true,
      week: 3,
    },
    {
      id: 'fx-cielo',
      name: 'Cielo Abierto',
      price: 350,
      color: '#4fc3f7',
      stars: true,
      week: 8,
    },
    { id: 'fx-nevada', name: 'Nieve', price: 400, color: '#e0f7fa', week: 8 },
    { id: 'fx-limo', name: 'Limonada', price: 350, color: '#aed581', week: 13 },
    {
      id: 'fx-manga',
      name: 'Anime',
      price: 500,
      color: '#ff80ab',
      rainbow: true,
      week: 13,
    },
    {
      id: 'fx-cristal',
      name: 'Cristal',
      price: 700,
      color: '#b2dfdb',
      stars: true,
      week: 17,
    },
    {
      id: 'fx-uv',
      name: 'Ultravioleta',
      price: 600,
      color: '#651fff',
      week: 17,
    },
    {
      id: 'fx-pixel',
      name: 'Píxel',
      price: 550,
      color: '#64ffda',
      stars: true,
      week: 21,
    },
    { id: 'fx-canela', name: 'Canela', price: 400, color: '#a1887f', week: 21 },
    {
      id: 'fx-galactico',
      name: 'Galáctico',
      price: 900,
      color: '#00e5ff',
      stars: true,
      week: 25,
    },
    {
      id: 'fx-coral',
      name: 'Coral',
      price: 500,
      color: '#ff7043',
      stars: true,
      week: 25,
    },
    /* ---- OLEADA 2027: más estelas (semanas 29-30) ---- */
    {
      id: 'fx-dragon',
      name: 'Fuego de Dragón',
      price: 850,
      color: '#ff5722',
      stars: true,
      week: 29,
    },
    {
      id: 'fx-sirena',
      name: 'Espuma de Mar',
      price: 650,
      color: '#4dd0e1',
      week: 29,
    },
    {
      id: 'fx-neonx',
      name: 'Neón Ciber',
      price: 750,
      color: '#00e676',
      stars: true,
      week: 30,
    },
    { id: 'fx-nubes', name: 'Algodón', price: 400, color: '#ffffff', week: 30 },
    /* ---- OLEADA 2027: más estelas (semanas 34-36) ---- */
    {
      id: 'fx-magma',
      name: 'Lava',
      price: 800,
      color: '#ff6d00',
      stars: true,
      week: 34,
    },
    {
      id: 'fx-cometa',
      name: 'Cola de Cometa',
      price: 700,
      color: '#69f0ae',
      stars: true,
      week: 36,
    },
    /* ---- OLEADA 2027: más estelas (semanas 31-33 y 37-38) ---- */
    {
      id: 'fx-koi',
      name: 'Escamas Koi',
      price: 650,
      color: '#ffb74d',
      stars: true,
      week: 31,
    },
    {
      id: 'fx-petalo',
      name: 'Pétalos',
      price: 500,
      color: '#f48fb1',
      week: 31,
    },
    {
      id: 'fx-sol',
      name: 'Destellos Solares',
      price: 700,
      color: '#fff176',
      stars: true,
      week: 32,
    },
    {
      id: 'fx-chispa',
      name: 'Chispas',
      price: 550,
      color: '#ffd600',
      week: 32,
    },
    {
      id: 'fx-lunar',
      name: 'Polvo Lunar',
      price: 600,
      color: '#e1bee7',
      stars: true,
      week: 33,
    },
    { id: 'fx-brisa', name: 'Brisa', price: 450, color: '#81d4fa', week: 33 },
    {
      id: 'fx-hielo',
      name: 'Estela Helada',
      price: 750,
      color: '#b3e5fc',
      stars: true,
      week: 37,
    },
    {
      id: 'fx-real',
      name: 'Estela Real',
      price: 900,
      color: '#ffca28',
      stars: true,
      week: 38,
    },
    /* ---- OLEADA "VAPOR→FAUNA": más estelas (semanas 39-46) ---- */
    {
      id: 'fx-algodoncillo',
      name: 'Pétalos',
      price: 550,
      color: '#ffab91',
      week: 39,
    },
    {
      id: 'fx-burbujas2',
      name: 'Espuma',
      price: 600,
      color: '#b2ebf2',
      week: 39,
    },
    {
      id: 'fx-cobre',
      name: 'Herrumbre',
      price: 700,
      color: '#b87333',
      week: 40,
    },
    { id: 'fx-algas', name: 'Algas', price: 550, color: '#66bb6a', week: 40 },
    {
      id: 'fx-ojo',
      name: 'Ojo de Horus',
      price: 800,
      color: '#00acc1',
      stars: true,
      week: 41,
    },
    {
      id: 'fx-bronce',
      name: 'Bronce Antiguo',
      price: 750,
      color: '#a1887f',
      week: 41,
    },
    {
      id: 'fx-pua',
      name: 'Púa',
      price: 650,
      color: '#ff6f00',
      stars: true,
      week: 42,
    },
    {
      id: 'fx-sello',
      name: 'Sello Rojo',
      price: 700,
      color: '#d32f2f',
      week: 42,
    },
    { id: 'fx-nomadas', name: 'Dunas', price: 600, color: '#ffcc80', week: 43 },
    {
      id: 'fx-teal',
      name: 'Verde Ámbar',
      price: 650,
      color: '#ffd54f',
      stars: true,
      week: 43,
    },
    { id: 'fx-ambar', name: 'Ámbar', price: 700, color: '#ffab00', week: 44 },
    {
      id: 'fx-ascuas',
      name: 'Ascuas',
      price: 750,
      color: '#ff3d00',
      stars: true,
      week: 44,
    },
    {
      id: 'fx-holograma',
      name: 'Holograma',
      price: 950,
      color: '#18ffff',
      rainbow: true,
      week: 45,
    },
    {
      id: 'fx-neon2',
      name: 'Circuito',
      price: 850,
      color: '#76ff03',
      stars: true,
      week: 45,
    },
    { id: 'fx-pluma', name: 'Pluma', price: 500, color: '#eceff1', week: 46 },
    { id: 'fx-vapor', name: 'Vapor', price: 450, color: '#cfd8dc', week: 46 },
    /* ---- TIENDA AMPLIADA: estelas disponibles ya ---- */
    { id: 'fx-turquesa', name: 'Turquesa', price: 650, color: '#1de9b6' },
    {
      id: 'fx-relampago',
      name: 'Relámpago',
      price: 850,
      color: '#fff176',
      stars: true,
    },
    {
      id: 'fx-violeta',
      name: 'Violeta Eléctrico',
      price: 800,
      color: '#d500f9',
      stars: true,
    },
    { id: 'fx-menta2', name: 'Menta Fresca', price: 550, color: '#69f0ae' },
    { id: 'fx-rubi2', name: 'Rubí', price: 750, color: '#ff1744', stars: true },
    { id: 'fx-celeste', name: 'Celeste', price: 600, color: '#40c4ff' },
    /* ---- AMPLIACIÓN 3.3.3: más estelas disponibles ya ---- */
    { id: 'fx-jade', name: 'Jade', price: 720, color: '#00e676', stars: true },
    {
      id: 'fx-oro-rosa',
      name: 'Oro Rosa',
      price: 900,
      color: '#ffb3c1',
      stars: true,
    },
    { id: 'fx-cobalto', name: 'Cobalto', price: 820, color: '#2979ff' },
    { id: 'fx-lavanda', name: 'Lavanda', price: 620, color: '#b39ddb' },
    {
      id: 'fx-tropical',
      name: 'Tropical',
      price: 780,
      color: '#ff6f00',
      rainbow: true,
    },
    {
      id: 'fx-escarcha',
      name: 'Escarcha',
      price: 880,
      color: '#b3e5fc',
      stars: true,
    },
    /* ---- AMPLIACIÓN DE CATÁLOGO ---- */
    {
      id: 'fx-magma2',
      name: 'Magma',
      price: 860,
      color: '#ff3d00',
      stars: true,
    },
    {
      id: 'fx-aurora2',
      name: 'Aurora Verde',
      price: 940,
      color: '#00e5a0',
      rainbow: true,
    },
  ];
  EFFECTS.push(
    {
      id: 'fx-prisma',
      name: 'Prisma Prémium',
      price: 0,
      exclusive: true,
      rarity: 'legendaria',
      color: '#b388ff',
      rainbow: true,
      stars: true,
    },
    {
      id: 'fx-supernova',
      name: 'Supernova',
      price: 0,
      exclusive: true,
      rarity: 'mítica',
      color: '#ffd54f',
      stars: true,
    },
    {
      id: 'fx-cuasar',
      name: 'Cuásar',
      price: 0,
      exclusive: true,
      rarity: 'legendaria',
      color: '#ffd54f',
      rainbow: true,
      stars: true,
    },
  );

  /* ---- COLECCIÓN EXCLUSIVA (v3.33) ----
   * No se venden ni salen en cajas. "origin" dice de dónde salen: un pase
   * (winter/spring/summer/autumn), un evento temático (id de THEMES) o
   * 'evento' (los reparte el equipo desde el panel: eventos, cupones, regalos). */
  SKINS.push(
    { id: 'x-aurorix', name: 'Aurorix', desc: 'Corona de hielo que nunca se derrite.', price: 0, exclusive: true, origin: 'winter', rarity: 'legendaria', body: '#9fe8ff', wing: '#3c8dff', belly: '#f3fdff', beak: '#ffd76a', cheek: '#c7f4ff', a1: '#d9fbff', a2: '#6fc4ff', crystals: true, shine: true },
    { id: 'x-lince', name: 'Lince Nevado', desc: 'Pisa la nieve sin dejar huella.', price: 0, exclusive: true, origin: 'winter', rarity: 'épica', body: '#dfe7f2', wing: '#8b9bb4', belly: '#ffffff', beak: '#3d4a60', cheek: '#ffc9d6', a1: '#e5484d', a2: '#ffffff', foxEars: true, scarf: true },
    { id: 'x-yelmo', name: 'Guardián Polar', desc: 'Capa azul y mirada de tormenta.', price: 0, exclusive: true, origin: 'winter', rarity: 'épica', body: '#4b6fae', wing: '#24407a', belly: '#e2ecff', beak: '#ffc24b', cheek: '#a9c6ff', a1: '#1b2c5c', a2: '#7fd4ff', cape: true, raptorBeak: true },
    { id: 'x-nova-hielo', name: 'Nova Boreal', desc: 'Dos lunas giran a su alrededor.', price: 0, exclusive: true, origin: 'winter', rarity: 'mítica', body: '#6a5cff', wing: '#2a1f8f', belly: '#d9d4ff', beak: '#7df3ff', cheek: '#b8a8ff', a1: '#7df3ff', a2: '#ff9cf0', orbit: true, starry: true },
    { id: 'x-copito', name: 'Copito', desc: 'El más pequeño de la ventisca.', price: 0, exclusive: true, origin: 'winter', rarity: 'rara', body: '#ffffff', wing: '#bfe3ff', belly: '#eef8ff', beak: '#ff9f43', cheek: '#ffc4d4', a1: '#2fbf71', a2: '#ffffff', scarf: true, blush: true },
    { id: 'x-florea', name: 'Florea', desc: 'Le crecen flores al volar.', price: 0, exclusive: true, origin: 'spring', rarity: 'legendaria', body: '#ff9ccf', wing: '#ff5fa2', belly: '#fff0f7', beak: '#ffc93c', cheek: '#ffd0e6', a1: '#fff3a8', a2: '#ff7ab8', petals: true, shine: true },
    { id: 'x-druida', name: 'Druida Verde', desc: 'Habla con todos los árboles.', price: 0, exclusive: true, origin: 'spring', rarity: 'épica', body: '#6fbf5b', wing: '#3a7d34', belly: '#e9f7d8', beak: '#c98a3b', cheek: '#bfe8a4', a1: '#8a5a34', a2: '#a8e06a', antlers: true, leafTail: true },
    { id: 'x-colmena', name: 'Reina Colmena', desc: 'Rayas de miel y corona propia.', price: 0, exclusive: true, origin: 'spring', rarity: 'épica', body: '#ffc531', wing: '#4a3218', belly: '#fff1c2', beak: '#4a3218', cheek: '#ffdf8a', a1: '#ffe27a', a2: '#ff8a00', tiger: true, crownTuft: true },
    { id: 'x-iris', name: 'Iris', desc: 'Siete colores en cada pluma.', price: 0, exclusive: true, origin: 'spring', rarity: 'mítica', body: '#ff8ad1', wing: '#7a5cff', belly: '#fff6fd', beak: '#ffd23f', cheek: '#ffc7ef', a1: '#ffffff', a2: '#7df3ff', rainbow: true, wingsFeather: true },
    { id: 'x-brote', name: 'Brote', desc: 'Acaba de salir de la semilla.', price: 0, exclusive: true, origin: 'spring', rarity: 'rara', body: '#b6e36a', wing: '#7cb83a', belly: '#f6ffdf', beak: '#ff9f43', cheek: '#ffd6a0', a1: '#5aa62f', a2: '#d6f79a', leafTail: true, blush: true },
    { id: 'x-solaris', name: 'Solaris', desc: 'Su cresta arde como el mediodía.', price: 0, exclusive: true, origin: 'summer', rarity: 'legendaria', body: '#ffb02e', wing: '#ff6a00', belly: '#fff2c9', beak: '#c23b00', cheek: '#ffd98a', a1: '#ff5a1f', a2: '#ffe45c', flameCrest: true, shine: true },
    { id: 'x-tiburin', name: 'Tiburín', desc: 'Aleta afilada, corazón blando.', price: 0, exclusive: true, origin: 'summer', rarity: 'épica', body: '#5f8fb8', wing: '#33597d', belly: '#f0f7fc', beak: '#2b3d50', cheek: '#a8cbe6', a1: '#33597d', a2: '#bfe0f5', finCrest: true, mermaidTail: true },
    { id: 'x-capitan', name: 'Capitán Coral', desc: 'Manda en todos los arrecifes.', price: 0, exclusive: true, origin: 'summer', rarity: 'épica', body: '#ff6f61', wing: '#c23a4b', belly: '#ffe7dc', beak: '#ffd23f', cheek: '#ffb3a7', a1: '#123a6b', a2: '#ffd23f', cape: true, starry: true },
    { id: 'x-abisal', name: 'Leviatán', desc: 'Brilla donde no llega la luz.', price: 0, exclusive: true, origin: 'summer', rarity: 'mítica', body: '#0e4a63', wing: '#0a2738', belly: '#58f0d8', beak: '#7dffea', cheek: '#2fb8b0', a1: '#58f0d8', a2: '#b6fff2', tentacles: true, circuit: true },
    { id: 'x-coco', name: 'Coquito', desc: 'Siempre de vacaciones.', price: 0, exclusive: true, origin: 'summer', rarity: 'rara', body: '#a9713f', wing: '#6f4524', belly: '#fff4e2', beak: '#ffb300', cheek: '#e0b48a', a1: '#2fbf71', a2: '#ffe27a', leafTail: true, scarf: true },
    { id: 'x-ambar', name: 'Ámbar Real', desc: 'Guarda un bosque en su interior.', price: 0, exclusive: true, origin: 'autumn', rarity: 'legendaria', body: '#e8912d', wing: '#a8481a', belly: '#ffe9bf', beak: '#5a2c10', cheek: '#ffcf8f', a1: '#ffd98a', a2: '#ff9f3f', crystals: true, crownTuft: true },
    { id: 'x-corvus', name: 'Corvus', desc: 'Ve lo que otros sueñan.', price: 0, exclusive: true, origin: 'autumn', rarity: 'épica', body: '#2f2b45', wing: '#17142a', belly: '#8f86c9', beak: '#d9b44a', cheek: '#5b5390', a1: '#6a1b3a', a2: '#d9b44a', raptorBeak: true, cape: true },
    { id: 'x-zorro-brasa', name: 'Zorro Brasa', desc: 'Su cola enciende el otoño.', price: 0, exclusive: true, origin: 'autumn', rarity: 'épica', body: '#f0692b', wing: '#8f2c12', belly: '#fff0dd', beak: '#2f1a12', cheek: '#ffb98a', a1: '#ff3d1f', a2: '#ffd23f', foxEars: true, flameCrest: true },
    { id: 'x-umbra', name: 'Umbra', desc: 'Mitad sombra, mitad estrella.', price: 0, exclusive: true, origin: 'autumn', rarity: 'mítica', body: '#1d1233', wing: '#5b2bd6', belly: '#a47dff', beak: '#ff5fd2', cheek: '#6f3fd1', a1: '#ff5fd2', a2: '#7df3ff', circuit: true, orbit: true },
    { id: 'x-bellota', name: 'Bellotín', desc: 'Colecciona hojas secas.', price: 0, exclusive: true, origin: 'autumn', rarity: 'rara', body: '#c98a4b', wing: '#7d4a22', belly: '#ffeed3', beak: '#ff8a1f', cheek: '#f0c08f', a1: '#d9582b', a2: '#f2a93b', leafTail: true, blush: true },
    { id: 'x-krampy', name: 'Rey Invernal', desc: 'Premio final de la Navidad.', price: 0, exclusive: true, origin: 'navidad', rarity: 'legendaria', body: '#c22b35', wing: '#7d1220', belly: '#fff4ec', beak: '#ffd23f', cheek: '#ff9a9a', a1: '#0f5c3a', a2: '#ffd23f', cape: true, antlers: true },
    { id: 'x-espectro', name: 'Espectro Real', desc: 'Premio final de Halloween.', price: 0, exclusive: true, origin: 'halloween', rarity: 'legendaria', body: '#cfd3ff', wing: '#7a6fd6', belly: '#ffffff', beak: '#ff8a1f', cheek: '#b9a8ff', a1: '#ffb347', a2: '#8a4bff', ghost: true, crownTuft: true },
    { id: 'x-serafin', name: 'Serafín', desc: 'Premio final de San Valentín.', price: 0, exclusive: true, origin: 'sanvalentin', rarity: 'legendaria', body: '#ffd9e6', wing: '#ff8fb5', belly: '#ffffff', beak: '#ffc93c', cheek: '#ff9fc0', a1: '#ffffff', a2: '#ff5f93', wingsFeather: true, petals: true },
    { id: 'x-carnaval', name: 'Rey Momo', desc: 'Premio final del Carnaval.', price: 0, exclusive: true, origin: 'carnaval', rarity: 'legendaria', body: '#8a3ffc', wing: '#ff2e93', belly: '#fff0a8', beak: '#2fd6a3', cheek: '#ffb3e0', a1: '#ffd23f', a2: '#2fd6a3', wingsFeather: true, crownTuft: true },
    { id: 'x-marea', name: 'Marea Alta', desc: 'Premio final de la Fiesta de Verano.', price: 0, exclusive: true, origin: 'playa', rarity: 'legendaria', body: '#1fb6d9', wing: '#0b6fa8', belly: '#eaffff', beak: '#ffb02e', cheek: '#9beaff', a1: '#ffffff', a2: '#ffe27a', finCrest: true, starry: true },
    { id: 'x-dorado-real', name: 'Emperador Solar', desc: 'Solo se entrega en eventos especiales.', price: 0, exclusive: true, origin: 'evento', rarity: 'mítica', body: '#ffd447', wing: '#d98e00', belly: '#fffbe0', beak: '#b3261e', cheek: '#ffe89a', a1: '#b3261e', a2: '#fff3a8', flameCrest: true, cape: true },
    { id: 'x-pixelin', name: 'Pixelín', desc: 'Escapó de una consola antigua.', price: 0, exclusive: true, origin: 'evento', rarity: 'épica', body: '#35e07a', wing: '#0f7a3f', belly: '#eafff1', beak: '#ffe14a', cheek: '#9ff5c0', a1: '#ffe14a', a2: '#0b3d22', circuit: true, crystals: true },
    { id: 'x-galactico', name: 'Comandante Galáctico', desc: 'Condecorado en mil torneos.', price: 0, exclusive: true, origin: 'evento', rarity: 'legendaria', body: '#3556d8', wing: '#17246b', belly: '#dfe7ff', beak: '#ff6b4a', cheek: '#9db2ff', a1: '#e8b923', a2: '#7df3ff', cape: true, orbit: true },
    { id: 'x-campeon', name: 'Campeón', desc: 'Reservado para ganadores de torneos.', price: 0, exclusive: true, origin: 'evento', rarity: 'mítica', body: '#fff3c4', wing: '#e2a400', belly: '#ffffff', beak: '#e0561b', cheek: '#ffd98a', a1: '#ffcc33', a2: '#e0561b', crownTuft: true, wingsFeather: true, shine: true },
  );
  HATS.push(
    { id: 'hx-tiara-hielo', name: 'Tiara de Escarcha', price: 0, exclusive: true, origin: 'winter', rarity: 'legendaria', type: 'tiara', c: ['#e8fbff', '#7fd4ff', '#3c8dff'] },
    { id: 'hx-kabuto', name: 'Kabuto Polar', price: 0, exclusive: true, origin: 'winter', rarity: 'épica', type: 'kabuto', c: ['#2b4a8f', '#d9b44a', '#e5484d'] },
    { id: 'hx-nube', name: 'Nube de Nieve', price: 0, exclusive: true, origin: 'winter', rarity: 'épica', type: 'cloud', c: ['#ffffff', '#cfe8ff', '#7fb8ff'] },
    { id: 'hx-laurel', name: 'Laurel Primaveral', price: 0, exclusive: true, origin: 'spring', rarity: 'épica', type: 'laurel', c: ['#5fbf4a', '#ff9ccf', '#ffd23f'] },
    { id: 'hx-corona-flores', name: 'Corona de Peonías', price: 0, exclusive: true, origin: 'spring', rarity: 'legendaria', type: 'flowers', c: ['#ff7ab8', '#fff3a8', '#6fbf5b'] },
    { id: 'hx-duende', name: 'Capucha del Bosque', price: 0, exclusive: true, origin: 'spring', rarity: 'épica', type: 'jester', c: ['#3a7d34', '#a8e06a', '#ffd23f'] },
    { id: 'hx-sol', name: 'Diadema del Sol', price: 0, exclusive: true, origin: 'summer', rarity: 'legendaria', type: 'flame', c: ['#ff6a00', '#ffd23f', '#fff6c9'] },
    { id: 'hx-tricornio', name: 'Tricornio Coral', price: 0, exclusive: true, origin: 'summer', rarity: 'épica', type: 'tricorn', c: ['#c23a4b', '#ffd23f', '#ffffff'] },
    { id: 'hx-paja', name: 'Sombrero de Playa', price: 0, exclusive: true, origin: 'summer', rarity: 'rara', type: 'sunhat', c: ['#f2d28b', '#ff6f61', '#c99a4a'] },
    { id: 'hx-chistera', name: 'Chistera de Otoño', price: 0, exclusive: true, origin: 'autumn', rarity: 'épica', type: 'topper', c: ['#4a2a1a', '#e8912d', '#ffcf8f'] },
    { id: 'hx-astas', name: 'Astas de Ámbar', price: 0, exclusive: true, origin: 'autumn', rarity: 'legendaria', type: 'antlers', c: ['#a8481a', '#ffb347', '#ffe9bf'] },
    { id: 'hx-umbra', name: 'Yelmo Umbra', price: 0, exclusive: true, origin: 'autumn', rarity: 'mítica', type: 'horned', c: ['#2a1a4a', '#ff5fd2', '#7df3ff'] },
    { id: 'hx-navidad', name: 'Corona de Muérdago', price: 0, exclusive: true, origin: 'navidad', rarity: 'legendaria', type: 'laurel', c: ['#1f7a4a', '#e5484d', '#ffd23f'] },
    { id: 'hx-calabaza', name: 'Calabaza Embrujada', price: 0, exclusive: true, origin: 'halloween', rarity: 'legendaria', type: 'pumpkin', c: ['#ff8a1f', '#6b8f1f', '#ffe14a'] },
    { id: 'hx-corazones', name: 'Tiara de Corazones', price: 0, exclusive: true, origin: 'sanvalentin', rarity: 'legendaria', type: 'tiara', c: ['#ffd23f', '#ff4f8b', '#ffffff'] },
    { id: 'hx-carnaval', name: 'Bufón del Carnaval', price: 0, exclusive: true, origin: 'carnaval', rarity: 'legendaria', type: 'jester', c: ['#8a3ffc', '#ff2e93', '#ffd23f'] },
    { id: 'hx-ola', name: 'Cresta de Ola', price: 0, exclusive: true, origin: 'playa', rarity: 'legendaria', type: 'flame', c: ['#0b6fa8', '#4fd8f5', '#ffffff'] },
    { id: 'hx-campeon', name: 'Corona del Campeón', price: 0, exclusive: true, origin: 'evento', rarity: 'mítica', type: 'tiara', c: ['#ffcc33', '#e0561b', '#fff6c9'] },
    { id: 'hx-ovni', name: 'Platillo Volante', price: 0, exclusive: true, origin: 'evento', rarity: 'épica', type: 'ufo', c: ['#9fb4c9', '#7dffea', '#3a4a66'] },
    { id: 'hx-gala', name: 'Chistera de Gala', price: 0, exclusive: true, origin: 'evento', rarity: 'legendaria', type: 'topper', c: ['#16161f', '#e8b923', '#ffffff'] },
  );
  EFFECTS.push(
    { id: 'fxx-ventisca', name: 'Ventisca', price: 0, exclusive: true, origin: 'winter', rarity: 'legendaria', kind: 'flake', color: '#dff6ff', color2: '#8fd0ff' },
    { id: 'fxx-polar', name: 'Luz Polar', price: 0, exclusive: true, origin: 'winter', rarity: 'épica', kind: 'ember', color: '#7df3c0', color2: '#7d8bff' },
    { id: 'fxx-cristal', name: 'Esquirlas', price: 0, exclusive: true, origin: 'winter', rarity: 'épica', kind: 'shard', color: '#bfeaff', color2: '#ffffff' },
    { id: 'fxx-petalos', name: 'Lluvia de Pétalos', price: 0, exclusive: true, origin: 'spring', rarity: 'legendaria', kind: 'petal', color: '#ff9ccf', color2: '#ffd6ec' },
    { id: 'fxx-hojas', name: 'Brisa Verde', price: 0, exclusive: true, origin: 'spring', rarity: 'épica', kind: 'leaf', color: '#8fd957', color2: '#d6f79a' },
    { id: 'fxx-melodia', name: 'Melodía', price: 0, exclusive: true, origin: 'spring', rarity: 'épica', kind: 'note', color: '#ff7ab8', color2: '#7a5cff' },
    { id: 'fxx-llamarada', name: 'Llamarada Solar', price: 0, exclusive: true, origin: 'summer', rarity: 'legendaria', kind: 'ember', color: '#ff6a00', color2: '#ffe45c' },
    { id: 'fxx-espuma', name: 'Espuma de Mar', price: 0, exclusive: true, origin: 'summer', rarity: 'épica', kind: 'bubble', color: '#7fe9ff', color2: '#ffffff' },
    { id: 'fxx-tesoro', name: 'Botín Pirata', price: 0, exclusive: true, origin: 'summer', rarity: 'épica', kind: 'coin', color: '#ffd23f', color2: '#fff3a8' },
    { id: 'fxx-hojarasca', name: 'Hojarasca', price: 0, exclusive: true, origin: 'autumn', rarity: 'legendaria', kind: 'leaf', color: '#e8912d', color2: '#c23a1f' },
    { id: 'fxx-plumas', name: 'Plumas Negras', price: 0, exclusive: true, origin: 'autumn', rarity: 'épica', kind: 'plume', color: '#4a3f78', color2: '#d9b44a' },
    { id: 'fxx-rayo', name: 'Rayo Umbra', price: 0, exclusive: true, origin: 'autumn', rarity: 'mítica', kind: 'bolt', color: '#ff5fd2', color2: '#7df3ff' },
    { id: 'fxx-regalos', name: 'Estrellas de Navidad', price: 0, exclusive: true, origin: 'navidad', rarity: 'legendaria', kind: 'star5', color: '#ffd23f', color2: '#e5484d' },
    { id: 'fxx-fuegofatuo', name: 'Fuego Fatuo', price: 0, exclusive: true, origin: 'halloween', rarity: 'legendaria', kind: 'ember', color: '#8a4bff', color2: '#7dff9a' },
    { id: 'fxx-amor', name: 'Lluvia de Corazones', price: 0, exclusive: true, origin: 'sanvalentin', rarity: 'legendaria', kind: 'heart', color: '#ff4f8b', color2: '#ffc0d6' },
    { id: 'fxx-confeti', name: 'Confeti', price: 0, exclusive: true, origin: 'carnaval', rarity: 'legendaria', kind: 'confetti', color: '#ff2e93', color2: '#2fd6a3' },
    { id: 'fxx-tropico', name: 'Olas y Estrellas', price: 0, exclusive: true, origin: 'playa', rarity: 'legendaria', kind: 'star5', color: '#4fd8f5', color2: '#ffe27a' },
    { id: 'fxx-campeon', name: 'Estela del Campeón', price: 0, exclusive: true, origin: 'evento', rarity: 'mítica', kind: 'star5', color: '#ffcc33', color2: '#ffffff' },
    { id: 'fxx-codigo', name: 'Lluvia Digital', price: 0, exclusive: true, origin: 'evento', rarity: 'épica', kind: 'shard', color: '#35e07a', color2: '#b6ffcf' },
  );

  /* ---- EXCLUSIVOS RESERVADOS ----
   * origin 'admin': no salen en ningún pase, evento, caja, huevo, oferta ni en
   * el álbum. El jugador solo los ve si el panel los entrega como premio o los
   * pone a la venta en la tienda. */
  SKINS.push(
    { id: 'vip-dragon-jade', name: 'Dragón de Jade', desc: 'Sus alas despiertan a los volcanes.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#2fae7a', wing: '#14634a', belly: '#d9ffe6', beak: '#ffb347', cheek: '#9ff0c4', a1: '#1f8f5f', a2: '#ffe27a', dragonWings: true, horns: true },
    { id: 'vip-dragon-carmesi', name: 'Dragón Carmesí', desc: 'Calienta el cielo por donde pasa.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#d8342f', wing: '#7d1016', belly: '#ffe0b8', beak: '#2b1a1a', cheek: '#ff9a86', a1: '#8f1419', a2: '#ffb02e', dragonWings: true, flameCrest: true },
    { id: 'vip-dragon-polar', name: 'Dragón Polar', desc: 'Respira escarcha en lugar de fuego.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#a9e4ff', wing: '#3f86c9', belly: '#f6fdff', beak: '#27436b', cheek: '#d3f3ff', a1: '#5fb4ee', a2: '#ffffff', dragonWings: true, crystals: true },
    { id: 'vip-monarca', name: 'Monarca', desc: 'Sus alas son un vitral.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#3a2a3f', wing: '#1f1626', belly: '#ffd9a0', beak: '#ff8a1f', cheek: '#b07aa0', a1: '#ff8a1f', a2: '#ffe27a', butterflyWings: true, antennae: true },
    { id: 'vip-morfo', name: 'Morfo Azul', desc: 'Un destello azul entre las hojas.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#2b4fd8', wing: '#142a7a', belly: '#dbe6ff', beak: '#ffd23f', cheek: '#9db2ff', a1: '#2fb8ff', a2: '#bff3ff', butterflyWings: true, spots: true },
    { id: 'vip-hada-lila', name: 'Hada Lila', desc: 'Deja un deseo en cada nube.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#d9a7ff', wing: '#9a5cf0', belly: '#fbf0ff', beak: '#ffc93c', cheek: '#ffc0ea', a1: '#f3c9ff', a2: '#ffffff', butterflyWings: true, halo: true },
    { id: 'vip-pavo-real', name: 'Pavo Real Imperial', desc: 'Abre la cola y se para el viento.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#1568b3', wing: '#0b3f7a', belly: '#7fe3c8', beak: '#ffc93c', cheek: '#6fb6ff', a1: '#17a98a', a2: '#ffd23f', peacockTail: true, crownTuft: true },
    { id: 'vip-pavo-blanco', name: 'Pavo Real Blanco', desc: 'Elegancia pura, sin una mancha.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#f7f4ff', wing: '#cfc8ea', belly: '#ffffff', beak: '#e8b04a', cheek: '#ffd6e4', a1: '#e6defa', a2: '#b79cff', peacockTail: true },
    { id: 'vip-cometa', name: 'Cometa Errante', desc: 'Pasa una vez cada cien años.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#3a3f8f', wing: '#1b1e57', belly: '#dfe3ff', beak: '#ffb347', cheek: '#8f97ff', a1: '#7df3ff', a2: '#fff3a8', cometTail: true, starry: true },
    { id: 'vip-bolido', name: 'Bólido', desc: 'Cruza el cielo antes de que lo veas.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#ff5a3c', wing: '#a31f16', belly: '#ffe7c9', beak: '#3b2a26', cheek: '#ffb09c', a1: '#ff8a1f', a2: '#ffe45c', cometTail: true, shades: true },
    { id: 'vip-unicornio', name: 'Unipío', desc: 'Mitad ave, mitad leyenda.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#fff3fb', wing: '#ffb3de', belly: '#ffffff', beak: '#ff9f43', cheek: '#ffc4e4', a1: '#ff8ad1', a2: '#a98bff', unicorn: true, petals: true },
    { id: 'vip-pegaso', name: 'Pegaso Plateado', desc: 'Galopa sobre las nubes.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#dfe6f2', wing: '#a7b6cf', belly: '#ffffff', beak: '#f0a83c', cheek: '#ffd3de', a1: '#ffd76a', a2: '#7fb8ff', unicorn: true, wingsFeather: true },
    { id: 'vip-angel', name: 'Arcángel', desc: 'Vuela sin hacer ruido.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#fff8e6', wing: '#ffd98a', belly: '#ffffff', beak: '#f59b2d', cheek: '#ffd6b8', a1: '#ffd23f', a2: '#fff6c9', halo: true, wingsFeather: true },
    { id: 'vip-caido', name: 'Ángel Caído', desc: 'Perdió la luz, no el orgullo.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#2c2735', wing: '#14111c', belly: '#8d7fb0', beak: '#c9304a', cheek: '#6a5480', a1: '#c9304a', a2: '#8a7bd6', halo: true, cape: true },
    { id: 'vip-conejo-luna', name: 'Conejo Lunar', desc: 'Salta de cráter en cráter.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#f1eefb', wing: '#b9b0dc', belly: '#ffffff', beak: '#ff9fb8', cheek: '#ffcade', a1: '#ffb8d2', a2: '#cfc4ff', bunnyEars: true, scarf: true },
    { id: 'vip-conejo-choco', name: 'Conejo de Chocolate', desc: 'Dulce por fuera, veloz por dentro.', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', body: '#8a5533', wing: '#57311a', belly: '#f4dcc0', beak: '#ffb300', cheek: '#d99a73', a1: '#ffb8c8', a2: '#ffe7cf', bunnyEars: true, blush: true },
    { id: 'vip-agente', name: 'Agente Pío', desc: 'Nadie sabe cuál es su misión.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#23262f', wing: '#101219', belly: '#f5f5f5', beak: '#f2a33a', cheek: '#5b6070', a1: '#c9304a', a2: '#ffffff', shades: true, necktie: true },
    { id: 'vip-surfista', name: 'Surfista', desc: 'Siempre encuentra la ola perfecta.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#ffc44d', wing: '#f08a24', belly: '#fff6dd', beak: '#e0561b', cheek: '#ffb98a', a1: '#12b5c9', a2: '#ff6f91', shades: true, mohawk: true },
    { id: 'vip-mafioso', name: 'Don Pío', desc: 'Una oferta que no podrás rechazar.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#5a4a42', wing: '#352a25', belly: '#efe4d6', beak: '#e8a33a', cheek: '#a08474', a1: '#8f1d2c', a2: '#e8c35a', mustache: true, necktie: true },
    { id: 'vip-bigotes', name: 'Don Bigotes', desc: 'El más distinguido del nido.', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', body: '#7fa3c7', wing: '#4f7399', belly: '#f4f8fc', beak: '#f5a623', cheek: '#ffc4b0', a1: '#5a3a22', a2: '#b8864f', mustache: true, blush: true },
    { id: 'vip-centinela', name: 'Centinela X', desc: 'Escanea el cielo sin parpadear.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#8b97a8', wing: '#55617a', belly: '#d7dee8', beak: '#ff5a5a', cheek: '#aeb9c8', a1: '#00e5ff', a2: '#ff3d6e', visor: true, armor: true },
    { id: 'vip-mecha', name: 'Mecha Pío', desc: 'Piloto automático: desactivado.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#e9edf4', wing: '#2f56c9', belly: '#f7c52d', beak: '#e5383b', cheek: '#b9c6df', a1: '#ffcf33', a2: '#00d9ff', visor: true, jetpack: true },
    { id: 'vip-cobalto', name: 'Dron Cobalto', desc: 'Fabricado para no fallar.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#2d6cdf', wing: '#173a86', belly: '#c9ddff', beak: '#ffb02e', cheek: '#86aef5', a1: '#7df3ff', a2: '#ffffff', visor: true, circuit: true },
    { id: 'vip-propulsor', name: 'Propulsor', desc: 'Despegue en tres, dos, uno.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#ff9233', wing: '#b9500f', belly: '#fff0d9', beak: '#41464f', cheek: '#ffc592', a1: '#c7d0dc', a2: '#ff5a1f', jetpack: true, scarf: true },
    { id: 'vip-caballero', name: 'Caballero Real', desc: 'Juró proteger el nido.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#b9c3d3', wing: '#6f7c92', belly: '#eef2f8', beak: '#e9a63a', cheek: '#dfe5ee', a1: '#d9b23c', a2: '#a3142c', armor: true, cape: true },
    { id: 'vip-templario', name: 'Templario Oscuro', desc: 'Su armadura absorbe la luz.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#312a44', wing: '#181226', belly: '#8b7ab8', beak: '#c98bff', cheek: '#5d4c86', a1: '#6b3fd1', a2: '#d9b8ff', armor: true, horns: true },
    { id: 'vip-rockero', name: 'Rockero', desc: 'Sube el volumen del cielo.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#34313d', wing: '#1a1820', belly: '#ffd6e8', beak: '#ffd23f', cheek: '#ff7ab8', a1: '#ff2e93', a2: '#7df3ff', mohawk: true, shades: true },
    { id: 'vip-punk-verde', name: 'Punk Tóxico', desc: 'No sigue ninguna bandada.', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', body: '#b8e04a', wing: '#6f9a1c', belly: '#fbffe0', beak: '#ff6a3c', cheek: '#e2f09a', a1: '#7a2fd6', a2: '#39e07a', mohawk: true, spots: true },
    { id: 'vip-guepardo', name: 'Guepardo Alado', desc: 'Cero a cien en un aleteo.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#f5b942', wing: '#c9811c', belly: '#fff4da', beak: '#3a2a1a', cheek: '#ffd79a', a1: '#5a3513', a2: '#ffe9b0', spots: true, foxEars: true },
    { id: 'vip-dalmata', name: 'Dálmata', desc: 'Cada mancha cuenta una historia.', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', body: '#ffffff', wing: '#d6d9e2', belly: '#ffffff', beak: '#ffb02e', cheek: '#ffc9c9', a1: '#23262f', a2: '#e5383b', spots: true, scarf: true },
    { id: 'vip-abejorro', name: 'Abejorro Real', desc: 'Zumba más fuerte que el viento.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#ffcf33', wing: '#2d2418', belly: '#fff5cc', beak: '#2d2418', cheek: '#ffe08a', a1: '#cfeeff', a2: '#ffffff', butterflyWings: true, tiger: true, antennae: true },
    { id: 'vip-luciernaga', name: 'Luciérnaga', desc: 'Enciende la noche ella sola.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#3d4a2a', wing: '#1f2a16', belly: '#e6ff5c', beak: '#ffb347', cheek: '#9db86a', a1: '#c8ff3d', a2: '#fff9a8', antennae: true, starry: true },
    { id: 'vip-medusa-real', name: 'Medusa Real', desc: 'Baila con las corrientes profundas.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#ff9fe5', wing: '#a24fd6', belly: '#ffe9fb', beak: '#ffd76a', cheek: '#ffc8f2', a1: '#ffd7f7', a2: '#7df3ff', tentacles: true, halo: true },
    { id: 'vip-kraken-dorado', name: 'Kraken Dorado', desc: 'Guarda el tesoro del abismo.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#d9a22e', wing: '#8a5a10', belly: '#fff1c0', beak: '#2a1a3a', cheek: '#f5d48a', a1: '#5b2bd6', a2: '#7df3ff', tentacles: true, crownTuft: true },
    { id: 'vip-faraon', name: 'Faraón Solar', desc: 'Reina desde lo alto de las pirámides.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#e9bb3c', wing: '#1d4fa3', belly: '#fff3cf', beak: '#1d4fa3', cheek: '#ffe09a', a1: '#1d4fa3', a2: '#f5d76e', armor: true, crownTuft: true },
    { id: 'vip-samurai', name: 'Samurái del Alba', desc: 'Un solo aleteo, un solo corte.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#c9303a', wing: '#5a0f1c', belly: '#fff0e2', beak: '#f2c14e', cheek: '#ff9c94', a1: '#2a2a3a', a2: '#f2c14e', armor: true, mohawk: true },
    { id: 'vip-fantasma-rosa', name: 'Fantasma Rosa', desc: 'Atraviesa paredes y corazones.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', body: '#ffc1dd', wing: '#e07fb0', belly: '#fff3f9', beak: '#ff8a1f', cheek: '#ffd9ea', a1: '#ffffff', a2: '#ff5f93', ghost: true, bunnyEars: true },
    { id: 'vip-galaxia', name: 'Galaxia Viva', desc: 'Lleva un universo bajo las plumas.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#241a5e', wing: '#5a2fc2', belly: '#c9b8ff', beak: '#ffb3f0', cheek: '#7f63e0', a1: '#ff8ae0', a2: '#8ff0ff', orbit: true, cometTail: true, starry: true },
    { id: 'vip-selva', name: 'Guardián de la Selva', desc: 'La selva entera vuela con él.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', body: '#2f8f4e', wing: '#17542b', belly: '#e5f7c2', beak: '#ffb02e', cheek: '#9fdc8a', a1: '#5cc24a', a2: '#ffd23f', peacockTail: true, antlers: true },
    { id: 'vip-trueno', name: 'Ave del Trueno', desc: 'Su vuelo suena antes de llegar.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', body: '#2b3c6e', wing: '#15203f', belly: '#e2ebff', beak: '#ffd23f', cheek: '#7f95d6', a1: '#ffd23f', a2: '#9fd0ff', dragonWings: true, raptorBeak: true, circuit: true },
  );
  HATS.push(
    { id: 'hvip-chef', name: 'Gorro de Chef', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', type: 'chef', c: ['#ffffff', '#e5383b', '#f0e6d8'] },
    { id: 'hvip-chef-oro', name: 'Chef Estrella', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'chef', c: ['#fff1c2', '#1f2430', '#ffd23f'] },
    { id: 'hvip-birrete', name: 'Birrete', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', type: 'graduate', c: ['#20242f', '#ffcf33', '#3a4152'] },
    { id: 'hvip-birrete-real', name: 'Birrete de Honor', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'graduate', c: ['#6b1430', '#ffe08a', '#8f2145'] },
    { id: 'hvip-astronauta', name: 'Casco Espacial', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'astro', c: ['#f2f5fa', '#3aa0ff', '#ff7a2f'] },
    { id: 'hvip-cosmonauta', name: 'Casco Marciano', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'astro', c: ['#ff7a4a', '#2b1b3d', '#ffd23f'] },
    { id: 'hvip-amatista', name: 'Corona de Amatista', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'crystal', c: ['#9a5cff', '#d9b8ff', '#ffd76a'] },
    { id: 'hvip-rubi', name: 'Corona de Rubí', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', type: 'crystal', c: ['#ff2e55', '#ffb3c0', '#ffe08a'] },
    { id: 'hvip-esmeralda', name: 'Corona de Esmeralda', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'crystal', c: ['#17b978', '#a8f5d2', '#fff0b3'] },
    { id: 'hvip-pastel', name: 'Pastel de Fiesta', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'cake', c: ['#ffb3d6', '#fff6ee', '#ff5a8a'] },
    { id: 'hvip-pastel-choco', name: 'Pastel de Chocolate', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', type: 'cake', c: ['#6b3d22', '#ffe3c2', '#e5383b'] },
    { id: 'hvip-saturno', name: 'Saturno', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'planet', c: ['#f0b25a', '#c98bff', '#fff0cf'] },
    { id: 'hvip-neptuno', name: 'Neptuno', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'planet', c: ['#3f7bff', '#7df3ff', '#dff6ff'] },
    { id: 'hvip-dragon-rojo', name: 'Cabeza de Dragón', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', type: 'dragon', c: ['#d8342f', '#ffd23f', '#fff3d6'] },
    { id: 'hvip-dragon-verde', name: 'Dragón Ancestral', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'dragon', c: ['#2fa866', '#ffb02e', '#f4ffe0'] },
    { id: 'hvip-charro', name: 'Sombrero de Charro', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'sombrero', c: ['#2a2430', '#ffcf33', '#e5383b'] },
    { id: 'hvip-fiesta', name: 'Sombrero de Fiesta', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'sombrero', c: ['#f2c25a', '#17b0a0', '#ff4f8b'] },
    { id: 'hvip-espartano', name: 'Yelmo Espartano', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'spartan', c: ['#c98a2e', '#d0222f', '#ffe08a'] },
    { id: 'hvip-legionario', name: 'Yelmo de Plata', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'spartan', c: ['#b8c4d6', '#2f56c9', '#ffffff'] },
    { id: 'hvip-cohete', name: 'Cohete', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'rocket', c: ['#f4f6fb', '#e5383b', '#6fd0ff'] },
    { id: 'hvip-misil', name: 'Cohete Nocturno', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', type: 'rocket', c: ['#3a4060', '#ffb02e', '#7df3ff'] },
    { id: 'hvip-dona', name: 'Dona Glaseada', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', type: 'donut', c: ['#d99a55', '#ff7ab8', '#fff3a8'] },
    { id: 'hvip-dona-choco', name: 'Dona de Cacao', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', type: 'donut', c: ['#c98a4b', '#5a2f1a', '#8ff0d0'] },
    { id: 'hvip-castillo', name: 'Castillo', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'castle', c: ['#c3c8d6', '#e5383b', '#5b6478'] },
    { id: 'hvip-castillo-arena', name: 'Castillo de Arena', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'castle', c: ['#f0cf8a', '#2fb8d0', '#b98a45'] },
    { id: 'hvip-mariposa', name: 'Mariposa Azul', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'butterfly', c: ['#3a8bff', '#bfe6ff', '#20242f'] },
    { id: 'hvip-mariposa-fuego', name: 'Mariposa de Fuego', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'butterfly', c: ['#ff6a1f', '#ffe45c', '#3a1a10'] },
    { id: 'hvip-tele', name: 'Tele Retro', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', type: 'tv', c: ['#e8803a', '#7df3c0', '#3a2a20'] },
    { id: 'hvip-arcade', name: 'Pantalla Arcade', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', type: 'tv', c: ['#5b2bd6', '#ff5fd2', '#17142a'] },
    { id: 'hvip-alas-reales', name: 'Tiara Obsidiana', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', type: 'tiara', c: ['#2a2438', '#ff3d6e', '#b9a8e6'] },
  );
  EFFECTS.push(
    { id: 'fvip-treboles', name: 'Lluvia de Tréboles', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'clover', color: '#3fc25a', color2: '#c6f58a' },
    { id: 'fvip-trebol-oro', name: 'Trébol Dorado', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'clover', color: '#ffcc33', color2: '#fff3a8' },
    { id: 'fvip-diamantes', name: 'Diamantes', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'gem', color: '#7fe3ff', color2: '#ffffff' },
    { id: 'fvip-rubies', name: 'Rubíes', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'gem', color: '#ff3355', color2: '#ffb3c0' },
    { id: 'fvip-esmeraldas', name: 'Esmeraldas', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'gem', color: '#22c77e', color2: '#b6ffd9' },
    { id: 'fvip-lunas', name: 'Lunas Crecientes', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'moon', color: '#fff0a8', color2: '#b9a8ff' },
    { id: 'fvip-luna-sangre', name: 'Luna de Sangre', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'moon', color: '#d8202f', color2: '#ff9a6a' },
    { id: 'fvip-mariposas', name: 'Mariposas', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'butterfly', color: '#ff8ad1', color2: '#8a9bff' },
    { id: 'fvip-mariposas-oro', name: 'Mariposas Doradas', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', kind: 'butterfly', color: '#ffc933', color2: '#fff6c9', stars: true },
    { id: 'fvip-huellas', name: 'Huellitas', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', kind: 'paw', color: '#8a5a3a', color2: '#f0c9a0' },
    { id: 'fvip-huellas-neon', name: 'Huellas Neón', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'paw', color: '#39ffb0', color2: '#ff4fd8' },
    { id: 'fvip-peces', name: 'Banco de Peces', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'fish', color: '#ff8a3c', color2: '#ffe08a' },
    { id: 'fvip-peces-koi', name: 'Peces Koi', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'fish', color: '#ff4a3c', color2: '#ffffff' },
    { id: 'fvip-aros', name: 'Aros de Energía', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'ring', color: '#4fd8ff', color2: '#d0f6ff' },
    { id: 'fvip-aros-fuego', name: 'Aros de Fuego', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'ring', color: '#ff6a1f', color2: '#ffe45c' },
    { id: 'fvip-llamas', name: 'Llamas Azules', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'flame', color: '#3a8bff', color2: '#b8ecff' },
    { id: 'fvip-llamas-verdes', name: 'Fuego Esmeralda', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'flame', color: '#2fd67a', color2: '#e0ffb0' },
    { id: 'fvip-infierno', name: 'Infierno', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', kind: 'flame', color: '#ff2e1f', color2: '#ffcc33', stars: true },
    { id: 'fvip-pixeles', name: 'Píxeles', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', kind: 'pixel', color: '#4f7bff', color2: '#7dffb0' },
    { id: 'fvip-pixeles-retro', name: 'Píxeles Retro', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'pixel', color: '#ff4f8b', color2: '#ffd23f' },
    { id: 'fvip-calaveras', name: 'Calaveras', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'skull', color: '#ffffff', color2: '#b8a8e0' },
    { id: 'fvip-calaveras-toxicas', name: 'Calaveras Tóxicas', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'skull', color: '#b6ff3d', color2: '#5fbf1f' },
    { id: 'fvip-flechas', name: 'Turbo Flechas', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', kind: 'arrow', color: '#ffb02e', color2: '#ff5a1f' },
    { id: 'fvip-flechas-neon', name: 'Flechas Neón', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'arrow', color: '#00e5ff', color2: '#ff3df0' },
    { id: 'fvip-espirales', name: 'Espirales', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', kind: 'spiral', color: '#b07aff', color2: '#ffb3f0' },
    { id: 'fvip-hipnosis', name: 'Hipnosis', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'spiral', color: '#ff2e93', color2: '#7df3ff' },
    { id: 'fvip-cerezos', name: 'Cerezos en Flor', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'petal', color: '#ffb7d5', color2: '#ffffff' },
    { id: 'fvip-sinfonia', name: 'Sinfonía Dorada', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', kind: 'note', color: '#ffd23f', color2: '#ffffff' },
    { id: 'fvip-tormenta', name: 'Tormenta Eléctrica', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', kind: 'bolt', color: '#fff04a', color2: '#7fb8ff', stars: true },
    { id: 'fvip-realeza', name: 'Polvo Real', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', kind: 'star5', color: '#c98bff', color2: '#ffe08a', stars: true },
  );

  const MAPS = [
    {
      id: 'day',
      name: 'Día Soleado',
      icon: '🌞',
      price: 0,
      minScore: 0,
      unlock: null,
      sky: ['#6ec6ff', '#d4f2ff'],
      ground: '#7cba55',
      hill1: '#8fce63',
      hill2: '#a9dc87',
      cloud: '#ffffff',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#5fae43',
      pipeRim: '#3e8e2f',
      accent: '#ffd54f',
    },
    {
      id: 'sunset',
      name: 'Atardecer',
      icon: '🌇',
      price: 350,
      minScore: 10,
      unlock: 'coins',
      sky: ['#ff9a8b', '#ff6a88'],
      ground: '#a4686f',
      hill1: '#b57a80',
      hill2: '#c98f94',
      cloud: '#ffe3d6',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#9c5f6a',
      pipeRim: '#80434e',
      accent: '#ffd166',
    },
    {
      id: 'night',
      name: 'Noche Estrellada',
      icon: '🌙',
      price: 500,
      minScore: 25,
      unlock: 'coins',
      sky: ['#1a2254', '#35407a'],
      ground: '#2c4a63',
      hill1: '#365b6e',
      hill2: '#43727f',
      cloud: '#5b6a94',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#3d7ea8',
      pipeRim: '#2c5f85',
      accent: '#ffe066',
    },
    {
      id: 'space',
      name: 'Espacio Profundo',
      icon: '🚀',
      price: 900,
      minScore: 45,
      unlock: 'coins',
      sky: ['#050816', '#141242'],
      ground: '#2a2c5a',
      hill1: '#34376b',
      hill2: '#40427d',
      cloud: '#20224a',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#5e3f9e',
      pipeRim: '#472f80',
      accent: '#7ee0ff',
    },
    {
      id: 'neon',
      name: 'Sintetizador',
      icon: '🎧',
      price: 700,
      minScore: 30,
      unlock: 'coins',
      sky: ['#16003d', '#3a0ca3'],
      ground: '#12065c',
      hill1: '#1d0f6e',
      hill2: '#281482',
      cloud: '#2a0f77',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#ff5f9e',
      pipeRim: '#c22e8a',
      accent: '#22e4ff',
    },
    {
      id: 'water',
      name: 'Fondo del Mar',
      icon: '🐠',
      price: 600,
      minScore: 20,
      unlock: 'coins',
      sky: ['#7fd8df', '#0f8f9c'],
      ground: '#2f9e78',
      hill1: '#3dab8a',
      hill2: '#4bb79a',
      cloud: '#bff4ee',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#2e8f7a',
      pipeRim: '#1d6f5f',
      accent: '#ffe066',
    },
    {
      id: 'forest',
      name: 'Bosque Encantado',
      icon: '🌲',
      price: 400,
      minScore: 15,
      unlock: 'coins',
      sky: ['#a5d662', '#e6f5c8'],
      ground: '#5f8b3a',
      hill1: '#6f9d49',
      hill2: '#80ae5b',
      cloud: '#f2fae0',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#4d7c33',
      pipeRim: '#3a611f',
      accent: '#ffd54f',
    },
    {
      id: 'tundra',
      name: 'Tundra Blanca',
      icon: '❄️',
      price: 500,
      minScore: 22,
      unlock: 'coins',
      sky: ['#cfe3f2', '#eef7fd'],
      ground: '#dbe7ee',
      hill1: '#cfdfe9',
      hill2: '#e3ebf1',
      cloud: '#ffffff',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#a8c4dc',
      pipeRim: '#7fa4c4',
      accent: '#7bd8f6',
    },
    {
      id: 'candy',
      name: 'Tierra de Dulces',
      icon: '🍭',
      price: 450,
      minScore: 18,
      unlock: 'coins',
      sky: ['#ffd6e8', '#ffe9f5'],
      ground: '#f4a7c8',
      hill1: '#ffb9d5',
      hill2: '#ffcfe3',
      cloud: '#ffffff',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#ff9ec3',
      pipeRim: '#e0679c',
      accent: '#ffffff',
    },
    {
      id: 'volcano',
      name: 'Volcán',
      icon: '🌋',
      price: 750,
      minScore: 35,
      unlock: 'coins',
      sky: ['#2d1b1b', '#6b2d28'],
      ground: '#5d4037',
      hill1: '#6d4c41',
      hill2: '#795548',
      cloud: 'rgba(255,255,255,0.6)',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#8d5a45',
      pipeRim: '#6b3f2e',
      accent: '#ffab40',
    },
    {
      id: 'primavera',
      name: 'Cerezos',
      icon: '🌸',
      price: 550,
      minScore: 26,
      unlock: 'coins',
      sky: ['#ffd6ef', '#fff0f7'],
      ground: '#f2a7c4',
      hill1: '#f7bcd4',
      hill2: '#fbcfdf',
      cloud: '#ffffff',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#e88fb3',
      pipeRim: '#c05a8f',
      accent: '#ff80ab',
    },
    {
      id: 'desierto',
      name: 'Desierto',
      icon: '🏜️',
      price: 600,
      minScore: 28,
      unlock: 'coins',
      sky: ['#ffd180', '#ffe8c0'],
      ground: '#e0b57c',
      hill1: '#eac189',
      hill2: '#f0cf9d',
      cloud: '#fff3e0',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#c88e4f',
      pipeRim: '#a86f34',
      accent: '#ffcd70',
    },
    {
      id: 'cyber',
      name: 'Cyberpunk',
      icon: '🌃',
      price: 1100,
      minScore: 60,
      unlock: 'coins',
      sky: ['#0b0531', '#2a1a6e'],
      ground: '#140a45',
      hill1: '#1d1058',
      hill2: '#281a70',
      cloud: '#2a0f77',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#00e5ff',
      pipeRim: '#0091b3',
      accent: '#ff2ec4',
    },
    {
      id: 'arcade',
      name: 'Retro Arcade',
      icon: '🕹️',
      price: 900,
      minScore: 50,
      unlock: 'coins',
      sky: ['#12002b', '#3d0a91'],
      ground: '#1d0f6e',
      hill1: '#28127f',
      hill2: '#331896',
      cloud: '#2a0f77',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#ff2e88',
      pipeRim: '#b3145e',
      accent: '#00e5ff',
    },
    {
      id: 'volt',
      name: 'Alta Tensión',
      icon: '⚡',
      price: 800,
      minScore: 42,
      unlock: 'coins',
      sky: ['#0b1d3a', '#1e3a8a'],
      ground: '#143a66',
      hill1: '#1d4a78',
      hill2: '#255a8a',
      cloud: '#3b6ea8',
      stars: false,
      bubbles: false,
      grid: true,
      pipe: '#39ff14',
      pipeRim: '#00b8a9',
      accent: '#ffe600',
    },
    /* ---- DESBLOQUES SEMANALES (2 por semana): MAPAS ---- */
    {
      id: 'nevadoM',
      name: 'Noche Polar',
      icon: '❄️',
      price: 700,
      minScore: 38,
      unlock: 'coins',
      sky: ['#0e2a47', '#1b3f6e'],
      ground: '#2e5d86',
      hill1: '#3a6f9c',
      hill2: '#4880ad',
      cloud: '#3b6ea8',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#3d7ea8',
      pipeRim: '#2c5f85',
      accent: '#7bd8f6',
      week: 5,
    },
    {
      id: 'selva',
      name: 'Selva Tropical',
      icon: '🌴',
      price: 650,
      minScore: 34,
      unlock: 'coins',
      sky: ['#0e7a4b', '#2ecc71'],
      ground: '#2f6e4e',
      hill1: '#3d7e5f',
      hill2: '#4b8f6f',
      cloud: '#e0f7e9',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#2e8f5e',
      pipeRim: '#1d6f45',
      accent: '#ffd54f',
      week: 5,
    },
    {
      id: 'playa',
      name: 'Playa',
      icon: '🏖️',
      price: 600,
      minScore: 30,
      unlock: 'coins',
      sky: ['#7ed7ff', '#d9f6ff'],
      ground: '#f6d18a',
      hill1: '#ffdf9e',
      hill2: '#ffe9bc',
      cloud: '#ffffff',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#e6a756',
      pipeRim: '#c07e2e',
      accent: '#ffffff',
      week: 10,
    },
    {
      id: 'ciudad',
      name: 'Ciudad',
      icon: '🏙️',
      price: 800,
      minScore: 44,
      unlock: 'coins',
      sky: ['#20263f', '#39406b'],
      ground: '#2c2f42',
      hill1: '#383b52',
      hill2: '#454863',
      cloud: '#4c5478',
      stars: false,
      bubbles: false,
      grid: true,
      pipe: '#8ea3ff',
      pipeRim: '#5a72cf',
      accent: '#8ea3ff',
      week: 10,
    },
    {
      id: 'magia',
      name: 'Bosque Mágico',
      icon: '🪄',
      price: 900,
      minScore: 48,
      unlock: 'coins',
      sky: ['#2a1a5e', '#4c2a8a'],
      ground: '#443a7a',
      hill1: '#52448f',
      hill2: '#6150a3',
      cloud: '#6a5fb8',
      stars: true,
      bubbles: true,
      grid: false,
      pipe: '#8a6fe8',
      pipeRim: '#5f42c8',
      accent: '#ffd54f',
      week: 14,
    },
    {
      id: 'glitch',
      name: 'Glitch',
      icon: '👾',
      price: 950,
      minScore: 52,
      unlock: 'coins',
      sky: ['#0d0221', '#301934'],
      ground: '#1d0f3a',
      hill1: '#2a1248',
      hill2: '#37165a',
      cloud: '#3d1b66',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#39ff14',
      pipeRim: '#00e5ff',
      accent: '#ff00c8',
      week: 14,
    },
    {
      id: 'aurora',
      name: 'Aurora',
      icon: '🌠',
      price: 1000,
      minScore: 55,
      unlock: 'coins',
      sky: ['#0b1420', '#1b4a3a'],
      ground: '#1e3a2f',
      hill1: '#2a4a3c',
      hill2: '#365b4a',
      cloud: '#2f4f43',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#5bdc7e',
      pipeRim: '#2ea85a',
      accent: '#69f0ae',
      week: 18,
    },
    {
      id: 'tormenta',
      name: 'Tormenta',
      icon: '⛈️',
      price: 850,
      minScore: 46,
      unlock: 'coins',
      sky: ['#3a3f47', '#5d6570'],
      ground: '#4a5058',
      hill1: '#585f68',
      hill2: '#676f78',
      cloud: '#5d6570',
      stars: false,
      bubbles: false,
      grid: true,
      pipe: '#ffd54f',
      pipeRim: '#b8860b',
      accent: '#ffe082',
      week: 18,
    },
    {
      id: 'rubi',
      name: 'Rubí',
      icon: '💎',
      price: 1100,
      minScore: 60,
      unlock: 'coins',
      sky: ['#2b0f14', '#5a1f2b'],
      ground: '#3a1520',
      hill1: '#4b1c2a',
      hill2: '#5c2335',
      cloud: '#6b2a3d',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#ff5f8f',
      pipeRim: '#c22e5e',
      accent: '#ff80ab',
      week: 22,
    },
    {
      id: 'esmeralda',
      name: 'Esmeralda',
      icon: '🔮',
      price: 1100,
      minScore: 62,
      unlock: 'coins',
      sky: ['#0f2b1f', '#1d4d38'],
      ground: '#1e4030',
      hill1: '#2a5040',
      hill2: '#366050',
      cloud: '#2a5040',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#34e07c',
      pipeRim: '#1aa05c',
      accent: '#69f0ae',
      week: 22,
    },
    /* ---- OLEADA 2027: más mapas (semanas 31-33) ---- */
    {
      id: 'luna',
      name: 'Luna',
      icon: '🌖',
      price: 1000,
      minScore: 58,
      unlock: 'coins',
      sky: ['#0a0e2a', '#232b56'],
      ground: '#2e3560',
      hill1: '#3a4170',
      hill2: '#464d80',
      cloud: '#4a5188',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#6c7bd8',
      pipeRim: '#44509f',
      accent: '#ffe066',
      week: 31,
    },
    {
      id: 'cafe',
      name: 'Café',
      icon: '☕',
      price: 850,
      minScore: 50,
      unlock: 'coins',
      sky: ['#4e342e', '#795548'],
      ground: '#4a3728',
      hill1: '#5a4432',
      hill2: '#6a533c',
      cloud: '#8d6e63',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#8d5a45',
      pipeRim: '#6b3f2e',
      accent: '#ffcc80',
      week: 32,
    },
    {
      id: 'oceano',
      name: 'Océano',
      icon: '🌊',
      price: 950,
      minScore: 54,
      unlock: 'coins',
      sky: ['#013a63', '#046a9b'],
      ground: '#1b4d6b',
      hill1: '#276084',
      hill2: '#337396',
      cloud: '#4d96b8',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#29a2cf',
      pipeRim: '#14708f',
      accent: '#a5e6ff',
      week: 33,
    },
    /* ---- OLEADA 2027: más mapas (semanas 34-36) ---- */
    {
      id: 'ruinas',
      name: 'Ruinas Perdidas',
      icon: '🏺',
      price: 900,
      minScore: 52,
      unlock: 'coins',
      sky: ['#3d2816', '#6b4423'],
      ground: '#4a2f16',
      hill1: '#584027',
      hill2: '#684f31',
      cloud: '#7a5c39',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#9c7a5a',
      pipeRim: '#6f4f33',
      accent: '#ffe082',
      week: 34,
    },
    {
      id: 'pantano',
      name: 'Pantano',
      icon: '🐊',
      price: 880,
      minScore: 51,
      unlock: 'coins',
      sky: ['#1a2e1a', '#2c522e'],
      ground: '#274a26',
      hill1: '#335c31',
      hill2: '#3f6e3c',
      cloud: '#4c7a4f',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#4c7a4f',
      pipeRim: '#315030',
      accent: '#9ccc65',
      week: 35,
    },
    {
      id: 'cometa',
      name: 'Cometa',
      icon: '☄️',
      price: 1050,
      minScore: 60,
      unlock: 'coins',
      sky: ['#070a1a', '#1c2450'],
      ground: '#161d3a',
      hill1: '#212a52',
      hill2: '#2c386a',
      cloud: '#2c386a',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#5f6fd0',
      pipeRim: '#3b4297',
      accent: '#69f0ae',
      week: 36,
    },
    {
      id: 'cristal',
      name: 'Cristal Helado',
      icon: '💎',
      price: 1150,
      minScore: 64,
      unlock: 'coins',
      sky: ['#0e1b3a', '#2b4a7a'],
      ground: '#3f5f8f',
      hill1: '#4c6f9f',
      hill2: '#5a80b0',
      cloud: '#aac4e0',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#7fd0ff',
      pipeRim: '#3f8fd0',
      accent: '#a5e6ff',
      week: 37,
    },
    {
      id: 'fiesta',
      name: 'Fiesta de Luces',
      icon: '🎉',
      price: 1200,
      minScore: 66,
      unlock: 'coins',
      sky: ['#1a0b2e', '#3d1666'],
      ground: '#2a1142',
      hill1: '#391956',
      hill2: '#482166',
      cloud: '#5b2f85',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#ff5fd8',
      pipeRim: '#c22e9f',
      accent: '#ffe066',
      week: 38,
    },
    /* ---- OLEADA "VAPOR→FAUNA": más mapas (semanas 39-50) ---- */
    {
      id: 'vapor',
      name: 'Ciudad de Vapor',
      icon: '⚙️',
      price: 1250,
      minScore: 66,
      unlock: 'coins',
      sky: ['#3e2723', '#8d6e63'],
      ground: '#4e342e',
      hill1: '#5d4037',
      hill2: '#6d4c41',
      cloud: '#bcaaa4',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#a1887f',
      pipeRim: '#795548',
      accent: '#ffb300',
      week: 39,
    },
    {
      id: 'abismo',
      name: 'Fosa Abisal',
      icon: '🦑',
      price: 1300,
      minScore: 68,
      unlock: 'coins',
      sky: ['#001b26', '#00405a'],
      ground: '#012a4a',
      hill1: '#013a63',
      hill2: '#01497a',
      cloud: '#4dd0e1',
      stars: true,
      bubbles: true,
      grid: false,
      pipe: '#00838f',
      pipeRim: '#006064',
      accent: '#80deea',
      week: 40,
    },
    {
      id: 'prehist',
      name: 'Era Primordial',
      icon: '🦖',
      price: 1280,
      minScore: 67,
      unlock: 'coins',
      sky: ['#ffca28', '#ff8f00'],
      ground: '#5d4037',
      hill1: '#6d4c41',
      hill2: '#795548',
      cloud: '#ffe0b2',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#4caf50',
      pipeRim: '#2e7d32',
      accent: '#ffeb3b',
      week: 41,
    },
    {
      id: 'japon',
      name: 'Pétalos de Ki',
      icon: '⛩️',
      price: 1320,
      minScore: 69,
      unlock: 'coins',
      sky: ['#fce4ec', '#fff0f5'],
      ground: '#8e2449',
      hill1: '#ad1457',
      hill2: '#c2185b',
      cloud: '#ffffff',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#d81b60',
      pipeRim: '#880e4f',
      accent: '#ffd54f',
      week: 42,
    },
    {
      id: 'egipto',
      name: 'Egipto',
      icon: '🏺',
      price: 1340,
      minScore: 70,
      unlock: 'coins',
      sky: ['#ffb300', '#ffe082'],
      ground: '#8d6e63',
      hill1: '#a1887f',
      hill2: '#bcaaa4',
      cloud: '#fff3e0',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#c0a062',
      pipeRim: '#8d7348',
      accent: '#00bfa5',
      week: 43,
    },
    {
      id: 'viking',
      name: 'Fjordo',
      icon: '🛡️',
      price: 1300,
      minScore: 68,
      unlock: 'coins',
      sky: ['#37474f', '#78909c'],
      ground: '#263238',
      hill1: '#37474f',
      hill2: '#546e7a',
      cloud: '#b0bec5',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#607d8b',
      pipeRim: '#455a64',
      accent: '#80cbc4',
      week: 44,
    },
    {
      id: 'carnaval',
      name: 'Carnaval',
      icon: '🎭',
      price: 1260,
      minScore: 66,
      unlock: 'coins',
      sky: ['#ff1e88', '#7b1fa2'],
      ground: '#4a148c',
      hill1: '#6a1b9a',
      hill2: '#8e24aa',
      cloud: '#ffd54f',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#ffca28',
      pipeRim: '#ff6f00',
      accent: '#00e5ff',
      week: 45,
    },
    {
      id: 'cathedral',
      name: 'Catedral',
      icon: '⛪',
      price: 1360,
      minScore: 71,
      unlock: 'coins',
      sky: ['#1a237e', '#3949ab'],
      ground: '#283593',
      hill1: '#303f9f',
      hill2: '#3949ab',
      cloud: '#9fa8da',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#ffd700',
      pipeRim: '#c0a000',
      accent: '#ffe082',
      week: 46,
    },
    {
      id: 'selva2',
      name: 'Canopy',
      icon: '🌿',
      price: 1290,
      minScore: 67,
      unlock: 'coins',
      sky: ['#004d40', '#26a69a'],
      ground: '#1b5e20',
      hill1: '#2e7d32',
      hill2: '#388e3c',
      cloud: '#b2dfdb',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#2e7d32',
      pipeRim: '#1b5e20',
      accent: '#ccff90',
      week: 47,
    },
    {
      id: 'nocturno',
      name: 'Vuelo Nocturno',
      icon: '🦉',
      price: 1330,
      minScore: 70,
      unlock: 'coins',
      sky: ['#0a0e27', '#1b1f3b'],
      ground: '#12162e',
      hill1: '#1a1f3a',
      hill2: '#232845',
      cloud: '#3a3f5c',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#4a4e69',
      pipeRim: '#2f334d',
      accent: '#ffe082',
      week: 48,
    },
    {
      id: 'dulce',
      name: 'Reino de Azúcar',
      icon: '🍰',
      price: 1270,
      minScore: 66,
      unlock: 'coins',
      sky: ['#fff3e0', '#ffe0b2'],
      ground: '#e6a8c8',
      hill1: '#f0bcd4',
      hill2: '#f8d2e0',
      cloud: '#ffffff',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#f06292',
      pipeRim: '#ad1457',
      accent: '#fff59d',
      week: 49,
    },
    {
      id: 'mitologia',
      name: 'Sala de Dioses',
      icon: '⚡',
      price: 1450,
      minScore: 75,
      unlock: 'coins',
      sky: ['#0d0033', '#4a148c'],
      ground: '#1a0033',
      hill1: '#25004d',
      hill2: '#310064',
      cloud: '#5e35b1',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#ffd700',
      pipeRim: '#c0a000',
      accent: '#18ffff',
      week: 50,
    },
    /* ---- TIENDA AMPLIADA: mapas disponibles ya ---- */
    {
      id: 'jardin',
      name: 'Jardín Secreto',
      icon: '🌷',
      price: 1400,
      minScore: 72,
      unlock: 'coins',
      sky: ['#c8f7c5', '#f0fff4'],
      ground: '#6aa84f',
      hill1: '#7fbf5f',
      hill2: '#94d174',
      cloud: '#ffffff',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#7fb069',
      pipeRim: '#5a8a45',
      accent: '#ff8fab',
    },
    {
      id: 'industrial',
      name: 'Distrito Industrial',
      icon: '🏭',
      price: 1420,
      minScore: 73,
      unlock: 'coins',
      sky: ['#4a4e57', '#7a808a'],
      ground: '#3a3d44',
      hill1: '#484c55',
      hill2: '#565b65',
      cloud: '#6a7078',
      stars: false,
      bubbles: false,
      grid: true,
      pipe: '#ffb300',
      pipeRim: '#b38000',
      accent: '#ff6f00',
    },
    {
      id: 'sabana',
      name: 'Sabana Dorada',
      icon: '🦁',
      price: 1440,
      minScore: 74,
      unlock: 'coins',
      sky: ['#ffe082', '#fff8e1'],
      ground: '#c9a227',
      hill1: '#d4b03a',
      hill2: '#e0c050',
      cloud: '#ffffff',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#a67c00',
      pipeRim: '#7a5c00',
      accent: '#ff7043',
    },
    {
      id: 'arrecife',
      name: 'Arrecife',
      icon: '🐠',
      price: 1460,
      minScore: 75,
      unlock: 'coins',
      sky: ['#40e0d0', '#0e8f9c'],
      ground: '#e8b96a',
      hill1: '#f0c97e',
      hill2: '#f7d894',
      cloud: '#ffffff',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#ff8a65',
      pipeRim: '#d85c3f',
      accent: '#ffee58',
    },
    /* ---- AMPLIACIÓN 3.3.3: más mapas disponibles ya ---- */
    {
      id: 'cascada',
      name: 'Cascada',
      icon: '💦',
      price: 1520,
      minScore: 76,
      unlock: 'coins',
      sky: ['#8be9fd', '#d6f7ff'],
      ground: '#2e8b8b',
      hill1: '#3aa0a0',
      hill2: '#4ab5b5',
      cloud: '#ffffff',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#2aa7a7',
      pipeRim: '#1d7f7f',
      accent: '#b2ebf2',
    },
    {
      id: 'metropolis',
      name: 'Metrópolis',
      icon: '🌆',
      price: 1580,
      minScore: 77,
      unlock: 'coins',
      sky: ['#1b1b3a', '#4a3a8a'],
      ground: '#2a2345',
      hill1: '#352c58',
      hill2: '#41366d',
      cloud: '#5a4a8a',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#8e7dff',
      pipeRim: '#5f4fd0',
      accent: '#ff5fd8',
    },
    {
      id: 'estelar',
      name: 'Mar de Estrellas',
      icon: '✨',
      price: 1650,
      minScore: 78,
      unlock: 'coins',
      sky: ['#05081f', '#241a5e'],
      ground: '#1a1a4a',
      hill1: '#25255e',
      hill2: '#303073',
      cloud: '#4a4a9a',
      stars: true,
      bubbles: true,
      grid: false,
      pipe: '#7de3ff',
      pipeRim: '#3aa0d0',
      accent: '#ffd54f',
    },
    /* ---- AMPLIACIÓN DE CATÁLOGO ---- */
    {
      id: 'coralReef',
      name: 'Arrecife de Coral',
      icon: '🐠',
      price: 1720,
      minScore: 80,
      unlock: 'coins',
      sky: ['#003c5c', '#0f8fa8'],
      ground: '#024a63',
      hill1: '#0a6a82',
      hill2: '#128a9e',
      cloud: '#7fd8e8',
      stars: false,
      bubbles: true,
      grid: false,
      pipe: '#ff8a5c',
      pipeRim: '#e2603a',
      accent: '#ffd54f',
    },
    /* ---- AMPLIACIÓN 3.10: tuberías con estilos y resplandor nuevos ---- */
    {
      id: 'biolum',
      name: 'Gruta Bioluminiscente',
      icon: '🍄',
      price: 1760,
      minScore: 82,
      unlock: 'coins',
      sky: ['#030a1a', '#0c1f3a'],
      ground: '#081426',
      hill1: '#0e1f38',
      hill2: '#15304f',
      cloud: '#2a4a6a',
      stars: true,
      bubbles: false,
      grid: false,
      pipe: '#1a3a4a',
      pipeRim: '#0d242e',
      pipeGlow: '#39ffc9',
      pipeStyle: 'glow',
      accent: '#ff7de9',
    },
    {
      id: 'orbital',
      name: 'Estación Orbital',
      icon: '🛰️',
      price: 1800,
      minScore: 84,
      unlock: 'coins',
      sky: ['#04050f', '#131a3a'],
      ground: '#1c2440',
      hill1: '#242d52',
      hill2: '#2d3864',
      cloud: '#3a4570',
      stars: true,
      bubbles: false,
      grid: true,
      pipe: '#3a4568',
      pipeRim: '#232c48',
      pipeGlow: '#4fe3ff',
      pipeStyle: 'circuit',
      accent: '#4fe3ff',
    },
    {
      id: 'panal',
      name: 'Panal Dorado',
      icon: '🍯',
      price: 1840,
      minScore: 86,
      unlock: 'coins',
      sky: ['#ffcf6b', '#fff0c8'],
      ground: '#c98a1e',
      hill1: '#d9a233',
      hill2: '#e8b94a',
      cloud: '#fff6df',
      stars: false,
      bubbles: false,
      grid: false,
      pipe: '#e8a93c',
      pipeRim: '#b87a1a',
      pipeGlow: '#fff2b0',
      pipeStyle: 'hex',
      accent: '#6d4312',
    },
  ];
  /* Mapa exclusivo del Pase Prémium: cielo auroral, monedas dobles y rachas de viento. */
  MAPS.push({
    id: 'premium',
    name: 'Cielo Prémium',
    icon: '🌌',
    price: 0,
    exclusive: true,
    rarity: 'legendaria',
    minScore: 0,
    unlock: 'premium',
    sky: ['#07162e', '#2b1e5c'],
    ground: '#1b2a52',
    hill1: '#25396e',
    hill2: '#31498a',
    cloud: '#6f7fd8',
    stars: true,
    bubbles: false,
    grid: false,
    pipe: '#7de3ff',
    pipeRim: '#2e8fd0',
    accent: '#c7a6ff',
  });
  MAPS.push({
    id: 'premium2',
    name: 'Cielo de Cuásar',
    icon: '🌠',
    price: 0,
    exclusive: true,
    rarity: 'mítica',
    minScore: 0,
    unlock: 'premium',
    sky: ['#150a2e', '#3d1466'],
    ground: '#241245',
    hill1: '#301a5c',
    hill2: '#3d2274',
    cloud: '#6a4aa8',
    stars: true,
    bubbles: false,
    grid: true,
    pipe: '#ffd54f',
    pipeRim: '#c39b00',
    accent: '#ff80ab',
  });

  /* Un escenario exclusivo por temporada del Pase Prémium. */
  MAPS.push(
    { id: 'x-glaciar', name: 'Palacio Glaciar', icon: '🏔️', price: 0, exclusive: true, origin: 'winter', rarity: 'legendaria', minScore: 0, unlock: 'premium', sky: ['#1b3f7a', '#bfe9ff'], ground: '#e6f6ff', hill1: '#8fc4ea', hill2: '#c4e6fa', cloud: '#ffffff', stars: false, bubbles: false, grid: false, pipe: '#9fe8ff', pipeRim: '#3c8dff', accent: '#ffffff' },
    { id: 'x-hanami', name: 'Valle Hanami', icon: '🌸', price: 0, exclusive: true, origin: 'spring', rarity: 'legendaria', minScore: 0, unlock: 'premium', sky: ['#ff9ccf', '#fff0dd'], ground: '#8fd06a', hill1: '#e78bb8', hill2: '#f7b6d2', cloud: '#fff5fa', stars: false, bubbles: false, grid: false, pipe: '#b5764a', pipeRim: '#7d4a2b', accent: '#ff5fa2' },
    { id: 'x-atolon', name: 'Atolón Dorado', icon: '🏝️', price: 0, exclusive: true, origin: 'summer', rarity: 'legendaria', minScore: 0, unlock: 'premium', sky: ['#0fa3d1', '#ffe3a3'], ground: '#f2d28b', hill1: '#1f9d8a', hill2: '#4cc7a4', cloud: '#ffffff', stars: false, bubbles: false, grid: false, pipe: '#ff8f5a', pipeRim: '#c2502b', accent: '#ffe45c' },
    { id: 'x-ocaso', name: 'Bosque del Ocaso', icon: '🍁', price: 0, exclusive: true, origin: 'autumn', rarity: 'legendaria', minScore: 0, unlock: 'premium', sky: ['#5b2245', '#ff9a4a'], ground: '#6b3a1c', hill1: '#8f3b22', hill2: '#c2602b', cloud: '#ffd3a0', stars: false, bubbles: false, grid: false, pipe: '#d9822b', pipeRim: '#8a4413', accent: '#ffd23f' },
  );

  /* ---- MECÁNICAS POR MAPA ----
   * Cada escenario modifica de verdad la partida (no es solo decoración):
   * velocidad, gravedad, tamaño de hueco, frecuencia de tubos, valor de
   * monedas y viento lateral. Los valores se aplican en game.js. */
  const MAP_CFG_DEF = {
    speedMul: 1,
    gravMul: 1,
    gapMul: 1,
    spawnMul: 1,
    coinMul: 1,
    wind: false,
  };
  const MAP_CFG = {
    day: { coinMul: 1 },
    sunset: { speedMul: 0.96, coinMul: 1.1 },
    night: { gravMul: 0.92, gapMul: 0.97 },
    space: { gravMul: 0.72, coinMul: 1.15 },
    luna: { gravMul: 0.7, coinMul: 1.2 },
    neon: { speedMul: 1.12, coinMul: 1.2 },
    cyber: { speedMul: 1.16, coinMul: 1.25 },
    arcade: { speedMul: 1.14, coinMul: 1.2 },
    volt: { speedMul: 1.15, spawnMul: 0.95 },
    glitch: { speedMul: 1.18, gapMul: 0.96 },
    water: { gravMul: 0.82, speedMul: 0.92, coinMul: 1.1 },
    oceano: { gravMul: 0.8, speedMul: 0.9, coinMul: 1.15 },
    abismo: { gravMul: 0.78, speedMul: 0.88, coinMul: 1.25 },
    forest: { gapMul: 1.04, coinMul: 1.1 },
    selva: { gapMul: 1.05, coinMul: 1.15 },
    selva2: { gapMul: 1.06, coinMul: 1.15 },
    tundra: { gapMul: 0.94, gravMul: 0.95 },
    nevadoM: { gapMul: 0.93, speedMul: 1.05 },
    cristal: { gapMul: 0.92, coinMul: 1.2 },
    candy: { coinMul: 1.5 },
    dulce: { coinMul: 1.55 },
    volcano: { speedMul: 1.1, spawnMul: 0.94, coinMul: 1.2 },
    prehist: { speedMul: 1.12, spawnMul: 0.92, coinMul: 1.2 },
    tormenta: { wind: true, speedMul: 1.06 },
    prisma: { coinMul: 1.3 },
    desierto: { speedMul: 1.04, gapMul: 0.98 },
    primavera: { coinMul: 1.15 },
    ciudad: { spawnMul: 0.95 },
    aurora: { gapMul: 1.05, coinMul: 1.2 },
    premium: {
      speedMul: 1.06,
      gravMul: 0.94,
      gapMul: 1.05,
      coinMul: 2,
      wind: true,
    },
    premium2: {
      speedMul: 1.08,
      gravMul: 0.92,
      gapMul: 1.06,
      coinMul: 2.25,
      wind: true,
    },
    jardin: { coinMul: 1.2, gapMul: 1.04 },
    industrial: { spawnMul: 0.94, speedMul: 1.05 },
    sabana: { speedMul: 1.07, coinMul: 1.15 },
    arrecife: { gravMul: 0.88, coinMul: 1.2 },
    cascada: { gravMul: 0.9, speedMul: 0.96, coinMul: 1.25 },
    metropolis: { speedMul: 1.12, spawnMul: 0.93, coinMul: 1.25 },
    estelar: { gravMul: 0.85, gapMul: 1.04, coinMul: 1.3, wind: true },
    biolum: { gapMul: 1.05, coinMul: 1.2, spawnMul: 0.95 },
    orbital: { gravMul: 0.9, speedMul: 1.08, coinMul: 1.25 },
    panal: { coinMul: 1.35, gapMul: 1.02 },
    'x-glaciar': { gravMul: 0.94, gapMul: 1.03, coinMul: 1.6 },
    'x-hanami': { gapMul: 1.05, coinMul: 1.6 },
    'x-atolon': { speedMul: 1.04, coinMul: 1.7 },
    'x-ocaso': { speedMul: 0.98, gapMul: 1.02, coinMul: 1.6 },
  };
  function mapCfg(id) {
    return Object.assign({}, MAP_CFG_DEF, MAP_CFG[id] || {});
  }

  const TOOLS = [
    {
      id: 'tool-start',
      key: 'start',
      name: 'Arranque Estelar',
      icon: '✨',
      desc: 'Empieza con +5 pts (modo libre).',
      price: 80,
    },
    {
      id: 'tool-magnet',
      key: 'magnet',
      name: 'Imán Total',
      icon: '🧲',
      desc: 'Atrapa monedas 7 s · más con mejoras.',
      price: 100,
    },
    {
      id: 'tool-slow',
      key: 'slow',
      name: 'Crucero Lento',
      icon: '⏳',
      desc: 'Cámara lenta 5 s · más con mejoras.',
      price: 90,
    },
    {
      id: 'tool-coins',
      key: 'coins',
      name: 'Monedas Plus',
      icon: '💰',
      desc: 'Monedas dobles 8 s · más con mejoras.',
      price: 120,
    },
    {
      id: 'tool-boost',
      key: 'boost',
      name: 'Empuje Turbo',
      icon: '🚀',
      desc: 'Empiezas con +3 pts (cualquier modo).',
      price: 85,
    },
    {
      id: 'tool-luck',
      key: 'luck',
      name: 'Suerte',
      icon: '🍀',
      desc: 'Todas las monedas valen +1 toda la partida.',
      price: 110,
    },
    {
      id: 'tool-score',
      key: 'score',
      name: 'Puntos Plus',
      icon: '🎯',
      desc: 'Cada tubo pasado da +1 punto extra.',
      price: 95,
    },
    {
      id: 'tool-sprint',
      key: 'sprint',
      name: 'Alas Ligeras',
      icon: '🪽',
      desc: 'Caes un 15% más despacio toda la partida.',
      price: 105,
    },
    {
      id: 'tool-treasure',
      key: 'treasure',
      name: 'Tesoro Cercano',
      icon: '💎',
      desc: 'Robas +6 🪙 y +1 pt al instante.',
      price: 90,
    },
    {
      id: 'tool-clock',
      key: 'clock',
      name: 'Reloj Estelar',
      icon: '⏱',
      desc: 'Congela la dificultad 5 s · más con mejoras.',
      price: 95,
    },
    {
      id: 'tool-turbo',
      key: 'turbo',
      name: 'Aliento de Cohete',
      icon: '⚡',
      desc: 'Velocidad extra 4 s · más con mejoras.',
      price: 100,
    },
    {
      id: 'tool-combo',
      key: 'combo',
      name: 'Racha Extra',
      icon: '🔥',
      desc: '+2 pts por tubo extra 10 s · más con mejoras.',
      price: 110,
    },
    {
      id: 'tool-shield',
      key: 'shield',
      name: 'Escudo Celeste',
      icon: '🛡️',
      desc: 'Suma 1 escudo guardado (se acumula), pero solo puedes gastar 1 por partida.',
      price: 120,
    },
    {
      id: 'tool-ghost',
      key: 'ghost',
      name: 'Pase Fantasma',
      icon: '👻',
      desc: 'Atraviesas obstáculos 4 s al inicio.',
      price: 120,
    },
    {
      id: 'tool-frenzy',
      key: 'frenzy',
      name: 'Frenesí',
      icon: '🎇',
      desc: '+1 pt por cada power-up durante 12 s.',
      price: 140,
    },
    /* ---- DESBLOQUES SEMANALES (2 por semana): HERRAMIENTAS ---- */
    {
      id: 'tool-eco',
      key: 'eco',
      name: 'Eco Bolsa',
      icon: '🛍️',
      desc: 'Robas +10 🪙 al instante.',
      price: 90,
      week: 4,
    },
    {
      id: 'tool-hype',
      key: 'hype',
      name: 'Hype',
      icon: '🔥',
      desc: '+2 pts por cada power-up, toda la partida.',
      price: 150,
      week: 4,
    },
    {
      id: 'tool-bomb',
      key: 'bomb',
      name: 'Cosecha',
      icon: '🧨',
      desc: '+1 pt por cada moneda durante 10 s.',
      price: 100,
      week: 9,
    },
    {
      id: 'tool-aura',
      key: 'aura',
      name: 'Aura Ascendente',
      icon: '🕉️',
      desc: '+1 pt extra por tubo durante 20 s.',
      price: 110,
      week: 9,
    },
    {
      id: 'tool-twin',
      key: 'twin',
      name: 'Géminis',
      icon: '🧿',
      desc: 'Empiezas con +8 pts (cualquier modo).',
      price: 120,
      week: 26,
    },
    {
      id: 'tool-oasis',
      key: 'oasis',
      name: 'Oasis',
      icon: '💧',
      desc: '+1 pt por cada 10 m volados, toda la partida.',
      price: 130,
      week: 26,
    },
    /* ---- OLEADA 2027: más herramientas (semanas 30-31) ---- */
    {
      id: 'tool-doble',
      key: 'doble',
      name: 'Doble Punto',
      icon: '♦️',
      desc: '+1 pt extra por tubo, toda la partida.',
      price: 150,
      week: 30,
    },
    {
      id: 'tool-runa',
      key: 'runa',
      name: 'Runa Ancestral',
      icon: '🗿',
      desc: '+15 XP de jugador al instante.',
      price: 140,
      week: 31,
    },
    /* ---- HERRAMIENTAS NUEVAS (semanas 33-36) ---- */
    {
      id: 'tool-titan',
      key: 'titan',
      name: 'Modo Titán',
      icon: '🥊',
      desc: '+2 pts por cada tubo, toda la partida.',
      price: 160,
      week: 33,
    },
    {
      id: 'tool-fenix',
      key: 'fenix',
      name: 'Fénix',
      icon: '🦅',
      desc: 'Revive una vez por vuelo.',
      price: 200,
      week: 34,
    },
    {
      id: 'tool-bateria',
      key: 'bateria',
      name: 'Batería Cósmica',
      icon: '🔋',
      desc: 'Da +5 puntos al activarla en pleno vuelo.',
      price: 150,
      week: 35,
    },
    {
      id: 'tool-cris',
      key: 'cris',
      name: 'Cristal Mágico',
      icon: '🪄',
      desc: '+20 monedas de oro al instante.',
      price: 140,
      week: 36,
    },
    /* ---- OLEADA "VAPOR→FAUNA": más herramientas (semanas 39-48) ---- */
    {
      id: 'tool-ferro',
      key: 'ferro',
      name: 'Ferromagnético',
      icon: '🧲',
      desc: 'Todas las monedas valen +2 mientras dure.',
      price: 190,
      week: 39,
    },
    {
      id: 'tool-paracaidas',
      key: 'para',
      name: 'Paracaídas',
      icon: '🪂',
      desc: 'Caes un 40% más despacio, toda la partida.',
      price: 175,
      week: 40,
    },
    {
      id: 'tool-zoom',
      key: 'zoom',
      name: 'Cámara Lenta',
      icon: '🎥',
      desc: 'El mundo va un 25% más lento toda la partida.',
      price: 185,
      week: 41,
    },
    {
      id: 'tool-mirilla',
      key: 'mirilla',
      name: 'Telescopio',
      icon: '🔭',
      desc: 'Ves los 2 próximos obstáculos desde el inicio.',
      price: 165,
      week: 42,
    },
    {
      id: 'tool-amuleto',
      key: 'amuleto',
      name: 'Amuleto',
      icon: '📿',
      desc: '+5 % de XP de jugador por partida.',
      price: 200,
      week: 43,
    },
    {
      id: 'tool-rescate',
      key: 'rescate',
      name: 'Rescate',
      icon: '🚨',
      desc: 'Anula un error de control cada 20 s.',
      price: 210,
      week: 44,
    },
    {
      id: 'tool-ticket',
      key: 'ticket',
      name: 'Ticket Dorado',
      icon: '🎫',
      desc: 'Al acabar, multiplica por 2 las monedas no recogidas.',
      price: 195,
      week: 45,
    },
    {
      id: 'tool-radar',
      key: 'radar',
      name: 'Radar',
      icon: '🛰️',
      desc: 'Las 💎 y 🍒 aparecen un 60% más a menudo.',
      price: 180,
      week: 46,
    },
    {
      id: 'tool-bala',
      key: 'bala',
      name: 'Bala de Jade',
      icon: '🎯',
      desc: 'Cada 10 tubos, un golpe teledirigido a una moneda.',
      price: 205,
      week: 47,
    },
    {
      id: 'tool-flot',
      key: 'flot',
      name: 'Flotador',
      icon: '🎈',
      desc: 'Aguanta un choque adicional por partida.',
      price: 220,
      week: 48,
    },
    /* ---- TIENDA AMPLIADA: herramientas disponibles ya ---- */
    {
      id: 'tool-magnetx',
      key: 'magnetx',
      name: 'Súper Imán',
      icon: '🧲',
      desc: 'Atrae monedas 12 s · más con mejoras.',
      price: 270,
    },
    {
      id: 'tool-slowx',
      key: 'slowx',
      name: 'Cámara Ultra',
      icon: '⏳',
      desc: 'Cámara lenta 10 s · más con mejoras.',
      price: 250,
    },
    {
      id: 'tool-coinsx',
      key: 'coinsx',
      name: 'Monedas Plus+',
      icon: '💰',
      desc: 'Monedas dobles 12 s · más con mejoras.',
      price: 290,
    },
    {
      id: 'tool-shieldx',
      key: 'shieldx',
      name: 'Doble Escudo',
      icon: '🛡️',
      desc: 'Suma 2 escudos guardados de golpe.',
      price: 310,
    },
    {
      id: 'tool-ghostx',
      key: 'ghostx',
      name: 'Fantasma Pro',
      icon: '👻',
      desc: 'Atraviesas obstáculos 7 s al inicio.',
      price: 280,
    },
    {
      id: 'tool-frenzyx',
      key: 'frenzyx',
      name: 'Frenesí Total',
      icon: '🎇',
      desc: '+1 pt por power-up durante 16 s · más con mejoras.',
      price: 330,
    },
    /* ---- AMPLIACIÓN 3.3.3: más herramientas disponibles ya ---- */
    {
      id: 'tool-aurax',
      key: 'aurax',
      name: 'Aura Mayor',
      icon: '🕉️',
      desc: '+1 pt extra por tubo durante 30 s · más con mejoras.',
      price: 300,
    },
    {
      id: 'tool-turbox',
      key: 'turbox',
      name: 'Cohete Pro',
      icon: '⚡',
      desc: 'Velocidad extra 7 s · más con mejoras.',
      price: 280,
    },
    {
      id: 'tool-escudox',
      key: 'escudox',
      name: 'Triple Escudo',
      icon: '🛡️',
      desc: 'Suma 3 escudos guardados de golpe.',
      price: 320,
    },
    {
      id: 'tool-saber',
      key: 'saber',
      name: 'Sabiduría',
      icon: '📜',
      desc: '+30 XP de jugador al instante · más con mejoras.',
      price: 260,
    },
    {
      id: 'tool-tesorox',
      key: 'tesorox',
      name: 'Tesoro Real',
      icon: '💎',
      desc: 'Robas +15 🪙 y +2 pts al instante · más con mejoras.',
      price: 290,
    },
  ];
  TOOLS.push({
    id: 'tool-legend',
    key: 'legend',
    name: 'Reliquia del Pase',
    icon: '🏆',
    desc: 'Exclusiva y permanente: +1 pt por tubo y monedas +25 % toda la partida.',
    price: 0,
    exclusive: true,
    rarity: 'mítica',
    permanent: true,
    repairValue: 600,
    dur: 14,
  });

  /* Herramientas que solo entregan los pases y los eventos. */
  TOOLS.push(
    { id: 'tool-glaciar', key: 'glaciar', name: 'Corazón Glaciar', icon: '💠', desc: 'Exclusiva: +2 escudos y cámara lenta 8 s · más con mejoras.', price: 0, exclusive: true, origin: 'winter', rarity: 'épica', repairValue: 300, dur: 12 },
    { id: 'tool-primavera', key: 'primavera', name: 'Trébol Real', icon: '🌷', desc: 'Exclusiva: +40 🪙 y +25 XP al instante · más con mejoras.', price: 0, exclusive: true, origin: 'spring', rarity: 'épica', repairValue: 300, dur: 12 },
    { id: 'tool-solar', key: 'solar', name: 'Estallido Solar', icon: '🌞', desc: 'Exclusiva: imán y monedas dobles 10 s · más con mejoras.', price: 0, exclusive: true, origin: 'summer', rarity: 'épica', repairValue: 300, dur: 12 },
    { id: 'tool-umbra', key: 'umbra', name: 'Manto Umbra', icon: '🌘', desc: 'Exclusiva: atraviesa tubos 6 s y +1 pt por tubo 20 s · más con mejoras.', price: 0, exclusive: true, origin: 'autumn', rarity: 'épica', repairValue: 300, dur: 12 },
    { id: 'tool-trofeo', key: 'trofeo', name: 'Trofeo de Evento', icon: '🏅', desc: 'Exclusiva de eventos: +1 escudo, +10 pts y +20 🪙 al instante.', price: 0, exclusive: true, origin: 'evento', rarity: 'legendaria', repairValue: 400, dur: 12 },
  );

  /* Herramientas reservadas (ver EXCLUSIVOS RESERVADOS). "power" describe su
   * efecto y lo aplica G.applyToolEffect: segundos, cantidades o 1 = toda la partida. */
  TOOLS.push(
    { id: 'tool-vip-volcan', key: 'vip-volcan', name: 'Corazón de Volcán', icon: '🌋', desc: 'Exclusiva: turbo 6 s y +12 pts al instante · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', repairValue: 300, dur: 12, power: { turbo: 6, score: 12 } },
    { id: 'tool-vip-ancla', key: 'vip-ancla', name: 'Ancla del Tiempo', icon: '⚓', desc: 'Exclusiva: cámara lenta 12 s y caída suave toda la partida · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', repairValue: 300, dur: 12, power: { slow: 12, para: 1 } },
    { id: 'tool-vip-corona', key: 'vip-corona', name: 'Corona Imperial', icon: '👑', desc: 'Exclusiva: +3 escudos y +15 pts al instante · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', repairValue: 500, dur: 12, power: { shield: 3, score: 15 } },
    { id: 'tool-vip-dragon', key: 'vip-dragon', name: 'Aliento de Dragón', icon: '🐉', desc: 'Exclusiva: atraviesa tubos 8 s y +1 pt por tubo 15 s · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', repairValue: 400, dur: 12, power: { ghost: 8, aura: 15 } },
    { id: 'tool-vip-cofre', key: 'vip-cofre', name: 'Cofre Maldito', icon: '🧰', desc: 'Exclusiva: +60 🪙 al instante y +2 por moneda 10 s · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', repairValue: 400, dur: 12, power: { coins: 60, ferro: 10 } },
    { id: 'tool-vip-orbe', key: 'vip-orbe', name: 'Orbe Galáctico', icon: '🔮', desc: 'Exclusiva: imán 14 s y monedas dobles 14 s · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', repairValue: 400, dur: 12, power: { magnet: 14, xc: 14 } },
    { id: 'tool-vip-pluma', key: 'vip-pluma', name: 'Pluma del Fénix', icon: '🪶', desc: 'Exclusiva: revives una vez y +1 escudo · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', repairValue: 500, dur: 12, power: { fenix: 1, shield: 1 } },
    { id: 'tool-vip-libro', key: 'vip-libro', name: 'Grimorio', icon: '📕', desc: 'Exclusiva: +60 XP y +5 pts al instante · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', repairValue: 300, dur: 12, power: { xp: 60, score: 5 } },
    { id: 'tool-vip-tridente', key: 'vip-tridente', name: 'Tridente Abisal', icon: '🔱', desc: 'Exclusiva: imán 12 s y cámara lenta 8 s · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', repairValue: 300, dur: 12, power: { magnet: 12, slow: 8 } },
    { id: 'tool-vip-dado', key: 'vip-dado', name: 'Dado del Destino', icon: '🎲', desc: 'Exclusiva: +1 por moneda 15 s y +1 por power-up 15 s · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'rara', repairValue: 250, dur: 12, power: { bomb: 15, frenzy: 15 } },
    { id: 'tool-vip-iman-oro', key: 'vip-iman-oro', name: 'Imán de Oro', icon: '🧭', desc: 'Exclusiva: imán 18 s y +30 🪙 al instante · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', repairValue: 300, dur: 12, power: { magnet: 18, coins: 30 } },
    { id: 'tool-vip-gota', key: 'vip-gota', name: 'Gota de Vida', icon: '🩸', desc: 'Exclusiva: aguantas un choque más y +1 escudo · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', repairValue: 400, dur: 12, power: { flot: 1, shield: 1 } },
    { id: 'tool-vip-estrella', key: 'vip-estrella', name: 'Estrella Fugaz', icon: '🌠', desc: 'Exclusiva: +20 pts y +30 XP al instante · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', repairValue: 400, dur: 12, power: { score: 20, xp: 30 } },
    { id: 'tool-vip-martillo', key: 'vip-martillo', name: 'Martillo del Trueno', icon: '🔨', desc: 'Exclusiva: +1 pt por tubo toda la partida y +1 escudo · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'mítica', repairValue: 500, dur: 12, power: { doble: 1, shield: 1 } },
    { id: 'tool-vip-mascara', key: 'vip-mascara', name: 'Máscara Espectral', icon: '🎭', desc: 'Exclusiva: atraviesa tubos 10 s · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'épica', repairValue: 300, dur: 12, power: { ghost: 10 } },
    { id: 'tool-vip-cohete', key: 'vip-cohete', name: 'Cohete Experimental', icon: '🚀', desc: 'Exclusiva: turbo 9 s y monedas dobles 9 s · más con mejoras.', price: 0, exclusive: true, origin: 'admin', rarity: 'legendaria', repairValue: 400, dur: 12, power: { turbo: 9, xc: 9 } },
  );

  const ACH = [
    {
      id: 'a-first',
      name: 'Primer Vuelo',
      desc: 'Completa tu primera partida.',
      check: (s) => s.get().stats.flights >= 1,
      reward: 50,
    },
    {
      id: 'a-10',
      name: 'Tomando Vuelo',
      desc: 'Cruza 10 obstáculos en total.',
      check: (s) => s.get().stats.pipes >= 10,
      reward: 50,
    },
    {
      id: 'a-50',
      name: 'Racha Imparable',
      desc: 'Cruza 50 obstáculos en total.',
      check: (s) => s.get().stats.pipes >= 50,
      reward: 100,
    },
    {
      id: 'a-500',
      name: 'Leyenda Voladora',
      desc: 'Cruza 500 obstáculos en total.',
      check: (s) => s.get().stats.pipes >= 500,
      reward: 300,
    },
    {
      id: 'a-point30',
      name: 'Puntaje Épico',
      desc: 'Alcanza 30 puntos en una partida.',
      check: (s) => s.get().stats.best >= 30,
      reward: 100,
    },
    {
      id: 'a-point60',
      name: 'Invencible',
      desc: 'Alcanza 60 puntos en una partida.',
      check: (s) => s.get().stats.best >= 60,
      reward: 250,
    },
    {
      id: 'a-lv3',
      name: 'Nivel 3',
      desc: 'Alcanza el nivel de jugador 3.',
      check: (s) => s.get().level >= 3,
      reward: 100,
    },
    {
      id: 'a-lv7',
      name: 'Nivel 7',
      desc: 'Alcanza el nivel de jugador 7.',
      check: (s) => s.get().level >= 7,
      reward: 250,
    },
    {
      id: 'a-coins300',
      name: 'Coleccionista',
      desc: 'Consigue 300 monedas en total.',
      check: (s) => s.get().coinsEarned >= 300,
      reward: 150,
    },
    {
      id: 'a-coins1000',
      name: 'Rico Pío',
      desc: 'Consigue 1.000 monedas en total.',
      check: (s) => s.get().coinsEarned >= 1000,
      reward: 500,
    },
    {
      id: 'a-skin3',
      name: 'Estilista',
      desc: 'Compra 3 aves diferentes.',
      check: (s) => s.get().skinsOwned.length >= 4,
      reward: 100,
    },
    {
      id: 'a-shop',
      name: 'Moda Divina',
      desc: 'Compra algo en las 3 tiendas.',
      check: (s) =>
        s.get().skinsOwned.length > 1 && s.get().hatsOwned.length > 0 && s.get().fxOwned.length > 1,
      reward: 150,
    },
    {
      id: 'a-map',
      name: 'Explorador',
      desc: 'Desbloquea un mapa nuevo.',
      check: (s) => s.get().mapsOwned.length >= 2,
      reward: 100,
    },
    {
      id: 'a-map3',
      name: 'Aventurero',
      desc: 'Desbloquea 3 mapas nuevos.',
      check: (s) => s.get().mapsOwned.length >= 4,
      reward: 200,
    },
    {
      id: 'a-perfect',
      name: 'Vuelo Perfecto',
      desc: 'Cruza 3 obstáculos seguidos.',
      check: (s) => s.get().maxCombo >= 3,
      reward: 50,
    },
    {
      id: 'a-dist200',
      name: 'Explorador de Largas Distancias',
      desc: 'Vuela 200 metros en total.',
      check: (s) => s.get().stats.dist >= 200,
      reward: 100,
    },
    {
      id: 'a-dist1000',
      name: 'Maratonista',
      desc: 'Vuela 1.000 metros en total.',
      check: (s) => s.get().stats.dist >= 1000,
      reward: 300,
    },
    {
      id: 'a-lv15',
      name: 'As del Cielo',
      desc: 'Alcanza el nivel de jugador 15.',
      check: (s) => s.get().level >= 15,
      reward: 400,
    },
    {
      id: 'a-power5',
      name: 'Cazador de Poder',
      desc: 'Recoge 5 power-ups.',
      check: (s) => s.get().stats.powersGot >= 5,
      reward: 120,
    },
    {
      id: 'a-flights5',
      name: 'Piloto Frecuente',
      desc: 'Completa 5 partidas.',
      check: (s) => s.get().stats.flights >= 5,
      reward: 75,
    },
    {
      id: 'a-flights25',
      name: 'Aviador Constante',
      desc: 'Completa 25 partidas.',
      check: (s) => s.get().stats.flights >= 25,
      reward: 150,
    },
    {
      id: 'a-flights100',
      name: 'Capitán del Cielo',
      desc: 'Completa 100 partidas.',
      check: (s) => s.get().stats.flights >= 100,
      reward: 400,
    },
    {
      id: 'a-combo5',
      name: 'En Racha',
      desc: 'Cruza 5 obstáculos seguidos.',
      check: (s) => s.get().maxCombo >= 5,
      reward: 80,
    },
    {
      id: 'a-combo10',
      name: 'Racha Legendaria',
      desc: 'Cruza 10 obstáculos seguidos.',
      check: (s) => s.get().maxCombo >= 10,
      reward: 200,
    },
    {
      id: 'a-coins500',
      name: 'Ahorrador',
      desc: 'Consigue 500 monedas en total.',
      check: (s) => s.get().coinsEarned >= 500,
      reward: 200,
    },
    {
      id: 'a-coins2000',
      name: 'Banquero',
      desc: 'Consigue 2.000 monedas en total.',
      check: (s) => s.get().coinsEarned >= 2000,
      reward: 600,
    },
    {
      id: 'a-spend1000',
      name: 'Gastón',
      desc: 'Gasta 1.000 monedas en la tienda.',
      check: (s) => (s.get().stats.spent || 0) >= 1000,
      reward: 250,
    },
    {
      id: 'a-spend3000',
      name: 'Mejor Cliente',
      desc: 'Gasta 3.000 monedas en la tienda.',
      check: (s) => (s.get().stats.spent || 0) >= 3000,
      reward: 800,
    },
    {
      id: 'a-map5',
      name: 'Grandioso Viajero',
      desc: 'Desbloquea 5 mapas.',
      check: (s) => s.get().mapsOwned.length >= 6,
      reward: 300,
    },
    {
      id: 'a-power10',
      name: 'Maestro del Poder',
      desc: 'Recoge 10 power-ups.',
      check: (s) => s.get().stats.powersGot >= 10,
      reward: 150,
    },
    {
      id: 'a-power25',
      name: 'Amo del Poder',
      desc: 'Recoge 25 power-ups.',
      check: (s) => s.get().stats.powersGot >= 25,
      reward: 350,
    },
    {
      id: 'a-time3600',
      name: 'Increíble Resistencia',
      desc: 'Vuela 1 hora en total.',
      check: (s) => s.get().stats.timePlayed >= 3600,
      reward: 300,
    },
    {
      id: 'a-mega5',
      name: 'Cazador de Tesoros',
      desc: 'Recoge 5 monedas de oro 🪙.',
      check: (s) => (s.get().stats.megaGot || 0) >= 5,
      reward: 200,
    },
    {
      id: 'a-mega15',
      name: 'Rey del Tesoro',
      desc: 'Recoge 15 monedas de oro 🪙.',
      check: (s) => (s.get().stats.megaGot || 0) >= 15,
      reward: 500,
    },
    {
      id: 'a-daily3',
      name: 'Constancia',
      desc: 'Reclama la recompensa diaria 3 días.',
      check: (s) => (s.get().stats.dailyClaimed || 0) >= 3,
      reward: 150,
    },
    {
      id: 'a-daily10',
      name: 'Maestro de Rutina',
      desc: 'Reclama la recompensa diaria 10 días.',
      check: (s) => (s.get().stats.dailyClaimed || 0) >= 10,
      reward: 400,
    },
    {
      id: 'a-skin6',
      name: 'Galería de Aves',
      desc: 'Compra 6 aves diferentes.',
      check: (s) => s.get().skinsOwned.length >= 7,
      reward: 350,
    },
    {
      id: 'a-hat4',
      name: 'Sombrerero',
      desc: 'Compra 4 sombreros.',
      check: (s) => s.get().hatsOwned.length >= 4,
      reward: 200,
    },
    {
      id: 'a-fx4',
      name: 'Estelista',
      desc: 'Compra 4 estelas.',
      check: (s) => s.get().fxOwned.length >= 5,
      reward: 200,
    },
    {
      id: 'a-coins5k',
      name: 'Multimillonario',
      desc: 'Consigue 5.000 monedas en total.',
      check: (s) => s.get().coinsEarned >= 5000,
      reward: 1000,
    },
    {
      id: 'a-xc5',
      name: 'Codicia',
      desc: 'Recoge 5 poderes de doble monedas.',
      check: (s) => (s.get().stats.xcGot || 0) >= 5,
      reward: 150,
    },
    {
      id: 'a-xc15',
      name: 'Magnate',
      desc: 'Recoge 15 poderes de doble monedas.',
      check: (s) => (s.get().stats.xcGot || 0) >= 15,
      reward: 400,
    },
    {
      id: 'a-enemies25',
      name: 'Cazador Implacable',
      desc: 'Esquiva 25 enemigos en total.',
      check: (s) => (s.get().stats.enemiesGot || 0) >= 25,
      reward: 150,
    },
    {
      id: 'a-enemies100',
      name: 'Ángel de la Muerte',
      desc: 'Esquiva 100 enemigos en total.',
      check: (s) => (s.get().stats.enemiesGot || 0) >= 100,
      reward: 500,
    },
    {
      id: 'a-map4',
      name: 'Cartógrafo',
      desc: 'Desbloquea 4 mapas nuevos.',
      check: (s) => s.get().mapsOwned.length >= 5,
      reward: 250,
    },
    {
      id: 'a-skin8',
      name: 'Mega Coleccionista',
      desc: 'Compra 10 aves diferentes.',
      check: (s) => s.get().skinsOwned.length >= 10,
      reward: 600,
    },
    {
      id: 'a-tool3',
      name: 'Preparado',
      desc: 'Usa 3 herramientas de la bolsa.',
      check: (s) => (s.get().stats.toolsUsed || 0) >= 3,
      reward: 150,
    },
    {
      id: 'a-tool15',
      name: 'Ingeniero',
      desc: 'Usa 15 herramientas de la bolsa.',
      check: (s) => (s.get().stats.toolsUsed || 0) >= 15,
      reward: 500,
    },
    {
      id: 'a-toolbuy',
      name: 'Ferretería',
      desc: 'Compra 5 herramientas.',
      check: (s) => (s.get().stats.toolsBought || 0) >= 5,
      reward: 200,
    },
    {
      id: 'a-share',
      name: 'Compartir es Vivir',
      desc: 'Comparte tu marcador.',
      check: (s) => (s.get().stats.shared || 0) >= 1,
      reward: 100,
    },
    {
      id: 'a-gem5',
      name: 'Buscafuentes',
      desc: 'Recoge 5 diamantes 💎.',
      check: (s) => (s.get().stats.gemsGot || 0) >= 5,
      reward: 150,
    },
    {
      id: 'a-gem20',
      name: 'Magnate de Gemas',
      desc: 'Recoge 20 diamantes 💎.',
      check: (s) => (s.get().stats.gemsGot || 0) >= 20,
      reward: 500,
    },
    {
      id: 'a-chain15',
      name: 'Racimo Dorado',
      desc: 'Recoge 15 monedas de cadenas 🍒.',
      check: (s) => (s.get().stats.chainGot || 0) >= 15,
      reward: 150,
    },
    {
      id: 'a-bat10',
      name: 'Esquiva Murciélagos',
      desc: 'Esquiva 10 murciélagos 🦇.',
      check: (s) => (s.get().stats.batsGot || 0) >= 10,
      reward: 150,
    },
    {
      id: 'a-chal1',
      name: 'Manos a la Obra',
      desc: 'Juega tu primer desafío diario 🌙.',
      check: (s) => (s.get().stats.challengePlayed || 0) >= 1,
      reward: 100,
    },
    {
      id: 'a-chal5',
      name: 'Veterano del Desafío',
      desc: 'Juega 5 desafíos diarios 🌙.',
      check: (s) => (s.get().stats.challengePlayed || 0) >= 5,
      reward: 300,
    },
    {
      id: 'a-fx6',
      name: 'Arcoíris Completo',
      desc: 'Compra 6 estelas.',
      check: (s) => s.get().fxOwned.length >= 7,
      reward: 250,
    },
    {
      id: 'a-upg10',
      name: 'Mejorador Experto',
      desc: 'Mejora herramientas 10 veces.',
      check: (s) => (s.get().stats.upgs || 0) >= 10,
      reward: 300,
    },
    {
      id: 'a-manual3',
      name: 'Táctico',
      desc: 'Activa 3 herramientas a mano.',
      check: (s) => (s.get().stats.manualUses || 0) >= 3,
      reward: 150,
    },
    {
      id: 'a-mix5',
      name: 'Manitas',
      desc: 'Usa 5 herramientas distintas.',
      check: (s) => (s.get().stats.toolTypes || []).length >= 5,
      reward: 250,
    },
    {
      id: 'a-mix12',
      name: 'Juego de Herramientas',
      desc: 'Usa 12 herramientas distintas.',
      check: (s) => (s.get().stats.toolTypes || []).length >= 12,
      reward: 500,
    },
    {
      id: 'a-miss1',
      name: 'Héroe Local',
      desc: 'Completa una misión diaria.',
      check: (s) => (s.get().stats.missionsDone || 0) >= 1,
      reward: 100,
    },
    {
      id: 'a-miss15',
      name: 'Devoto de las Misiones',
      desc: 'Completa 15 misiones diarias.',
      check: (s) => (s.get().stats.missionsDone || 0) >= 15,
      reward: 400,
    },
    {
      id: 'a-pass1',
      name: 'Viajero del Pase',
      desc: 'Reclama una recompensa del Pase de Vuelo.',
      check: (s) => (s.get().passClaimed || []).length >= 1,
      reward: 150,
    },
    {
      id: 'a-pass9',
      name: 'Coleccionista del Pase',
      desc: 'Reclama 9 recompensas del Pase de Vuelo.',
      check: (s) => (s.get().passClaimed || []).length >= 9,
      reward: 500,
    },
    {
      id: 'a-power40',
      name: 'Supremacía de Poder',
      desc: 'Recoge 40 power-ups.',
      check: (s) => s.get().stats.powersGot >= 40,
      reward: 500,
    },
    {
      id: 'a-shield5',
      name: 'Blindaje',
      desc: 'Absorbe 5 choques con el escudo 🛡️.',
      check: (s) => (s.get().stats.shieldAbsorbed || 0) >= 5,
      reward: 150,
    },
    {
      id: 'a-shield15',
      name: 'Inquebrantable',
      desc: 'Absorbe 15 choques con el escudo 🛡️.',
      check: (s) => (s.get().stats.shieldAbsorbed || 0) >= 15,
      reward: 500,
    },
    {
      id: 'a-fenix',
      name: 'Reinicio Llameante',
      desc: 'Revive 5 veces con el Fénix 🦅.',
      check: (s) => (s.get().stats.fenixUsed || 0) >= 5,
      reward: 300,
    },
    {
      id: 'a-ghostp10',
      name: 'Mística',
      desc: 'Atraviesa 10 obstáculos en modo fantasma 👻.',
      check: (s) => (s.get().stats.ghostPassed || 0) >= 10,
      reward: 200,
    },
    {
      id: 'a-arcade',
      name: 'Arcade',
      desc: 'Desbloquea el mapa Retro Arcade 🕹️.',
      check: (s) => s.get().mapsOwned.some((m) => m.id === 'arcade'),
      reward: 150,
    },
    {
      id: 'a-season1',
      name: 'Temporada 2026',
      desc: 'Reclama 1 recompensa de Temporada.',
      check: (s) => (s.get().seasonClaimed || []).length >= 1,
      reward: 100,
    },
    {
      id: 'a-season10',
      name: 'Veterano 2026',
      desc: 'Reclama 10 recompensas de Temporada.',
      check: (s) => (s.get().seasonClaimed || []).length >= 10,
      reward: 500,
    },
    {
      id: 'a-wknd',
      name: 'Semana Pro',
      desc: 'Juega un vuelo un fin de semana (XP ×1,5).',
      check: (s) => (s.get().stats.weekendRuns || 0) >= 1,
      reward: 100,
    },
    /* ---- MEDALLAS OCULTAS (condiciones raras) ---- */
    {
      id: 'a-clean',
      name: 'Aguilucho',
      desc: 'Vuela 500 m sin tocar nada en una partida 🌪️.',
      check: (s) => (s.get().stats.maxDistNoHit || 0) >= 500,
      reward: 300,
    },
    {
      id: 'a-zero',
      name: 'El Ahorrativo',
      desc: 'Termina una partida sin recoger ni una moneda 🤲.',
      check: (s) => (s.get().stats.zeroCoinRuns || 0) >= 1,
      reward: 200,
    },
    {
      id: 'a-duel1',
      name: 'Pelea de Gallos',
      desc: 'Gana tu primer Duelo de Aves 🆚.',
      check: (s) => (s.get().stats.duelWins || 0) >= 1,
      reward: 150,
    },
    {
      id: 'a-duel10',
      name: 'Campeón del Cielo',
      desc: 'Gana 10 Duelos de Aves 🆚.',
      check: (s) => (s.get().stats.duelWins || 0) >= 10,
      reward: 500,
    },
    {
      id: 'a-wind5',
      name: 'Surfista del Viento',
      desc: 'Cruza 5 tramos de viento lateral 💨.',
      check: (s) => (s.get().stats.windZones || 0) >= 5,
      reward: 200,
    },
    {
      id: 'a-giant20',
      name: 'Cazagigantes',
      desc: 'Pasa 20 tuberías gigantes 🌋.',
      check: (s) => (s.get().stats.giantPassed || 0) >= 20,
      reward: 300,
    },
    {
      id: 'a-replay',
      name: 'Hacer de Director',
      desc: 'Reproduce tu mejor vuelo con el Replay 🎬.',
      check: (s) => (s.get().stats.replaysWatched || 0) >= 1,
      reward: 150,
    },
    {
      id: 'a-seed7',
      name: 'Fiel Seguidor',
      desc: 'Juega 7 Semillas diarias 🌱.',
      check: (s) => (s.get().stats.seedDays || 0) >= 7,
      reward: 250,
    },
    {
      id: 'a-seed30',
      name: 'Guardia del Jardín',
      desc: 'Juega 30 Semillas diarias 🌱.',
      check: (s) => (s.get().stats.seedDays || 0) >= 30,
      reward: 600,
    },
    /* ---- OLEADA "VAPOR→FAUNA": más logros ---- */
    {
      id: 'a-duel3',
      name: 'Duelista',
      desc: 'Gana 3 Duelos 🆚.',
      check: (s) => s.get().stats.duelWins >= 3,
      reward: 200,
    },
    {
      id: 'a-zen500',
      name: 'Meditador',
      desc: 'Vuela 500 m en modo Zen 🧘.',
      check: (s) => (s.get().stats.zenBest || 0) >= 500,
      reward: 200,
    },
    {
      id: 'a-zen2000',
      name: 'Maestro Zen',
      desc: 'Vuela 2.000 m en modo Zen 🧘.',
      check: (s) => (s.get().stats.zenBest || 0) >= 2000,
      reward: 500,
    },
    {
      id: 'a-boss1',
      name: 'Cazador de Jefes',
      desc: 'Derrota a un Jefe 👹.',
      check: (s) => (s.get().stats.bossDefeated || 0) >= 1,
      reward: 300,
    },
    {
      id: 'a-boss5',
      name: 'Cazador de Titanes',
      desc: 'Derrota 5 Jefes 👹.',
      check: (s) => (s.get().stats.bossDefeated || 0) >= 5,
      reward: 700,
    },
    {
      id: 'a-wind25',
      name: 'Maestro del Viento',
      desc: 'Cruza 25 tramos de viento 💨.',
      check: (s) => (s.get().stats.windZones || 0) >= 25,
      reward: 400,
    },
    {
      id: 'a-nohit500',
      name: 'Intocable',
      desc: '500 m sin tocar nada 🛡️.',
      check: (s) => (s.get().stats.maxDistNoHit || 0) >= 500,
      reward: 450,
    },
    {
      id: 'a-nohit1500',
      name: 'Legendario del Vuelo',
      desc: '1.500 m sin tocar nada 🛡️.',
      check: (s) => (s.get().stats.maxDistNoHit || 0) >= 1500,
      reward: 900,
    },
    {
      id: 'a-zerocoin',
      name: 'Asceta',
      desc: 'Termina una partida sin recoger monedas.',
      check: (s) => (s.get().stats.zeroCoinRuns || 0) >= 1,
      reward: 250,
    },
    {
      id: 'a-replay5',
      name: 'Crítico',
      desc: 'Reproduce 5 Replays 🎬.',
      check: (s) => (s.get().stats.replaysWatched || 0) >= 5,
      reward: 200,
    },
    {
      id: 'a-skin15',
      name: 'Ala de Oro',
      desc: 'Compra 16 aves diferentes 🐤.',
      check: (s) => s.get().skinsOwned.length >= 17,
      reward: 700,
    },
    {
      id: 'a-skin25',
      name: 'Criador de Aves',
      desc: 'Compra 26 aves diferentes 🐤.',
      check: (s) => s.get().skinsOwned.length >= 27,
      reward: 1200,
    },
    {
      id: 'a-hat12',
      name: 'Millanero',
      desc: 'Compra 13 sombreros 🎩.',
      check: (s) => s.get().hatsOwned.length >= 13,
      reward: 500,
    },
    {
      id: 'a-fx12',
      name: 'Galería de Luz',
      desc: 'Compra 13 estelas ✨.',
      check: (s) => s.get().fxOwned.length >= 13,
      reward: 500,
    },
    {
      id: 'a-map10',
      name: 'Topógrafo',
      desc: 'Desbloquea 11 mapas 🗺️.',
      check: (s) => s.get().mapsOwned.length >= 11,
      reward: 600,
    },
    {
      id: 'a-map15',
      name: 'Cartógrafo Real',
      desc: 'Desbloquea 16 mapas 🗺️.',
      check: (s) => s.get().mapsOwned.length >= 16,
      reward: 1000,
    },
    {
      id: 'a-tool20',
      name: 'Constructor',
      desc: 'Usa 20 herramientas 🎒.',
      check: (s) => (s.get().stats.toolsUsed || 0) >= 20,
      reward: 400,
    },
    {
      id: 'a-tool40',
      name: 'Mano de Maestro',
      desc: 'Usa 40 herramientas 🎒.',
      check: (s) => (s.get().stats.toolsUsed || 0) >= 40,
      reward: 900,
    },
    {
      id: 'a-mix20',
      name: 'Todo en Uno',
      desc: 'Usa 20 herramientas distintas.',
      check: (s) => (s.get().stats.toolTypes || []).length >= 20,
      reward: 800,
    },
    {
      id: 'a-upg40',
      name: 'Ingeniero Jefe',
      desc: 'Mejora herramientas 40 veces ⭐.',
      check: (s) => (s.get().stats.upgs || 0) >= 40,
      reward: 800,
    },
    {
      id: 'a-lv25',
      name: 'Maestro del Cielo',
      desc: 'Alcanza el nivel 25 de jugador.',
      check: (s) => s.get().level >= 25,
      reward: 1200,
    },
    {
      id: 'a-lv40',
      name: 'Leyenda Viviente',
      desc: 'Alcanza el nivel 40 de jugador.',
      check: (s) => s.get().level >= 40,
      reward: 2500,
    },
    {
      id: 'a-pipes2000',
      name: 'Dominio Total',
      desc: 'Cruza 2.000 obstáculos en total.',
      check: (s) => s.get().stats.pipes >= 2000,
      reward: 1000,
    },
    {
      id: 'a-dist10k',
      name: 'Aeroespacial',
      desc: 'Vuela 10.000 metros en total.',
      check: (s) => s.get().stats.dist >= 10000,
      reward: 1500,
    },
    {
      id: 'a-coins10k',
      name: 'Millonario',
      desc: 'Consigue 10.000 monedas en total.',
      check: (s) => s.get().coinsEarned >= 10000,
      reward: 2000,
    },
    {
      id: 'a-spend10k',
      name: 'Magnate de la Tienda',
      desc: 'Gasta 10.000 monedas 🛒.',
      check: (s) => (s.get().stats.spent || 0) >= 10000,
      reward: 2000,
    },
    {
      id: 'a-flights500',
      name: 'Píonero',
      desc: 'Completa 500 partidas.',
      check: (s) => s.get().stats.flights >= 500,
      reward: 1500,
    },
    {
      id: 'a-seed100',
      name: 'Jardinero Eterno',
      desc: 'Juega 100 Semillas diarias 🌱.',
      check: (s) => (s.get().stats.seedDays || 0) >= 100,
      reward: 1500,
    },
    {
      id: 'a-streak30',
      name: 'Hábito',
      desc: 'Consigue una racha diaria de 30 🔥.',
      check: (s) => (s.get().dailyStreak || 0) >= 30,
      reward: 2000,
    },
  ];

  const DIFFS = [
    {
      id: 'easy',
      name: 'Fácil',
      gapMul: 1.15,
      speedMul: 0.85,
      gravityMul: 0.9,
      spawnMul: 1.1,
      coinMul: 1,
    },
    {
      id: 'normal',
      name: 'Normal',
      gapMul: 1.0,
      speedMul: 1.0,
      gravityMul: 1.0,
      spawnMul: 1.0,
      coinMul: 1,
    },
    {
      id: 'hard',
      name: 'Difícil',
      gapMul: 0.85,
      speedMul: 1.2,
      gravityMul: 1.12,
      spawnMul: 0.9,
      coinMul: 1.5,
    },
    {
      id: 'insane',
      name: 'Loco',
      gapMul: 0.7,
      speedMul: 1.35,
      gravityMul: 1.25,
      spawnMul: 0.8,
      coinMul: 2,
    },
  ];

  function getSkin(id) {
    if (id && id.length > 5 && id.slice(-5) === '-gold') {
      const base = SKINS.find((s) => s.id === id.slice(0, -5));
      if (base) return makeGold(base);
    }
    return SKINS.find((s) => s.id === id) || SKINS[0];
  }
  function getHat(id) {
    return HATS.find((h) => h.id === id) || null;
  }
  function getFx(id) {
    return EFFECTS.find((e) => e.id === id) || EFFECTS[0];
  }
  function getMap(id) {
    return MAPS.find((m) => m.id === id) || MAPS[0];
  }
  function getDiff(id) {
    return DIFFS.find((d) => d.id === id) || DIFFS[1];
  }
  function getAch(id) {
    return ACH.find((a) => a.id === id) || null;
  }
  // Un artículo exclusivo solo puede obtenerse desde el Pase Prémium.
  function isExclusive(o) {
    return !!(o && o.exclusive);
  }
  // Exclusivo de origen o por decisión del panel. Sigue siéndolo aunque el panel
  // lo ponga a la venta: así nunca se mezcla con los normales.
  function isSpecial(o) {
    return !!(o && (o.exclusive || o.theme || FACTORY_SPECIAL.has(o.id)));
  }
  // Reservado: solo aparece en el juego cuando el panel lo entrega o lo vende.
  function isReserved(o) {
    return !!(o && (o.origin === 'admin' || (o.exclusive && !FACTORY_SPECIAL.has(o.id))));
  }
  // De dónde sale un artículo que no se vende, para mostrarlo en el juego y el panel.
  function originOf(o) {
    if (!o) return '';
    const se = SEASONS.find((x) => x.id === o.origin);
    if (se) return se.icon + ' Pase de ' + se.name;
    const th = themeById(o.theme || o.origin);
    if (th) return th.icon + ' Evento de ' + th.name;
    if (o.origin === 'evento') return '🏅 Eventos especiales';
    if (o.origin === 'admin') return '💎 Edición exclusiva';
    if (!isExclusive(o)) return isSpecial(o) ? '💎 Exclusivo' : '';
    return FACTORY_PREMIUM.has(o.id) ? '🎫 Pase Prémium' : '💎 Exclusivo';
  }
  const RARITY_BY_TIER = {
    common: 'Común',
    uncommon: 'Poco común',
    rare: 'Raro',
    special: 'Especial',
  };
  function rarityOf(o) {
    if (!o) return 'Común';
    if (o.rarity) return o.rarity.charAt(0).toUpperCase() + o.rarity.slice(1);
    if (o.theme) return 'Temporada';
    if (isExclusive(o)) return 'Exclusiva';
    return RARITY_BY_TIER[ECONOMY.tier(o.basePrice || o.price || 0)] || 'Común';
  }
  // Clave en minúsculas (sin acentos) para usar como clase CSS: common/uncommon/rare/special/exclusive.
  function rarityKey(o) {
    if (!o) return 'common';
    if (isExclusive(o)) return 'exclusive';
    if (o.rarity) return String(o.rarity).toLowerCase();
    return ECONOMY.tier(o.basePrice || o.price || 0);
  }
  // true si el ítem se habilitó justo en la semana actual (para la insignia "Nuevo").
  function isNewThisWeek(o) {
    return !!(o && o.week && o.week === curWeek() && isUnlocked(o));
  }
  // Acepta el id ('tool-magnet') o la clave interna ('magnet') indistintamente.
  function getTool(id) {
    return TOOLS.find((t) => t.id === id) || TOOLS.find((t) => t.key === id) || null;
  }

  /* Misiones diarias/semanales: metric recibe el estado SAVE y devuelve progreso */
  const MISSIONS = [
    {
      id: 'm-fly',
      name: 'Zumo del Aire',
      desc: 'Vuela 300 metros',
      target: 300,
      metric: (s) => s.get().stats.dist,
      reward: 60,
      weekly: false,
    },
    {
      id: 'm-coins',
      name: 'Cazarrecompensas',
      desc: 'Recoge 40 monedas',
      target: 40,
      metric: (s) => s.get().stats.coinsGot,
      reward: 50,
      weekly: false,
    },
    {
      id: 'm-pipes',
      name: 'Slalom entre Tubos',
      desc: 'Cruza 35 tubos',
      target: 35,
      metric: (s) => s.get().stats.pipes,
      reward: 65,
      weekly: false,
    },
    {
      id: 'm-enemy',
      name: 'Radar de Enemigos',
      desc: 'Esquiva 20 enemigos',
      target: 20,
      metric: (s) => s.get().stats.enemiesGot,
      reward: 55,
      weekly: false,
    },
    {
      id: 'm-w-week',
      name: 'Semana Épica',
      desc: 'Vuela 2.500 metros esta semana',
      target: 2500,
      metric: (s) => s.get().stats.dist,
      reward: 300,
      weekly: true,
    },
    {
      id: 'm-w-2026',
      name: 'Retro Récord',
      desc: 'Cruza 500 tubos esta semana',
      target: 500,
      metric: (s) => s.get().stats.pipes,
      reward: 250,
      weekly: true,
    },
    {
      id: 'm-w-nohit',
      name: 'Intocable',
      desc: 'Vuela 3.000 m sin tocar nada esta semana',
      target: 3000,
      metric: (s) => s.get().stats.maxDistNoHit,
      reward: 400,
      weekly: true,
    },
    {
      id: 'm-w-duel',
      name: 'Peleas Aéreos',
      desc: 'Gana 8 Duelos esta semana 🆚',
      target: 8,
      metric: (s) => s.get().stats.duelWins,
      reward: 350,
      weekly: true,
    },
    {
      id: 'm-w-mp',
      name: 'Rivales del Cielo',
      desc: 'Juega 5 carreras online esta semana',
      target: 5,
      metric: (s) => s.get().stats.mpMatches || 0,
      reward: 350,
      weekly: true,
    },
    {
      id: 'm-w-mpwin',
      name: 'Invicto Online',
      desc: 'Gana 3 carreras online esta semana',
      target: 3,
      metric: (s) => s.get().stats.mpWins || 0,
      reward: 450,
      weekly: true,
    },
    {
      id: 'm-w-zen',
      name: 'Respira',
      desc: 'Acumula 1.500 m en modo Zen esta semana 🧘',
      target: 1500,
      metric: (s) => s.get().stats.zenBest,
      reward: 300,
      weekly: true,
    },
    {
      id: 'm-powers',
      name: 'Glotón',
      desc: 'Recoge 8 power-ups',
      target: 8,
      metric: (s) => s.get().stats.powersGot,
      reward: 70,
      weekly: false,
    },
    {
      id: 'm-tools',
      name: 'Inventivo',
      desc: 'Usa 3 herramientas distintas',
      target: 3,
      metric: (s) => (s.get().stats.toolTypes || []).length,
      reward: 55,
      weekly: false,
    },
    {
      id: 'm-boss',
      name: 'Cazador',
      desc: 'Derrota a 2 Jefes 👹',
      target: 2,
      metric: (s) => s.get().stats.bossDefeated,
      reward: 90,
      weekly: false,
    },
    {
      id: 'm-gems',
      name: 'Buscatesoros',
      desc: 'Recoge 5 💎',
      target: 5,
      metric: (s) => s.get().stats.gemsGot,
      reward: 60,
      weekly: false,
    },
    /* ---- AMPLIACIÓN 3.3.3: más misiones diarias ---- */
    {
      id: 'm-flight',
      name: 'Despegue Diario',
      desc: 'Completa 1 vuelo',
      target: 1,
      metric: (s) => s.get().stats.flights,
      reward: 40,
      weekly: false,
    },
    {
      id: 'm-dist2',
      name: 'Paseo Matutino',
      desc: 'Vuela 150 metros',
      target: 150,
      metric: (s) => s.get().stats.dist,
      reward: 45,
      weekly: false,
    },
    {
      id: 'm-coins2',
      name: 'Bolsillos Llenos',
      desc: 'Recoge 80 monedas',
      target: 80,
      metric: (s) => s.get().stats.coinsGot,
      reward: 70,
      weekly: false,
    },
    {
      id: 'm-pipes2',
      name: 'Doble Slalom',
      desc: 'Cruza 60 tubos',
      target: 60,
      metric: (s) => s.get().stats.pipes,
      reward: 75,
      weekly: false,
    },
    {
      id: 'm-mega2',
      name: 'Pepitas de Oro',
      desc: 'Recoge 2 monedas de oro 🪙',
      target: 2,
      metric: (s) => s.get().stats.megaGot,
      reward: 80,
      weekly: false,
    },
    {
      id: 'm-chain2',
      name: 'Cerezas al Vuelo',
      desc: 'Recoge 5 monedas de cadena 🍒',
      target: 5,
      metric: (s) => s.get().stats.chainGot,
      reward: 65,
      weekly: false,
    },
    {
      id: 'm-bats2',
      name: 'Nocturno',
      desc: 'Esquiva 5 murciélagos 🦇',
      target: 5,
      metric: (s) => s.get().stats.batsGot,
      reward: 60,
      weekly: false,
    },
    {
      id: 'm-xc2',
      name: 'Doble o Nada',
      desc: 'Recoge 3 poderes de doble monedas',
      target: 3,
      metric: (s) => s.get().stats.xcGot,
      reward: 70,
      weekly: false,
    },
    {
      id: 'm-shield2',
      name: 'Blindaje Diario',
      desc: 'Absorbe 2 choques con el escudo 🛡️',
      target: 2,
      metric: (s) => s.get().stats.shieldAbsorbed,
      reward: 75,
      weekly: false,
    },
    {
      id: 'm-giant2',
      name: 'Pasos de Gigante',
      desc: 'Pasa 5 tuberías gigantes 🌋',
      target: 5,
      metric: (s) => s.get().stats.giantPassed,
      reward: 80,
      weekly: false,
    },
    {
      id: 'm-tools2',
      name: 'Manitas del Día',
      desc: 'Usa 5 herramientas',
      target: 5,
      metric: (s) => s.get().stats.toolsUsed,
      reward: 70,
      weekly: false,
    },
    {
      id: 'm-chal',
      name: 'Desafío del Día',
      desc: 'Juega el desafío diario 🌙',
      target: 1,
      metric: (s) => s.get().stats.challengePlayed,
      reward: 90,
      weekly: false,
    },
    /* ---- AMPLIACIÓN 3.3.3: más misiones semanales ---- */
    {
      id: 'm-w-coins',
      name: 'Saco Semanal',
      desc: 'Recoge 500 monedas esta semana',
      target: 500,
      metric: (s) => s.get().stats.coinsGot,
      reward: 350,
      weekly: true,
    },
    {
      id: 'm-w-mega',
      name: 'Fiebre del Oro',
      desc: 'Recoge 15 monedas de oro 🪙 esta semana',
      target: 15,
      metric: (s) => s.get().stats.megaGot,
      reward: 400,
      weekly: true,
    },
    {
      id: 'm-w-gems',
      name: 'Colección de Gemas',
      desc: 'Recoge 20 💎 esta semana',
      target: 20,
      metric: (s) => s.get().stats.gemsGot,
      reward: 400,
      weekly: true,
    },
    {
      id: 'm-w-boss',
      name: 'Cazador Semanal',
      desc: 'Derrota 5 Jefes 👹 esta semana',
      target: 5,
      metric: (s) => s.get().stats.bossDefeated,
      reward: 450,
      weekly: true,
    },
    {
      id: 'm-w-tools',
      name: 'Taller Semanal',
      desc: 'Usa 25 herramientas esta semana',
      target: 25,
      metric: (s) => s.get().stats.toolsUsed,
      reward: 400,
      weekly: true,
    },
    {
      id: 'm-w-enem',
      name: 'Escuadrón',
      desc: 'Esquiva 80 enemigos esta semana',
      target: 80,
      metric: (s) => s.get().stats.enemiesGot,
      reward: 350,
      weekly: true,
    },
    {
      id: 'm-w-wind',
      name: 'Viento Semanal',
      desc: 'Cruza 10 tramos de viento 💨 esta semana',
      target: 10,
      metric: (s) => s.get().stats.windZones,
      reward: 350,
      weekly: true,
    },
    {
      id: 'm-w-giant',
      name: 'Cazagigantes Semanal',
      desc: 'Pasa 25 tuberías gigantes 🌋 esta semana',
      target: 25,
      metric: (s) => s.get().stats.giantPassed,
      reward: 400,
      weekly: true,
    },
    {
      id: 'm-w-time',
      name: 'Horas de Vuelo',
      desc: 'Acumula 30 minutos de vuelo esta semana',
      target: 1800,
      metric: (s) => s.get().stats.timePlayed,
      reward: 450,
      weekly: true,
    },
    {
      id: 'm-w-shield',
      name: 'Muralla',
      desc: 'Absorbe 8 choques con el escudo 🛡️',
      target: 8,
      metric: (s) => s.get().stats.shieldAbsorbed,
      reward: 400,
      weekly: true,
    },
    /* ---- AMPLIACIÓN 3.14.0: más misiones diarias y semanales ---- */
    {
      id: 'm-windday',
      name: 'Racha de Viento',
      desc: 'Cruza 4 tramos de viento 💨',
      target: 4,
      metric: (s) => s.get().stats.windZones,
      reward: 65,
      weekly: false,
    },
    {
      id: 'm-ghostday',
      name: 'Fantasma Veloz',
      desc: 'Cruza 6 tuberías en modo fantasma 👻',
      target: 6,
      metric: (s) => s.get().stats.ghostPassed,
      reward: 70,
      weekly: false,
    },
    {
      id: 'm-manual',
      name: 'Mano Firme',
      desc: 'Usa 6 herramientas de forma manual',
      target: 6,
      metric: (s) => s.get().stats.manualUses,
      reward: 60,
      weekly: false,
    },
    {
      id: 'm-replay',
      name: 'Espectador',
      desc: 'Mira 2 repeticiones de tus vuelos 🎬',
      target: 2,
      metric: (s) => s.get().stats.replaysWatched,
      reward: 45,
      weekly: false,
    },
    {
      id: 'm-w-fenix',
      name: 'Ave Fénix',
      desc: 'Revive con la Reliquia Fénix 3 veces esta semana 🔥',
      target: 3,
      metric: (s) => s.get().stats.fenixUsed,
      reward: 320,
      weekly: true,
    },
    {
      id: 'm-w-weekend',
      name: 'Guerrero de Fin de Semana',
      desc: 'Vuela 4 veces en fin de semana 🎉',
      target: 4,
      metric: (s) => s.get().stats.weekendRuns,
      reward: 300,
      weekly: true,
    },
    /* ---- v3.5.0: misiones ESPECIALES (no rotan, recompensas grandes) ---- */
    {
      id: 'm-s-kills',
      name: 'Verdugo del Cielo',
      desc: 'Elimina 100 enemigos en Rompe récords 🎯',
      target: 100,
      metric: (s) => s.get().stats.recordKills || 0,
      reward: { coins: 600, parts: 3 },
      special: true,
    },
    {
      id: 'm-s-survive',
      name: 'Superviviente',
      desc: 'Aguanta 120 s en una carrera online 🌐',
      target: 120,
      metric: (s) => s.get().stats.mpSurvivalBest || 0,
      reward: { coins: 750, parts: 4 },
      special: true,
    },
    {
      id: 'm-s-record',
      name: 'Rompe Récords',
      desc: 'Alcanza un récord de 25 eliminaciones 🎯',
      target: 25,
      metric: (s) => s.get().stats.recordBest || 0,
      reward: { coins: 500, item: 'fenix', n: 1 },
      special: true,
    },
    {
      id: 'm-s-champ',
      name: 'Leyenda Online',
      desc: 'Gana 25 carreras online 🌐',
      target: 25,
      metric: (s) => s.get().stats.mpWins || 0,
      reward: { coins: 1000, item: 'shield', n: 2 },
      special: true,
    },
  ];

  /* Temporada 2026 🗓: recompensas por XP acumulada (misma XP del jugador) */
  // 3.14.0: umbrales +20 % para que la escalera de Temporada cueste más XP.
  const SEASON_TIERS = [
    { xp: 0, reward: { coins: 50 } },
    { xp: 300, reward: { item: 'magnet', n: 1 } },
    { xp: 600, reward: { coins: 80 } },
    { xp: 900, reward: { item: 'luck', n: 1 } },
    { xp: 1200, reward: { item: 'shield', n: 1 } },
    { xp: 1450, reward: { coins: 120 } },
    { xp: 1800, reward: { item: 'ghost', n: 1 } },
    { xp: 2160, reward: { item: 'treasure', n: 1 } },
    { xp: 2640, reward: { coins: 180 } },
    { xp: 3240, reward: { item: 'boost', n: 1 } },
    { xp: 3840, reward: { item: 'turbo', n: 1 } },
    { xp: 4800, reward: { coins: 300 } },
    { xp: 6000, reward: { item: 'combo', n: 2 } },
    { xp: 7800, reward: { coins: 500 } },
  ];
  // Copia de los niveles originales: para restaurarlos si el panel quita su
  // configuración de temporada (ver applyAdminSeason).
  const SEASON_TIERS_DEFAULT = SEASON_TIERS.map((t) => ({
    xp: t.xp,
    reward: t.reward,
  }));

  /* Contenido semanal: cada semana se habilitan 2 ítems nuevos en su sección.
   El reloj arranca el lunes 21 sep 2026 (v2.0) y avanza 1 semana cada 7 días. */
  const CONTENT_EPOCH = new Date(2026, 8, 21);
  function curWeek(d) {
    const now = d || new Date();
    const ms = now.getTime() - CONTENT_EPOCH.getTime();
    if (ms < 0) return 1;
    return Math.floor(ms / (7 * 864e5)) + 1;
  }
  function isUnlocked(o, d) {
    return !o.week || o.week <= curWeek(d);
  }
  function weekLabel(o) {
    return o.week ? 'Semana ' + o.week : null;
  }

  /* Temporadas del año (el Pase rota automáticamente según la fecha real) */
  const SEASON_ORDER = ['winter', 'spring', 'summer', 'autumn'];
  const SEASONS = [
    {
      id: 'winter',
      name: 'Invierno',
      icon: '❄️',
      accent: '#7bd8f6',
      months: 'dic – feb',
      pass: { icon: '🎿', name: 'Pase Cuaternario' },
    },
    {
      id: 'spring',
      name: 'Primavera',
      icon: '🌸',
      accent: '#ff9ce6',
      months: 'mar – may',
      pass: { icon: '🌷', name: 'Pase Florecer' },
    },
    {
      id: 'summer',
      name: 'Verano',
      icon: '☀️',
      accent: '#ffd54f',
      months: 'jun – ago',
      pass: { icon: '🏖️', name: 'Pase Solsticio' },
    },
    {
      id: 'autumn',
      name: 'Otoño',
      icon: '🍂',
      accent: '#ffab40',
      months: 'sep – nov',
      pass: { icon: '🎃', name: 'Pase Cosecha' },
    },
  ];

  function seasonIndex(d) {
    const m = (d || new Date()).getMonth();
    if (m >= 11 || m <= 1) return 0; /* dic – feb */
    if (m <= 4) return 1; /* mar – may */
    if (m <= 7) return 2; /* jun – ago */
    return 3; /* sep – nov */
  }
  function seasonKey(d) {
    const now = d || new Date();
    return now.getFullYear() + '-' + SEASON_ORDER[seasonIndex(now)];
  }
  function seasonInfo(d) {
    const base = SEASONS[seasonIndex(d)];
    const m = ADMIN_SEASON && ADMIN_SEASON.meta;
    if (!m) return base;
    // Lo que el panel deje vacío conserva el valor de fábrica.
    return Object.assign({}, base, {
      name: m.name || base.name,
      icon: m.icon || base.icon,
      accent: /^#[0-9a-f]{3,8}$/i.test(m.accent || '') ? m.accent : base.accent,
      months: m.months || base.months,
      pass: { icon: base.pass.icon, name: m.passName || base.pass.name },
    });
  }

  /* Pase rotativo: más niveles, umbrales más altos y más recompensas por temporada
   * 3.3.3: umbrales +14 % para que las recompensas cuesten un poco más. */
  /* 3.14.0: umbrales +20 % (sobre los ya subidos +14 % en 3.3.3) para que
   * las recompensas del pase cuesten más XP y tarden más en conseguirse. */
  const PASS_XP = [
    0, 280, 620, 1030, 1510, 2050, 2670, 3350, 4100, 4930, 5810, 6770, 7800, 8890, 10050, 11270,
    12580, 13960, 15410, 16920,
  ];
  const PASS_COINS = [60, 100, 160, 220, 300, 400, 1000]; // 7 recompensas de monedas (incluye la tier final)
  /* Pool de herramientas que puede regalar el Pase (incluye las nuevas de las semanas) */
  const PASS_ITEMS = [
    'magnet',
    'luck',
    'slow',
    'boost',
    'treasure',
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
    'titan',
    'fenix',
    'bateria',
    'cris',
  ];
  /* Recompensa cosmética especial de cada temporada (sombrero / estela) */
  const SEASON_BONUS = [
    { hat: 'hat-duende', fx: 'fx-nevada' }, // invierno
    { hat: 'hat-girasol', fx: 'fx-limo' }, // primavera
    { hat: 'hat-estrellita', fx: 'fx-galactico' }, // verano
    { hat: 'hat-banda2', fx: 'fx-coral' }, // otoño
  ];
  /* Artículos exclusivos de cada pase (v3.33), en el orden en que se entregan. */
  const PASS_SETS = [
    { free: 'x-copito', skins: ['x-lince', 'x-yelmo', 'x-aurorix', 'x-nova-hielo'], hats: ['hx-nube', 'hx-kabuto', 'hx-tiara-hielo'], fx: ['fxx-cristal', 'fxx-polar', 'fxx-ventisca'], tool: 'glaciar', maps: ['x-glaciar', 'premium'], old: { skin: 'p-aurora', hat: 'hat-aurora', fx: 'fx-prisma' } },
    { free: 'x-brote', skins: ['x-druida', 'x-colmena', 'x-florea', 'x-iris'], hats: ['hx-duende', 'hx-laurel', 'hx-corona-flores'], fx: ['fxx-hojas', 'fxx-melodia', 'fxx-petalos'], tool: 'primavera', maps: ['x-hanami', 'premium2'], old: { skin: 'p-eterna', hat: 'hat-corona-eterna', fx: 'fx-cuasar' } },
    { free: 'x-coco', skins: ['x-tiburin', 'x-capitan', 'x-solaris', 'x-abisal'], hats: ['hx-paja', 'hx-tricornio', 'hx-sol'], fx: ['fxx-espuma', 'fxx-tesoro', 'fxx-llamarada'], tool: 'solar', maps: ['x-atolon', 'premium'], old: { skin: 'p-crono', hat: 'hat-cosmico', fx: 'fx-supernova' } },
    { free: 'x-bellota', skins: ['x-corvus', 'x-zorro-brasa', 'x-ambar', 'x-umbra'], hats: ['hx-chistera', 'hx-astas', 'hx-umbra'], fx: ['fxx-plumas', 'fxx-hojarasca', 'fxx-rayo'], tool: 'umbra', maps: ['x-ocaso', 'premium2'], old: { skin: 'p-sombra', hat: 'hat-sello-estelar', fx: 'fx-prisma' } },
  ];
  // Los pases con exclusivos por temporada empiezan el 1 de enero de 2027. El
  // que ya estaba en curso no cambia: los niveles cobrados se guardan por
  // número, y cambiarle los premios dejaría a su dueño sin poder cobrarlos.
  const PASS_SETS_FROM = new Date(2027, 0, 1).getTime();
  function passSet(d) {
    d = d || new Date();
    return d.getTime() >= PASS_SETS_FROM ? PASS_SETS[seasonIndex(d)] : null;
  }
  /* Niveles de herramienta del Pase: 9 de 20 (uno de cada dos desde el 2) */
  const PASS_ITEM_LEVELS = [2, 4, 6, 8, 10, 12, 14, 16, 18];

  /* Temporada armada desde el panel de admin (anula los niveles generados
   * automáticamente mientras haya una configuración válida en Firestore). */
  let ADMIN_SEASON = null;
  function cleanAdminTiers(arr) {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (t) =>
          t && typeof t.xp === 'number' && t.xp >= 0 && t.reward && typeof t.reward === 'object',
      )
      .map((t) => ({ xp: t.xp, reward: t.reward }))
      .sort((a, b) => a.xp - b.xp);
  }
  function applyAdminSeason(doc) {
    if (!doc) {
      ADMIN_SEASON = null;
      SEASON_TIERS.length = 0;
      SEASON_TIERS_DEFAULT.forEach((t) => SEASON_TIERS.push(t));
      return;
    }
    const tiers = cleanAdminTiers(doc.tiers);
    const premiumTiers = cleanAdminTiers(doc.premiumTiers);
    const seasonTiers = cleanAdminTiers(doc.seasonTiers);
    ADMIN_SEASON = {
      tiers: tiers.length ? tiers : null,
      premiumTiers: premiumTiers.length ? premiumTiers : null,
      meta: {
        key: doc.key,
        name: doc.name,
        passName: doc.passName,
        icon: doc.icon,
        accent: doc.accent,
        months: doc.months,
        year: doc.year,
        premiumPrice: doc.premiumPrice,
      },
    };
    // SEASON_TIERS se lee como propiedad fija del objeto exportado, así que
    // se muta el mismo array en lugar de reemplazar la referencia. Si el
    // panel no define niveles propios, se restauran los de fábrica.
    SEASON_TIERS.length = 0;
    (seasonTiers.length ? seasonTiers : SEASON_TIERS_DEFAULT).forEach((t) => SEASON_TIERS.push(t));
  }
  function getAdminSeasonMeta() {
    return (ADMIN_SEASON && ADMIN_SEASON.meta) || null;
  }
  function passTiers(d) {
    if (ADMIN_SEASON && ADMIN_SEASON.tiers) return ADMIN_SEASON.tiers;
    const si = seasonIndex(d);
    const tiers = [];
    let coinI = 0,
      itemI = 0;
    PASS_XP.forEach((xp, idx) => {
      if (idx === 1) {
        // la tier 2 regala el cosmético de la temporada
        tiers.push({
          xp,
          reward: si % 2 === 0 ? { hat: SEASON_BONUS[si].hat } : { fx: SEASON_BONUS[si].fx },
        });
      } else if (PASS_ITEM_LEVELS.indexOf(idx) !== -1) {
        // stride 4 para repartir las 20 herramientas entre las 4 temporadas (5 por temporada)
        const it = PASS_ITEMS[(itemI * 4 + si) % PASS_ITEMS.length];
        tiers.push({
          xp,
          reward: { item: it, n: idx >= 16 ? 3 : idx >= 8 ? 2 : 1 },
        });
        itemI++;
      } else if (idx === 5) {
        tiers.push({ xp, reward: { parts: 2 } });
      } else if (idx === 11) {
        tiers.push({ xp, reward: { shields: 2 } });
      } else if (idx === 15) {
        tiers.push({ xp, reward: { parts: 4 } });
      } else {
        tiers.push({ xp, reward: { coins: PASS_COINS[coinI++] } });
      }
    });
    // El último nivel gratuito también entrega un ave exclusiva.
    const set = passSet(d);
    if (set) tiers[tiers.length - 1].reward.skin = set.free;
    return tiers;
  }

  /* Pase de Vuelo base (referencia: primavera), se usa passTiers() en runtime */
  const PASS_TIERS = passTiers(new Date(2026, 2, 15));

  /* ------------------------------------------------------------------
   * PASE PRÉMIUM (segunda línea por temporada)
   * Se desbloquea con monedas del juego, dura la temporada actual y sus
   * recompensas son EXCLUSIVAS: no se venden en tienda ni salen en cajas.
   * ------------------------------------------------------------------ */
  const PASS_PREMIUM_PRICE = 6000;
  // Precio vigente: el que fija el panel para la temporada o el de fábrica.
  function passPremiumPrice() {
    const p = Number(ADMIN_SEASON && ADMIN_SEASON.meta && ADMIN_SEASON.meta.premiumPrice);
    return p > 0 ? Math.floor(p) : PASS_PREMIUM_PRICE;
  }
  function passPremiumTiers(d) {
    if (ADMIN_SEASON && ADMIN_SEASON.premiumTiers) return ADMIN_SEASON.premiumTiers;
    const set = passSet(d);
    if (set) {
      const rewards = [
        { coins: 200 }, { skin: set.skins[0] }, { hat: set.hats[0] }, { fx: set.fx[0] }, { parts: 3 },
        { map: set.maps[0] }, { item: 'legend', n: 1 }, { hat: set.hats[1] }, { fx: set.fx[1] }, { skin: set.skins[1] },
        { item: set.tool, n: 2 }, { hat: set.old.hat }, { skin: set.old.skin }, { fx: set.old.fx }, { skin: set.skins[2] },
        { hat: set.hats[2] }, { fx: set.fx[2] }, { map: set.maps[1] }, { skin: set.skins[3] }, { coins: 2500 },
      ];
      return PASS_XP.map((xp, idx) => ({ xp: xp, reward: rewards[idx] }));
    }
    return PASS_XP.map((xp, idx) => {
      let reward;
      switch (idx) {
        case 0:
          reward = { coins: 200 };
          break;
        case 1:
          reward = { skin: 'p-aurora' };
          break;
        case 2:
          reward = { hat: 'hat-corona-eterna' };
          break;
        case 3:
          reward = { fx: 'fx-prisma' };
          break;
        case 4:
          reward = { parts: 2 };
          break;
        case 5:
          reward = { map: 'premium' };
          break;
        case 6:
          reward = { item: 'legend', n: 1 };
          break;
        case 7:
          reward = { hat: 'hat-sello-estelar' };
          break;
        case 8:
          reward = { fx: 'fx-supernova' };
          break;
        case 9:
          reward = { parts: 3 };
          break;
        case 10:
          reward = { skin: 'p-sombra' };
          break;
        case 11:
          reward = { coins: 800 };
          break;
        case 12:
          reward = { skin: 'p-crono' };
          break;
        case 13:
          reward = { parts: 4 };
          break;
        case 14:
          reward = { skin: 'p-eterna' };
          break;
        case 15:
          reward = { hat: 'hat-aurora' };
          break;
        case 16:
          reward = { fx: 'fx-cuasar' };
          break;
        case 17:
          reward = { map: 'premium2' };
          break;
        case 18:
          reward = { hat: 'hat-cosmico' };
          break;
        case 19:
          reward = { coins: 2500 };
          break;
        default:
          reward = { coins: 300 };
      }
      return { xp: xp, reward: reward };
    });
  }
  const PASS_PREMIUM_TIERS = passPremiumTiers();

  /* Aplica el reequilibrio UNA vez a todo el catálogo de tienda.
   * Los precios 0 (iniciales/gratis) se conservan. */
  THEME_ITEMS.skin.forEach((k) => SKINS.push(k));
  THEME_ITEMS.hat.forEach((k) => HATS.push(k));
  THEME_ITEMS.fx.forEach((k) => EFFECTS.push(k));
  THEME_ITEMS.decor.forEach((k) => DECOR.push(k));
  const SHOP_LISTS = [SKINS, HATS, EFFECTS, MAPS, TOOLS, EGGS, DECOR];
  SHOP_LISTS.forEach((list) => {
    list.forEach((it) => {
      if (typeof it.price === 'number' && it.price > 0) {
        it.basePrice = it.price;
        it.price = ECONOMY.price(it.price);
      }
    });
  });

  // El panel de administración puede reescalar todos los precios a la vez.
  // 100 = catálogo original; 50 = mitad de precio; 200 = el doble.
  // Como la interfaz y el cobro leen `price`, un solo cambio aquí basta.
  let shopFactor = 1;
  function applyShopBase(base) {
    const b = Math.max(1, Math.min(100000, Number(base) || 100));
    shopFactor = b / 100;
    dealBatch = null;
    SHOP_LISTS.forEach((list) => {
      list.forEach((it) => {
        if (typeof it.basePrice === 'number' && it.basePrice > 0) {
          it.price = ECONOMY.price(it.basePrice * shopFactor);
        }
      });
    });
  }

  // Tipos "sencillos" cuya forma de objeto es segura de generar desde cero
  // (sin lógica de juego propia como las herramientas): el panel puede crear
  // objetos nuevos de estos tipos, además de editar los ya existentes.
  // Formas de sombrero con colores propios (js/entities.js) y dibujos de estela
  // (js/fx.js) que el panel puede elegir para un objeto nuevo o existente.
  const SKIN_TRAITS = ['cape', 'orbit', 'crystals', 'flameCrest', 'finCrest', 'crownTuft', 'antlers', 'petals', 'scarf', 'leafTail', 'circuit', 'starry', 'wingsFeather', 'foxEars', 'horns', 'tentacles', 'rainbow', 'ghost', 'sparkle', 'blush', 'dragonWings', 'butterflyWings', 'peacockTail', 'cometTail', 'jetpack', 'unicorn', 'halo', 'bunnyEars', 'shades', 'visor', 'mohawk', 'armor', 'spots', 'mustache', 'necktie', 'antennae', 'tiger', 'raptorBeak'];
  const HAT_TYPES = ['tiara', 'kabuto', 'cloud', 'laurel', 'flowers', 'jester', 'flame', 'tricorn', 'sunhat', 'topper', 'antlers', 'horned', 'pumpkin', 'ufo', 'chef', 'graduate', 'astro', 'crystal', 'cake', 'planet', 'dragon', 'sombrero', 'spartan', 'rocket', 'donut', 'castle', 'butterfly', 'tv'];
  const TRAIL_KINDS = ['streamer', 'leaf', 'bubble', 'dust', 'ember', 'flake', 'petal', 'heart', 'note', 'star5', 'coin', 'bolt', 'shard', 'plume', 'confetti', 'clover', 'gem', 'moon', 'butterfly', 'paw', 'fish', 'ring', 'flame', 'pixel', 'skull', 'arrow', 'spiral'];
  const CREATABLE_CATALOG_TYPES = ['skins', 'hats', 'effects'];
  function buildNewCatalogItem(type, id, o) {
    const base = { id, name: String(o.name || id).slice(0, 64), price: 0 };
    if (type === 'skins') {
      return Object.assign(base, {
        body: o.body || '#3a3a3a',
        wing: o.wing || '#262626',
        belly: o.belly || '#e8e8e8',
        beak: o.beak || '#ffb300',
        cheek: o.cheek || '#ff8a80',
        desc: String(o.desc || '').slice(0, 160),
      });
    }
    if (type === 'hats') {
      return Object.assign(base, { emoji: o.emoji || '🎩' });
    }
    if (type === 'effects') {
      return Object.assign(base, { color: o.color || '#ffd54f' });
    }
    return base;
  }

  // Sobrescribe precios, visibilidad, nombre/ícono/rareza de objetos
  // publicados por el panel en catalog/{type}/items/{id}. Para los tipos
  // sencillos (skins/hats/effects) también puede dar de alta objetos nuevos
  // que no existían en el código del juego; el resto solo se puede editar.
  // Valores de fábrica de todo lo que el panel puede sobrescribir. Se guardan
  // antes del primer cambio y se restauran en cada aplicación, para que borrar
  // o deshacer algo en el panel también lo deshaga en el juego.
  const CATALOG_FIELDS = [
    'price', 'basePrice', 'adminDisabled', 'name', 'rarity', 'icon', 'emoji', 'color',
    'gapMul', 'speedMul', 'gravityMul', 'spawnMul', 'coinMul',
    'exclusive', 'theme', 'body', 'wing', 'belly', 'beak', 'cheek', 'desc', 'type', 'c', 'color2', 'kind', 'stars', 'a1', 'a2',
    ...SKIN_TRAITS,
  ];
  // Exclusivos de fábrica sin temporada propia: son los del Pase Prémium clásico.
  const FACTORY_PREMIUM = new Set(
    [].concat(SKINS, HATS, EFFECTS, MAPS, TOOLS).filter((o) => o.exclusive && !o.origin).map((o) => o.id),
  );
  const FACTORY_SPECIAL = new Set(
    [].concat(SKINS, HATS, EFFECTS, MAPS, TOOLS).filter((o) => o.exclusive || o.theme).map((o) => o.id),
  );
  // Estelas que solo repetían el color de otra: cada una con su partícula.
  const TRAIL_LOOK = { 'fx-llama': 'ember', 'fx-menta2': 'leaf', 'fx-lavanda': 'petal', 'fx-cristal': 'shard', 'fx-ambar': 'bubble', 'fx-ascuas': 'ember', 'fx-magma2': 'streamer', 'fx-bronce': 'coin', 'fx-jade': 'shard', 'fx-relampago': 'bolt', 'fx-escarcha': 'flake', 'fx-supernova': 'star5' };
  EFFECTS.forEach((e) => {
    if (TRAIL_LOOK[e.id]) e.kind = TRAIL_LOOK[e.id];
  });
  HATS.forEach((h) => {
    const look = HAT_LOOK[h.id];
    if (!look) return;
    h.type = look[0];
    if (look[0] === 'emoji') h.emoji = look[1];
    else h.c = look[1];
  });
  let catalogOriginals = null;
  const EXCLUSIVE_TYPES = ['skins', 'hats', 'effects', 'maps', 'tools'];
  const HEX = /^#[0-9a-f]{6}$/i;
  function applyLook(type, it, o) {
    if (type === 'skins') {
      ['body', 'wing', 'belly', 'beak', 'cheek', 'a1', 'a2'].forEach((k) => {
        if (HEX.test(o[k] || '')) it[k] = o[k];
      });
      if (Array.isArray(o.traits)) {
        SKIN_TRAITS.forEach((k) => {
          if (o.traits.indexOf(k) !== -1) it[k] = true;
          else delete it[k];
        });
        it.a1 = it.a1 || it.wing;
        it.a2 = it.a2 || it.belly;
      }
    } else if (type === 'hats') {
      if (HAT_TYPES.indexOf(o.shape) !== -1) it.type = o.shape;
      if (Array.isArray(o.c) && o.c.length === 3 && o.c.every((x) => HEX.test(x))) it.c = o.c.slice();
    } else if (type === 'effects') {
      if (HEX.test(o.color2 || '')) it.color2 = o.color2;
      if (TRAIL_KINDS.indexOf(o.kind) !== -1) it.kind = o.kind;
      ['stars', 'rainbow'].forEach((k) => {
        if (typeof o[k] === 'boolean') it[k] = o[k];
      });
    }
    if (type !== 'maps' && o.desc) it.desc = String(o.desc).slice(0, 160);
  }
  function resetAdminCatalog() {
    if (!catalogOriginals) {
      catalogOriginals = [SKINS, HATS, EFFECTS, MAPS, TOOLS, EGGS, DECOR, ACH, MISSIONS, DIFFS].map(
        (list) => ({
          list: list,
          items: list.map((it) => ({
            it: it,
            v: CATALOG_FIELDS.map((k) => (k in it ? it[k] : undefined)),
          })),
        }),
      );
      return;
    }
    catalogOriginals.forEach((g) => {
      // Los objetos creados desde el panel salen de la lista; si siguen
      // publicados, se vuelven a crear justo después con sus datos actuales.
      const known = new Set(g.items.map((o) => o.it));
      for (let i = g.list.length - 1; i >= 0; i--) if (!known.has(g.list[i])) g.list.splice(i, 1);
      g.items.forEach((o) => {
        CATALOG_FIELDS.forEach((k, i) => {
          if (o.v[i] === undefined) delete o.it[k];
          else o.it[k] = o.v[i];
        });
        if (o.it.basePrice > 0) o.it.price = ECONOMY.price(o.it.basePrice * shopFactor);
      });
    });
  }
  // Convierte un doc de catalog/{type}/items/{id} en la entrada que consume
  // el juego. Lo usan el juego (js/cloud.js) y el panel
  // (admin/app.js), así los dos ven exactamente lo mismo.
  function catalogEntry(type, v, docId) {
    v = v || {};
    const id = String(v.id || docId).slice(0, 64);
    if (type === 'difficulties') {
      // Multiplicadores de dificultad: sin precio ni activo/inactivo, solo
      // el ajuste fino de velocidad/hueco/gravedad/aparición/monedas.
      const clampMul = (n, def) => {
        const x = Number(n);
        return isFinite(x) && x > 0 ? Math.max(0.3, Math.min(3, x)) : def;
      };
      return {
        id: id,
        gapMul: v.gapMul != null ? clampMul(v.gapMul, 1) : undefined,
        speedMul: v.speedMul != null ? clampMul(v.speedMul, 1) : undefined,
        gravityMul: v.gravityMul != null ? clampMul(v.gravityMul, 1) : undefined,
        spawnMul: v.spawnMul != null ? clampMul(v.spawnMul, 1) : undefined,
        coinMul: v.coinMul != null ? clampMul(v.coinMul, 1) : undefined,
      };
    }
    if (type === 'achievements' || type === 'missions') {
      return {
        id: id,
        enabled: v.enabled !== false,
        name: v.name ? String(v.name).slice(0, 64) : undefined,
      };
    }
    const entry = {
      id: id,
      price: Math.max(0, Math.floor(Number(v.price) || 0)),
      enabled: v.enabled !== false,
    };
    if (v.name) entry.name = String(v.name).slice(0, 64);
    if (v.rarity) entry.rarity = String(v.rarity).toLowerCase().slice(0, 16);
    if (v.icon) entry.icon = String(v.icon).slice(0, 8);
    // Campos propios de un objeto nuevo creado desde el panel (solo tienen
    // efecto si el id todavía no existe en el juego).
    if (type === 'skins') {
      ['body', 'wing', 'belly', 'beak', 'cheek'].forEach(function (k) {
        if (v[k]) entry[k] = String(v[k]).slice(0, 16);
      });
      if (v.desc) entry.desc = String(v.desc).slice(0, 160);
    } else if (type === 'hats') {
      if (v.emoji) entry.emoji = String(v.emoji).slice(0, 8);
    } else if (type === 'effects') {
      if (v.color) entry.color = String(v.color).slice(0, 16);
    }
    if (typeof v.excl === 'boolean') entry.excl = v.excl;
    // Aspecto editado a propósito en el panel (ver DAT.applyAdminCatalog).
    if (v.look === true) {
      entry.look = true;
      if (v.desc) entry.desc = String(v.desc).slice(0, 160);
      ['a1', 'a2', 'color2', 'kind', 'shape'].forEach(function (k) {
        if (v[k]) entry[k] = String(v[k]).slice(0, 16);
      });
      ['c', 'traits'].forEach(function (k) {
        if (Array.isArray(v[k])) entry[k] = v[k].slice(0, 20).map(String);
      });
      ['stars', 'rainbow'].forEach(function (k) {
        if (typeof v[k] === 'boolean') entry[k] = v[k];
      });
    }
    return entry;
  }
  function applyAdminCatalog(overrides) {
    if (!overrides || typeof overrides !== 'object') return;
    const priceLists = {
      skins: SKINS,
      hats: HATS,
      effects: EFFECTS,
      maps: MAPS,
      tools: TOOLS,
      eggs: EGGS,
      decor: DECOR,
    };
    resetAdminCatalog();
    dealBatch = null;
    Object.keys(priceLists).forEach((type) => {
      const group = overrides[type];
      if (!group || typeof group !== 'object') return;
      Object.keys(group).forEach((id) => {
        const list = priceLists[type];
        let it = list.find((x) => x.id === id || x.key === id);
        const o = group[id] || {};
        if (!it) {
          if (CREATABLE_CATALOG_TYPES.indexOf(type) === -1) return;
          // Las variantes "-gold" son exclusivas de la Caja Sorpresa (ver makeGold):
          // nunca deben poder crearse ni venderse como objeto de catálogo aparte.
          if (type === 'skins' && /-gold$/.test(id)) return;
          it = buildNewCatalogItem(type, id, o);
          list.push(it);
        }
        const p = Number(o.price);
        if (o.price != null && isFinite(p) && p > 0) {
          it.basePrice = p;
          it.price = ECONOMY.price(p * shopFactor);
        }
        if (o.enabled === false) it.adminDisabled = true;
        else if (o.enabled === true) it.adminDisabled = false;
        if (o.name) it.name = String(o.name).slice(0, 64);
        if (o.rarity) it.rarity = String(o.rarity).toLowerCase().slice(0, 16);
        if (o.icon) it.icon = String(o.icon).slice(0, 8);
        if (type === 'hats' && o.emoji) it.emoji = String(o.emoji).slice(0, 8);
        if (type === 'effects' && o.color) it.color = String(o.color).slice(0, 16);
        // Exclusivo ↔ de venta. Sin precio no se puede vender: seguiría oculto.
        if (typeof o.excl === 'boolean' && EXCLUSIVE_TYPES.indexOf(type) !== -1) {
          it.exclusive = o.excl;
          if (!o.excl) delete it.theme; // un artículo de evento también se puede poner a la venta
        }
        // El aspecto de un objeto de fábrica solo cambia si se editó a propósito
        // (look): los documentos antiguos guardaban colores de relleno.
        if (o.look === true) applyLook(type, it, o);
      });
    });
    // Logros y misiones: el panel solo puede ocultarlos/mostrarlos (no tienen
    // precio). Se guarda en adminDisabled, igual que el resto del catálogo.
    const toggleLists = { achievements: ACH, missions: MISSIONS };
    Object.keys(toggleLists).forEach((type) => {
      const group = overrides[type];
      if (!group || typeof group !== 'object') return;
      Object.keys(group).forEach((id) => {
        const it = toggleLists[type].find((x) => x.id === id);
        if (!it) return;
        const o = group[id] || {};
        if (o.enabled === false) it.adminDisabled = true;
        else if (o.enabled === true) it.adminDisabled = false;
        if (o.name) it.name = String(o.name).slice(0, 64);
      });
    });
    // Dificultades: el panel ajusta directamente los multiplicadores de
    // velocidad/hueco/gravedad/aparición/monedas de cada modo existente.
    const diffGroup = overrides.difficulties;
    if (diffGroup && typeof diffGroup === 'object') {
      Object.keys(diffGroup).forEach((id) => {
        const d = DIFFS.find((x) => x.id === id);
        if (!d) return;
        const o = diffGroup[id] || {};
        ['gapMul', 'speedMul', 'gravityMul', 'spawnMul', 'coinMul'].forEach((k) => {
          const v = Number(o[k]);
          if (o[k] != null && isFinite(v) && v > 0) d[k] = Math.max(0.3, Math.min(3, v));
        });
      });
    }
  }

  /* Álbum de hallazgos (v3.30): fauna, cielos, corrientes, mapas y aves.
   * Cada ítem se descubre jugando; cada colección da premio. */
  function albumSets() {
    // Un reservado no se anuncia: nadie podría conseguirlo por su cuenta.
    const birds = SKINS.filter((k) => !isReserved(k));
    return [
      {
        id: 'fauna',
        name: 'Fauna del cielo',
        icon: '🦋',
        items: [
          { id: 'f_butterfly', icon: '🦋', name: 'Mariposa', hint: 'Pasa cerca de una en un mapa de día' },
          { id: 'f_dragonfly', icon: '💠', name: 'Libélula', hint: 'Acércate a una cerca del agua o en el campo' },
          { id: 'f_firefly', icon: '✨', name: 'Luciérnaga', hint: 'Vuela de noche y búscalas' },
          { id: 'f_fish', icon: '🐟', name: 'Pececito', hint: 'Nada con ellos en los mapas submarinos' },
        ],
        tiers: [{ n: 4, coins: 120, parts: 0 }],
      },
      {
        id: 'clima',
        name: 'Cielos y clima',
        icon: '🌦️',
        items: [
          { id: 'w_rain', icon: '🌧️', name: 'Lluvia', hint: 'Vuela hasta que llueva' },
          { id: 'w_storm', icon: '⛈️', name: 'Tormenta', hint: 'Una lluvia fuerte con rayos' },
          { id: 'w_fog', icon: '🌫️', name: 'Niebla', hint: 'La niebla cubre el suelo' },
          { id: 'w_snow', icon: '❄️', name: 'Nevada', hint: 'En mapas fríos nieva a ratos' },
        ],
        tiers: [{ n: 4, coins: 150, parts: 1 }],
      },
      {
        id: 'aire',
        name: 'Corrientes de aire',
        icon: '🌬️',
        items: [
          { id: 'd_up', icon: '⬆️', name: 'Corriente ascendente', hint: 'Entra en una columna que sube' },
          { id: 'd_down', icon: '⬇️', name: 'Corriente descendente', hint: 'Entra en una columna que baja' },
        ],
        tiers: [{ n: 2, coins: 80, parts: 0 }],
      },
      {
        id: 'mapas',
        name: 'Viajera de mapas',
        icon: '🗺️',
        items: MAPS.map((m) => ({ id: 'm_' + m.id, icon: m.icon || '🗺️', name: m.name, hint: 'Vuela en este mapa' })),
        tiers: [
          { n: 5, coins: 100, parts: 0 },
          { n: 12, coins: 250, parts: 1 },
          { n: MAPS.length, coins: 600, parts: 3 },
        ],
      },
      {
        id: 'aves',
        name: 'Plumas de colección',
        icon: '🐦',
        items: birds.map((k) => ({ id: 'b_' + k.id, icon: '🐤', name: k.name, hint: 'Vuela con esta ave' })),
        tiers: [
          { n: 4, coins: 100, parts: 0 },
          { n: 10, coins: 250, parts: 1 },
          { n: birds.length, coins: 600, parts: 3 },
        ],
      },
    ];
  }

  return {
    albumSets,
    SKINS,
    HATS,
    EFFECTS,
    MAPS,
    ACH,
    DIFFS,
    TOOLS,
    MISSIONS,
    PASS_TIERS,
    SEASON_TIERS,
    PASS_PREMIUM_TIERS,
    PASS_PREMIUM_PRICE,
    passPremiumPrice,
    passPremiumTiers,
    passSet,
    originOf,
    catalogEntry,
    SKIN_TRAITS,
    HAT_TYPES,
    TRAIL_KINDS,
    SEASONS,
    SEASON_ORDER,
    seasonIndex,
    seasonKey,
    seasonInfo,
    passTiers,
    applyAdminSeason,
    getAdminSeasonMeta,
    CONTENT_EPOCH,
    curWeek,
    isUnlocked,
    weekLabel,
    getSkin,
    getHat,
    getFx,
    getMap,
    getDiff,
    getAch,
    getTool,
    isExclusive,
    isSpecial,
    isReserved,
    rarityOf,
    rarityKey,
    isNewThisWeek,
    mapCfg,
    skinStats,
    boxDef,
    evolveStage,
    ECONOMY,
    applyShopBase,
    applyAdminCatalog,
    TOOL_DUR,
    TOOL_MAX_LEVEL,
    toolMaxDur,
    toolWear,
    NEST_LEVELS,
    NEST_MAX_OBJ,
    nestInfo,
    nestObjPos,
    EGGS,
    getEgg,
    eggPool,
    DECOR,
    getDecor,
    decorsByCat,
    THEMES,
    THEME_ITEMS,
    themeById,
    themeWindow,
    activeTheme,
    themeActive,
    nextTheme,
    setThemeOverride,
    skinPerk,
    birdOfMonth,
    dailyDeals,
    dealPrice,
    PERK_KINDS,
  };
})();
