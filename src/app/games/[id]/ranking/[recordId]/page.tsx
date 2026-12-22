import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SpinReplay } from '@/components/spin/SpinReplay';
import { SpinTrace } from '@/components/spin/SpinTrace';
import { getGame } from '@/lib/games';
import { formatKstDate } from '@/lib/kst';
import { hasSpinRanking } from '@/lib/spin-records/input';
import { formatCentiseconds } from '@/lib/spin-records/measure';
import { approvedRecord } from '@/lib/spin-records/records';

type Params = { id: string; recordId: string };
type Props = { params: Promise<Params> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, recordId } = await params;
  const game = getGame(id);
  if (!game || !hasSpinRanking(id)) return {};
  const found = await approvedRecord(id, recordId);
  if (!found) return {};
  const { record } = found;
  const title = `${record.nickname}의 ${game.title} ${formatCentiseconds(record.durationCs)}초`;
  return {
    title,
    description: `${game.title} 랭킹 기록 — 영상과 스톱워치로 다시 보기.`,
    alternates: { canonical: `/games/${id}/ranking/${record.id}` },
  };
}

/**
 * 기록 하나 다시 보기 (IDE-047)
 *
 * "얼마나 돌았나"를 두 가지로 보여 준다 — **영상**(유튜브 + 스톱워치)과
 * **회전 곡선**(숫자만으로 그린 그래프). 영상이 내려가도 곡선과 시간은 남는다.
 *
 * 승인된 기록만 연다. 대기 중인 기록의 주소를 알아도 없는 기록이다.
 */
export default async function SpinRecordPage({ params }: Props) {
  const { id, recordId } = await params;
  const game = getGame(id);
  if (!game || !hasSpinRanking(id)) notFound();
  const found = await approvedRecord(id, recordId);
  if (!found) notFound();
  const { record, rank } = found;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Link
        href={`/games/${id}/ranking`}
        className="text-sm text-muted-foreground hover:underline"
      >
        ← {game.title} 랭킹
      </Link>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {rank ? `${rank}위 · ` : ''}
            {formatKstDate(record.createdAt)}
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            {record.nickname}
            {record.topName && (
              <span className="ml-2 text-base font-normal text-muted-foreground">
                {record.topName}
              </span>
            )}
          </h1>
        </div>
        <p className="font-mono text-5xl font-bold tabular-nums">
          {formatCentiseconds(record.durationCs)}
          <span className="ml-1 text-xl font-normal">초</span>
        </p>
      </div>

      <section className="mt-8 space-y-3" aria-labelledby="replay-heading">
        <h2 id="replay-heading" className="text-lg font-bold tracking-tight">
          영상으로 보기
        </h2>
        <p className="text-sm text-muted-foreground">
          놓기 조금 전부터 재생되고, 왼쪽 위 스톱워치가 놓은 순간에 출발해
          원판이 바닥에 닿은 순간에 멈춥니다.
        </p>
        <SpinReplay
          youtubeId={record.youtubeId}
          startMs={record.startMs}
          endMs={record.endMs}
          durationCs={record.durationCs}
        />
      </section>

      {record.trace.length > 1 && (
        <section className="mt-10 space-y-2" aria-labelledby="trace-heading">
          <h2 id="trace-heading" className="text-lg font-bold tracking-tight">
            회전 곡선
          </h2>
          <SpinTrace trace={record.trace} durationCs={record.durationCs} />
        </section>
      )}

      <p className="mt-8 text-xs text-muted-foreground">
        {record.fps
          ? `초당 ${Math.round(record.fps)}장 영상에서 잰 기록입니다 — 한 프레임은 ${(1 / record.fps).toFixed(3)}초입니다.`
          : '영상의 프레임 간격은 알 수 없습니다.'}
      </p>
    </div>
  );
}
