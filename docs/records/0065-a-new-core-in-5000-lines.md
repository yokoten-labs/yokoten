# 0065 A new core in 5,000 lines

Status: accepted. Point 1 was chosen by the owner; P1 to P8 are accepted by his approval of this record's pull request (see "How to read this record")
Date: 2026-11-29 (UTC)

## Context

The owner holds each project he wrote alone to 5,000 lines of its own code. Tests are not
counted. On 2026-11-29 he asked for a plan to bring yokoten under that number. He said:
it is only a CLI, and its size comes from the architecture and from how the code is written.

The numbers on 2026-11-29, read on `main` at `e0f377da`:

- yokoten's own size rule counts 71,895 lines. The cap in `yokoten.json` is 71,900.
- `src/` has 62,454 lines and `bin/` has 427. The site has 5,384, the scripts 2,732 and
  the CI code 799. The tests have 58,199.
- `src/` and `bin/` together are 62,881 lines: 44,049 of code, 14,162 of comments and
  4,670 blank.
- `bin/main.ts` runs 31 commands.
- The guard and its hook are 12,398 lines. The nine runtime adapters are 4,824.

Record [0061](0061-safety-net-only.md) chose the safety net as the one product. It chose
to cut in place and did not take a rewrite. Since that day `src/` and `bin/` grew by 835
lines, and four more guard fixes merged.

Cutting in place does not reach the cap. Deleting every whole part that record 0061 lets
go removes about 19,300 lines, and about 43,500 remain. Each part that stays is five to
ten times its share of 5,000.

Three causes, largest first:

1. **Scope.** Eight products live in one CLI.
2. **Architecture.** The guard reads shell text. Each runtime has a hand-written adapter.
   With no dependencies, yokoten carries its own TOML, YAML, diff and HTTP code. Help and
   messages live in code. Each system has its own tables.
3. **Writing.** Comments are 22.5% of the lines, and 2,146 issue numbers sit in the code.

## How to read this record

The owner chose point 1 on 2026-11-29: "同意重写" (he agrees to the rewrite).

He did not answer on the other choices. They are the lead's proposals, marked **P1** to
**P8**. His approval of the pull request that adds this record accepts each one still in
it. To refuse one, he names it before the merge: its row moves to a "Struck" list after
the table, and the state named in its last column holds. The rest stand.

## Decision

1. **A new core, written to a budget.** The core is new code beside the old code. It is
   not the old code made smaller. This replaces point 10 of record 0061 ("cut in place")
   and its first option not taken. The other points of record 0061 stand, as record
   [0062](0062-the-gate-and-the-hard-lines.md) reads them.

### Proposed choices

| | Choice | Why | If struck |
|---|---|---|---|
| **P1** | The budget is 4,400 lines for `src/` and `bin/`, and 600 for scripts and CI code. The table below splits it. | The size rule counts all of them. | The lead proposes a new split; the total stays 5,000. |
| **P2** | Six commands: `yokoten`, `hook`, `check`, `doctor`, `uninstall`, and `help` with `version`. The list is closed. Plain `yokoten` does what `install` and `init` do today: it sets up what is missing on the machine and in the project. There is no separate `install` or `init` command. | One product needs no more. This replaces the 12 slots of record [0057](0057-command-budget.md). | Record 0057's budget stands. |
| **P3** | The old code stays on a branch named `0.2` and takes safety fixes only. The team's own pipeline runs yokoten from `0.2`. | The bot and the merge gate keep working while `main` shrinks. | The old code is kept only in the history and the `v0.2.1` tag. |
| **P4** | The bot, the merge gate, the PR and issue rules, the desk, the kanban and `tidy` leave `main`. None gets a repository now. One is built again, small, only when the team misses it. | A new repository of the owner's has the same cap, so moving lines removes none. This narrows point 8 of record 0061. | Point 8 of record 0061 stands: they move to a repository of their own. |
| **P5** | The site moves to a repository of its own, under its own cap. | It is 5,384 counted lines, more than the whole budget. Unlike the process tools in P4, the site is a product of its own that people use today, so it keeps working in its own repository. That repository has the same 5,000 cap, so the site needs a cut of about 400 lines when it moves. This replaces record [0055](0055-site-in-web-folder.md). | The site stays in `web/` and `size.exempt` names it. |
| **P6** | Four runtimes: Claude Code, Grok, Muse and OpenCode. Muse and OpenCode run behind the fence. | See "Runtimes" below. | The owner names the four. |
| **P7** | Native Windows support goes with the new core, not after the review of 2026-12-20. | The budget has no room for tables per system. This moves point 6 of record 0061 forward. | The budget is cut again with Windows in it. |
| **P8** | Pull request #1402 is the last guard fix for a shell form. Issues #1397, #1400 and #1401 close with a pointer to record 0061, point 3. | The owner approved #1402 on 2026-11-29. The code it changes is not in the new core. | Each issue is judged on its own. |

### The budget (P1)

| Part | Lines |
|---|---:|
| Entry, arguments, help | 200 |
| Screen and refusal text | 200 |
| Config and paths | 250 |
| Runtimes: one table, one settings writer with a backup | 700 |
| Hook: the call, the hard lines, the answer, the stop log | 500 |
| Check: privacy, secrets, layout, size, git and CI | 1,150 |
| Setup: install, init, uninstall, one journal | 600 |
| Doctor | 300 |
| Fence, for a runtime with no sandbox of its own | 300 |
| Reserve | 200 |
| **`src/` and `bin/`** | **4,400** |
| Scripts and CI code | 600 |

The numbers are estimates. The hook is built first and tests them. When a part does not
fit, the split changes before the next part starts. The total does not.

### Runtimes (P6)

Two lists were possible.

- **A, record 0061's list:** Claude Code, Grok, Muse, OpenCode.
- **B, the runtimes with a sandbox today:** Claude Code, Codex, Grok, and one more.

The lead chose A, for three reasons:

1. The owner chose this list on 2026-11-11, and nothing he said since changes it.
2. Codex keeps its sandbox in `.codex/config.toml`, a TOML file the user owns. Changing
   it safely is what made `codex.ts` 1,557 lines. Rule 3 below forbids that code.
3. Grok's sandbox is a file yokoten writes whole, so it needs no TOML reader. The fence
   for Muse and OpenCode has 300 lines in the budget.

The cost of A: Muse and OpenCode have no sandbox of their own that `init` turns on. They
are safe only when the user starts them behind the fence. This comes from reading
`sandboxSteps` in `src/setup/init.ts`, not from running the runtimes.

### Rules for the new core

These follow from point 1 and from records 0061 and 0062.

1. **The sandbox protects; the guard holds only hard lines.** The guard reads no quotes,
   variables, substitutions or heredocs.
2. **Data, then one loop.** One table each for runtimes, hard lines, secret patterns and
   doctor steps. A new runtime or rule is a row.
3. **JSON only.** yokoten parses no TOML, YAML or Markdown. It writes such a file whole
   when the file is missing. When the file exists, it prints the line to add.
4. **No run-time dependency,** as before. The core keeps the rule by needing no parser.
5. **One message shape:** what was stopped, why, and what to do. Help is one line per
   command. Longer text goes in `docs/`.
6. **Comments say why, in one or two lines.** No issue number in code. The commit, the
   record and the test name hold the history.
7. **A module exports only what another module imports.**
8. **The cap only goes down.** Each phase lowers `size.maxLines`. One exception: while
   the new core is built beside the old code, the cap may rise by at most 4,400.

### Phases

0. This record. The `0.2` branch (P3).
1. The site leaves (P5). The cap goes to about 66,500.
2. The new core is built beside the old code: hook, runtimes, check, setup, doctor. The
   owner accepts the list of hard lines first (record 0062, point 3). A test replays the
   wipe of issue #1342 in the sandbox.
3. `bin/` runs the new core. One pull request deletes the old `src/` and its tests. The
   cap goes to 5,000. The release is 0.3.0, and its changelog names each removed command.
4. A process tool is built again only when the team misses it (P4).

## What gets weaker

- A dangerous command in an unusual form passes the guard. The sandbox stops it, where
  the runtime has one or runs behind the fence.
- The kanban, `train`, the conflict map, lessons, `mcp`, `msg`, the schedule advice,
  sigstore provenance and Gitea support are not on `main`.
- `init` no longer writes CODEOWNERS, Dependabot, CI workflows or `.gitignore` lines.
  `doctor` checks the safety net only, not the road of record
  [0004](0004-the-road.md).
- The privacy check no longer reads the body of a `gh` post. It finds fewer disguised
  forms of a mark.
- Many fixes in the old code have no place in the new core. A test case that still
  applies moves to the new core. The others stay on `0.2`.

## Options not taken

- **Cut in place,** as record 0061 said. About 43,500 lines remain after the whole parts
  go, and near 40,000 with a writing pass on top. The count rose
  while it was the rule.
- **Split into several repositories.** Each is the owner's and has the same cap. The
  lines move and none goes.
- **Change only the writing.** Without one comment or blank line, 44,049 lines remain. 3,956 lines are
  already longer than 120 characters.
- **Another language.** It does not cut the scope, and `npx` needs Node.

## Consequences

- Easier: the whole core can be read in one sitting. A reviewer can hold a part to its
  line count.
- Harder: for a time the team works with two lines of code, `main` and `0.2`.
- The status lines of records 0055 and 0057 change when P5 and P2 are carried out.
- `AGENTS.md`, the README, the guide and `kit/` change in the pull request that makes
  each point true, not in this one.
- Not checked for this record: the test suite was not run, and no part was deleted to
  see whether the rest still builds.
- The review of 2026-12-20 (record 0061) stays. It now also reads the cap and the
  measured size of the hook against its 500 lines.
