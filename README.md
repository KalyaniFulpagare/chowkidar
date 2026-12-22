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
