# Terminals and agents

Gako runs agents in real terminals and leaves their interfaces alone. What it adds is supervision:
which agents are working, which have finished, and which are waiting for you.

## Starting a terminal

The **+** button in the agent bar picks a program and a folder:

- **The program:** your shell, or one of the agents in the `agents` setting. By default those are
  Antigravity (`agy`), Claude Code (`claude`), Codex (`codex`), OpenCode (`opencode`) and Pi (`pi`),
  each offered only if it's found on the `PATH`. Any program with a command line can be added; see
  [settings.md](settings.md).
- **The folder:** the base folder or one of its repositories. The base folder comes first and is
  chosen by default; the repositories follow, indented beneath it with a ↳ mark, so one named like
  the base folder can't be mistaken for it. **Other folder…** at the end picks any folder with the
  system's folder picker, for a tool or a side task that lives elsewhere. The last five folders
  picked so are listed above it, to pick again in one click; the × beside one removes it from the
  list.

A terminal runs its program in a pseudo-terminal (ConPTY on Windows), with your login shell's
environment on macOS and Linux (see [architecture.md](architecture.md#platform-specifics)). The
plain shell is your login shell, or PowerShell on Windows.

## The agent bar

The bar on the right lists every terminal: its name, its folder, its state, and what the agent says
it's working on. A repository is named under the base folder (`projectX/A`), here and when closing
or quitting asks first, so one named like the base folder can't be mistaken for it. Picking one
shows its terminal:

- **Single pane:** the terminal takes the main area in turn with the files and diffs.
- **Dual pane:** the terminal gets a pane of its own beside the documents, sized by dragging the
  separator.

The switch at the right of the tab bar picks between them, and Gako remembers the choice and the
size. Dragging an entry moves it up or down the bar, and Escape during the drag puts it back. A
middle click or the × closes an entry, asking first if its program is still running. ⌘W closes the
tab in front. Off macOS, Ctrl+W does too, except inside a terminal, where it stays with the shell
(delete a word); there Ctrl+Shift+W or Ctrl+F4 closes it, as in Windows Terminal and GNOME
Terminal. A terminal can't tell Ctrl+Shift+W from Ctrl+W, so no program loses a key to it.
Ctrl+Tab steps through terminals when one is in front.

### Groups

Terminals working on the same thing (a coder, a reviewer and a shell, say) can be grouped. Right-click
an entry and pick another under **Group with** to make a group of the two, named **Group 1** (the
lowest number free), or an existing group to join it. A grouped entry's menu has **Move to** (another
group) and **Remove from group**. A group is framed in the bar under a header with its name and how
many terminals it holds:

- dragging the header moves the whole group up or down the bar, among the other groups and entries;
  its entries are dragged within it;
- a click on the header folds it, leaving the header with a dot per terminal showing its state (and the blue
  mark if one finished unseen); a terminal picked from a folded group, with Ctrl+Tab say, unfolds it;
- double-clicking the header, or **Rename** in its context menu, edits the name: Enter or clicking
  away keeps it, Escape doesn't. The menu also has **Ungroup** and **Close all** (asking first if
  any is still running).

A group left with a single terminal (the others closed or removed) is no more. Only terminals in
the same list can be grouped: any of the base folder's (its repositories included), and under
**Other folders** those that come back up together, from the same earlier base folder or in the same
folder. So a group moves to **Other folders** as a whole when another base folder is opened, and
back. Groups are kept with the session, names and folds included. With the bar collapsed, a frame
sets each group apart.

### Other folders

Terminals running outside the base folder and its repositories (`extraFolders` included) are
listed apart, at the bottom of the bar under **Other folders**: those started in a folder picked
with **Other folder…**, and those left running from a base folder opened before. Each names its folder beside the program (the tooltip has its full
path), and the header folds the list away. Which list a terminal is in follows from its folder, so
opening the earlier base folder again brings its terminals back up. Entries are dragged within
their own list. With the bar collapsed, a line sets them apart.

### States

| State | Meaning |
|---|---|
| Working | The agent says it's working, or the program wrote output in the last two seconds |
| Quiet | Nothing is happening |
| Waiting for you (yellow) | The agent asked for approval or sent a notification |
| Exited, failed | The program ended; failed shows its exit code |

A terminal that **finishes a stretch of work while you aren't looking at it** is marked, bold with
a blue dot, until you look. A stretch of work is output that went on for at least 1.5 seconds after
your last keystroke and then stopped, so the echo of your own typing doesn't count.

### How Gako knows

Output alone is a poor signal: a blinking cursor or a redraw looks like work, and an agent waiting
for approval looks like one that's finished. So Gako reads what the agents themselves send:

- **Program status (OSC 7501).** A program that speaks the Program Status Protocol (whose support
  query `7501;?` Gako answers) tells the terminal directly whether it's working, waiting for you
  (blocked on a permission, question or sign-in, or stopped with an error, with its message), done
  or idle. When a program sends OSC 7501, that decides its state instead of titles or output.
  Antigravity uses this natively on macOS, Windows and Linux, with no hooks needed.
- **Titles.** Several agents set the terminal's title to show their state. Once a program's title
  shows one of these markers, the title decides its state instead of its output:

  | Agent | Working | Waiting for you | Otherwise |
  |---|---|---|---|
  | Claude Code | `◐ topic` (a turning circle) | the same as finished | `✳ topic` |
  | Codex | `⠦ topic` (a braille spinner) | `[ ! ] Action Required \| topic`, blinking | `topic` |
  | OpenCode, Pi | a fixed title: nothing to read | | |

- **Notifications.** A desktop notification sent through the terminal (OSC 9, OSC 777, or kitty's
  OSC 99, whose support query Gako answers) marks the agent as waiting for you and shows its text.
  Gako doesn't raise system notifications of its own.
- **Claude Code's approvals.** Claude Code shows the same title whether it has finished or is
  waiting for approval, but it runs a Notification hook for the second. Gako starts `claude` with
  one more hook, passed with `--settings` (which Claude Code adds to your own settings rather than
  replacing them). The hook runs `gako-core notify`, which writes an OSC 9 notification to the
  agent's terminal, named in `GAKO_TTY`: Claude Code runs hooks without a terminal of their own.
  The `agentHooks` setting turns this off. It works on macOS and Linux; on Windows, Claude Code's
  approvals aren't told apart from a finished turn yet.

OpenCode and Pi send nothing beyond output, so for them Gako has only output and its timing to go
on.

To see what an agent sends, start Gako with `GAKO_RECORD_DIR` set: every terminal's output and
input are recorded there, one JSON line per read, and `bench/measure/agent_signals.py` lists the
titles, notifications, bells and bursts of output in a recording.

## Closing, quitting and reopening

- **Closing a terminal** whose program is still running asks first. A terminal whose program has
  exited stays open, with its output, until you close it, and its agent can be restarted in place,
  on the same conversation (see [Resuming agents](#resuming-agents)).
- **Ending a program** works as a terminal closing does: the program gets SIGHUP. Some programs
  ignore it, Claude Code among them, or leave children behind, so on macOS and Linux the program's
  whole process group then gets SIGTERM and, if that doesn't end it, SIGKILL. On Windows the program
  is ended, but programs it started may outlive it.
- **Quitting Gako** with agents running asks first, and names them. Return quits and Esc cancels,
  as when closing a terminal.
- **Reopening:** Gako remembers, per base folder, the terminals that were open and reopens them:
  the same program in the same folder, and each agent on its conversation (see below). Opening
  another base folder saves the one open first, so its terminals come back with it and
  not with the next one. Terminals in folders picked with **Other folder…** belong to no base
  folder: they're remembered apart and reopened at launch whatever base folder is open.

### Resuming agents

Gako starts each agent on a conversation (a session) it can find again, and resumes it when it
reopens the agent's terminal: when a base folder's session comes back, at launch for those in
**Other folders**, and when you restart an agent that exited. A shell has nothing to resume, and
comes back as a new one in its folder.

| Agent | Starts with | Resumes with |
|---|---|---|
| Antigravity | (Antigravity picks the ID) | `--conversation <id>` |
| Claude Code | `--session-id <id>` | `--resume <id>` |
| Codex | (Codex picks the ID) | `codex resume <id>` |
| OpenCode | `--session ses_<id>` | the same |
| Pi | `--session-id <id>` | the same |

Gako picks the ID, a UUID, and keeps it with the terminal. Codex and Antigravity pick their own, so
Gako learns them: it starts Codex with a `notify` program of its own (`-c notify=…`), which Codex
runs after every turn with the conversation's ID, and which runs your own `notify` program from
Codex's `config.toml` in turn, if you have one; and it starts Antigravity with a `title` command of
its own for that session (`--settings`), which Antigravity runs whenever its session or state
changes, and which runs your own `title` command from `~/.gemini/antigravity-cli/settings.json` in
turn (or prints the conversation's title if you have none). Switching conversation inside the agent
(Antigravity's `/resume` or `/new`, Claude Code's `/resume` or `/clear`, Pi's `/resume`, `/new`,
`/fork` or `/clone`, or Codex's own) is followed too: Claude Code runs a SessionStart hook of Gako's
whenever its conversation starts or changes, Codex says which after every turn, and Antigravity
reports it through its `title` command. Pi has no hooks, only extensions, so Gako starts it with a
small one of its own for that run (`-e`), which it keeps in your cache folder and doesn't install:
it says which conversation Pi is on whenever it changes. A Pi conversation from another folder
isn't followed, as Pi can't resume it by its ID in the terminal's folder; the terminal comes back
on the one it was on before. OpenCode isn't followed: switching conversation inside it is lost,
and it comes back on the one Gako started it on. On Windows, Gako can't learn the ID from
Antigravity, Claude Code or Codex yet (the same limitation as [Claude Code's hook](#how-gako-knows)),
so an Antigravity or Codex agent there comes back as a new conversation, and Claude Code on the one
Gako started it on.

There's something to resume once you've typed in the agent's terminal; one you never typed in comes
back on a new conversation. An agent that fails (ends with an error) within ten seconds of
resuming, before you type, couldn't resume (the conversation was never saved, or it's gone): Gako
starts it again on a new conversation and says so.

An agent is recognised by its program, so your own variants (`["claude", "--verbose"]`) resume too,
unless the command already picks a session itself (`--continue`, `--resume`…). Another agent can
say how it resumes, in the `agents` setting, and `agentResume` turns resuming off; see
[settings.md](settings.md#agents-and-terminals).

## When the connection to the core is lost

Closing the lid or letting the screen sleep makes macOS close the connection between the window and
the core. Terminals keep their programs: Gako shows a message, connects again within a couple of
seconds of waking, and each terminal carries on where it was, with the output it missed. A program
that writes a lot while the Mac sleeps waits, as in any terminal the window can't keep up with. The
folder is opened again too, so statuses are current. Details:
[architecture.md](architecture.md#losing-the-connection).

## Output

- **Scrollback** is 10,000 rows per terminal by default (`terminalScrollback`).
  Scrollback is a terminal's main memory cost, roughly rows × columns × bytes per cell, so the
  default is a memory decision as much as a convenience.
- **Rendering** uses xterm.js's WebGL renderer, or the DOM renderer (`terminalRenderer`). A hidden
  terminal releases its WebGL context and gets it back when shown, so many terminals don't run into
  the browser's limit on live WebGL contexts.
- **Links** in output open in your browser.
- **Copying and pasting** is described [below](#copy-and-paste).
- **Nothing is lost or reordered** between the program and the screen, however fast it writes: the
  pipeline uses backpressure, described in [architecture.md](architecture.md#terminal-flow-control).

### Copy and paste

Dragging selects text, double-clicking a word and triple-clicking a line. Then:

| | macOS | Windows | Linux |
|---|---|---|---|
| Copy | ⌘C | Ctrl+Shift+C, Ctrl+Insert, or Ctrl+C while text is selected | Ctrl+Shift+C, Ctrl+Insert |
| Paste | ⌘V | Ctrl+Shift+V, Shift+Insert | Ctrl+Shift+V, Shift+Insert |

⌘ shortcuts on macOS (⌘C, ⌘V and the like) are the app's, in every terminal: they're never sent
to the program, even to one that asks for the kitty keyboard protocol. Ctrl+V stays with the
program everywhere: shells and agents use it themselves, Claude Code and Codex to paste images
among them (⌘V pastes text only). On Windows, Ctrl+C copies only while text is selected, and clears the selection,
so pressing it again interrupts, as in Windows Terminal. A right click opens a menu with Copy, Paste
and Select all, and `terminalCopyOnSelect` copies text as soon as the mouse button is up.

A program that takes the mouse, as fullscreen agents do, gets drags and right clicks itself: what it
does with them is up to the program. Holding Shift (Option on macOS) selects text and opens the menu
anyway. Pi's
fullscreen mode on Windows doesn't get the mouse ([its issue
#9656](https://github.com/earendil-works/pi/issues/9656)): its drags select in the terminal, so copy
them with the keys above.

Programs can't use the clipboard through the terminal: OSC 52 isn't supported yet.

### Long runs of combining marks

One kind of output needs a limit: long runs of combining marks stacked on one character ("zalgo"
text, or a binary file dumped by mistake). They cost memory twice. xterm.js keeps a character's
marks as a growing string on its cell, and the WebGL renderer caches every distinct stack of marks
as a glyph, held by Chromium's GPU process.

Measured by dumping 250 MB of random combining runs mixed with emoji sequences into one terminal:

| Rule | Time | Peak memory | GPU process |
|---|---|---|---|
| No limit | 19.5 s | 1.3 GB | 0.6 GB |
| Runs cut to 8 marks | 7.2 s | 6.2 GB, 8 GB afterwards | 7.8 GB |
| Runs cut to 8, glyph atlas cleared at 256 MB | 10.9 s | 12.8 GB | 12.5 GB |
| Runs cut to 8, DOM renderer | 165 s | 0.6 GB | 0.2 GB |
| At most 1 mark kept | 4.4 s | 0.5 GB | 0.1 GB |
| **Runs over 4 dropped whole** | **4.7 s** | **0.45 GB, flat** | **0.1 GB** |

Cutting runs short made it worse: small random stacks are cacheable, and nearly every one is new,
so the cache grows without end, and clearing it doesn't give the memory back. What bounds it is
limiting the variety, not the length. Real writing stays within 4 marks per character (Vietnamese,
Thai, Hebrew with points, Indic scripts), so a run of more than 4 is dropped whole and the character
it sat on is kept. `terminalMaxCombining` changes the limit; 0 turns it off.

Emoji sequences (families joined with zero-width joiners, flags, skin tones) don't need the limit:
they cost little, and they're kept as they are.

### Ligatures

Off by default; `terminalFontLigatures` turns them on. A terminal draws each character in its own
cell, so the browser can't join `=>` or `!=` into one sign on its own: xterm.js's ligatures addon
reads the font's file, finds its ligatures, and tells the renderer which characters to draw
together. Both renderers support it.

- **The font's file** comes from the browser's local font access, the first family in
  `terminalFontFamily` that's installed. Electron allows it because Gako has no permission handler;
  if one is added, it has to allow `local-fonts`. In a plain browser (development), the browser asks.
  When the font can't be read, a fixed set of common ligatures is used instead.
- **Fonts without ligatures** (Menlo, Consolas, DejaVu Sans Mono) draw the same with the setting on.
- **Memory:** each terminal parses the font itself and keeps a cache of up to about 650 KB.
- **Cost:** every row drawn is searched for ligatures. It hasn't been measured; the harness can
  turn ligatures on with `GAKO_FONT_LIGATURES=1` and `GAKO_FONT_FAMILY` (see
  [bench/README.md](../bench/README.md#5-terminals-and-the-viewer)).
