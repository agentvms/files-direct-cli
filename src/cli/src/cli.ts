import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { rm, rmdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { cleanNote } from '../../shared/ask.ts';
import { formatCode } from '../../shared/code.ts';
import { cleanDeviceName } from '../../shared/pair.ts';
import { doorOf } from './door.ts';
import { TEST_LANE_HEADER } from '../../shared/config.ts';
import { PASSWORD_MAX_CHARS } from '../../shared/config.ts';
import { installBrowserParts } from './node-env.ts';
import type { WindowHandle } from './browser.ts';
import { showWindow, windowEnded } from './show.ts';
import { type GatherOptions, gather } from './gather.ts';
import { type Launch, type MenuEffects, MenuUnsupported, installMenu, menuStatus, removeMenu } from './menu.ts';
import { nodeEffects } from './menu-node.ts';
import { Desk, serveDesk } from './window.ts';
import { PairHost, guessComputerName, programView } from './pair-host.ts';
import { runListen } from './listen.ts';
import { SavedBook } from './saved.ts';
import { receiveSaved, runDevices } from './saved-run.ts';
import { DECLINE_FILE, dataDir, dataLeftovers, devicesFile } from './store.ts';
import { type PlaceEffects, addDecline, decidePlace, locationKey, menuItem, nodePlaceEffects, placeFacts, startMove } from './place.ts';
import { BUILT_UPDATE_KEY, VERSION, installLine, originFrom, roomEnv } from './config.ts';
import { type AppInfo, MAC_APP, readAppInfo, removeApp, stagingBeside, startInstaller, startSwap, stageMacUpdate, tidyUpdates, updateFolder } from './app-install.ts';
import { UpdateRefused, checkForUpdate, downloadUpdate, refusalText } from './update.ts';
import { collect } from './fs-source.ts';
import { etaText, size } from './format.ts';
import { terminalQr } from './qr.ts';
import { type ProgramEvent, type Result, ask, receive, send } from './room.ts';
import { EXIT, reasonText, waitText } from './words.ts';
import { Refused } from './safe-path.ts';

export { doorOf };

export interface Io {
  out(text: string): void;
  err(text: string): void;
  /** The terminal can draw progress in place and colours. */
  tty: boolean;
  env: Record<string, string | undefined>;
  /** Signals: the first one cancels the transfer, the second leaves at once. */
  onInterrupt?(handler: () => void): () => void;
  /** This program's own two paths (node and its file): what `menu install` writes into the menu entry. */
  program?: Launch;
  /** The machine the menu steps run on (a test brings a made-up one). */
  menu?: MenuEffects;
  /** Shows the window's page. Without it, the program starts an app-style window of a browser that is already on the computer. */
  window?: (url: string) => Promise<WindowHandle | null>;
  /** How the programs of one right-click find each other (a test makes it short). */
  gather?: GatherOptions;
  /** How long the window's page may stay silent before the window counts as closed, in ms. */
  windowIdleMs?: number;
  /** Starts the real run for `open --detach` (a test brings its own). */
  spawn?: typeof spawn;
  /** The paths the app's launcher hands over on the standard input for `open --paths-stdin`, separated by NUL bytes. Without it: this process's own standard input. */
  stdin?: () => Promise<Uint8Array>;
  /** The computer the Mac app's "move to Applications" looks at and copies on (a test brings a made-up one). */
  place?: PlaceEffects;
  /** What a test changes about updates: the site's answers, the key, the kind of app it is, where files go. */
  update?: { fetch?: typeof fetch; key?: string; info?: AppInfo | null; dir?: string; platform?: string };
}

export const USAGE = `Files Direct: send and receive files and folders from a terminal or a script, with no browser.

Usage:
  files-direct send <file or folder>... [--password <word>] [--allow-code] [--timeout <minutes>] [--json]
  files-direct receive <link or nine-digit code> [--to <folder>] [--max-size <size>] [--overwrite] [--password <word>] [--remember [--name <name>]] [--json]
  files-direct receive --saved [--to <folder>] [--max-size <size>] [--overwrite] [--timeout <minutes>] [--json]
  files-direct devices [forget <number or name> | always <number or name> on|off] [--json]
  files-direct ask [--note <text>] [--to <folder>] [--timeout <minutes>] [--max-size <size>] [--max-files <number>] [--allow-code] [--password <word>] [--json]
  files-direct open [<file or folder>...] [--to <folder>] [--no-window]   open the Files Direct window (what the right-click menu runs)
  files-direct listen [--json]                      keep running and open the window when a device this computer remembers asks to send (what the Files Direct app's tray does)
  files-direct menu install | remove | status      add or take out "Send with Files Direct" in Finder (Mac) or File Explorer (Windows)
  files-direct update check | install [--json]      for the Files Direct app: look for a newer version, or install it (checked against our own key first)
  files-direct app remove                           for the Files Direct app on a Mac: take out its menu entry and every folder it made
  files-direct app place [--original <path>] [--json]   for the Files Direct app on a Mac: say whether it should offer to move itself to Applications (and where to)
  files-direct app decline [--original <path>]      for the Files Direct app on a Mac: remember that it was asked about this place and the answer was "Not now"
  files-direct app move --wait-for <process> [--original <path>] [--json]   for the Files Direct app on a Mac: copy it into Applications, then open that copy once the app has quit
  files-direct mcp [--allow <folder>]...        run as a local MCP server for an assistant (talks over stdin and stdout)
  files-direct version

Send prints a link, a nine-digit code and a QR code, then waits for the other device. Receiving a link or code is the yes: the program lists
what is offered, then takes it, straight to disk, checking every block and every file. It never replaces a file unless you say --overwrite.
A person who types the sender's nine-digit code is turned away unless you start the sender with --allow-code (a code can be guessed; a link cannot).

Ask opens a room that asks for files, and prints a link, a nine-digit code and a QR code like send. The person who opens it sees that they are being asked, by
what kind of device, and your note (--note, up to 200 characters, shown only to them), and chooses the files. They go straight to --to (default: this folder), checked
like any transfer. The ask is the yes: nothing is replaced, and an offer over --max-size or --max-files (default 1000) is refused. The run ends after the first batch
is saved, or after --timeout minutes (default 30) when no files have started to arrive. Keep it running until then: nothing is stored on our servers.

Open shows a small window with the link, a QR code and the nine-digit code for what you named, and then the progress; Cancel there sends nothing. With no files it opens on a start
page where you can ask someone for files or receive by link or code. What the window receives is saved in your Downloads folder, or in --to. Nothing leaves your computer until the
other device has joined and you see it accept. --no-window prints the window's address (for this computer only) instead of opening it. --shell-window (the Files Direct app) prints it as one line for the app to show in its own window.

Menu install adds the entry for you only, with no administrator: on a Mac a Quick Action in ~/Library/Services, on Windows the entry for files and folders (under "Show more
options" on Windows 11) and a Send to shortcut. Run menu remove before you uninstall the program: it takes out exactly what install put in.

Remembering a device: add --remember to receive. Once the other device is connected, this computer asks it to remember it (the other person is asked, and sees the name you give with --name,
default this computer's own name; it is kept only on the two devices). It also says yes when the other device asks. From then on, the other device offers "Send to <name>" while this computer is
waiting, with no link or code: files-direct receive --saved waits for it, takes one batch by the same rules as receive, and ends. devices lists what this computer remembers (kept in one file in
your own data folder, readable by you only); devices forget <number or name> ends it here and on the other device. devices always <number or name> on|off sets "Always accept from this device" for the Files Direct app
(off for every device until you turn it on): while the app runs, a send of 200 MB or less from that device is saved with no question and a notice names the device and the files; a bigger one is asked about first.

--json prints one JSON object per line instead of text, and ends with {"event":"finished"} or {"event":"failed","reason":"..."}.
Exit status: 0 done, 2 the command was typed wrong, 3 the other side said no (or, for ask, sent nothing in time), 4 could not get in, 5 a limit (wait and try again),
6 out of date, 7 cancelled, 8 the transfer broke, 9 refused by a rule (too big, would replace a file, path not allowed), 1 anything else.

--site <address> or FILES_DIRECT_ORIGIN names the site (the address this program was built with is the default).
`;

/** "500MB", "2 GB", "1.5GiB", or a plain number of bytes. Null when it is not a size. */
export function parseSize(text: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([kmgt]?i?b?)\s*$/i.exec(text);
  if (!m) return null;
  const unit = m[2]!.toLowerCase();
  const bin = unit.includes('i');
  const k = bin ? 1024 : 1000;
  const power = unit.startsWith('k') ? 1 : unit.startsWith('m') ? 2 : unit.startsWith('g') ? 3 : unit.startsWith('t') ? 4 : 0;
  return Math.round(Number(m[1]) * k ** power);
}

function describe(e: ProgramEvent, tty: boolean): string | null {
  switch (e.event) {
    case 'room':
      return '';
    case 'knock':
      return e.allowed ? 'Someone typed the code and was let in (--allow-code).' : 'Someone typed the code. They were turned away, because this sender has nobody at the keyboard. Start it with --allow-code to let a code in, or share the link.';
    case 'knocking':
      return 'Waiting for the sender to let you in…';
    case 'joined':
      return `Connected with ${e.device}.`;
    case 'connected':
      return e.route === 'relay' ? 'Connected through our servers.' : 'Connected directly.';
    case 'offered':
      return `Offered: ${e.files === 1 ? '1 file' : e.files + ' files'} (${size(e.bytes)})\n${e.names.slice(0, 20).map((n) => `  ${n.name} (${size(n.size)})`).join('\n')}${e.names.length > 20 ? `\n  … and ${e.files - 20} more` : ''}`;
    case 'accepted':
      return 'Taking it.';
    case 'progress':
      return tty ? null : null;
    case 'file':
      return e.path ? `Saved ${e.path}` : `Sent ${e.name}`;
    case 'skipped':
      return `Left out ${e.path}: ${e.reason === 'link' ? 'it is a link' : e.reason === 'protected' ? 'it holds keys or passwords' : 'it is not a regular file'}.`;
    case 'wait':
      return `Wait ${waitText(e.seconds)} before trying again.`;
    case 'meter':
      return `Through our servers: ${(e.used / 1e9).toFixed(1)} of ${(e.free / 1e9).toFixed(0)} GB of the free amount used.`;
    case 'paused':
      return e.by === 'this' ? 'Paused.' : 'The other side paused the transfer.';
    case 'resumed':
      return 'Carrying on.';
    case 'remember':
      return e.state === 'offered'
        ? 'Asking the other device to remember this computer…'
        : e.state === 'asked'
          ? 'The other device asked to be remembered. Saying yes (--remember).'
          : e.state === 'saved'
            ? `Remembered ${e.name ?? 'the other device'}. It can now ask to send to this computer with no link or code: files-direct receive --saved`
            : rememberFailed(e.why);
    case 'invite':
      return `${e.device} asks to send.`;
    case 'listening':
      return `Waiting for a device this computer remembers (${e.devices}).`;
    case 'forgotten':
      return `${e.device} forgot this computer, so it is no longer kept here.`;
    case 'auto-saved':
      return `Saved ${e.files.length === 1 ? e.files[0] : e.files.length + ' files'} from ${e.device} to ${e.folder} (always accepted from this device).`;
    case 'finished':
      return null;
    case 'failed':
      return null;
  }
}

function rememberFailed(why: string | undefined): string {
  switch (why) {
    case 'declined':
      return 'The other device said no thanks. Nothing was saved.';
    case 'full':
      return 'This computer or the other device already remembers 10 devices. Forget one (files-direct devices forget), then try again.';
    case 'busy':
      return 'Both sides asked at once, so neither went on. Try again.';
    case 'timed-out':
      return 'No answer, so nothing was saved.';
    default:
      return 'That did not work, so nothing was saved.';
  }
}

function bar(done: number, total: number, speed: number, eta: number | null, file: string): string {
  const pct = total > 0 ? Math.floor((done / total) * 100) : 100;
  const left = etaText(eta);
  return `${String(pct).padStart(3)}%  ${size(done)} of ${size(total)}  ${size(speed)}/s${left}  ${file}`;
}

/** Runs one command and resolves its exit status. */
export async function runCli(argv: string[], io: Io): Promise<number> {
  const [command, ...rest] = argv;
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    io.out(USAGE);
    return command ? 0 : 2;
  }
  if (command === 'version' || command === '--version') {
    io.out(VERSION);
    return 0;
  }
  if (command !== 'send' && command !== 'receive' && command !== 'ask' && command !== 'open' && command !== 'menu' && command !== 'update' && command !== 'app' && command !== 'devices' && command !== 'listen') {
    io.err(`Unknown command "${command}". Run files-direct help.`);
    return 2;
  }
  let args;
  try {
    args = parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        json: { type: 'boolean' },
        site: { type: 'string' },
        password: { type: 'string' },
        'allow-code': { type: 'boolean' },
        timeout: { type: 'string' },
        to: { type: 'string' },
        'max-size': { type: 'string' },
        'max-files': { type: 'string' },
        note: { type: 'string' },
        overwrite: { type: 'boolean' },
        qr: { type: 'boolean' },
        gather: { type: 'boolean' },
        detach: { type: 'boolean' },
        'no-window': { type: 'boolean' },
        'shell-window': { type: 'boolean' },
        'no-qr': { type: 'boolean' },
        app: { type: 'boolean' },
        'paths-stdin': { type: 'boolean' },
        launcher: { type: 'string' },
        'wait-for': { type: 'string' },
        original: { type: 'string' },
        saved: { type: 'boolean' },
        remember: { type: 'boolean' },
        name: { type: 'string' },
      },
    });
  } catch (e) {
    io.err((e as Error).message + '. Run files-direct help.');
    return 2;
  }
  const v = args.values;
  const json = Boolean(v.json);
  const usage = (text: string) => {
    if (json) io.out(JSON.stringify({ event: 'failed', reason: 'usage', message: text }));
    else io.err(text + ' Run files-direct help.');
    return 2;
  };
  if (v['shell-window'] && (command !== 'open' && command !== 'listen')) return usage('--shell-window is for open and listen.');
  if (v['shell-window'] && v['no-window']) return usage('--shell-window shows the window in the app, and --no-window shows none: choose one.');
  if (command === 'menu') return runMenu(args.positionals, io, { app: Boolean(v.app), launcher: v.launcher });
  if (command === 'app') return runApp(args.positionals, io, { json, original: v.original, waitFor: v['wait-for'] });
  if (command === 'open' && v.detach) return detach(rest, io);
  const origin = originFrom(v.site, io.env);
  const lane0 = io.env.FD_TEST_LANE_TOKEN;
  const headers0 = lane0 ? { [TEST_LANE_HEADER]: lane0 } : undefined;
  if (command === 'devices') {
    // listing needs no site; forgetting tells the site that the pair is over
    if (!origin && args.positionals[0] === 'forget') return usage('No site address: pass --site <address> or set FILES_DIRECT_ORIGIN.');
    return runDevices(args.positionals, new SavedBook(devicesFile(io.env), { origin: origin ?? '', headers: headers0 }), io, json);
  }
  if (!origin) return usage('No site address: pass --site <address> or set FILES_DIRECT_ORIGIN.');
  if (command === 'update') return runUpdate(args.positionals, { json, waitFor: v['wait-for'] }, io, origin);
  const password = v.password ?? io.env.FILES_DIRECT_PASSWORD;
  if (password !== undefined && (password.length === 0 || password.length > PASSWORD_MAX_CHARS)) return usage(`The password must be 1 to ${PASSWORD_MAX_CHARS} characters.`);
  const lane = io.env.FD_TEST_LANE_TOKEN; // a check on the live site marks its rooms as tests (docs/TEST-LANE.md)
  const headers = lane ? { [TEST_LANE_HEADER]: lane } : undefined;

  const emit = (e: ProgramEvent) => {
    if (json) return io.out(JSON.stringify({ ...e, at: new Date().toISOString() }));
    if (e.event === 'room') {
      io.out(`Link:  ${e.link}\nCode:  ${formatCode(e.code)}${e.password ? '\nA password is set. The other person will be asked for it.' : ''}`);
      const waiting = command === 'ask' ? 'Waiting for someone to open it and send files. Keep this running until they arrive: nothing is stored on our servers.' : 'Waiting for the other device…';
      if ((io.tty && !v['no-qr']) || v.qr) io.out('\n' + terminalQr(e.link) + '\nScan with a phone camera, or share the link or code.\n' + waiting);
      else io.out(waiting);
      return;
    }
    if (e.event === 'progress') {
      if (io.tty) io.out('\r' + bar(e.done, e.total, e.speed, e.eta, e.file).slice(0, 110).padEnd(110) + '\r');
      return;
    }
    const line = describe(e, io.tty);
    if (line) io.out((io.tty ? '\x1b[2K' : '') + line);
  };

  installBrowserParts();
  if (command === 'listen') return runListen({ app: Boolean(v.app), noWindow: Boolean(v['no-window']), shell: Boolean(v['shell-window']), json, io, env: await roomEnv(origin, headers, true, Boolean(v.app)), book: new SavedBook(devicesFile(io.env), { origin, headers }), downloads: resolve(v.to ?? join(io.env.HOME ?? io.env.USERPROFILE ?? homedir(), 'Downloads')), emit });
  if (command === 'open') return runOpen(args.positionals, { gather: Boolean(v.gather), noWindow: Boolean(v['no-window']), shell: Boolean(v['shell-window']), to: v.to, json, pathsStdin: Boolean(v['paths-stdin']) }, io, await roomEnv(origin, headers, true, Boolean(v.app)), usage);
  const env = await roomEnv(origin, headers);
  let run: { done: Promise<Result>; cancel(): void };
  if (command === 'send') {
    if (args.positionals.length === 0) return usage('Name at least one file or folder to send.');
    let picked;
    try {
      picked = await collect(args.positionals.map((p) => resolve(p)));
    } catch (e) {
      if (e instanceof Refused) return usage(e.message);
      throw e;
    }
    const minutes = v.timeout === undefined ? 30 : Number(v.timeout);
    if (!Number.isFinite(minutes) || minutes < 0) return usage('--timeout takes a number of minutes (0 waits for ever).');
    run = send(env, { files: picked.files, skipped: picked.skipped, password, allowCode: Boolean(v['allow-code']), waitMs: minutes * 60_000 }, emit);
    if (!json) io.out(`Sending ${picked.files.length === 1 ? '1 file' : picked.files.length + ' files'} (${size(picked.files.reduce((n, f) => n + f.size, 0))}).`);
  } else if (command === 'ask') {
    if (args.positionals.length > 0) return usage('Ask takes no file names. Say what you need with --note.');
    const minutes = v.timeout === undefined ? 30 : Number(v.timeout);
    if (!Number.isFinite(minutes) || minutes < 0) return usage('--timeout takes a number of minutes (0 waits for ever).');
    let maxSize: number | undefined;
    if (v['max-size'] !== undefined) {
      const n = parseSize(v['max-size']);
      if (n === null) return usage('--max-size takes a size such as 500MB or 2GB.');
      maxSize = n;
    }
    const maxFiles = v['max-files'] === undefined ? 1000 : Number(v['max-files']);
    if (!Number.isInteger(maxFiles) || maxFiles < 1) return usage('--max-files takes a whole number of files, 1 or more.');
    run = ask(env, { note: v.note, dest: resolve(v.to ?? '.'), maxSize, maxFiles, password, allowCode: Boolean(v['allow-code']), waitMs: minutes * 60_000 }, emit);
    if (!json) io.out('Asking for files' + (cleanNote(v.note ?? '') ? `: "${cleanNote(v.note ?? '')}"` : '') + '.');
  } else if (v.saved) {
    if (args.positionals.length > 0 || v.remember) return usage('--saved waits for a device this computer remembers: it takes no link or code, and no --remember.');
    const book = new SavedBook(devicesFile(io.env), { origin, headers });
    if (book.devices().length === 0) return usage('This computer remembers no devices. Remember one first: files-direct receive <link> --remember.');
    const minutes = v.timeout === undefined ? 30 : Number(v.timeout);
    if (!Number.isFinite(minutes) || minutes < 0) return usage('--timeout takes a number of minutes (0 waits for ever).');
    let maxSize: number | undefined;
    if (v['max-size'] !== undefined) {
      const n = parseSize(v['max-size']);
      if (n === null) return usage('--max-size takes a size such as 500MB or 2GB.');
      maxSize = n;
    }
    run = receiveSaved(env, book, { dest: resolve(v.to ?? '.'), maxSize, overwrite: Boolean(v.overwrite), minutes, emit });
    if (!json) io.out('Waiting for a device this computer remembers to ask to send. Keep this running until it does.');
  } else {
    if (v.name !== undefined && !v.remember) return usage('--name goes with --remember.');
    const [what] = args.positionals;
    if (!what || args.positionals.length > 1) return usage('Give the link or the nine-digit code of one room.');
    const door = doorOf(what, origin);
    if (!door) return usage('That is not a link from this site or a nine-digit code.');
    let maxSize: number | undefined;
    if (v['max-size'] !== undefined) {
      const n = parseSize(v['max-size']);
      if (n === null) return usage('--max-size takes a size such as 500MB or 2GB.');
      maxSize = n;
    }
    let pair: PairHost | undefined;
    if (v.remember) {
      const book = new SavedBook(devicesFile(io.env), { origin, headers });
      const name = v.name === undefined ? undefined : cleanDeviceName(v.name);
      if (v.name !== undefined && !name) return usage('--name needs a name.');
      pair = new PairHost({ kv: book.kv, where: book.where, guess: guessComputerName, view: programView({ offer: true, accept: true, name, say: (n) => emit({ event: 'remember', ...n }) }) });
    }
    run = receive(env, { target: door, dest: resolve(v.to ?? '.'), maxSize, overwrite: Boolean(v.overwrite), password, pair }, emit);
  }
  const stop = io.onInterrupt?.(() => run.cancel());
  const result: Result = await run.done;
  stop?.();
  if (io.tty && !json) io.out('\x1b[2K');
  if (result.outcome === 'finished') {
    if (!json) io.out(reasonText('finished'));
  } else if (!json) io.err(result.message);
  return EXIT[result.outcome];
}

const MENU_USAGE = 'Say what to do: menu install, menu remove or menu status.';

async function runMenu(words: string[], io: Io, o: { app: boolean; launcher?: string } = { app: false }): Promise<number> {
  const [what, ...extra] = words;
  if ((what !== 'install' && what !== 'remove' && what !== 'status') || extra.length > 0) {
    io.err(MENU_USAGE + ' Run files-direct help.');
    return 2;
  }
  const fx = io.menu ?? nodeEffects(io.env);
  try {
    if (what === 'status') {
      const s = await menuStatus(fx);
      for (const l of s.lines) io.out(l);
      return s.installed ? 0 : 1;
    }
    if (what === 'remove') {
      const gone = await removeMenu(fx);
      for (const l of gone.length ? gone : ['There was nothing to remove.']) io.out(l);
      return 0;
    }
    if (!io.program) {
      io.err('This program does not know where it is installed, so it cannot write a menu entry.');
      return 1;
    }
    if (o.launcher !== undefined && !/^(?:[A-Za-z]:\\|\/)/.test(o.launcher)) {
      io.err('--launcher takes the full path of the Files Direct launcher program.');
      return 2;
    }
    for (const l of await installMenu({ ...io.program, ...(o.app ? { app: true } : {}), ...(o.launcher === undefined ? {} : { launcher: o.launcher }) }, fx)) io.out(l);
    // the app has just started (after an update too): what an earlier update left in the temporary space is not needed any more (what is fresh may be this very update's)
    if (o.app) await tidyUpdates(io.update?.dir ?? updateFolder(tmpdir()));
    io.out(fx.platform === 'darwin' ? 'In Finder: right-click files or a folder, then choose Quick Actions, then "Send with Files Direct".' : 'In File Explorer: right-click files or a folder. On Windows 11 the entry is under "Show more options". Or choose Send to, then "Files Direct".');
    io.out('Before you uninstall this program, run: files-direct menu remove');
    return 0;
  } catch (e) {
    io.err(e instanceof MenuUnsupported || e instanceof Error ? e.message : String(e));
    return 1;
  }
}

async function runOpen(
  given: string[],
  o: { gather: boolean; noWindow: boolean; shell: boolean; to?: string; json: boolean; pathsStdin?: boolean },
  io: Io,
  env: Awaited<ReturnType<typeof roomEnv>>,
  usage: (text: string) => number,
): Promise<number> {
  let paths = given;
  if (o.pathsStdin) {
    // the Windows launcher hands the chosen paths over here, one after another, each ended by a NUL byte (a path cannot hold one): nothing is ever pasted into a command line
    if (given.length > 0) return usage('--paths-stdin takes the paths on the standard input, not on the command line.');
    const bytes = await (io.stdin ?? readStdin)();
    paths = Buffer.from(bytes).toString('utf8').split('\0').filter((p) => p.length > 0);
    if (paths.length === 0) return usage('No path came on the standard input.');
  }
  if (o.gather) {
    if (paths.length !== 1) return usage('--gather takes the one file or folder this program was started for.');
    const all = await gather(resolve(paths[0]!), io.gather);
    if (all === null) return 0; // handed to the program that leads this right-click
    paths = all;
  }
  let picked;
  if (paths.length > 0) {
    try {
      picked = await collect(paths.map((p) => resolve(p)));
    } catch (e) {
      if (e instanceof Refused) return usage(e.message);
      throw e;
    }
    if (picked.files.length === 0) {
      io.err(reasonText('nothing_to_send'));
      return EXIT.nothing_to_send;
    }
  }
  const downloads = resolve(o.to ?? join(io.env.HOME ?? io.env.USERPROFILE ?? homedir(), 'Downloads'));
  const desk = new Desk({ env, downloads, picked, book: new SavedBook(devicesFile(io.env), { origin: env.origin, headers: env.headers }) });
  const server = await serveDesk(desk, { idleMs: io.windowIdleMs });
  const stopInterrupt = io.onInterrupt?.(() => desk.abandon());
  const handle = await showWindow(server, desk, o, io);
  const code = await desk.ended;
  windowEnded(server, o, io);
  stopInterrupt?.();
  await handle?.close();
  await server.close();
  return code;
}

/**
 * `open --detach`: what the Windows menu entries run. Node is a console program, so Windows shows a console window for it; the real run (the window, the
 * room, the transfer) is started again here as a child with no window of its own, and this process ends at once. The child gets the same arguments minus --detach.
 */
function detach(rest: string[], io: Io): number {
  if (!io.program) {
    io.err('This program does not know where it is installed, so it cannot start the window.');
    return 1;
  }
  const end = rest.indexOf('--');
  const head = (end < 0 ? rest : rest.slice(0, end)).filter((a) => a !== '--detach');
  const args = [...head, ...(end < 0 ? [] : rest.slice(end))];
  const child = (io.spawn ?? spawn)(io.program.node, [io.program.script, 'open', ...args], { detached: true, windowsHide: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
  return 0;
}

async function readStdin(): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

/** "app remove": for the Mac app, which has no uninstaller of its own. Takes out the Quick Action and every folder and file the app made. */
async function runApp(words: string[], io: Io, o: { json: boolean; original?: string; waitFor?: string }): Promise<number> {
  if (words[0] === 'place' || words[0] === 'decline' || words[0] === 'move') return runPlace(words, io, o);
  if (words[0] !== 'remove' || words.length !== 1) {
    io.err('Say what to do: app remove, app place, app decline or app move. Run files-direct help.');
    return 2;
  }
  const fx = io.menu ?? nodeEffects(io.env);
  try {
    const bundle = io.update && 'info' in io.update ? io.update.info?.bundle : io.program ? readAppInfo(io.program.script)?.bundle : undefined;
    const data = dataLeftovers(io.env);
    const gone = await removeApp(fx, [io.update?.dir ?? updateFolder(tmpdir()), ...(await stagingBeside(bundle)), ...data.paths]);
    if (data.folder && (await rmdir(data.folder).then(() => true, () => false))) gone.push('Removed ' + data.folder + '.');
    for (const l of gone.length ? gone : ['There was nothing to remove.']) io.out(l);
    return 0;
  } catch (e) {
    io.err(e instanceof Error ? e.message : String(e));
    return 1;
  }
}

/**
 * "app place", "app decline" and "app move": the Mac app offering to move itself to Applications. The menu-bar program asks "place" at every start, shows the question when the answer
 * is yes, and then says "move" (the person chose Move to Applications) or "decline" (Not now). The rules are in cli/src/place.ts. --original is where the system says a translocated
 * copy really is.
 */
async function runPlace(words: string[], io: Io, o: { json: boolean; original?: string; waitFor?: string }): Promise<number> {
  const what = words[0] as 'place' | 'decline' | 'move';
  const say = (e: Record<string, unknown>, text: string) => io.out(o.json ? JSON.stringify({ event: 'place', ...e, at: new Date().toISOString() }) : text);
  const fail = (reason: string, text: string, code = 1) => {
    if (o.json) io.out(JSON.stringify({ event: 'failed', reason, message: text, at: new Date().toISOString() }));
    else io.err(text);
    return code;
  };
  if (words.length !== 1) return fail('usage', 'Say what to do: app place, app decline or app move. Run files-direct help.', 2);
  const bundle = io.update && 'info' in io.update ? io.update.info?.bundle : io.program ? readAppInfo(io.program.script)?.bundle : undefined;
  if (!bundle) return fail('place_not_app', 'Only the Files Direct app on a Mac moves itself to Applications.');
  // the path comes from the menu-bar program, which asked the system; it must still look like this app
  if (o.original !== undefined && (!o.original.startsWith('/') || o.original.includes('\0') || !o.original.endsWith('/' + MAC_APP))) return fail('usage', '--original takes the full path of Files Direct.app.', 2);
  const fx = io.place ?? nodePlaceEffects(io.env);
  const folder = dataDir(io.env);
  const file = join(folder, DECLINE_FILE);
  try {
    const f = await placeFacts(fx, folder, { bundle, ...(o.original === undefined ? {} : { original: o.original }) });
    if (what === 'decline') {
      await fx.write(file, addDecline(await fx.read(file), locationKey(f)));
      say({ declined: locationKey(f) }, 'Noted: Files Direct will not ask again about moving from this place.');
      return 0;
    }
    if (what === 'place') {
      const p = decidePlace(f);
      const item = menuItem(f);
      say({ ...p, ...(item ? { menuItem: item } : {}) }, p.ask ? 'Files Direct can move itself to ' + p.target + '.' : 'Files Direct does not need to move (' + p.reason + ').');
      return 0;
    }
    // the person said yes, so an earlier "Not now" no longer counts
    const place = decidePlace({ ...f, declined: [] });
    if (!place.ask) return fail('move_not_needed', 'Files Direct is already where it should be (' + place.reason + ').');
    const pid = Number(o.waitFor);
    if (!Number.isInteger(pid) || pid < 1) return fail('usage', 'app move takes --wait-for <the number of the running Files Direct>.', 2);
    const staged = await fx.stage(place.source, dirname(place.target));
    startMove({ pid, place, staged, spawnFn: io.spawn });
    say({ state: 'moving', target: place.target, ...(place.eject ? { eject: place.eject } : {}) }, 'Files Direct is moving to ' + place.target + ' and will open again.');
    return 0;
  } catch (e) {
    return fail('place_failed', e instanceof Error ? e.message : String(e));
  }
}

/** "update check" and "update install", for the Files Direct app only. The rules are in cli/src/update.ts. */
async function runUpdate(words: string[], o: { json: boolean; waitFor?: string }, io: Io, origin: string): Promise<number> {
  const what = words[0];
  const say = (e: Record<string, unknown>, text: string) => io.out(o.json ? JSON.stringify({ event: 'update', ...e, at: new Date().toISOString() }) : text);
  const fail = (reason: string, text: string) => {
    if (o.json) io.out(JSON.stringify({ event: 'failed', reason, message: text, at: new Date().toISOString() }));
    else io.err(text);
    return 1;
  };
  if ((what !== 'check' && what !== 'install') || words.length !== 1) {
    io.err('Say what to do: update check or update install. Run files-direct help.');
    return 2;
  }
  const info = io.update && 'info' in io.update ? io.update.info : io.program ? readAppInfo(io.program.script) : null;
  if (!info) return fail('update_not_app', 'Only the Files Direct app updates itself. This program is updated with: ' + installLine(origin));
  try {
    const found = await checkForUpdate({ origin, current: VERSION, target: info.target, key: io.update?.key ?? BUILT_UPDATE_KEY, fetch: io.update?.fetch });
    if (found.state === 'current') {
      say({ state: 'current', version: found.version }, 'Files Direct ' + found.version + ' is the newest version.');
      return 0;
    }
    if (what === 'check') {
      say({ state: 'available', version: found.version, size: found.file.size }, 'Files Direct ' + found.version + ' is ready to install (' + size(found.file.size) + ').');
      return 0;
    }
    say({ state: 'downloading', version: found.version, size: found.file.size }, 'Downloading Files Direct ' + found.version + '…');
    const dir = io.update?.dir ?? updateFolder(tmpdir());
    const file = await downloadUpdate({ origin, file: found.file, dir, fetch: io.update?.fetch });
    const platform = io.update?.platform ?? process.platform;
    if (platform === 'win32') {
      startInstaller(file, io.spawn);
    } else {
      if (!info.bundle) return fail('update_not_app', 'This copy of the app does not know where it is installed.');
      const pid = Number(o.waitFor);
      if (!Number.isInteger(pid) || pid < 1) return fail('usage', 'update install needs --wait-for <the number of the menu-bar program>, which the swap waits for.');
      const staged = await stageMacUpdate({ archive: file, bundle: info.bundle, feed: found }).finally(() => rm(file, { force: true })); // unpacked, or refused: the downloaded file is not needed any more
      startSwap({ pid, bundle: info.bundle, newBundle: staged.bundle, stage: staged.stage, spawnFn: io.spawn });
    }
    say({ state: 'restarting', version: found.version }, 'Files Direct ' + found.version + ' is checked and will start in a moment.');
    return 0;
  } catch (e) {
    if (e instanceof UpdateRefused) return fail('update_' + e.reason, refusalText(e));
    return fail('update_failed', e instanceof Error ? e.message : 'The update did not work.');
  }
}
