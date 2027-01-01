#!/usr/bin/env node
// Mantiene android/assets/ como un espejo exacto del juego web (index.html,
// css/, js/, sw.js, manifest.webmanifest, icons/). La app Android carga
// file:///android_asset/index.html en un WebView (ver
// android/src/com/piovuelo/game/MainActivity.java): si esta carpeta se queda
// atrás, el APK publicado corre una versión vieja del juego aunque la web ya
// tenga parches de seguridad, contenido nuevo, etc. Ejecutar tras cualquier
// cambio en js/*.js, css/*, index.html o sw.js, antes de generar un nuevo APK.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DEST = path.join(ROOT, 'android', 'assets');

function copyFile(relSrc, relDest) {
  const src = path.join(ROOT, relSrc);
  const dest = path.join(ROOT, relDest || relSrc);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  console.log('  ' + relSrc + ' -> ' + path.relative(ROOT, dest));
}

function copyDir(relSrcDir, relDestDir) {
  const srcDir = path.join(ROOT, relSrcDir);
  for (const name of fs.readdirSync(srcDir)) {
    const rel = path.join(relSrcDir, name);
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) continue; // sin subcarpetas por ahora
    copyFile(rel, path.join(relDestDir || relSrcDir, name));
  }
}

console.log('Sincronizando android/assets con el juego web...');
copyFile('index.html', 'android/assets/index.html');
copyFile('sw.js', 'android/assets/sw.js');
copyFile('manifest.webmanifest', 'android/assets/manifest.webmanifest');
copyDir('js', 'android/assets/js');
copyDir('css', 'android/assets/css');
copyDir('icons', 'android/assets/icons');
// El panel dibuja los artículos con los mismos datos y el mismo código que el juego.
['data.js', 'events.js', 'tour.js', 'entities.js', 'fx.js'].forEach((f) => copyFile('js/' + f, 'admin/game/' + f));
copyFile('css/events.css', 'admin/game/events.css');
console.log('Listo.');
