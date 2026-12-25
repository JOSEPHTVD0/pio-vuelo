/* Reglas de Firestore: permisos finos del panel (config/adminPerms). */
"use strict";
const { initializeApp } = require("firebase/app");
const { getAuth, connectAuthEmulator, signInAnonymously } = require("firebase/auth");
const { getFirestore, connectFirestoreEmulator, doc, setDoc } = require("firebase/firestore");
const PID = "demo-pio-vuelo";
const FS = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
let passed = 0, failed = 0;
function ok(c, l, d) { if (c) { passed++; console.log("  ✓ " + l); } else { failed++; console.error("  ✗ " + l + (d ? " — " + d : "")); } }
async function client(name) {
  const app = initializeApp({ apiKey: "k", projectId: PID, appId: "1:1:web:1" }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://" + AUTH, { disableWarnings: true });
  const cred = await signInAnonymously(auth);
  const db = getFirestore(app); connectFirestoreEmulator(db, FS[0], Number(FS[1]));
  return { db, uid: cred.user.uid };
}
function enc(v) {
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return { integerValue: String(v) };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
}
async function seed(path, data) {
  const r = await fetch("http://" + FS.join(":") + "/v1/projects/" + PID + "/databases/(default)/documents/" + path, {
    method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) }),
  });
  if (!r.ok) throw new Error("seed " + path + " " + r.status + " " + (await r.text()));
}
async function allow(l, f) { try { await f(); ok(true, l); } catch (e) { ok(false, l, e.code || e.message); } }
async function deny(l, f) { try { await f(); ok(false, l, "NO denegado"); } catch (e) { ok(String(e.code).includes("permission"), l, e.code || e.message); } }
(async () => {
  const S = await client("s"), A1 = await client("a1"), A2 = await client("a2"), A3 = await client("a3"), SUP = await client("sup");
  await seed("admins/" + S.uid, { uid: S.uid, role: "superadmin", active: true });
  await seed("admins/" + A1.uid, { uid: A1.uid, role: "admin", active: true });
  await seed("admins/" + A2.uid, { uid: A2.uid, role: "admin", active: true });
  await seed("admins/" + A3.uid, { uid: A3.uid, role: "admin", active: true });
  await seed("admins/" + SUP.uid, { uid: SUP.uid, role: "support", active: true });
  const cat = (c) => setDoc(doc(c.db, "catalog/skins/items/x1"), { name: "x" });
  const news = (c) => setDoc(doc(c.db, "announcements/n1"), { title: "t", body: "b", type: "news", active: true });
  const san = (c) => setDoc(doc(c.db, "adminSanctions/s1"), { uid: "u", kind: "ban" });
  const cfg = (c) => setDoc(doc(c.db, "config/app"), { v: 1 });
  console.log("Sin lista de permisos (todos conservan su rol)");
  await allow("admin: catálogo", () => cat(A1));
  await allow("admin: novedades", () => news(A1));
  await deny("soporte: catálogo denegado", () => cat(SUP));
  await seed("config/adminPerms", { perms: { [A2.uid]: ["reports"], [A3.uid]: ["economy"] } });
  console.log("Con lista de permisos");
  await allow("admin sin entrada sigue pudiendo todo", () => cat(A1));
  await deny("A2 (solo reportes): catálogo denegado", () => cat(A2));
  await deny("A2: novedades denegado", () => news(A2));
  await deny("A2: sanciones denegado", () => san(A2));
  await deny("A2: config denegado", () => cfg(A2));
  await allow("A3 (economía): catálogo", () => cat(A3));
  await allow("A3: config (economía)", () => cfg(A3));
  await deny("A3: novedades denegado", () => news(A3));
  await deny("A3 no se da permisos a sí mismo", () => setDoc(doc(A3.db, "config/adminPerms"), { perms: { [A3.uid]: ["economy", "danger", "broadcast"] } }));
  await deny("admin sin entrada no edita permisos", () => setDoc(doc(A1.db, "config/adminPerms"), { perms: {} }));
  await allow("superadmin edita permisos", () => setDoc(doc(S.db, "config/adminPerms"), { perms: { [A2.uid]: ["reports", "broadcast"], [A3.uid]: ["economy"] } }));
  await allow("tras ampliar, A2 publica novedades", () => news(A2));
  await allow("superadmin siempre puede (catálogo)", () => cat(S));
  console.log("\n" + (failed ? "FALLOS" : "OK") + ": " + passed + " correctas, " + failed + " fallidas\n");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
