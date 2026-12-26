import { localDateStr } from '../core/dateHelpers';
import { dimensionIdsFor } from '../core/dimensions';
import { HabitProof } from '../core/habitProof';
import { completeOccurrence, createOccurrenceRecord, isActionDue, isActionInactiveOn } from '../core/occurrenceEngine';
import type { SQLiteDatabase } from 'expo-sqlite';
import { DocumentRecord } from './repositories';
import {
  booksRepository,
  factsRepository,
  habitsRepository,
  logsRepository,
  occurrencesRepository,
  settingsRepository,
  HabitRecord,
  OccurrenceRecord,
} from './launchRepositories';
import { getDatabase, markSnapshotDirty } from './sqlite';

type ProofEffects = {
  book?: { before: DocumentRecord | null; after: BookRecord };
  log?: DocumentRecord;
  fact?: DocumentRecord;
};

type ProofOccurrence = OccurrenceRecord & { proofEffects?: ProofEffects };

export type BookRecord = DocumentRecord & {
  title: string;
  currentPage: number;
  totalPages?: number;
  status: 'active' | 'completed';
  lastReadDate?: string;
  updatedAt: string;
};

export type HabitProofContext = {
  lastProof: HabitProof | null;
  lastDate: string | null;
  books: BookRecord[];
  lastBook: BookRecord | null;
};

function asBookRecord(raw: DocumentRecord): BookRecord | null {
  if (typeof raw.title !== 'string' || !raw.title.trim()) return null;
  const page = typeof raw.currentPage === 'number' && Number.isFinite(raw.currentPage) && raw.currentPage >= 0
    ? Math.floor(raw.currentPage)
    : 0;
  return {
    ...raw,
    title: raw.title.trim(),
    currentPage: page,
    ...(typeof raw.totalPages === 'number' && Number.isFinite(raw.totalPages) && raw.totalPages > 0
      ? { totalPages: Math.floor(raw.totalPages) }
      : {}),
    status: raw.status === 'completed' ? 'completed' : 'active',
    ...(typeof raw.lastReadDate === 'string' ? { lastReadDate: raw.lastReadDate } : {}),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };
}

/**
 * Loads prior proof memory for a habit so the check-in sheet can show
 * where the user left off (e.g. last book + page, last sleep hours, last km).
 */
export async function loadHabitProofContext(habitId: string): Promise<HabitProofContext> {
  const [occurrences, rawBooks] = await Promise.all([
    occurrencesRepository.getAll(),
    booksRepository.getAll(),
  ]);
  const pastWithProof = occurrences
    .filter(occ => occ.habitId === habitId && occ.status === 'completed' && occ.proof && typeof occ.proof === 'object')
    .sort((a, b) => (b.scheduledFor ?? '').localeCompare(a.scheduledFor ?? ''));
  const latestOcc = pastWithProof[0];
  const lastProof = (latestOcc?.proof as HabitProof | undefined) ?? null;

  const books = rawBooks
    .map(asBookRecord)
    .filter((book): book is BookRecord => book !== null)
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));

  const lastBook = (lastProof?.bookId
    ? books.find(b => b.id === lastProof.bookId)
    : undefined)
    ?? books.find(b => b.status === 'active')
    ?? books[0]
    ?? null;

  return {
    lastProof,
    lastDate: latestOcc?.scheduledFor?.slice(0, 10) ?? null,
    books,
    lastBook,
  };
}

/**
 * Persists side effects of an honest habit proof check-in:
 * - Reading proof updates/creates the book in `booksRepository` with cumulative pages
 * - Sleep proof logs a `body.recovery.sleep` fact in `factsRepository`
 * - Optional note or reading entry writes a concise record in `logsRepository`
 */
async function prepareHabitProof(
  db: SQLiteDatabase,
  habit: HabitRecord,
  occurrenceId: string,
  proof: HabitProof,
  date = localDateStr(),
): Promise<{ proof: HabitProof; proofEffects: ProofEffects }> {
  const nowIso = proof.loggedAt || new Date().toISOString();
  const effects: ProofEffects = {};
  let enriched: HabitProof = { ...proof };

  if (proof.kind === 'book_reading' && proof.bookTitle?.trim()) {
    const cleanTitle = proof.bookTitle.trim().slice(0, 120);
    const allRaw = await booksRepository.readAll(db);
    const existing = allRaw
      .map(asBookRecord)
      .find(b => b && (
        (proof.bookId && b.id === proof.bookId)
        || b.title.toLowerCase() === cleanTitle.toLowerCase()
      ));
    const addedPages = proof.unit === 'pages' && typeof proof.value === 'number' && proof.value > 0
      ? Math.round(proof.value)
      : 0;
    const prevPage = typeof proof.previousPage === 'number' && proof.previousPage >= 0
      ? Math.round(proof.previousPage)
      : existing?.currentPage ?? 0;
    const nextPage = typeof proof.currentPage === 'number' && proof.currentPage >= 0
      ? Math.round(proof.currentPage)
      : prevPage + addedPages;
    const bookId = existing?.id ?? `proof_book:${occurrenceId}`;
    const updatedBook: BookRecord = {
      ...(existing ?? {}),
      id: bookId,
      title: cleanTitle,
      currentPage: nextPage,
      status: 'active',
      lastReadDate: date,
      updatedAt: nowIso,
    };
    effects.book = { before: allRaw.find(item => item.id === bookId) ?? null, after: updatedBook };
    enriched = {
      ...enriched,
      bookId,
      bookTitle: cleanTitle,
      previousPage: prevPage,
      currentPage: nextPage,
    };
    effects.log = {
      id: `proof_log:${occurrenceId}`,
      date,
      axis: habit.domain,
      type: 'learning_practice',
      title: `${cleanTitle}${addedPages > 0 ? ` · +${addedPages} pages` : ''}`,
      value: addedPages > 0 ? addedPages : proof.value ?? 1,
      unit: proof.unit ?? null,
      meta: { habitId: habit.id, bookId, bookTitle: cleanTitle, previousPage: prevPage, currentPage: nextPage, note: proof.note ?? '' },
    };
  } else if (proof.kind === 'sleep' && typeof proof.value === 'number' && proof.value > 0) {
    const factId = `sleep_proof:${occurrenceId}`;
    effects.fact = {
      id: factId,
      schemaVersion: 1,
      type: 'body.recovery.sleep',
      objectId: habit.id,
      value: proof.value,
      meta: { domain: 'body', targetHours: proof.targetValue ?? 8, note: proof.note ?? '' },
      context: {},
      source: { type: 'habit_proof' },
      occurredAt: nowIso,
      recordedAt: nowIso,
      localDate: date,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      correctionOf: null,
      supersedes: null,
    };
  }

  return { proof: enriched, proofEffects: effects };
}

async function applyProofEffects(db: SQLiteDatabase, effects: ProofEffects | undefined, forward: boolean) {
  if (!effects) return;
  const { book, log, fact } = effects;
  if (book) {
    const current = await booksRepository.read(db, book.after.id);
    const expected = forward ? book.before : book.after;
    // Keep a later independent edit or reading entry intact.
    if (JSON.stringify(current) === JSON.stringify(expected)) {
      const next = forward ? book.after : book.before;
      if (next) await booksRepository.write(db, next);
      else await booksRepository.remove(db, book.after.id);
    }
  }
  if (log) {
    if (forward) await logsRepository.write(db, log);
    else await logsRepository.remove(db, log.id);
  }
  if (fact) {
    if (forward) await factsRepository.write(db, fact);
    else await factsRepository.remove(db, fact.id);
  }
}

export type CheckInChange = { before: ProofOccurrence; after: ProofOccurrence };

async function changeCheckIn(
  id: string,
  build: (db: SQLiteDatabase, current: ProofOccurrence) => Promise<ProofOccurrence | null>,
): Promise<CheckInChange | null> {
  const db = await getDatabase();
  let change: CheckInChange | null = null;
  await db.withExclusiveTransactionAsync(async transaction => {
    const current = await occurrencesRepository.read(transaction, id) as ProofOccurrence | null;
    if (!current) return;
    const next = await build(transaction, current);
    if (!next) return;
    if (current.status === 'completed') await applyProofEffects(transaction, current.proofEffects, false);
    if (next.status === 'completed') await applyProofEffects(transaction, next.proofEffects, true);
    await occurrencesRepository.write(transaction, next);
    change = { before: current, after: next };
  });
  if (change) markSnapshotDirty(db);
  return change;
}

export function completeHabitCheckIn(habit: HabitRecord, id: string, version: 'full' | 'tiny', proof?: HabitProof) {
  return changeCheckIn(id, async (db, current) => {
    if (current.habitId !== habit.id || (current.status !== 'expected' && current.status !== 'unknown')) return null;
    const savedHabit = await habitsRepository.read(db, habit.id);
    if (!savedHabit || isActionInactiveOn(savedHabit, current.scheduledFor.slice(0, 10))) return null;
    const completed = completeOccurrence({ ...current, dimensionIds: dimensionIdsFor(savedHabit) }, {
      primary: savedHabit.domain, secondary: savedHabit.secondaryDomain, primaryShare: savedHabit.primaryShare,
    }, version, savedHabit.tinyVersion, new Date().toISOString());
    return proof ? { ...completed, ...await prepareHabitProof(db, savedHabit, id, proof, current.scheduledFor.slice(0, 10)) } : completed;
  });
}

export async function completeReminderCheckIn(habitId: string, date: string, version: 'full' | 'tiny', deliveredAt: number) {
  const db = await getDatabase();
  let completed = false;
  await db.withExclusiveTransactionAsync(async transaction => {
    const habit = await habitsRepository.read(transaction, habitId);
    if (habit?.status !== 'active' || !isActionDue(habit, date)) return;
    const restDay = await settingsRepository.read(transaction, 'restDay');
    const datedRestDay = await settingsRepository.read(transaction, `restDay:${date}`);
    if (restDay?.value === date || datedRestDay?.value === true || datedRestDay?.value === 'true') return;

    const pending: OccurrenceRecord = createOccurrenceRecord({ habitId, scheduledFor: date, status: 'expected' });
    const current = await occurrencesRepository.read(transaction, pending.id) ?? pending;
    if (current.status !== 'expected' && current.status !== 'unknown') return;
    if (current.reopenedAt !== undefined && deliveredAt <= current.reopenedAt) return;
    await occurrencesRepository.write(transaction, completeOccurrence({ ...current, dimensionIds: dimensionIdsFor(habit) }, {
      primary: habit.domain, secondary: habit.secondaryDomain, primaryShare: habit.primaryShare,
    }, version, habit.tinyVersion, new Date().toISOString()));
    completed = true;
  });
  if (completed) markSnapshotDirty(db);
  return completed;
}

export function reopenHabitCheckIn(id: string) {
  return changeCheckIn(id, async (_db, current) => current.status === 'completed'
    ? { ...current, status: 'expected', reopenedAt: Date.now(), completedAt: null, completionVersion: undefined, completionVersionText: null, dimensionIds: undefined, proof: null, proofEffects: undefined }
    : null);
}

export function undoHabitCheckIn(change: CheckInChange) {
  return changeCheckIn(change.after.id, async (_db, current) =>
    JSON.stringify(current) === JSON.stringify(change.after) ? change.before : null);
}
