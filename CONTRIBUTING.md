# Contributing to GitSight

Thanks for helping with GitSight! Bug fixes, tests, documentation and new ideas are welcome, whether you work by hand or with an AI coding tool.

## Find something to do

- [Good first issues](https://github.com/Sanjays2402/gitsight/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) are small and well described.
- Leave a comment before you start so two people don't fix the same thing.
- For a larger change, open an issue first so the approach can be agreed before you write code.

## Set up and check

You need Git, VS Code 1.85 or newer, and Node.js 20 or newer. The web companion server (`npm run serve`) loads the shared TypeScript files directly, so it needs Node.js 22.18 or newer (Node 23+ also works).

```bash
git clone https://github.com/Sanjays2402/gitsight.git
cd gitsight
npm install
npm run compile
```

Open the folder in VS Code and press **F5** to launch the Extension Development Host with GitSight loaded. `npm run watch` recompiles in the background while you work.

Checks from the repository root:

```bash
npm test         # compiles the tests to out-test/ and runs them with node --test
npm run lint     # type-check without writing output
```

### Web app

The browser app and its local companion server live in `web/`. Install its packages once, then run these in two terminals from `web/`:

```bash
npm install                   # once
npm run serve -- --repo ..    # companion server at http://127.0.0.1:5274
npm run dev                   # Vite dev server at http://localhost:5273
```

`npm run serve` shows the current directory as the repository by default; `--repo ..` points it at the GitSight checkout (or pass any other repository path). Vite proxies `/api` requests to the companion server on port 5274, so open the `npm run dev` URL while developing.

`npm run build` type-checks and builds the production bundle into `web/dist/`, and `npm test` runs the web tests.

On Windows, four fixture tests in `web/server/index.test.mjs` need `bash` on `PATH` (for example Git Bash or WSL). The rest can be run with `node --test src/*.test.mjs`.

## Where things go

- `src/git/` – Git logic: commands and parsers, mostly testable without VS Code.
- `src/views/` and `src/webviews/` – the VS Code interface: commands, tree views, panels and webviews.
- `src/shared/` – code used by both the extension and the web app, so no `vscode`, Node or DOM imports.
- `web/` – the browser app (`web/src/`) and its local companion server (`web/server/`), which imports `src/shared/` directly.
- `src/ai/` and `src/blame/` – AI features and inline blame helpers.
- `scripts/` – standalone renderers that generate the README screenshots.

## Tests

- **Extension logic:** tests live in `test/git/*.test.ts` and run with `npm test` from the repository root. Add new tests next to the module they cover, using `node:test` and `node:assert`.
- **Web app and server:** tests live in `web/src/*.test.mjs` and `web/server/*.test.mjs` and run with `npm test` from `web/`. Add new tests as `*.test.mjs` next to the code they cover.

## README images

After installing the web dependencies (`cd web && npm install`), run the following from the repository root:

```bash
npm run screenshots
```

This compiles the extension, builds the web app, creates a demo repository and captures the README images in `screenshots/` using headless Chrome or Edge over CDP. Set `GITSIGHT_BROWSER` to a Chromium-based browser path if it isn't found automatically. Native VS Code screenshots come from `scripts/renderV116Shots.js` and `scripts/renderEnterpriseShots.js`.

## Open a pull request

1. Keep the change focused on one thing and keep the diff small.
2. Add tests for new behaviour, and a test that fails without your fix for a bug.
3. Run the checks for the parts you touched (`npm test` and `npm run lint` in the root; `npm test` and/or `npm run build` in `web/` as appropriate).
4. Add a line to `CHANGELOG.md` under `## Unreleased` in the matching section (`Added`, `Fixed`, `Security`, ...).
5. Say what was wrong, what you changed and what you tested. Link the issue, for example `Fixes #10`.

If you used an AI coding tool, that's fine. Please read and test the result yourself before opening the pull request.

By contributing, you agree that your work is shared under the project's [MIT license](LICENSE).
