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

// What the settings screen shows: every setting, in the sections and words of docs/settings.md,
// and how each is edited. A test checks this list against the core's settings and the docs.

import type { Settings } from './model';

/** When a change takes effect, if not at once. */
export type Applies = 'reopen' | 'new terminals' | 'next start';

export type FieldKind =
  | { type: 'number'; min?: number; step?: number }
  | { type: 'bool' }
  | { type: 'text' }
  | { type: 'choice'; options: [string, string][] }
  /** A list of strings, one per line. */
  | { type: 'lines' }
  /** A folder, or none. */
  | { type: 'folder' }
  | { type: 'agents' }
  | { type: 'editor' };

export type Field = FieldKind & {
  key: keyof Settings;
  title: string;
  help: string;
  applies?: Applies;
};

export interface Section {
  title: string;
  fields: Field[];
}

export const SECTIONS: Section[] = [
  {
    title: 'Repositories',
    fields: [
      { key: 'base', title: 'Base folder', type: 'folder', applies: 'next start',
        help: 'The folder to open when none is given on the command line and none was open before.' },
      { key: 'scanDepth', title: 'Scan depth', type: 'number', min: 0, applies: 'reopen',
        help: 'How many folder levels below the base folder to look for repositories.' },
      { key: 'scanIgnore', title: 'Folders never looked into', type: 'lines', applies: 'reopen',
        help: 'Folder names, one per line.' },
      { key: 'extraFolders', title: 'Extra folders', type: 'lines', applies: 'reopen',
        help: 'More folders to look for repositories in, to the same depth; one per line.' },
      { key: 'maxGitProcesses', title: 'Status scans at once', type: 'number', min: 1, applies: 'reopen',
        help: 'How many background status scans may run at once. What you ask for has its own pool of 2 to 4.' },
      { key: 'debounceMs', title: 'Quiet time before a refresh', type: 'number', min: 0, applies: 'reopen',
        help: "How long a repository must be quiet after a change before its status is refreshed, in milliseconds." },
      { key: 'untrackedLimit', title: 'Untracked files listed', type: 'number', min: 0, applies: 'reopen',
        help: 'Untracked files listed per repository; the rest are counted.' },
      { key: 'gitTimeoutSecs', title: 'Git timeout', type: 'number', min: 1, applies: 'reopen',
        help: 'Seconds before a git command is given up on.' },
      { key: 'outsideWorktrees', title: 'Worktrees outside the folders', type: 'bool', applies: 'reopen',
        help: 'List the worktrees of the repositories found wherever they are, such as the ones agent tools make in folders of their own, under their main repository.' },
      { key: 'worktreeLimit', title: 'Worktrees listed per repository', type: 'number', min: 0, applies: 'reopen',
        help: 'The most worktrees outside the folders listed for one repository, the most recently used first.' },
      { key: 'searchOutsideWorktrees', title: 'Search worktrees outside the folders', type: 'bool', applies: 'reopen',
        help: 'Include the worktrees outside the folders in search, go-to-file and the symbol index. Off, a worktree is searched only when chosen as the repository to search.' },
      { key: 'cleanWorktrees', title: 'Clean worktrees', type: 'bool',
        help: 'List worktrees with no changes and nothing to pull or push. Off, only the ones with something to show are listed.' },
    ],
  },
  {
    title: 'Agents and terminals',
    fields: [
      { key: 'agents', title: 'Agents', type: 'agents',
        help: 'The programs offered when you start a terminal, besides your shell. Each is offered only if its program is found.' },
      { key: 'agentHooks', title: 'Agent hooks', type: 'bool',
        help: "Start Claude Code with Gako's hook, so the agent bar can tell when it's waiting for approval." },
      { key: 'agentResume', title: 'Resume agents', type: 'bool',
        help: 'Reopen each agent on its conversation when Gako reopens its terminal, and when you restart it.' },
      { key: 'terminalScrollback', title: 'Scrollback', type: 'number', min: 0, applies: 'new terminals',
        help: "Rows kept per terminal. Each row costs memory at the terminal's full width." },
      { key: 'terminalRenderer', title: 'Renderer', type: 'choice', applies: 'new terminals',
        options: [['webgl', 'WebGL'], ['dom', 'DOM: slower, uses less memory']],
        help: 'How terminals are drawn.' },
      { key: 'terminalFontSize', title: 'Font size', type: 'number', min: 1, step: 0.5,
        help: 'In pixels.' },
      { key: 'terminalFontFamily', title: 'Font', type: 'text',
        help: 'A CSS font list: the first one installed is used.' },
      { key: 'terminalFontLigatures', title: 'Font ligatures', type: 'bool',
        help: "Draw the font's ligatures, such as => and != as one sign, if it has any." },
      { key: 'terminalMaxCombining', title: 'Combining marks per character', type: 'number', min: 0, applies: 'new terminals',
        help: 'A longer run is dropped whole. 0 turns the limit off.' },
      { key: 'terminalCopyOnSelect', title: 'Copy on select', type: 'bool',
        help: "Copy text to the clipboard as soon as it's selected with the mouse." },
    ],
  },
  {
    title: 'Files and diffs',
    fields: [
      { key: 'fileFontSize', title: 'Font size', type: 'number', min: 1, step: 0.5,
        help: 'In pixels.' },
      { key: 'fileFontFamily', title: 'Font', type: 'text',
        help: 'A CSS font list: the first one installed is used.' },
      { key: 'fileFontLigatures', title: 'Font ligatures', type: 'bool',
        help: "Draw the font's ligatures, such as => and != as one sign, if it has any." },
      { key: 'blame', title: 'Blame', type: 'bool',
        help: 'Show in the status bar who last changed the line under the cursor, and when.' },
      { key: 'compactFolders', title: 'Compact folders', type: 'bool',
        help: 'In the Files view, show a folder that holds only one folder on one row with it, as a / b / c.' },
    ],
  },
  {
    title: 'Dates and times',
    fields: [
      { key: 'dateFormat', title: 'Dates', type: 'choice',
        options: [['system', "Your system's format"], ['iso', '2026-11-07'], ['day-month-year', '07/11/2026'], ['month-day-year', '11/07/2026']],
        help: "How dates are written, in the history and the blame. Your system's format follows your region." },
      { key: 'timeFormat', title: 'Times', type: 'choice',
        options: [['system', "Your system's format"], ['24-hour', '14:05'], ['12-hour', '2:05 PM']],
        help: 'How times are written.' },
    ],
  },
  {
    title: 'Editor',
    fields: [
      { key: 'editor', title: 'Open in', type: 'editor',
        help: 'The editor "Open in editor" uses. Saving it here replaces one picked from the Files view.' },
    ],
  },
  {
    title: 'Updates',
    fields: [
      { key: 'updates', title: 'New releases', type: 'choice',
        options: [['notify', 'Say when one is out'], ['off', "Don't check"]],
        help: "Ask GitHub every few hours for Gako's latest release, and say in the status bar when it's newer. Nothing is downloaded." },
    ],
  },
];

/** Splits a command line into the program and its arguments: spaces separate them, and quotes
 * ("…" or '…') keep spaces in one. */
export function splitCommand(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: string | null = null;
  let started = false;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) out.push(cur);
      cur = '';
      started = false;
    } else {
      cur += ch;
      started = true;
    }
  }
  if (started) out.push(cur);
  return out;
}

/** The command line `splitCommand` reads back as `parts`. */
export function joinCommand(parts: string[]): string {
  return parts.map((p) => (p === '' || /[\s"']/.test(p) ? (p.includes('"') ? `'${p}'` : `"${p}"`) : p)).join(' ');
}
