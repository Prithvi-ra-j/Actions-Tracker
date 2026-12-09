import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGrowthOverview } from './growthOverview';

const repositories = vi.hoisted(() => ({
  habitsRepository: { getAll: vi.fn() },
  occurrencesRepository: { getAll: vi.fn() },
  logsRepository: { getAll: vi.fn() },
  factsRepository: { getAll: vi.fn() },
  goalsRepository: { getAll: vi.fn() },
  settingsRepository: { getAll: vi.fn() },
  gymSessionsRepository: { getAll: vi.fn() },
  learningsRepository: { getAll: vi.fn() },
  booksRepository: { getAll: vi.fn() },
}));

vi.mock('./launchRepositories', () => repositories);

describe('mobile growth overview', () => {
  beforeEach(() => {
    Object.values(repositories).forEach(repository => repository.getAll.mockReset().mockResolvedValue([]));
  });

  it('attributes completed habits, notes, and workouts without including meals', async () => {
    repositories.habitsRepository.getAll.mockResolvedValue([{ id: 'walk', name: 'Walk', domain: 'body', status: 'active' }]);
    repositories.occurrencesRepository.getAll.mockResolvedValue([{ id: 'walk-1', habitId: 'walk', scheduledFor: '2026-12-01', status: 'completed' }]);
    repositories.logsRepository.getAll.mockResolvedValue([
      { id: 'note', date: '2026-12-02', axis: 'knowledge', type: 'manual_evidence' },
      { id: 'meal', date: '2026-12-02', axis: 'body', type: 'meal' },
    ]);
    repositories.gymSessionsRepository.getAll.mockResolvedValue([{ id: 'gym', date: '2026-12-03' }]);
    const overview = await loadGrowthOverview('2026-12-09');
    expect(overview.attributes.body).toMatchObject({ lifetime: 2, activeDays: 2, status: 'Calibrating' });
    expect(overview.attributes.knowledge).toMatchObject({ lifetime: 1, activeDays: 1 });
  });

  it('keeps rest-day evidence in lifetime but excludes it from calibration', async () => {
    repositories.habitsRepository.getAll.mockResolvedValue([{ id: 'walk', name: 'Walk', domain: 'body', status: 'active' }]);
    repositories.occurrencesRepository.getAll.mockResolvedValue([{ id: 'walk-1', habitId: 'walk', scheduledFor: '2026-12-01', status: 'completed' }]);
    repositories.settingsRepository.getAll.mockResolvedValue([{ id: 'restDay', key: 'restDay', value: '2026-12-01' }]);
    const overview = await loadGrowthOverview('2026-12-09');
    expect(overview.attributes.body).toMatchObject({ lifetime: 1, activeDays: 0 });
  });

  it('counts a workout only once when its log, session, and fact are linked', async () => {
    repositories.logsRepository.getAll.mockResolvedValue([{ id: 'log', date: '2026-12-03', axis: 'body', type: 'gym_session', sessionId: 'session', meta: { factId: 'fact' } }]);
    repositories.gymSessionsRepository.getAll.mockResolvedValue([{ id: 'session', date: '2026-12-03', supportingFactIds: ['fact'] }]);
    repositories.factsRepository.getAll.mockResolvedValue([{ id: 'fact', type: 'body.training.session', localDate: '2026-12-03', occurredAt: '2026-12-03T12:00:00.000Z', meta: { domain: 'body' } }]);
    const overview = await loadGrowthOverview('2026-12-09');
    expect(overview.attributes.body?.lifetime).toBe(1);
  });
});