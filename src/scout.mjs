import fs from "node:fs";

const PROJECT_KEY = process.argv[2] || "KalyaniFulpagare_mustache.js";

function loadEnv() {
  const env = {};
  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

// Rules are checked in order. The first match wins, and every verdict carries a reason.
const RULES = [
  { match: (i) => i.file.startsWith(".github/"), verdict: "reject", reason: "CI workflow file: out of scope for the crew (a wrong edit can break CI)" },
  { match: (i) => i.rule === "javascript:S1523", verdict: "reject", reason: "dynamic code execution: needs a human security judgement, not an automatic fix" },
  { match: (i) => i.rule === "Web:S5725", verdict: "reject", reason: "needs a correct integrity hash from the CDN file, which the crew cannot verify" },
  { match: (i) => i.rule === "javascript:S905" && i.file.startsWith("test/_files/"), verdict: "reject", reason: "test fixture loaded as data: changing it would likely break the tests" },
  { match: (i) => ["Web:S5254", "Web:PageWithoutTitleCheck", "javascript:S7773"].includes(i.rule), verdict: "safe", reason: "small, behaviour-neutral edit" },
  { match: () => true, verdict: "careful", reason: "behaviour could change: needs tests plus an independent check" },
];

const env = loadEnv();
if (!env.SONAR_TOKEN) {
  console.error("SONAR_TOKEN missing in .env");
  process.exit(1);
}

const url = `https://sonarcloud.io/api/issues/search?componentKeys=${encodeURIComponent(PROJECT_KEY)}&resolved=false&ps=500`;
const res = await fetch(url, { headers: { Authorization: `Bearer ${env.SONAR_TOKEN}` } });
if (!res.ok) {
  console.error(`SonarQube API error: HTTP ${res.status}`);
  process.exit(1);
}
const data = await res.json();
if (data.total > data.issues.length) console.warn(`WARNING: only ${Number(data.issues.length)} of ${Number(data.total)} issues fetched`);

const prefix = PROJECT_KEY + ":";
const issues = data.issues.map((x) => {
  const issue = {
    key: x.key,
    rule: x.rule,
    severity: x.severity,
    type: x.type,
    file: x.component.startsWith(prefix) ? x.component.slice(prefix.length) : x.component,
    line: x.line ?? null,
    message: x.message,
  };
  const rule = RULES.find((r) => r.match(issue));
  return { ...issue, verdict: rule.verdict, reason: rule.reason };
});

const counts = { safe: 0, careful: 0, reject: 0 };
for (const i of issues) counts[i.verdict]++;

fs.mkdirSync("runs", { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = `runs/scout-${stamp}.json`;
fs.writeFileSync(`${out}.tmp`, JSON.stringify({ generatedAt: new Date().toISOString(), project: PROJECT_KEY, total: issues.length, counts, issues }, null, 2));
fs.renameSync(`${out}.tmp`, out);

console.log(`Scout: ${issues.length} open issues in ${PROJECT_KEY}`);
console.log(`  safe=${counts.safe}  careful=${counts.careful}  reject=${counts.reject}`);
for (const v of ["safe", "careful", "reject"]) {
  console.log(`\n== ${v.toUpperCase()} ==`);
  for (const i of issues.filter((x) => x.verdict === v)) console.log(`${i.rule} | ${i.file}:${i.line} | ${i.reason}`);
}
console.log(`\nSaved: ${out}`);
