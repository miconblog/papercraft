/**
 * 게임 화면의 랭킹 맛보기 — 위 다섯 기록과 올리기 단추 (IDE-047)
 *
 * 게임 화면은 게임을 모르는 채로 서야 하므로(`app/games/[id]/page.tsx`), 랭킹이
 * 있는 게임인지는 부르는 쪽이 `hasSpinRanking` 으로 묻고 이 칸을 끼운다.
 */
import Link from 'next/link';
import { TimerIcon } from 'lucide-react';
import { rankedRecords } from '@/lib/spin-records/records';
import { RankingList } from './RankingList';

const TEASER_SIZE = 5;

export async function RankingTeaser({ gameId }: { gameId: string }) {
  const records = await rankedRecords(gameId, TEASER_SIZE);

  return (
    <section aria-labelledby="spin-ranking-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="spin-ranking-heading"
          className="text-lg font-bold tracking-tight"
        >
          팽이 랭킹
        </h2>
        <Link
          href={`/games/${gameId}/ranking`}
          className="text-sm text-muted-foreground hover:underline"
        >
          전체 랭킹 보기 →
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        만든 팽이를 돌리는 영상을 고르면 0.01초까지 재 드립니다. 영상은 기기를
        떠나지 않고, 유튜브 주소와 함께 보내면 확인한 뒤 랭킹에 오릅니다.
      </p>

      <div className="mt-4">
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            아직 오른 기록이 없습니다.
          </p>
        ) : (
          <RankingList records={records} gameId={gameId} showTrace={false} />
        )}
      </div>

      <Link
        href={`/games/${gameId}/ranking/new`}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <TimerIcon className="size-4" aria-hidden />내 팽이 기록 올리기
      </Link>
    </section>
  );
}
