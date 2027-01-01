// ── the four job threads of the road ──────────────────────────────────────
// Four threads run the length of the road (job rework v2, docs/MISSIONS.md):
// the Quiet Line (Ilse Marrow), Hester's crews, the Survey (Noor Haddad) and
// the Account (Kellern Recovery). Their steps are jobs at places she can fly
// to (content/road.ts), and two favours (content/favours.ts): Brook's crate is
// the Quiet Line's first, Dov's recorder the Survey's. Every job on the road
// leaves `job_<id>_<answer>` and `job_<id>_<won|lost|declined|ignored>` flags
// (sim/stage.ts), and a step counts when its job was won; a favour counts when
// it made her its friend. Everything here is read off the flags, so it
// survives a save and a reload with nothing new to keep. (Until 1 January 2027
// the strangers' errands were steps too; they left the road, docs/PLAN.md CALM.)

import { FAVOUR_BY_SIT } from '../content/favours';

export type ThreadId = 'line' | 'crews' | 'survey' | 'account';

export interface Thread {
  id: ThreadId;
  name: string;
  contact: string;
  /** Its jobs, in the order the road deals them. */
  jobs: string[];
}

export const THREADS: Thread[] = [
  { id: 'line', name: 'Quiet Line', contact: 'Ilse Marrow', jobs: ['crate', 'the_witness'] },
  { id: 'crews', name: 'Hester’s crews', contact: 'Hester Vane', jobs: ['pirate_toll', 'missing_shift', 'last_shift'] },
  { id: 'survey', name: 'The Survey Office', contact: 'a Survey Office scientist', jobs: ['recorder', 'voice_wire', 'ring_centre'] },
  { id: 'account', name: 'The Account', contact: 'Kellern Recovery · Accounts', jobs: ['wanted', 'recovery_order'] },
];

const THREAD_BY_ID = Object.fromEntries(THREADS.map((t) => [t.id, t])) as Record<ThreadId, Thread>;

/**
 * The breach debt the Account starts from: the opening's bill, 800 CR (sim/contract.ts `owed`; a test keeps them equal). Each of
 * its jobs won takes its share off, to nothing at the second. Refusing adds nothing.
 */
export const ACCOUNT_DEBT = 800;
export const DEBT_TAKES: Record<string, number> = { wanted: 400, recovery_order: 400 };

/** A flag test; a set is used as it is, since this runs every step on the road (sim/evidence.ts `derive`). */
const has = (flags: Iterable<string>) => { const f = flags instanceof Set ? flags : new Set(flags); return (x: string) => f.has(x); };

/** Answers that settle a job some other way: sold, reported, warned off or stripped. Won like that, a job is not a step of its thread. */
const ASIDE = ['sell', 'tell', 'warn', 'strip', 'rob'];

/** Whether a job was won for its thread: taken on and done, not settled aside. A favour: it made her its friend. */
const stepWon = (flags: Iterable<string>, job: string): boolean => {
  const h = has(flags), fav = FAVOUR_BY_SIT.get(job);
  return fav ? h(fav.friend) : h(`job_${job}_won`) && !ASIDE.some((a) => h(`job_${job}_${a}`));
};

/** Jobs of a thread won. */
export function won(flags: Iterable<string>, id: ThreadId): number {
  const list = flags instanceof Set ? flags : new Set(flags);
  return THREAD_BY_ID[id].jobs.filter((j) => stepWon(list, j)).length;
}

/** A thread's count, as its payoffs read it: its steps won. */
export function count(flags: Iterable<string>, id: ThreadId): number {
  return won(flags, id);
}

/** Whether the Account has called yet: any of its jobs offered. */
export const accountCalled = (flags: Iterable<string>): boolean => { const list = [...flags]; return THREAD_BY_ID.account.jobs.some((j) => list.some((f) => f.startsWith(`job_${j}_`))); };

/** What is left of the breach debt, after the Account's steps. */
export const debtLeft = (flags: Iterable<string>): number => {
  const list = flags instanceof Set ? flags : new Set(flags);
  return Math.max(0, ACCOUNT_DEBT - THREAD_BY_ID.account.jobs.reduce((n, j) => n + (stepWon(list, j) ? DEBT_TAKES[j] ?? 0 : 0), 0));
};

