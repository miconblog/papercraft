/**
 * 팽이 랭킹 목록 (IDE-047)
 *
 * 랭킹 화면은 전체를, 게임 화면은 위 다섯만 그린다. 남이 써서 보낸 이름은
 * 글자 그대로 그린다(댓글과 같다).
 */
import Link from 'next/link';
import { formatKstDate } from '@/lib/kst';
import { formatCentiseconds } from '@/lib/spin-records/measure';
import type { SpinRecord } from '@/lib/spin-records/records';
import { SpinTrace } from './SpinTrace';

export const recordHref = (gameId: string, id: string): string =>
  `/games/${gameId}/ranking/${id}`;

const MEDALS = ['🥇', '🥈', '🥉'];

export function RankingList({
  records,
  gameId,
  showTrace = true,
}: {
  records: readonly SpinRecord[];
  gameId: string;
  showTrace?: boolean;
}) {
  return (
    <ol className="divide-y divide-border rounded-lg border border-border">
      {records.map((record, i) => (
        <li key={record.id}>
          <Link
            href={recordHref(gameId, record.id)}
            className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-x-3 px-3 py-3 transition-colors hover:bg-secondary/50 sm:grid-cols-[2.5rem_1fr_10rem_auto]"
          >
            <span className="text-center text-lg font-bold tabular-nums">
              {MEDALS[i] ?? i + 1}
              {i < 3 && <span className="sr-only">{i + 1}위</span>}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {record.nickname}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {record.topName ? `${record.topName} · ` : ''}
                {formatKstDate(record.createdAt)}
              </span>
            </span>
            {showTrace ? (
              <SpinTrace
                trace={record.trace}
                durationCs={record.durationCs}
                compact
                className="hidden sm:block"
              />
            ) : (
              <span className="hidden sm:block" />
            )}
            <span className="font-mono text-lg font-bold tabular-nums">
              {formatCentiseconds(record.durationCs)}
              <span className="ml-0.5 text-sm font-normal">초</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
