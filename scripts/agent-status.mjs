// Claude Code hook: sends "waiting", "working" or "done" what it waits for and how often it was done today to the
// LED page, encrypted, and nothing else.
// Set up once, with the code from the browser extension on the clipboard: node scripts/agent-status.mjs setup
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const HERE = dirname(fileURLToPath(import.meta.url)), HOME = join(homedir(), ".config/ipad-led"), SESSIONS = join(HOME, "sessions");
const CRYPTO = [join(HERE, "crypto.js"), join(HERE, "../extension/crypto.js")].find(existsSync);
const LedCrypto = vm.runInThisContext(readFileSync(CRYPTO, "utf8") + ";LedCrypto");
const DAILY = 150; // ntfy.sh allows 250 messages a day; the rest is for the music
const GROWTH = 10 * 60e3, PAUSE = 10 * 60e3;
const FRESH = { waiting: 12 * 3600e3, working: 2 * 3600e3, done: 5 * 60e3 };

const read = (path, otherwise) => { try { return readFileSync(path, "utf8"); } catch { return otherwise; } };

async function send(state, built, ask) {
  const code = LedCrypto.clean(read(join(HOME, "code"), ""));
  if (!code) throw new Error("no code, run setup first"); // without one the topic and key would be the same for everybody
  const channel = await LedCrypto.open(code);
  const body = await LedCrypto.seal(channel.key, { at: Date.now(), state, built, ask });
  const answer = await fetch(channel.agentUrl, { method: "POST", body, signal: AbortSignal.timeout(8000) });
  if (!answer.ok) throw new Error("ntfy.sh: " + answer.status);
}

/**
 * What an event puts its session in: null ends it, undefined changes nothing. While waiting, who asked is kept as well
 * ("waiting <subagent or -> <question, plan or permission>"), because another one that goes on working is no answer.
 */
export function stateAfter(event, before) {
  const { hook_event_name: name, tool_name: tool } = event;
  const waiting = `waiting ${event.agent_id ?? "-"} `, ask = { AskUserQuestion: "question", ExitPlanMode: "plan" }[tool] ?? "permission";
  if (name === "SessionEnd" || name === "Interrupt") return null;
  if (name === "PermissionRequest" || (name === "PreToolUse" && (tool === "AskUserQuestion" || tool === "ExitPlanMode"))) return waiting + ask;
  if ((name === "PostToolUse" || name === "PostToolUseFailure") && before?.startsWith(waiting)) return "working";
  if (event.agent_id) return undefined; // a subagent's own work doesn't tell what the session does
  if (name === "UserPromptSubmit") return "working";
  if (name === "Stop" || name === "StopFailure") return "done";
}

/** The most urgent state of all sessions, or null. */
export function overall(sessions, now) {
  const states = sessions.filter((s) => now - s.at < FRESH[s.state]).map((s) => s.state);
  return ["waiting", "working", "done"].find((s) => states.includes(s)) ?? null;
}

async function hook() {
  const event = JSON.parse(readFileSync(0, "utf8"));
  if (!/^[\w-]+$/.test(event.session_id)) return;
  const file = join(SESSIONS, event.session_id), next = stateAfter(event, read(file));
  if (next === undefined) return;
  mkdirSync(SESSIONS, { recursive: true });
  if (next) writeFileSync(file, next);
  else rmSync(file, { force: true });

  // Every finished job adds a floor to the city of the live scene.
  const day = new Date().toDateString();
  let jobs = {};
  try { jobs = JSON.parse(read(join(HOME, "jobs.json"), "{}")); } catch { /* start again */ }
  if (jobs.day !== day) jobs = { day, count: 0 };
  if (next === "done") writeFileSync(join(HOME, "jobs.json"), JSON.stringify({ day, count: ++jobs.count }));

  const sessions = readdirSync(SESSIONS).flatMap((id) => {
    const path = join(SESSIONS, id), [state, , ask] = read(path, "").split(" ");
    return state in FRESH ? [{ state, ask, at: statSync(path).mtimeMs }] : [];
  });
  const state = overall(sessions, Date.now()) ?? "off";
  const ask = state === "waiting" ? sessions.filter((s) => s.state === state).sort((a, b) => b.at - a.at)[0].ask : undefined;
  let last = {};
  try { last = JSON.parse(read(join(HOME, "last.json"), "{}")); } catch { /* written by two hooks at once: start again */ }
  const count = last.day === day ? last.count : 0;
  // With several sessions the state may stay the same for hours; then only the city's new floors are told now and then.
  const grown = jobs.count !== last.built && Date.now() - (last.at ?? 0) > GROWTH;
  // ntfy.sh blocks a household that keeps knocking after a refusal.
  if (Date.now() - (last.failedAt ?? 0) < PAUSE) return;
  if (state === last.state && ask === last.ask && !grown || count >= DAILY) return;
  writeFileSync(join(HOME, "last.json"), JSON.stringify({ day, count: count + 1, state, ask, built: jobs.count, at: Date.now() }));
  try {
    await send(state, jobs.count, ask);
  } catch (e) {
    writeFileSync(join(HOME, "last.json"), JSON.stringify({ day, count: count + 1, failedAt: Date.now() })); // tried again after the pause
    throw e;
  }
}

async function setup() {
  const code = LedCrypto.clean(execFileSync("pbpaste", { encoding: "utf8" }));
  if (!code) throw new Error("Panoda 20 haneli kod yok. Brave'deki LED Now Playing penceresinde Kopyala'ya bas.");
  mkdirSync(HOME, { recursive: true });
  chmodSync(HOME, 0o700);
  writeFileSync(join(HOME, "code"), code, { mode: 0o600 });
  chmodSync(join(HOME, "code"), 0o600);
  if (HERE !== HOME) {
    copyFileSync(fileURLToPath(import.meta.url), join(HOME, "agent-status.mjs"));
    copyFileSync(CRYPTO, join(HOME, "crypto.js"));
  }
  await send("done", 0);
  console.log("Hazır. iPad'de birkaç saniye içinde CLAUDE BİTTİ görünmeli.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "setup") await setup().catch((e) => { console.error(e.message); process.exitCode = 1; });
  // Never disturbs Claude Code: no output, no failure, only a note for whoever looks.
  else await hook().catch((e) => { try { writeFileSync(join(HOME, "last-error"), new Date().toISOString() + " " + e.message); } catch { /* nowhere to write */ } });
}
