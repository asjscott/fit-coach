import type { ClientSession } from "mongodb";
import { WorkingLevelLogEntry } from "@fit/shared";
import { db } from "./db";
import { ignoringDuplicateKey } from "./duplicate-key";

// The Working Level log (spec #214, #215): append-only, one document per move, beside the current Working Levels
// (workingLevels in assessments.ts), which it never changes. Each cause moves a slug at most once, so a re-upload of
// the same Workout, an Assessment's transaction retrying or a deload week's plan rebuilt again writes nothing new
type WorkingLevelLogDoc = Omit<WorkingLevelLogEntry, "date"> & { clerkUserId: string; date: Date };

export const workingLevelLog = db.collection<WorkingLevelLogDoc>("workingLevelLog");

export async function ensureWorkingLevelLogIndexes() {
  // GET /progress/strength/:slug reads one Exercise's moves in order
  await workingLevelLog.createIndex({ clerkUserId: 1, slug: 1, date: 1 });
  // One move per slug for each cause, whatever its kind
  for (const [kind, key] of [
    ["workout", "cause.workoutId"],
    ["assessment", "cause.assessmentId"],
    ["deload", "cause.weekStart"],
  ] as const) {
    await workingLevelLog.createIndex(
      { clerkUserId: 1, slug: 1, [key]: 1 },
      { unique: true, partialFilterExpression: { "cause.kind": kind } },
    );
  }
}

const toDoc = (clerkUserId: string, { date, ...move }: WorkingLevelLogEntry): WorkingLevelLogDoc => ({
  ...move,
  clerkUserId,
  date: new Date(date),
});

// Inside the transaction that moves or sets the levels, so a move is logged exactly when it's made
export async function logMoves(clerkUserId: string, moves: readonly WorkingLevelLogEntry[], session: ClientSession) {
  if (!moves.length) return;
  await workingLevelLog.insertMany(
    moves.map((move) => toDoc(clerkUserId, move)),
    { session },
  );
}

// The deload week's lighter targets, each slug once per deload week however often its plan is rebuilt. Only the ones
// not logged yet are written, and a racing rebuild's are refused by the unique index
export async function logDeloadWeek(clerkUserId: string, weekStart: string, moves: readonly WorkingLevelLogEntry[]) {
  const logged = new Set(
    (
      await workingLevelLog
        .find({ clerkUserId, "cause.kind": "deload", "cause.weekStart": weekStart }, { projection: { slug: 1 } })
        .toArray()
    ).map(({ slug }) => slug),
  );
  for (const move of moves) {
    if (logged.has(move.slug)) continue;
    await ignoringDuplicateKey(() => workingLevelLog.insertOne(toDoc(clerkUserId, move)));
  }
}

// One Exercise's moves, oldest first, for the strength graph's Working Level line (#219)
export async function findWorkingLevelMoves(clerkUserId: string, slug: string): Promise<WorkingLevelLogEntry[]> {
  const docs = await workingLevelLog.find({ clerkUserId, slug }, { sort: { date: 1, _id: 1 } }).toArray();
  return docs.map(({ date, ...doc }) => WorkingLevelLogEntry.parse({ ...doc, date: date.toISOString() }));
}
