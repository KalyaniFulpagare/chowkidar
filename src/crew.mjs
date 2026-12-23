// Chowkidar night shift. One small Omega workflow per file: prepare -> fix -> test -> skeptic -> deliver.
// Every step is idempotent and checkpointed, so killing the process and starting it again resumes.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { AgentWorkflowRunner, OmegaRuntime, ToolRegistry, defineWorkflow, toolStep, tool, jsonObjectSchema } from "@future-agi/omega-core";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);

const CFG = {
  target: path.resolve(arg("target", "D:\\targets\\mustache.js")),
  work: path.resolve(arg("work", "D:\\targets\\mj-crew")),
  baseBranch: arg("base", "master"),
  projectKey: arg("project", "KalyaniFulpagare_mustache.js"),
  repo: arg("repo", "KalyaniFulpagare/mustache.js"),
  model: arg("model", "gemini-3.1-flash-lite"),
  provider: arg("provider", "google"),
  intervalMin: Number(arg("interval-min", "30")),
  hours: Number(arg("hours", "0")),
  maxFiles: Number(arg("max-files", "20")),
  maxAttempts: 2,
  maxDeferrals: 4,
  openPr: flag("open-pr"),
  testCmd: process.env.CREW_TEST_CMD || "npx -y node@16 node_modules/mocha/bin/_mocha --reporter dot test/*-test.js",
  tirion: process.env.CREW_TIRION_CMD || "tirion",
};
const RUNS = path.resolve("runs");
const CURRENT = path.join(RUNS, "current.json");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : fallback);
function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, text);
  fs.renameSync(`${file}.tmp`, file);
}
const writeJson = (f, data) => writeAtomic(f, JSON.stringify(data, null, 2));

// Never let a credential reach the log, even if a command or an API echoes one back.
const redact = (text) => String(text).replace(/(github_pat_|gh[pousr]_|sq[pua]_|AIza|gsk_)[\w-]{10,}/g, "[redacted]");

let runDir;
function log(msg) {
  const line = `${new Date().toISOString()} ${redact(msg)}`;
  console.log(line);
  if (runDir) fs.appendFileSync(path.join(runDir, "shift.log"), line + "\n");
}

// Run a command and capture output. Never throws.
function sh(cmd, args, { cwd, timeoutMs = 600000, shell = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, shell, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      if (process.platform === "win32") spawn("C:\\Windows\\System32\\taskkill.exe", ["/pid", String(child.pid), "/t", "/f"]);
      else child.kill("SIGKILL");
    }, timeoutMs);
    const add = (d) => { out = (out + d).slice(-200000); };
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    child.on("error", (e) => { add(String(e)); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code: timedOut ? 143 : code, out }); });
  });
}
async function git(cwd, ...args) {
  const r = await sh("git", ["-C", cwd, ...args]);
  if (r.code !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.out.trim().slice(-500)}`);
  return r.out.trim();
}

async function runTests() {
  const r = await sh(CFG.testCmd, [], { cwd: CFG.work, shell: true });
  const num = (word) => Number((r.out.match(new RegExp(`(\\d+) ${word}`)) || [0, 0])[1]);
  return { exit: r.code, passing: num("passing"), failing: num("failing"), pending: num("pending"), tail: r.out.trim().slice(-1500) };
}

async function resetWorktree(ref, branch) {
  await git(CFG.work, "checkout", "-q", "-f", ...(branch ? ["-B", branch] : ["--detach"]), ref);
  await git(CFG.work, "clean", "-q", "-fd", "-e", "node_modules");
}

async function ensureWorktree(base) {
  if (!fs.existsSync(CFG.work)) await git(CFG.target, "worktree", "add", "-q", "--detach", CFG.work, base);
  const link = path.join(CFG.work, "node_modules");
  const source = path.join(CFG.target, "node_modules");
  if (!fs.existsSync(link) && fs.existsSync(source)) fs.symlinkSync(source, link, "junction");
}

// ---------- the four steps ----------
const itemFile = (n) => path.join(runDir, "items", `${n}.json`);
const save = (item) => writeJson(itemFile(item.n), item);
const load = (n) => readJson(itemFile(n));

async function prepare(n) {
  const item = load(n);
  await resetWorktree(item.base, item.branch);
  log(`[${n}] prepared branch ${item.branch}`);
}

function fixPrompt(item) {
  const list = item.issues.map((i) => `- line ${i.line}: ${i.rule}: ${i.message}`).join("\n");
  const retry = item.feedback ? `\nA previous attempt was rejected: ${item.feedback}\nAvoid that mistake.\n` : "";
  return `Fix these SonarQube issues in the file ${item.file} only.\n${list}\n${retry}
Rules: only read and edit that one file. Do not run any command, test, linter or git operation; never commit or push. The crew runs the tests itself. Shell commands always fail here. Stop as soon as the edit is made.
Change no other file. Keep behaviour identical. Make the smallest possible edit. Do not add NOSONAR, eslint-disable or any other suppression. If an issue cannot be fixed safely, leave it and say why.`;
}

async function callTirion(name, promptFile, seconds = 300) {
  const resultFile = path.join(runDir, "tirion", `${name}.json`);
  fs.mkdirSync(path.dirname(resultFile), { recursive: true });
  fs.rmSync(resultFile, { force: true });
  const q = (s) => `"${s}"`;
  const r = await sh(CFG.tirion, [
    "-C", q(CFG.work), "--prompt", q(`@${promptFile}`),
    "--build-provider-profile", CFG.provider, "--build-base-model", CFG.model,
    "--access", "workspace", "--reasoning-effort", "low", "--timeout", String(seconds),
    "--max-model-requests", "20", "--no-subagents", "--no-memory-auto-save",
    "--prompt-permission-mode", "fail-on-ask", "--format", "result-json", "--result-file", q(resultFile),
  ], { cwd: CFG.work, shell: true, timeoutMs: (seconds + 60) * 1000 });
  return { r, result: readJson(resultFile, null) };
}

async function fix(n) {
  const item = load(n);
  await resetWorktree(item.base, item.branch); // a killed attempt may have left half an edit
  const promptFile = path.join(runDir, "prompts", `${n}.txt`);
  writeAtomic(promptFile, fixPrompt(item));
  log(`[${n}] Tirion fixing ${item.file} (${item.issues.length} issue(s), attempt ${item.attempts})`);
  const { r, result } = await callTirion(`${n}-${item.attempts}-${item.deferrals}`, promptFile);
  const ok = r.code === 0 && result?.outcome?.status === "completed";
  item.tirion = {
    ok, exit: r.code, status: result?.outcome?.status ?? null, session: result?.session_id ?? null,
    inputTokens: result?.usage?.session?.input_tokens ?? null,
    summary: (result?.final_text || "").slice(0, 600),
    error: ok ? null : (result?.error || (result ? `outcome ${result.outcome?.status} (exit ${r.code})` : r.out.trim().slice(-600))),
  };
  save(item);
  log(`[${n}] Tirion ${ok ? "completed" : "FAILED: " + item.tirion.error.slice(0, 200)} (session ${item.tirion.session})`);
}

async function test(n) {
  const item = load(n);
  item.verdict = null;
  item.why = null;
  const reject = (why) => { item.verdict = "rejected"; item.why = why; };
  // Tirion may commit on its own. Fold any commits back into uncommitted changes so we judge the real diff.
  await git(CFG.work, "checkout", "-q", "-B", item.branch);
  await git(CFG.work, "reset", "-q", item.base);
  const changed = (await git(CFG.work, "status", "--porcelain", "--untracked-files=all"))
    .split("\n").filter(Boolean).map((l) => l.replace(/^..?\s+/, "")).filter((f) => !f.startsWith("node_modules"));
  // "incomplete" means Tirion ran out of steps. An edit it already made is still judged by every check below.
  const usable = item.tirion.ok || (item.tirion.status === "incomplete" && changed.length > 0);
  if (!usable) {
    const transient = item.tirion.exit === 75 || TRANSIENT.test(item.tirion.error);
    item.verdict = transient ? "deferred" : "rejected";
    item.why = `Tirion did not finish: ${item.tirion.error.slice(0, 300)}`;
  } else {
    if (!item.tirion.ok) log(`[${n}] Tirion ran out of steps after editing; checking the edit`);
    item.diff = await git(CFG.work, "diff");
    if (changed.length === 0) reject("no change was made");
    else if (changed.length !== 1 || changed[0] !== item.file) reject(`touched files outside the task: ${changed.join(", ")}`);
    else if (/^\+.*(NOSONAR|eslint-disable)/m.test(item.diff)) reject("tried to suppress the warning instead of fixing it");
    else {
      item.tests = await runTests();
      const b = item.baseline;
      if (item.tests.exit !== 0 || item.tests.failing > 0 || item.tests.passing < b.passing || item.tests.pending > b.pending) {
        reject(`tests worse than baseline: ${item.tests.passing} passing / ${item.tests.failing} failing (baseline ${b.passing} / ${b.failing})`);
      }
    }
  }
  save(item);
  log(`[${n}] check: ${item.verdict ?? "passed"}${item.why ? " - " + item.why.slice(0, 200) : ` - ${item.tests.passing} passing`}`);
}

const TRANSIENT = /RESOURCE_EXHAUSTED|quota|rate.?limit|high demand|\b(429|503)\b|SIGTERM|interrupted|timed? ?out/i;

// A second, independent Tirion session that only tries to find what is wrong with the fix.
async function skeptic(n) {
  const item = load(n);
  if (item.verdict) return;
  const promptFile = path.join(runDir, "prompts", `${n}-skeptic.txt`);
  writeAtomic(promptFile, [
    "You are Skeptic, an independent reviewer. Another agent made the change below. Try to prove it is wrong.",
    "Look for changed behaviour, a broken test fixture, a warning that is hidden instead of fixed, or an issue left unfixed.",
    "Do not edit any file. Do not run any command or git operation. You may read the changed file.",
    "Your reply must start with exactly 'VERDICT: PASS' or 'VERDICT: FAIL', followed by one sentence of evidence.",
    "", `File: ${item.file}`, "Issues it had to fix:",
    ...item.issues.map((i) => `- line ${i.line}: ${i.rule}: ${i.message}`),
    "", "Diff:", item.diff,
  ].join("\n"));
  log(`[${n}] Skeptic reviewing ${item.file}`);
  let r, result, text, verdict;
  // A model request can hang or be refused for a while, so ask again without redoing the fix.
  for (let attempt = 1; attempt <= 3; attempt++) {
    ({ r, result } = await callTirion(`${n}-${item.attempts}-${item.deferrals}-skeptic${attempt}`, promptFile, 150));
    text = (result?.final_text || "").trim();
    verdict = text.match(/VERDICT:\s*(PASS|FAIL)/i)?.[1].toUpperCase();
    if (verdict || attempt === 3) break;
    log(`[${n}] Skeptic got no answer (try ${attempt} of 3), trying again in 60s`);
    await sleep(60000);
  }
  await git(CFG.work, "checkout", "-q", "-B", item.branch);
  await git(CFG.work, "reset", "-q", item.base);
  const unchanged = (await git(CFG.work, "diff")) === item.diff;
  item.skeptic = { verdict: verdict ?? "none", text: text.slice(0, 500), session: result?.session_id ?? null };
  if (verdict === "FAIL") {
    item.verdict = "rejected";
    item.why = `Skeptic: ${text.replace(/\s+/g, " ").slice(0, 300)}`;
  } else if (!unchanged) {
    item.verdict = "rejected";
    item.why = "Skeptic session changed files, so the result cannot be trusted";
  } else if (verdict !== "PASS") {
    const error = result?.error || r.out.trim().slice(-300);
    item.verdict = TRANSIENT.test(error) || r.code === 75 ? "deferred" : "rejected";
    item.why = `Skeptic gave no verdict: ${(text || error).slice(0, 200)}`;
  }
  save(item);
  log(`[${n}] Skeptic: ${item.skeptic.verdict}${item.verdict ? " - " + item.why.slice(0, 200) : ""}`);
}

function envValue(name) {
  if (!fs.existsSync(".env")) return null;
  const m = fs.readFileSync(".env", "utf8").match(new RegExp(`^${name}=(.*)$`, "m"));
  return m ? m[1].trim() : null;
}
async function api(url, token, options = {}) {
  const res = await fetch(url, { ...options, headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": "chowkidar", ...options.headers } });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).pathname}`);
  return res.json();
}

async function sonarGate(prNumber) {
  const token = envValue("SONAR_TOKEN");
  for (let i = 0; i < 30; i++) {
    try {
      const data = await api(`https://sonarcloud.io/api/project_pull_requests/list?project=${encodeURIComponent(CFG.projectKey)}`, token);
      const status = data.pullRequests?.find((p) => String(p.key) === String(prNumber))?.status?.qualityGateStatus;
      if (status === "OK" || status === "ERROR") return status;
    } catch (e) {
      log(`sonar gate poll: ${e.message}`);
    }
    await sleep(30000);
  }
  return "UNKNOWN";
}

async function deliver(n) {
  const item = load(n);
  if (item.verdict) {
    log(`[${n}] deliver: ${item.verdict}, nothing committed`);
    await resetWorktree(item.base, item.branch);
    return;
  }
  try {
    if (await git(CFG.work, "status", "--porcelain", "--", item.file)) {
      await git(CFG.work, "add", "--", item.file);
      await git(CFG.work, "commit", "-q", "-m", `fix: ${[...new Set(item.issues.map((i) => i.rule))].join(", ")} in ${item.file}`);
    }
    item.commit = await git(CFG.work, "rev-parse", "--short", "HEAD");
    item.verdict = "fixed-local";
    item.why = "tests passed; SonarQube gate not checked (no pull request requested)";
    if (CFG.openPr) await openPr(item);
  } catch (e) {
    item.verdict = "error";
    item.why = e.message;
  }
  save(item);
  log(`[${n}] deliver: ${item.verdict} - ${item.why}`);
}

async function openPr(item) {
  const token = envValue("GITHUB_TOKEN");
  if (!token) {
    item.why = "tests passed; no GitHub token, so no pull request and no gate check";
    return;
  }
  await git(CFG.work, "push", "-q", "-f", "-u", "origin", item.branch);
  const base = `https://api.github.com/repos/${CFG.repo}/pulls`;
  const owner = CFG.repo.split("/")[0];
  const found = await api(`${base}?state=all&head=${owner}:${item.branch}`, token);
  const body = [
    "Opened by Chowkidar (overnight crew).", "",
    ...item.issues.map((i) => `- \`${i.rule}\` line ${i.line}: ${i.message}`), "",
    `Tests: ${item.tests.passing} passing, ${item.tests.failing} failing (baseline ${item.baseline.passing}/${item.baseline.failing}).`,
    `Skeptic (independent session ${item.skeptic?.session}): ${item.skeptic?.text}`, "",
    `Tirion fixer session: ${item.tirion.session}`,
  ].join("\n");
  const pr = found.find((p) => p.state === "open") || (await api(base, token, { method: "POST", body: JSON.stringify({ title: `Chowkidar: fix ${item.file}`, head: item.branch, base: CFG.baseBranch, body, draft: true }) }));
  item.pr = pr.html_url;
  save(item);
  log(`[${item.n}] pull request ${pr.html_url}, waiting for the SonarQube gate`);
  const gate = await sonarGate(pr.number);
  item.gate = gate;
  if (gate === "OK") {
    item.verdict = "pr-passed";
    item.why = "tests and SonarQube quality gate passed";
  } else if (gate === "ERROR") {
    await api(`${base}/${pr.number}`, token, { method: "PATCH", body: JSON.stringify({ state: "closed" }) });
    item.verdict = "rejected";
    item.why = "SonarQube quality gate failed; pull request closed";
  } else {
    item.verdict = "gate-unknown";
    item.why = "no SonarQube analysis within 15 minutes; pull request left as draft, unverified";
  }
}

// ---------- Omega workflow ----------
async function runWorkflow(n) {
  const cpFile = path.join(runDir, "items", `${n}.cp.json`);
  const step = (name, fn) => tool({
    name,
    description: `${name} step for one file`,
    inputSchema: jsonObjectSchema({}, { additionalProperties: true }),
    annotations: {
      title: name, readOnly: false, destructive: false, idempotent: true, risk: "low",
      approval: { mode: "never", reason: "unattended night shift" },
      provenance: { kind: "local", source: "chowkidar" },
    },
    async execute() {
      log(`[${n}] step ${name} started`);
      await fn(n);
      return { step: name, ok: true };
    },
  });
  const built = defineWorkflow({
    id: "chowkidar-fix",
    name: "chowkidar-fix",
    steps: [step("prepare", prepare), step("fix", fix), step("test", test), step("skeptic", skeptic), step("deliver", deliver)].map((t) => toolStep(t.name, t)),
  });
  const tools = new ToolRegistry();
  for (const t of built.tools) tools.register(t);
  const runner = new AgentWorkflowRunner({
    runtime: new OmegaRuntime({ tools }),
    journal: false,
    onCheckpoint: async (checkpoint, ctx) => writeJson(cpFile, { runId: ctx.workflowRunId, checkpoint }),
  });
  const saved = readJson(cpFile, null);
  if (saved?.checkpoint.phase === "finished") return;
  let out;
  if (saved) {
    const done = ["input", "prepare", "fix", "test", "skeptic", "deliver"].filter((s) => saved.checkpoint.completedNodeIds.includes(s));
    log(`[${n}] RESUMING from checkpoint, already completed: [${done.join(",")}]`);
    out = await runner.resume(built.workflow, { input: "item" }, { checkpoint: saved.checkpoint, runId: saved.runId });
  } else {
    out = await runner.run(built.workflow, { input: "item" });
  }
  if (out.status !== "succeeded") throw new Error(`workflow ${out.status}: ${out.steps.find((s) => s.error)?.error ?? "no detail"}`);
}

// ---------- shift ----------
async function newShift() {
  const id = new Date().toISOString().replace(/[:.]/g, "-");
  runDir = path.join(RUNS, id);
  fs.mkdirSync(runDir, { recursive: true });
  log(`new shift ${id}`);
  let scoutFile = arg("scout-file", null);
  if (!scoutFile) {
    const r = await sh(process.execPath, ["src/scout.mjs", CFG.projectKey]);
    const m = r.out.match(/Saved: (\S+\.json)/);
    if (r.code !== 0 || !m) throw new Error(`Scout failed: ${r.out.slice(-500)}`);
    scoutFile = m[1];
  }
  const scout = readJson(scoutFile);
  const { safe, careful, reject } = scout.counts;
  log(`Scout: ${Number(scout.total)} open issues, safe=${Number(safe)} careful=${Number(careful)} reject=${Number(reject)}`);
  writeJson(path.join(runDir, "scout.json"), scout);

  const base = await git(CFG.target, "rev-parse", CFG.baseBranch);
  await ensureWorktree(base);
  await resetWorktree(base);
  const baseline = await runTests();
  log(`baseline on ${CFG.baseBranch}@${base.slice(0, 7)}: ${Number(baseline.passing)} passing, ${Number(baseline.failing)} failing, ${Number(baseline.pending)} pending`);
  if (baseline.exit !== 0 || baseline.passing === 0) throw new Error(`baseline tests do not pass, refusing to start:\n${baseline.tail}`);

  // One work item per file, safe files first.
  const files = new Map();
  for (const verdict of ["safe", "careful"]) {
    for (const issue of scout.issues.filter((i) => i.verdict === verdict)) {
      if (!files.has(issue.file)) files.set(issue.file, []);
      files.get(issue.file).push(issue);
    }
  }
  if (CFG.openPr) {
    const token = envValue("GITHUB_TOKEN");
    const open = token ? await api(`https://api.github.com/repos/${CFG.repo}/pulls?state=open&per_page=100`, token) : [];
    for (const pr of open) {
      const file = pr.title.match(/^Chowkidar: fix (.+)$/)?.[1];
      if (file && files.delete(file)) log(`skipping ${file}: already has an open pull request ${pr.html_url}`);
    }
  }
  const queue = [...files].slice(0, CFG.maxFiles);
  queue.forEach(([file, issues], index) => {
    const n = index + 1;
    writeJson(itemFile(n), { n, file, issues, base, baseline, branch: `chowkidar/${id.slice(5, 16)}-${n}`, attempts: 1, deferrals: 0, done: false });
  });
  const intervalMin = CFG.hours > 0 ? Math.ceil((CFG.hours * 60) / Math.max(1, queue.length - 1)) : CFG.intervalMin;
  const state = { id, intervalMin, activeMs: 0, startedAt: new Date().toISOString(), base, baseline, items: queue.length, rounds: 0, finished: false };
  writeJson(path.join(runDir, "state.json"), state);
  writeJson(CURRENT, { id });
  log(`queued ${queue.length} file(s), pacing one attempt every ${intervalMin} minute(s) to stay inside free model quota`);
  return state;
}

function report(state) {
  const items = Array.from({ length: state.items }, (_, i) => load(i + 1));
  const scout = readJson(path.join(runDir, "scout.json"));
  const line = (i) => `- \`${i.file}\` (${[...new Set(i.issues.map((x) => x.rule))].join(", ")}): ${i.why}${i.pr ? ` ${i.pr}` : ""}${i.commit ? ` [commit ${i.commit}]` : ""}`;
  const section = (title, list) => [`## ${title} (${list.length})`, ...(list.length ? list.map(line) : ["- none"]), ""];
  const is = (...v) => items.filter((i) => i.done && v.includes(i.verdict));
  const text = [
    "# Chowkidar morning report", "",
    `Shift ${state.id}. Started ${state.startedAt}, last update ${new Date().toISOString()}. ${state.finished ? "Finished." : "Still running."}`,
    `Active work: ${Math.round(state.activeMs / 60000)} minute(s). The rest is deliberate waiting, one attempt every ${state.intervalMin} minute(s), to stay inside free model quota.`,
    `Baseline: ${state.baseline.passing} passing, ${state.baseline.failing} failing.`, "",
    ...section("Passed tests and SonarQube gate", is("pr-passed")),
    ...section("Passed tests only, gate NOT verified", is("fixed-local", "gate-unknown")),
    ...section("Rejected pile", is("rejected", "error", "deferred")),
    ...section("Not finished yet", items.filter((i) => !i.done)),
    `## Refused by Scout, never attempted (${scout.counts.reject})`,
    ...scout.issues.filter((i) => i.verdict === "reject").map((i) => `- \`${i.rule}\` ${i.file}:${i.line}: ${i.reason}`),
  ].join("\n");
  writeAtomic(path.join(runDir, "report.md"), text + "\n");
}

async function main() {
  const current = readJson(CURRENT, null);
  let state = current && !flag("new") ? readJson(path.join(RUNS, current.id, "state.json"), null) : null;
  if (state && !state.finished) {
    runDir = path.join(RUNS, state.id);
    log(`RESUMING shift ${state.id}`);
    await ensureWorktree(state.base);
  } else {
    state = await newShift();
  }
  const stateFile = path.join(runDir, "state.json");

  for (;;) {
    const items = Array.from({ length: state.items }, (_, i) => load(i + 1));
    // Fresh items first, then retries and deferred ones.
    const item = items.filter((i) => !i.done).sort((a, b) => a.attempts + a.deferrals - (b.attempts + b.deferrals) || a.n - b.n)[0];
    if (!item) break;
    const cpFile = path.join(runDir, "items", `${item.n}.cp.json`);
    if (!fs.existsSync(cpFile) && state.nextAt && Date.now() < state.nextAt) {
      log(`waiting until ${new Date(state.nextAt).toISOString()} before the next attempt`);
      while (Date.now() < state.nextAt) {
        await sleep(Math.min(state.nextAt - Date.now(), 15 * 60000));
        if (Date.now() < state.nextAt) log(`still waiting; ${items.filter((i) => !i.done).length} file(s) left`);
      }
    }
    const startedWork = Date.now();
    try {
      await runWorkflow(item.n);
    } catch (e) {
      const failed = load(item.n);
      failed.verdict = "error";
      failed.why = e.message.slice(0, 400);
      save(failed);
      log(`[${item.n}] ERROR ${failed.why}`);
    }
    const after = load(item.n);
    if (after.verdict === "deferred" && after.deferrals < CFG.maxDeferrals) {
      after.deferrals++;
      log(`[${after.n}] deferred, will try again later`);
    } else if (after.verdict === "rejected" && after.attempts < CFG.maxAttempts) {
      after.attempts++;
      if (!/^(Skeptic gave no verdict|Tirion did not finish)/.test(after.why)) after.feedback = after.why;
      log(`[${after.n}] will retry once with the rejection reason as feedback`);
    } else {
      after.done = true;
    }
    save(after);
    fs.rmSync(cpFile, { force: true });
    state.rounds++;
    state.activeMs += Date.now() - startedWork;
    state.nextAt = Date.now() + state.intervalMin * 60000;
    writeJson(stateFile, state);
    report(state);
  }
  state.finished = true;
  writeJson(stateFile, state);
  report(state);
  log(`shift finished. Report: ${path.join(runDir, "report.md")}`);
}

main().catch((e) => {
  log(`FATAL ${e.message}`);
  process.exit(1);
});
