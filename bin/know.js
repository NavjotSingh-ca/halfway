// Recognises commands in a command line and says what is known about them. Used by the command line tool, the MCP server, the hook and the website.
export function know({ commands }) {
const re = (s) => (s ? new RegExp(s.replace("(?i)", ""), s.startsWith("(?i)") ? "i" : "") : null);
const rules = commands.map((c) => ({ c, match: re(c.match), like: re(c.like), clean: re(c.starts_clean) })).sort((a, b) => a.c.order - b.c.order); // the most exact ones first
const get = (id) => commands.find((c) => c.id === id);
const GUARD = /^(?:test|\[+) +(! +)?-([defs])\b/, FETCH = /^(curl|wget)\b/, FILTER = /^(gzip|gunzip|xz|unxz|zstd|unzstd|bzip2|bunzip2)\b/;

/** Splits "cd x && npm ci | tail" into its commands, leaving quoted text alone. */
function parts(line) {
  line = line.replace(/\\\r?\n/g, " ").replace(/<<-?[ \t]*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2(?=\s|$)/g, "<<$2$3"); // lines that go on, and text between <<EOF and EOF
  const out = []; let now = "", quote = "", esc = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (esc) { now += ch; esc = false; continue; }
    if (ch === "\\" && quote !== "'") { now += ch; esc = true; continue; }
    if (quote) { if (ch === quote) quote = ""; now += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; now += ch; continue; }
    if (ch === "&" && (line[i - 1] === ">" || line[i + 1] === ">")) { now += ch; continue; } // 2>&1 and &>
    if (";|&\n()".includes(ch)) { const next = line[i + 1]; out.push([now, ch === "|" && next !== "|" ? "|" : ch === next ? ch + next : ch]); now = ""; if (ch === next && "|&".includes(ch)) i++; continue; }
    now += ch;
  }
  out.push([now, ""]);
  return out.flatMap(([raw, then]) => {
    const text = bare(raw), inner = /^(?:ba|z|da)?sh (?:-\w+ )*-\w*c (["'])([\s\S]*)\1/.exec(text); // bash -c "..."
    return inner ? parts(inner[2]) : [{ text: plain(text), then: /^\s*(if|while)\s/.test(raw) && then !== "||" ? "&&" : then, to: /(^|[^<>&\d-])>+ *[^>&\s]/.test(text.replace(/"[^"]*"|'[^']*'/g, "x")) }];
  }).filter((p) => p.text);
}

/** Removes what stands in front of the real command: variables, sudo, time, timeout 60, nohup, docker exec, uv run, /usr/bin/. */
function bare(text) {
  let t = text.trim(), before;
  do {
    before = t;
    t = t.replace(/^[{}!]\s*/, "").replace(/^\w+=("[^"]*"|'[^']*'|\S*)\s+/, "").replace(/^(then|do|else|if|while|time|nohup|exec|command|env|corepack)\s+/, "")
      .replace(/^sudo(\s+(-[ugpCrtTDRh]\s+\S+|-\S+))*\s+/, "").replace(/^nice(\s+-n\s*-?\d+|\s+-\d+)?\s+/, "").replace(/^stdbuf(\s+-\S+)+\s+/, "").replace(/^timeout(\s+(-[ks]\s+\S+|-\S+))*\s+\d\S*\s+/, "")
      .replace(/^(docker|podman)([ -]compose)?\s+exec(\s+(-[uwe]\s+\S+|--(user|workdir|env)\s+\S+|-\S+))*\s+[\w.-]+\s+/, "").replace(/^(uv|poetry|pipenv|pdm)\s+run\s+(-\S+\s+)*/, "").replace(/^\\(?=\w)/, "").replace(/^\S*\/(?=[\w.-]+(\s|$))(?<=\/\.?s?bin\/|^\/\S*)/, "");
  } while (t !== before);
  return t;
}

/** Options that take a value and say nothing about what the command does. They are left out, like options in front of "install". */
const VALUE = { npm: "--prefix|-C|--registry|--workspace|-w|--cache|--loglevel|--omit|--include|--userconfig", pnpm: "--dir|-C|--filter|-F|--registry|--store-dir|--reporter", yarn: "--cwd|--registry|--cache-folder|--modules-folder|--network-timeout", bun: "--cwd|--registry|--backend",
  git: "-C|-c|--git-dir|--work-tree", docker: "--context|-H|--host", uv: "--directory|--project", poetry: "-C|--directory|-P|--project", composer: "-d|--working-dir", go: "-C", make: "-C|-f", apt: "-o|-t", "apt-get": "-o|-t", cargo: "(?!)", bundle: "(?!)" };
function plain(text) {
  let words = text.match(/("([^"\\]|\\.)*"|'[^']*'|\\.|[^\s"'\\])+/g) ?? [];
  words = words.filter((w, i) => !/^(\d|&)?>/.test(w) && !/^(\d|&)?>+\|?$/.test(words[i - 1] ?? "")); // > file and 2>&1
  const value = Object.hasOwn(VALUE, words[0] ?? "") ? new RegExp(`^(${VALUE[words[0]]})$`) : null;
  if (value) {
    words = words.filter((w, i) => !value.test(w) && !(i > 1 && value.test(words[i - 1])));
    const first = words.findIndex((w, i) => i && !/^[-+]/.test(w)); if (first > 1) words.splice(1, first - 1);
  }
  if (words[0] === "docker" && words[1] === "image") words.splice(1, 1);
  if (words[0] === "npx") while (/^-/.test(words[1] ?? "")) words.splice(1, 1);
  return words.join(" ");
}

/** The tested commands in a command line, in order. "as" says how sure the match is: tested, near (only something like it was tested) or cleanup (it starts from nothing, as our cleanup does). */
function recognise(line) {
  const all = parts(line), found = [];
  const add = (c, text, as = "tested") => { if (c && !found.some((f) => f.command.id === c.id)) found.push({ text, command: c, as, verdict: as === "cleanup" ? "safe" : c.verdict }); };
  if (/(^|[\s;])(for|while|until)\s[\s\S]*\bdo\s[\s\S]*>>/.test(line.replace(/"[^"]*"|'[^']*'/g, "x"))) add(get("append-loop"), line.trim());
  all.forEach(({ text, then, to }, i) => {
    const next = all[i + 1]?.text ?? "", prev = all[i - 1], piped = prev?.then === "|";
    const guard = (p) => { const g = p && GUARD.exec(p.text); return g && p.then === (g[1] ? "&&" : "||") ? g[2] : ""; };
    if (guard({ text, then })) {
      const c = FETCH.test(next) && guard({ text, then }) !== "d" ? "test-or-download" : /^(curl|wget|tar|unzip|git clone|cp|mv|npm|npx|pnpm|yarn|bun|uv|virtualenv|composer|bundle|\S*python\S* -m venv)\b/.test(next) ? "mkdir-or-extract" : "";
      return add(get(c), `${text} ${then} ${next}`, c === "test-or-download" || /^tar\b/.test(next) ? "tested" : "near");
    }
    if (guard(prev) && found.some((f) => f.text.endsWith(text))) return;
    if (FETCH.test(text) && then === "|" && /^tar\b/.test(next)) return add(get("curl-tar"), `${text} | ${next}`);
    if (/^tar\b/.test(text) && piped && FETCH.test(all[i - 2]?.then === "|" ? all[i - 2].text : prev.text)) return add(get("curl-tar"), `${prev.text} | ${text}`);
    if (FILTER.test(text) && (piped || to || then === "|" || /\s(-\w*[clt]\w*|--stdout|--test|--list)(\s|$)/.test(text))) return; // it only passes data on, or writes with >, which starts the file again
    const t = piped && /^(psql|mysql|mariadb|sqlite3)\b(?!.*\s-(c|e|l)\b)/.test(text) ? text + " <" : to && /^curl\b/.test(text) ? text + " >" : text; // cat file.sql | psql
    const before = all.slice(0, i).map((p) => p.text).concat(t).join(" && "), r = rules.find((r) => r.match?.test(t));
    if (r) return rules.filter((x) => x.c.match === r.c.match).forEach((x) => add(x.c, text, x.clean?.test(before) ? "cleanup" : "tested")); // the same command on two databases: both
    add(rules.find((r) => r.like?.test(t))?.c, text, "near");
  });
  return found;
}

const pct = (n, of) => `${n} of ${of}`;
const FIRST = { broken: "Clean up first. Do not trust a second try that says it worked.", stuck: "Run it again. It can fail, but then it says so: clean up only if it does.", leftovers: "You can run it again. It can leave extra files or end with an error.", safe: "You can run it again. No cleanup needed." };
/** What to do, in words: the most important thing first. */
function advice(f) {
  const c = f.command ?? f, as = f.as ?? "tested", v = f.verdict ?? c.verdict, t = c.tested, lines = [`${as === "tested" ? c.title : f.text}: ${v === "safe" && c.not_repeatable && as !== "cleanup" ? "Look first whether it got through. If it did not, you can run it again." : FIRST[v]}`];
  if (as === "cleanup") return lines.concat(`This already starts clean. It is the cleanup we tested for "${c.title}"${c.cleanup_worked ? `: it worked ${pct(c.cleanup_worked[0], c.cleanup_worked[1])} times` : ""}.`).join("\n");
  if (as === "near") lines.push(`This one was not tested itself. The closest one we tested is "${c.title}", and this is what is known about that:`);
  if (v === "broken" || v === "stuck") lines.push(`${v === "stuck" ? "If it fails, clean up" : "Cleanup"}${c.cleanup_worked ? ` (worked ${pct(c.cleanup_worked[0], c.cleanup_worked[1])} times)` : ""}: ${c.cleanup}`);
  if (c.warning) lines.push(`Careful: ${c.warning}`);
  if (c.not_repeatable && v !== "broken") lines.push("If the first try did get through, running it again changes the result a second time.");
  if (c.why) lines.push(`Why: ${c.why}`);
  if (v === "leftovers") lines.push(`To remove what stays behind${c.cleanup_worked ? ` (worked ${pct(c.cleanup_worked[0], c.cleanup_worked[1])} times)` : ""}: ${c.cleanup}`);
  if (c.better) lines.push(`Better next time: ${c.better}`);
  const bits = [];
  if (t.silent) bits.push(`${pct(t.silent, t.kills)} times the second try reported success and the result was wrong`);
  if (t.fails) bits.push(`${pct(t.fails, t.kills)} times the second try failed`);
  if (t.leftovers) bits.push(`${pct(t.leftovers, t.kills)} times the result was right but extra files stayed behind or it ended with an error`);
  return lines.concat(`Tested with version ${c.version}: killed ${t.kills} times, then run again. ${bits.length ? bits.join("; ") : "It was right every time"}.`).join("\n");
}

function look(line) {
  const found = recognise(line);
  if (found.length) return { text: found.map(advice).join("\n\n"), data: found };
  return { text: `"${line.trim().slice(0, 200)}" was not tested. In general: do not trust the second try because it says it is done. Look for half-written files, lock files and rows that are there twice, or start again from an empty folder.`, data: [] };
}
function list(verdict) {
  const l = commands.filter((c) => !verdict || c.verdict === verdict);
  return { text: l.map((c) => `${c.title.padEnd(47)} ${c.verdict_text}`).join("\n"), data: l };
}

return { recognise, advice, look, list, FIRST };
}
