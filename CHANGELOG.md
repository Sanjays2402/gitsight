# Changelog

## Unreleased
### Added
- **Contributing guide**: added `CONTRIBUTING.md` with setup, the web app, tests, where code belongs and the pull request checklist, and linked it from the README.
- **Graph density**: switch the commit graph between comfortable and compact rows. In VS Code use the graph toolbar or `gitsight.graph.density`; in the web app use the toolbar, `d`, or the command palette. Your scroll position is kept.

### Security
- **Web companion**: refuse requests from other origins and non-loopback hosts. It previously sent `Access-Control-Allow-Origin: *`, so any website open in your browser could read the served repository, and could apply or drop stashes when `gitsight.web.allowMutations` was on.

### Fixed
- Branch lines in the commit graph now meet at their shared parent and release the extra lanes in VS Code, the web app and exported graphs.
- **Web companion**: the app opened to a blank page because the build only resolved its assets under `/gitsight/`. The packaged extension also left out files the companion needs, and could start VS Code instead of Node.
- **Commit graph**: rows no longer drift away from their graph nodes further down the history (web app and VS Code).
- **Web app**: palette and repo menus now close; `j` / `k` keep the selection in view in short histories.
- **Range diff**: the code columns get the width that oversized line-number gutters were taking.
- **Interactive rebase**: Apply now follows the chosen order and actions, keeps edited subjects and reports an edit stop as a pause.
- **Windows**: blame heatmap, open-at-commit and restore-from-commit work for files in subfolders.
- **Windows**: repositories under `gitsight.web.root` can be opened, and ignored-file paths use `/`.
- **Forgotten-file nudge + stash naming**: unquote git's C-style quoted paths (`"docs/my notes.md"`, octal escapes like `"\303\244pfel.txt"`). Paths with spaces or unicode no longer slip out of the forgotten-file diagnostic or get quoted names in stash suggestions.

## 1.16.0 — 2026-05-24
### Added
- **Stacked PR Navigator** — Graphite/Sapling-style stacked-branch workflow. Auto-infers parent branches via merge-base, lets you walk up/down the stack, rebase onto parent, restack the whole chain, and push all branches atomically. Stores explicit overrides in `branch.<name>.gitsight-parent`. Command: `GitSight: Stacked PR Navigator` (default keybinding `Cmd/Ctrl+Shift+K`).
- **Worktree Status-Bar Pill** — current worktree name + branch in the status bar, click to switch. Hidden when only one worktree exists. Configurable via `gitsight.worktreePill.enabled`.
- **Diff Word-Wrap Toggle** — one-click toolbar button on the diff editor to flip word wrap without diving into settings. Command: `GitSight: Toggle Word Wrap (Diff)`.

## 1.15.0 — 2026-05-24
### Added
- **Commit Graph Themes** — 8 palettes for the commit graph: Default, Catppuccin Mocha, Tokyo Night, Dracula, Nord, Gruvbox, Solarized, Monochrome. Pick via `GitSight: Pick Commit Graph Theme…` or set `gitsight.graph.theme`.

## 1.14.0 — 2026-05-24
### Added
- **Commit Sparkline** — status-bar mini-chart (`▁▂▃▄▅▆▇█`) of your last 14 days of commits with total count. Configurable window (`gitsight.sparkline.days`, 1-90) and author filter (`gitsight.sparkline.author`: `all` or `me`). Click jumps to the full activity heatmap. Auto-refreshes every 5 minutes.

## 1.13.0 — 2026-05-24
### Added
- **CI Status Panel** — polls every 60s and surfaces the most recent **GitHub Actions** or **Azure Pipelines** run in the status bar with a color-coded pill (green/yellow/red). Click for the full list of recent runs in a quick-pick — selecting one opens it in the browser. Auto-detects host from the `origin` remote; uses `gh run list` or `az pipelines runs list`.

## 1.12.0 — 2026-05-24
### Added
- **CODEOWNERS Overlay** — auto-loads `CODEOWNERS`, `.github/CODEOWNERS`, or `docs/CODEOWNERS`. Adds a status-bar pill showing owners of the active file (warning style if no rule matches). Click to view the full rule list as markdown.
- `GitSight: CODEOWNERS — Check Staged Files` flags staged files that require review from owners you are not part of (great before pushing in enterprise repos).

## 1.11.0 — 2026-05-24
### Added
- **Branch Protection Viewer** — `GitSight: Show Branch Protection Rules…` pulls the live policy for a chosen branch from GitHub (`gh api`) or Azure DevOps (`az repos policy list`) and renders a clean markdown table: required reviewers, required status checks, linear history, signed commits, admin enforcement, force-push & deletion permissions. Works on both `github.com` and `dev.azure.com` remotes.

## 1.10.0 — 2026-05-24
### Added
- **AI Code Review** (Copilot-powered) — three entry points:
  - `AI Review (Staged / Working)` — review what you're about to commit. Available as a button in the SCM panel title bar next to the AI commit-message button.
  - `AI Review Commit…` — right-click any commit in the GitSight commits view, or run from the palette with a SHA.
  - `AI Review Range…` — review any `git diff` range (e.g. `main..HEAD`).
- Output is a structured markdown report: Summary, Issues (with 🔴/🟡/🟢 severity + suggested fixes), Nits, Approval verdict.

## 1.9.0 — 2026-05-24
### Added
- **Stash Visualizer** — webview showing every stash with diff preview, file-level changes (A/M/D/R), and per-file checkboxes. Apply only the files you want with **Apply selected files** — no need to pop the whole stash. Standard Apply / Pop / Drop / View diff also available per stash.

## 1.8.0 — 2026-05-24
### Added
- **Bisect Wizard** — guided `git bisect` with status-bar indicator: Start (pick known good/bad), Mark Good/Bad/Skip, Automated Run (any shell command), Reset. Auto-detects when a bisect is in progress and surfaces a yellow status pill anywhere in the workspace.

## 1.7.0 — 2026-05-24
### Added
- **AI Changelog Generator** — `GitSight: Generate AI Changelog…` picks a commit range (last 20/50, since latest tag, between tags, or custom) and uses your selected Copilot model to produce a polished Keep-a-Changelog markdown section (Added/Changed/Fixed/Removed) ready to paste into `CHANGELOG.md`.

## 1.6.0 — 2026-05-24
### Added
- **Worktree quick-switcher** — `GitSight: Switch Worktree…` (Cmd+Shift+W / Ctrl+Shift+W) opens a quick-pick listing every worktree with branch, lock status, and current-marker. One click opens it in a new VS Code window. Inline shortcuts for *Create new worktree…* and *Remove a worktree…*.
- Keybinding `Cmd+Alt+M` / `Ctrl+Alt+M` for `GitSight: Pick AI Model`.

## 1.5.0 — 2026-05-24
### Changed — Enterprise AI
- **GitHub Copilot is now the only supported AI provider.** Removed Ollama and any local-model code paths so GitSight is safe to deploy in enterprise environments (Microsoft, regulated orgs, etc.) where local LLMs and third-party API keys are prohibited.
- Added **`GitSight: Pick AI Model`** — quick-pick lists every Copilot Chat model the user has access to (GPT-4o, Claude Sonnet, o1, etc.) and persists the choice in `globalState`.
- Added **`GitSight: Sign in to GitHub Copilot`** — one-click sign-in / install prompt when no Copilot models are detected. Routes through the official `GitHub.copilot-chat` extension.
- Added **`GitSight: Show AI Status / Available Models`** — diagnostic command showing active model + every model the user can pick from.
- AI commit messages and commit explanations now route through the selected Copilot model.

## 1.4.0 — 2026-05-24
### Added
- **Filter Pull Requests by author** — three new commands in the PR view title bar:
  - `Filter Pull Requests by Author…` → quick-pick with `@me`, all current PR authors, custom input.
  - `Show My Pull Requests (@me)` → one-click "just mine" view (resolves login via `gh api user` / `az account show`).
  - `Clear PR Author Filter` (only shown when a filter is active).
- Persistent filter — selection survives reloads via `workspaceState`.
- Inline filter chip at top of PR sidebar (click ✕ to clear) + group counts show `N of TOTAL` while filtered.

## 1.3.0 — 2026-05-24
### Added
- **Split-diff range viewer** — Compare any two refs (`main` ↔ `feature/foo`) in a GitHub-style side-by-side view with file tree, per-file +/- stats, and chunk-level highlighting. Command: `GitSight: Compare Refs (Split Diff)`.
- **Merge conflict 3-pane resolver** — Visual conflict resolution with Accept Ours / Accept Theirs / Accept Both / Edit per chunk. Saves and stages in one click. Command: `GitSight: Resolve Merge Conflicts`.
- **GitHub Issues sidebar** — Full Issues view alongside Pull Requests. Filter by All / Assigned to Me / Created by Me. Click any issue to open a rich webview with full body and comment thread. Backed by `gh` CLI.
- **Contribution Activity Heatmap** — GitHub-style year-long contribution grid with current streak, longest streak, total commits, active days. Filter by author. Pure local git log — no API calls.

## 1.2.0 — 2026-05-24
### Added
- **Azure DevOps support** — Pull Requests sidebar now auto-detects ADO remotes (`dev.azure.com`, legacy `*.visualstudio.com`) and lists PRs via `az repos pr` CLI alongside existing GitHub support.
- Multi-provider PR abstraction (`PrProvider` interface) — easy path to GitLab/Bitbucket next.
- Provider badge in PR sidebar + webview ("GitHub" / "Azure DevOps").
- Remote URL parser (`hostDetect.ts`) supporting GitHub, ADO (new + legacy), GitLab, Bitbucket with correct commit/PR/MR web URLs per host.

### Changed
- PR sidebar gracefully degrades with actionable error messages when `gh` or `az` CLI is missing / unauthenticated.
- `gitsight.openPr` webview now provider-aware (renders ADO reviewer vote → APPROVED/REJECTED/WAITING_FOR_AUTHOR).

## 1.1.0 — 2026-05-24
### Added
- Blame Heatmap webview — full-file blame with red→blue heat strip, author dots, legend.
- Interactive Rebase webview — drag-to-reorder commits, action dropdowns, inline message editing. Applies via `git rebase -i` with temp sequencer editor.
- Historic file virtual filesystem (`gitsight://`) — open any file at any commit as a real editor tab; supports diff-against-working.
- GitHub Pull Requests sidebar — grouped by Open/Draft/Merged/Closed, status check + review badges, rich PR webview, checkout command. Requires `gh` CLI.
- Standalone screenshot renderers in `scripts/` for documentation/marketplace listing.

### Changed
- Sidebar grew from 11 to 12 tree views.
- README expanded with screenshots for all major features.

## 1.0.0 — 2026-05-24
### Added
- Initial release. Commit Graph webview, inline blame, file/line history, worktrees, branches, tags, stashes, contributors, remotes, AI commit messages, AI commit explanations, status bar.
