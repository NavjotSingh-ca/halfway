import { know } from "./know.js";
const q = document.querySelector("#q"), out = document.querySelector("#answer");
document.querySelector("#ask").addEventListener("submit", (e) => e.preventDefault());
const { recognise } = know(await (await fetch("commands.json")).json());
const word = { broken: "Don't trust the second try.", stuck: "Clean up first.", leftovers: "Run it again. It may leave extra files or end with an error.", safe: "Just run it again." };
const el = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text, ...more });
function show() {
  const text = q.value.trim(); out.replaceChildren(); if (text.length < 2) return;
  const found = recognise(text);
  if (!found.length) return out.append(el("p", "Not tested yet. Check the result yourself, even if the second try says it worked."));
  for (const { command: c } of found) {
    const d = el("div", "", { className: "v-" + c.verdict }); d.append(el("p", word[c.verdict], { className: "say" }));
    if (c.verdict !== "safe") { const pre = el("pre", ""); pre.append(el("code", c.cleanup)); d.append(pre); if (c.warning) d.append(el("p", c.warning, { className: "care" })); }
    const p = el("p", ""); const a = el("a", `How ${c.title} was tested`, { href: "#" + c.id }); a.onclick = () => { document.getElementById(c.id).open = true; }; p.append(a); d.append(p); out.append(d);
  }
}
q.addEventListener("input", show); show();
const open = () => { const d = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (d?.tagName === "DETAILS") d.open = true; }; addEventListener("hashchange", open); open();
