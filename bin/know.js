// Recognises commands in a command line and says what is known about them. Used by the command line tool, the MCP server, the hook and the website.
export function know({ commands }) {
const rules = commands.flatMap((c) => (c.match ? [{ c, re: new RegExp(c.match.replace("(?i)", ""), c.match.startsWith("(?i)") ? "i" : "") }] : [])).sort((a, b) => a.c.order - b.c.order); // the most exact ones first

/** Splits "cd x && npm ci | tail" into its commands, leaving quoted text alone. */
function parts(line) {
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
  return out.map(([text, then]) => [bare(text), then]).filter(([text]) => text);
}

/** Removes what stands in front of the real command: variables, sudo, time, timeout 60, nohup, "git -C x". */
function bare(text) {
  let t = text.trim().replace(/^[{}!]\s*/, ""), before;
  do { before = t; t = t.replace(/^\w+=("[^"]*"|'[^']*'|\S*)\s+/, "").replace(/^(then|do|else|if|while)\s+/, "").replace(/^(sudo( -\w+)*|time|nohup|exec|command|env|nice( -n ?-?\d+)?|stdbuf -\S+|timeout( -\S+)*( --signal[= ]\S+)? \d\S*)\s+/, ""); } while (t !== before);
  return t.replace(/^(git)((\s+-C\s+\S+|\s+-c\s+\S+|\s+--no-pager)+)/, "$1").replace(/^(?:\/\S*\/)(?=[\w.-]+(\s|$))/, "");
}

/** The tested commands in a command line, in order. */
function recognise(line) {
  const all = parts(line), found = [];
  const add = (c, text) => { if (c && !found.some((f) => f.command.id === c.id)) found.push({ text, command: c }); };
  const get = (id) => commands.find((c) => c.id === id);
  all.forEach(([text, then], i) => {
    const next = all[i + 1]?.[0] ?? "", test = /^(test|\[+) +(-[efds])\b/.test(text) && then === "||";
    if (test && /^(curl|wget)\b/.test(next)) return add(get("test-or-download"), `${text} || ${next}`);
    if (test && /^(tar|unzip|git clone|cp)\b/.test(next)) return add(get("mkdir-or-extract"), `${text} || ${next}`);
    if (/^(curl|wget)\b/.test(text) && then === "|" && /^tar\b/.test(next)) return add(get("curl-tar"), `${text} | ${next}`);
    if (/^tar\b/.test(text) && all[i - 1]?.[1] === "|" && /^(curl|wget)\b/.test(all[i - 1][0])) return;
    if (i && all[i - 1][1] === "||" && /^(test|\[+) +-[efds]/.test(all[i - 1][0])) return;
    add(rules.find((r) => r.re.test(text))?.c, text);
  });
  return found;
}

const pct = (n, of) => `${n} of ${of}`;
function advice(c) {
  const t = c.tested, lines = [`${c.title} (${c.version}): ${c.verdict_text}`];
  const bits = [];
  if (t.silent) bits.push(`${pct(t.silent, t.kills)} times the second try reported success and the result was wrong`);
  if (t.fails) bits.push(`${pct(t.fails, t.kills)} times the second try failed`);
  if (t.leftovers) bits.push(`${pct(t.leftovers, t.kills)} times the result was right but extra files stayed behind or it ended with an error`);
  lines.push(`Tested: killed ${t.kills} times, then run again. ${bits.length ? bits.join("; ") : "It was right every time"}.`);
  if (c.why) lines.push(`Why: ${c.why}`);
  if (c.verdict !== "safe") { lines.push(`Cleanup${c.cleanup_worked ? ` (worked ${pct(c.cleanup_worked[0], c.cleanup_worked[1])} times)` : ""}: ${c.cleanup}`); if (c.warning) lines.push(`Careful: ${c.warning}`); }
  if (c.not_repeatable && c.verdict !== "broken") lines.push("Also: running it a second time after it finished changes the result again. Check whether the first try got through.");
  if (c.better) lines.push(`Better next time: ${c.better}`);
  return lines.join("\n");
}

function look(line) {
  const found = recognise(line);
  if (found.length) return { text: found.map((f) => advice(f.command)).join("\n\n"), data: found };
  return { text: `"${line.trim().slice(0, 200)}" was not tested. In general: do not trust the second try because it says it is done. Look for half-written files, lock files and rows that are there twice, or start again from an empty folder.`, data: [] };
}
function list(verdict) {
  const l = commands.filter((c) => !verdict || c.verdict === verdict);
  return { text: l.map((c) => `${c.id.padEnd(27)} ${c.verdict_text}`).join("\n"), data: l };
}

return { parts, recognise, advice, look, list };
}
