# Lo-PDA Terminal — Architecture & Implementation Proposal

**Project type:** Built-in system application  
**Working name:** Terminal  
**Suggested app ID:** `terminal`  
**Target:** Lo-PDA runtime  
**Implementation approach:** Incremental, test-driven, review after every milestone  
**Primary coding agent:** DeepSeek V4.1 Flash

---

# 1. Product vision

Build a native-style command-line environment inside Lo-PDA.

The Terminal is not intended to be a full Unix shell or an attempt to emulate Linux. It is a command interpreter that exposes the underlying Lo-PDA system through a consistent, composable interface.

It should provide:

1. A convincing retro command-line interface.
2. A virtual filesystem representing Lo-PDA's internal data.
3. Native access to application registrations, saves, settings and system information.
4. A composable command engine supporting pipes, redirection and chaining.
5. A collection of Unix-inspired utilities.
6. An optional Python interpreter running locally in the browser.
7. An extensible command and API architecture for future Lo-PDA applications.

The intended experience:

A normal user interacts with Lo-PDA through its graphical applications. A power user opens Terminal and discovers that the entire handheld can be explored and manipulated through commands.

The terminal is deliberately powerful. Users can inspect and modify their own game saves, explore application data, write scripts and automate tasks.

**Design philosophy:**

- The limitations of the fictional handheld are part of its identity.
- The command environment should feel like a computer from approximately 1986, not a modern desktop terminal with a retro skin.
- The implementation should use modern browser technology internally, but never compromise the handheld experience.
- The system should be useful even without Python.
- Python is an optional advanced capability, not a dependency of the basic terminal.

# 2. Repository reconnaissance — mandatory before coding

Before modifying anything, inspect the current repository and produce a short architecture report.

Read at minimum:

- `docs/decisions.md`
- `SPEC.md`
- `runtime/index.html`
- `runtime/core.js`
- `runtime/boot.js`
- `runtime/platform.js`
- `runtime/apps/scripts.js`
- `runtime/apps/settings.js`
- `runtime/strings.js`
- `runtime/lopda.css`
- `runtime/sw.js`
- `tests/`
- `sdk/pad-shim.js`

Pay particular attention to:

### Existing runtime architecture

Built-in applications are separate JavaScript files registered through:

`LP.builtin({...})`

They share the runtime's `window.LP` object.

The core runtime owns:

- Application navigation.
- Persistent storage initialization.
- Language switching.
- Sound.
- Hardware-style controls.
- Lifecycle hooks.
- Shared system state.

The Terminal should follow this architecture.

### Existing storage

Lo-PDA uses IndexedDB through `LopdaPlatform.db`.

The runtime initializes references to documents and collections under:

`data/users/local`

Important existing data includes:

- App registrations.
- App data.
- Notes.
- Scripts.
- Settings.
- Cartridge saves.
- Other built-in application data.

Do not introduce a second storage database merely to implement a filesystem.

### Existing application sandbox

Community apps run inside sandboxed iframes and communicate through `PAD`.

The Terminal is a trusted built-in application and can access native runtime APIs that community apps cannot.

Do not change the frozen `lopda/1` specification or weaken community app sandbox restrictions to implement this project.

### Existing UI constraints

The smallest supported handheld screen is approximately 331 × 359 CSS pixels.

The screen has four tones:

- `#1f2a14`
- `#4a5a32`
- `#7d8a58`
- `#a3ad7e`

No additional colors or emoji.

Respect the existing screen frame, chin buttons, typography and interaction conventions.

### Deliverable

Before coding, report:

1. Existing built-in app registration mechanism.
2. Existing storage APIs and relevant document paths.
3. How existing application data is represented.
4. How app navigation and chin-button input work.
5. How runtime assets are loaded and cached.
6. Which existing files need modification.
7. Any architectural conflicts or unknowns.

Do not begin implementation until the architecture report is complete.

---

# 3. Scope and non-goals

## 3.1 Included

- Native built-in Terminal application.
- Command parser and execution engine.
- Virtual filesystem.
- Unix-inspired commands.
- Pipes and command chaining.
- Output redirection.
- Native Lo-PDA system commands.
- Save inspection and modification.
- App registry inspection.
- Command history.
- Interactive Python REPL (optional extension).
- Python-to-Lo-PDA API bridge.
- Future extensibility for third-party commands.

## 3.2 Explicitly excluded from the initial project

Do not implement:

- A complete POSIX shell.
- Linux emulation.
- A real operating-system filesystem.
- Arbitrary execution of JavaScript through `eval`.
- Network access or HTTP clients.
- SSH, TCP sockets or a network stack.
- Background processes and job control.
- A full text editor such as Vim.
- A complete package manager.
- Arbitrary browser filesystem access.
- An interactive graphical desktop.

Do not attempt to implement every Unix command.

A small, coherent and reliable command environment is preferable.

---

# 4. Overall architecture

The architecture should have five independent layers.

```text
┌──────────────────────────────────────┐
│              Terminal UI             │
│                                      │
│  Prompt / Output / History / Input   │
└──────────────────┬───────────────────┘
                   │
┌──────────────────▼───────────────────┐
│          Shell / Command Engine      │
│                                      │
│  Lexer / Parser / AST / Executor     │
│  Pipeline / Redirection / Chaining   │
└──────────────────┬───────────────────┘
                   │
┌──────────────────▼───────────────────┐
│            Command Registry          │
│                                      │
│  Filesystem / Utilities / System     │
│  Save / Apps / Python                │
└──────────────────┬───────────────────┘
                   │
┌──────────────────▼───────────────────┐
│           Virtual Filesystem         │
│                                      │
│  Files / Directories / Providers     │
│  Read / Write / List / Stat          │
└──────────────────┬───────────────────┘
                   │
┌──────────────────▼───────────────────┐
│         Existing Lo-PDA Runtime      │
│                                      │
│  LP / LopdaPlatform / IndexedDB      │
│  Existing app repositories          │
└──────────────────────────────────────┘
```

Python is an additional execution backend. It should communicate through a controlled bridge rather than accessing runtime internals directly.

## 4.1 File organization

Suggested initial structure:

```text
runtime/
├── apps/
│   └── terminal.js
│
├── terminal/
│   ├── terminal-core.js
│   ├── terminal-parser.js
│   ├── terminal-executor.js
│   ├── terminal-stream.js
│   ├── terminal-vfs.js
│   ├── terminal-commands.js
│   ├── terminal-system.js
│   ├── terminal-python.js
│   ├── terminal.css
│   └── python/
│       └── ...
```

This is a logical proposal, not a requirement to create every file immediately.

The existing runtime is ES5-oriented and does not use ES modules or a build step. Preserve compatibility with that architecture unless there is a strong repository-supported reason to change it.

Use IIFEs and explicit namespaces where appropriate.

Do not introduce a bundler or framework solely for Terminal.

The Python distribution may be separately versioned and loaded lazily.

---

# 5. Terminal user interface

## 5.1 Visual direction

The interface should resemble an old monochrome computer terminal.

It should not look like a modern IDE.

Visual characteristics:

- Dark green LCD background.
- Light green monospace characters.
- Compact line spacing.
- Fixed-width text.
- Simple command prompt.
- Minimal decoration.
- No modern gradients, shadows or colored syntax highlighting.
- No unnecessary toolbars.

Suggested initial appearance:

```text
┌─────────────────────────────────┐
│ LOPDA SYSTEM TERMINAL     v1.0  │
├─────────────────────────────────┤
│                                 │
│ LOPDA OS 1.0                    │
│ Type 'help' for commands.       │
│                                 │
│ $ system info                   │
│                                 │
│ Device: Lo-PDA                  │
│ Runtime: 1.0                    │
│ Storage: IndexedDB              │
│                                 │
│ $ _                             │
│                                 │
│                                 │
├─────────────────────────────────┤
│ [Keyboard input area]           │
└─────────────────────────────────┘
```

The actual design must be tested at 331 × 359.

## 5.2 Layout

Divide the screen into three functional areas:

1. Compact status/header.
2. Scrollable terminal output.
3. Command input area.

The output region must be the only main scrolling region.

Use the existing UI layout conventions, particularly `min-height: 0` for flex children.

Do not allow the browser page itself to scroll while the terminal is active.

The terminal should remain usable with both a software keyboard and the handheld's chin buttons.

## 5.3 Input

Support:

- Physical keyboard.
- Mobile software keyboard.
- Touchscreen input.
- Bluetooth keyboard.
- D-pad and A/B buttons where appropriate.

Command input should use a real text input element so mobile keyboards work.

The input area should not consume excessive screen space.

The software keyboard may temporarily reduce the visible output region. The command input must remain accessible.

## 5.4 Navigation

Recommended behavior:

| Input | Action |
|---|---|
| Enter | Execute command |
| Up | Previous history entry |
| Down | Next history entry |
| Left / Right | Move cursor |
| A | Confirm focused action |
| B | Return / exit current submode |
| START | Optional command help |
| HOME | Close Terminal through normal Lo-PDA navigation |

Do not hijack global HOME or B behavior.

History navigation should not interfere with normal cursor movement when editing a command.

## 5.5 Output rendering

The terminal must handle long output efficiently.

Requirements:

- Do not create an unlimited number of DOM elements.
- Maintain a bounded visible output buffer.
- Virtualize or prune old rendered lines.
- Preserve a useful scrollback window.
- Batch DOM updates.
- Use `textContent`, not HTML interpolation.
- Never allow command output to inject executable HTML.

Proposed default:

- 1,000 retained output lines.
- Configurable internal limits.
- Clear screen with `clear`.
- Preserve command history independently of output.

These are starting defaults, not immutable product requirements.

---

# 6. Virtual filesystem

This is the most important subsystem.

The terminal must not pretend that Lo-PDA has a real operating-system filesystem.

Instead, implement a virtual filesystem that presents existing Lo-PDA data through a consistent path-based interface.

## 6.1 Design principle

A virtual path is a representation of an existing system resource.

For example:

`/saves/gomoku`

does not need to represent a physical file.

It can represent the existing persistent data document for the Gomoku application.

Each virtual filesystem provider translates filesystem operations into native runtime operations.

## 6.2 Initial directory structure

Proposed layout:

```text
/
├── system/
│   ├── info
│   ├── version
│   ├── config.json
│   └── logs/
│
├── apps/
│   ├── index.json
│   ├── gomoku/
│   │   └── manifest.json
│   └── ...
│
├── saves/
│   ├── gomoku.json
│   ├── kana.json
│   └── ...
│
├── users/
│   └── preferences.json
│
├── notes/
│
├── scripts/
│
└── tmp/
```

This is a conceptual namespace.

Not every directory must be writable or even exist in the first release.

## 6.3 Providers

Implement a provider interface.

Suggested contract:

```javascript
{
    list(path, options),
    read(path, options),
    write(path, data, options),
    stat(path),
    exists(path),
    remove(path),
    mkdir(path)
}
```

Operations should return Promises where underlying storage is asynchronous.

Each provider declares its capabilities.

For example:

```javascript
{
    readable: true,
    writable: false,
    removable: false
}
```

The filesystem router selects the appropriate provider based on the path.

Example:

```text
/system/*  -> system provider
/apps/*    -> app registry provider
/saves/*   -> save provider
/notes/*   -> notes provider
/tmp/*     -> temporary memory provider
```

Do not implement a fake generic filesystem that copies all existing IndexedDB data into memory.

Read data on demand.

## 6.4 Path normalization

Implement a proper path resolver.

Support:

- Absolute paths.
- Relative paths.
- `.` and `..`.
- Current working directory.
- Multiple slashes.
- Path validation.

Prevent path traversal outside the virtual root.

Reject malformed paths consistently.

## 6.5 Read and write semantics

The filesystem must distinguish between:

- Real native data.
- Read-only virtual files.
- Writable native data.
- Temporary files.

A command should not silently create a native document just because a virtual path was mistyped.

For important writes, use explicit confirmation.

Never expose raw IndexedDB operations to shell commands.

All access must pass through provider APIs.

## 6.6 Save data

Lo-PDA app saves are particularly important.

The existing runtime has established persistence and migration semantics.

The Terminal must respect them.

Requirements:

1. Read app saves through existing storage APIs.
2. Display save metadata.
3. Parse and pretty-print JSON.
4. Modify supported JSON save documents.
5. Validate data before committing.
6. Preserve schema versions.
7. Never silently overwrite corrupted or newer-schema saves.
8. Provide backup and restore operations.
9. Respect the existing distinction between uninstalling an app and clearing its save.

Do not bypass application-level migration rules.

A direct edit to a save may invalidate an app's assumptions. The terminal should warn users that editing save internals can corrupt the game.

### Transactional modification

Implement an explicit editing workflow.

Example:

```bash
$ save edit gomoku
$ save diff
$ save commit
$ save rollback
```

The actual implementation may use an in-memory working copy.

Requirements:

- Keep the original data unchanged until commit.
- Validate the target and data version.
- Commit through the native storage API.
- Handle write failures.
- Never silently report success when a write fails.

The Terminal should eventually support a backup before committing high-impact changes.

---

# 7. Command language and execution engine

Do not implement the commands as a collection of independent string-matching functions.

Build a reusable command interpreter.

## 7.1 Lexer

The lexer should recognize:

- Command names.
- Arguments.
- Whitespace.
- Single quotes.
- Double quotes.
- Escaped characters.
- Pipes.
- Redirect operators.
- Command separators.

Examples:

```bash
echo hello world
echo "hello world"
cat "/saves/my game.json"
```

## 7.2 Parser

Support a small shell grammar.

Initial grammar:

```text
command       := pipeline (separator pipeline)*

pipeline      := command_call ("|" command_call)*

command_call  := WORD argument*

separator     := ";" | "&&"
```

Redirection:

```text
command_call := command_call (">" | ">>") PATH
```

The parser should produce an AST.

Do not execute commands directly while parsing.

This separation makes parsing, testing, error handling and future extensions easier.

## 7.3 Execution semantics

Support:

```bash
command1 | command2
```

```bash
command1 ; command2
```

```bash
command1 && command2
```

```bash
command > file
```

```bash
command >> file
```

Expected behavior:

- `;` executes the next command regardless of previous success.
- `&&` executes the next command only if the previous command succeeds.
- `|` passes the previous command's output to the next command.
- `>` replaces the destination.
- `>>` appends to the destination.

Define and document exit codes.

Suggested conventions:

- `0`: success.
- `1`: general error.
- `2`: invalid usage or arguments.
- `126`: command exists but cannot execute.
- `127`: command not found.
- `130`: interrupted by user.

These are shell-inspired conventions, not a commitment to full POSIX compatibility.

## 7.4 Command contract

Every command should implement the same interface.

Suggested design:

```javascript
{
    name: "cat",
    description: "Display file contents",
    usage: "cat [file...]",
    execute: function(args, context) {
        return Promise.resolve({
            code: 0,
            stdout: "...",
            stderr: ""
        });
    }
}
```

The context should contain:

```javascript
{
    cwd: "/",
    stdin: null,
    signal: cancellationSignal,
    filesystem: vfs,
    runtime: runtimeAPI
}
```

The precise implementation is open to the coding agent, but command contracts must remain consistent.

## 7.5 Structured output

Pipelines should not be restricted to plain text.

Support at least:

- Text.
- JSON values.
- Line streams.

For example:

```bash
apps list | grep game
```

And:

```bash
apps list --json | json get 0.id
```

A command should be able to declare its output type.

Avoid unnecessary JSON stringify/parse cycles between commands.

## 7.6 Streaming and cancellation

Long-running commands must not freeze the UI.

Use async iterators if the supported browser baseline permits them; otherwise use an equivalent Promise-based chunk interface.

Requirements:

- Incremental output.
- Backpressure or bounded buffering.
- Cancellation.
- Maximum output limits.
- Clear error propagation.

The UI must remain responsive during execution.

---

# 8. Initial command collection

Implement commands in groups.

## 8.1 Basic navigation

| Command | Description |
|---|---|
| `help` | Show commands and usage |
| `man` | Detailed command help |
| `clear` | Clear output |
| `pwd` | Current directory |
| `cd` | Change directory |
| `ls` | List directory |
| `tree` | Display directory tree |

## 8.2 File operations

| Command | Description |
|---|---|
| `cat` | Read files |
| `head` | First N lines |
| `tail` | Last N lines |
| `touch` | Create virtual file where supported |
| `mkdir` | Create directory where supported |
| `cp` | Copy supported files |
| `mv` | Move supported files |
| `rm` | Remove supported files |
| `stat` | Inspect metadata |
| `file` | Identify virtual file type |

Unsupported operations should fail explicitly.

## 8.3 Search

| Command | Description |
|---|---|
| `grep` | Search text |
| `find` | Search virtual directories |
| `wc` | Count lines, words and bytes |
| `glob` | Expand path patterns |

Support common grep options gradually:

- `-i`: case-insensitive.
- `-n`: line numbers.
- `-v`: invert match.
- `-r`: recursive search.

Do not implement a complete GNU regex engine.

## 8.4 Processing

| Command | Description |
|---|---|
| `sort` | Sort lines |
| `uniq` | Remove adjacent duplicates |
| `cut` | Extract fields |
| `tr` | Translate characters |
| `tee` | Duplicate pipeline output |
| `diff` | Compare files |
| `json` | Parse and manipulate JSON |
| `base64` | Encode/decode |
| `hexdump` | Display binary data |

A simplified `awk` or `sed` can be considered later.

## 8.5 Utilities

- `echo`
- `date`
- `sleep`
- `count`
- `history`
- `whoami`
- `env`
- `version`

Do not add artificial complexity to reproduce irrelevant Unix behavior.

---

# 9. Native Lo-PDA commands

This is what makes the Terminal different from an ordinary browser terminal.

These commands should operate on the actual runtime.

## 9.1 System

```bash
system info
system version
system storage
system status
system logs
```

Potential output:

```text
LO-PDA SYSTEM INFORMATION

Runtime:        1.0.0
Storage:        IndexedDB
Language:       English
Applications:   24
Persistence:    Available
```

Do not invent system information that the browser cannot actually provide.

## 9.2 Applications

```bash
apps list
apps inspect gomoku
apps info gomoku
apps saves gomoku
```

Potential future commands:

```bash
apps launch gomoku
apps storage
apps permissions
```

Launching an app must use the existing runtime navigation mechanism.

Do not independently manipulate the home screen.

Do not expose application source code in the initial version unless the repository architecture makes it safe and straightforward.

## 9.3 Save management

```bash
saves list
saves info gomoku
saves inspect gomoku
saves export gomoku
saves backup
```

Future:

```bash
saves edit gomoku
saves restore backup.json
saves clear gomoku
```

All destructive actions must use confirmations.

The existing Settings → App saves interface remains authoritative. Terminal must not introduce a competing save management implementation.

## 9.4 Notes

Potential future integration:

```bash
notes list
notes search travel
notes show 2026-12-02
```

Read-only integration first.

Writing and deleting notes should reuse existing Notes APIs rather than bypassing their storage semantics.

## 9.5 Debugging

```bash
logs
logs --last 50
debug status
```

Capture only logs explicitly routed through an approved runtime logging facility.

Do not monkey-patch global `console` methods or collect unrelated browser/application data.

---

# 10. Python runtime — optional major extension

Python is a major feature, but it must not compromise the basic terminal.

## 10.1 Technology

Investigate Pyodide:

https://pyodide.org/

It provides CPython compiled to WebAssembly and runs Python inside a browser.

Do not build a Python interpreter from scratch.

Before integration, evaluate:

- Current stable release.
- Browser compatibility.
- Web Worker support.
- Runtime size.
- Offline distribution.
- Standard library availability.
- Licensing.
- CSP and WASM execution requirements.

Do not assume arbitrary package installation works offline.

## 10.2 Loading

Python must be lazy-loaded.

Opening Terminal must not download or initialize Python.

The basic command runtime must work without Python assets.

Possible interface:

```bash
$ python
Python 3.x (Pyodide)
>>> 
```

And:

```bash
$ python script.py
```

The interactive REPL should support:

- Multiline statements.
- Indentation.
- Persistent variables within the current session.
- Exceptions and tracebacks.
- Standard output.
- Standard error.
- Interrupt/cancellation.
- Exit.

## 10.3 Execution architecture

Preferred design:

```text
Terminal UI
    |
    v
Python execution controller
    |
    v
Web Worker
    |
    v
Pyodide / WebAssembly
    |
    v
Controlled Lo-PDA bridge
    |
    v
Native runtime APIs
```

The Python interpreter must not run long calculations on the UI thread.

The main thread should communicate with the worker using messages.

Avoid passing entire IndexedDB documents or large binary data unnecessarily.

## 10.4 Python SDK

Expose a small module called `lopda`.

Suggested API:

```python
import lopda

# System
lopda.system.info()

# Applications
lopda.apps.list()
lopda.apps.inspect("gomoku")

# Filesystem
lopda.fs.listdir("/saves")
lopda.fs.read("/saves/gomoku.json")

# Save data
lopda.saves.list()
lopda.saves.read("gomoku")

# Notes
lopda.notes.list()
lopda.notes.search("travel")
```

For modifications:

```python
save = lopda.saves.open("gomoku")

save.data["player"]["money"] = 999999

save.commit()
```

This is a proposed API, not an existing Lo-PDA interface.

All operations must be implemented through the same native repositories used by shell commands.

Do not let Python access IndexedDB directly.

## 10.5 Python package policy

Initial release:

- Standard library.
- `json`.
- `re`.
- `collections`.
- `datetime`.
- `math`.
- `statistics`.
- `sqlite3`, if supported by the selected Pyodide build.
- Other lightweight standard modules as available.

Potential later additions:

- NumPy.
- Pandas.
- Matplotlib.

These should be optional packages, not required dependencies.

A package should only be advertised if it has actually been tested in the chosen offline environment.

## 10.6 Python safety

The Python runtime is intentionally powerful, but its boundaries must be explicit.

It may manipulate Lo-PDA data through the native bridge.

It must not gain unrestricted access to:

- The parent document.
- Arbitrary browser storage.
- Other applications' JavaScript execution contexts.
- Network access.
- Browser credentials.

Do not claim that Python is a security sandbox merely because it runs in WebAssembly.

Its bridge is the actual capability boundary.

Provide:

- Execution cancellation.
- Reasonable memory limits where feasible.
- Output limits.
- Clear timeout behavior.
- No implicit network package installation.
- Explicit confirmation for destructive operations.

---

# 11. Extensibility: command registration

The command runtime should be designed for future extension.

For example:

```javascript
terminal.register({
    name: "gomoku",
    description: "Gomoku utilities",
    execute: function(args, context) {
        // App-specific command
    }
});
```

This could eventually allow applications to expose commands:

```bash
gomoku stats
chords search Cmaj7
kana progress
```

However, this is a future platform feature.

For the first version:

- Implement internal command registration.
- Keep the registry modular.
- Do not modify the frozen `lopda/1` spec.
- Do not let untrusted apps inject arbitrary functions into the parent runtime.
- Do not implement automatic third-party registration yet.

Future third-party command integration would require an explicit capability and trust model.

---

# 12. Performance requirements

The Terminal should be fast on ordinary phones, not just desktop browsers.

Important performance rules:

### UI

- Bounded output rendering.
- Batched DOM updates.
- No excessive reflows.
- No full-screen rerender after every character.
- Avoid large DOM trees.
- Avoid loading Python on startup.

### Filesystem

- Read on demand.
- Do not preload all saves.
- Avoid repeated database connections.
- Use existing storage abstractions.
- Avoid cloning large documents multiple times.

### Pipeline

- Avoid unnecessary serialization.
- Support streaming.
- Avoid holding multiple full copies of large files.
- Limit output size.
- Cancel abandoned pipelines.

### Python

- Worker-based execution.
- Lazy initialization.
- Reuse the interpreter session.
- Avoid transferring large data repeatedly.
- Keep the UI responsive.

### Suggested initial budgets

These are engineering targets to measure, not guarantees:

| Metric | Target |
|---|---:|
| Basic terminal startup | Under 100 ms additional initialization |
| Simple command execution | Under 50 ms for local cached data |
| Output rendering | Responsive at 1,000 lines |
| Python initialization | Separate, lazy-loaded |
| Main-thread blocking | No long-running synchronous operations |
| Output memory | Bounded |

Measure on a representative mobile browser.

Do not optimize prematurely at the expense of correctness.

---

# 13. Persistence and lifecycle

Follow the existing Lo-PDA lifecycle.

Important behaviors:

- HOME closes Terminal normally.
- Reopening Terminal starts at its initial screen.
- Current input is not restored.
- Temporary shell variables are discarded.
- Current directory resets to `/`.
- Python session is terminated.
- Command history may persist.
- User-created files under `/tmp` do not persist.
- Persistent changes to saves remain.

On page visibility changes:

- Stop unnecessary background work.
- Pause execution where possible.
- Reconnect storage through existing runtime mechanisms.
- Do not assume IndexedDB connections remain valid indefinitely on iOS.

Do not introduce background processes.

---

# 14. Internationalization

The application must support Chinese and English.

All UI strings should use the existing `runtime/strings.js` infrastructure.

Command names should remain English.

The following should be localized:

- Welcome message.
- Error messages.
- Help text.
- Confirmation prompts.
- Status messages.
- System labels.

Command output intended for machine processing should use stable field names and formats.

For example:

```bash
apps list --json
```

should return the same JSON structure regardless of UI language.

---

# 15. Testing strategy

This project must be test-driven.

Use the existing Node test infrastructure and Playwright screenshot tests where appropriate.

## 15.1 Parser tests

Test:

- Empty input.
- Quoted arguments.
- Escaped characters.
- Pipes.
- Redirection.
- Chaining.
- Invalid syntax.
- Nested or malformed quotes.
- Unicode input.
- Long input.

## 15.2 Execution tests

Test:

```bash
echo hello
echo hello | cat
echo hello > /tmp/test.txt
cat /tmp/test.txt
echo world >> /tmp/test.txt
cat /tmp/test.txt
```

Also test:

```bash
command1 ; command2
command1 && command2
```

Verify exit codes and stderr behavior.

## 15.3 Filesystem tests

Test:

- Absolute and relative paths.
- Path traversal.
- Missing files.
- Read-only resources.
- Writable resources.
- Invalid writes.
- Large files.
- Unicode filenames where supported.
- Provider errors.
- Concurrent writes.

## 15.4 Save safety tests

Test:

- Existing save reads.
- JSON parsing errors.
- Valid modification.
- Invalid schema.
- Newer schema.
- Corrupted save.
- Commit failure.
- Rollback.
- Backup restoration.

Never use real user data in automated destructive tests.

## 15.5 Python tests

Test:

- Worker initialization.
- REPL persistence.
- Multiline input.
- Exceptions.
- Standard output.
- Cancellation.
- Bridge API.
- Read operations.
- Write operations.
- Offline startup.
- Python failure without affecting basic Terminal.

## 15.6 UI tests

Test at:

- 331 × 359.
- Desktop browser.
- Mobile viewport.
- Chinese language.
- English language.

Verify:

- No page-level scrolling.
- Output region scrolls correctly.
- Input remains accessible.
- Long output does not freeze the UI.
- Keyboard interaction works.
- Chin buttons work.
- HOME exits normally.

Take screenshots and compare them with the existing runtime's visual style.

---

# 16. Implementation milestones

This is a deliberately staged project.

Do not implement everything in one pass.

Each milestone should end with working code, tests, a review and a commit-ready change.

## Milestone 0 — Architecture audit

Deliver:

- Repository architecture report.
- Proposed file structure.
- Existing storage API mapping.
- Lifecycle integration plan.
- Python feasibility report.

No implementation yet.

## Milestone 1 — Terminal shell UI

Implement:

- Built-in app registration.
- Initial terminal screen.
- Command input.
- Output region.
- Scrolling.
- Keyboard handling.
- Chin-button integration.
- Bilingual strings.

Initially support only:

```bash
help
clear
echo
```

Acceptance:

- Runs as a normal built-in app.
- Fits the minimum screen.
- Does not break other applications.
- Works on mobile.
- HOME closes it normally.

## Milestone 2 — Command engine

Implement:

- Lexer.
- Parser.
- AST.
- Command registry.
- Executor.
- Exit codes.
- Error handling.

Test:

```bash
echo hello
echo "hello world"
unknown-command
```

Do not implement the full command collection yet.

Acceptance:

- Parser is independently testable.
- Commands are independent modules.
- Syntax errors do not crash Terminal.

## Milestone 3 — Virtual filesystem

Implement:

- Path normalization.
- Provider interface.
- Root filesystem.
- `/system`.
- `/apps`.
- `/saves`.
- `/tmp`.
- Read-only and writable capabilities.

Implement:

```bash
pwd
cd
ls
cat
stat
```

Acceptance:

- Existing Lo-PDA data can be inspected.
- No duplicate storage system is created.
- Read operations do not alter existing data.
- Storage errors are handled correctly.

## Milestone 4 — Pipes and utilities

Implement:

- Pipeline execution.
- Command chaining.
- Redirection.
- Structured output.
- Streaming.
- Cancellation.

Then add:

```bash
grep
find
head
tail
wc
sort
uniq
json
tee
diff
```

Acceptance:

```bash
ls /saves | grep gomoku
```

```bash
cat /saves/gomoku.json | json pretty
```

```bash
echo hello > /tmp/test.txt
```

```bash
cat /tmp/test.txt | wc -l
```

All must work reliably.

## Milestone 5 — Native system integration

Implement:

```bash
system info
system version
apps list
apps inspect
saves list
saves info
```

Add safe save modification:

```bash
save edit
save diff
save commit
save rollback
```

Acceptance:

- Uses actual Lo-PDA data.
- Respects existing save semantics.
- Destructive actions are confirmed.
- Errors never silently destroy data.

## Milestone 6 — Python feasibility prototype

Before integrating Python into Terminal, build a minimal isolated prototype.

Verify:

1. Pyodide loads in a Web Worker.
2. Python executes.
3. REPL state persists.
4. Standard output returns to the UI.
5. A native API can be called through a bridge.
6. It works offline after initial installation.
7. It does not freeze the main thread.
8. It is compatible with the actual Lo-PDA deployment environment.

Produce measurements of:

- Compressed asset size.
- Uncompressed size.
- Initialization time.
- Memory usage.
- Worker behavior.
- Offline behavior.

Do not proceed if these requirements cannot be met without compromising the basic application.

## Milestone 7 — Python integration

Implement:

```bash
python
python script.py
```

Implement the initial `lopda` Python module.

Add:

- REPL.
- Multiline input.
- Tracebacks.
- Cancellation.
- Native filesystem bridge.
- Native save bridge.
- Application inspection.

Python must remain optional and lazy-loaded.

## Milestone 8 — Final integration and polish

Implement:

- Command history persistence.
- Autocomplete.
- Better help.
- Error presentation.
- Performance optimizations.
- UI refinements.
- Chinese/English review.
- Mobile testing.
- Offline testing.

Prepare documentation for future contributors.

---

# 17. Risks and architectural decisions

The following issues must be discussed before implementation reaches the relevant milestone.

| Risk | Required response |
|---|---|
| Existing save formats vary | Use adapters; never assume every save is generic JSON |
| Storage writes fail | Propagate errors; never claim success prematurely |
| iOS suspends IndexedDB | Follow existing reconnect/lifecycle behavior |
| Large command output | Bound buffers and render incrementally |
| Python bundle is large | Lazy loading and optional assets |
| Python worker compatibility | Verify actual browser support before committing |
| Python package availability | Ship only verified offline packages |
| Runtime CSP restrictions | Inspect current deployment policies before selecting WASM integration |
| Third-party command injection | Keep initial registry trusted and internal |
| Accidental save corruption | Transactional edits, validation and backups |
| Runtime cache mismatch | Update service worker version and cache rules correctly |

## Important decisions

1. Do not change the frozen `lopda/1` API.
2. Do not weaken sandbox restrictions.
3. Do not introduce a new persistent database.
4. Do not duplicate existing app storage.
5. Do not make Python mandatory.
6. Do not implement a full Unix shell.
7. Do not make destructive operations implicit.
8. Do not compromise the 1986 handheld visual identity.

---

# 18. Definition of done

The first complete release is successful when:

- Terminal is a native built-in app.
- It follows the existing Lo-PDA UI and lifecycle.
- It works at 331 × 359.
- It supports a coherent command language.
- It has a reliable virtual filesystem.
- It can inspect real Lo-PDA application data.
- It can safely modify supported saves.
- It supports pipes and command chaining.
- It has a useful collection of file and data utilities.
- It works offline.
- It does not break existing applications or storage.
- It passes automated tests.
- Python can be added without changing the basic architecture.

Python is a major release feature, but it should not block the first useful terminal.

---

# 19. Instructions to the coding agent

You are implementing this project in the existing Lo-PDA repository.

Your task is not to create a generic web terminal. You must integrate a new native built-in application into the existing Lo-PDA architecture.

Follow these rules throughout the project:

### Work incrementally

Only implement one milestone at a time.

Do not jump ahead.

Do not implement future features merely because they appear in this proposal.

### Inspect before modifying

Read the actual source code before making assumptions about APIs, storage paths, lifecycle or UI.

Do not invent methods on `LP` or `LopdaPlatform`.

### Preserve existing behavior

Do not refactor unrelated runtime code.

Do not modify the frozen app specification.

Do not introduce breaking changes to existing community apps.

### Test after every milestone

Run the relevant tests.

If a test fails, investigate the cause rather than modifying the test to make the implementation pass.

Add regression tests for discovered problems.

### Review your own architecture

At the end of every milestone, report:

1. What was implemented.
2. Files created and modified.
3. Architecture decisions.
4. Tests executed and results.
5. Known limitations.
6. Potential regressions.
7. What should be implemented next.

Do not claim a feature is complete unless it has been tested.

### Ask before irreversible decisions

If the repository conflicts with this proposal, explain the conflict and propose alternatives.

Do not silently change architecture, storage formats or public APIs.

---

# 20. First task — do not start coding yet

Begin with Milestone 0 only.

Inspect the current repository and produce:

**A. Architecture report**

Explain how Terminal should integrate with the existing built-in application system.

**B. Storage mapping**

Map each proposed virtual directory to its actual Lo-PDA storage provider and document paths.

Identify which operations can safely be implemented and which require additional native APIs.

**C. Command engine design**

Propose concrete interfaces for:

- Lexer.
- Parser.
- AST.
- Executor.
- Command registry.
- Pipeline streams.
- Virtual filesystem.

Include representative JavaScript interfaces.

**D. Python feasibility**

Investigate Pyodide's integration requirements, offline asset strategy, Web Worker support and runtime implications.

Do not download or bundle Pyodide yet.

**E. Implementation plan**

Review the proposed milestones and identify any necessary adjustments based on the actual source code.

**F. Risks**

Identify anything that could corrupt user data, break offline operation, compromise mobile usability or violate existing architectural decisions.

Wait for approval before implementing Milestone 1.

---

**End of proposal.**