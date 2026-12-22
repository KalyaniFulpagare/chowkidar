import fs from "node:fs";
import { AgentWorkflowRunner, OmegaRuntime, ToolRegistry, defineWorkflow, toolStep, tool, jsonObjectSchema } from "@future-agi/omega-core";

const DIR = process.argv.find((a) => a.startsWith("--state-dir="))?.split("=")[1] || "spike-state";
const CP_FILE = `${DIR}/checkpoint.json`;
const LOG_FILE = `${DIR}/log.txt`;
fs.mkdirSync(DIR, { recursive: true });

const crashIn = (process.argv.find((a) => a.startsWith("--crash-in=")) || "").split("=")[1];

function log(msg) {
  const line = `${new Date().toISOString()} ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + "\n");
}

// Write to a temp file, then rename, so a crash can never leave a half-written checkpoint.
function saveAtomic(file, data) {
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

function dummyStep(name) {
  return tool({
    name,
    description: `Spike step ${name}`,
    inputSchema: jsonObjectSchema({}, { additionalProperties: true }),
    annotations: {
      title: name, readOnly: false, destructive: false, idempotent: true, risk: "low",
      approval: { mode: "never", reason: "spike" },
      provenance: { kind: "local", source: "spike" },
    },
    async execute() {
      log(`running step ${name}`);
      await new Promise((r) => setTimeout(r, 3000));
      if (crashIn === name) {
        log(`SIMULATED CRASH inside step ${name}`);
        process.exit(1);
      }
      log(`finished step ${name}`);
      return { step: name, ok: true };
    },
  });
}

const built = defineWorkflow({
  id: "spike",
  name: "spike",
  steps: ["A", "B", "C", "D"].map((n) => toolStep(n, dummyStep(n))),
});
const workflow = built.workflow;

const registry = new ToolRegistry();
for (const t of built.tools) {
  registry.register(t);
}

const runtime = new OmegaRuntime({ tools: registry });

console.log("Registry get:", typeof registry.get);
console.log("Runtime tools get:", typeof runtime.tools.get);
console.log("Same registry:", runtime.tools === registry);

const runner = new AgentWorkflowRunner({
  runtime,
  journal: false,
  onCheckpoint: async (checkpoint, ctx) => {
    saveAtomic(CP_FILE, { runId: ctx.workflowRunId, checkpoint });
    log(`checkpoint saved: phase=${checkpoint.phase} completed=[${checkpoint.completedNodeIds.join(",")}]`);
  },
});

let out;
if (fs.existsSync(CP_FILE)) {
  const saved = JSON.parse(fs.readFileSync(CP_FILE, "utf8"));
  if (saved.checkpoint.phase === "finished") {
    log("previous run already finished; delete the spike-state folder to start over");
    process.exit(0);
  }
  log(`RESUMING from checkpoint, already completed: [${saved.checkpoint.completedNodeIds.join(",")}]`);
  out = await runner.resume(workflow, { input: "spike" }, { checkpoint: saved.checkpoint, runId: saved.runId });
} else {
  log("starting a fresh run");
  out = await runner.run(workflow, { input: "spike" });
}
log(`run ended with status=${out.status}`);
console.log(JSON.stringify(out.steps, null, 2));
