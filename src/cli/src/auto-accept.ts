/**
 * "Always accept from this device" (files-direct-69, fd-88s): when the listener takes a send from a saved device with no question. Only the desktop program does this, and only in the meeting
 * of a saved device (cli/src/window.ts `startSaved`): the switch is read from the program's own file of saved devices, never from anything the other device says.
 */
import { AUTO_ACCEPT_MAX_BYTES } from '../../shared/config.ts';

/** 'auto': take it with no question. 'over': the switch is on but the send is bigger than the limit, so the person is asked and told why. 'ask': the switch is off, as for every device before this update. */
export type AutoDecision = 'auto' | 'over' | 'ask';

export const autoDecision = (always: boolean | undefined, bytes: number, limit: number): AutoDecision => (always !== true ? 'ask' : bytes <= limit ? 'auto' : 'over');

/** The limit in bytes. The team changes the constant; FILES_DIRECT_AUTO_ACCEPT_MAX (a whole number of bytes) is for tests, so they need not move 200 MB. Anything else in it is ignored. */
export const autoLimit = (env: Record<string, string | undefined>): number => {
  const v = env.FILES_DIRECT_AUTO_ACCEPT_MAX;
  return v !== undefined && /^\d+$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v) : AUTO_ACCEPT_MAX_BYTES;
};
