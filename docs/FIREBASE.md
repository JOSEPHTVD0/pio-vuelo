# 🔥 Firebase en Pío Vuelo

La nube es **opcional**. Si `js/firebase-config.js` tiene `enabled: false`, el
juego funciona exactamente igual que antes: guarda en `localStorage` y no hace
ninguna petición de red.

Con Firebase activado se añaden cuatro cosas:

| Función | Servicio | Colección / ruta |
|---|---|---|
| Perfil y progreso | Firestore | `players/{uid}` |
| Historial de vuelos | Firestore | `players/{uid}/runs/{runId}` |
| Ranking global | Firestore | `leaderboards/global/entries/{uid}` |
| Ranking en vivo | Realtime Database | `leaderboard_live/global/{uid}` |
| Presencia (conectado) | Realtime Database | `presence/{uid}` |
| Duelos por código | Realtime Database | `duels/{code}` |
| Récord y notificaciones | Realtime Database | `records/kills`, `recordBoard`, `recordHistory`, `notifications/{uid}` |
| Backend dedicado | Cloud Functions v2 | `onKillRecord`, `sendAdminNotification`, `getAdminStatus` |
| Catálogo, temporadas, semilla diaria | Firestore (solo lectura) | `catalog`, `seasons`, `dailyChallenges` |

---

## 0. Estado actual (proyecto ya creado)

El proyecto **`pio-vuelo`** ya existe y está conectado:

| Recurso | Estado |
|---|---|
| Firestore `(default)` | Creado en `us-central1`, catálogo cargado (515 documentos) |
| Realtime Database | `pio-vuelo-default-rtdb` en `us-central1` |
| Authentication | Proveedores **Anónimo** y **Correo/contraseña** activos |
| App web | `PIO VUELO Web`, configuración en `js/firebase-config.js` |
| Reglas e índices | Desplegados con `npm run firebase:deploy` |
| Cloud Functions | Backend dedicado en `functions/` (requiere plan Blaze) |

Con esto el juego ya sincroniza perfil, ranking, presencia y duelos. Los pasos
1 a 4 quedan como referencia por si algún día creas otro proyecto o necesitas
volver a cargar el catálogo.

---

## 1. Crear el proyecto (referencia)

1. Entra en <https://console.firebase.google.com> y pulsa **Crear proyecto**.
2. Nombre sugerido: `pio-vuelo`. Puedes desactivar Google Analytics.
3. Cuando termine, abre **Compilación → Authentication → Comenzar** y activa
   los proveedores **Anónimo** y **Correo electrónico/contraseña**. El juego
   usa la sesión anónima para invitados y el correo interno derivado del
   usuario para las cuentas; el jugador nunca ve ni escribe un correo.
4. Abre **Compilación → Firestore Database → Crear base de datos**.
   Elige **modo de producción** y una ubicación cercana (por ejemplo
   `southamerica-east1` o `us-central1`).
5. Abre **Compilación → Realtime Database → Crear base de datos**.
   Elige también **modo bloqueado** (las reglas del repo abren solo lo necesario).
6. En **Descripción general → Tus apps**, pulsa el icono **Web `</>`**,
   registra la app (por ejemplo `Pío Vuelo Web`) y copia el objeto
   `firebaseConfig`.

> El plan Spark incluye Firestore, Realtime Database y Authentication, pero
> **Cloud Functions exige el plan Blaze**. Actívalo solo cuando quieras
> desplegar el backend de notificaciones; el juego sigue funcionando sin él.

---

## 2. Conectar el cliente

Abre `js/firebase-config.js` y sustituye los valores de ejemplo:

```js
window.PIO_FIREBASE = {
  enabled: true,                 // ← activa la nube
  sdkVersion: '11.0.2',
  config: {
    apiKey: 'AIza...',
    authDomain: 'pio-vuelo.firebaseapp.com',
    projectId: 'pio-vuelo',
    storageBucket: 'pio-vuelo.firebasestorage.app',
    messagingSenderId: '1234567890',
    appId: '1:1234567890:web:abcdef123456',
    databaseURL: 'https://pio-vuelo-default-rtdb.firebaseio.com'
  },
  options: {
    board: 'global',
    presence: true,
    runs: true,
    heartbeatMs: 60000
  }
};
```

`databaseURL` aparece en **Realtime Database → Datos** (pestaña superior).
Si tu base está en otra región, la URL cambia (por ejemplo
`https://pio-vuelo-default-rtdb.europe-west1.firebasedatabase.app`).

> La `apiKey` web **no es un secreto**: está pensada para ir en el navegador.
> Lo que protege los datos son las reglas. Nunca pongas aquí una cuenta de
> servicio (`serviceAccount.json`).

> **Service worker:** si ya habías abierto el juego antes de activar Firebase,
> sube el número de `CACHE` en `sw.js` (por ejemplo `piovuelo-v24`) para que el
> navegador descarte la copia antigua de `firebase-config.js`.

---

## 3. Desplegar reglas e índices

Instala la CLI una sola vez:

```powershell
npm install -g firebase-tools
firebase login
```

Comprueba que `.firebaserc` apunta a tu proyecto (por defecto `pio-vuelo`):

```powershell
firebase use --add        # elige tu proyecto y ponle el alias "default"
```

Despliega:

```powershell
firebase deploy --only firestore:rules,firestore:indexes,database
```

También puedes hacerlo desde el repo con:

```powershell
npm run firebase:deploy
```

### 3.1 Backend dedicado (Cloud Functions)

El backend vive en `functions/` y usa **Cloud Functions v2 + Admin SDK**. Es
el único componente con permiso para escribir en el buzón de otra cuenta.

| Función | Tipo | Qué hace |
|---|---|---|
| `onKillRecord` | Trigger RTDB sobre `records/kills` | Avisa al jugador anterior cuando otro supera su récord. Usa un ID determinista para no duplicar avisos si el evento se reintenta. |
| `sendAdminNotification` | Callable autenticada | Envía un aviso a cualquier `notifications/{uid}`. Exige custom claim `admin === true` o documento Firestore `admins/{uid}`. Limita a 30 avisos/minuto y guarda auditoría. |
| `getAdminStatus` | Callable autenticada | Devuelve al panel si la cuenta tiene permisos reales de backend. |

Requisitos y despliegue:

```powershell
# 1. Activa el plan Blaze en la consola de Firebase (Cloud Functions lo exige).

# 2. Instala las dependencias del backend.
cd functions
npm install
cd ..

# 3. Despliega solo las funciones.
npm run firebase:deploy:functions
# equivalente:
npx --yes firebase-tools@13 deploy --only functions --project pio-vuelo
```

El runtime es **Node.js 20** y la región **`us-central1`**
(`functionsRegion` en `js/firebase-config.js`).

Autorizar a un operador (sin claves de servicio en el navegador):

1. Abre el panel de administración y copia el **UID** que aparece bajo
   “Notificaciones”.
2. En Firestore crea el documento `admins/{UID}` con `role: "admin"`
   (o `admin: true`). Las reglas del cliente no permiten crear ese documento:
   hazlo desde la consola o con el Admin SDK.
3. Vuelve a abrir el panel y pulsa **“Comprobar backend”**: debe mostrar
   “Backend conectado ✅”. La comprobación es manual a propósito, para no
   generar errores de consola cuando Functions aún no está desplegado.

Alternativa con custom claim (Admin SDK o script propio):

```js
await getAuth().setCustomUserClaims(uid, { admin: true });
```

El JWT puede tardar hasta una hora en reflejar el claim; el documento
`admins/{uid}` se comprueba en cada llamada y no requiere esperar.

Pruebas sin emuladores (lógica pura de validación y formato):

```powershell
npm run test:functions
```

Prueba completa con emuladores (Auth, RTDB, Firestore y Functions en el puerto 5001):

```powershell
npm run test:functions:emu
```

Levanta los emuladores, ejecuta el trigger y las callables con tokens reales y
comprueba la entrega del aviso, los permisos, el ID determinista y la auditoría.
En el emulador el backend usa el mismo espacio de nombres que el cliente
(`<proyecto>-default-rtdb`), aunque `FIREBASE_CONFIG` apunte al nombre corto.

> `firebase-functions` está fijado en la rama 6.x a propósito: la 7.x rompe el
> emulador de Firebase CLI 13 con `functions.config() has been removed`. El
> aviso “outdated version” del emulador es esperado y no afecta al despliegue.

Notas de seguridad:

- El cliente **nunca** escribe en el buzón de otra cuenta. Las reglas siguen
  denegando escrituras cruzadas; el backend las evita con Admin SDK.
- El trigger valida rango de eliminaciones, UID, nombre y fecha, y no avisa si
  el récord es del mismo jugador o si no es superior al anterior.
- `sendAdminNotification` no acepta el tipo `record` desde el panel: ese tipo
  solo lo genera el trigger.
- La auditoría del backend se guarda en Firestore `adminAudit` (solo Admin SDK).
- El límite se guarda en RTDB `adminRate/{uid}` y no es accesible desde el
  cliente.

### Probar las reglas sin tocar producción

```powershell
npm run test:rules
```

Levanta los emuladores de Firestore, Realtime Database y Authentication en el
proyecto de demostración `demo-pio-vuelo`, ejecuta **89 comprobaciones** con el
SDK real del cliente (no con Admin) y los apaga al terminar. No necesita cuenta
ni credenciales de Firebase. Si no tienes la CLI instalada globalmente, el
equivalente es:

```powershell
npx --yes firebase-tools@13 emulators:exec --only firestore,database,auth `
  --project demo-pio-vuelo "node tools/firebase-rules-test.js"
```

---

## 4. Cargar catálogo y temporadas

El catálogo sale del **mismo** `js/data.js` que usa el juego, así no hay dos
listas que se puedan desincronizar.

```powershell
npm install
$env:FIREBASE_SERVICE_ACCOUNT = 'C:\ruta\a\serviceAccount.json'
$env:FIREBASE_DATABASE_URL    = 'https://pio-vuelo-default-rtdb.firebaseio.com'
npm run firebase:seed
```

Para añadir 12 récords de ejemplo y que el ranking no salga vacío:

```powershell
npm run firebase:seed:demo
```

La cuenta de servicio se descarga en **Configuración del proyecto → Cuentas de
servicio → Generar nueva clave privada**. Guárdala fuera del repo: `.gitignore`
ya bloquea `*serviceAccount*.json`.

### Alternativa: emuladores (sin crear nada en la nube)

```powershell
firebase emulators:start
# en otra terminal
npm run firebase:seed:emulator
```

Con los emuladores, en `js/firebase-config.js` usa el proyecto `pio-vuelo` y
añade `connectFirestoreEmulator`/`connectDatabaseEmulator`. La forma más
sencilla es ejecutar el juego contra el emulador con la CLI:

```powershell
firebase emulators:start --import=./.firebase-data --export-on-exit
```

---

## 5. Modelo de datos

### Firestore

#### `players/{uid}` (privado: solo su dueño)

```json
{
  "uid": "abc123",
  "name": "JugadorFenix482",
  "createdAt": "<serverTimestamp>",
  "updatedAt": "<serverTimestamp>",
  "level": 12,
  "xp": 340,
  "coins": 1250,
  "parts": 8,
  "shields": 2,
  "best": 87,
  "flights": 64,
  "pipes": 912,
  "distance": 18400,
  "coinsGot": 2100,
  "timePlayed": 5400,
  "equipped": { "skin": "classic", "hat": "", "fx": "fx-none", "map": "day" },
  "schema": 1,
  "app": "3.1"
}
```

#### `players/{uid}/runs/{runId}` (privado e inmutable)

```json
{
  "score": 42,
  "pipes": 42,
  "coins": 18,
  "dist": 640,
  "mode": "free",
  "seed": 123456789,
  "createdAt": "<serverTimestamp>",
  "verified": false
}
```

Modos válidos: `free`, `zen`, `boss`, `wind`, `challenge`, `duel`, `replay`.

#### `leaderboards/{boardId}/entries/{uid}` (lectura pública)

```json
{
  "uid": "abc123",
  "name": "JugadorFenix482",
  "best": 87,
  "last": 42,
  "games": 64,
  "level": 12,
  "updatedAt": "<serverTimestamp>"
}
```

`boardId` recomendados:

- `global`
- `daily-2026-10-30`
- `season-2026-autumn`
- `mode-free`, `mode-zen`, `mode-boss`

El cliente usa `options.board` para el tablero principal.

#### `catalog/{type}/items/{itemId}` (solo lectura)

Tipos sembrados: `skins`, `hats`, `effects`, `maps`, `tools`, `achievements`,
`missions`, `eggs`, `decor`, `difficulties`.

#### `seasons/{seasonKey}` y `seasons/current` (solo lectura)

Incluye los 14 niveles del pase gratuito, los 14 del prémium y las recompensas
de temporada.

#### `dailyChallenges/{YYYY-MM-DD}` (solo lectura)

```json
{
  "date": "2026-10-30",
  "seed": 1938475621,
  "mode": "challenge",
  "target": 30,
  "active": true
}
```

La semilla es estable por fecha, así todos los jugadores vuelan la misma
semilla sin necesidad de escribir en Firestore.

#### `config/app` (solo lectura)

Versión mínima, mantenimiento y banderas de funciones.

### Realtime Database

```text
presence/{uid}                     { name, level, online, lastSeen, board, best }
leaderboard_live/{board}/{uid}     { name, best, updatedAt }
duels/{CODE}                       { code, seed, state, createdAt, updatedAt, startAt, winner,
                                     config: { pipes, time, map, diff, tools, seedMode, seed },
                                     host: { uid, name, score, pipes, alive, finished, time },
                                     guest: { uid, name, score, pipes, alive, finished, time } | null }
records/kills                      { kills, uid, name, at }
recordBoard/{uid}                  { name, kills, at }
recordHistory/{id}                 { uid, name, kills, at }
notifications/{uid}/{id}           { type, title, body, from, fromName, record, at, read }
adminRate/{uid}                    { at: [ms...], updatedAt }        (solo Admin SDK)
```

Firestore (solo Admin SDK / backend):

```text
admins/{uid}                       { role: "admin" } | { admin: true }
adminAudit/{id}                    { action, adminUid, targetUid, title, notificationId, at }
```

Estados de duelo:

- `waiting`: sala creada, el invitado aún no ha entrado o la carrera no ha empezado.
- `playing`: el anfitrión llamó a `startDuel`; `startAt` guarda el instante (ms epoch)
  en que arranca la carrera, 3,5 s después, para que ambos clientes empiecen a la vez.
- `finished`: la sala ya tiene `winner` (`host`, `guest`, `draw` o `''`).

Reglas de la sala:

- `code` son 6 caracteres `A–Z0–9`; `createdAt`, `seed` y todo `config` son inmutables.
- `config.pipes` (1–100), `config.time` (0–3600 s, 0 = sin límite), `config.map`
  (id de `DAT.MAPS`), `config.diff` (`easy`, `normal`, `hard`, `insane`),
  `config.tools` (booleano), `config.seedMode` (`daily` o `manual`) y `config.seed`
  (1–2147483646) los fija el anfitrión al crear la sala; ambos jugadores vuelan
  exactamente esa configuración y semilla.
- Cada lado (`host`/`guest`) solo puede escribirlo su propio `uid`, y únicamente
  los campos `score`, `pipes`, `alive`, `finished` y `time`.
- El invitado puede entrar una sola vez y liberar su lado en la sala de espera;
  el anfitrión puede borrar la sala entera. Si alguien abandona durante la carrera,
  la sala pasa a `finished` con el ganador correspondiente.
- Solo el anfitrión necesita tener desbloqueado el mapa de la sala. El invitado
  puede unirse sin poseerlo y juega con el escenario y la semilla del anfitrión;
  al terminar no se le desbloquea el mapa en su colección.

---

## 6. Reglas de seguridad

- `players/**` y `runs/**`: solo el UID autenticado puede leer y escribir.
- `leaderboards/**/entries/{uid}`: lectura pública; escritura solo de la propia
  entrada y con `best`/`games` no decrecientes.
- `catalog`, `seasons`, `dailyChallenges`, `config`: lectura pública y escritura
  denegada (solo Admin SDK / consola).
- `presence/{uid}` y `leaderboard_live/{board}/{uid}`: escritura solo del propio
  UID.
- `duels/{code}`: lectura pública; escritura limitada al anfitrión y al invitado.
  Cada jugador solo puede modificar su propio lado y el progreso tiene límites
  validados. `code`, `createdAt`, `seed` y `config` no cambian una vez creados.
- `records/kills`, `recordBoard` y `recordHistory`: lectura pública; escritura
  monotónica del propio UID (nunca se puede bajar una marca ni publicar a nombre
  de otro).
- `notifications/{uid}`: solo el dueño puede leer su buzón y marcar sus avisos.
  La escritura cruzada está denegada; la entrega real la hace el backend con
  Admin SDK.
- `admins/{uid}`, `adminRate/{uid}` y `adminAudit/{id}`: sin acceso desde el
  cliente; solo Admin SDK / consola.
- Cualquier ruta no listada queda denegada.

Puedes probar las reglas con el emulador:

```powershell
firebase emulators:start --only firestore,database,auth
```

---

## 7. Qué hace `js/cloud.js`

- Carga el SDK modular **solo** si `enabled: true`.
- Inicia sesión anónima para invitados y permite crear una cuenta con usuario
  y contraseña. Al crear la cuenta se vincula la sesión anónima (mismo UID) y
  se guarda una copia completa del progreso en `accounts/{uid}`.
- Engancha `SAVE.endRun` sin tocar la lógica del juego.
- Sube cada vuelo a `players/{uid}/runs` y actualiza el ranking.
- Mantiene una cola local (`piovuelo_cloud_queue`) para vuelos sin conexión.
- Publica presencia y ranking en vivo en Realtime Database.
- Expone `window.CLOUD` para la interfaz:

```js
await CLOUD.init();
const top = await CLOUD.leaderboard('global', 25);
CLOUD.watchLeaderboard('global', rows => console.log(rows));
const room = await CLOUD.createDuel({
  pipes: 12, time: 180, map: 'day', diff: 'normal', tools: true, seedMode: 'daily'
});
await CLOUD.joinDuel(room.code);       // el invitado, desde otro dispositivo
await CLOUD.startDuel(room.code);      // solo el anfitrión
CLOUD.watchDuel(room.code, duel => console.log(duel));
await CLOUD.updateDuelProgress(room.code, { score, pipes, alive, finished, time });
await CLOUD.leaveDuel(room.code);      // libera el lado o cierra la sala
```

`createDuel` devuelve el objeto completo de la sala (con `code`), no solo el
código. `CLOUD.session().uid` identifica al jugador para saber si es `host` o
`guest`; `finishDuel(code, result)` es un alias de `updateDuelProgress` y
`updateDuelScore(code, score)` se mantiene por compatibilidad.

Backend y notificaciones:

```js
await CLOUD.submitKillRecord(20);            // publica el récord global
const top = await CLOUD.getKillBoard(10);    // clasificación por jugador

CLOUD.watchNotifications(list => console.log(list)); // buzón en tiempo real
await CLOUD.markNotificationRead(id);

const status = await CLOUD.getAdminStatus(); // { admin, backend, uid }
const res = await CLOUD.sendAdminNotification(uid, {
  type: 'admin', title: 'Aviso', body: 'Texto breve'
});
```

`watchNotifications` se inicia al cargar el juego. Los avisos nuevos se muestran
como toast y se marcan como leídos; si el jugador estaba desconectado, los verá
en la siguiente conexión. `sendAdminNotification` devuelve
`{ ok: true, id, targetUid, at }` o `{ ok: false, reason, message }` con motivos
como `permission-denied`, `unauthenticated`, `resource-exhausted` o
`invalid-argument`. El cliente no intenta escribir directamente en el buzón de
otra cuenta.

La pantalla **RÉCORDS** muestra automáticamente el ranking global cuando la
nube está configurada; si no, sigue mostrando el ranking local.

Comportamiento online:

- Solo se consultan y publican entradas con `best > 0`; las entradas vacías se
  filtran para no ensuciar la tabla.
- El top se guarda en `localStorage` bajo `piovuelo_cloud_board_v1` y se muestra
  como “última tabla” si falla la red.
- Si el navegador está offline se evita lanzar la consulta, se muestra la caché
  y el botón **Reintentar** vuelve a conectar.
- `CLOUD.retry()` reinicia la sesión tras un fallo; `CLOUD.cachedLeaderboard()` y
  `CLOUD.cachedLeaderboardAt()` exponen la caché a la interfaz.

---

## 8. Privacidad y límites

- La sesión de invitado es anónima: Firebase genera un UID aleatorio. Las
  cuentas usan un correo interno derivado del usuario (`u_…@piovuelo.local`)
  que nunca se muestra ni recibe mensajes; la contraseña la guarda Firebase.
- El nombre de una cuenta se define al crearla y ya no se puede editar desde
  el perfil. Es único a nivel global mediante `names/{clave}`. Los invitados
  usan un nombre local aleatorio no editable.
- El progreso local sigue siendo la fuente de verdad. Las cuentas guardan una
  copia completa en `accounts/{uid}` y la restauran al entrar en otro
  dispositivo. Sin cuenta, si borras los datos del sitio se pierde el vínculo
  local salvo que importes una copia JSON.
- Firestore y Realtime Database tienen cuotas gratuitas diarias. Revisa
  **Uso y facturación** antes de abrir el juego a muchos jugadores.
- Cloud Functions requiere Blaze y consume invocaciones. El límite interno de
  30 avisos/minuto por operador evita bucles accidentales desde el panel; el
  trigger solo se ejecuta cuando cambia `records/kills`.
- El buzón guarda como máximo los avisos que envíe el backend o el propio
  jugador. No se guardan correos, teléfonos ni datos personales en las
  notificaciones.
- No se guardan datos de pago: el Pase Prémium se compra con monedas del juego.

---

## 9. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| `auth/operation-not-allowed` | Falta activar Anónimo o Correo/contraseña | Authentication → Sign-in method → activa ambos |
| `permission-denied` al leer el ranking | Reglas sin desplegar | `firebase deploy --only firestore:rules` |
| `database/permission-denied` | Reglas RTDB sin desplegar | `firebase deploy --only database` |
| El ranking sale vacío | No hay entradas o falta el índice | Ejecuta `firebase:seed:demo` y revisa los índices |
| `Firebase no está conectado` | `enabled: false` o config incompleta | Revisa `js/firebase-config.js` |
| La consola muestra error de importación | SDK bloqueado por la red | El juego sigue offline; revisa `sdkVersion` o el CSP |
| `Missing or insufficient permissions` al crear perfil | El documento no cumple `firestore.rules` | Revisa que `schema` sea `1` y el nombre tenga 2–16 caracteres |
| `permission-denied` al enviar un aviso | La cuenta no es administradora del backend | Crea `admins/{uid}` en Firestore o asigna el claim `admin: true` |
| `unimplemented` / `not-found` en el panel | Functions sin desplegar | `npm run firebase:deploy:functions` |
| `resource-exhausted` al enviar avisos | Límite de 30/minuto | Espera un minuto o revisa si hay un bucle en el panel |
| El despliegue de Functions pide facturación | Proyecto en plan Spark | Activa Blaze; sin él el backend no se puede crear |

---

## 10. Próximos pasos opcionales

- **Nombres únicos:** transacción sobre `usernames/{slug}`.
- **Anti-cheat:** validar los vuelos con una Cloud Function y marcar
  `verified: true`; el ranking puede filtrar solo verificados.
- **Notificaciones push:** añadir FCM para que los avisos lleguen con la app
  cerrada; el buzón de RTDB ya guarda el mensaje.
- **App Check:** proteger Firestore/RTDB frente a clientes no oficiales.
- **Cuentas reales:** enlazar el usuario anónimo con Google/Apple para que el
  progreso viaje entre dispositivos.
