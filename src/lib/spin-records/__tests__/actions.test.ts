/**
 * 팽이 기록 올리기 서버 액션 (IDE-047)
 *
 * 문지기 넷(덫 칸 · 입력 · 게임 공개 · 도배)이 서 있고, 통과하면 대기로 담긴다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createRecord = vi.fn();
const recentRecordCount = vi.fn();
const isOpen = vi.fn();

vi.mock('next/headers', () => ({
  headers: async () =>
    new Headers({ 'user-agent': 'Mozilla/5.0 Safari', host: 'localhost' }),
}));
vi.mock('@/lib/games/release', () => ({
  isOpen,
  releasesForRequest: async () => new Map(),
}));
vi.mock('../records', () => ({
  RATE_LIMIT: 5,
  createRecord,
  recentRecordCount,
}));

const { submitSpinRecord } = await import('../actions');

const form = (extra: Record<string, string> = {}) => {
  const data = new FormData();
  const values: Record<string, string> = {
    gameId: 'spinning-top',
    nickname: '민준',
    topName: '',
    durationCs: '1234',
    startMs: '3000',
    endMs: '15340',
    fps: '30',
    youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
    trace: '[100,50]',
    method: 'manual',
    ...extra,
  };
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
};

const INITIAL = { ok: false, message: '' };

beforeEach(() => {
  createRecord.mockResolvedValue({ ok: true });
  recentRecordCount.mockResolvedValue(0);
  isOpen.mockReturnValue(true);
});

afterEach(() => vi.clearAllMocks());

describe('기록 올리기', () => {
  it('맞는 기록은 대기로 담고 기다려 달라고 말한다', async () => {
    const result = await submitSpinRecord(INITIAL, form());
    expect(result.ok).toBe(true);
    expect(result.message).toContain('확인한 뒤');
    expect(createRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId: 'spinning-top',
        durationCs: 1234,
        youtubeId: 'dQw4w9WgXcQ',
      }),
    );
  });

  it('덫 칸을 채우면 거절한다', async () => {
    const result = await submitSpinRecord(INITIAL, form({ website: 'x' }));
    expect(result.ok).toBe(false);
    expect(createRecord).not.toHaveBeenCalled();
  });

  it('유튜브 주소가 없으면 거절한다', async () => {
    const result = await submitSpinRecord(INITIAL, form({ youtubeUrl: '' }));
    expect(result.ok).toBe(false);
    expect(createRecord).not.toHaveBeenCalled();
  });

  it('오픈 전 게임에는 올릴 수 없다', async () => {
    isOpen.mockReturnValue(false);
    const result = await submitSpinRecord(INITIAL, form());
    expect(result.ok).toBe(false);
    expect(createRecord).not.toHaveBeenCalled();
  });

  it('도배는 막는다', async () => {
    recentRecordCount.mockResolvedValue(5);
    const result = await submitSpinRecord(INITIAL, form());
    expect(result.message).toContain('잠시 뒤');
    expect(createRecord).not.toHaveBeenCalled();
  });

  it('저장 실패는 감추지 않는다', async () => {
    createRecord.mockResolvedValue({
      ok: false,
      message: '저장하지 못했습니다.',
    });
    const result = await submitSpinRecord(INITIAL, form());
    expect(result).toEqual({ ok: false, message: '저장하지 못했습니다.' });
  });
});
