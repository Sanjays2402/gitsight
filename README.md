# GitSight

[![CI](https://github.com/Sanjays2402/gitsight/actions/workflows/ci.yml/badge.svg)](https://github.com/Sanjays2402/gitsight/actions/workflows/ci.yml)

**Git visualization for VS Code, supercharged.** A free, open-source alternative to GitLens — with the headline Pro features built in.

> Commit Graph. Inline Blame. File & Line History. Worktrees. Branch & Tag Explorer. Compare. AI Commit Messages. All free.

[![GitSight commit graph inside VS Code](screenshots/commit-graph-hero.png)](#package--install)

**[Build & install GitSight →](#package--install)** · [Browse the feature tour](#screenshots)

Open a Git repository in VS Code, explore its commit graph, and select a commit to inspect its changes. Installation currently uses a locally packaged VSIX.

## Screenshots

### Commit Graph
Multi-lane graph webview with branch/tag/HEAD ref pills, per-author colors, live search.

Switch between comfortable and compact rows from the toolbar, or with `gitsight.graph.density`:

![Comfortable and compact graph rows side by side](screenshots/graph-density.png)

### Web App
The same graph in your browser, with activity, contributors, blame, compare and stash views. It runs on your machine and only answers requests from it. Command: **GitSight: Open Web App**.

![Web app commit graph with a commit open](screenshots/web-graph.png)

| Blame | Activity |
|---|---|
| ![Web app blame heatmap](screenshots/web-blame.png) | ![Web app activity calendar](screenshots/web-activity.png) |

### Sidebar Views
14 tree views — Repositories, Commits, Branches, Remotes, Tags, Stashes, Worktrees, Contributors, File History, Line History, Search & Compare, Pull Requests, Issues, Recent Files.

<img src="screenshots/sidebar.png" alt="GitSight sidebar" width="440">

### Blame Heatmap
Visualize file history at a glance: red = recent commits, blue = ancient. Author dots and per-line attribution.

![Blame Heatmap](screenshots/blame-heatmap.png)

### Interactive Rebase
Drag-to-reorder commits, set actions (pick/reword/squash/fixup/drop), edit messages inline. Applies via `git rebase -i` with no terminal needed.

![Interactive Rebase](screenshots/interactive-rebase.png)

### Pull Requests (GitHub + Azure DevOps)
Native PR sidebar grouped by Open / Draft / Merged / Closed. Status check & review badges. One-click checkout via `gh pr checkout`.

| GitHub | Azure DevOps |
|---|---|
| ![GitHub PRs](screenshots/pull-requests.png) | ![Azure DevOps PRs](screenshots/pull-requests-ado.png) |

Same sidebar, auto-detected from your `origin` remote. Provider badge at the top tells you which host you're looking at; group labels swap to ADO terminology ("Completed" / "Abandoned") when on Azure DevOps.

### Split-Diff Range Viewer
Compare any two refs (`main` ↔ `feature/x`, `v1.0` ↔ `HEAD`) in a GitHub-style side-by-side view. File tree sidebar with per-file `+/-` stats, chunk-level highlighting, jump-to-file. Command: **GitSight: Compare Refs (Split Diff)**.

![Split-Diff Range Viewer](screenshots/range-diff.png)

### Merge Conflict 3-Pane Resolver
Drop the `<<<<<<<` markers. Visual conflict resolution with **Accept Ours / Accept Theirs / Accept Both / Edit** buttons per chunk. Optional base view. Click Save & Stage — done. Command: **GitSight: Resolve Merge Conflicts**.

![Merge Conflict Resolver](screenshots/conflict-resolver.png)

### Stash Visualizer
Every stash with its changed files. Tick the ones you want and apply just those. Command: **GitSight: Stash Visualizer**.

![Stash Visualizer](screenshots/stash-visualizer.png)

### GitHub Issues Sidebar
Full Issues view alongside Pull Requests. Filter by **All / Assigned to Me / Created by Me**. Click any issue to open a rich webview with full markdown body, labels, and the entire comment thread. Backed by `gh` CLI — no token management.

![GitHub Issues Sidebar](screenshots/issues.png)

### Contribution Activity Heatmap
GitHub-style year-long contribution grid with **current streak**, **longest streak**, total commits, and active days. Filter by author. 100% local — pure `git log`, no API calls. Command: **GitSight: Contribution Activity Heatmap**.

![Contribution Activity Heatmap](screenshots/activity-heatmap.png)

### 🛡 Branch Protection Viewer
Audit branch protection rules at a glance — required reviewers, status checks, signed commits, force-push policy. Works for both GitHub (`gh api`) and Azure DevOps (`az repos policy list`). Command: **GitSight: Branch Protection**.

![Branch Protection Viewer](screenshots/branch-protection.png)

### 👥 CODEOWNERS Overlay
Status-bar pill showing required reviewers for the active file. Run **GitSight: CODEOWNERS — Check Staged Files** to instantly see who needs to review your in-flight PR. Parses `CODEOWNERS`, `.github/CODEOWNERS`, and `docs/CODEOWNERS`.

![CODEOWNERS Overlay](screenshots/codeowners-overlay.png)

### 🚀 CI Status Panel
Live status bar + quick-pick of recent CI runs for GitHub Actions and Azure Pipelines. Color-coded, auto-refreshes every 60s, click-through to the run in your browser. Command: **GitSight: CI Runs**.

![CI Status Panel](screenshots/ci-status-panel.png)

### 📈 Commit Sparkline
Tiny `▁▂▃▄▅▆▇█` sparkline in the status bar showing commits over the configurable window (1–90 days, all contributors or just you). Click to jump to the full heatmap.

![Commit Sparkline](screenshots/commit-sparkline.png)

### 🎨 Commit Graph Themes
8 hand-tuned palettes for the commit graph webview — Default, Catppuccin Mocha, Tokyo Night, Dracula, Nord, Gruvbox, Solarized, Monochrome. Command: **GitSight: Pick Commit Graph Theme…** or set `gitsight.graph.theme`.

![Commit Graph Themes](screenshots/graph-themes.png)

### 🧱 Stacked PR Navigator
Graphite/Sapling-style stacked-branch workflow inside VS Code. Auto-infers parent branches via `git merge-base`, lets you walk up/down the stack, rebase onto parent, restack the whole chain, and atomically push every branch in the stack. Overrides are persisted in `branch.<name>.gitsight-parent`. Command: **GitSight: Stacked PR Navigator** (`Cmd/Ctrl+Shift+K`).

![Stacked PR Navigator](screenshots/stacked-pr-navigator.png)

### 🌲 Worktree Status-Bar Pill
The current worktree name + branch live in the status bar — click to switch worktrees in a new window. Hidden when only one worktree exists.

![Worktree Status-Bar Pill](screenshots/worktree-pill.png)

### 🔁 Diff Word-Wrap Toggle
One-click button on the diff editor toolbar to flip word wrap. No more spelunking through global settings to read a long line in a diff.

![Diff Word-Wrap Toggle](screenshots/diff-word-wrap.png)


## Features

### 🔀 Commit Graph
Multi-lane interactive graph webview with all branches, refs (branches/tags/HEAD highlighted), authors, and dates. Live search, click any commit for the full diff, click any SHA to copy.

### 👤 Inline Blame
Current-line blame annotation showing author, age, and commit message. Fully configurable format.

### 🌡️ Heatmap & Author Gutter
- **Heatmap** — gutter dots colour-graded by commit age (hot = recent, cold = old).
- **Author gutter** — overview ruler stripe per author.

### 📜 File & Line History
- **File History** sidebar — every commit touching the active file (with rename tracking).
- **Line History** sidebar — every commit touching the current line (`git log -L`).

### 🌳 Worktrees (first-class)
Create, remove, switch. One-click "open in new window."

### 🌿 Branch & Tag Explorer
- Local + remote branches grouped, with ahead/behind tracking.
- Checkout / rename / delete / merge / rebase / compare from the context menu.
- Tags sidebar with annotated tooltips, create/delete.

### ☁️ Remotes
List, add, remove. One-click open commits on GitHub/GitLab/Bitbucket.

### 📦 Stashes
List with branch + age. Apply / Pop / Drop / Save.

### 👥 Contributors
Top-100 contributors sorted by commit count.

### 🔍 Search & Compare
- Search commit messages across all branches.
- Compare any two branches with a unified diff view.

### ✨ AI Commit Messages & Explanations
- **Generate commit message** from staged diff (Copilot via `vscode.lm`, no API keys)
- **Explain commit** — natural-language summary of any commit

### 🔥 Blame Heatmap (NEW)
Full-file blame visualizer. Heat strip on the left fades from red (recent) to blue (ancient). Author dots, sha, time-ago, and a legend showing per-author contribution percentages.

### 🌀 Interactive Rebase (NEW)
GUI replacement for `git rebase -i`. Drag commits to reorder. Pick action per commit from a dropdown. Edit subject inline. Click Apply — GitSight drives `git rebase -i` with a temp sequencer editor. No more `:wq` in a terminal.

### 📂 Historic File Filesystem (NEW)
Custom `gitsight://` virtual filesystem. Open any file at any commit as a real read-only VS Code editor tab — language services, peek-definition, and diff-against-working all work natively. Powers the file-history → "open at this commit" command.

### 🔄 Pull Requests — GitHub + Azure DevOps (NEW in 1.2)

Auto-detects the host from your `origin` remote and uses the right CLI:

- **GitHub** — needs `gh` (`brew install gh && gh auth login`)
- **Azure DevOps** — needs `az` with the devops extension (`brew install azure-cli && az extension add --name azure-devops && az login`). Supports both `dev.azure.com/{org}/{project}/_git/{repo}` and legacy `{org}.visualstudio.com`.

Same sidebar UI for both — grouped by Open/Draft/Merged(Completed)/Closed(Abandoned), with review and status-check badges, and a provider tag so you always know which host you're looking at. The PR detail webview renders body, files, and reviews (ADO reviewer votes → APPROVED / WAITING_FOR_AUTHOR / REJECTED).
Native PR sidebar (requires `gh` CLI). Grouped by Open / Draft / Merged / Closed. Status check + review decision badges. Tooltip shows full PR metadata, author, branch, diff size, labels. Click to open a rich PR webview with body, files changed, and reviews. Right-click → Checkout PR.

### ⚙️ Quick Branch Ops
Cherry-pick, revert, reset (soft/mixed/hard), checkout — right-click any commit.

### 🏢 Enterprise Suite (NEW in 1.11 – 1.15)

GitSight now ships a complete enterprise / CI overlay — all free, all open:

- **🛡️ Branch Protection Viewer** (1.11) — Pull the live policy for any branch from **GitHub** (`gh api`) or **Azure DevOps** (`az repos policy list`) and render it as a clean markdown table: required reviewers, status checks, linear history, signed commits, admin enforcement, force-push & deletion permissions.
- **👥 CODEOWNERS Overlay** (1.12) — Auto-loads `CODEOWNERS` / `.github/CODEOWNERS` / `docs/CODEOWNERS`. Status-bar pill shows the owner(s) of the active file. `GitSight: CODEOWNERS — Check Staged Files` flags any staged file that needs review from owners you're not part of — perfect for catching cross-team changes before you push.
- **🚀 CI Status Panel** (1.13) — Status-bar pill auto-polls **GitHub Actions** (`gh run list`) or **Azure Pipelines** (`az pipelines runs list`) every 60s. Color-coded (green/yellow/red). Click for the full recent-runs quick-pick → opens any run in the browser.
- **📈 Commit Sparkline** (1.14) — Tiny `▁▂▃▄▅▆▇█` status-bar chart of your last 14 days of commits + total count. Configurable window (1-90 days) and author filter (`all` / `me`). Click → activity heatmap.
- **🎨 Commit Graph Themes** (1.15) — 8 palettes for the commit graph: Default, Catppuccin Mocha, Tokyo Night, Dracula, Nord, Gruvbox, Solarized, Monochrome. Pick via `GitSight: Pick Commit Graph Theme…`.

### 🤖 AI — Copilot only, enterprise-safe (refactored in 1.5)

All AI features run through `vscode.lm.selectChatModels({ vendor: 'copilot' })` — no third-party API keys, no local model spawning, no data leaving your Copilot tenant. Includes:

- **Generate Commit Message** from staged diff
- **Explain Commit** — natural-language summary of any commit
- **AI Code Review** — review staged changes, a commit, or any commit range with severity-tagged findings (🔴 / 🟡 / 🟢)
- **AI Changelog Generator** — pick a range, get a clean markdown changelog
- **Model Picker** — `GitSight: Pick AI Model` switches the active Copilot model (GPT-4o, Claude, etc.)

### 🪓 Worktree Quick-Switcher (1.6)
`Cmd+Shift+W` → instant quick-pick of all worktrees with open / create / remove actions.

### 🪜 Bisect Wizard (1.8)
Status-bar driven `git bisect` — Start / Good / Bad / Skip / Run a test command / Reset / Menu. The pill auto-appears when `.git/BISECT_LOG` exists.

### 📦 Stash Visualizer (1.9)
Webview with per-file checkboxes — **partial-apply** any subset of files from a stash without leaving VS Code.

### 📊 Status Bar
Branch + ahead/behind, commit sparkline, CI status pill, CODEOWNERS owner pill, bisect state, all auto-shown when relevant.

## Configuration

| Setting | Default | Description |
|---|---|---|
| `gitsight.blame.enabled` | `true` | Inline blame annotation |
| `gitsight.blame.format` | `${author}, ${ago} • ${message}` | Annotation template |
| `gitsight.blame.delay` | `200` | Delay before annotation appears (ms) |
| `gitsight.heatmap.enabled` | `false` | Gutter heatmap by commit age |
| `gitsight.heatmap.coldDays` | `365` | Days at which a line is fully "cold" |
| `gitsight.authors.enabled` | `false` | Per-line author colour in overview ruler |
| `gitsight.statusBar.enabled` | `true` | Status bar branch info |
| `gitsight.graph.maxCommits` | `1000` | Max commits in graph |
| `gitsight.graph.showAllBranches` | `true` | Include all branches in graph |
| `gitsight.graph.density` | `comfortable` | Graph row height: `comfortable` / `compact` |
| `gitsight.graph.theme` | `default` | Graph palette: `default` / `catppuccin` / `tokyo-night` / `dracula` / `nord` / `gruvbox` / `solarized` / `monochrome` |
| `gitsight.sparkline.days` | `14` | Commit sparkline window (1-90 days) |
| `gitsight.sparkline.author` | `all` | `all` contributors or `me` only |
| `gitsight.ai.provider` | `copilot` | Locked to `copilot` (enterprise-safe) |
| `gitsight.ai.model` | _auto_ | Copilot model — set via `GitSight: Pick AI Model` |

## External CLI requirements (optional, per-feature)

| Feature | Requires |
|---|---|
| GitHub PRs / CI / Branch protection | [`gh`](https://cli.github.com) authenticated (`gh auth login`) |
| Azure DevOps PRs / Pipelines / Branch policies | [`az`](https://learn.microsoft.com/cli/azure/) + `az extension add --name azure-devops` + `az login` |
| AI features | GitHub Copilot subscription (signed in to VS Code) |

## Develop

See [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor guide: setup, the web app, tests and where things go.

```bash
npm install
npm run compile
# F5 in VS Code → Extension Development Host
npm run screenshots     # redraw the README images from a demo repo
```

## Package & Install

```bash
npm run package         # builds the web app too; outputs gitsight-1.16.0.vsix
code --install-extension gitsight-1.16.0.vsix
```

## Why?

GitLens is excellent, but its highest-value features — Commit Graph, Worktrees view, AI commits, search & compare — sit behind a Pro subscription. GitSight delivers those features, free and open, with a smaller install footprint and a clean modern UI.

## License

MIT. Contributions welcome.

## Terms & Disclaimer

By using this project you agree to the following.

- **No warranty.** This software is provided "as is", without warranty of any kind, express or implied, including merchantability, fitness for a particular purpose, and non-infringement.
- **No liability.** To the maximum extent permitted by law, the author and contributors are not liable for any claim, loss, or damage (direct, indirect, incidental, or consequential, including lost data or profits) arising from its use.
- **Your responsibility.** You use it at your own risk and are responsible for complying with the laws that apply to you.
- **Third-party sites and tools.** This tool runs inside websites or apps made by others; use it in line with their terms.
- Visual Studio Code is a trademark of Microsoft, and Git is a trademark of the Software Freedom Conservancy. Products named for comparison are trademarks of their owners; this project is not affiliated with any of them.
- **Third parties.** Names, logos, APIs, and services of others belong to their owners and are used for identification only; no affiliation or endorsement is implied.
- **Your statutory rights.** Nothing here limits rights that cannot be waived by agreement, including under consumer-protection laws in the USA, Canada (including Quebec), and India (Consumer Protection Act, 2019).
- **License.** Use, copying, and distribution are governed by the [LICENSE](LICENSE) file; if anything here conflicts with it, the license controls.

## Content, Assets & Fair Use

- **Original work.** Unless noted otherwise (including below), the code, text, design, and images in this repository were created by the author.
- **Libraries, fonts, and icons.** Third-party libraries, fonts (for example Google Fonts), and icon sets belong to their creators and are used under their own licenses; see the dependency manifests and each source for terms.
- **Logos, brands, and screenshots.** Third-party names, logos, and screenshots appear only to identify or describe their products (nominative use). They remain the property of their owners and do not imply affiliation or endorsement.
- **Ideas and inspiration.** Where this project is inspired by another product, game, or idea, it is an independent implementation. It borrows only general ideas, mechanics, or styles, which are not anyone's exclusive property, and is meant to contain no third-party code or artwork used without permission.
- **Fair use and fair dealing.** Any third-party material is used in limited ways for purposes such as education, research, review, commentary, or identification, relying on fair use in the USA (17 U.S.C. § 107), fair dealing in Canada (Copyright Act, ss. 29–29.2), and fair dealing in India (Copyright Act, 1957, s. 52), where they apply.
- **Concerns and takedown requests.** If you own rights in something here and believe it is used improperly, [open an issue](https://github.com/Sanjays2402/gitsight/issues) or contact the author through their GitHub profile with a link to the material and your claim. It will be reviewed promptly and credited, changed, or removed as appropriate. You may also use GitHub's DMCA process.
- **Contributions.** By contributing, you confirm you have the right to submit your contribution and agree it is licensed under this repository's license.
- **Website.** The project site has its own [Terms](https://sanjays2402.github.io/gitsight/terms.html) and [Fair Use](https://sanjays2402.github.io/gitsight/fair-use.html) pages.
