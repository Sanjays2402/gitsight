// Regenerate the README images from the real code.
//
//   npm run screenshots
//
// Builds a fictional repo in a temp folder, runs the compiled extension
// against it with a stubbed `vscode` module, starts the web companion on it,
// and captures each result in headless Chrome/Edge over CDP. No dependencies.
// Set GITSIGHT_BROWSER to use a specific Chromium-based browser.
//
// Not covered: images of native VS Code UI (status bar, quick picks). Those
// come from renderEnterpriseShots.js and renderV116Shots.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'screenshots');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gitsight-shots-'));
const REPO = path.join(TMP, 'acme-store');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── Demo repository ─────────────────────────────────────────────────
const PEOPLE = {
  ada: 'Ada Moreno <ada@example.com>',
  ben: 'Ben Okafor <ben@example.com>',
  chloe: 'Chloe Lindqvist <chloe@example.com>',
  dev: 'Dev Raman <dev@example.com>',
  mika: 'Mika Sato <mika@example.com>',
};
const NOW = Math.floor(Date.now() / 1000);

function git(cwd, args, opts = {}) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts });
}

/** [step that introduced the line, text]: grows one file across many commits. */
const SESSION = [
  [0, "import { randomBytes } from 'node:crypto';"],
  [2, "import type { Store } from '../store';"],
  [5, "import { SessionExpired } from './errors';"],
  [0, ''],
  [0, 'export interface Session {'],
  [0, '  id: string;'],
  [0, '  userId: string;'],
  [1, '  expiresAt: number;'],
  [6, '  /** Bumped on every refresh so a stale tab cannot win. */'],
  [6, '  version: number;'],
  [0, '}'],
  [0, ''],
  [1, 'const TTL_MS = 30 * 60 * 1000;'],
  [7, 'const REFRESH_WINDOW_MS = 5 * 60 * 1000;'],
  [0, ''],
  [0, 'export class SessionManager {'],
  [2, '  constructor(private readonly store: Store<Session>) {}'],
  [0, ''],
  [0, '  async create(userId: string): Promise<Session> {'],
  [0, '    const session = {'],
  [3, "      id: randomBytes(32).toString('base64url'),"],
  [0, '      userId,'],
  [1, '      expiresAt: Date.now() + TTL_MS,'],
  [6, '      version: 1,'],
  [0, '    };'],
  [2, '    await this.store.set(session.id, session, TTL_MS);'],
  [0, '    return session;'],
  [0, '  }'],
  [4, ''],
  [4, '  async get(id: string): Promise<Session> {'],
  [4, '    const session = await this.store.get(id);'],
  [5, '    if (!session || session.expiresAt < Date.now()) {'],
  [5, '      throw new SessionExpired(id);'],
  [5, '    }'],
  [7, '    if (session.expiresAt - Date.now() < REFRESH_WINDOW_MS) {'],
  [7, '      return this.refresh(session);'],
  [7, '    }'],
  [4, '    return session;'],
  [4, '  }'],
  [7, ''],
  [7, '  private async refresh(session: Session): Promise<Session> {'],
  [7, '    const next = {'],
  [7, '      ...session,'],
  [7, '      expiresAt: Date.now() + TTL_MS,'],
  [7, '      version: session.version + 1,'],
  [7, '    };'],
  [8, '    // Compare-and-set: two tabs refreshing at once keep one winner.'],
  [8, '    const won = await this.store.replace(session.id, session.version, next);'],
  [8, '    return won ? next : this.get(session.id);'],
  [7, '  }'],
  [3, ''],
  [3, '  async revoke(id: string): Promise<void> {'],
  [3, '    await this.store.delete(id);'],
  [3, '  }'],
  [0, '}'],
];
const sessionAt = step => SESSION.filter(([s]) => s <= step).map(([, t]) => t).join('\n') + '\n';
const SESSION_STEPS = [
  ['ada', 'feat(auth): add session manager'],
  ['ada', 'feat(auth): expire sessions after 30 minutes'],
  ['ben', 'refactor(auth): persist sessions through the store'],
  ['mika', 'feat(auth): random session ids and revoke'],
  ['chloe', 'feat(auth): look sessions up by id'],
  ['ben', 'fix(auth): reject expired sessions'],
  ['dev', 'feat(auth): version sessions'],
  ['chloe', 'feat(auth): slide the expiry window'],
  ['ada', 'fix(auth): stop two tabs racing to refresh'],
];

const CHARGE_BEFORE = `import { gateway } from './gateway';
import type { Order } from '../orders';

export async function charge(order: Order, token: string) {
  const amount = order.total;
  const result = await gateway.charge({ amount, token });
  if (!result.ok) {
    throw new Error('payment failed');
  }
  return result.id;
}

export async function refund(chargeId: string) {
  return gateway.refund(chargeId);
}
`;
const CHARGE_AFTER = `import { gateway } from './gateway';
import { redeem, type GiftCard } from './giftCards';
import type { Order } from '../orders';
import { PaymentError } from './errors';

export async function charge(order: Order, token: string, card?: GiftCard) {
  const covered = card ? await redeem(card, order.total) : 0;
  const amount = order.total - covered;
  if (amount === 0) return null;

  const result = await gateway.charge({ amount, token, idempotencyKey: order.id });
  if (!result.ok) {
    throw new PaymentError(result.reason, order.id);
  }
  return result.id;
}

export async function refund(chargeId: string) {
  return gateway.refund(chargeId);
}
`;
const GIFT_CARDS = `import { store } from '../store';

export interface GiftCard {
  code: string;
  balance: number;
}

/** Take up to \`amount\` off the card and return how much was covered. */
export async function redeem(card: GiftCard, amount: number): Promise<number> {
  const covered = Math.min(card.balance, amount);
  await store.set(card.code, { ...card, balance: card.balance - covered });
  return covered;
}
`;

const AREAS = {
  cart: ['src/cart/cart.ts', ['keep quantities across reloads', 'merge duplicate line items', 'show stock warnings', 'debounce quantity edits']],
  search: ['src/search/index.ts', ['rank exact matches first', 'support typo tolerance', 'cache popular queries', 'highlight matches']],
  orders: ['src/orders/orders.ts', ['email a receipt', 'export orders as CSV', 'show delivery estimates', 'paginate order history']],
  ui: ['src/ui/theme.ts', ['add dark mode', 'fix focus rings', 'tighten table spacing', 'respect reduced motion']],
  api: ['src/api/router.ts', ['validate request bodies', 'rate limit sign-in', 'return problem details', 'add health check']],
  ci: ['.github/workflows/ci.yml', ['cache dependencies', 'run tests in parallel', 'fail on type errors', 'upload coverage']],
};

/** Write the whole history through one `git fast-import`: fast + repeatable. */
function buildRepo() {
  fs.mkdirSync(REPO);
  git(REPO, ['init', '-q', '-b', 'main']);
  for (const [k, v] of [['user.name', 'Ada Moreno'], ['user.email', 'ada@example.com'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']]) {
    git(REPO, ['config', k, v]);
  }
  const out = [];
  const tips = {};
  let mark = 0;
  const data = s => `data ${Buffer.byteLength(s)}\n${s}\n`;
  const commit = (branch, who, daysAgo, subject, files, { from, merge } = {}) => {
    mark++;
    const when = `${NOW - Math.round(daysAgo * 86400)} +0000`;
    let s = `commit refs/heads/${branch}\nmark :${mark}\nauthor ${PEOPLE[who]} ${when}\ncommitter ${PEOPLE[who]} ${when}\n${data(subject)}`;
    const parent = from ? tips[from] : tips[branch];
    if (parent) s += `from :${parent}\n`;
    if (merge) s += `merge :${tips[merge]}\n`;
    for (const [p, text] of Object.entries(files)) s += `M 100644 inline ${p}\n${data(text)}`;
    out.push(s + '\n');
    tips[branch] = mark;
  };
  const tag = (name, who, daysAgo) =>
    out.push(`tag ${name}\nfrom :${tips.main}\ntagger ${PEOPLE[who]} ${NOW - Math.round(daysAgo * 86400)} +0000\n${data(name)}`);

  // A seeded generator, so every run draws the same history.
  let seed = 7;
  const rnd = n => Math.floor(((seed = (seed * 48271) % 2147483647) / 2147483647) * n);
  const who = Object.keys(PEOPLE);
  const crew = [...who, 'ada', 'ada', 'ben', 'chloe', 'ada'];
  const lines = Object.fromEntries(Object.keys(AREAS).map(a => [a, [`// ${a}`]]));

  commit('main', 'ada', 372, 'chore: initial commit', {
    'README.md': '# Acme Store\n\nA small demo shop.\n',
    'src/payments/charge.ts': CHARGE_BEFORE,
  });
  let step = 0;
  for (let day = 370; day > 6; day--) {
    const weekend = Math.floor((NOW / 86400 - day + 4) % 7) % 6 === 0;
    const busy = Math.floor(day / 45) % 2 === 0;
    for (let n = weekend ? (rnd(6) ? 0 : 1) : rnd(busy ? 5 : 3); n > 0; n--) {
      const area = Object.keys(AREAS)[rnd(6)];
      const [file, subjects] = AREAS[area];
      const type = ['feat', 'fix', 'refactor', 'perf'][rnd(4)];
      for (let i = rnd(9) + 1; i > 0; i--) lines[area].push(`// ${area} rule ${lines[area].length}`);
      commit('main', crew[rnd(crew.length)], day - n * 0.12, `${type}(${area}): ${subjects[rnd(4)]}`, { [file]: lines[area].join('\n') + '\n' });
    }
    if (step < SESSION_STEPS.length - 1 && day % 44 === 10) {
      const [author, subject] = SESSION_STEPS[step];
      commit('main', author, day - 0.5, subject, { 'src/auth/session.ts': sessionAt(step) });
      step++;
    }
    if (day === 180) tag('v2.1.0', 'ben', day);
    if (day === 70) tag('v2.2.0', 'ben', day);
  }

  // Recent work, written out by hand so the graph has a story to it.
  const f = (name, n) => ({ [`src/${name}.ts`]: Array.from({ length: n }, (_, i) => `export const step${i} = ${i};`).join('\n') + '\n' });
  commit('feature/search-facets', 'mika', 5.9, 'feat(search): facet model', f('search/facets', 4), { from: 'main' });
  commit('main', 'ben', 5.6, 'chore(deps): refresh lockfile', { 'package-lock.json': '{}\n' });
  commit('feature/checkout-v2', 'chloe', 5.2, 'feat(checkout): single-page layout', f('checkout/layout', 6), { from: 'main' });
  commit('feature/checkout-v2', 'chloe', 4.8, 'feat(checkout): inline address validation', f('checkout/address', 9));
  commit('feature/search-facets', 'mika', 4.5, 'feat(search): price and brand facets', f('search/facets', 9));
  commit('main', 'dev', 4.2, 'fix(orders): round totals to the cent', f('orders/rounding', 3));
  commit('feature/checkout-v2', 'ada', 3.9, 'test(checkout): cover the guest flow', f('checkout/guest.test', 12));
  commit('main', 'ada', 3.6, "Merge branch 'feature/checkout-v2'", {}, { merge: 'feature/checkout-v2' });
  tag('v2.3.0', 'ada', 3.5);
  commit('fix/session-race', 'ada', 3.1, SESSION_STEPS[8][1], { 'src/auth/session.ts': sessionAt(8) }, { from: 'main' });
  commit('main', 'ben', 2.8, 'docs: explain the release checklist', { 'docs/release.md': '# Release\n' });
  commit('feature/search-facets', 'mika', 2.5, 'perf(search): precompute facet counts', f('search/facets', 14));
  commit('fix/session-race', 'ada', 2.2, 'test(auth): two tabs, one winner', f('auth/race.test', 8));
  commit('main', 'ben', 1.9, "Merge branch 'fix/session-race'", {}, { merge: 'fix/session-race' });
  commit('main', 'dev', 1.4, 'feat(ui): keyboard shortcuts for the cart', f('ui/shortcuts', 7));
  commit('feature/gift-cards', 'chloe', 0.9, 'feat(payments): gift card balances', { 'src/payments/giftCards.ts': GIFT_CARDS }, { from: 'main' });
  commit('feature/gift-cards', 'chloe', 0.5, 'feat(payments): redeem gift cards at checkout', {
    'src/payments/charge.ts': CHARGE_AFTER,
    'src/payments/errors.ts': "export class PaymentError extends Error {\n  constructor(readonly reason: string, readonly orderId: string) {\n    super(`payment failed: ${reason}`);\n  }\n}\n",
  });
  commit('feature/search-facets', 'dev', 0.2, 'fix(search): keep facets when the query changes', f('search/facets', 16));

  git(REPO, ['fast-import', '--quiet'], { input: out.join('') });
  git(REPO, ['reset', '-q', '--hard', 'main']);
  git(REPO, ['remote', 'add', 'origin', 'https://github.com/acme/store.git']);
  for (const b of ['main', 'feature/search-facets', 'feature/gift-cards']) {
    git(REPO, ['update-ref', `refs/remotes/origin/${b}`, b === 'feature/gift-cards' ? `${b}~1` : b]);
    git(REPO, ['branch', '-q', `--set-upstream-to=origin/${b}`, b]);
  }
  git(REPO, ['branch', '-q', '-D', 'feature/checkout-v2']);
}

/** Added last: stashes are commits too, and would show up in the graphs. */
function addStashesAndWorktree() {
  const write = (p, s) => fs.writeFileSync(path.join(REPO, p), s);
  const stash = (message, daysAgo) => {
    const when = `${NOW - Math.round(daysAgo * 86400)} +0000`;
    git(REPO, ['stash', 'push', '-q', '-m', message], { env: { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when } });
  };
  write('src/payments/charge.ts', CHARGE_BEFORE.replace("'payment failed'", '`payment failed: ${result.reason}`'));
  write('src/cart/cart.ts', '// cart, being rewritten\n');
  stash('WIP: clearer payment errors', 6.5);
  write('README.md', '# Acme Store\n\nDraft of the new intro.\n');
  write('src/ui/theme.ts', '// trying warmer greys\n');
  stash('Warmer theme experiment', 6.2);
  git(REPO, ['worktree', 'add', '-q', path.join(TMP, 'store-gift-cards'), 'feature/gift-cards']);
}

function buildConflict() {
  const dir = path.join(TMP, 'conflict');
  git(TMP, ['clone', '-q', REPO, dir]);
  for (const [k, v] of [['user.name', 'Ada Moreno'], ['user.email', 'ada@example.com'], ['core.autocrlf', 'false'], ['merge.conflictStyle', 'diff3']]) git(dir, ['config', k, v]);
  const file = path.join(dir, 'src/payments/charge.ts');
  const edit = (a, b, msg) => {
    fs.writeFileSync(file, CHARGE_BEFORE.replace(a, b));
    git(dir, ['commit', '-qam', msg]);
  };
  const [amount, call] = ['  const amount = order.total;\n', '  const result = await gateway.charge({ amount, token });\n'];
  git(dir, ['checkout', '-q', '-b', 'incoming']);
  edit(amount + call, "  const amount = toCents(order.total);\n  const result = await gateway.charge({ amount, token, currency: 'EUR' });\n", 'feat: charge in cents');
  git(dir, ['checkout', '-q', 'main']);
  edit(amount + call, '  const amount = order.total - order.discount;\n  const result = await gateway.charge({ amount, token, idempotencyKey: order.id });\n', 'feat: discounts');
  try { git(dir, ['merge', 'incoming']); } catch { /* the conflict is the point */ }
  return dir;
}

// ── Extension under a stubbed `vscode` ──────────────────────────────
const settings = {};
let html = '';
let inputBox;
const noop = { dispose() {} };
class TreeItem { constructor(label, state) { this.label = label; this.collapsibleState = state; } }
class ThemeIcon { constructor(id, color) { this.id = id; this.color = color; } }
class ThemeColor { constructor(id) { this.id = id; } }
class MarkdownString { appendMarkdown() { return this; } }
class EventEmitter { constructor() { this.event = () => noop; } fire() {} }
const vscodeStub = {
  TreeItem, ThemeIcon, ThemeColor, MarkdownString, EventEmitter,
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  ViewColumn: { Active: 1 },
  ConfigurationTarget: { Global: 1 },
  window: {
    createWebviewPanel: () => ({
      webview: { set html(v) { html = v; }, get html() { return html; }, onDidReceiveMessage: () => noop },
      onDidDispose: () => noop,
      reveal() {},
    }),
    showInputBox: async () => inputBox,
    showInformationMessage: async m => { throw new Error(`unexpected message: ${m}`); },
  },
  workspace: {
    getConfiguration: section => ({ get: (k, d) => settings[section ? `${section}.${k}` : k] ?? d }),
    onDidChangeConfiguration: () => noop,
  },
};
const load = Module._load;
Module._load = (id, ...rest) => (id === 'vscode' ? vscodeStub : load(id, ...rest));
const ext = p => require(path.join(ROOT, 'out', p));

const VSCODE_VARS = {
  'font-family': "'Segoe UI', system-ui, -apple-system, sans-serif",
  'editor-font-family': "'Cascadia Code', 'SF Mono', Menlo, Consolas, monospace",
  foreground: '#cccccc', 'editor-foreground': '#cccccc', descriptionForeground: '#9d9d9d',
  'editor-background': '#1f1f1f', 'editorWidget-background': '#202020', 'sideBar-background': '#181818',
  'panel-border': '#2b2b2b', 'input-background': '#313131', 'input-foreground': '#cccccc', 'input-border': '#3c3c3c',
  'button-background': '#0078d4', 'button-foreground': '#ffffff', 'button-hoverBackground': '#026ec1',
  'button-secondaryBackground': '#313131', 'button-secondaryForeground': '#cccccc', 'button-secondaryHoverBackground': '#3c3c3c',
  'list-hoverBackground': '#2a2d2e', 'list-activeSelectionBackground': '#04395e', 'toolbar-hoverBackground': '#5a5d5e50',
  'textCodeBlock-background': '#2b2b2b', 'textBlockQuote-background': '#2b2b2b', 'textLink-foreground': '#4daafc', 'charts-blue': '#4daafc',
};
const HEAD =
  `<style>:root{${Object.entries(VSCODE_VARS).map(([k, v]) => `--vscode-${k}:${v}`).join(';')}}</style>` +
  '<script>window.acquireVsCodeApi=()=>({postMessage(){},getState(){},setState(){}})</script>';
const themed = h => h.replace(/<head>/, `<head>${HEAD}`);

async function webview(open) {
  html = '';
  await open();
  for (let i = 0; i < 200 && !html; i++) await sleep(50);
  if (!html) throw new Error('webview never rendered');
  return themed(html);
}
async function graphHtml(cwd, graph = {}) {
  Object.assign(settings, { 'gitsight.graph.maxCommits': 60, 'gitsight.graph.density': 'comfortable', 'gitsight.graph.theme': 'default' }, graph);
  const { CommitGraphPanel } = ext('webviews/commitGraph.js');
  const { Git } = ext('git/git.js');
  CommitGraphPanel.current = undefined;
  return webview(() => CommitGraphPanel.show({}, new Git(cwd)));
}

const escapeHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const frame = (doc, w, h, scale = 1) =>
  `<div style="width:${w * scale}px;height:${h * scale}px;overflow:hidden"><iframe scrolling="no" srcdoc="${escapeHtml(doc)}" style="border:0;width:${w}px;height:${h}px;transform:scale(${scale});transform-origin:0 0"></iframe></div>`;
const page = body =>
  `<!doctype html><html><head><meta charset="utf-8">${HEAD}<style>*{box-sizing:border-box}body{margin:0;background:#181818;color:#ccc;font:13px var(--vscode-font-family)}h2{margin:0;padding:10px 14px;font-size:13px;font-weight:600}</style></head><body>${body}</body></html>`;

const stroke = d => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  repo: stroke('<path d="M3.5 13V3A1.5 1.5 0 0 1 5 1.5h7.5v10H5A1.5 1.5 0 0 0 5 14.5h7.5v-3"/>'),
  'git-commit': stroke('<circle cx="8" cy="8" r="2.6"/><path d="M1.5 8h3.9M10.6 8h3.9"/>'),
  'git-branch': stroke('<circle cx="4.5" cy="3.5" r="1.6"/><circle cx="4.5" cy="12.5" r="1.6"/><circle cx="11.5" cy="5" r="1.6"/><path d="M4.5 5.1v5.8M11.5 6.6c0 2.5-4 2-6.4 4.4"/>'),
  'star-full': stroke('<path fill="currentColor" d="m8 1.8 1.9 4 4.3.5-3.2 3 .9 4.3L8 11.4l-3.9 2.2.9-4.3-3.2-3 4.3-.5z"/>'),
  cloud: stroke('<path d="M4.5 12.5a3 3 0 0 1-.3-6 4 4 0 0 1 7.7.9 2.6 2.6 0 0 1-.4 5.1z"/>'),
  tag: stroke('<path d="M2 2h5.5L14 8.5 8.5 14 2 7.5z"/><circle cx="5" cy="5" r=".8"/>'),
  archive: stroke('<path d="M2 3h12v3H2zM3 6v7.5h10V6M6.5 8.5h3"/>'),
  versions: stroke('<path d="M6.5 3h7v10h-7zM4 4.5v7M2 5.5v5"/>'),
  person: stroke('<circle cx="8" cy="5" r="2.6"/><path d="M3 14c.4-3 2.4-4.5 5-4.5s4.6 1.5 5 4.5"/>'),
};

/** The sidebar, drawn from the TreeItems the real providers return. */
async function sidebarHtml() {
  const v = ext('views/treeViews.js');
  const { Git } = ext('git/git.js');
  const repo = new Git(REPO);
  const repos = { onDidChange() {}, all: () => [repo], primary: () => repo };
  const { contributes } = require(path.join(ROOT, 'package.json'));
  const clean = s => String(s ?? '').replace(/\\/g, '/').split(TMP.replace(/\\/g, '/')).join('~/code');
  const row = (item, depth) => {
    const twisty = item.collapsibleState === 2 ? '⌄' : item.collapsibleState === 1 ? '›' : '';
    return `<div class="r" style="padding-left:${8 + depth * 10}px"><i>${twisty}</i><span class="ic">${ICONS[item.iconPath?.id] ?? ''}</span><span class="l">${escapeHtml(item.label)}</span><span class="d">${escapeHtml(clean(item.description))}</span></div>`;
  };
  const rows = async (tree, limit) => {
    const out = [];
    for (const el of (await tree.getChildren()).slice(0, limit)) {
      const item = await tree.getTreeItem(el);
      out.push(row(item, 0));
      if (item.collapsibleState === 2) for (const kid of await tree.getChildren(el)) out.push(row(await tree.getTreeItem(kid), 1));
    }
    return out.join('');
  };
  const open = {
    repositories: await rows(new v.RepositoriesView(repos), 3),
    commits: await rows(new v.CommitsView(repos), 7),
    branches: await rows(new v.BranchesView(repos), 9),
    remotes: await rows(new v.RemotesView(repos), 3),
    tags: await rows(new v.TagsView(repos), 4),
    stashes: await rows(new v.StashesView(repos), 3),
    worktrees: await rows(new v.WorktreesView(repos), 3),
    contributors: await rows(new v.ContributorsView(repos), 5),
  };
  return page(
    `<style>body{background:#181818}.t{padding:10px 16px;font-size:11px;color:#ccc}.s{border-top:1px solid #2b2b2b;padding:4px 6px;font-size:11px;font-weight:700;text-transform:uppercase}.r{display:flex;align-items:center;gap:5px;height:22px;padding-right:10px;white-space:nowrap;overflow:hidden}.r i{width:12px;flex:none;font-style:normal;color:#9d9d9d}.ic{display:flex;flex:none;color:#c5c5c5}.l{flex:none;max-width:72%;overflow:hidden;text-overflow:ellipsis}.d{color:#8b8b8b;font-size:11.5px;overflow:hidden;text-overflow:ellipsis}</style><div class="t">GITSIGHT</div>` +
      contributes.views.gitsight.map(({ id, name }) => {
        const body = open[id.replace('gitsight.', '')];
        return `<div class="s">${body ? '⌄' : '›'} ${name.replace('&', '&amp;')}</div>${body ?? ''}`;
      }).join(''),
  );
}

// ── Headless browser over CDP ───────────────────────────────────────
function findBrowser() {
  const found = [
    process.env.GITSIGHT_BROWSER,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].find(p => p && fs.existsSync(p));
  if (!found) throw new Error('No Chromium-based browser found; set GITSIGHT_BROWSER.');
  return found;
}

async function launchBrowser() {
  const profile = path.join(TMP, 'profile');
  const proc = spawn(findBrowser(), ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 150 && !fs.existsSync(portFile); i++) await sleep(100);
  await sleep(200);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (!pending.has(m.id)) return;
    const [ok, fail] = pending.get(m.id);
    pending.delete(m.id);
    m.error ? fail(new Error(m.error.message)) : ok(m.result);
  };
  const send = (method, params = {}) => new Promise((ok, fail) => {
    pending.set(++id, [ok, fail]);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const run = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  return {
    /** Load HTML or a URL, optionally act on it, and save a PNG at 2x. `fit` crops to
     *  the content when it is shorter than `h`. */
    async shot(name, source, { w = 1200, h = 720, act, fit, wait = 500 } = {}) {
      let url = source;
      if (!/^https?:/.test(source)) {
        const file = path.join(TMP, `${name}.html`);
        fs.writeFileSync(file, source);
        url = require('url').pathToFileURL(file).href;
      }
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: false });
      await send('Page.navigate', { url: 'about:blank' });
      await send('Page.navigate', { url });
      await sleep(wait);
      if (act) { await run(`(async()=>{${act}})()`); await sleep(wait); }
      if (fit) {
        const bottom = await run('Math.ceil(Math.max(...[...document.body.children].map(e => e.getBoundingClientRect().bottom)))');
        h = Math.min(h, bottom + 16);
      }
      const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
      fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
      console.log(`  ${name}.png`);
    },
    async close() {
      const exited = new Promise(r => proc.once('exit', r));
      await send('Browser.close').catch(() => {});
      await Promise.race([exited, sleep(3000)]);
    },
  };
}

async function startCompanion() {
  const port = 5290;
  const proc = spawn(process.execPath, [path.join(ROOT, 'web/server/index.mjs'), '--repo', REPO, '--port', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, fail) => { proc.stdout.once('data', ok); proc.once('exit', c => fail(new Error(`companion exited (${c})`))); });
  return { url: `http://127.0.0.1:${port}/`, stop: () => proc.kill() };
}

// ── Shots ───────────────────────────────────────────────────────────
async function main() {
  console.log('Building demo repo…');
  buildRepo();
  const { Git } = ext('git/git.js');
  const { THEMES, THEME_NAMES } = ext('shared/graphPalette.js');
  const repo = new Git(REPO);
  const session = path.join(REPO, 'src/auth/session.ts');
  let browser, web;
  try {
    browser = await launchBrowser();
    web = await startCompanion();

    await browser.shot('commit-graph-hero', await graphHtml(REPO), { h: 700 });
    const [roomy, compact] = [await graphHtml(REPO), await graphHtml(REPO, { 'gitsight.graph.density': 'compact' })];
    await browser.shot('graph-density', page(`<div style="display:flex;gap:12px;padding:12px">${[['Comfortable', roomy], ['Compact', compact]].map(([n, d]) => `<div style="background:#1f1f1f;border:1px solid #2b2b2b;border-radius:6px;overflow:hidden"><h2>${n}</h2>${frame(d, 760, 560, 0.76)}</div>`).join('')}</div>`), { h: 490, fit: true });
    const themes = [];
    for (const t of THEME_NAMES) themes.push(`<div style="background:#1f1f1f;border:1px solid #2b2b2b;border-radius:6px;overflow:hidden"><h2>${THEMES[t].name}</h2><div style="margin-top:-34px;clip-path:inset(34px 0 0 0)">${frame(await graphHtml(REPO, { 'gitsight.graph.theme': t }), 380, 420, 0.75)}</div></div>`);
    await browser.shot('graph-themes', page(`<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;padding:12px">${themes.join('')}</div>`), { h: 712, fit: true });

    await browser.shot('activity-heatmap', await webview(() => ext('webviews/activityHeatmap.js').showActivityHeatmap(repo, {})), { w: 1000, h: 470 });
    await browser.shot('blame-heatmap', await webview(() => ext('webviews/blameHeatmap.js').showBlameHeatmap(repo, session)), { h: 860, fit: true });
    inputBox = 'HEAD~4';
    await browser.shot('interactive-rebase', await webview(() => ext('webviews/interactiveRebase.js').showInteractiveRebase(repo)), {
      h: 700, fit: true,
      act: `[...document.querySelectorAll('select.action')].forEach((s,i)=>{const a={2:'reword',4:'squash',5:'fixup',7:'drop'}[i];if(a){s.value=a;s.dispatchEvent(new Event('change',{bubbles:true}))}})`,
    });
    await browser.shot('range-diff', await webview(() => ext('webviews/rangeDiff.js').showRangeDiff(repo, 'main', 'feature/gift-cards')), { h: 760 });
    await browser.shot('conflict-resolver', await webview(() => ext('webviews/conflictResolver.js').showConflictResolver(new Git(buildConflict()))), { h: 600, fit: true });

    // The PR lists need a signed-in host, so these stay saved sample pages.
    for (const [name, src] of [['pull-requests', 'prs.html'], ['pull-requests-ado', 'prs-ado.html']]) {
      await browser.shot(name, fs.readFileSync(path.join(OUT, src), 'utf8'), { w: 520, h: 1000, fit: true });
    }

    await browser.shot('web-graph', web.url, { w: 1360, h: 800, wait: 1200, act: `[...document.querySelectorAll('.row')].find(r=>r.textContent.includes('redeem gift cards')).click()` });
    await browser.shot('web-activity', `${web.url}#activity`, { w: 1360, h: 480, wait: 1200 });
    await browser.shot('web-blame', `${web.url}#blame?path=src/auth/session.ts`, { w: 1360, h: 800, wait: 1200 });

    addStashesAndWorktree();
    await browser.shot('stash-visualizer', await webview(() => ext('webviews/stashVisualizer.js').showStashVisualizer(repo)), { w: 1000, h: 580, fit: true, act: `document.querySelector('input[type=checkbox]').click()` });
    await browser.shot('sidebar', await sidebarHtml(), { w: 440, h: 1300, fit: true });
  } finally {
    web?.stop();
    await browser?.close();
    await sleep(300);
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}

main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
