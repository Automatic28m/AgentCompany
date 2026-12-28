# Headquarters

A software company whose employees are AI agents and whose CEO is the user. It runs on one Mac and uses an existing Claude plan.

## Starting and stopping

Requirements: macOS, Node.js 24, Claude Code (signed in), GitHub CLI (signed in) and Gitleaks. Set `HQ_PORT` to use a port other than 4310.

```sh
cd hq             # inside the cloned folder
npm install      # first time only
npm run add-project -- /path/to/your/repository   # once for each project
npm run build    # first time, and after changing the web page (stop the office first)
npm start        # starts the office and opens the browser
```

Press Ctrl+C to stop. Work in progress is paused and can continue after a restart. The link contains a code that changes at every start, so do not share it.

## Getting started

1. Select "Ask HR to propose a team" and approve each position. Work can start once a Project Manager, QA, a Release Engineer and at least one engineer have been hired.
2. The system calibrates QA with code that contains planted defects. QA must find all of them before reviewing real work.
3. Assign a task. If the goal is unclear, the PM asks up to 5 questions first, once per task, each with a recommended answer. Check the plan and the acceptance criteria, then approve.
4. Review the changes and the check results. Then approve the push, push it yourself, or send it back for changes.

## The office

| Action | How |
|---|---|
| Turn and tilt | Drag, use the two sliders, or drag the compass |
| Zoom | Mouse wheel, two fingers on the trackpad, or the + and − buttons |
| Move | Arrow keys, or hold Shift and drag. After you click inside a panel, the arrow keys scroll that panel until you click the office |
| Select an employee | Click. Hold Shift to select several |
| Give an order | Right-click |

- The windows show Bangkok's Chao Phraya River. The light follows the real position of the sun in Bangkok. Select the clock to preview another time of day.
- Before you approve a plan, you see its steps and who works in each phase: Plan, Design, Build, Test, Deploy and Maintain. The phases come from the rules the system really uses, and a phase that is not needed is marked as skipped with the reason. You can change, add or remove steps, or ask the PM to change the plan.
- Employees named in a task that is under way stay at their desks on stand-by until their turn: they look towards the door, tap a finger, check the time or scroll the screen. They are free again when the task is paused, stopped, or its PR is open.
- The panel on the left can be expanded to half the screen with the button beside "Close". Content then uses the extra width, and the size is remembered.
- Every task shows a progress bar for these phases, and a checklist of the approved steps. The engineer reports each finished step; the automatic checks and QA confirm the result. When work is sent back, the bar returns to Build and shows the round. There are no percentages or time estimates, because the system has no reliable data for them.
- "Deploy" means delivering the work as a PR or an accepted draft. The app does not install anything on a server. "Maintain" lets you start the next round, a new task linked to the finished one.
- "Project notebook", under Reports, holds the decisions you made for the whole project. The PM copies them from your task or your answers, you remove the wrong ones, and the rest are kept when you approve the delivery. Employees' own conclusions are not stored. Later tasks receive the newest 40. QA doesn't, so its review stays independent.
- Rules you approved can be edited or retired under Reports. The earlier wording is kept, and a retired rule is not proposed again.
- "Files changed" lists every changed file in reading order: code first, then tests, then other files, with the largest changes first in each group.
- A small task uses three agent runs: the PM plans, the engineer builds and QA reviews. The PM's acceptance criteria come straight to you with the plan, so read them before you approve. The system writes the branch name, commit message and PR text from the recorded results, and doesn't use the project's PR template. Medium and large tasks still have QA check the criteria and a Release Engineer write the PR.
- The PM, the engineer and QA receive the files a task names inside their instructions, up to 60,000 characters in total and 40 KB per file. Denied paths are never included, and personal data is hidden. They open other files themselves.
- Before every plan, build or rework round, the system runs `git fetch` for the base branch and starts from `origin/<base branch>`. Your own branch, local base branch and open files are never changed. Work sent back is moved onto the latest version, and files changed on both sides are marked for the engineer. If the fetch fails, planning and building stop with the reason, and "Resume" tries again. Questions, reports and other reading use the last fetched version and say so. A repository without `origin` uses its local branch.
- `google_sheets` in the project file lets employees read chosen tabs of a Google Sheet. The system downloads read only CSV copies at the same moments, hides emails, phone numbers and network addresses, and never writes to the sheet. People's names are not hidden, so leave such tabs out. The sheet needs General access "Anyone with the link" as Viewer. If a tab can't be read, the last copy is used and marked as older.
- "Reports" lets you ask any employee for a PDF report, in English or Thai. The employee only reads the project, and the finished file comes back to your Inbox. Files are kept in `hq/data/reports/`. The PDF is printed by a Chromium-based browser on this Mac, such as Google Chrome; set `HQ_BROWSER` to choose one. Install the TH Sarabun New font for the intended look; without it, a standard font is used.
- Reports follow your own method when `~/.claude/skills/clear-presentation/SKILL.md` exists. Set `HQ_REPORT_GUIDE` to use another text file. The file is read again for each report, and Live activity shows which method was used. Without a file, the built-in report rules apply.
- Reports can contain bar and line charts. Employees supply the numbers, and the system draws the chart.
- You can attach up to 5 pictures to a task, a question, a report request or a "Send back for changes" note: paste with Cmd+V, drop the files on the text box, or select "Add pictures". Large pictures are made smaller, and hidden data such as the location is removed. Copies are kept in `hq/data/pictures/`.
- "Employees" lists everyone, with a detail page and a leaderboard for output, quality and efficiency. An employee without data is not ranked.
- On an employee's page, "Ask a follow-up" under an answer continues the conversation: the employee receives the earlier questions, answers and pictures. Select a task under "About" to let the employee read that task's code before it is merged. Access is read only. The answer is announced in your Inbox until you have read it.
- Employees without work choose what to do at random and change every 20 to 50 seconds: coffee in the cafeteria, the game room, a walk around the office, a rest at the desk, or a chat in groups of 2 or 3. When work arrives they start on a tablet while walking back, then continue on the laptop at the desk. They stop moving after 5 minutes without mouse or keyboard input, which saves the GPU. This uses no quota.
- "2D view" turns the 3D scene off completely.

## Testing

```sh
npm test                               # uses no quota
npm run test:live                      # uses real agents and your first project; HQ_PROJECT=<id> picks another
HQ_TASK="..." npm run test:live        # also completes one small real task, without pushing
node tests/compare.ts <hq folder> <name> out.jsonl   # uses real agents: runs the same two tasks on any version, then records tokens and hidden test results
DEMO_TEAM=1 node tests/demo.ts         # demo office, uses no quota
```

To try a new web page without touching the office in use, build it with `HQ_DIST=.preview npx next build` and run the demo with the same variable.

## Troubleshooting

| Problem | Solution |
|---|---|
| The session code has expired | Open the latest link shown in Terminal |
| The sign-in has expired | Open Claude Code, run `/login`, then select "Resume work" |
| Work stopped because of the quota | Wait for the time shown. The system continues by itself. To go on sooner, start once with `HQ_QUOTA_5H=95 npm start` (the normal limit is 70, the highest is 95). It never goes into paid extra usage |
| The safeguards are incomplete | Agents do not start. Read the failed items in Live activity |
| There are already 3 working copies | Deliver or cancel an unfinished task first |

## Where data is kept

- `hq/data/`: the company database
- `workspaces/`: working copies, the library and installed packages
- `drafts/`: documents accepted by the CEO
- `projects/<name>/project.yaml`: project registration files. Git ignores them, so they are never published
