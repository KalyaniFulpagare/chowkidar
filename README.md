\# Chowkidar 🛡️



\*\*Your overnight AI-powered software quality guardian.\*\*



Chowkidar is an autonomous, multi-agent software maintenance system designed to investigate code quality issues, propose fixes, validate changes, and prepare a transparent morning report.



Built for the \*\*WeMakeDevs Night Shift Hackathon 2026\*\*.



\## The Problem



Software quality issues accumulate while developers are busy with other work. Reviewing findings, investigating failures, applying fixes, and validating changes can become repetitive and time-consuming.



Chowkidar aims to automate this workflow through a coordinated team of AI agents.



\## The Vision



Chowkidar is designed around three specialised agents:



\- \*\*Scout:\*\* Discovers and analyses code quality issues from SonarQube.

\- \*\*Fixer:\*\* Uses Sonar Tirion to investigate issues and propose code fixes.

\- \*\*Gatekeeper:\*\* Validates proposed changes through tests and SonarQube quality gates before preparing a pull request.



A morning report summarises completed work, validation results, unresolved issues, and failures.



\## Architecture



The project uses:



\- \*\*Omega:\*\* Agent orchestration and persistent workflow execution.

\- \*\*Tirion:\*\* AI-powered coding and remediation.

\- \*\*SonarQube Cloud:\*\* Static analysis and quality gate validation.

\- \*\*GitHub:\*\* Version control and pull request workflow.



\## Design Principles



1\. \*\*Autonomy:\*\* Execute repetitive maintenance workflows with minimal human intervention.

2\. \*\*Reliability:\*\* Preserve execution state and recover from interruptions.

3\. \*\*Quality First:\*\* Never bypass or weaken quality gates to force a successful result.

4\. \*\*Transparency:\*\* Report failures and unresolved issues honestly.

5\. \*\*Human Oversight:\*\* Keep proposed code changes reviewable before merging.



\## Current Status



🚧 Under development.



This repository is being developed during the WeMakeDevs Night Shift Hackathon (December 17–23, 2026).



Planned milestones:



\- \[ ] Omega agent orchestration

\- \[ ] SonarQube issue discovery

\- \[ ] Tirion-powered remediation

\- \[ ] Automated test execution

\- \[ ] Quality gate validation

\- \[ ] Pull request generation

\- \[ ] Persistent execution and crash recovery

\- \[ ] Six-hour unattended execution

\- \[ ] Morning report generation



Features will be marked complete as they are implemented and verified.



\## Repository



\[GitHub: KalyaniFulpagare/chowkidar](https://github.com/KalyaniFulpagare/chowkidar)



\## License



This project is licensed under the MIT License. See \[LICENSE](LICENSE) for details.



