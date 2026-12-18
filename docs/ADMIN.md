# Pío Vuelo · Panel de administración independiente

El juego **ya no contiene** ningún acceso de administración: no hay PIN, gesto
de tres dedos, botón en la moneda superior ni panel oculto. Las herramientas de
gestión viven en una **app web de Firebase separada**:

- Juego: <https://pio-vuelo.web.app> (y <https://josephtvd0.github.io/pio-vuelo/>)
- Panel: <https://pio-vuelo-admin.web.app>

Ambas apps comparten el proyecto Firebase `pio-vuelo`, pero son sitios de
Hosting distintos (`pio-vuelo` y `pio-vuelo-admin`). El código del panel está en
`admin/` y **no se publica** en el sitio del juego.

## Qué puede hacer el panel

| Sección | Funciones |
| --- | --- |
| Jugadores | Buscar, editar nivel/XP/monedas/récord/vuelos/tubos/distancia, banear, eliminar, inspeccionar y reparar la copia de progreso, enviar aviso individual. |
| Rankings | Ver el ranking global, ocultar o borrar entradas (con copia en `hiddenEntries`), consultar y reiniciar el récord global de eliminaciones. |
| Economía | Multiplicadores de monedas/XP/recompensas, precio base de tienda, eventos, mantenimiento y entrega manual de monedas/XP. |
| Avisos y config | Aviso global a todos los jugadores y banner de la app (`config/app.notice`). |
| Auditoría y roles | Alta, cambio y revocación de roles (`superadmin`, `admin`, `support`), espejo en RTDB y registro inmutable en `adminAudit`. |

## Roles

La fuente de verdad es el documento de Firestore `admins/{uid}`:

```json
{
  "uid": "<UID de Firebase Auth>",
  "email": "admin@tu-dominio.com",
  "role": "superadmin",
  "active": true,
  "createdAt": 1766000000000,
  "updatedAt": 1766000000000,
  "createdBy": "<UID de quien lo creó>"
}
```

- `superadmin`: todo, incluidos cambios de roles, borrado de jugadores y
  revocación de accesos. No puede borrarse a sí mismo.
- `admin`: gestión de jugadores, rankings, economía, avisos y auditoría.
- `support`: solo lectura.

`admins/{uid}` también se replica en Realtime Database con
`{ uid, email, role, active, updatedAt }`. Las reglas de RTDB consultan ese
espejo para autorizar avisos, reseteos y cambios de roles; Firestore sigue siendo
la autoridad.

## Primer administrador (arranque manual)

Las reglas no permiten que un usuario normal se convierta en administrador. El
primer acceso se siembra una sola vez con el Admin SDK (o desde la consola de
Firebase):

1. Crea el usuario en **Authentication → Sign-in method → Correo/contraseña**.
2. Copia su UID.
3. En **Firestore → `admins`**, crea el documento con ese UID y el JSON anterior
   (`role: "superadmin"`, `active: true`).
4. En **Realtime Database → `admins/<UID>`**, crea el espejo:

   ```json
   {
     "uid": "<UID>",
     "email": "admin@tu-dominio.com",
     "role": "superadmin",
     "active": true,
     "updatedAt": 1766000000000
   }
   ```

5. Abre <https://pio-vuelo-admin.web.app> y entra con ese correo y contraseña.

Después, los roles adicionales se gestionan desde **Auditoría y roles** del
panel; el alta escribe Firestore y RTDB y queda registrada en `adminAudit`.

> Si se pierde el último superadmin, repite el paso 3 con otro UID desde la
> consola. No hay PIN ni puerta trasera dentro del juego.

## Reglas de seguridad

- Firestore: `isAdmin()` exige sesión y `admins/{uid}.active == true`;
  `canManage()` limita la escritura a `superadmin`/`admin`;
  `isSuperadmin()` protege roles y borrados. `adminAudit` es de solo creación
  (nadie puede modificar o borrar una entrada).
- RTDB: el nodo `admins/{uid}` solo lo puede escribir un superadmin activo. Un
  administrador activo puede escribir en buzones ajenos (`notifications/{uid}`)
  y reiniciar `records/kills`; un jugador normal no puede borrar ese récord.
- El juego solo usa autenticación anónima y sus reglas de siempre. El panel usa
  correo/contraseña y las mismas credenciales públicas del proyecto (no hay
  secretos de servicio en el navegador).

## Despliegue

```powershell
# Reglas (el juego y el panel comparten proyecto)
npx --yes firebase-tools@13 deploy --only firestore:rules,firestore:indexes,database --project pio-vuelo

# Ambos sitios de Hosting a la vez
npx --yes firebase-tools@13 deploy --only hosting --project pio-vuelo
```

`firebase.json` define los dos sitios:

```json
"hosting": [
  { "site": "pio-vuelo",       "public": ".",     ... },
  { "site": "pio-vuelo-admin", "public": "admin", ... }
]
```

El sitio del juego ignora `admin/**`, así que el panel no se sirve desde la URL
del juego. El panel añade `X-Frame-Options: DENY`, `nosniff` y
`Referrer-Policy: no-referrer`.

## Verificación

```bash
npm test                 # 519 pruebas del juego y modos retirados
npm run test:smoke       # navegador real: 52 comprobaciones
npm run test:rules       # emuladores: reglas Firestore/RTDB, 112 comprobaciones
npm run test:firebase    # configuración y panel separado, 70 comprobaciones
```

`npm run test:rules` incluye casos de administración: bootstrap del primer
superadmin con Admin SDK, creación de roles, lectura y edición de jugadores,
escrituras en auditoría y configuración, ocultar rankings, avisos en RTDB,
reinicio del récord y denegaciones para jugadores y `support`.

## Modos retirados

`Con metas`, `Rompe récords`, `Duelo` y `Multijugador` están `hidden disabled` en
el selector y bloqueados en `js/game.js` (`BLOCKED_MODES`). Sus datos y código
quedan dormidos para no romper partidas guardadas, pero ningún botón ni llamada
puede volver a iniciarlos. Tampoco están ya `Estadísticas` ni `Progreso` en la
navegación.
