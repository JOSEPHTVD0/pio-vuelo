/* Prueba de reglas RTDB: reportes de jugadores y errores del cliente. */
"use strict";
const { initializeApp } = require("firebase/app");
const { getAuth, connectAuthEmulator, signInAnonymously } = require("firebase/auth");
const { getDatabase, connectDatabaseEmulator, ref, set, get, remove, push } = require("firebase/database");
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
  const A = await client("a"), B = await client("b");
  const rid = A.uid + "_" + B.uid;
  console.log("Reportes · reglas RTDB");
  const rep = { from: A.uid, target: B.uid, fromName: "Ana", targetName: "Beto", reason: "trampas", note: "vuela raro", at: Date.now(), status: "open" };
  await allow("A reporta a B", () => set(ref(A.db, "reports/" + rid), rep));
  await deny("A no puede reportar con otro id", () => set(ref(A.db, "reports/" + B.uid + "_" + A.uid), Object.assign({}, rep, { from: B.uid, target: A.uid })));
  await deny("A no puede reportarse a sí mismo", () => set(ref(A.db, "reports/" + A.uid + "_" + A.uid), Object.assign({}, rep, { target: A.uid })));
  await deny("motivo inválido", () => set(ref(B.db, "reports/" + B.uid + "_" + A.uid), { from: B.uid, target: A.uid, reason: "xx", at: 1, status: "open" }));
  await deny("nota demasiado larga", () => set(ref(B.db, "reports/" + B.uid + "_" + A.uid), { from: B.uid, target: A.uid, reason: "otro", note: "x".repeat(141), at: 1, status: "open" }));
  await deny("A no puede sobrescribir su reporte abierto", () => set(ref(A.db, "reports/" + rid), rep));
  await deny("B (reportado) no puede leer reportes", () => get(ref(B.db, "reports/" + rid)));
  await deny("A no puede leer la lista", () => get(ref(A.db, "reports")));
  await deny("A no puede marcar su reporte resuelto", () => set(ref(A.db, "reports/" + rid), Object.assign({}, rep, { status: "resolved" })));
  await deny("C no puede borrar reportes ajenos", () => remove(ref(B.db, "reports/" + rid)));
  console.log("Errores del cliente · reglas RTDB");
  await allow("cliente anónimo registra un error", () => set(push(ref(A.db, "clientErrors")), { msg: "boom", src: "game.js:10", v: "3.24.0", at: Date.now() }));
  await deny("error con uid (no se guarda identidad)", () => set(push(ref(A.db, "clientErrors")), { msg: "boom", at: 1, uid: A.uid }));
  await deny("mensaje demasiado largo", () => set(push(ref(A.db, "clientErrors")), { msg: "x".repeat(201), at: 1 }));
  await deny("cliente no lee errores", () => get(ref(A.db, "clientErrors")));
  console.log("\n" + (failed ? "FALLOS" : "OK") + ": " + passed + " correctas, " + failed + " fallidas\n");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
