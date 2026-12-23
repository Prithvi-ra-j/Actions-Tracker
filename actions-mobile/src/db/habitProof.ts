import { localDateStr } from '../core/dateHelpers';
import { HabitProof } from '../core/habitProof';
import { DocumentRecord } from './repositories';
import {
  booksRepository,
  factsRepository,
  logsRepository,
  occurrencesRepository,
  HabitRecord,
} from './launchRepositories';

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
export async function persistHabitProofSideEffects(
  habit: HabitRecord,
  proof: HabitProof,
  date = localDateStr(),
): Promise<HabitProof> {
  const nowIso = proof.loggedAt || new Date().toISOString();
  let enriched: HabitProof = { ...proof };

  if (proof.kind === 'book_reading' && proof.bookTitle?.trim()) {
    const cleanTitle = proof.bookTitle.trim().slice(0, 120);
    const allRaw = await booksRepository.getAll();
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
    const bookId = existing?.id ?? `book_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const updatedBook: BookRecord = {
      ...(existing ?? {}),
      id: bookId,
      title: cleanTitle,
      currentPage: nextPage,
      status: 'active',
      lastReadDate: date,
      updatedAt: nowIso,
    };
    if (existing) {
      await booksRepository.update(updatedBook);
    } else {
      await booksRepository.create(updatedBook);
    }
    enriched = {
      ...enriched,
      bookId,
      bookTitle: cleanTitle,
      previousPage: prevPage,
      currentPage: nextPage,
    };
    await logsRepository.create({
      id: `proof_log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date,
      axis: habit.domain,
      type: 'learning_practice',
      title: `${cleanTitle}${addedPages > 0 ? ` · +${addedPages} pages` : ''}`,
      value: addedPages > 0 ? addedPages : proof.value ?? 1,
      unit: proof.unit ?? null,
      meta: { habitId: habit.id, bookId, bookTitle: cleanTitle, previousPage: prevPage, currentPage: nextPage, note: proof.note ?? '' },
    });
  } else if (proof.kind === 'sleep' && typeof proof.value === 'number' && proof.value > 0) {
    const factId = `sleep_proof_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await factsRepository.create({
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
    });
  }

  return enriched;
}
