export const RULES = [
  { match: (i) => i.file.startsWith(".github/"), verdict: "reject", reason: "CI workflow file: out of scope for the crew (a wrong edit can break CI)" },
  { match: (i) => i.rule === "javascript:S1523", verdict: "reject", reason: "dynamic code execution: needs a human security judgement, not an automatic fix" },
  { match: (i) => i.rule === "Web:S5725", verdict: "reject", reason: "needs a correct integrity hash from the CDN file, which the crew cannot verify" },
  { match: (i) => i.rule === "javascript:S905" && i.file.startsWith("test/_files/"), verdict: "reject", reason: "test fixture loaded as data: changing it would likely break the tests" },
  { match: (i) => ["Web:S5254", "Web:PageWithoutTitleCheck", "javascript:S7773"].includes(i.rule), verdict: "safe", reason: "small, behaviour-neutral edit" },
  { match: () => true, verdict: "careful", reason: "behaviour could change: needs tests plus an independent check" },
];

export function evaluateIssue(issue) {
  const rule = RULES.find((r) => r.match(issue));
  return { ...issue, verdict: rule.verdict, reason: rule.reason };
}
