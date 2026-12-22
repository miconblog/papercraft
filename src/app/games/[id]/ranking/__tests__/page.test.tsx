/**
 * 팽이 랭킹 · 기록 다시 보기 화면 (IDE-047)
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const notFound = vi.fn(() => {
  throw new Error('NOT_FOUND');
});
vi.mock('next/navigation', () => ({ notFound }));

const record = {
  id: '11111111-1111-4111-8111-111111111111',
  gameId: 'spinning-top',
  nickname: '민준',
  topName: '빨강 대',
  durationCs: 1234,
  startMs: 3000,
  endMs: 15340,
  fps: 59.94,
  youtubeId: 'dQw4w9WgXcQ',
  trace: [100, 80, 50, 20],
  method: 'manual' as const,
  approvedAt: 1,
  createdAt: Date.parse('2026-12-20T03:00:00Z'),
};
const second = { ...record, id: '2', nickname: '서연', durationCs: 987 };

vi.mock('@/lib/spin-records/records', () => ({
  RANKING_SIZE: 100,
  rankedRecords: async () => [record, second],
  approvedRecord: async (_: string, id: string) =>
    id === record.id ? { record, rank: 1 } : null,
}));

const { default: RankingPage, generateStaticParams } = await import('../page');
const { default: RecordPage } = await import('../[recordId]/page');

const params = <T,>(value: T) => ({ params: Promise.resolve(value) });

describe('랭킹 화면', () => {
  it('랭킹이 붙은 게임만 미리 그린다', () => {
    expect(generateStaticParams()).toEqual([{ id: 'spinning-top' }]);
  });

  it('긴 순으로 시간과 이름을 적고 기록으로 잇는다', async () => {
    render(await RankingPage(params({ id: 'spinning-top' })));
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('민준');
    expect(items[0]).toHaveTextContent('12.34초');
    expect(items[1]).toHaveTextContent('9.87초');
    expect(screen.getAllByRole('link', { name: /민준/ })[0]).toHaveAttribute(
      'href',
      `/games/spinning-top/ranking/${record.id}`,
    );
  });

  it('랭킹이 없는 게임은 없는 주소다', async () => {
    await expect(RankingPage(params({ id: 'soccer' }))).rejects.toThrow(
      'NOT_FOUND',
    );
  });
});

describe('기록 다시 보기', () => {
  it('시간 · 순위 · 재생 단추 · 회전 곡선을 보여 준다', async () => {
    render(
      await RecordPage(params({ id: 'spinning-top', recordId: record.id })),
    );
    expect(screen.getByText(/1위/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('민준');
    expect(screen.getAllByText('12.34').length).toBeGreaterThan(0);
    // 누르기 전에는 유튜브에 닿지 않는다 — 단추와 링크뿐이다.
    expect(
      screen.getByRole('button', { name: /스톱워치와 함께 영상 보기/ }),
    ).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
    expect(
      screen.getByRole('link', { name: '유튜브에서 열기' }),
    ).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3s',
    );
    expect(screen.getByRole('img', { name: /회전 곡선/ })).toBeInTheDocument();
  });

  it('대기 중이거나 없는 기록은 없는 주소다', async () => {
    await expect(
      RecordPage(params({ id: 'spinning-top', recordId: 'nope' })),
    ).rejects.toThrow('NOT_FOUND');
  });
});
