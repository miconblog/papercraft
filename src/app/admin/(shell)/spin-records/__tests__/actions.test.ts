/**
 * 팽이 기록 승인 · 시간 고치기 · 삭제 서버 액션 (IDE-047)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`REDIRECT:${to}`);
});
const notFound = vi.fn(() => {
  throw new Error('NOT_FOUND');
});
const updateTag = vi.fn();
const revalidatePath = vi.fn();
const setRecordApproved = vi.fn();
const deleteRecord = vi.fn();
const correctRecordDuration = vi.fn();

vi.mock('next/headers', () => ({ cookies: async () => ({ get }) }));
vi.mock('next/navigation', () => ({ redirect, notFound }));
vi.mock('next/cache', () => ({ updateTag, revalidatePath }));
vi.mock('@/lib/spin-records/records', () => ({
  spinRecordsTag: (gameId: string) => `spin-records:${gameId}`,
  setRecordApproved,
  deleteRecord,
  correctRecordDuration,
}));

const {
  approveSpinRecord,
  correctSpinRecord,
  removeSpinRecord,
  unapproveSpinRecord,
} = await import('../actions');
const { issueSession } = await import('@/lib/analytics/session');

const PASSWORD = 'admin-password-for-tests';

const form = (extra: Record<string, string> = {}) => {
  const data = new FormData();
  data.set('id', 'r-1');
  data.set('gameId', 'spinning-top');
  for (const [k, v] of Object.entries(extra)) data.set(k, v);
  return data;
};

const settle = async (run: Promise<unknown>) => run.catch(() => {});

beforeEach(() => {
  vi.stubEnv('ANALYTICS_ADMIN_PASSWORD', PASSWORD);
  get.mockReturnValue({ value: issueSession(PASSWORD) });
  setRecordApproved.mockResolvedValue({ ok: true });
  deleteRecord.mockResolvedValue({ ok: true });
  correctRecordDuration.mockResolvedValue({ ok: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('팽이 기록 액션', () => {
  it.each([
    ['승인', approveSpinRecord, true],
    ['대기로 되돌리기', unapproveSpinRecord, false],
  ])('%s 하면 그 게임의 랭킹과 메뉴 숫자를 깨운다', async (_, run, value) => {
    await settle(run(form()));
    expect(setRecordApproved).toHaveBeenCalledWith('r-1', value);
    expect(updateTag).toHaveBeenCalledWith('spin-records:spinning-top');
    expect(revalidatePath).toHaveBeenCalledWith('/admin', 'layout');
  });

  it('삭제한다', async () => {
    await settle(removeSpinRecord(form()));
    expect(deleteRecord).toHaveBeenCalledWith('r-1');
  });

  it('세션이 없으면 아무것도 바꾸지 않는다', async () => {
    get.mockReturnValue(undefined);
    await settle(approveSpinRecord(form()));
    expect(notFound).toHaveBeenCalled();
    expect(setRecordApproved).not.toHaveBeenCalled();
  });

  it('시간을 초로 받아 0.01초 정수로 고친다', async () => {
    await settle(
      correctSpinRecord(form({ seconds: '12.345', startMs: '3000' })),
    );
    expect(correctRecordDuration).toHaveBeenCalledWith('r-1', 3000, 1235);
  });

  it('터무니없는 시간은 고치지 않는다', async () => {
    await settle(correctSpinRecord(form({ seconds: '0.5', startMs: '3000' })));
    expect(correctRecordDuration).not.toHaveBeenCalled();
    expect(redirect.mock.calls[0][0]).toContain('error=');
  });
});
