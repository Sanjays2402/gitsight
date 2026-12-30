/**
 * GitSight shared repo-picker logic (W8).
 *
 * STACK-AGNOSTIC. No `vscode`, no Node built-ins, no DOM. Pure path +
 * list helpers for the multi-repo switcher: deciding whether a requested
 * repo path is ALLOWED (the security gate — a browser must not be able to
 * read an arbitrary git repo on the host), deriving display names, and
 * ordering the picker list. The filesystem scan itself lives in the
 * companion server (it needs fs); everything decidable from strings lives
 * here so it's covered by the extension's node:test suite.
 *
 * Paths are expected pre-resolved to absolute form (the server uses
 * node:path.resolve). Both POSIX and Windows (`C:\x`, `\\server\share`)
 * shapes are handled; a path is only treated as Windows when it looks like
 * one, because a backslash is a legal filename character on POSIX. No
 * cross-file runtime import (Node type-stripping).
 *
 * Tests: test/git/repoPicker.test.ts
 */

export interface RepoEntry {
  /** Display name (basename of the repo path). */
  name: string;
  /** Absolute repo path. */
  path: string;
  /** True for the repo currently being served. */
  current: boolean;
}

/** Whether an absolute path is a Windows drive (`C:\`) or UNC path. */
function isWindowsPath(p: string): boolean {
  return /^(?:[A-Za-z]:[\\/]|\\\\)/.test(p);
}

/**
 * The form two paths are compared in. Windows paths are case-insensitive and
 * accept either separator; POSIX paths are compared exactly.
 */
function comparable(p: string): string {
  const s = stripTrailingSlash(p);
  return isWindowsPath(s) ? s.replace(/\\/g, '/').toLowerCase() : s;
}

/** Drop trailing slashes (but keep a bare root: `/` or `C:\`). */
export function stripTrailingSlash(p: string): string {
  if (p.length <= 1) return p;
  if (isWindowsPath(p)) {
    const trimmed = p.replace(/[\\/]+$/, '');
    return /^[A-Za-z]:$/.test(trimmed) ? `${trimmed}\\` : trimmed;
  }
  return p.replace(/\/+$/, '') || '/';
}

/** Basename of a path, robust to trailing slashes. */
export function repoName(p: string): string {
  const trimmed = stripTrailingSlash(p);
  const idx = isWindowsPath(trimmed)
    ? Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
    : trimmed.lastIndexOf('/');
  return idx === -1 ? trimmed : trimmed.slice(idx + 1) || trimmed;
}

/**
 * Boundary-safe containment: is `candidate` the root itself or strictly
 * inside it? Guards against the `/foo/bar` vs `/foo/bar-baz` prefix trap
 * by requiring a separator after the root.
 */
export function isWithinRoot(root: string, candidate: string): boolean {
  if (!root || !candidate) return false;
  const r = comparable(root);
  const c = comparable(candidate);
  if (c === r) return true;
  return c.startsWith(r.endsWith('/') ? r : r + '/');
}

/**
 * The security gate for `?repo=` overrides. A requested repo is allowed
 * only when it is the default served repo OR lives within the configured
 * scan root. Without a root, only the default repo is reachable.
 */
export function isRepoAllowed(
  candidate: string,
  opts: { repo: string; root?: string },
): boolean {
  if (!candidate) return false;
  if (comparable(candidate) === comparable(opts.repo)) return true;
  if (opts.root && isWithinRoot(opts.root, candidate)) return true;
  return false;
}

/**
 * Build the ordered, de-duplicated picker list from discovered repo paths
 * plus the current path. The current repo sorts first; the rest follow
 * alphabetically by display name (case-insensitive), ties broken by path.
 */
export function buildRepoEntries(paths: string[], currentPath: string): RepoEntry[] {
  const current = comparable(currentPath);
  const seen = new Set<string>();
  const entries: RepoEntry[] = [];
  for (const raw of [currentPath, ...paths]) {
    const p = stripTrailingSlash(raw);
    const key = comparable(raw);
    if (!p || seen.has(key)) continue;
    seen.add(key);
    entries.push({ name: repoName(p), path: p, current: key === current });
  }
  entries.sort((a, b) => {
    if (a.current !== b.current) return a.current ? -1 : 1;
    const byName = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    return byName !== 0 ? byName : a.path.localeCompare(b.path);
  });
  return entries;
}
