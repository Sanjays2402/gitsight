/**
 * GitSight companion server (W4).
 *
 * The "bundled companion" data path recorded in STATE.md: a tiny local
 * Node HTTP server that shells out to `git` in a target repo, builds a
 * GraphSnapshot with the SHARED pure builder, and serves it at
 * /api/graph. It also serves the built SPA (web/dist) so the whole thing
 * is one `gitsight web` command with no external services.
 *
 * Runtime note: Node >= 22.18 / 23 strips TypeScript types on the fly, so
 * this .mjs imports the shared .ts builder DIRECTLY — no build step for
 * the server, and zero snapshot-shape drift from the extension.
 *
 * Usage:
 *   node server/index.mjs [--repo <path>] [--port 5274] [--max 500]
 *
 * Endpoints:
 *   GET /api/graph   -> GraphSnapshot JSON for the target repo
 *   GET /api/health  -> { ok, repo, head }
 *   GET /*           -> static SPA from ../dist (falls back to index.html)
 */

import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, stat } from 'node:fs/promises';
import { readdir } from 'node:fs/promises';
import { watch } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename, normalize, extname, resolve } from 'node:path';
import {
  buildGraphSnapshot,
  buildLogArgs,
  resolveHeadLabel,
} from '../../src/shared/graphSnapshotBuild.ts';
import {
  buildCommitDetail,
  COMMIT_DETAIL_FORMAT,
} from '../../src/shared/commitDetail.ts';
import { parseUnifiedDiff } from '../../src/shared/diffParse.ts';
import {
  isRepoAllowed,
  buildRepoEntries,
} from '../../src/shared/repoPicker.ts';
import { isLocalRequest } from '../../src/shared/requestGuard.ts';
import { parsePorcelainBlame, buildIgnoreRevArgs } from '../../src/shared/blame.ts';
import { buildActivityCalendar, parseChurnByDay, buildActivityCalendarFromCounts, CHURN_LOG_FORMAT, isDayKey, filterCommitsByDay, isCalendarYear, calendarYears, filterCountsByYear, inCalendarYear, YEAR_MAX_WEEKS } from '../../src/shared/activity.ts';
import { buildContributors, parseChurnByEmail, applyChurn, CONTRIBUTOR_CHURN_FORMAT } from '../../src/shared/contributors.ts';
import {
  buildAuthorSparkline,
  aggregateAuthorFiles,
  AUTHOR_FILES_FORMAT,
} from '../../src/shared/authorDetail.ts';
import {
  gitChangeTriggersRefresh,
  formatSseMessage,
} from '../../src/shared/repoWatch.ts';
import {
  buildRangeComparison,
  COMPARE_LOG_FORMAT,
} from '../../src/shared/rangeCompare.ts';
import {
  parseStashList,
  buildStashFiles,
  stashRefForIndex,
  buildStashActionArgs,
  stashActionRemovesEntry,
  buildStashPushArgs,
  STASH_LIST_FORMAT,
} from '../../src/shared/stashes.ts';

const pexec = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = join(__dirname, '..', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

export function parseArgs(argv) {
  const opts = { repo: process.cwd(), port: 5274, max: 500, root: undefined, allowMutations: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if ((a === '--repo' || a === '-C') && argv[i + 1]) opts.repo = argv[++i];
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port;
    else if (a === '--max' && argv[i + 1]) opts.max = Number(argv[++i]) || opts.max;
    else if (a === '--root' && argv[i + 1]) opts.root = argv[++i];
    else if (a === '--allow-mutations') opts.allowMutations = true;
  }
  // Normalise to absolute paths so the repo-allow gate compares like with like.
  opts.repo = resolve(opts.repo);
  if (opts.root) opts.root = resolve(opts.root);
  return opts;
}

async function git(repo, args) {
  const { stdout } = await pexec('git', args, {
    cwd: repo,
    maxBuffer: 100 * 1024 * 1024,
  });
  return stdout;
}

async function readHead(repo) {
  let branch;
  try {
    branch = (await git(repo, ['symbolic-ref', '--short', 'HEAD'])).trim();
  } catch {
    branch = undefined; // detached
  }
  let shortSha;
  try {
    shortSha = (await git(repo, ['rev-parse', '--short', 'HEAD'])).trim();
  } catch {
    shortSha = undefined;
  }
  return resolveHeadLabel(branch, shortSha);
}

export async function buildSnapshotForRepo(repo, max) {
  // Validate the repo first so we return a clean 400 rather than a 500.
  await git(repo, ['rev-parse', '--git-dir']);
  const toplevel = (await git(repo, ['rev-parse', '--show-toplevel'])).trim();
  const head = await readHead(repo);
  const remote = await readOriginRemote(repo);
  const stdout = await git(repo, buildLogArgs({ max, all: true }));
  return buildGraphSnapshot({
    repo: basename(toplevel) || 'repository',
    head,
    remote,
    stdout,
  });
}

/**
 * Read the `origin` remote URL so the snapshot can carry it (W28) and the
 * web app can build "Open on remote" commit links. Returns undefined when
 * the repo has no origin (a local-only clone), which the builder omits.
 */
async function readOriginRemote(repo) {
  try {
    const url = (await git(repo, ['remote', 'get-url', 'origin'])).trim();
    return url || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Validate that a string is a plausible git rev (sha, short sha, or a
 * ref name) before we hand it to `git show`. Rejects flag-like and
 * whitespace-bearing inputs so a crafted query can't smuggle an option
 * into the argv. Allows the limited punctuation valid refs use (`/._-`).
 */
export function isSafeRev(rev) {
  return typeof rev === 'string' && /^[0-9a-zA-Z][0-9a-zA-Z/._^~-]*$/.test(rev) && rev.length <= 200;
}

export async function buildCommitDetailForRepo(repo, rev) {
  await git(repo, ['rev-parse', '--git-dir']);
  if (!isSafeRev(rev)) {
    throw new Error(`invalid revision: ${rev}`);
  }
  // Three reads: meta+body, numstat (-z), name-status (-z). The `--` guard
  // and `-m --first-parent` make merges show their first-parent diff.
  const metaStdout = await git(repo, [
    'show',
    '--no-patch',
    `--format=${COMMIT_DETAIL_FORMAT}`,
    rev,
  ]);
  const numstatStdout = await git(repo, [
    'show',
    '-m',
    '--first-parent',
    '--numstat',
    '-z',
    '--format=',
    rev,
  ]);
  const nameStatusStdout = await git(repo, [
    'show',
    '-m',
    '--first-parent',
    '--name-status',
    '-z',
    '--format=',
    rev,
  ]);
  let refs = [];
  try {
    const decoration = (await git(repo, ['log', '-1', '--format=%D', rev])).trim();
    refs = decoration.split(',').map(s => s.trim()).filter(Boolean);
  } catch {
    refs = [];
  }
  const detail = buildCommitDetail({ metaStdout, numstatStdout, nameStatusStdout, refs });
  if (!detail) throw new Error(`could not read commit ${rev}`);
  return detail;
}

/**
 * Build the unified diff for a single file in a commit and parse it into
 * the shared FileDiff shape. Scopes `git show` to one pathspec so we
 * never stream a huge multi-file patch to the browser.
 */
export async function buildFileDiffForRepo(repo, rev, path, opts = {}) {
  await git(repo, ['rev-parse', '--git-dir']);
  if (!isSafeRev(rev)) {
    throw new Error(`invalid revision: ${rev}`);
  }
  if (typeof path !== 'string' || path.length === 0 || path.length > 4096) {
    throw new Error('invalid path');
  }
  // `--` separates the rev from the pathspec so a path that looks like a
  // flag can't be reinterpreted as one. `-M -C` enable rename/copy
  // detection so the diff header carries the old path. `-w` (W31) drops
  // whitespace-only changes when the caller asks to ignore them.
  const args = ['show', '--no-color', '--first-parent', '-m', '-M', '-C'];
  if (opts.ignoreWhitespace) args.push('-w');
  args.push('--format=', rev, '--', path);
  const stdout = await git(repo, args);
  const files = parseUnifiedDiff(stdout);
  // Prefer the file whose post-image path matches the request; fall back
  // to the first stanza (renames change the path under us).
  const file = files.find(f => f.path === path) ?? files[0] ?? null;
  return { rev, path, file };
}

/**
 * Build the age-heatmap blame model for one file (W12). Shells out to
 * `git blame --porcelain` and parses it with the shared pure parser. The
 * `--` guard keeps a flag-like path from being reinterpreted as an option.
 *
 * W44: `ignoreRevs` (an array of object names) adds repeated
 * `--ignore-rev <sha>` flags so a noise commit (mass reformat, rename) stops
 * masking the real author — each line it last touched is reattributed to the
 * previous commit. The shared `buildIgnoreRevArgs` validates + de-dupes the
 * list, so a crafted value can't smuggle a flag into the argv. The returned
 * model echoes the revs actually applied.
 */
export async function buildBlameForRepo(repo, rev, path, ignoreRevs = []) {
  await git(repo, ['rev-parse', '--git-dir']);
  if (!isSafeRev(rev)) {
    throw new Error(`invalid revision: ${rev}`);
  }
  if (typeof path !== 'string' || path.length === 0 || path.length > 4096) {
    throw new Error('invalid path');
  }
  const ignoreArgs = buildIgnoreRevArgs(ignoreRevs);
  const applied = [];
  for (let i = 1; i < ignoreArgs.length; i += 2) applied.push(ignoreArgs[i]);
  const stdout = await git(repo, [
    'blame',
    '--porcelain',
    ...ignoreArgs,
    rev,
    '--',
    path,
  ]);
  const model = parsePorcelainBlame(stdout);
  return { rev, path, ignoredRevs: applied, ...model };
}

/**
 * Build the contribution calendar (W13). Reuses the snapshot builder
 * (which already carries author dates) but pulls a larger history window
 * so the calendar reflects more than the graph's default cap.
 *
 * W39: `metric` selects what each cell counts. 'commits' (default) folds
 * the snapshot's author dates; 'churn' shells a `--numstat` log and sums
 * insertions+deletions per author-local day. Both share the calendar core
 * so the grid geometry + intensity buckets are identical.
 *
 * W43: `year` scopes the calendar to one calendar year (null = the rolling
 * recent window). The full list of years present in history is returned as
 * `years` either way so the picker can offer every year while one is shown.
 */
export async function buildActivityForRepo(repo, max, metric = 'commits', year = null) {
  const scopeYear = isCalendarYear(year) ? year : null;
  const maxWeeks = scopeYear ? YEAR_MAX_WEEKS : 53;
  if (metric === 'churn') {
    await git(repo, ['rev-parse', '--git-dir']);
    const head = await readHead(repo);
    const toplevel = (await git(repo, ['rev-parse', '--show-toplevel'])).trim();
    const stdout = await git(repo, [
      'log',
      '--all',
      `--max-count=${max}`,
      `--pretty=format:${CHURN_LOG_FORMAT}`,
      '--numstat',
    ]).catch(() => '');
    const byDay = parseChurnByDay(stdout);
    const years = calendarYears([...byDay.keys()].map(k => `${k}T00:00:00Z`));
    const counts = scopeYear ? filterCountsByYear(byDay, scopeYear) : byDay;
    const calendar = buildActivityCalendarFromCounts(counts, { maxWeeks });
    return { repo: basename(toplevel) || 'repository', head, metric: 'churn', year: scopeYear, years, ...calendar };
  }
  const snapshot = await buildSnapshotForRepo(repo, max);
  const years = calendarYears(snapshot.commits.map(c => c.date));
  const commits = scopeYear ? snapshot.commits.filter(c => inCalendarYear(c.date, scopeYear)) : snapshot.commits;
  const calendar = buildActivityCalendar(commits, { maxWeeks });
  return { repo: snapshot.repo, head: snapshot.head, metric: 'commits', year: scopeYear, years, ...calendar };
}

/**
 * Build the commit list for a single author-local day (W22 drill-down).
 * Reuses the same wider snapshot window the calendar uses, then filters by
 * the shared `dayKey` bucketing so the list exactly matches the cell's
 * count. The date is validated as a YYYY-MM-DD key before use.
 */
export async function buildDayCommitsForRepo(repo, date, max) {
  if (!isDayKey(date)) throw new Error(`invalid day: ${date}`);
  const snapshot = await buildSnapshotForRepo(repo, max);
  const commits = filterCommitsByDay(snapshot.commits, date);
  return { repo: snapshot.repo, head: snapshot.head, date, commits, total: commits.length };
}

/**
 * Build the contributor leaderboard (W14) from the snapshot's commits, then
 * fold per-author churn from a single `--numstat` log pass (W60) so the
 * leaderboard can sort by lines-changed. The numstat read is one pass over
 * history (cheap), keyed by author email — far less work than a per-author
 * `--author` read each. Churn fields are 0 when the numstat read is empty.
 */
export async function buildContributorsForRepo(repo, max) {
  const snapshot = await buildSnapshotForRepo(repo, max);
  const stats = buildContributors(snapshot.commits);
  // One numstat pass over all authors -> per-email insertions/deletions (W60).
  const churnStdout = await git(repo, [
    'log',
    '--all',
    `--max-count=${max}`,
    `--pretty=format:${CONTRIBUTOR_CHURN_FORMAT}`,
    '--numstat',
  ]).catch(() => '');
  const contributors = applyChurn(stats.contributors, parseChurnByEmail(churnStdout));
  return { repo: snapshot.repo, head: snapshot.head, ...stats, contributors };
}

/**
 * Build the per-author detail dashboard (W23): the author's commit
 * sparkline (folded from the snapshot dates already in hand) + the files
 * they touch most (a scoped `git log --author --numstat` read, exact-email
 * filtered). The leaderboard supplies identity (name/email/counts); we just
 * deepen one author. `email` is validated as a plausible address so it
 * can't smuggle a flag into the argv.
 */
export function isPlausibleEmail(email) {
  return typeof email === 'string' && email.length > 0 && email.length <= 320 && !/[\s]/.test(email) && !email.startsWith('-');
}

export async function buildAuthorDetailForRepo(repo, email, max, fileLimit = 40) {
  await git(repo, ['rev-parse', '--git-dir']);
  if (!isPlausibleEmail(email)) throw new Error(`invalid author: ${email}`);

  const snapshot = await buildSnapshotForRepo(repo, max);
  const want = email.trim().toLowerCase();
  const mine = snapshot.commits.filter(c => (c.email || '').trim().toLowerCase() === want);
  // Identity from the snapshot (newest spelling of the name).
  const name = mine.length ? mine[0].author : email;
  const dates = mine.map(c => c.date);
  const sparkline = buildAuthorSparkline(dates, { weeks: 26 });
  // Files: scope the log to this author by email, exact-filter in the parser.
  // `-i --fixed-strings` makes `--author` a case-insensitive LITERAL match
  // (emails carry regex-special chars like `+` and vary in case), and the
  // parser then post-filters to the exact lowercased email.
  const filesStdout = await git(repo, [
    'log',
    '-i',
    '--fixed-strings',
    `--author=${email}`,
    '--all',
    `--max-count=${max}`,
    `--pretty=format:${AUTHOR_FILES_FORMAT}`,
    '--numstat',
  ]).catch(() => '');
  const allFiles = aggregateAuthorFiles(filesStdout, email);
  const files = allFiles.slice(0, fileLimit);

  return {
    repo: snapshot.repo,
    head: snapshot.head,
    name,
    email: want,
    commits: mine.length,
    firstDate: dates.length ? dates[dates.length - 1] : '',
    lastDate: dates.length ? dates[0] : '',
    sparkline,
    files,
    filesTouched: allFiles.length,
  };
}

/**
 * Resolve a repo's git directory (W17). For a normal clone this is
 * `<repo>/.git`; for a linked worktree `.git` is a file pointing
 * elsewhere, so we ask git for the absolute path.
 */
export async function resolveGitDir(repo) {
  const out = await git(repo, ['rev-parse', '--absolute-git-dir']);
  return out.trim();
}

/**
 * Build a symmetric-range comparison between two refs (W18). Runs four
 * cheap git reads and folds them with the shared pure assembler: the
 * commits unique to head (`base..head`), the commits unique to base
 * (`head..base`), and the `base...head` file churn (numstat + name-status).
 * Per-file unified diffs are fetched lazily by /api/diff (W7).
 */
export async function buildCompareForRepo(repo, base, head) {
  await git(repo, ['rev-parse', '--git-dir']);
  if (!isSafeRev(base)) throw new Error(`invalid base: ${base}`);
  if (!isSafeRev(head)) throw new Error(`invalid head: ${head}`);
  const logFmt = `--pretty=format:${COMPARE_LOG_FORMAT}`;
  // `--` terminates the rev list so a ref that looks like a flag can't be
  // reinterpreted as an option.
  const [aheadStdout, behindStdout, numstatStdout, nameStatusStdout] = await Promise.all([
    git(repo, ['log', logFmt, `${base}..${head}`, '--']),
    git(repo, ['log', logFmt, `${head}..${base}`, '--']),
    git(repo, ['diff', '--numstat', '-z', '-M', '-C', `${base}...${head}`, '--']),
    git(repo, ['diff', '--name-status', '-z', '-M', '-C', `${base}...${head}`, '--']),
  ]);
  return buildRangeComparison({ base, head, aheadStdout, behindStdout, numstatStdout, nameStatusStdout });
}

/**
 * Build the stash list with per-entry file changes (W19). Lists the
 * stashes, then for each shells `git stash show` twice (numstat +
 * name-status) using a ref constructed from a VALIDATED integer index —
 * never user ref text — so `stash@{N}` can't be turned into something else.
 */
export async function buildStashesForRepo(repo) {
  await git(repo, ['rev-parse', '--git-dir']);
  const listStdout = await git(repo, ['stash', 'list', `--pretty=format:${STASH_LIST_FORMAT}`]);
  const entries = parseStashList(listStdout);
  const stashes = await Promise.all(
    entries.map(async e => {
      const ref = stashRefForIndex(e.index);
      const [numstatStdout, nameStatusStdout] = await Promise.all([
        git(repo, ['stash', 'show', '--numstat', '-z', ref]).catch(() => ''),
        git(repo, ['stash', 'show', '--name-status', '-z', ref]).catch(() => ''),
      ]);
      const { files, insertions, deletions } = buildStashFiles(numstatStdout, nameStatusStdout);
      return { ...e, files, insertions, deletions, filesChanged: files.length };
    }),
  );
  return { stashes, total: stashes.length };
}

/**
 * Build the unified diff for a single file in a stash (W19). A stash's
 * `-p` view is the diff between its first parent and the stash itself, so
 * we scope per-file with `git diff <ref>^1 <ref> -- <path>` (which DOES
 * accept a pathspec, unlike `git stash show`). The ref is constructed from
 * a validated integer index.
 */
export async function buildStashFileDiffForRepo(repo, index, path) {
  await git(repo, ['rev-parse', '--git-dir']);
  if (typeof path !== 'string' || path.length === 0 || path.length > 4096) {
    throw new Error('invalid path');
  }
  const ref = stashRefForIndex(Number(index));
  const stdout = await git(repo, ['diff', '--no-color', '-M', '-C', `${ref}^1`, ref, '--', path]);
  const files = parseUnifiedDiff(stdout);
  const file = files.find(f => f.path === path) ?? files[0] ?? null;
  return { rev: ref, path, file };
}

/**
 * Run a local-only stash mutation (W25): apply / pop / drop. The argv is
 * built by the shared `buildStashActionArgs`, which validates BOTH the
 * action (closed verb set) and the index (integer -> `stash@{N}`), so a
 * crafted request can't smuggle a different subcommand or a flag. Returns
 * the post-action stash list so the client can re-render without a second
 * round-trip. This is the only endpoint that writes to the working tree;
 * it's POST-only (enforced by the route) and local-first by construction.
 */
export async function runStashActionForRepo(repo, action, index) {
  await git(repo, ['rev-parse', '--git-dir']);
  const args = buildStashActionArgs(action, Number(index));
  const stdout = await git(repo, args);
  // Re-list so the client gets the fresh state in one response.
  const list = await buildStashesForRepo(repo);
  return {
    action,
    index: Number(index),
    removed: stashActionRemovesEntry(action),
    message: stdout.trim(),
    ...list,
  };
}

/**
 * Create a stash from the web app (W42): `git stash push` with an optional
 * message + include-untracked + keep-index. The argv is built by the shared
 * `buildStashPushArgs`, which normalises the message + always passes it via
 * `-m <value>` so it can't smuggle a flag. Returns the post-create stash
 * list (so the client re-renders without a second round-trip) plus a `created`
 * flag (false when there was nothing to stash — git exits non-zero, which we
 * translate into a clean "no local changes" outcome rather than a 400).
 */
export async function runStashCreateForRepo(repo, opts = {}) {
  await git(repo, ['rev-parse', '--git-dir']);
  const args = buildStashPushArgs({
    message: opts.message,
    includeUntracked: !!opts.includeUntracked,
    keepIndex: !!opts.keepIndex,
  });
  let message = '';
  let created = true;
  try {
    message = (await git(repo, args)).trim();
    // git prints "No local changes to save" and exits 0 in that case.
    if (/no local changes to save/i.test(message)) created = false;
  } catch (e) {
    const text = String(e?.stderr ?? e?.message ?? e);
    if (/no local changes to save/i.test(text)) {
      created = false;
      message = 'No local changes to save';
    } else {
      throw e;
    }
  }
  const list = await buildStashesForRepo(repo);
  return { created, message, ...list };
}

/**
 * Watches a repo's git dir and invokes `onRefresh` (debounced) whenever a
 * commit/ref/stash mutation lands (W17). Uses a single recursive
 * fs.watch where supported (macOS/Windows) and falls back to watching the
 * key subdirectories (refs, logs) plus the git-dir root elsewhere. The
 * change classifier (shared, tested) decides what counts as a refresh so
 * index writes and pack churn don't spam the browser.
 */
export class RepoWatcher {
  constructor(gitDir, onRefresh, opts = {}) {
    this.gitDir = gitDir;
    this.onRefresh = onRefresh;
    this.debounceMs = opts.debounceMs ?? 250;
    this.watchers = [];
    this.timer = null;
    this.closed = false;
  }

  start() {
    // Try one recursive watch first (cheap + complete where supported).
    try {
      this.watchers.push(
        watch(this.gitDir, { recursive: true }, (_event, filename) => {
          if (filename) this.onPath(String(filename));
        }),
      );
      return this;
    } catch {
      /* recursive unsupported on this platform — fall back below */
    }
    // Fallback: watch the git-dir root + the ref/log subtrees individually.
    const targets = [this.gitDir, join(this.gitDir, 'refs'), join(this.gitDir, 'logs')];
    for (const dir of targets) {
      try {
        this.watchers.push(
          watch(dir, (_event, filename) => {
            if (!filename) return;
            // Re-root the filename under the git dir so the classifier sees
            // the same shape the recursive watcher would emit.
            const rel = dir === this.gitDir ? String(filename) : `${basename(dir)}/${filename}`;
            this.onPath(rel);
          }),
        );
      } catch {
        /* a missing subtree (e.g. no logs yet) is fine */
      }
    }
    return this;
  }

  onPath(relPath) {
    if (this.closed) return;
    if (!gitChangeTriggersRefresh(relPath)) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.closed) this.onRefresh();
    }, this.debounceMs);
  }

  close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const w of this.watchers) {
      try {
        w.close();
      } catch {
        /* already closed */
      }
    }
    this.watchers = [];
  }
}

/** True when a directory is the top of a git work tree or a bare repo. */
async function isGitRepo(dir) {
  try {
    const s = await stat(join(dir, '.git'));
    if (s.isDirectory() || s.isFile()) return true;
  } catch {
    /* no .git entry */
  }
  // Bare repo heuristic: a HEAD file + objects dir at the top level.
  try {
    const [head, objects] = await Promise.all([
      stat(join(dir, 'HEAD')),
      stat(join(dir, 'objects')),
    ]);
    return head.isFile() && objects.isDirectory();
  } catch {
    return false;
  }
}

/**
 * Scan one level under `root` for git repositories. Shallow on purpose:
 * the picker lists project directories, not every nested submodule, and a
 * deep recursive walk on a big tree would be slow + surprising. The
 * configured root and the current repo are always considered too.
 */
export async function scanReposUnder(root, opts = {}) {
  if (!root) return [];
  const found = [];
  // The root itself may be a repo.
  if (await isGitRepo(root)) found.push(resolve(root));
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return found;
  }
  const limit = opts.limit ?? 200;
  const dirs = entries
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))
    .slice(0, limit);
  await Promise.all(
    dirs.map(async e => {
      const full = resolve(root, e.name);
      if (await isGitRepo(full)) found.push(full);
    }),
  );
  return found;
}

/**
 * Resolve the repo a request should act on: the `?repo=` override when it
 * is allowed (default repo or within root), else the default. Throws on a
 * disallowed override so the browser gets a clean 403-style error rather
 * than silently reading the default.
 */
export function resolveRequestRepo(searchParams, opts) {
  const override = searchParams.get('repo');
  if (!override) return opts.repo;
  const candidate = resolve(override);
  if (isRepoAllowed(candidate, { repo: opts.repo, root: opts.root })) return candidate;
  throw new Error(`repo not allowed: ${override}`);
}

function sendJson(res, code, body) {
  const payload = JSON.stringify(body);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(payload);
}

/**
 * Read + parse a small JSON request body (W25 mutations). Caps the body at
 * 64KB so a hostile client can't exhaust memory, and rejects a non-object
 * payload. Resolves with the parsed object.
 */
export function readJsonBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('request body must be a JSON object'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error('invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

async function serveStatic(res, urlPath) {
  // Resolve within DIST_DIR only; reject path traversal.
  const rel = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let filePath = join(DIST_DIR, rel === '/' || rel === '' ? 'index.html' : rel);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const s = await stat(filePath);
    if (s.isDirectory()) filePath = join(filePath, 'index.html');
    const data = await readFile(filePath);
    res.writeHead(200, { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    // A missing asset is a 404: answering with HTML would make the browser
    // fail on a MIME error and leave a blank page with no clue why.
    if (extname(filePath)) {
      const built = await stat(join(DIST_DIR, 'index.html')).then(() => true, () => false);
      if (built) {
        res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
        return;
      }
    }
    // SPA fallback: serve index.html for unknown non-asset routes.
    try {
      const html = await readFile(join(DIST_DIR, 'index.html'));
      res.writeHead(200, { 'content-type': MIME['.html'] });
      res.end(html);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('GitSight web build not found. Run `npm --prefix web run build` first.');
    }
  }
}

/**
 * A reference-counted registry of RepoWatchers keyed by git dir (W17).
 * Many SSE clients can watch the same repo with one underlying fs watcher;
 * the watcher is torn down when the last subscriber disconnects.
 */
export function createWatcherRegistry() {
  const entries = new Map(); // gitDir -> { watcher, subscribers:Set<fn> }
  return {
    subscribe(gitDir, onRefresh) {
      let entry = entries.get(gitDir);
      if (!entry) {
        const subscribers = new Set();
        const watcher = new RepoWatcher(gitDir, () => {
          for (const fn of subscribers) {
            try {
              fn();
            } catch {
              /* a broken subscriber shouldn't sink the rest */
            }
          }
        }).start();
        entry = { watcher, subscribers };
        entries.set(gitDir, entry);
      }
      entry.subscribers.add(onRefresh);
      return () => {
        const e = entries.get(gitDir);
        if (!e) return;
        e.subscribers.delete(onRefresh);
        if (e.subscribers.size === 0) {
          e.watcher.close();
          entries.delete(gitDir);
        }
      };
    },
    /** Tear every watcher down (server shutdown / tests). */
    closeAll() {
      for (const e of entries.values()) e.watcher.close();
      entries.clear();
    },
    size() {
      return entries.size;
    },
  };
}

/**
 * Open an SSE stream for a repo (W17). Resolves the repo's git dir,
 * subscribes to the shared watcher, and pushes a `refresh` event (with the
 * fresh HEAD label) whenever the graph changes. A periodic keep-alive
 * comment holds the connection open through proxies; the subscription is
 * released + watcher refcount dropped when the client disconnects.
 */
export async function openEventStream(req, res, repo, watchers) {
  const gitDir = await resolveGitDir(repo);
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
  // Greet the client so EventSource flips to OPEN immediately.
  res.write(formatSseMessage({ event: 'hello', data: { repo: basename(repo) }, retry: 3000 }));

  const push = async () => {
    const head = await readHead(repo).catch(() => 'unknown');
    res.write(formatSseMessage({ event: 'refresh', data: { repo: basename(repo), head, at: Date.now() } }));
  };
  const unsubscribe = watchers.subscribe(gitDir, () => void push());

  const keepAlive = setInterval(() => {
    res.write(formatSseMessage({ comment: 'keep-alive' }));
  }, 25000);
  if (typeof keepAlive.unref === 'function') keepAlive.unref();

  const cleanup = () => {
    clearInterval(keepAlive);
    unsubscribe();
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
  res.on('error', cleanup);
}

export function createCompanionServer(opts) {
  const watchers = createWatcherRegistry();
  const server = createServer(async (req, res) => {
    if (!isLocalRequest(req.headers)) {
      sendJson(res, 403, { error: 'only requests from this machine are allowed' });
      return;
    }
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      if (url.pathname === '/api/health') {
        const head = await readHead(opts.repo).catch(() => 'unknown');
        sendJson(res, 200, { ok: true, repo: basename(opts.repo), head, root: opts.root ?? null, allowMutations: !!opts.allowMutations });
        return;
      }
      // GET /api/repos -> the switchable repo list (current + scan root).
      if (url.pathname === '/api/repos') {
        try {
          const paths = await scanReposUnder(opts.root);
          const repos = buildRepoEntries(paths, opts.repo);
          sendJson(res, 200, { repos, root: opts.root ?? null });
        } catch (e) {
          sendJson(res, 500, { error: String(e?.message ?? e) });
        }
        return;
      }
      if (url.pathname === '/api/graph') {
        const max = Number(url.searchParams.get('max')) || opts.max;
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const snapshot = await buildSnapshotForRepo(repo, max);
          sendJson(res, 200, snapshot);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), repo: opts.repo });
        }
        return;
      }
      // GET /api/commit/<rev> -> CommitDetail JSON for one commit.
      const commitMatch = /^\/api\/commit\/(.+)$/.exec(url.pathname);
      if (commitMatch) {
        const rev = decodeURIComponent(commitMatch[1]);
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const detail = await buildCommitDetailForRepo(repo, rev);
          sendJson(res, 200, detail);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), rev });
        }
        return;
      }
      // GET /api/diff?rev=<rev>&path=<file>&ws=ignore -> parsed FileDiff.
      if (url.pathname === '/api/diff') {
        const rev = url.searchParams.get('rev') ?? 'HEAD';
        const path = url.searchParams.get('path') ?? '';
        const ignoreWhitespace = url.searchParams.get('ws') === 'ignore';
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const diff = await buildFileDiffForRepo(repo, rev, path, { ignoreWhitespace });
          sendJson(res, 200, diff);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), rev, path });
        }
        return;
      }
      // GET /api/blame?rev=<rev>&path=<file>&ignore=<sha,sha> -> per-line
      // blame heatmap (W12); the ignore list reattributes noise-commit lines
      // to the real author (W44).
      if (url.pathname === '/api/blame') {
        const rev = url.searchParams.get('rev') ?? 'HEAD';
        const path = url.searchParams.get('path') ?? '';
        const ignoreParam = url.searchParams.get('ignore') ?? '';
        const ignoreRevs = ignoreParam ? ignoreParam.split(',') : [];
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const blame = await buildBlameForRepo(repo, rev, path, ignoreRevs);
          sendJson(res, 200, blame);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), rev, path });
        }
        return;
      }
      // GET /api/activity?metric=commits|churn&year=YYYY -> contribution
      // calendar (W13; churn metric W39; year scoping W43). Pulls a wider
      // history window than the graph.
      if (url.pathname === '/api/activity') {
        const max = Number(url.searchParams.get('max')) || 5000;
        const metric = url.searchParams.get('metric') === 'churn' ? 'churn' : 'commits';
        const yearParam = Number(url.searchParams.get('year'));
        const year = Number.isInteger(yearParam) ? yearParam : null;
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const activity = await buildActivityForRepo(repo, max, metric, year);
          sendJson(res, 200, activity);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), repo: opts.repo });
        }
        return;
      }
      // GET /api/day?date=YYYY-MM-DD -> commits on one author-local day (W22).
      // Drill-down from an activity-calendar cell; reuses the wider window.
      if (url.pathname === '/api/day') {
        const date = url.searchParams.get('date') ?? '';
        const max = Number(url.searchParams.get('max')) || 5000;
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const day = await buildDayCommitsForRepo(repo, date, max);
          sendJson(res, 200, day);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), date });
        }
        return;
      }
      // GET /api/contributors -> author leaderboard (W14).
      if (url.pathname === '/api/contributors') {
        const max = Number(url.searchParams.get('max')) || 5000;
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const contributors = await buildContributorsForRepo(repo, max);
          sendJson(res, 200, contributors);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), repo: opts.repo });
        }
        return;
      }
      // GET /api/author?email= -> per-author detail dashboard (W23).
      if (url.pathname === '/api/author') {
        const email = url.searchParams.get('email') ?? '';
        const max = Number(url.searchParams.get('max')) || 5000;
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const detail = await buildAuthorDetailForRepo(repo, email, max);
          sendJson(res, 200, detail);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), email });
        }
        return;
      }
      // GET /api/compare?base=&head= -> symmetric range comparison (W18).
      if (url.pathname === '/api/compare') {
        const base = url.searchParams.get('base') ?? 'main';
        const head = url.searchParams.get('head') ?? 'HEAD';
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const comparison = await buildCompareForRepo(repo, base, head);
          sendJson(res, 200, comparison);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), base, head });
        }
        return;
      }
      // GET /api/stashes -> stash list with per-entry file changes (W19).
      if (url.pathname === '/api/stashes') {
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const stashes = await buildStashesForRepo(repo);
          sendJson(res, 200, stashes);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), repo: opts.repo });
        }
        return;
      }
      // GET /api/stash-diff?index=&path= -> one stash file's parsed diff (W19).
      if (url.pathname === '/api/stash-diff') {
        const index = url.searchParams.get('index') ?? '0';
        const path = url.searchParams.get('path') ?? '';
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          const diff = await buildStashFileDiffForRepo(repo, index, path);
          sendJson(res, 200, diff);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), index, path });
        }
        return;
      }
      // POST /api/stash-action {action,index} -> apply/pop/drop a stash (W25).
      // The ONLY mutating endpoint: POST-only, body-validated, local-first.
      // Disabled unless the server was started with --allow-mutations so a
      // read-only deployment can't be made to write to the working tree.
      if (url.pathname === '/api/stash-action') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'method not allowed; use POST' });
          return;
        }
        if (!opts.allowMutations) {
          sendJson(res, 403, { error: 'stash mutations are disabled (start with --allow-mutations)' });
          return;
        }
        try {
          const body = await readJsonBody(req);
          const repo = resolveRequestRepo(url.searchParams, opts);
          const result = await runStashActionForRepo(repo, body.action, body.index);
          sendJson(res, 200, result);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e) });
        }
        return;
      }
      // POST /api/stash-create {message?,includeUntracked?,keepIndex?} (W42).
      // Creates a stash via `git stash push`. Same guards as stash-action:
      // POST-only + disabled unless --allow-mutations. Returns the fresh list.
      if (url.pathname === '/api/stash-create') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'method not allowed; use POST' });
          return;
        }
        if (!opts.allowMutations) {
          sendJson(res, 403, { error: 'stash mutations are disabled (start with --allow-mutations)' });
          return;
        }
        try {
          const body = await readJsonBody(req);
          const repo = resolveRequestRepo(url.searchParams, opts);
          const result = await runStashCreateForRepo(repo, {
            message: body.message,
            includeUntracked: body.includeUntracked,
            keepIndex: body.keepIndex,
          });
          sendJson(res, 200, result);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e) });
        }
        return;
      }
      // GET /api/events -> Server-Sent Events live-refresh stream (W17).
      // Emits a `refresh` event (debounced) whenever the watched repo's
      // commit graph changes, so the browser can re-pull without polling.
      if (url.pathname === '/api/events') {
        try {
          const repo = resolveRequestRepo(url.searchParams, opts);
          await openEventStream(req, res, repo, watchers);
        } catch (e) {
          sendJson(res, 400, { error: String(e?.message ?? e), repo: opts.repo });
        }
        return;
      }
      await serveStatic(res, url.pathname);
    } catch (e) {
      sendJson(res, 500, { error: String(e?.message ?? e) });
    }
  });
  // Tear watchers down when the server closes (tidy shutdown + tests).
  server.on('close', () => watchers.closeAll());
  // Expose the registry so callers/tests can inspect or force-cleanup.
  server.watchers = watchers;
  return server;
}

// Only listen when run directly (not when imported by a test).
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  const server = createCompanionServer(opts);
  server.listen(opts.port, '127.0.0.1', () => {
    process.stdout.write(
      `GitSight companion on http://127.0.0.1:${opts.port}  (repo: ${opts.repo})\n` +
        (opts.root ? `  scan root: ${opts.root}\n` : '') +
        (opts.allowMutations ? `  stash mutations: ENABLED (apply/pop/drop)\n` : '') +
        `  GET /api/graph         snapshot JSON\n` +
        `  GET /api/activity      contribution calendar\n` +
        `  GET /api/contributors  author leaderboard\n` +
        `  GET /api/blame         per-file blame heatmap\n` +
        `  GET /api/events        live-refresh SSE stream\n` +
        `  GET /api/repos         switchable repos\n` +
        `  GET /api/health        liveness\n`,
    );
  });
}
