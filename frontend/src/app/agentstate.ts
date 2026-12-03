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

// What an agent's terminal title says about its state. Some agents title their terminal with a
// spinner while they work and change it when they stop; that is a better signal than output
// alone, which a blinking prompt or a redraw keeps alive. Recorded on 2026-10-06 (docs/terminals.md):
//
//   Claude Code  "◐ Fix the tests" while working, "✳ Fix the tests" otherwise
//   Codex        "⠦ Fix tests | repo" while working, "[ ! ] Action Required | Fix tests | repo"
//                (blinking with "[ . ]") while it waits for approval, "Fix tests | repo" when idle
//   Antigravity  reports its state over OSC 7501 (below), not its title
//   OpenCode, Pi a fixed title: nothing to read

/** What a title says: working, waiting for the user, or neither (no spinner). */
export type TitleState = 'working' | 'waiting' | 'idle';

// Braille spinner frames (Codex and many CLIs) and the quarter circles Claude Code uses.
const SPINNER = /^[⠀-⣿◐◓◑◒]\s/;
const WAITING = /^\[ [.!] \] Action Required\b/;
// Markers that only say "not working": Claude Code's star.
const IDLE_MARK = /^✳\s/;

export function readTitle(title: string): TitleState {
  if (WAITING.test(title)) return 'waiting';
  if (SPINNER.test(title)) return 'working';
  return 'idle';
}

/** Whether a title is one of the state-bearing kinds, so its absence of a spinner means "stopped". */
export function titleHasState(title: string): boolean {
  return WAITING.test(title) || SPINNER.test(title) || IDLE_MARK.test(title);
}

/** The title without its state markers: what the agent is on, for showing next to its name. */
export function titleTopic(title: string): string {
  let t = title.replace(WAITING, '').replace(/^\s*\|\s*/, '');
  // Codex can stack two spinner frames ("⠏ ⠏ | repo").
  while (SPINNER.test(t) || IDLE_MARK.test(t)) t = t.replace(SPINNER, '').replace(IDLE_MARK, '').replace(/^\s*\|\s*/, '');
  return t.trim();
}

// Desktop notifications an agent sends through the terminal: OSC 9 (iTerm2's), OSC 777 (rxvt's
// `notify`) and OSC 99 (kitty's, which OpenCode asks about before using). Gako doesn't raise system
// notifications; a notification marks the agent as wanting the user, with its text.

/** What to do with an OSC sequence: reply to the program, or show a notice. */
export type OscAction = { reply: string } | { notice: string } | null;

/** Reassembles notifications sent in parts (kitty's `d=0`), per terminal. */
export class Notifications {
  private pending = new Map<string, string[]>();

  handle(code: number, data: string): OscAction {
    if (code === 9) {
      // `9;4;…` is ConEmu's progress report, not a notification.
      return /^4;/.test(data) || !data.trim() ? null : { notice: data.trim() };
    }
    if (code === 777) {
      const [kind, title = '', body = ''] = data.split(';');
      return kind === 'notify' ? { notice: [title, body].filter(Boolean).join(': ') } : null;
    }
    if (code !== 99) return null;
    const semi = data.indexOf(';');
    if (semi < 0) return null;
    const meta = new Map(data.slice(0, semi).split(':').filter(Boolean).map((kv) => {
      const i = kv.indexOf('=');
      return [kv.slice(0, i), kv.slice(i + 1)] as [string, string];
    }));
    const id = meta.get('i') ?? '';
    const part = meta.get('p') ?? 'title';
    if (part === '?') {
      // What Gako takes: a title and a body, whether or not the window has focus.
      return { reply: `\x1b]99;i=${id}:p=?;p=title,body:o=always,unfocused:u=0,1,2\x1b\\` };
    }
    let payload = data.slice(semi + 1);
    if (meta.get('e') === '1') payload = decodeBase64(payload);
    if (part !== 'title' && part !== 'body') return null;
    const parts = this.pending.get(id) ?? [];
    if (payload) parts.push(payload);
    if (meta.get('d') === '0') {
      this.pending.set(id, parts);
      return null;
    }
    this.pending.delete(id);
    return parts.length ? { notice: parts.join(': ') } : null;
  }
}

function decodeBase64(value: string): string {
  try {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 ? '='.repeat(4 - (normalized.length % 4)) : '';
    return new TextDecoder().decode(Uint8Array.from(atob(normalized + pad), (c) => c.charCodeAt(0)));
  } catch {
    return '';
  }
}

// Program Status Protocol (OSC 7501): a program queries support with `7501;?` and reports its
// state (`idle`, `working`, `done`, `blocked`, `error`, or `clear`) with optional `kind`, `id` and
// base64-encoded `msg`. Antigravity (`agy`) uses this natively.

export type ProgramState = 'idle' | 'working' | 'done' | 'blocked' | 'error';

export interface ProgramStatusState {
  state: ProgramState;
  kind: string;
  message: string;
  at: number;
}

export type StatusAction = { reply: string } | { status: ProgramStatusState | null } | null;

const PROGRAM_PRIORITY: Record<ProgramState, number> = {
  idle: 0,
  done: 1,
  working: 2,
  error: 3,
  blocked: 4,
};

/** Tracks a terminal's OSC 7501 status records (including keyed sub-tasks) and reports the most
 * urgent active state. */
export class ProgramStatus {
  private records = new Map<string, ProgramStatusState>();

  handle(data: string, now = performance.now()): StatusAction {
    if (data === '?') {
      return { reply: '\x1b]7501;?:states=idle,working,done,blocked,error:kinds=permission,question,auth\x1b\\' };
    }
    const fields = new Map<string, string>();
    for (const part of data.split(':')) {
      const i = part.indexOf('=');
      if (i > 0) fields.set(part.slice(0, i), part.slice(i + 1));
    }
    const state = fields.get('state');
    const id = fields.get('id') ?? '';
    if (state === 'clear') {
      if (!id) this.records.clear();
      else {
        const prefix = `${id}/`;
        for (const key of this.records.keys()) {
          if (key === id || key.startsWith(prefix)) this.records.delete(key);
        }
      }
      return { status: this.current() };
    }
    if (!state || !(state in PROGRAM_PRIORITY)) return null;
    const rawMsg = fields.get('msg');
    const message = rawMsg
      ? decodeBase64(rawMsg).replace(/[\x00-\x1f\x7f]/g, ' ').trim()
      : '';
    this.records.set(id, {
      state: state as ProgramState,
      kind: fields.get('kind') ?? '',
      message,
      at: now,
    });
    return { status: this.current() };
  }

  private current(): ProgramStatusState | null {
    let best: ProgramStatusState | null = null;
    for (const rec of this.records.values()) {
      if (!best) {
        best = rec;
        continue;
      }
      const p = PROGRAM_PRIORITY[rec.state] - PROGRAM_PRIORITY[best.state];
      if (p > 0 || (p === 0 && rec.at >= best.at)) best = rec;
    }
    return best;
  }
}
