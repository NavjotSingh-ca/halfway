#!/usr/bin/env node
// Halfway: was a command killed? Find out what it leaves behind and how to clean up.
// Command line tool, MCP server and Claude Code hook in one. No dependencies, no network, never runs or deletes anything itself.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { know } from "./know.js";

const DATA = JSON.parse(readFileSync(new URL("../data/commands.json", import.meta.url), "utf8"));
const { version: VERSION } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const { meta, commands } = DATA;
const { study, advice, look, list } = know(DATA);

// ---- Claude Code hook: speaks up only when a command was killed -------------------------------------
export function hook(input) {
  if (input?.tool_name !== "Bash" || typeof input.tool_input?.command !== "string") return null;
  const r = input.tool_response, error = typeof input.error === "string" ? input.error : "";
  const killed = input.is_interrupt === true || (r && typeof r === "object" && r.interrupted === true) || /Command timed out after/i.test(error) || /^Exit code (137|143|124)\b/.test(error);
  if (!killed) return null;
  const all = study(input.tool_input.command), found = all.found.filter((f) => f.verdict === "broken" || f.verdict === "stuck");
  if (!found.length && !all.trap) return null;
  const context = `This command was stopped before it finished. Halfway has tested what that leaves behind.\n\n${(all.trap ? [all.trap] : []).concat(found.map(advice)).join("\n\n")}\n\n${/[;&|\n]/.test(input.tool_input.command) ? "If an earlier part of the line had already finished, it needs no cleanup. " : ""}Ask first if a cleanup could delete someone's work.`;
  return { hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: context } };
}

// ---- MCP server ---------------------------------------------------------------------------------------
const TOOLS = [
  { name: "after_a_kill", title: "What does a killed command leave behind?", run: ({ command }) => look(command),
    description: `Use this when a command was killed, timed out, was cancelled or lost its connection, BEFORE you run it again. For ${meta.commands} tested commands (npm, pip, uv, git, psql, mysql, curl, tar, make and others) it says whether a second try repairs the damage, or only says it did, and gives a cleanup that was tested. Give the whole command line. It only answers from a list: it runs nothing.`,
    inputSchema: { type: "object", properties: { command: { type: "string", description: "The command line that was stopped, for example \"cd app && npm install\"" } }, required: ["command"], additionalProperties: false } },
  { name: "list_commands", title: "All tested commands", run: ({ verdict }) => list(verdict),
    description: "All tested commands with their verdict: broken (the second try says it worked, but the result is wrong), stuck (the second try fails), leftovers (right, but extra files stay) or safe.",
    inputSchema: { type: "object", properties: { verdict: { type: "string", enum: ["broken", "stuck", "leftovers", "safe"], description: "Optional. Only these" } }, additionalProperties: false } },
];
for (const t of TOOLS) t.annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const NEW = ["2026-07-28"], OLD = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const ME = { name: "halfway", title: "Halfway", version: VERSION, websiteUrl: meta.website };
const HELP = "When a command was killed or timed out, call after_a_kill before you run it again. Some commands then report success while files are missing or rows are there twice.";
class RpcError extends Error { constructor(code, message, data) { super(message); this.code = code; this.data = data; } }
function wrong(schema, args) {
  if (args === null || typeof args !== "object" || Array.isArray(args)) return "The arguments must be an object";
  for (const k of schema.required ?? []) if (args[k] === undefined) return `"${k}" is missing`;
  for (const [k, v] of Object.entries(args)) { const s = Object.hasOwn(schema.properties, k) ? schema.properties[k] : null; if (!s) return `"${k}" is not something this tool takes. It takes: ${Object.keys(schema.properties).join(", ")}`; if (typeof v !== "string") return `"${k}" must be text`; if (s.enum && !s.enum.includes(v)) return `"${k}" must be one of: ${s.enum.join(", ")}`; }
}
function answer(method, params = {}) {
  const asked = params?._meta?.["io.modelcontextprotocol/protocolVersion"], modern = asked !== undefined;
  if (modern && !NEW.includes(asked)) throw new RpcError(-32022, "Unsupported protocol version", { supported: [...NEW, ...OLD], requested: asked });
  const wrap = (result, keep) => (modern ? { resultType: "complete", ...result, ...(keep ? { ttlMs: 3600000, cacheScope: "public" } : {}), _meta: { "io.modelcontextprotocol/serverInfo": ME } } : result);
  switch (method) {
    case "initialize": return { protocolVersion: OLD.includes(params.protocolVersion) ? params.protocolVersion : OLD[0], capabilities: { tools: {} }, serverInfo: ME, instructions: HELP };
    case "server/discover": return wrap({ supportedVersions: [...NEW, ...OLD], capabilities: { tools: {} }, instructions: HELP }, true);
    case "ping": return {};
    case "tools/list": return wrap({ tools: TOOLS.map(({ run, ...t }) => t) }, true);
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) throw new RpcError(-32602, `Unknown tool: ${params.name}`);
      const args = params.arguments ?? {}, problem = wrong(tool.inputSchema, args);
      return wrap({ content: [{ type: "text", text: problem ?? tool.run(args).text }], isError: !!problem });
    }
    default: throw new RpcError(-32601, `Method not found: ${method}`);
  }
}
function serve() {
  const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
  createInterface({ input: process.stdin }).on("line", (raw) => {
    if (!raw.trim()) return;
    let m; try { m = JSON.parse(raw); } catch { return send({ id: null, error: { code: -32700, message: "Parse error" } }); }
    for (const q of Array.isArray(m) ? m : [m]) {
      if (q === null || typeof q !== "object" || typeof q.method !== "string") { send({ id: q?.id ?? null, error: { code: -32600, message: "Invalid request" } }); continue; }
      if (q.id === undefined) continue;
      try { send({ id: q.id, result: answer(q.method, q.params ?? {}) }); } catch (e) { send({ id: q.id, error: { code: e.code ?? -32603, message: e.message, ...(e.data ? { data: e.data } : {}) } }); }
    }
  });
}

// ---- command line -----------------------------------------------------------------------------------------
const USAGE = `Halfway ${VERSION}: what ${meta.commands} commands leave behind when they are killed.

  halfway "npm install"     was this killed? what now? (put the command in quotes)
  halfway list              all commands (or: list broken, list stuck, list leftovers, list safe)
  halfway mcp               run as an MCP server for AI agents
  halfway hook              run as a Claude Code hook (reads JSON, answers JSON)

  --json    print JSON

Exit code: 0 safe to run again, 1 read this before you run it again, 3 not tested (or a part of the line).
${meta.website}`;
async function main(argv) {
  const json = argv.includes("--json"), args = argv.filter((a) => a !== "--json");
  if (args[0] === "--") args.shift();
  const show = ({ text, data }, code = 0) => { process.stdout.write((json ? JSON.stringify(data, null, 1) : text) + "\n"); process.exitCode = code; };
  const [first] = args;
  if (first === "mcp") return serve();
  if (first === "hook") { let raw = ""; for await (const c of process.stdin) raw += c; let out = null; try { out = hook(JSON.parse(raw)); } catch { /* a hook must never get in the way */ } if (out) process.stdout.write(JSON.stringify(out) + "\n"); return; }
  if (first === undefined || ["help", "--help", "-h"].includes(first)) return show({ text: USAGE, data: meta });
  if (first === "--version" || first === "-v") return show({ text: VERSION, data: { version: VERSION } });
  if (first === "list" && args.length < 3) { if (args[1] && !["broken", "stuck", "leftovers", "safe"].includes(args[1])) throw new Error("Choose from: broken, stuck, leftovers, safe"); return show(list(args[1])); }
  const own = args.length === 1 && commands.find((c) => c.id === first), r = own ? { text: advice(own), data: [{ text: first, command: own, as: "tested", verdict: own.verdict }], safe: ["safe", "leftovers"].includes(own.verdict) && !own.not_repeatable, care: true } : look(args.join(" "));
  show(r, r.safe ? 0 : r.care ? 1 : 3);
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.on("error", (e) => { if (e.code === "EPIPE") process.exit(0); });
  main(process.argv.slice(2)).catch((e) => { process.stderr.write(e.message + "\n"); process.exitCode = 2; });
}
