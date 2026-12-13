// Gako: a workspace app for reviewing and supervising coding agents across many repositories.
// Copyright (C) 2026 João Sena Ribeiro
//
// This program is free software: you can redistribute it and/or modify it under the terms of the
// GNU Affero General Public License as published by the Free Software Foundation, either version 3
// of the License, or (at your option) any later version.
//
// This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without
// even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License along with this program.
// If not, see <https://www.gnu.org/licenses/>.

// The Files view: the base folder as a tree, loaded folder by folder, with Git state on files and
// ignored entries dimmed. Expanded folders reload when the core reports changes in them. Any entry
// opens in the user's editor from its hover button or its context menu; a changed file's diff opens
// from its hover button too. With compact folders, a folder that holds only one folder shares its
// row, as `a / b / c`, and the row opens the last of them.

import type { Transport } from '../transport';
import { h } from './dom';
import type { Repo } from './model';
import { LETTER } from './model';
import type { Editors } from './editors';
import { type MenuItem, showMenu } from './menu';
import { chevron, fileIcon, folderIcon, iconButton } from './icons';

interface Entry {
  name: string;
  path: string;
  kind: 'dir' | 'file' | 'symlink';
  ignored: boolean;
  repo: boolean;
  /** The folders this one's row also shows, outermost first (compact folders). */
  chain?: { name: string; path: string }[];
}

interface Listing {
  entries: Entry[];
  omitted: number;
}

interface Row {
  /** What the row opens: with a chain, its last folder. */
  entry: Entry;
  depth: number;
  /** The folders a compact row shows, outermost first; just `entry` otherwise. */
  segments: Entry[];
}

export class Explorer {
  readonly el = h('div', { class: 'explorer' });
  private listings = new Map<string, Listing>();
  private expanded = new Set<string>();
  private loading = new Set<string>();
  private rows: Row[] = [];
  private selected: string | null = null;
  private base = '';
  /** Absolute path → status letter, from the repos' statuses. */
  private letters = new Map<string, string>();
  /** Folders holding changed files. */
  private dirty = new Set<string>();
  private sep = '/';
  private repos: Repo[] = [];
  private decorationsStale = true;
  /** Show single-folder chains on one row (the `compactFolders` setting). */
  private compact = true;
  /** The folders in a listed chain → the folder whose listing holds it, reloaded when one changes. */
  private chainOwner = new Map<string, string>();

  constructor(
    private t: Transport,
    private editors: Editors,
    /** Opens a file; `pin` keeps its tab open (a double click). */
    private openFile: (path: string, pin?: boolean) => void,
    private onError: (message: string) => void,
    private relative: (path: string) => string,
    /** What opens a changed file's diff; null if it has none to show. */
    private diffOf: (path: string) => (() => void) | null,
    /** What opens a file's or a folder's history; null if it has none to show. */
    private historyOf: (path: string, folder: boolean) => (() => void) | null,
  ) {
    t.onEvent((ev) => {
      if (ev.t !== 'filesChanged') return;
      const stale = new Set<string>();
      for (const d of ev.dirs as string[]) {
        if (this.listings.has(d)) stale.add(d);
        const owner = this.chainOwner.get(d);
        if (owner !== undefined && this.listings.has(owner)) stale.add(owner);
      }
      for (const d of stale) this.load(d);
    });
  }

  setBase(base: string): void {
    if (base === this.base) return;
    this.base = base;
    this.sep = base.includes('\\') && !base.includes('/') ? '\\' : '/';
    this.listings.clear();
    this.chainOwner.clear();
    this.expanded = new Set([base]);
    // Folders are marked up to the base folder (decorate).
    this.decorationsStale = true;
    this.load(base);
  }

  /** Turns compact folders on or off: the folders listed are listed again. */
  setCompact(compact: boolean): void {
    if (compact === this.compact) return;
    this.compact = compact;
    this.chainOwner.clear();
    for (const dir of [...this.listings.keys()]) this.load(dir);
  }

  /** New statuses: decorations are recomputed when the tree is next drawn, not on every update. */
  setRepos(repos: Repo[]): void {
    this.repos = repos;
    this.decorationsStale = true;
    this.render();
  }

  private decorate(): void {
    if (!this.decorationsStale) return;
    this.decorationsStale = false;
    const repos = this.repos;
    this.letters.clear();
    this.dirty.clear();
    for (const r of repos) {
      // Folders holding changes are marked up to the base folder, past the repo's own root, so a
      // repo inside a plain folder shows on that folder while it's collapsed. A repo from outside
      // the base folder (extraFolders) stops at its root.
      const top = r.root.startsWith(this.base + this.sep) ? this.base : r.root;
      for (const e of r.status?.entries ?? []) {
        const abs = r.root + this.sep + e.path.replaceAll('/', this.sep);
        const letter = e.conflict ? '!' : e.untracked ? 'U' : LETTER[(e.worktree ?? e.index)!] ?? 'M';
        this.letters.set(abs, letter);
        let i = abs.lastIndexOf(this.sep);
        while (i > top.length - 1) {
          this.dirty.add(abs.slice(0, i));
          i = abs.lastIndexOf(this.sep, i - 1);
        }
      }
    }
  }

  private async load(dir: string): Promise<void> {
    if (this.loading.has(dir)) return;
    this.loading.add(dir);
    const base = this.base;
    try {
      const listing = await this.t.request<Listing>('filesList', { path: dir, compact: this.compact });
      // Another folder was opened meanwhile: this one's listing is no longer wanted.
      if (base !== this.base) return;
      this.listings.set(dir, listing);
      for (const e of listing.entries) {
        if (!e.chain?.length) continue;
        this.chainOwner.set(e.path, dir);
        for (const c of e.chain) this.chainOwner.set(c.path, dir);
      }
    } catch (e) {
      // A folder that went away just drops out of the tree.
      this.listings.delete(dir);
      this.expanded.delete(dir);
      if (dir === this.base) this.onError(String((e as Error).message ?? e));
    } finally {
      this.loading.delete(dir);
    }
    this.render();
  }

  /** Opens or closes a row's folder. A compact row opens or closes every folder it shows, so the tree
   * stays as it was when compact folders are turned off. */
  private toggle(row: Row): void {
    const entry = row.entry;
    if (this.expanded.has(entry.path)) for (const s of row.segments) this.expanded.delete(s.path);
    else {
      for (const s of row.segments) this.expanded.add(s.path);
      if (!this.listings.has(entry.path)) this.load(entry.path);
    }
    this.render();
  }

  private activate(row: Row): void {
    this.selected = row.entry.path;
    if (row.entry.kind === 'dir') this.toggle(row);
    else {
      this.openFile(row.entry.path);
      this.render();
    }
  }

  /** The menu for `entry`, on the row that opens `rowPath` (a compact row's names have one each). */
  private contextMenu(e: MouseEvent, entry: Entry, rowPath = entry.path): void {
    e.preventDefault();
    e.stopPropagation();
    this.selected = rowPath;
    this.render();
    const spot = { path: entry.path };
    const editors: MenuItem[] = this.editors.items(spot);
    // With no editor found, the one item explains why when it's used.
    if (editors.length === 0) editors.push({ label: this.editors.label(), run: () => this.editors.open(spot) });
    const copy = (text: string) => navigator.clipboard.writeText(text).catch((err) => this.onError(String(err.message ?? err)));
    const history = entry.kind === 'file' || entry.kind === 'dir' ? this.historyOf(entry.path, entry.kind === 'dir') : null;
    showMenu({ x: e.clientX, y: e.clientY }, [
      ...editors,
      'separator',
      ...(history ? [{ label: 'Show history', run: history }, 'separator' as const] : []),
      { label: 'Copy path', run: () => copy(entry.path) },
      { label: 'Copy relative path', run: () => copy(this.relative(entry.path)) },
    ]);
  }

  /** ↑ ↓ move, → opens a folder, ← closes it (or goes to its parent), Enter opens. */
  key(e: KeyboardEvent): boolean {
    const i = this.rows.findIndex((r) => r.entry.path === this.selected);
    const row = this.rows[i];
    const go = (j: number) => {
      const r = this.rows[Math.max(0, Math.min(this.rows.length - 1, j))];
      if (!r) return;
      this.selected = r.entry.path;
      if (r.entry.kind !== 'dir') this.openFile(r.entry.path);
      this.render();
      this.el.querySelector('.tree-row.selected')?.scrollIntoView({ block: 'nearest' });
    };
    switch (e.key) {
      case 'ArrowDown': go(i + 1); return true;
      case 'ArrowUp': go(i - 1); return true;
      case 'ArrowRight':
        if (row?.entry.kind === 'dir' && !this.expanded.has(row.entry.path)) this.toggle(row);
        return true;
      case 'ArrowLeft':
        if (row?.entry.kind === 'dir' && this.expanded.has(row.entry.path)) this.toggle(row);
        else if (row) go(this.rows.findLastIndex((r, j) => j < i && r.depth < row.depth));
        return true;
      case 'Enter':
        if (row) this.activate(row);
        return true;
    }
    return false;
  }

  render(): void {
    // Only a tree on screen is worth drawing (status updates arrive all the time).
    if (!this.el.isConnected) return;
    this.decorate();
    this.rows = [];
    const out: HTMLElement[] = [];
    const walk = (dir: string, depth: number) => {
      const listing = this.listings.get(dir);
      if (!listing) {
        // An open folder not listed yet: one a compact row opened, shown on its own row now that
        // its chain split or compact folders were turned off.
        this.load(dir);
        out.push(h('div', { class: 'tree-row dim', style: `padding-left:${12 + depth * 12}px` }, 'Loading…'));
        return;
      }
      for (const head of listing.entries) {
        // A chain's folders share the head's kind, dimming and (not being a) repo, apart from the
        // head's own repo icon.
        const segments = [head, ...(head.chain ?? []).map((c): Entry => ({ ...c, kind: 'dir', ignored: head.ignored, repo: false }))];
        const entry = segments[segments.length - 1];
        const row: Row = { entry, depth, segments };
        this.rows.push(row);
        const isDir = entry.kind === 'dir';
        const open = isDir && this.expanded.has(entry.path);
        const letter = this.letters.get(entry.path);
        const diff = letter && !isDir ? this.diffOf(entry.path) : null;
        out.push(h('div', {
          // A nested repo the base repo ignores is still a repo of its own: not dimmed.
          class: `tree-row ${entry.ignored && !head.repo ? 'ignored' : ''} ${letter ? `st-${letter}` : ''} ${this.dirty.has(entry.path) ? 'dirty' : ''} ${entry.path === this.selected ? 'selected' : ''}`,
          style: `padding-left:${8 + depth * 12}px`,
          // A repository's own folder icon marks it; the tooltip says so in words.
          'data-tip': head.repo ? `${head.path}\nRepository` : entry.path,
          onclick: () => this.activate(row),
          ondblclick: () => { if (entry.kind !== 'dir') this.openFile(entry.path, true); },
          oncontextmenu: (e: MouseEvent) => this.contextMenu(e, entry),
        },
        h('span', { class: 'twist' }, isDir ? chevron(open) : null),
        isDir ? folderIcon(open, !!head.repo) : fileIcon(entry.name),
        segments.length === 1 ? h('span', { class: 'fname' }, entry.name) : h('span', { class: 'fname compact' },
          ...segments.flatMap((s, i) => [
            i ? h('span', { class: 'compact-sep' }, '/') : null,
            h('span', {
              class: 'compact-seg',
              'data-tip': i === 0 && head.repo ? `${s.path}\nRepository` : s.path,
              oncontextmenu: (e: MouseEvent) => this.contextMenu(e, s, entry.path),
            }, s.name),
          ])),
        entry.kind === 'symlink' ? h('span', { class: 'dim' }, ' ↗') : null,
        // Pinned to the row's right edge, over the end of a long name, so they're in reach however
        // deep or long the entry is.
        h('span', { class: 'row-end' },
          diff ? iconButton('diff', 'Show diff', diff, { class: 'hover' }) : null,
          isDir ? null : iconButton('file', 'Open file', () => this.activate(row), { class: 'hover' }),
          iconButton('editor', this.editors.label(), () => this.editors.open({ path: entry.path }), { class: 'hover' }),
          letter ? h('span', { class: 'letter' }, letter) : this.dirty.has(entry.path) ? h('span', { class: 'dirty-dot', 'aria-label': 'Holds changes' }) : null)));
        if (open) walk(entry.path, depth + 1);
      }
      if (listing.omitted) {
        out.push(h('div', { class: 'tree-row dim', style: `padding-left:${20 + depth * 12}px` },
          `${listing.omitted.toLocaleString()} more not listed`));
      }
    };
    if (this.base) walk(this.base, 0);
    this.el.replaceChildren(...out);
  }
}
