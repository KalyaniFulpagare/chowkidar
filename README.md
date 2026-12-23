# Chowkidar

An overnight crew that fixes SonarQube issues with Tirion, checks every fix, and reports honestly, including what it refused and what failed.

Built during the WeMakeDevs Night Shift hackathon (December 2026).

## The crew

| Role | What it does | How |
|---|---|---|
| Scout | Reads open SonarQube issues and marks each one safe, careful or reject, with a reason | Plain code, ordered rules (`src/scout.mjs`) |
| Fixer | Fixes one file on its own branch | Headless Tirion |
| Gatekeeper | Rejects a fix that changes nothing, touches other files, suppresses the warning or makes tests worse | Plain code |
| Skeptic | A second, independent Tirion session that tries to prove the fix wrong | Headless Tirion |

A fix that survives is committed, pushed and opened as a **draft** pull request. The crew then waits for the SonarQube quality gate. A failed gate closes the pull request. Nothing is merged automatically.

## How Omega is used

Each file is one Omega workflow (`@future-agi/omega-core`) of tool steps:

`prepare -> fix -> test -> skeptic -> deliver`

A checkpoint is written to disk after every step (temp file, then rename). If the process is killed, starting it again resumes the workflow without redoing finished steps. An interrupted step runs again from its start, so the steps are written to be safe to repeat.

## Results from 22-23 December

Target: a fork of mustache.js with 38 open SonarQube issues. Scout refused 25 of them.

Passed tests and the SonarQube quality gate, open as draft pull requests:

| PR | File | Run |
|---|---|---|
| [#1](https://github.com/KalyaniFulpagare/mustache.js/pull/1) | `amd.html` | short test run, before the Skeptic was added |
| [#2](https://github.com/KalyaniFulpagare/mustache.js/pull/2) | `global-scope.html` | short test run, Skeptic rejected the first attempt |
| [#5](https://github.com/KalyaniFulpagare/mustache.js/pull/5) | `null_string.js` | overnight run |
| [#6](https://github.com/KalyaniFulpagare/mustache.js/pull/6) | `parse-test.js` | overnight run |

Rejected in the overnight run:

- `mustache.js`: the Skeptic rejected the fix.
- `helper.js`: the fix broke the tests.
- `falsy.js` and `falsy_array.js`: the quality gate failed and the crew closed pull requests #3 and #4.

Logs and the generated report are in [docs/overnight-run](docs/overnight-run). The overnight shift started at 13:15 IST and finished at about 03:50 IST. It was restarted once, at 17:26 IST, to load a code fix, then ran unattended to the end.

Two things to know when reading those logs:

- The second attempts for `falsy.js` and `falsy_array.js` reused the closed pull requests, and the gate answered within seconds. That was most likely the result of the first attempt, so treat those two second rejections as unverified. The code no longer reuses a closed pull request.
- The code changed during the day as problems showed up (see the commit history).

## Run it

Needs Node 24, Git, Tirion with a model key set through `tirion auth set`, and a local clone of the target repository with its dependencies installed.

Create `.env` (never commit it):

```
SONAR_TOKEN=...
GITHUB_TOKEN=...
```

`GITHUB_TOKEN` needs "Pull requests: read and write" on the target fork only.

```
npm install
node src/crew.mjs --new --hours 6.5 --open-pr --target <path to target clone> --work <path for the crew worktree>
```

To resume after a stop, run the same command **without** `--new`.

Other options: `--max-files`, `--interval-min`, `--project` (SonarQube project key), `--repo` (owner/name), `--model`, `--provider`. The defaults point at the author's fork of [mustache.js](https://github.com/KalyaniFulpagare/mustache.js).

Each run writes `runs/<id>/shift.log`, `state.json`, `scout.json` and `report.md`.

## Pacing

The crew runs on a free model quota, so it spreads the work out and waits between files. A long shift is mostly waiting. The report states how many minutes were active work.

## Limits

- Only tested on one target: a fork of mustache.js, whose tests need Node 16.
- SonarQube Vortex is not available on the free plan, so the Gatekeeper checks the pull-request quality gate instead.
- Scout's rules were written for the issues in this target.
- The model can fail to finish, and Tirion may commit on its own. The crew folds such commits back and judges the real diff.
- Passing tests do not prove that a change is correct. A person should review each pull request.

## License

MIT. See [LICENSE](LICENSE). The target project belongs to its own authors.
 
## How it was built 
 
Claude wrote most of the crew code. Tirion refactored the triage rules and added their tests, and inside the crew it writes every fix and reviews it in a second session. Run the tests with npm test. 
 
AI tools used besides Tirion: Claude for most of the crew code and the demo video, and Gemini 3.1 Flash-Lite as the model Tirion runs on. The overnight run log is in runs/overnight/shift.log. 
