// Is every package in node_modules complete? "save" remembers the files of each name@version, "check" compares.
import { readdirSync, readFileSync, writeFileSync, existsSync, lstatSync } from "node:fs"; import { createHash } from "node:crypto"; import { createRequire } from "node:module"; import { join, resolve } from "node:path";
const [, , mode, ref, ...want] = process.argv; const found = {};
const files = (d, base = "") => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name.startsWith(".ignored") ? [] : e.isDirectory() ? files(join(d, e.name), base + e.name + "/") : e.isFile() ? [base + e.name] : []));
let bad = 0, left = 0; const say = (...x) => { bad++; if (bad < 6) console.log(...x); };
function pkg(d) { if (!existsSync(join(d, "package.json"))) return say("no package.json in", d); let p; try { p = JSON.parse(readFileSync(join(d, "package.json"))); } catch { return say("damaged package.json in", d); }
  const o = {}; for (const f of files(d)) o[f] = createHash("md5").update(readFileSync(join(d, f))).digest("hex"); found[p.name + "@" + p.version] = o;
  if (mode === "check") { const r = JSON.parse(readFileSync(ref))[p.name + "@" + p.version]; if (r) for (const f in r) if (o[f] !== r[f]) say(o[f] ? "damaged" : "missing", p.name + "/" + f); } walk(join(d, "node_modules")); }
function walk(nm) { if (!existsSync(nm)) return; for (const e of readdirSync(nm)) { if (e.startsWith(".")) { if (e === ".pnpm" || e === ".bun") for (const x of readdirSync(join(nm, e))) walk(join(nm, e, x, "node_modules")); continue; }
  const d = join(nm, e); if (lstatSync(d).isSymbolicLink()) continue; if (/_pacquet-stage_|_tmp_\d/.test(e)) { left++; continue; } /* a half-written copy that nothing uses */ if (e.startsWith("@")) { for (const x of readdirSync(d)) if (!lstatSync(join(d, x)).isSymbolicLink() && !x.startsWith(".")) pkg(join(d, x)); } else if (lstatSync(d).isDirectory()) pkg(d); } }
walk("node_modules"); const req = createRequire(resolve("x.js"));
for (const m of want) try { req(m); } catch (e) { say("require", m, String(e.message).split("\n")[0]); }
if (mode === "save") writeFileSync(ref, JSON.stringify(found)); if (!Object.keys(found).length) say("nothing installed");
console.log(bad, "problems", left, "half-written copies left behind"); process.exit(mode !== "check" ? 0 : bad ? 1 : left ? 3 : 0);
