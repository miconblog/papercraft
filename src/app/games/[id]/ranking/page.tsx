import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TimerIcon } from 'lucide-react';
import { RankingList } from '@/components/spin/RankingList';
import { getGame } from '@/lib/games';
import { OPEN_GRAPH_BASE } from '@/lib/site';
import { SPIN_RANKING_GAMES, hasSpinRanking } from '@/lib/spin-records/input';
import { RANKING_SIZE, rankedRecords } from '@/lib/spin-records/records';

type Params = { id: string };
type Props = { params: Promise<Params> };

/** 랭킹이 있는 게임만 그린다. 다른 게임의 `/ranking` 은 없는 주소다. */
export function generateStaticParams(): Params[] {
  return SPIN_RANKING_GAMES.map((id) => ({ id }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const game = getGame(id);
  if (!game || !hasSpinRanking(id)) return {};
  const title = `${game.title} 랭킹`;
  const description = `${game.title}가 가장 오래 돈 기록 — 영상으로 0.01초까지 잰 시간입니다.`;
  return {
    title,
    description,
    alternates: { canonical: `/games/${id}/ranking` },
    openGraph: {
      ...OPEN_GRAPH_BASE,
      type: 'website',
      title,
      description,
      url: `/games/${id}/ranking`,
    },
  };
}

/**
 * 팽이 랭킹 (IDE-047)
 *
 * 승인된 기록만, 긴 순으로 100줄. 기록을 누르면 영상과 스톱워치로 다시 본다.
 * 페이지는 정적이고 60초마다, 또는 관리자가 승인하는 순간 다시 그려진다
 * (`spinRecordsTag`).
 */
export default async function RankingPage({ params }: Props) {
  const { id } = await params;
  const game = getGame(id);
  if (!game || !hasSpinRanking(id)) notFound();

  const records = await rankedRecords(id);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href={`/games/${id}`}
          className="text-sm text-muted-foreground hover:underline"
        >
          ← {game.title} 만들기
        </Link>
        <Link
          href={`/games/${id}/rules`}
          className="text-sm text-muted-foreground hover:underline"
        >
          게임 방법
        </Link>
      </div>

      <h1 className="mt-3 text-3xl font-bold tracking-tight">
        {game.title} 랭킹
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        손가락이 축에서 떨어진 순간부터 원판이 바닥에 처음 닿은 순간까지,
        영상으로 0.01초 단위로 잰 시간입니다. 기록을 누르면 영상과 함께 다시 볼
        수 있습니다.
      </p>

      <div className="mt-5">
        <Link
          href={`/games/${id}/ranking/new`}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <TimerIcon className="size-4" aria-hidden />내 팽이 기록 올리기
        </Link>
      </div>

      <section className="mt-8" aria-label="기록 순위">
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            아직 오른 기록이 없습니다. 첫 기록의 주인이 되어 주세요.
          </p>
        ) : (
          <>
            <RankingList records={records} gameId={id} />
            {records.length >= RANKING_SIZE && (
              <p className="mt-2 text-xs text-muted-foreground">
                위 {RANKING_SIZE}개 기록까지 보여 줍니다.
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
