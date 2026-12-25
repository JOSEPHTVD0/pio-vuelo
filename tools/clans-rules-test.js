/* Reglas RTDB: clanes y soporte. */
"use strict";
const { initializeApp } = require("firebase/app");
const { getAuth, connectAuthEmulator, signInAnonymously } = require("firebase/auth");
const { getDatabase, connectDatabaseEmulator, ref, set, get, update } = require("firebase/database");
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
  const cid = "ABC123";
  console.log("Clanes");
  await allow("A crea el clan", () => set(ref(A.db, "clans/" + cid + "/info"), { name: "Los Pios", owner: A.uid, at: Date.now() }));
  await deny("B no puede apropiarse del clan", () => set(ref(B.db, "clans/" + cid + "/info"), { name: "Robado", owner: B.uid, at: 1 }));
  await deny("nombre demasiado corto", () => set(ref(B.db, "clans/ZZZ999/info"), { name: "x", owner: B.uid, at: 1 }));
  await allow("A se añade como miembro", () => set(ref(A.db, "clans/" + cid + "/members/" + A.uid), { name: "Ana", coins: 120, wk: "2026-W52" }));
  await allow("B se une al clan", () => set(ref(B.db, "clans/" + cid + "/members/" + B.uid), { name: "Beto", coins: 0, wk: "2026-W52" }));
  await deny("B no escribe por A", () => set(ref(B.db, "clans/" + cid + "/members/" + A.uid), { name: "Ana", coins: 999999, wk: "2026-W52" }));
  await deny("monedas absurdas", () => set(ref(B.db, "clans/" + cid + "/members/" + B.uid), { name: "Beto", coins: 5000000, wk: "2026-W52" }));
  await deny("monedas negativas", () => set(ref(B.db, "clans/" + cid + "/members/" + B.uid), { name: "Beto", coins: -5, wk: "2026-W52" }));
  const snap = await get(ref(B.db, "clans/" + cid));
  ok(snap.exists() && Object.keys(snap.val().members).length === 2, "cualquier jugador con sesión puede leer el clan");
  await allow("A guarda su clan", () => set(ref(A.db, "clanMine/" + A.uid), cid));
  await deny("B no escribe el clan de A", () => set(ref(B.db, "clanMine/" + A.uid), "OTRO12"));
  await deny("B no lee el clan de A", () => get(ref(B.db, "clanMine/" + A.uid)));
  await allow("B sale del clan", () => set(ref(B.db, "clans/" + cid + "/members/" + B.uid), null));
  console.log("Soporte");
  const t = { kind: "problema", text: "No me carga el mapa", at: Date.now(), status: "open", fromName: "Ana", v: "3.26.0" };
  await allow("A envía un mensaje", () => set(ref(A.db, "support/" + A.uid + "/t1"), t));
  await deny("A no se responde a sí mismo", () => set(ref(A.db, "support/" + A.uid + "/t2"), Object.assign({}, t, { reply: "gracias" })));
  await deny("A no edita su mensaje", () => set(ref(A.db, "support/" + A.uid + "/t1"), Object.assign({}, t, { text: "otro texto" })));
  await deny("B no escribe en el buzón de A", () => set(ref(B.db, "support/" + A.uid + "/t3"), t));
  await deny("tipo inválido", () => set(ref(A.db, "support/" + A.uid + "/t4"), Object.assign({}, t, { kind: "x" })));
  await deny("texto demasiado largo", () => set(ref(A.db, "support/" + A.uid + "/t5"), Object.assign({}, t, { text: "x".repeat(301) })));
  const mine = await get(ref(A.db, "support/" + A.uid));
  ok(mine.exists(), "A lee sus propios mensajes");
  await deny("B no lee los mensajes de A", () => get(ref(B.db, "support/" + A.uid)));
  await deny("nadie lee todo el soporte", () => get(ref(B.db, "support")));
  console.log("Soporte (equipo)");
  const AD = await client("ad");
  await fetch("http://" + DB + "/admins/" + AD.uid + ".json?ns=" + PID + "-default-rtdb", { method: "PUT", headers: { Authorization: "Bearer owner" }, body: JSON.stringify({ uid: AD.uid, role: "support", active: true }) });
  const all = await get(ref(AD.db, "support"));
  ok(all.exists(), "el equipo lee todo el soporte");
  await allow("el equipo responde", () => update(ref(AD.db, "support/" + A.uid + "/t1"), { status: "answered", reply: "Ya lo corregimos" }));
  const after = await get(ref(A.db, "support/" + A.uid + "/t1"));
  ok(after.val().reply === "Ya lo corregimos" && after.val().status === "answered", "A ve la respuesta del equipo");
  await deny("respuesta demasiado larga", () => update(ref(AD.db, "support/" + A.uid + "/t1"), { reply: "x".repeat(301) }));
  await allow("el equipo borra", () => set(ref(AD.db, "support/" + A.uid + "/t1"), null));
  console.log("\n" + (failed ? "FALLOS" : "OK") + ": " + passed + " correctas, " + failed + " fallidas\n");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
