# Chowkidar morning report

Shift 2026-12-22T07-45-43-974Z. Started 2026-12-22T07:45:55.469Z, last update 2026-12-22T22:20:02.433Z. Finished.
Active work: 16 minute(s). The rest is deliberate waiting, one attempt every 78 minute(s), to stay inside free model quota.
Baseline: 187 passing, 0 failing.

## Passed tests and SonarQube gate (2)
- `test/_files/null_string.js` (javascript:S7773): tests and SonarQube quality gate passed https://github.com/KalyaniFulpagare/mustache.js/pull/5 [commit f6eedbb]
- `test/parse-test.js` (javascript:S1534): tests and SonarQube quality gate passed https://github.com/KalyaniFulpagare/mustache.js/pull/6 [commit f938b75]

## Passed tests only, gate NOT verified (0)
- none

## Rejected pile (4)
- `mustache.js` (javascript:S6861, javascript:S8786): Skeptic: VERDICT: FAIL. The original regular expressions did not suffer from catastrophic backtracking because the `\s` token and the target characters (`=` or `}`) are disjoint sets, meaning the regex engine does not need to backtrack, making the change a functional regression that unnecessarily restricts t
- `test/helper.js` (javascript:S2703): tests worse than baseline: 0 passing / 0 failing (baseline 187 / 0)
- `test/_files/falsy.js` (javascript:S1764): SonarQube quality gate failed; pull request closed https://github.com/KalyaniFulpagare/mustache.js/pull/3 [commit 89a38be]
- `test/_files/falsy_array.js` (javascript:S1764): SonarQube quality gate failed; pull request closed https://github.com/KalyaniFulpagare/mustache.js/pull/4 [commit 5bdc367]

## Not finished yet (0)
- none

## Refused by Scout, never attempted (25)
- `githubactions:S6505` .github/workflows/usage.yml:17: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S8543` .github/workflows/usage.yml:17: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S6505` .github/workflows/verify.yml:49: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S8543` .github/workflows/verify.yml:49: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S6505` .github/workflows/verify.yml:15: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S8543` .github/workflows/verify.yml:15: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S6505` .github/workflows/usage.yml:75: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S8543` .github/workflows/usage.yml:75: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S6505` .github/workflows/usage.yml:103: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S8543` .github/workflows/usage.yml:103: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S6505` .github/workflows/usage.yml:123: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S7637` .github/workflows/usage.yml:132: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `Web:S5725` test/module-systems/_fixtures/amd.html:4: needs a correct integrity hash from the CDN file, which the crew cannot verify
- `githubactions:S6505` .github/workflows/verify.yml:81: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S8543` .github/workflows/verify.yml:81: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S6505` .github/workflows/verify.yml:35: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `githubactions:S8543` .github/workflows/verify.yml:35: CI workflow file: out of scope for the crew (a wrong edit can break CI)
- `javascript:S905` test/_files/empty_sections.js:1: test fixture loaded as data: changing it would likely break the tests
- `javascript:S905` test/_files/empty_template.js:1: test fixture loaded as data: changing it would likely break the tests
- `javascript:S905` test/_files/malicious_template.js:1: test fixture loaded as data: changing it would likely break the tests
- `javascript:S905` test/_files/multiline_comment.js:1: test fixture loaded as data: changing it would likely break the tests
- `javascript:S905` test/_files/two_sections.js:1: test fixture loaded as data: changing it would likely break the tests
- `javascript:S905` test/_files/uses_props_from_view_prototype.js:30: test fixture loaded as data: changing it would likely break the tests
- `javascript:S1523` test/render-test.js:231: dynamic code execution: needs a human security judgement, not an automatic fix
- `javascript:S1523` test/mustache-spec-test.js:81: dynamic code execution: needs a human security judgement, not an automatic fix
