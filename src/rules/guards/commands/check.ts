import { dirname, isAbsolute, resolve } from 'node:path';
import { finding, nothingRanNote, type Finding } from '../../text/message.ts';
import { checkCommandTitle } from '../../pr.ts';
import { checkPost, ghIndex, loadMarks, makeRedactor, scanText, withoutReadPipe, type CommandFiles, type GhCommand } from '../../privacy.ts';
import { mayPost, unreadPost } from '../../privacy/posts.ts';
import { type Config, type Env } from '../../config.ts';
import { markFinding, checkWorkerWrites, checkUnmarkedWork } from '../worker/mark.ts';
import { checkWorkerBox, checkLeadWorktreeCd } from '../worker/box.ts';
import { checkWorkerPointers, hostRunRemoval, hostSettingsWrite, hostAlias, hostHiddenCommand, hostWorkflowOff, hostApiPublishes } from '../worker/config-command.ts';
import { sends, checkWorkerSends, checkWorkerUnmark, checkWorkerRoleClear } from '../worker/sends.ts';
import { base, findGitWords, exactName, GIT_VALUE_OPTIONS, commandPlace, placedPath, resolvedFrom, unquotedRedirects, withoutShellRedirects, LAUNCHERS, programName, splitString, MAX_PROGRAMS, findPrograms, findProgramPlaces } from '../bash/read/words.ts';
import { aliasFinding, checkShellAlias, checkRemoveGit, deleteBranchFinding, findDeletedBranches, findPushedDeletes, findDeletedRef, tagToUpdate, isDefaultBranch, checkPipeToShell, checkGitLoseWork, isGitLongOption, checkDownloadRunner, findHardResetLoss, HARD_RESET_FIX, HARD_RESET_UNSURE, PLAIN_FOLDER } from './lose-work.ts';
import { checkHooksSettings, checkHooksEnvironment, checkGitConfigEnvironment, checkGitSetupWrites, checkHomeSetting, checkWorkerRealHome } from '../hooks/settings.ts';
import { CONFIG_READS, checkConfig, gitAnswers, readGit, setsFollowTags } from '../hooks/read.ts';
import { heredocPost, plainBreak, writeRisk, withoutStdin, tildesPlain, isUnsure, writesNoFile, writesFile, QUOTED_TILDE, folderAfter } from '../bash/body.ts';
import { checkLeadOnlyWrites } from '../lead-only/writes.ts';
import { guardSettingsWrite, workerSettingsRefusal } from '../lead-only/owner.ts';
import { fileRules, plainArgs, type FileRules } from '../lead-only/targets.ts';
import { spend, withBudget } from '../bash/read/run.ts';
import { commandWords } from '../bash/read/read.ts';
import { checkTokenUse } from './token.ts';
import { checkCommitPrivacy } from './commit-privacy.ts';
import { checkDamage } from './no-wipe.ts';
import { holdsUsersFolder, hostPathPlace, lastPathPart, pathForm, type PathPlace } from '../../../platform/paths.ts';

// `place` is where the command's paths are read (#1015): the entry point passes this machine's;
// a test passes another system's, so Linux CI tests the Windows reading.
// `workerByType` is a worker the runtime named by its agent type, with no YOKOTEN_ROLE=worker of its own (#1225).
export function checkCommand(command: string, options: { env: Env; config?: GuardConfig; cwd: string | null; titles?: boolean; repos?: RuledRepo[]; place?: PathPlace; workerByType?: boolean }): Finding | null {
  // The reader is not a full parser. Whatever goes wrong inside it, the command is refused,
  // never let through: an error here must not open the guard.
  const outerAnswers = gitAnswers.map;
  const outerPlace = commandPlace.current;
  try {
    gitAnswers.map = outerAnswers ?? new Map();
    commandPlace.current = options.place ?? outerPlace ?? hostPathPlace();
    const isWorker = options.env.YOKOTEN_ROLE === 'worker';
    // The file rules are looked up once per call: a worker's lead-only files, the lead's guard settings (#1212).
    const files = fileRules(options.repos ?? []);
    const seen: SeenParts = { count: 0 };
    const found = withBudget(command.length, () => checkEachCommand(command, { ...options, rules: isWorker ? files : undefined, askRules: isWorker ? undefined : files, seen }));
    // The guard reads the line as one unit: a refusal stops every part (#1375). A question is not a refusal.
    if (found === null || found.ask || seen.count < 2) return found;
    return { ...found, nothingRan: nothingRanNote(seen.part && !PRIVATE_FINDINGS.has(found.id) ? namedPart(seen.part, options.env) : undefined) };
  } catch {
    return finding('unreadable-command', 'yokoten could not read this command', 'split it into simpler commands, one per call');
  } finally {
    gitAnswers.map = outerAnswers;
    commandPlace.current = outerPlace;
  }
}

// `cwd` is null when the guard cannot tell which repo git works in.
type GuardConfig = Pick<Config, 'commands'> & Partial<Pick<Config, 'privacy' | 'areas'>>;

/** A repo whose file rules apply, by its root, with its yokoten.json "leadOnly". */
export type RuledRepo = { root: string; leadOnly: string[] };

/** How many parts the command has, and the words of the part a refusal belongs to (#1375). */
type SeenParts = { count: number; part?: string[] };

type EachOptions = { env: Env; config?: GuardConfig; cwd: string | null; titles?: boolean; rules?: FileRules; askRules?: FileRules; workerByType?: boolean; seen?: SeenParts };

// A refusal for one of these names private text: the refused part is not shown, so the note does not print it again.
const PRIVATE_FINDINGS = new Set(['email', 'ip', 'private-mark', 'secret', 'user-folder', 'gh-token']);
// The refused part stays short enough that its line keeps the 80-column limit (record 0049).
const PART_WIDTH = 70;

/**
 * A word of the refused part as the note shows it. The home folder is `~`. Another full path
 * shows only its last part, after `<folder>/`: a machine path means nothing to the reader and
 * may show private names (record 0049). A value after `=` or `@`, and each piece of a word
 * with spaces, is read the same way.
 */
function shownWord(word: string, homes: string[]): string {
  // A quoted word or a substitution holds spaces: each piece is read on its own.
  // A newline or a tab is a space here, so the note keeps one line per row.
  if (/\s/.test(word)) return word.split(/\s+/).map((piece) => shownWord(piece, homes)).join(' ');
  const at = Math.max(word.lastIndexOf('='), word.lastIndexOf('@'));
  const value = word.slice(at + 1);
  const home = homes.find((folder) => value === folder || value.startsWith(`${folder}/`) || value.startsWith(`${folder}\\`));
  const form = pathForm(value);
  const shown = home !== undefined ? `~${value.slice(home.length)}` : form === null || form === 'relative' || form === 'home' || value === '/' ? value : `<folder>/${lastPathPart(value) ?? ''}`;
  return `${word.slice(0, at + 1)}${shown}`.replaceAll('`', "'");
}

/** The refused part as the note names it: its shown words, cut at a word to PART_WIDTH. */
function shownPart(words: string[], env: Env): string {
  const homes = [env.HOME, env.USERPROFILE].filter((home): home is string => home !== undefined && home.length > 1);
  let shown = '';
  for (const word of words) {
    const plain = shownWord(word, homes);
    const next = shown === '' ? plain : `${shown} ${plain}`;
    if (next.length > PART_WIDTH) return shown === '' ? `${plain.slice(0, PART_WIDTH)} ...` : `${shown} ...`;
    shown = next;
  }
  return shown;
}

// What a shown part may not hold, even with its paths cut (rule 11): a name before `@` (an
// address, a URL's login, an SSH user) or an IP address. A users folder is read by holdsUsersFolder.
const UNSHOWN = /[^\s=@'"(]@|(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w.])/;

/**
 * The refused part as the note may name it, or undefined for no name (rule 11). The shown
 * words must hold nothing UNSHOWN, nothing the stop log's redactor would hide (secrets,
 * addresses, the home folder, the owner's marks), and nothing the privacy scan finds. A part
 * that fails any of these is left unnamed: the note still says nothing ran.
 */
function namedPart(words: string[], env: Env): string | undefined {
  try {
    const shown = shownPart(words, env);
    if (UNSHOWN.test(shown) || holdsUsersFolder(shown) || [env.HOME, env.USERPROFILE].some((home) => home !== undefined && home.length > 1 && shown.includes(home))) return undefined;
    const marks = loadMarks(env);
    if (makeRedactor({ marks }, env)(shown) !== shown) return undefined;
    return scanText(shown, { file: 'command', marks, env, inlineIgnores: false, hasContactPlaces: false }).length ? undefined : shown;
  } catch {
    // An unreadable marks file names no part; the refusal itself stands.
    return undefined;
  }
}

function checkEachCommand(command: string, { env, config, cwd, titles = false, rules, askRules, workerByType = false, seen = { count: 0 } }: EachOptions): Finding | null {
  const commands = commandWords(command);
  seen.count = commands.length;
  // checkCommand set the place just before this call.
  const placeNow = commandPlace.current ?? hostPathPlace();
  // Where a gh command reads a relative body file: the folder, followed through each cd.
  let postCwd = cwd;
  // The same, with a bare relative `cd` read as written, not through CDPATH: where git most
  // likely runs, for the worker's config-folder check (#591).
  let nearCwd = cwd;
  // Where the line starts: a gh post after a cd keeps an allow only within this repo (#447).
  const from = cwd;
  // A command that moves to another folder or repo (`cd x && git config ...`, GIT_DIR=)
  // may change the hooks setting of a repo the guard does not look at.
  if (commands.some(movesRepo)) cwd = null;
  // What the rest of the command may do to a file gh reads (#439).
  const heredoc = heredocPost(command, commands);
  const writers = commands.filter((words) => !writesNoFile(words));
  // Anything but plain words may run code; after a cd, `..` goes up from the real folder.
  // A read-only pipe at the end is left out first (#498).
  const plainText = heredoc === undefined ? withoutStdin(withoutReadPipe(command), commands) : '';
  const plainAt = heredoc === undefined ? plainBreak(plainText) : -1;
  const fills = heredoc === undefined && (plainAt !== -1 || !tildesPlain(command, commands));
  const movesFolder = commands.some((words) => ['cd', 'pushd', 'popd'].includes(words[0] ?? ''));
  // The words have lost their quotes: a quote or \ next to any ~ makes a ~ folder unsure (#465).
  const isTildeQuoted = QUOTED_TILDE.test(command);
  // A download piped into a shell, eval, or a `$` program runs code nobody read (#560, #734, #745).
  // So does one run inside a substitution, a process substitution or a here-string (#830).
  const piped = checkPipeToShell(command) ?? checkDownloadRunner(commands);
  if (piped) return piped;
  const token = checkTokenUse(command, commands);
  if (token) return token;
  // Rules that refuse any form of a setting or a write (#361, #664). They answer after the
  // rest, which name the case more exactly; the first one found is kept.
  let later: Finding | null = null;
  let laterPart: string[] | undefined;
  // A question for the owner, kept until the whole line is read: any refusal wins (#1212).
  let asked: Finding | null = null;
  for (const words of commands) {
    const mayWrite = heredoc !== undefined || fills || writesFile(words) || isUnsure(words) || writers.some((other) => other !== words);
    // The name is built only on a refusal (#498).
    const saw = (isMarked: (word: string) => boolean) => writeRisk(words, { heredoc, plainText, plainAt, fills, writers, isMarked });
    // Where this command's program runs: a push and a post read it the same way (#1377).
    const launched = launchFolder(words, postCwd, { env, isTildeQuoted });
    const reason =
      checkGit(words, { env, config, cwd, folder: launched.folder, isLaunched: launched.isLaunched, rules, isAlone: commands.length === 1 }) ??
      // Before the worker's own send rule: the fix is to ask the owner, and the lead cannot do it either (#650).
      hostRunRemoval(words) ??
      hostSettingsWrite(words) ??
      hostAlias(words) ??
      hostHiddenCommand(words) ??
      hostWorkflowOff(words) ??
      // A worker hears its own rule first: what it may not send, its own unmark, and the git folder (#555, #566).
      (env.YOKOTEN_ROLE === 'worker' ? (checkWorkerSends(words) ?? checkWorkerUnmark(words) ?? checkWorkerRoleClear(words) ?? checkWorkerWrites(words, { folder: postCwd, near: nearCwd, command, env })) : null) ??
      // An alias runs another command under a new name: refused, not parsed (#560).
      // For a worker the worker rule already answers, with its own id.
      checkShellAlias(words, env) ??
      // Removing the .git folder throws away every commit (#560). A find that deletes
      // with nothing keeping it out of .git is the same loss (#573, #744). For a worker
      // the mark rule above already answers, with its own id.
      checkRemoveGit(words, postCwd, env) ??
      checkHooksEnvironment(words) ??
      checkBlocked(words, config?.commands.block ?? {}) ??
      // The text a post carries comes before the publish rule: a publish that would leak a
      // private mark names the mark, which is the part the agent must fix (#391, #829).
      checkPosted(words, { env, config, cwd: launched.folder, from, command, titles, files: { heredoc, mayWrite, saw, movesFolder: movesFolder || launched.isLaunched, place: commandPlace.current ?? undefined } }) ??
      checkPublish(words, env) ??
      (rules ? checkLeadOnlyWrites(words, { env, rules, folder: postCwd, platform: placeNow.platform }) : null) ??
      // A worker by agent type, in a checkout where the commit check can't see a worker (#1225).
      // After the rules that name a more exact case, which refuse the command too.
      (workerByType ? checkUnmarkedWork(words, postCwd, env, from) : null) ??
      // Last, so a worker's own rule names the case first. The commit's content: a repo with no
      // yokoten.json has no pre-commit hook, so this is the only check before a key lands in the
      // history (#824). Only a commit pays for it.
      checkCommitPrivacy(words, { env, privacy: config?.privacy, folder: postCwd });
    seen.part = words;
    if (reason) return reason;
    // The lead's write to a guard setting asks the owner, once nothing else refuses the line;
    // a worker's is refused: lead-only covers the repo's copies, this the home ones (#1212).
    const settingsRules = askRules ?? rules;
    const settings = settingsRules ? guardSettingsWrite(words, { rules: settingsRules, folder: postCwd, env, platform: placeNow.platform }) : null;
    if (settings && rules) return workerSettingsRefusal(settings);
    asked ??= settings;
    const laterBefore: Finding | null = later;
    later ??=
      checkGitConfigEnvironment(words) ??
      // The likely folder, read as written: a write there is refused, never let through.
      checkGitSetupWrites(words, { folder: nearCwd, from, env }) ??
      // A changed home folder hides the private marks (#664).
      checkHomeSetting(words, env) ??
      // Damage outside the project (#969): no root for agents, no wipe of home or system
      // folders, no disk commands. They answer after the exact rules above, and share one
      // walk over the command's programs. That walk reads only the words already parsed,
      // so it runs under its own budget: a long command that the reader accepted must not
      // lose these rules, and a rule that runs after the read must not make it unreadable.
      withBudget(words.length, () => checkDamage(words, postCwd, env, placeNow.platform), true) ??
      // Git's own ways to lose uncommitted work, a stash, the reflog or the default branch
      // (#828). It answers last among the late rules, so a command that also points at the
      // config folder or sets the folder git works in keeps its own rule (#591).
      checkGitLoseWork(words, postCwd, env);
    if (later !== laterBefore) laterPart = words;
    postCwd = folderAfter(words, postCwd, { env, isTildeQuoted });
    nearCwd = folderAfter(words, nearCwd, { env, isTildeQuoted, isCdPathSkipped: true });
  }
  // A worker's changed home, before the box: the box would answer first and hide this fix (#739).
  const worker = env.YOKOTEN_ROLE === 'worker' ? (checkWorkerRealHome(commands) ?? checkWorkerBox(command, commands, { cwd: from, env }) ?? checkWorkerPointers(command, commands, env)) : checkLeadWorktreeCd(command, from, env);
  seen.part = worker ? undefined : laterPart;
  return worker ?? later ?? asked;
}

/**
 * What a release refusal tells the agent to do: a plain sentence a person can act on.
 * The approval way and each agent's command live in the guide, at the link the message
 * carries (#931).
 */
function releaseFix(): string {
  return 'stop and tell the owner: only the owner releases, with the steps in How to release; do not look for another way';
}
const release = (what: string) => finding('release', what, releaseFix());
const tagFix = 'stop and tell the owner: only the owner creates the tag, with the steps in How to release; do not look for another way';

/** A character a shell reads: a name holding one must not print as it is in a refusal (#962). */
const SHELL_READS = /[^A-Za-z0-9._@+/-]/;

/**
 * A tag name in a refusal must not be a command a person who copies the line into a shell
 * runs (#962): a name with a shell-reading character prints in single quotes, a plain name as today.
 */
function shellQuoted(tag: string): string {
  return SHELL_READS.test(tag) ? `'${tag.replaceAll(`'`, `'\\''`)}'` : tag;
}

// `git tag` alone, `git tag -l` and `git tag --contains` only read. Deleting a local tag
// (`-d`) and verifying one (`-v`) publish nothing. Every other `git tag` writes a tag,
// which the owner alone creates (record 0028): `git push --follow-tags` would publish it.
const TAG_READ_FLAGS = new Set(['-l', '--list', '-d', '--delete', '-v', '--verify']);
// These choose what a listing matches, so git stays in listing mode after one.
const TAG_READ_OPTIONS = ['--contains', '--no-contains', '--merged', '--no-merged', '--points-at'];
// `--sort`, `--format` and `--column` only change how a listing prints. With a name,
// git still creates the tag, so they must not mark the command as a read (#873).
// `--sort` and `--format` take their value as the next word, or after `=`.
const TAG_VALUE_OPTIONS = new Set(['-m', '--message', '-F', '--file', '-u', '--local-user', '--cleanup', '--trailer', '--sort', '--format']);
// A combined short flag keeps its letters: `git tag -ln v1` lists, because `-n` only shapes
// the listing. A writing letter in the group (`-af`) still makes the command a write (#873).
const TAG_SHORT_GROUP = /^-[a-zA-Z]{2,}$/;
function isTagRead(arg: string): boolean {
  if (TAG_READ_FLAGS.has(arg) || /^-n\d*$/.test(arg)) return true;
  if (TAG_READ_OPTIONS.some((option) => arg === option || arg.startsWith(`${option}=`))) return true;
  return TAG_SHORT_GROUP.test(arg) && /[ldv]/.test(arg.slice(1)) && !/[asf]/.test(arg.slice(1));
}
const TAG_WRITE_OPTIONS = new Set(['--annotate', '--sign', '--force']);

/** The name a `git tag` command creates, or null when its words name no tag. */
function tagNameOf(args: string[]): string | null {
  for (let index = 0; index < args.length; index++) {
    if (TAG_VALUE_OPTIONS.has(args[index])) index++;
    else if (!args[index].startsWith('-')) return args[index];
  }
  return null;
}

function createsTag(args: string[]): boolean {
  if (args.some(isTagRead)) return false;
  const isWriteFlag = args.some((arg) => TAG_WRITE_OPTIONS.has(arg) || /^-[a-zA-Z]*[asf]/.test(arg));
  return tagNameOf(args) !== null || isWriteFlag;
}

export const MOVERS = new Set(['cd', 'pushd', 'popd']);
function movesRepo(words: string[]): boolean {
  // The options of an env or sudo are read once: an env word among them (`-/env`) would
  // read the same options again, to the same end.
  const readTo = { env: 0, sudo: 0 };
  for (const [index, word] of words.entries()) {
    if (/^(GIT_DIR|GIT_WORK_TREE|GIT_COMMON_DIR)=/.test(word) || word === '--worktree') return true;
    const name = programName(word);
    if ((name !== 'env' && name !== 'sudo') || index < readTo[name]) continue;
    const moved = changesFolder(name, words, index + 1);
    if (moved === true) return true;
    readTo[name] = moved;
  }
  return findPrograms(words).some((program) => MOVERS.has(exactName(program)));
}

// `env -C dir`, `env --chdir=dir` (or cut short, `--ch`), `env -iC dir`, `sudo -D dir`,
// `sudo --chdir=dir`: the launcher runs its program elsewhere. Returns true, or the index
// after the launcher's options.
function changesFolder(name: 'env' | 'sudo', words: string[], index: number): true | number {
  const short = name === 'env' ? /^-[a-zA-RT-Z]*C/ : /^-[a-zA-Z]*D/;
  for (; index < words.length && words[index].startsWith('-'); index += LAUNCHERS[name].options.includes(words[index]) ? 2 : 1) {
    const long = /^--(c[a-z]*)(?:=|$)/.exec(words[index]);
    if ((long && 'chdir'.startsWith(long[1])) || short.test(words[index])) return true;
    if (name === 'env' && splitString(words, index) !== undefined) return index;
  }
  return index;
}

// The env options that take no value and leave the folder alone.
const ENV_PLAIN_OPTIONS = /^(?:-[i0v]+|--(?:ignore-environment|null|debug)|--unset=.*)$/s;

/**
 * Where a command's program runs (#1377): `folder`, moved by a leading `env -C <dir>`,
 * `env --chdir <dir>` or `env --chdir=<dir>`. The folder is read as a cd reads it, without
 * CDPATH, which env never searches. Null when a launcher moves it in a way the guard can't
 * read: joined options (`-iC`), a split string, a second move, `sudo -D`, or `--chdir=~…`. `isLaunched`:
 * a launcher names the folder. A git push and a gh post both read it from here.
 */
export function launchFolder(words: string[], folder: string | null, { env, isTildeQuoted }: { env: Env; isTildeQuoted: boolean }): { folder: string | null; isLaunched: boolean } {
  const unknown = { folder: null, isLaunched: true };
  let index = 0;
  while (index < words.length && /^[A-Za-z_]\w*=/.test(words[index])) index++;
  let named: string | undefined;
  if (programName(words[index] ?? '') === 'env') {
    for (index++; index < words.length && words[index].startsWith('-'); index++) {
      const word = words[index];
      if (word === '--') {
        index++;
        break;
      }
      const value = word === '-C' || word === '--chdir' ? words[++index] : word.startsWith('--chdir=') ? word.slice('--chdir='.length) : undefined;
      if (value !== undefined) {
        // bash expands no ~ after `--chdir=`, which is no assignment: env goes to a folder named ~.
        if (named !== undefined || value === '' || value.startsWith('-') || (word.startsWith('--chdir=') && value.startsWith('~'))) return unknown;
        named = value;
      } else if (word === '-u' || word === '--unset') index++;
      else if (!ENV_PLAIN_OPTIONS.test(word)) return unknown;
    }
  }
  // Any launcher after it that moves the folder again: the guard does not follow it.
  const rest = words.slice(index);
  const movesAgain = rest.some((word, at) => (programName(word) === 'env' || programName(word) === 'sudo') && changesFolder(programName(word) as 'env' | 'sudo', rest, at + 1) === true);
  if (movesAgain) return unknown;
  if (named === undefined) return { folder, isLaunched: false };
  return { folder: folderAfter(['cd', named], folder, { env, isTildeQuoted, isCdPathSkipped: true }), isLaunched: true };
}

/**
 * The folder whose git reads the same tags and settings as `--git-dir <path>` (#865). A
 * path that names a work tree's `.git` folder reads through its parent; any other path is
 * the git folder itself, which git also opens from inside. A path the guard cannot place
 * leaves the repo unknown, as before.
 */
function folderForGitDirectory(value: string | undefined, from: string | null): string | null {
  if (value === undefined || value === '') return null;
  // A relative folder needs a folder to start from: `GIT_DIR=` sets the working folder to
  // null, and then only a path that stands on its own can be read.
  const placed = placedPath(value, from);
  if (placed === null || (from === null && !isAbsolute(placed))) return null;
  const folder = resolve(from ?? '', placed);
  return base(folder) === '.git' ? dirname(folder) : folder;
}

// The `git push` options that take the next word as their value. A value that looks like
// an option belongs to its option, not to the push (#865).
const PUSH_VALUE_OPTIONS = new Set(['--repo', '-o', '--push-option', '--receive-pack', '--exec']);

/**
 * The words `git push` reads as options, leaving out each option's value. The push still
 * sends tags for `git push -o --dry-run --tags`, because `--dry-run` is the value of `-o`
 * (#865).
 */
function pushOptions(args: string[]): string[] {
  const options: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const word = args[index];
    if (word === '--') break;
    if (!word.startsWith('-') || word === '-') continue;
    options.push(word);
    if (PUSH_VALUE_OPTIONS.has(word)) index++;
  }
  return options;
}

/**
 * Whether a `git push` is a dry run. Git keeps the last of `--dry-run`, `--no-dry-run` and
 * `-n`, so `--no-dry-run` after `--dry-run` makes the push send for real (#865).
 */
function pushDryRun(options: string[]): boolean {
  let isDryRun = false;
  for (const word of options) {
    if (isGitLongOption(word, '--no-dry-run')) isDryRun = false;
    else if (isGitLongOption(word, '--dry-run') || word === '-n') isDryRun = true;
  }
  return isDryRun;
}

/**
 * Whether one side of a refspec names a tag on its own: a tag ref, a `v1` name, a local
 * tag, or a `tags/` name, which git resolves to `refs/tags/` (#924). A name under another
 * `refs/` folder is not a tag, and is not read from disk (#865).
 */
function isTagName(ref: string, directory: string | null, env: Env): boolean {
  if (ref === '') return false;
  if (ref.startsWith('refs/')) return ref.startsWith('refs/tags/');
  if (ref.startsWith('tags/')) return true;
  if (/^v\d/.test(ref)) return true;
  return directory !== null && readGit(directory, ['rev-parse', '--verify', '--quiet', `refs/tags/${ref}`], env) !== null;
}

/**
 * Whether a refspec names a tag: a tag ref, a `v1` name, or a local tag (#829). Both sides
 * count: git reads a destination that does not start with `refs/` as the remote ref the name
 * is unambiguous for, so `git push origin :v1` deletes a tag and `git push origin feature:v1`
 * updates one (#865).
 */
function isTagRef(refspec: string, directory: string | null, env: Env): boolean {
  const [source, destination] = refspec.replace(/^\+/, '').split(':');
  if (destination !== undefined && isTagName(destination, directory, env)) return true;
  if (source === undefined) return false;
  return isTagName(source, directory, env);
}

/**
 * Whether a `git push` names a tag. A tag ref, a `v1` name and a local tag all count; a
 * plain branch name does not (#829).
 */
function pushesTag(args: string[], directory: string | null, env: Env): boolean {
  const plain = plainArgs(args, ['--repo', '-o', '--push-option', '--receive-pack', '--exec']);
  const refs = plain.length > 1 ? plain.slice(1) : plain;
  return refs.some((ref) => isTagRef(ref, directory, env));
}

/** Whether git will carry tags on a plain push, because push.followTags is set (#829). */
function followsTags(directory: string | null, env: Env): boolean {
  if (directory === null) return false;
  const answer = readGit(directory, ['config', '--get', 'push.followTags'], env);
  return answer !== null && !/^(false|no|off|0)$/i.test(answer);
}

// Each check looks for its program anywhere in the command, so a prefix such as FOO=1,
// sudo, env, command, exec, time, nice, nohup, timeout or xargs does not hide it.
/**
 * The folder git works in, from `from`: `-C` moves it, and `GIT_DIR=…` names the git folder
 * before the program does. With `--git-dir`, the folder that reads the same tags and settings
 * is the git folder's parent, so a push of a tag stays visible; `--work-tree` does not move
 * the git folder at all (#865). `isNamed`: the command names the folder itself.
 */
function gitDirectoryOf(words: string[], start: number, from: string | null): { directory: string | null; isNamed: boolean } {
  // The shell keeps the last assignment, and so does git: the first one can be a decoy.
  const namedDirectory = words.slice(0, start).findLast((word) => /^GIT_DIR=/.test(word));
  let directory = from;
  let isNamed = namedDirectory !== undefined;
  if (namedDirectory !== undefined) directory = folderForGitDirectory(namedDirectory.slice('GIT_DIR='.length), from);
  for (let index = start + 1; index < words.length && words[index].startsWith('-'); index += GIT_VALUE_OPTIONS.has(words[index]) ? 2 : 1) {
    if (words[index] === '-C') {
      isNamed = true;
      if (directory !== null) directory = resolvedFrom(directory, words[index + 1] ?? '');
    }
    const gitDirectory = /^--git-dir(?:=(.*))?$/s.exec(words[index]);
    if (gitDirectory) {
      isNamed = true;
      directory = folderForGitDirectory(gitDirectory[1] ?? words[index + 1], directory);
    }
  }
  return { directory, isNamed };
}

// `folder`: where the command runs after its `cd`s. `cwd` is null after a cd, for the hooks
// setting; a push still reads its tags from the folder the cd went to (#1015).
// `isLaunched`: an `env -C` named `folder`, so a push reads its tags there, or is unknown (#1377).
// `isAlone`: this git call is the whole command, so no other part changes the repo first (#1379).
const checkGit = (words: string[], options: Parameters<typeof checkGitAt>[2]) => findGitWords(words).reduce<Finding | null>((found, start) => found ?? checkGitAt(words, start, options), null);
function checkGitAt(words: string[], start: number, { env, config, cwd, folder = cwd, isLaunched = false, rules, isAlone = false }: { env: Env; config?: Pick<Config, 'commands'>; cwd: string | null; folder?: string | null; isLaunched?: boolean; rules?: FileRules; isAlone?: boolean }): Finding | null {
  const settings: string[] = [];
  const fromEnvironment: string[] = []; // --config-env name=VARIABLE
  const here = gitDirectoryOf(words, start, cwd);
  const { directory } = here;
  // Where a push reads its tags: after a cd, the folder it went to. A folder the command
  // names (or moves to) that git can't read leaves the push unknown, so it is refused.
  const moved = isLaunched || (cwd === null && folder !== null);
  const pushFrom = moved ? gitDirectoryOf(words, start, folder) : here;
  const pushDirectory = pushFrom.directory;
  const isPushUnknown = () => (pushFrom.isNamed || moved) && (pushDirectory === null || readGit(pushDirectory, ['rev-parse', '--git-dir'], env) === null);
  let index = start + 1;
  while (index < words.length && words[index].startsWith('-')) {
    if (words[index] === '-c') settings.push(words[index + 1] ?? '');
    if (words[index] === '--config-env') fromEnvironment.push(words[index + 1] ?? '');
    if (words[index].startsWith('--config-env=')) fromEnvironment.push(words[index].slice('--config-env='.length));
    index += GIT_VALUE_OPTIONS.has(words[index]) ? 2 : 1;
  }
  const sub = words[index];
  const argsAt = index + 1;
  const args = words.slice(argsAt);

  const hooks = checkHooksSettings(settings, fromEnvironment);
  if (hooks) return hooks;
  if (settings.some((s) => /^push\.followtags/i.test(s)) && !env.YOKOTEN_RELEASE_APPROVAL) {
    return release('git -c push.followTags pushes tags');
  }
  // `git -c alias.x=...` makes an alias, which can run another command under a new name:
  // refused, not parsed, so the guard never reads a hidden command as safe (#560). For a
  // worker the worker rule below still answers first, with its own id.
  const aliasSetting = [...settings, ...fromEnvironment].find((text) => /^alias\./i.test(text.trim()));
  if (aliasSetting && env.YOKOTEN_ROLE !== 'worker') {
    return aliasFinding(`git with \`${aliasSetting.split('=')[0].trim()}\` makes an alias, which can run another command under a new name`);
  }
  for (const s of settings) {
    const alias = /^alias\.[^=]*=!(.*)$/is.exec(s);
    const reason = alias && checkEachCommand(alias[1], { env, config, cwd, rules });
    if (reason) return reason;
  }
  if (env.YOKOTEN_ROLE === 'worker') {
    const reason = checkWorkerGit(words, { options: words.slice(start + 1, argsAt - 1), settings: [...settings, ...fromEnvironment], sub, args: withoutShellRedirects(words, argsAt) });
    if (reason) return reason;
  }
  if (sub === 'push') {
    // Only the words git reads as options count: a value of `-o` or `--repo` can look like
    // one, and the push still sends what it names (#865).
    const options = pushOptions(args);
    const dryRun = pushDryRun(options);
    const help = options.some((a) => a === '--help');
    if (!env.YOKOTEN_RELEASE_APPROVAL && !help) {
      const tagFlag = options.find((a) => isGitLongOption(a, '--tags') || isGitLongOption(a, '--follow-tags') || isGitLongOption(a, '--mirror'));
      // A dry run changes nothing on the remote, so it may name tags.
      if (tagFlag && !dryRun) return release(`git push ${tagFlag} pushes tags`);
      // A repo git can't read: neither its tags nor push.followTags can be read (#1015).
      if (!dryRun && isPushUnknown()) {
        return finding('release', "yokoten can't read the repo this push runs in, so it can't tell whether the push carries a tag", 'run the push from the repo folder, or name the folder by a path git can open, then push again');
      }
      if (!dryRun && pushesTag(args, pushDirectory, env)) return release(`git push ${args.join(' ')} pushes a release tag`);
      // The setting can arrive in an earlier call: `git config push.followTags true`, then
      // a plain `git push` (#829). Read the config git will read.
      if (!dryRun && followsTags(pushDirectory, env)) return release('git push carries tags, because push.followTags is set');
    }
    const force = args.find((a) => isGitLongOption(a, '--force') || /^-[a-z]*f[a-z]*$/i.test(a) || a.startsWith('+'));
    if (force) return finding('force-push', `git push ${force} can overwrite the remote`, 'use --force-with-lease, which stops when the remote has work you have not seen');
    // A worker commits in its worktree; the lead reviews and pushes (#555).
    if (env.YOKOTEN_ROLE === 'worker') return sends('a worker does not push');
    const pushed = findPushedDeletes(withoutShellRedirects(words, argsAt));
    const gone = pushed?.find((name) => isDefaultBranch(name, pushDirectory, env));
    if (gone !== undefined) return deleteBranchFinding(`\`git push\` deletes the default branch \`${gone}\` on the remote`);
  }
  if (sub === 'tag' && !env.YOKOTEN_RELEASE_APPROVAL) {
    const tagArgs = withoutShellRedirects(words, argsAt);
    if (createsTag(tagArgs)) {
      const tag = tagNameOf(tagArgs);
      // Name the tag, as the branch's #828 message did; a form whose name the guard cannot
      // read still refuses, with the whole command as the word it names (#873).
      if (tag !== null) {
        return finding('release', `creating the tag ${shellQuoted(tag)}`, tagFix);
      }
      return release(`git tag ${tagArgs.map(shellQuoted).join(' ')} creates a tag`);
    }
  }
  if (sub === 'reset' && args.some((arg) => isGitLongOption(arg, '--hard'))) {
    // A clean checkout loses nothing: read it only for a plain `git [-C <folder>] reset` that is the whole command (#1379).
    const options = words.slice(start + 1, index);
    const isPlain = isAlone && start === 0 && options.every((word, at) => (at % 2 === 0 ? word === '-C' : PLAIN_FOLDER.test(word))) && options.length % 2 === 0;
    const loss = isPlain ? findHardResetLoss(withoutShellRedirects(words, argsAt), directory, env) : HARD_RESET_UNSURE;
    if (loss !== null) return finding('hard-reset', loss, HARD_RESET_FIX);
  }
  if (sub === 'branch') {
    const names = findDeletedBranches(withoutShellRedirects(words, argsAt));
    const gone = names?.find((name) => isDefaultBranch(name, directory, env));
    if (gone !== undefined) return deleteBranchFinding(`\`git branch\` deletes the default branch \`${gone}\``);
  }
  if (sub === 'update-ref') {
    const updateArgs = withoutShellRedirects(words, argsAt);
    const ref = findDeletedRef(updateArgs);
    if (ref !== null && isDefaultBranch(ref, directory, env)) return deleteBranchFinding(`\`git update-ref -d ${ref}\` deletes the default branch directly`);
    // `git update-ref refs/tags/rel-1 HEAD` makes a tag without `git tag` (#829). Stdin
    // is already refused as `move-default-branch`, since it can write any ref (#847).
    const tag = tagToUpdate(updateArgs);
    if (tag !== null && !env.YOKOTEN_RELEASE_APPROVAL) {
      return finding('release', `creating the tag ${shellQuoted(tag)}`, tagFix);
    }
  }
  const skip = args.includes('--no-verify') ? '--no-verify' : sub === 'commit' ? args.find((a) => /^-[a-z]*n[a-z]*$/i.test(a)) : undefined;
  if (skip) return finding('skip-check', `git ${sub} ${skip} skips the commit check`, 'fix what the check reports instead');
  if (sub === 'config') {
    const configArgs = withoutShellRedirects(words, argsAt);
    // `push.followTags` makes every later plain push carry the tags: a tag published after a
    // config change, not by a push that names it (#829).
    if (!env.YOKOTEN_RELEASE_APPROVAL && setsFollowTags(configArgs)) return release('git config push.followTags makes every push carry tags');
    return checkConfig(configArgs, directory, env, (commandPlace.current ?? hostPathPlace()).platform);
  }
  return null;
}

/**
 * For a worker: git's ways to push, to make an alias that can hide a push, to work in another
 * git folder, and to change a worktree (#555), or null. `start` is git's word; `options` its
 * own options, before the subcommand.
 */
function checkWorkerGit(words: string[], { options, settings, sub, args }: { options: string[]; settings: string[]; sub: string | undefined; args: string[] }): Finding | null {
  if (words.some((word) => /^GIT_(DIR|COMMON_DIR)=/.test(word)) || options.some((word) => /^--git-dir(=|$)/.test(word))) {
    return markFinding('git with GIT_DIR or --git-dir works in another git folder, where the worker mark may be');
  }
  // Removing or moving its worktree removes a worker's mark, and a new one has none.
  if (sub === 'worktree' && args[0] !== 'list') return markFinding(`git worktree ${args[0] ?? ''} changes a worktree, which carries the worker mark`);
  if (sub === 'send-pack') return sends('git send-pack pushes');
  if (sub === 'subtree' && args.find((arg) => !arg.startsWith('-')) === 'push') return sends('git subtree push pushes');
  if (settings.some((setting) => /^alias\./i.test(setting.trim()))) return sends('git -c alias.* makes an alias, which can run a push under another name');
  if (sub === 'config' && args.some((arg) => /^alias\./i.test(arg)) && !args.some((arg) => CONFIG_READS.has(arg))) {
    return sends('git config alias.* sets an alias in the config every worktree shares, which can run a push under another name');
  }
  return null;
}

/** The visibility a `gh repo` call ends up with: `--visibility[=]x`, `--public`, `--private`; the last one wins. A `=false` turns the flag round (#865). */
function visibilityOf(args: string[]): string | undefined {
  let value: string | undefined;
  for (const [at, word] of args.entries()) {
    if (word.startsWith('--visibility=')) value = word.slice('--visibility='.length);
    else if (word === '--visibility') value = args[at + 1];
    else if (word === '--public') value = 'public';
    else if (word === '--public=true') value = 'public';
    else if (word === '--public=false') value = 'private';
    else if (word === '--private=false') value = 'public';
    else if (word === '--private' || word === '--internal') value = 'private';
  }
  return value;
}

// A word anywhere after the program counts, so an option in between (`npm --tag x publish`)
// does not hide it. `npm run publish` blocks too: the script may well publish.
// Each tool that publishes, with the words after it that publish. The list is a small set
// of names, not grammar: a form that is not on it and not read as safe is refused.
const PUBLISH_TOOLS: Record<string, string[]> = {
  cargo: ['publish'],
  gem: ['push'],
  poetry: ['publish'],
  uv: ['publish'],
  twine: ['upload'],
  bun: ['publish'],
  deno: ['publish'],
  docker: ['push'],
  podman: ['push'],
  helm: ['push'],
};
// A script name that may publish: `npm run release`, `make publish`. A name we cannot see
// into is refused, never read as safe.
const RELEASE_SCRIPT = /(publish|release|deploy|ship|upload)/i;
// A release tool that publishes a package when a runner starts it (#829, #865).
const RELEASE_TOOLS = new Set(['publish', 'semantic-release', 'release-it', 'np']);
// A tool's name without a version: `semantic-release@latest` runs `semantic-release`, and
// `release-it@1.2.3` runs `release-it` (#865).
const commandName = (word: string) => programName(word).replace(/\.cmd$/, '');
const toolName = (word: string) => commandName(word).replace(/@.*$/, '');
// The words a boolean flag reads as false. npm reads `--dry-run false` as dry-run off and
// then publishes (#865).
const FALSE_WORDS = new Set(['false', '0', 'no', 'off']);

// Whether a command carries an `npm`-style dry run. `--dry-run` alone and `--dry-run=true`
// publish nothing; `--dry-run=false` and `--dry-run false` do publish, because npm's parser
// takes the next word as the flag's value. A flag given twice keeps the last one, as npm
// does, so `--dry-run --dry-run false` publishes (#865).
function isDryRun(words: string[]): boolean {
  let isDryRun = false;
  for (const [index, word] of words.entries()) {
    if (word === '--dry-run') isDryRun = !FALSE_WORDS.has((words[index + 1] ?? '').toLowerCase());
    else if (word.startsWith('--dry-run=')) isDryRun = !FALSE_WORDS.has(word.slice('--dry-run='.length).toLowerCase());
  }
  return isDryRun;
}

// Where `name` stands as npm's or pnpm's subcommand in the words after the program, or -1.
// The subcommand is the first word that is not an option. An option written without `=`
// may take the next word as its value (`npm --prefix x version`), and the guard does not
// know every option, so a word right after one may be a value: the next word is read too.
// Unsure means the word counts as the subcommand (#1123, #1034).
function npmSubcommandAt(args: string[], name: string): number {
  for (const [index, word] of args.entries()) {
    if (word.startsWith('-')) continue;
    if (word === name) return index;
    const before = args[index - 1];
    if (before !== undefined && before.startsWith('-') && before !== '--' && !before.includes('=')) continue;
    return -1;
  }
  return -1;
}

// Each word that may start a tool is read, so no decoy named like one, before or after it, hides it (#1396).
function checkPublish(words: string[], env: Env, from = 0): Finding | null {
  if (env.YOKOTEN_RELEASE_APPROVAL) return null;
  // `--help` prints help instead of publishing for a direct tool. It does not save a
  // script: `npm run release --help` still runs the release script.
  const help = words.includes('--help');
  let next = words.length; // where another reading starts: past the first word this one took
  const after = (names: string[]) => {
    const at = words.findIndex((word, index) => index >= from && names.includes(commandName(word)));
    if (at !== -1) next = Math.min(next, at + 1);
    return at === -1 ? [] : words.slice(at + 1);
  };
  // The words that start a tool after a package runner: `npx <tool>` runs it, and so does
  // `npm exec <tool>` or `pnpm dlx <tool>`. `npm install <tool>` only installs it (#865).
  const startedBy = (names: string[], subcommands: string[]): string[] => {
    const rest = after(names);
    const first = rest.find((word) => !word.startsWith('-'));
    if (first === undefined) return [];
    if (subcommands.includes(first)) return rest.slice(rest.indexOf(first) + 1);
    return subcommands.length === 0 ? rest : [];
  };
  const gh = after(['gh']);
  if (!help) {
    const sub = gh.indexOf('release');
    if (sub !== -1 && gh.slice(sub + 1).some((a) => ['create', 'upload', 'edit'].includes(a))) return release('gh release publishes a release');
    const repo = gh.indexOf('repo');
    const repoCall = repo === -1 ? '' : gh[repo + 1] ?? '';
    // gh keeps the last value when a visibility flag comes twice, so the last one counts.
    if ((repoCall === 'create' || repoCall === 'edit') && visibilityOf(gh.slice(repo + 2)) === 'public') {
      return release(repoCall === 'create' ? 'creating a public repo' : 'making the repo public');
    }
    // The host's API is the whole API behind one command: a release, a tag, or a public
    // repo is one POST away. The host adapter knows which routes publish, and a write to
    // one of them, an unreadable query or a mutation is refused. A plain read passes (#829).
    const api = gh.indexOf('api');
    if (api !== -1 && hostApiPublishes(gh.slice(api + 1))) return release('this call to the host API can publish a release, a tag or a public repo');
    // A release workflow publishes after the owner starts it by name (#829). A test or
    // lint workflow (`gh workflow run ci.yml`) still passes.
    const workflow = gh.indexOf('workflow');
    if (workflow !== -1 && gh[workflow + 1] === 'run' && gh.slice(workflow + 2).some((a) => RELEASE_SCRIPT.test(a))) {
      return release('gh workflow run starts a release workflow');
    }
    // Another code host publishes a release the same way (#829).
    for (const host of ['glab', 'tea']) {
      const hostArgs = after([host]);
      const at = hostArgs.indexOf('release');
      if (at !== -1 && hostArgs.slice(at + 1).some((a) => ['create', 'upload'].includes(a))) return release(`${host} release publishes a release`);
    }
  }
  // A script with a release-like name can publish, and the guard cannot see inside it. This
  // comes before the dry-run and help checks: `npm run release -- --dry-run` still runs the
  // script.
  const runner = after(['npm', 'pnpm', 'yarn', 'yarnpkg']);
  const run = runner.findIndex((a) => a === 'run' || a === 'run-script');
  if (run !== -1) {
    const script = runner.slice(run + 1).find((a) => !a.startsWith('-'));
    if (script !== undefined && RELEASE_SCRIPT.test(script)) return release(`the script ${script} may publish`);
  }
  // `yarn release` and `pnpm release` run a script without `run`.
  const runnerFirst = runner.find((a) => !a.startsWith('-'));
  const runnerSubcommands = ['add', 'ci', 'create', 'dlx', 'exec', 'install', 'link', 'pack', 'publish', 'test', 'update', 'version'];
  if (runnerFirst !== undefined && !runnerSubcommands.includes(runnerFirst) && RELEASE_SCRIPT.test(runnerFirst)) return release(`the script ${runnerFirst} may publish`);
  const make = after(['make']);
  const target = make.find((a) => !a.startsWith('-') && RELEASE_SCRIPT.test(a));
  if (target !== undefined) return release(`the make target ${target} may publish`);
  // `npm version patch` makes a commit and a tag, without `git tag` (#829). Only `version`
  // as the subcommand counts: in `npm view yokoten version` it is a field (#1123, #1034).
  // Every npm or pnpm word starts a reading, not just the first: `npm exec -- npm version
  // patch` runs the inner one, and so does `npm x` or `pnpm dlx`.
  if (!help && !from) {
    for (const [at, word] of words.entries()) {
      if (!['npm', 'pnpm'].includes(commandName(word))) continue;
      const npm = words.slice(at + 1);
      // npm's own alias table runs `npm verison` as `npm version` (cmd-list.js), so the typo counts too.
      const version = Math.max(npmSubcommandAt(npm, 'version'), npmSubcommandAt(npm, 'verison'));
      if (version === -1) continue;
      const rest = npm.slice(version + 1);
      if (!rest.some((a) => a === '--no-git-tag-version') && rest.some((a) => !a.startsWith('-'))) return release('npm version makes a tag');
    }
  }
  // A dry run publishes nothing: `npm publish --dry-run` passes. It is read before the
  // direct tools only, because `npm run release -- --dry-run` still runs the script. The
  // exact word only, or `=true`: an option a tool does not know may be ignored, and then it
  // publishes. A value of `false` turns the dry run off, and npm then publishes (#865).
  const dryRun = isDryRun(words);
  if (!dryRun && !help && after(['npm', 'pnpm', 'yarn']).includes('publish')) return release('this publishes a package');
  // A release tool started by a package runner publishes for the agent (#829, #865): `npx
  // semantic-release`, and the same by `npm exec`, `pnpm dlx`, `yarn dlx` or `bun x`.
  const startedTools = [
    ...startedBy(['npx', 'bunx', 'pnpx'], []),
    ...startedBy(['npm', 'pnpm', 'yarn', 'yarnpkg'], ['exec', 'dlx', 'x']),
    ...startedBy(['bun'], ['x']),
  ];
  if (!dryRun && !help && startedTools.some((word) => RELEASE_TOOLS.has(toolName(word)))) return release('this publishes a package');
  // Another language's package tool publishes the same way (#829).
  if (!dryRun && !help) {
    for (const [program, action] of Object.entries(PUBLISH_TOOLS)) {
      if (after([program]).some((a) => action.includes(a))) return release('this publishes a package');
    }
    // `dotnet nuget push` publishes a package (#829).
    const dotnet = after(['dotnet']);
    const nuget = dotnet.indexOf('nuget');
    if (nuget !== -1 && dotnet.slice(nuget + 1).includes('push')) return release('this publishes a package');
    // `python -m twine upload` publishes a package (#829).
    const python = after(['python', 'python3', 'python2', 'py']);
    const module = python.indexOf('-m');
    if (module !== -1 && python[module + 1] === 'twine' && python.slice(module + 2).includes('upload')) return release('this publishes a package');
  }
  if (next === words.length) return null;
  spend(words.length); // the first reading is the usual one; only a further one costs
  return checkPublish(words, env, next);
}

// What a gh command posts (#391). The title of an issue or a pull request gets the title
// check `yokoten bot` runs, so plain gh can't open one CI then fails. Then the text (an
// issue, a pull request, a comment, a release note) gets the privacy check: see privacy.ts.
// The privacy check comes first: a title is checked by it too, and a leak matters more.
function checkPosted(
  words: string[],
  { env, config, cwd, from, command, titles, files }: { env: Env; config?: Partial<Pick<Config, 'privacy' | 'areas'>>; cwd: string | null; from: string | null; command: string; titles: boolean; files: CommandFiles },
): Finding | null {
  const places = findProgramPlaces(words);
  const at = ghIndex(words, places);
  if (at === -1) return hiddenPost(words, places);
  const gh = ghCommand(words, at);
  // `yokoten bot -- gh …`: a form the bot can't read gets the bot's fix, not "use the bot" (#1104).
  const viaBot = at >= 2 && words[at - 1] === '--' && words[at - 2] === 'bot';
  const leak = checkPost(gh, { env, privacy: config?.privacy, cwd, from, command, files, viaBot });
  // A form the checks can't read that also publishes, such as a release with files, says the
  // owner releases, not "use the bot" (#1104).
  if (leak && unreadPost(gh.args)) return checkPublish(words, env) ?? leak;
  if (leak || !titles) return leak;
  const [title] = checkCommandTitle(['gh', ...gh.args], config ?? {}); // `words[at]` is gh in any case
  return title ?? null;
}

// A program named by a `$` word or a backtick, such as `$G`, `${G}` or `` `echo gh` ``, followed
// by any word that may belong to a post (#1104): `G="gh issue"; $G comment 3 -b …`. The guard
// can't name the program, so it does not guess what runs; it refuses, and the bot reads the post.
export const HIDDEN_PROGRAM_FIX = `write the program by its name, such as \`python3 -c …\`; a post goes through \`yokoten bot\``;

function hiddenPost(words: string[], places: { word: string; index: number }[]): Finding | null {
  const hidden = places.find((place) => place.index >= 0 && /[$`]/.test(words[place.index] ?? '') && mayPost(words.slice(place.index + 1)));
  if (!hidden) return null;
  // Most such commands are not posts (`$PYTHON -c …`), so the fix names both ways out (DeepSeek, PR #1118).
  return finding('unreadable-command', `yokoten can't tell which program \`${words[hidden.index]}\` runs, and its words may post to GitHub`, HIDDEN_PROGRAM_FIX, {
    why: 'the privacy check reads a post before it is sent, and an unread one could hold anything',
  });
}

// The words after gh without the shell's redirects, and what a `< file` or a `<<<` feeds
// to its stdin. Only an unquoted `<` counts: `--body "<"` is text. The reader does not mark
// a here-string, so any `<<<` counts: read wrongly, it only adds text to scan.
function ghCommand(words: string[], at: number): GhCommand {
  const marks = unquotedRedirects.get(words);
  const gh: GhCommand = { args: withoutShellRedirects(words, at + 1) };
  for (let index = at + 1; index < words.length; index++) {
    if (!marks?.has(index) && !words[index].startsWith('<<<')) continue;
    const redirect = /^0?(<<<|<)(?![<>&])(.*)$/s.exec(words[index]);
    if (!redirect) continue;
    const target = redirect[2] || words[index + 1];
    if (target === undefined) continue;
    if (redirect[1] === '<<<') gh.hereString = target;
    else gh.stdinFile = target;
  }
  return gh;
}

function checkBlocked(words: string[], blockList: Record<string, string>): Finding | null {
  const programs = findPrograms(words);
  if (programs.length > MAX_PROGRAMS && Object.keys(blockList).length > 0) {
    return finding('unreadable-command', `yokoten could not read this command: it runs more than ${MAX_PROGRAMS} programs`, 'split it into simpler commands, one per call');
  }
  const name = programs.map(programName).map((program) => Object.keys(blockList).find((blocked) => blocked.toLowerCase() === program)).find((blocked) => blocked !== undefined);
  if (name === undefined) return null;
  const reason = blockList[name].trim().replace(/\.+$/, '');
  return finding('blocked-command', `\`${name}\` is blocked in this project`, 'use the project\'s own stack instead; yokoten.json "commands.block" lists what is blocked', { why: reason });
}

