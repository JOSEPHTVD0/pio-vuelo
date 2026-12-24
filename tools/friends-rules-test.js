/* Prueba de las reglas RTDB de amigos e invitaciones contra el emulador.
   npx firebase-tools emulators:exec --only database,auth --project demo-pio-vuelo "node tools/friends-rules-test.js" */
"use strict";
const { initializeApp } = require("firebase/app");
const { getAuth, connectAuthEmulator, signInAnonymously } = require("firebase/auth");
const { getDatabase, connectDatabaseEmulator, ref, set, get, remove } = require("firebase/database");
const PID = "demo-pio-vuelo";
const DB = process.env.FIREBASE_DATABASE_EMULATOR_HOST || "127.0.0.1:9000";
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
let passed = 0, failed = 0;
function ok(c, l, d) { if (c) { passed++; console.log("  ✓ " + l); } else { failed++; console.error("  ✗ " + l + (d ? " — " + d : "")); } }
async function client(name) {
  const app = initializeApp({ apiKey: "k", projectId: PID, appId: "1:1:web:1", authDomain: PID + ".firebaseapp.com", databaseURL: "http://" + DB + "?ns=" + PID + "-default-rtdb" }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://" + AUTH, { disableWarnings: true });
  const cred = await signInAnonymously(auth);
  const db = getDatabase(app); const h = DB.split(":"); connectDatabaseEmulator(db, h[0], Number(h[1]));
  return { db, uid: cred.user.uid };
}
async function allow(l, f) { try { await f(); ok(true, l); } catch (e) { ok(false, l, e.code || e.message); } }
async function deny(l, f) { try { await f(); ok(false, l, "NO denegado"); } catch (e) { const c = String(e.code || e.message).toLowerCase(); ok(c.includes("permission") || c.includes("denied"), l, c); } }
(async () => {
  const A = await client("a"), B = await client("b"), C = await client("c");
  console.log("Amigos · reglas RTDB");
  await allow("A reclama su código", () => set(ref(A.db, "friendCodes/ABC234"), A.uid));
  await allow("A guarda su código", () => set(ref(A.db, "friendMine/" + A.uid), "ABC234"));
  await deny("B no puede pisar el código de A", () => set(ref(B.db, "friendCodes/ABC234"), B.uid));
  await deny("código con formato inválido", () => set(ref(B.db, "friendCodes/abc"), B.uid));
  await allow("B lee el código de A", () => get(ref(B.db, "friendCodes/ABC234")));
  await deny("C no puede leer friendMine de A", () => get(ref(C.db, "friendMine/" + A.uid)));
  await allow("B envía solicitud a A", () => set(ref(B.db, "friendReq/" + A.uid + "/" + B.uid), { name: "Bea", at: Date.now() }));
  await deny("C no puede enviar solicitud en nombre de B", () => set(ref(C.db, "friendReq/" + A.uid + "/" + B.uid), { name: "X", at: Date.now() }));
  await deny("C no lee las solicitudes de A", () => get(ref(C.db, "friendReq/" + A.uid)));
  await deny("A no puede hacerse amigo de C sin solicitud (escribe en C)", () => set(ref(A.db, "friends/" + C.uid + "/" + A.uid), { name: "A", at: 1 }));
  await allow("A acepta: su lado", () => set(ref(A.db, "friends/" + A.uid + "/" + B.uid), { name: "Bea", at: Date.now() }));
  await allow("A acepta: lado de B (hay solicitud)", () => set(ref(A.db, "friends/" + B.uid + "/" + A.uid), { name: "Ana", at: Date.now() }));
  await allow("A borra la solicitud", () => remove(ref(A.db, "friendReq/" + A.uid + "/" + B.uid)));
  await deny("sin solicitud ya no puede escribir en B", () => set(ref(A.db, "friends/" + B.uid + "/" + A.uid), { name: "Ana2", at: 2 }));
  await deny("C no lee los amigos de A", () => get(ref(C.db, "friends/" + A.uid)));
  await allow("A lee sus amigos", () => get(ref(A.db, "friends/" + A.uid)));
  await allow("A invita a B (son amigos)", () => set(ref(A.db, "invites/" + B.uid + "/" + A.uid), { code: "XK7Q2M", kind: "arena", name: "Ana", at: Date.now() }));
  await deny("C no puede invitar a B (no es amigo)", () => set(ref(C.db, "invites/" + B.uid + "/" + C.uid), { code: "XK7Q2M", kind: "duel", name: "Cy", at: Date.now() }));
  await deny("invitación con tipo inválido", () => set(ref(A.db, "invites/" + B.uid + "/" + A.uid), { code: "XK7Q2M", kind: "hack", name: "Ana", at: Date.now() }));
  await deny("C no lee las invitaciones de B", () => get(ref(C.db, "invites/" + B.uid)));
  await allow("B lee sus invitaciones", () => get(ref(B.db, "invites/" + B.uid)));
  await allow("B descarta la invitación", () => remove(ref(B.db, "invites/" + B.uid + "/" + A.uid)));
  await allow("A quita a B de sus amigos", () => remove(ref(A.db, "friends/" + A.uid + "/" + B.uid)));
  console.log("\n" + (failed ? "FALLOS" : "OK") + ": " + passed + " correctas, " + failed + " fallidas\n");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
