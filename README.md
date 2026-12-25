# Agent Company

A software company that runs on your Mac. Its employees are AI agents, and you are the CEO: you assign work, approve plans and decide what is pushed. Employees work in separate copies, so your repositories are not edited directly.

## Quick start

You need macOS, [Node.js 24](https://nodejs.org), Claude Code (signed in), GitHub CLI (signed in) and Gitleaks. With Homebrew, `brew install gh gitleaks` installs the last two.

```sh
git clone <address of this repository> agent-company
cd agent-company/hq
npm install
npm run add-project -- /path/to/your/repository
npm run build
npm start
```

`add-project` reads your Git repository without changing it and writes `projects/<id>/project.yaml`. Review that file before you start, mainly `denied_paths` (files employees never receive) and `checks` (your test commands). Every field is explained in [project.example.yaml](projects/project.example.yaml).

Then follow [Getting started](hq/README.md#getting-started) to hire a team and assign the first task.

## What stays on your computer

Git ignores `projects/<id>/`, `workspaces/`, `drafts/` and `hq/data/`. Your projects, working copies and company database are therefore not included when you publish a fork.

Agents use your own Claude plan, and the content they read is sent to that service. Use `denied_paths` for anything that must not be shared.

## Licence

[MIT](LICENSE)
