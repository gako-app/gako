# Settings

Gako's settings are a JSON file. You can edit it on the settings screen (⌘, on macOS, Ctrl+,
elsewhere, or the gear at the right of the status bar) or in any editor; it's created the first time
something is changed:

| Platform | File |
|---|---|
| macOS | `~/Library/Application Support/Gako/settings.json` |
| Windows | `%APPDATA%\Gako\settings.json` |
| Linux | `~/.config/gako/settings.json` |

The settings screen and the About window show the path for your system.

The settings screen saves each change as it's made. It writes only what differs from the defaults:
setting a value back to its default, or **Reset**, takes it out of the file, so a later change of
default still reaches you. Keys it doesn't know are kept, in the file's order. The file is
rewritten with two-space indentation, replaced in one step, and written through a symbolic link if
it's one (a settings file kept with your dotfiles stays where it is). A setting the file sets has a
bar at its left on the screen.

Every key is optional; a key you leave out keeps its default.

Gako watches the file, so a change applies as soon as you save it:

- **At once:** the fonts, in the files, diffs and terminals already open; `terminalCopyOnSelect`; the agents offered for
  new terminals; the editor; `agentHooks`, for agents started from then on; `updates`; `blame`;
  `cleanWorktrees`; `compactFolders`; `dateFormat` and `timeFormat`, in what's drawn from then on (a commit already shown in the
  history keeps its date as it was written until it's shown again).
- **By opening the folder again**, which Gako does for you, keeping what's open: the repository
  settings (`scanDepth`, `scanIgnore`, `extraFolders`, `maxGitProcesses`, `debounceMs`,
  `untrackedLimit`, `gitTimeoutSecs`, `outsideWorktrees`, `worktreeLimit`, `searchOutsideWorktrees`).
- **In terminals opened from then on:** `terminalScrollback`, `terminalRenderer` and
  `terminalMaxCombining`.
- **The next time Gako starts:** `base`.

If the file can't be read (it isn't valid JSON, or a value has the wrong type), Gako keeps the
last settings that worked and says so in the status bar, naming the file, the line and the column,
until the file is fixed. Opening a folder with the file in that state fails with the same message,
and the settings screen saves nothing until it's fixed.

These are your settings for every folder. A folder Gako opens can't change them: there are no
per-folder settings files.

## Example

```json
{
  "scanDepth": 3,
  "scanIgnore": ["node_modules", "vendor"],
  "agents": [
    { "name": "Claude Code", "command": ["claude"] },
    { "name": "Codex", "command": ["codex"] },
    { "name": "Aider", "command": ["aider"] }
  ],
  "editor": "zed",
  "terminalFontSize": 13
}
```

## Repositories

| Key | Default | What it does |
|---|---|---|
| `base` | none | The folder to open when none is given on the command line and none was open before. |
| `scanDepth` | `2` | How many folder levels below the base folder to look for repositories. |
| `scanIgnore` | `["node_modules"]` | Folder names never looked into. |
| `extraFolders` | `[]` | More folders to look for repositories in, to the same depth. |
| `maxGitProcesses` | `4` | How many background status scans may run at once. What you ask for (a file at a commit, the log, a branch switch) has a pool of its own, so 2 to 4 more `git` processes can run besides these. |
| `debounceMs` | `150` | How long a repository must be quiet after a change before its status is refreshed, in milliseconds. |
| `untrackedLimit` | `2000` | Untracked files listed per repository; the rest are counted. |
| `gitTimeoutSecs` | `30` | Seconds before a `git` command is given up on. |
| `outsideWorktrees` | `true` | List the worktrees of the repositories found wherever they are, such as the ones agent tools make in folders of their own, under their main repository. See [git.md](git.md#worktrees). |
| `worktreeLimit` | `20` | The most worktrees outside the folders listed for one repository, the most recently used first. |
| `searchOutsideWorktrees` | `true` | Include the worktrees outside the folders in search, go-to-file and the symbol index. Off, a worktree is searched only when chosen as the repository to search. |
| `cleanWorktrees` | `true` | List worktrees with no changes and nothing to pull or push. Off, only the ones with something to show are listed. |

The defaults suit 10–30 repositories, one or two levels deep. For a larger layout, raise
`scanDepth` and `maxGitProcesses`; see [git.md](git.md).

## Agents and terminals

| Key | Default | What it does |
|---|---|---|
| `agents` | Antigravity, Claude Code, Codex, OpenCode, Pi | The programs offered when you start a terminal, besides your shell: a list of `{ "name": …, "command": [program, arguments…] }`. Each is offered only if its program is found. The list replaces the default one, so include the defaults you want to keep. An agent can also say how it resumes its conversations (below). |
| `agentHooks` | `true` | Start Claude Code with Gako's hook, so the agent bar can tell when it's waiting for approval. See [terminals.md](terminals.md#how-gako-knows). |
| `agentResume` | `true` | Reopen each agent on its conversation when Gako reopens its terminal, and when you restart it. See [terminals.md](terminals.md#resuming-agents). |
| `terminalScrollback` | `10000` | Rows kept per terminal. Each row costs memory at the terminal's full width. |
| `terminalRenderer` | `"webgl"` | `"webgl"`, or `"dom"` for slower drawing that uses less memory. |
| `terminalFontSize` | `12` on macOS, `14` elsewhere | In pixels. |
| `terminalFontFamily` | `"Menlo, Consolas, 'DejaVu Sans Mono', monospace"` | A CSS font list. |
| `terminalFontLigatures` | `false` | Draw the font's ligatures, such as `=>` and `!=` as one sign. See [terminals.md](terminals.md#ligatures). |
| `terminalCopyOnSelect` | `false` | Copy a terminal's text to the clipboard as soon as it's selected with the mouse. See [terminals.md](terminals.md#copy-and-paste). |
| `terminalMaxCombining` | `4` | Combining marks allowed on one character; a longer run is dropped whole. `0` turns the limit off. See [terminals.md](terminals.md#long-runs-of-combining-marks). |

### How an agent resumes

Gako knows how Antigravity, Claude Code, Codex, OpenCode and Pi start and resume their
conversations, by their program, whatever the rest of the command. For another agent, or to change
what Gako does for one, an entry in `agents` takes two more keys, where `{id}` stands for the
conversation's ID (a UUID Gako picks):

- `session`: the arguments that start the agent on a conversation with that ID. If there's no
  `resume`, Gako passes them to resume it too, so they must create the conversation when it doesn't
  exist yet, as OpenCode's `--session` and Pi's `--session-id` do. `false` turns resuming off for
  that agent.
- `resume`: the arguments that resume it, when they aren't `session`'s.

```json
"agents": [
  { "name": "Claude Code", "command": ["claude"] },
  { "name": "My agent", "command": ["myagent"], "session": ["--session-id", "{id}"], "resume": ["--resume", "{id}"] },
  { "name": "Pi, from scratch each time", "command": ["pi"], "session": false }
]
```

The arguments go after the agent's command. The settings screen shows them on a line beneath each
agent, with what Gako does when they're left empty.

## Files and diffs

The font of the file viewer and the diff view, set apart from the terminals'.

| Key | Default | What it does |
|---|---|---|
| `fileFontSize` | `12` | In pixels. |
| `fileFontFamily` | `"Menlo, Consolas, 'DejaVu Sans Mono', monospace"` | A CSS font list. |
| `fileFontLigatures` | `false` | Draw the font's ligatures, such as `=>` and `!=` as one sign. Only fonts made with them have any: Fira Code, JetBrains Mono, Cascadia Code. |
| `blame` | `true` | Show in the status bar who last changed the line under the cursor, and when, in the viewer and in diffs. `false`: no blame, and no `git blame` run. |
| `compactFolders` | `true` | In the Files view, show a folder that holds only one folder, and nothing else, on one row with it, as `a / b / c`. See [navigation.md](navigation.md#files). |

## Dates and times

How dates and times are written: in a commit's details in the history, and in the blame's
tooltip. Relative times ("3 days ago") are always in English.

| Key | Default | What it does |
|---|---|---|
| `dateFormat` | `"system"` | `"system"`: as your system writes dates, for its region (see below). `"iso"`: 2026-11-07. `"day-month-year"`: 07/11/2026. `"month-day-year"`: 11/07/2026. |
| `timeFormat` | `"system"` | `"system"`: as your system writes times. `"24-hour"`: 14:05. `"12-hour"`: 2:05 PM. |

The system's format comes from its region, not only its language: English with the region set to
Portugal writes "7 Nov 2026, 14:05". Gako asks the shell, since the window itself knows only the
language. On macOS the region is the one in System Settings → General → Language & Region, and a
clock forced to 24 or 12 hours there is followed too; on Windows it's the regional format, and on
Linux the locale Electron reads from the environment.

## Editor

| Key | Default | What it does |
|---|---|---|
| `editor` | the first known editor found | The editor "Open in editor" uses: a known editor's id, or a command line of your own. |

The known editors' ids are `vscode`, `vscode-insiders`, `vscodium`, `cursor`, `windsurf`, `zed` and
`sublime`. A command line is a list with `{file}`, `{line}` and `{column}` placeholders:

```json
{ "editor": ["nvim-qt", "+{line}", "{file}"] }
```

An editor picked from the Files view's context menu is remembered on that machine and wins over
this setting, until the editor is next set on the settings screen.

## Updates

| Key | Default | What it does |
|---|---|---|
| `updates` | `"notify"` | `"notify"`: ask GitHub for Gako's latest release ten seconds after starting and every six hours, and say in the status bar when it's newer than the one running; clicking it opens the release page. `"off"`: never ask. |

Nothing is downloaded or installed: you update as you installed. The question goes to
`api.github.com` and carries nothing about you or your folders, only Gako's version in the
`User-Agent` header. Pre-releases aren't offered.
