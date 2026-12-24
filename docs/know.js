// Recognises commands in a command line and says what is known about them. Used by the command line tool, the MCP server, the hook and the website.
// When in doubt it says "not tested": a wrong "safe to run again" is the worst answer it could give.
export function know({ commands }) {
const re = (s) => (s ? new RegExp(s.replace("(?i)", ""), s.startsWith("(?i)") ? "i" : "") : null);
const rules = commands.map((c) => ({ c, match: re(c.match), quoted: re(c.quoted), like: re(c.like), ok: re(c.ok), far: re(c.far) })).sort((a, b) => a.c.order - b.c.order); // the most exact ones first
const get = (id) => rules.find((r) => r.c.id === id);
const FETCH = /^(curl|wget)\s/, FILTER = /^(gzip|gunzip|xz|unxz|zstd|unzstd|bzip2|bunzip2)(\s|$)/, CLIENT = /^(psql|mysql|mariadb|sqlite3)(\s|$)/, DUMP = /^(pg_dump|pg_dumpall|mysqldump|mariadb-dump)(\s|$)/;
const ASKS = /(^| )--(help|dry-run|usage)( |=|$)| (-h|--version)$/; // it only shows something

/** The text between <<EOF and EOF is not a command. */
function withoutHeredocs(line) {
  return !line.includes("\n") ? line : line.replace(/(?<!<)<<(?!<)-?[ \t]*(['"]?)([A-Za-z_]\w*)\1([^\n]*)(?:\n(?:[\s\S]*?\n)??[ \t]*\2(?=\s|\)|$)|\n[\s\S]*$)/g, "<<$2$3");
}

/** Splits "cd x && npm ci | tail" into its commands, leaving quoted text alone. "then" is what stands after it, "group" the brackets it is in. */
function parts(line, depth = 0) {
  line = withoutHeredocs(line.replace(/\\\r?\n/g, " "));
  const out = [], groups = [0]; let count = 0, deep = 0, start = 0, quote = "", tick = false;
  const open = () => (groups.length < 30 ? groups.push(++count) : deep++), close = () => (deep ? deep-- : groups.length > 1 && groups.pop());
  const cut = (i, then) => { out.push({ raw: line.slice(start, i), then, group: groups.slice() }); start = i + Math.max(then.length, 1); };
  for (let i = 0; i < line.length; i++) {
    const ch = line[i], next = line[i + 1];
    if (ch === "\\" && quote !== "'") { i++; continue; }
    if (quote) { if (ch === quote) quote = ""; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === "#" && (i === 0 || /[\s;|&()]/.test(line[i - 1]))) { let end = line.indexOf("\n", i); if (end < 0) end = line.length; cut(i, "\n"); start = end + 1; i = end; continue; }
    if (ch === "&" && (line[i - 1] === ">" || next === ">")) continue; // 2>&1 and &>
    if (ch === "`") { cut(i, tick ? ")" : "("); tick ? close() : open(); tick = !tick; continue; }
    if (ch === "(") { cut(i, "("); open(); continue; }
    if (ch === ")") { cut(i, ")"); close(); continue; }
    if (";|&\n".includes(ch)) { const twice = ch === next && ch !== "\n", all = ch === "|" && next === "&" ? "|" : twice ? ch + ch : ch; cut(i, all); if (twice || (ch === "|" && next === "&")) { i++; start = i + 1; } }
  }
  cut(line.length, "");
  return out.flatMap(({ raw, then, group }) => {
    const { text, word, inside } = bare(raw), inner = depth < 5 && /^(?:ba|z|da)?sh (?:-\w+ )*-\w*c (["'])([\s\S]*)\1/.exec(text); // bash -c "..."
    if (inner) return parts(inner[2], depth + 1).map((p) => ({ ...p, inside: p.inside || inside }));
    const quoted = plain(text), to = /(^|[^<>&\d-])(>>?)\|? *[^>&\s|]/.exec(hide(text))?.[2] ?? "";
    return [{ raw: inside ? `${text} (in a container)` : text, quoted: quoted.text, text: hide(quoted.text), dirs: quoted.dirs, then, group, word, inside, to }];
  }).filter((p) => p.raw || p.word);
}

/** Removes what stands in front of the real command: variables, sudo, time, timeout 60, nohup, docker exec, uv run, /usr/bin/. "word" remembers if, fi and so on. */
function bare(raw) {
  let t = raw.trim(), before, word = "", inside = false;
  const cutOff = (r) => { t = t.replace(r, ""); };
  do {
    before = t;
    const k = /^(then|do|else|elif|if|while|until|fi|done|esac|[{}!])(?=\s|$)/.exec(t); if (k) { word += (word ? " " : "") + k[1]; t = t.slice(k[0].length).trim(); }
    cutOff(/^\w+=("([^"\\]|\\.)*"|'[^']*'|[^\s"'()]*)\s+/); cutOff(/^(command|corepack)\s+(?=[^-\s])/); cutOff(/^(time|nohup|exec|caffeinate|setsid)(\s+-[a-zA-Z]+)*\s+(?=[^-\s])/); cutOff(/^env(\s+(-i|-u\s+\S+))*\s+(?=[^-\s])/);
    cutOff(/^(sudo|doas)(\s+(-[ugpCrtTDRh]\s+\S+|-\S+))*\s+/); cutOff(/^nice(\s+-n\s*-?\d+|\s+-\d+)?\s+/); cutOff(/^ionice(\s+-[cn]\s*\d)*\s+/); cutOff(/^stdbuf(\s+-\S+)+\s+/); cutOff(/^timeout(\s+(-[ks]\s+\S+|-\S+))*\s+\d\S*\s+/);
    const e = /^(docker|podman)([ -]compose)?\s+exec(\s+(-[uwe]\s+\S+|--(user|workdir|env)\s+\S+|-\S+))*\s+[\w.-]+\s+/.exec(t); if (e) { inside = true; t = t.slice(e[0].length); }
    cutOff(/^(uv|poetry|pipenv|pdm)\s+run\s+(-\S+\s+)*/); cutOff(/^\\(?=\w)/);
    const first = /^[^\s"'=()]*/.exec(t)[0], slash = first.lastIndexOf("/"); if (slash >= 0 && slash < first.length - 1 && (first[0] === "/" || /\/\.?s?bin\/$/.test(first.slice(0, slash + 1)))) t = t.slice(slash + 1);
  } while (t !== before);
  return { text: t, word, inside };
}
/** Quoted text becomes "x", so nothing in it looks like an option or a command. */
function hide(text) { return text.replace(/"(?:[^"\\]|\\[\s\S])*"|'[^']*'/g, (q) => (q.length > 2 && /^[\w.@:/=^~*$]+$/.test(q.slice(1, -1)) ? q.slice(1, -1) : q.length > 2 ? '"x"' : q)); }

/** Options that take a value and say nothing about what the command does. They are left out, like options in front of "install". For git and docker only in front. */
const VALUE = { npm: "--prefix|-C|--registry|--workspace|-w|--cache|--loglevel|--omit|--include|--userconfig", pnpm: "--dir|-C|--filter|-F|--registry|--store-dir|--reporter", yarn: "--cwd|--registry|--cache-folder|--modules-folder|--network-timeout", bun: "--cwd|--registry|--backend",
  git: "-C|-c|--git-dir|--work-tree", docker: "--context|-H|--host", uv: "--directory|--project", poetry: "-C|--directory|-P|--project", composer: "-d|--working-dir", go: "-C", make: "-C|-f|--directory|--file", ninja: "-C|-f", apt: "-o|-t", "apt-get": "-o|-t", cargo: "(?!)", bundle: "(?!)",
  gradle: "-x|--exclude-task|-p|--project-dir|-b|-I|--init-script|--max-workers|-g", gradlew: "-x|--exclude-task|-p|--project-dir|-b|-I|--init-script|--max-workers|-g" };
const FOLDER = /^(--prefix|-C|--dir|--cwd|--directory|--project|--working-dir|-p|--project-dir|--git-dir|--work-tree|-d)$/;
function plain(text) {
  let words = text.match(/(?:"(?:[^"\\]|\\[\s\S])*"|'[^']*'|\\[\s\S]|[^\s"'\\])+/g) ?? [], dirs = "";
  words = words.filter((w, i) => !/^(\d|&)?>/.test(w) && !/^(\d|&)?>+\|?$/.test(words[i - 1] ?? "")); // > file and 2>&1
  const tool = (words[0] ?? "").replace(/^\.\//, ""), value = Object.hasOwn(VALUE, tool) ? new RegExp(`^(${VALUE[tool]})$`) : null;
  if (value) {
    const front = tool === "git" || tool === "docker", kept = [words[0]]; let sub = false;
    for (let i = 1; i < words.length; i++) {
      const name = words[i].split("=")[0];
      if (value.test(name) && !(front && sub)) { const inline = words[i].includes("="); if (FOLDER.test(name)) dirs += ` ${inline ? words[i].slice(name.length + 1) : words[i + 1] ?? ""}`; if (!inline) i++; continue; }
      if (!sub && /^[-+]/.test(words[i]) && !["make", "ninja", "yarn", "gradle", "gradlew", "bundle"].includes(tool) && words.slice(i + 1).some((w) => !/^[-+]/.test(w))) { if (/^(-h|--help|--version|--dry-run|-s|--simulate|-g|--global|-d|--download-only)$/.test(words[i])) words.push(words[i]); continue; } // options in front of the word that says what to do
      if (!/^[-+]/.test(words[i])) sub = true;
      kept.push(words[i]);
    }
    words = kept;
  }
  if (words[0] === "docker" && words[1] === "image") words.splice(1, 1);
  if (words[0] === "npx") while (/^-/.test(words[1] ?? "")) words.splice(1, 1);
  return { text: words.join(" "), dirs };
}

/** Is a rule's own command there? "near" when it has an option or something else that was not tested. */
function sure(r, p, text) {
  if (p.inside || r.far?.test(text)) return "near";
  if (r.ok && text.split(" ").some((w) => /^-./.test(w) && w !== "--" && !r.ok.test(w.split("=")[0]))) return "near";
  return "tested";
}

/** What an earlier "rm" or "dropdb" in the same line took away, for a line that already starts clean. */
const name = (s) => s.replace(/^(["'])(.*)\1$/, "$2").replace(/^(\.\/)+/, "").replace(/\/+$/, "");
function earlier(all, i) {
  const gone = [], before = [];
  for (let j = i - 1; j >= 0; j--) {
    const p = all[j], words = p.quoted.split(" ");
    if (["||", "|", "&"].includes(p.then) || /^(cd|pushd|popd)(\s|$)/.test(p.text) || !p.group.every((g, n) => all[i].group[n] === g)) break;
    if (p.dirs !== all[i].dirs) continue;
    before.push(p.text);
    if (/^(rm|dropdb)$/.test(words[0])) gone.push(...words.slice(1).filter((w) => !w.startsWith("-")).map(name));
  }
  return { gone, before };
}
function startsClean(c, all, i) {
  const f = c.starts_clean; if (!f) return false;
  const p = all[i], rest = p.quoted.split(" ").slice(1).filter((w) => !w.startsWith("-") && w !== "<"), last = rest.at(-1) ?? "";
  if (f.startsWith("after ")) return earlier(all, i).before.some((b) => new RegExp(f.slice(6)).test(b));
  if (!f.startsWith("gone ")) return new RegExp(f).test(p.text);
  const { gone, before } = earlier(all, i), kind = f.slice(5), base = (s) => name(s).split(/[/:]/).at(-1).replace(/\.git$/, "");
  if (!gone.length) return false;
  if (kind === "db") return before.some((b) => b.startsWith("createdb ")) && rest.concat(p.quoted.split(" ").map((w) => w.replace(/^(-d|--dbname=)/, ""))).some((w) => gone.includes(name(w)));
  if (kind === "last") return gone.includes(/^git clone .*(:\/\/|@)\S*$/.test(p.quoted) && /:\/\/|@/.test(last) ? base(last) : name(last)) && name(last) !== "";
  if (kind === "any") return !/ (-P|--directory-prefix)/.test(p.text) && rest.some((w) => gone.includes(name(w)) || (/:\/\//.test(w) && gone.includes(base(w))));
  return !p.dirs && gone.includes(kind);
}

/** "test -f x || ..." and "if [ ! -d x ]; then ...": the commands that are skipped when x is there. Gives f, d, e or s. */
function guards(all) {
  const by = new Map();
  all.forEach((g, i) => {
    const m = /^(?:test|\[+) +(! +)?-([defs]) +(\S+)/.exec(g.text); if (!m) return;
    const not = !!m[1] !== /!/.test(g.word), isIf = /\bif\b/.test(g.word), orElse = isIf && !not, inside = [];
    if (!isIf && g.then !== (not ? "&&" : "||")) return;
    for (let j = i + 1, on = !orElse; j < all.length; j++) {
      const { word, text, then } = all[j];
      if (isIf && /\b(fi|elif)\b/.test(word)) break;
      if (isIf && /\belse\b/.test(word)) { if (on) break; on = true; }
      if (!isIf && /[}]/.test(word) && !/[{]/.test(word)) break;
      if (text && on) { inside.push(j); if (text === `touch ${m[3]}`) return; } // it is only marked as done at the end: that is fine
      if (!isIf && !["&&", "|", "("].includes(then) && !/[{]/.test(all.slice(i + 1, j + 1).map((p) => p.word).join())) break;
    }
    for (const j of inside) by.set(j, { kind: m[2], from: i });
  });
  return by;
}

/** Commands that change nothing, or do the same each time. They need no answer. */
const HARMLESS = /^(cd|pushd|popd|echo|printf|true|false|:|pwd|ls|cat|head|tail|e?grep|fgrep|rg|wc|sort|uniq|cut|tr|less|more|jq|yes|diff|cmp|stat|file|du|df|ps|env|export|set|unset|shopt|source|\.|test|\[|\[\[|exit|return|break|continue|wait|sleep|date|which|type|command|whoami|hostname|uname|id|trap|read|shift|local|declare|for|select|case|tee|touch|chmod|seq|basename|dirname|realpath|zcat|awk|sed|kill|jobs|disown|clear|mkdir -p|find|git (status|log|diff|show|branch|rev-parse|remote|config|stash (list|show))|\S+ (-v|-V|--version|--help))(\s|$|=|"|')/;
const quiet = (p) => p.to !== ">>" && (HARMLESS.test(p.text + " ") || /^(\w+=\S*|\$|<\s*\S+|rm -\w*f\w* .*|make( -\S+)* \w*clean)$/.test(p.text) && !/^rm -\w*[rR]/.test(p.text)) && !/^find\s.*\s-(delete|exec\w*|ok)\b|^tee\s+(-a|--append)|^(sed|awk)\b.*\s(-[a-zA-Z]*i|--in-place)/.test(p.text);

/** "tar czf a.tgz x && rm -rf x": when the first try got to the rm, a second try packs what is left of x over the good copy. Gives the part that deletes. */
function deletesItsInput(all) {
  const names = (p) => p.quoted.split(" ").slice(1).filter((w) => !/^[-<]/.test(w)).map((w) => name(w).replace(/\/\*$/, "")).filter((w) => w && w !== "*");
  const used = new Set(), end = (w) => w.slice(w.lastIndexOf("/") + 1);
  for (const p of all) {
    if (/^(rm|mv|dropdb)\s/.test(p.text)) { const n = p.text.startsWith("mv") ? names(p).slice(0, -1) : names(p); if (n.some((w) => used.has(w) || used.has(end(w)))) return p.raw; }
    else if (!quiet(p) || /^(cd|pushd)\s/.test(p.text)) for (const w of names(p)) { used.add(w); used.add(end(w)); for (let i = w.indexOf("/", 1); i > 0; i = w.indexOf("/", i + 1)) used.add(w.slice(0, i)); }
  }
  return "";
}
const TRAP = (part) => `Careful with this line: "${part}" takes away something that an earlier part of the line needs. If the first try got that far, do not run the whole line again: it would start without it, and can write over a good copy. Run only the parts that are left.`;

const RANK = { broken: 0, stuck: 1, leftovers: 2, untested: 3, safe: 4 };
/** The tested commands in a command line, in order. "as" says how sure the match is: tested, near (only something like it was tested) or cleanup (it starts from nothing, as our cleanup does).
 *  The verdict of something that is only like a safe command is "untested". "rest" has the commands we know nothing about. */
function study(line) {
  line = String(line); if (line.length > 1e5) return { found: [], trap: "", rest: [line.slice(0, 80) + "..."] }; // nobody types that
  const all = parts(line), guard = guards(all), found = [], rest = [];
  const add = (r, text, as, at) => { if (r && !found.some((f) => f.command.id === r.c.id && (f.as === as || f.at === at))) found.push({ text, command: r.c, as, verdict: as === "cleanup" ? "safe" : as === "near" && r.c.verdict === "safe" ? "untested" : r.c.verdict, at }); return !!r; };
  const loose = hide(withoutHeredocs(line)), from = loose.search(/(^|[\s;(])(for|while|until)\s/), body = from < 0 ? -1 : loose.slice(from).search(/[\s;]do\s/), loop = body >= 0 && />>(?! *(\/dev\/null|&))/.test(loose.slice(from + body));
  if (loop) add(get("append-loop"), line.trim(), "tested", -1);
  const one = (p, i) => {
    const { text, quoted, then } = p, prev = all[i - 1], next = all[i + 1], piped = prev?.then === "|";
    if (!text || quiet(p)) return true;
    if (loop && p.to === ">>" && /^(echo|printf|cat|date)(\s|$)/.test(text)) return true;
    if (ASKS.test(text)) return true;
    const g = guard.get(i);
    if (g) {
      const line = `${all[g.from].raw} ${all[g.from].then === "||" || all[g.from].then === "&&" ? all[g.from].then : "..."} ${p.raw}`, r = lookup(p, i, text, quoted)[0];
      if (FETCH.test(text) && g.kind !== "d" && then !== "|") { const known = r && r.as !== "near" && /^(curl-o|wget)/.test(r.r.c.id) && !r.r.c.id.endsWith("continue"); return known || (r && r.r.c.id !== "wget-nc") ? add(get("test-or-download"), line, known && !p.inside ? "tested" : "near", i) : false; }
      if (/^(curl|wget|tar|unzip|git clone|cp|mv|npm|npx|pnpm|yarn|bun|uv|virtualenv|composer|bundle|\S*python\S* -m venv)(\s|$)/.test(text) && r) return all.slice(g.from, i).some((_, k) => found.some((f) => f.at === g.from + k && f.command.id === "mkdir-or-extract")) || add(get("mkdir-or-extract"), line, r.r.c.id === "tar-extract" && r.as === "tested" && g.kind !== "f" ? "tested" : "near", i);
    }
    if (FETCH.test(text) && then === "|" && next) { const n = lookup({ ...next, inside: false }, i + 1, next.text, next.quoted)[0]; if (n && n.r.c.id === "tar-extract") return true; } // answered with the tar behind it
    if (/^tar\s/.test(text) && piped) {
      const source = FETCH.test(prev.text) ? prev : null, r = lookup(p, i, text, quoted)[0]; if (!r) return false;
      if (r.r.c.id === "tar-extract" && source && !/ (-\w*[dFTX]|--(request|data|form|post))/.test(source.text)) return add(get("curl-tar"), `${source.raw} | ${p.raw}`, r.as, i);
      return add(r.r, p.raw, "near", i);
    }
    if (FILTER.test(text) && (piped || p.to || then === "|" || /\s(-\w*[clt]\w*|--stdout|--test|--list)(\s|$)/.test(text))) return p.to !== ">>"; // it only passes data on, or writes with >, which starts the file again
    if (DUMP.test(text) && then === "|" && next && CLIENT.test(next.text)) return true; // what counts is where it goes
    const t = piped && CLIENT.test(text) ? " <" : p.to && (/^curl\s/.test(text) || DUMP.test(text)) ? ` ${p.to}` : "", hits = lookup(p, i, text + t, quoted + t);
    for (const { r, as } of hits) add(r, p.raw.length < 300 ? p.raw : p.raw.slice(0, 300) + "...", as === "tested" && piped && /^(unzip|split|cp|git|mysql|psql)/.test(text) && !/^(cat|zcat|gunzip|gzip|xz|zstd|bzcat|pg_dump|mysqldump)(\s|$)/.test(prev.text) ? "near" : as, i);
    return hits.length > 0;
  };
  function lookup(p, i, text, quoted) {
    const r = rules.find((r) => r.match?.test(text) || r.quoted?.test(quoted));
    if (r) return rules.filter((x) => x === r || (x.c.match === r.c.match && x.c.quoted === r.c.quoted)).map((x) => { const as = sure(x, p, text); return { r: x, as: as === "tested" && startsClean(x.c, all, i) ? "cleanup" : as }; });
    const l = rules.find((r) => r.like?.test(text)); return l ? [{ r: l, as: "near" }] : [];
  }
  all.forEach((p, i) => { if (!one(p, i) && !rest.includes(p.raw)) rest.push(p.raw); });
  found.sort((a, b) => a.at - b.at || RANK[a.verdict] - RANK[b.verdict]); // of several answers for one command, the worst first
  const trap = deletesItsInput(all);
  return { found: found.map(({ at, ...f }) => f), trap: trap && TRAP(trap.slice(0, 80)), rest: rest.map((r) => (r.length > 80 ? r.slice(0, 80) + "..." : r)) };
}
const recognise = (line) => study(line).found;

const pct = (n, of) => `${n} of ${of}`;
const FIRST = { broken: "Clean up first. Do not trust a second try that says it worked.", stuck: "Run it again. It can fail, but then it says so: clean up only if it does.", leftovers: "You can run it again. It can leave extra files or end with an error.", safe: "You can run it again. No cleanup needed.", untested: "Not tested. Check the result yourself after a second try.", look: "Look first whether it got through. If it did not, you can run it again." };
/** Which of these sentences fits. */
const say = (f) => (f.as !== "cleanup" && f.command.not_repeatable && (f.verdict === "safe" || f.verdict === "leftovers") ? "look" : f.verdict);
/** What to do, in words: the most important thing first, and what a cleanup throws away before the cleanup. */
function advice(f) {
  if (!f.command) f = { command: f, as: "tested", verdict: f.verdict };
  const { command: c, as, verdict: v } = f, t = c.tested, worked = c.cleanup_worked ? ` (worked ${pct(c.cleanup_worked[0], c.cleanup_worked[1])} times)` : "", block = (s) => s.split("\n").map((l) => "  " + l).join("\n");
  const lines = [`${as === "tested" ? c.title : f.text}: ${FIRST[say(f)]}`];
  if (as === "cleanup") return lines.concat(`This line already starts clean: it takes away what the first try left behind.`).join("\n");
  if (v === "untested") return lines.concat(`The closest one we tested is "${c.title}". That was right every time it was run again, but this one is different.`).join("\n");
  if (as === "near") lines.push(`This one was not tested itself. The closest one we tested is "${c.title}", and this is what is known about that:`);
  const cleanup = (head) => { if (c.warning) lines.push(`Careful: ${c.warning}`); lines.push(`${head}${worked}:`, block(c.cleanup)); };
  if (v === "broken") cleanup("Cleanup"); if (v === "stuck") cleanup("If it fails, clean up");
  if (c.why) lines.push(`Why: ${c.why}`);
  if (v === "leftovers") cleanup("To remove what stays behind");
  if (c.better) lines.push(`Better next time: ${c.better}`);
  const bits = [];
  if (t.silent) bits.push(`${pct(t.silent, t.kills)} times the second try reported success and the result was wrong`);
  if (t.fails) bits.push(`${pct(t.fails, t.kills)} times the second try failed`);
  if (t.leftovers) bits.push(`${pct(t.leftovers, t.kills)} times the result was right but extra files stayed behind or it ended with an error`);
  return lines.concat(`Tested with version ${c.version}: killed ${t.kills} times, then run again. ${bits.length ? bits.join("; ") : "It was right every time"}.`).join("\n");
}

/** The answer for a whole line. "safe" is true only when every command in it was tested in this form and can be run again. */
function look(line) {
  const { found, rest, trap } = study(line), shown = rest.slice(0, 5).map((r) => `"${r}"`).join(", ") + (rest.length > 5 ? ` and ${rest.length - 5} more` : "");
  const safe = found.length > 0 && !rest.length && !trap && found.every((f) => f.verdict === "safe" || f.verdict === "leftovers") && found.every((f) => say(f) !== "look" && f.as !== "near");
  const care = !!trap || found.some((f) => f.verdict === "broken" || f.verdict === "stuck" || say(f) === "look");
  if (found.length) return { text: (trap ? [trap] : []).concat(found.filter((f) => !trap || f.verdict !== "safe").map(advice), rest.length ? `Also in this line, and not tested: ${shown}. Check yourself what a second try does.` : []).join("\n\n"), data: found, rest, trap, safe, care };
  if (!String(line).trim()) return { text: "Give the command that was stopped, for example \"cd app && npm install\".", data: [], rest, trap, safe, care };
  return { text: `${trap ? trap + "\n\n" : ""}${JSON.stringify(String(line).trim().slice(0, 200))} was not tested. In general: do not trust the second try because it says it is done. Look for half-written files, lock files and rows that are there twice, or start again from an empty folder.`, data: [], rest, trap, safe, care };
}
function list(verdict) {
  const l = commands.filter((c) => !verdict || c.verdict === verdict);
  return { text: l.map((c) => `${c.title.padEnd(47)} ${c.verdict_text}`).join("\n"), data: l };
}

return { study, recognise, advice, look, list, say, FIRST };
}
