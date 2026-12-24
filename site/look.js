import { know } from "./know.js";
const q = document.querySelector("#q"), out = document.querySelector("#answer");
document.querySelector("#ask").addEventListener("submit", (e) => { e.preventDefault(); show(); });
const word = { broken: "Clean up first. Don't trust a second try.", stuck: "Run it again. Clean up only if it fails.", leftovers: "Run it again. It may leave extra files or end with an error.", safe: "Just run it again.", untested: "Not tested. Check the result yourself.", look: "Look first whether it got through. If not, run it again." };
const el = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text, ...more });
let K = null, failed = false;
function show() {
  const text = q.value.trim(); out.replaceChildren(); if (text.length < 2) return;
  if (!K) return out.append(el("p", failed ? "The list did not load. Reload the page to try again." : "One moment."));
  const { found, rest, trap } = K.study(text);
  if (trap) out.append(el("p", trap));
  if (!found.length && !trap) return out.append(el("p", "Not tested yet. Check the result yourself, even if the second try says it worked."));
  for (const f of found.filter((f) => !trap || f.verdict !== "safe")) {
    const { command: c, as, verdict, text: line } = f, d = el("div", "", { className: "v-" + verdict });
    if (found.length > 1 || rest.length || as !== "tested") d.append(el("p", as === "tested" ? c.title : line, { className: "which" }));
    d.append(el("p", word[K.say(f)], { className: "say" }));
    if (as === "cleanup") d.append(el("p", "This line already takes away what the first try left behind."));
    if (as === "near") d.append(el("p", verdict === "untested" ? `Something like it, ${c.title}, was right every time. This one is different.` : `Not tested itself. This is what we know about ${c.title}.`));
    if (verdict === "broken" || verdict === "stuck") { if (c.warning) d.append(el("p", c.warning, { className: "care" })); const pre = el("pre", ""); pre.append(el("code", c.cleanup)); d.append(pre); }
    const p = el("p", ""), a = el("a", `How ${c.title} was tested`, { href: "#" + c.id }); a.onclick = () => { document.getElementById(c.id).open = true; }; p.append(a); d.append(p); out.append(d);
  }
  if (rest.length) out.append(el("p", `Also in this line, and not tested: ${rest.slice(0, 5).join(", ")}${rest.length > 5 ? " and more" : ""}`));
}
q.addEventListener("input", show); show();
const open = () => { let id = location.hash.slice(1); try { id = decodeURIComponent(id); } catch { /* not a name of ours */ } const d = document.getElementById(id); if (d?.tagName === "DETAILS") d.open = true; }; addEventListener("hashchange", open); open();
try { K = know(await (await fetch("commands.json")).json()); } catch { failed = true; } show();
