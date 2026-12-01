/**
 * `files-direct listen` (files-direct-40): the program that keeps running while the Files Direct app does. It holds the connection to every device this computer remembers (the page's own
 * presence code, web/src/pairs.ts), so a phone that remembered this computer can ask to send with no link, QR code or code while no window is open. When one asks, the Files Direct window
 * opens on that meeting and asks the person, naming the phone; nothing is saved before the yes. Closing the window does not stop this. A device saved or forgotten by another run of the
 * program (the window's own, or `devices forget`) is followed within a couple of seconds, because the file of saved devices is looked at again.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Io } from './cli.ts';
import type { ProgramEvent, RoomEnv } from './room.ts';
import type { SavedBook } from './saved.ts';
import { showWindow, windowEnded } from './show.ts';
import { dataDir } from './store.ts';
import { autoLimit } from './auto-accept.ts';
import { Desk, serveDesk } from './window.ts';

export interface ListenOptions {
  app: boolean;
  noWindow: boolean;
  /** The app shows each window itself (files-direct-60): the program prints the address of the page and starts no browser. */
  shell?: boolean;
  json: boolean;
  io: Io;
  env: RoomEnv;
  book: SavedBook;
  downloads: string;
  /** The most a send from a device set to "Always accept" may total and still be saved with no question (files-direct-69). Default: the constant in shared/config.ts, or the test setting. */
  autoMax?: number;
  emit: (e: ProgramEvent) => void;
}

/** One `listen` at a time for one person: a second one would only meet "that side already has a connection" for every device. The file holds the number of the one that runs. */
function takeLock(path: string): boolean {
  try {
    const pid = Number(readFileSync(path, 'utf8'));
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
      try {
        process.kill(pid, 0);
        return false; // still running
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'EPERM') return false;
      }
    }
  } catch {
    // no lock yet
  }
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, String(process.pid), { mode: 0o600 });
  return true;
}

export async function runListen(o: ListenOptions): Promise<number> {
  const { io, book, env, emit } = o;
  const lock = join(dataDir(io.env), 'listen.pid');
  if (!takeLock(lock)) {
    io.out(o.json ? JSON.stringify({ event: 'listening', already: true, at: new Date().toISOString() }) : 'Files Direct is already waiting for the devices this computer remembers.');
    return 0;
  }
  let busy = false;
  let stopping = false;
  let current: Desk | null = null;
  let leave!: () => void;
  const left = new Promise<void>((r) => (leave = r));

  const meet = async (dev: Parameters<Parameters<SavedBook['watch']>[0]['invite']>[0], nonce: string) => {
    if (busy || stopping) return; // one meeting at a time, as a page leaves an invitation alone when it has a room open
    busy = true;
    emit({ event: 'invite', device: dev.name });
    // "Always accept from this device" (files-direct-69): with the switch on, no window is made until the person has to be asked (the send is over the limit, or the switch went off meanwhile)
    let ask!: () => void;
    const asked = new Promise<'ask'>((r) => (ask = () => r('ask')));
    // the switch is read from this computer's own file now: the device the presence code holds may have been read before the person changed it
    const auto = book.devices().find((d) => d.id === dev.id)?.always === true ? { maxBytes: o.autoMax ?? autoLimit(io.env), asking: ask, saved: (info: { device: string; files: string[]; folder: string; paths: string[] }) => emit({ event: 'auto-saved', ...info }) } : undefined;
    const desk = (current = new Desk({ env, book, downloads: o.downloads, invited: { dev, nonce }, ...(auto ? { auto } : {}) }));
    const first = auto ? await Promise.race([asked, desk.ended.then(() => 'ended' as const)]) : 'ask';
    if (first === 'ask') {
      const server = await serveDesk(desk, { idleMs: io.windowIdleMs });
      const how = { noWindow: o.noWindow, shell: Boolean(o.shell), json: o.json };
      const handle = await showWindow(server, desk, how, io);
      await desk.ended;
      windowEnded(server, how, io);
      await handle?.close();
      await server.close();
    }
    current = null;
    busy = false;
  };

  const watch = book.watch({
    invite: (dev, nonce) => void meet(dev, nonce),
    forgotten: (dev) => emit({ event: 'forgotten', device: dev.name }),
  });
  emit({ event: 'listening', devices: book.devices().length });
  // started by the app's tray program: it ends when that program does, however it ended (the tray also ends it itself when it quits)
  const parent = process.ppid;
  const watchParent = o.app
    ? setInterval(() => {
        try {
          process.kill(parent, 0);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === 'ESRCH') leave();
        }
      }, 3000)
    : null;
  const stopInterrupt = io.onInterrupt?.(() => {
    stopping = true;
    current?.abandon();
    leave();
  });
  await left;
  if (watchParent) clearInterval(watchParent);
  stopInterrupt?.();
  watch.stop();
  try {
    if (Number(readFileSync(lock, 'utf8')) === process.pid) rmSync(lock, { force: true });
  } catch {
    // already gone
  }
  return 0;
}
