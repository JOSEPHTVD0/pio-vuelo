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
| Jugadores | Buscar, editar nivel/XP/monedas/récord/vuelos/tubos/distancia, banear, desbanear, eliminar, inspeccionar y reparar la copia de progreso, enviar aviso individual. |
| Rankings | Ver el ranking global, ocultar o borrar entradas (con copia en `hiddenEntries`), corregir el ranking en vivo, consultar y reiniciar el récord global de eliminaciones. |
| Economía | Multiplicadores de monedas/XP/recompensas, precio base de tienda, mantenimiento y entrega manual de monedas/XP. |
| Eventos | Alta, edición, activación/desactivación y borrado de eventos (`adminEvents`); se muestran en el juego con aviso y contador. |
| Pases y temporada | Alta, edición y borrado de temporadas, activación de la temporada actual y ajustes del pase. |
| Novedades | Publicar noticias, información y avisos (`announcements/{id}`) que el juego muestra en 🔔 Novedades con la etiqueta «Nuevo»: tipo, icono, botón de acceso rápido, fijar arriba, vencimiento y borrador. Los eventos activos y el aviso global se suman solos a esa bandeja. |
| Desafíos diarios | Generación y edición de la semilla, objetivo y recompensa del reto de cada fecha (`dailyChallenges`). |
| Catálogo | Edición de precio y visibilidad de objetos por tipo (`catalog/{tipo}/items/{id}`). |
| Sanciones | Avisos y baneos por UID, con registro en `adminSanctions` y espejo en `bans/{uid}`; desbaneo inmediato. |
| Avisos y config | Aviso global a todos los jugadores, banner de la app (`config/app.notice`), mantenimiento y toggle de eventos. |
| Auditoría y roles | Alta, cambio y revocación de roles (`superadmin`, `admin`, `support`), espejo en RTDB y registro inmutable en `adminAudit`; filtro y exportación CSV. |
| Herramientas | Exportación/importación, sincronización de rankings, reparto de recompensas, limpieza de duelos y purga de baneos. |
| Mi cuenta | Cambio de contraseña (con reautenticación) y envío de restablecimiento al propio correo. |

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

### Permisos finos (aplicados en el servidor)

`config/adminPerms { perms: { uid: [permiso, …] } }` limita lo que cada admin puede
escribir, tanto en el panel como en `firestore.rules` (función `hasPerm`):
`players_edit` (jugadores, cuentas, rankings, nombres), `players_ban` (sanciones y
ocultar entradas), `broadcast` (anuncios), `events` (eventos, temporadas, retos),
`economy` (catálogo, cupones, recompensas) y `config` (ajustes). Un admin sin
entrada conserva todos los permisos de su rol; el superadmin siempre puede todo y es
el único que edita `config/adminPerms`. Los espejos en RTDB (reportes, soporte)
siguen autorizándose por rol. Prueba: `npm run test:perms`.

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

## Cambiar tu contraseña

Entra en **Mi cuenta**, escribe la contraseña actual, la nueva (mínimo 6
caracteres) y repítela. El panel pide confirmación, reautentica la sesión con
la clave actual y llama a `updatePassword`; la sesión sigue abierta. También
hay un botón para enviarte un correo de restablecimiento a ti mismo. Un
`superadmin` puede enviar restablecimientos a otros correos desde **Mi cuenta**.

> Si se pierde el último superadmin, repite el paso 3 con otro UID desde la
> consola. No hay PIN ni puerta trasera dentro del juego.

## Qué se aplica en el juego

El juego consulta Firestore/RTDB **sin Cloud Functions**. Si la nube está
desactivada o no hay red, todo sigue funcionando con los valores locales.

- `config/app`: `coinMul`, `xpMul`, `rewardMul` y `shopBase` se aplican al
  economy del juego; `notice` aparece en la portada y en Eventos;
  `maintenance` bloquea el inicio de partidas; `events: false` oculta Eventos.
- `config/app.ui.world`: interruptores de «Mundo vivo» (sin clima, sin ciclo
  día/noche, sin fauna, sin corrientes de aire). Se aplican a todos los
  jugadores en el siguiente refresco de la configuración.
- `adminEvents`: los eventos activos (y vigentes por fecha) aparecen en la
  pantalla **Eventos**, con aviso y contador en la portada.
- `dailyChallenges`: el reto del día cambia la semilla del escenario y la
  recompensa; sin documento remoto se usa el desafío local.
- `catalog/{tipo}/items/{id}`: sobreescribe precio y visibilidad de objetos
  que ya existen en el catálogo; nunca crea objetos nuevos.
- `bans/{uid}`: bloquea al jugador en tiempo real; si está volando vuelve al
  menú, y no puede iniciar partidas mientras el bloqueo siga activo.
- `notifications/{uid}`: los avisos del panel llegan al buzón del jugador.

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
npm test                 # 520 pruebas del juego y modos retirados
npm run test:smoke       # navegador real: 60 comprobaciones
npm run test:rules       # emuladores: reglas Firestore/RTDB, 127 comprobaciones
npm run test:firebase    # configuración y panel separado, 132 comprobaciones
```

`npm run test:rules` incluye casos de administración: bootstrap del primer
superadmin con Admin SDK, creación de roles, lectura y edición de jugadores,
escrituras en auditoría y configuración, ocultar rankings, avisos en RTDB,
reinicio del récord, eventos, sanciones, baneos, temporadas, desafíos,
catálogo y denegaciones para jugadores y `support`. `npm run test:smoke`
ejerce además los puentes del panel dentro del juego (eventos, bloqueo,
mantenimiento, precio base y catálogo).

## Modos retirados

`Con metas`, `Rompe récords`, `Duelo` y `Multijugador` están `hidden disabled` en
el selector y bloqueados en `js/game.js` (`BLOCKED_MODES`). Sus datos y código
quedan dormidos para no romper partidas guardadas, pero ningún botón ni llamada
puede volver a iniciarlos. Tampoco están ya `Estadísticas` ni `Progreso` en la
navegación.
