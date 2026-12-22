import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { ClockIcon, Trash2Icon } from 'lucide-react';
import { SpinReplay } from '@/components/spin/SpinReplay';
import { SpinTrace } from '@/components/spin/SpinTrace';
import { Button } from '@/components/ui/button';
import { adminPassword } from '@/lib/analytics/config';
import { ADMIN_COOKIE, isValidSession } from '@/lib/analytics/session';
import { getGame } from '@/lib/games';
import { formatKst } from '@/lib/kst';
import { formatCentiseconds } from '@/lib/spin-records/measure';
import {
  ADMIN_PAGE_SIZE,
  allRecords,
  isApproved,
  type SpinRecord,
} from '@/lib/spin-records/records';
import { watchUrl } from '@/lib/spin-records/youtube';
import {
  approveSpinRecord,
  correctSpinRecord,
  removeSpinRecord,
  unapproveSpinRecord,
} from './actions';

export const metadata: Metadata = {
  title: '팽이 기록',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

type Props = {
  searchParams: Promise<{ done?: string; error?: string; confirm?: string }>;
};

/**
 * 팽이 기록 승인 화면 (IDE-047)
 *
 * 기록의 숫자는 브라우저가 잰 것이라 **서버가 믿을 근거가 없다**
 * (`lib/spin-records/input.ts`). 그래서 여기서 영상을 스톱워치와 함께 틀어 보고
 * 승인한다 — 랭킹을 보는 사람이 쓰는 것과 같은 재생 칸이다. 스톱워치가 원판이
 * 바닥에 닿는 순간에 멈추지 않으면 시간을 고치거나 지운다.
 *
 * 확인할 것:
 * - 영상 속 팽이가 이 사이트의 종이 팽이인가(다른 팽이는 받지 않는다)
 * - 영상이 슬로모션 · 빨리 감기가 아닌가(시계 · 손 움직임이 자연스러운가)
 * - 스톱워치의 출발과 멈춤이 놓은 순간 · 원판이 닿은 순간과 맞는가
 */
export default async function AdminSpinRecordsPage({ searchParams }: Props) {
  const password = adminPassword();
  if (!password) notFound();
  if (!isValidSession((await cookies()).get(ADMIN_COOKIE)?.value, password)) {
    notFound();
  }

  const { done, error, confirm } = await searchParams;
  const records = await allRecords();
  const pending = records.filter((record) => !isApproved(record));
  const approved = records.filter(isApproved);

  return (
    <div className="w-full max-w-3xl">
      <h1 className="text-3xl font-bold tracking-tight">팽이 기록</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        기록은 <strong>승인할 때까지 랭킹에 보이지 않습니다.</strong> 영상을
        스톱워치와 함께 틀어 보고, 원판이 바닥에 닿는 순간에 스톱워치가 멈추는지
        확인하세요. 최근 {ADMIN_PAGE_SIZE}개까지 보여 줍니다.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
        >
          {error}
        </p>
      )}
      {done && (
        <p className="mt-4 rounded-lg border border-border bg-secondary/40 p-3 text-sm">
          {done}
        </p>
      )}

      <Group
        title="승인 대기"
        empty="대기 중인 기록이 없습니다."
        records={pending}
        confirm={confirm}
      />
      <Group
        title="랭킹에 오른 것"
        empty="오른 기록이 없습니다."
        records={approved}
        confirm={confirm}
      />
    </div>
  );
}

function Group({
  title,
  empty,
  records,
  confirm,
}: {
  title: string;
  empty: string;
  records: SpinRecord[];
  confirm: string | undefined;
}) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold tracking-tight">
        {title}
        <span className="ml-1.5 text-sm font-normal text-muted-foreground">
          {records.length}
        </span>
      </h2>
      {records.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
          {records.map((record) => (
            <li key={record.id} className="space-y-3 p-4">
              <Row record={record} confirming={confirm === record.id} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Hidden({ record }: { record: SpinRecord }) {
  return (
    <>
      <input type="hidden" name="id" value={record.id} />
      <input type="hidden" name="gameId" value={record.gameId} />
    </>
  );
}

function Row({
  record,
  confirming,
}: {
  record: SpinRecord;
  confirming: boolean;
}) {
  const approved = isApproved(record);
  const game = getGame(record.gameId);

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-mono text-xl font-bold tabular-nums">
            {formatCentiseconds(record.durationCs)}초
          </span>
          <span className="font-medium">{record.nickname}</span>
          {record.topName && (
            <span className="text-sm text-muted-foreground">
              {record.topName}
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {game?.title ?? `없는 게임(${record.gameId})`}
          </span>
        </div>
        <span className="text-xs text-muted-foreground">
          {approved ? (
            `${formatKst(record.createdAt)} 올림`
          ) : (
            <span className="inline-flex items-center gap-1 font-medium text-retro-brick">
              <ClockIcon className="size-3.5" aria-hidden />
              {formatKst(record.createdAt)} 올림 · 대기
            </span>
          )}
        </span>
      </div>

      <p className="text-xs text-muted-foreground tabular-nums">
        영상 속 {(record.startMs / 1000).toFixed(3)}초 →{' '}
        {(record.endMs / 1000).toFixed(3)}초
        {record.fps ? ` · 초당 ${record.fps}장` : ' · 프레임 간격 모름'}
        {record.method === 'auto'
          ? ' · 제안을 그대로 씀'
          : ' · 사람이 프레임을 맞춤'}{' '}
        ·{' '}
        <a
          href={watchUrl(record.youtubeId, record.startMs)}
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          youtu.be/{record.youtubeId}
        </a>
      </p>

      {record.trace.length > 1 && (
        <SpinTrace
          trace={record.trace}
          durationCs={record.durationCs}
          compact
          className="max-w-sm"
        />
      )}

      <SpinReplay
        youtubeId={record.youtubeId}
        startMs={record.startMs}
        endMs={record.endMs}
        durationCs={record.durationCs}
      />

      <div className="flex flex-wrap items-end gap-2">
        <form action={approved ? unapproveSpinRecord : approveSpinRecord}>
          <Hidden record={record} />
          <Button type="submit" variant={approved ? 'outline' : 'default'}>
            {approved ? '대기로 돌리기' : '승인'}
          </Button>
        </form>

        <form action={correctSpinRecord} className="flex items-end gap-2">
          <Hidden record={record} />
          <input type="hidden" name="startMs" value={record.startMs} />
          <label className="text-xs text-muted-foreground">
            시간 고치기(초)
            <input
              name="seconds"
              inputMode="decimal"
              defaultValue={formatCentiseconds(record.durationCs)}
              className="mt-1 block w-24 rounded-lg border border-border bg-background px-2 py-1.5 text-sm tabular-nums"
            />
          </label>
          <Button type="submit" variant="outline">
            고치기
          </Button>
        </form>

        {confirming ? (
          <form action={removeSpinRecord} className="flex items-center gap-2">
            <Hidden record={record} />
            <Button type="submit" variant="destructive">
              <Trash2Icon className="size-4" aria-hidden />
              정말 지운다
            </Button>
            <Link
              href="/admin/spin-records"
              className="text-xs text-muted-foreground hover:underline"
            >
              그만두기
            </Link>
          </form>
        ) : (
          <Link
            href={`/admin/spin-records?confirm=${record.id}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/40 px-2.5 text-sm text-destructive transition-colors outline-none hover:bg-destructive/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
          >
            <Trash2Icon className="size-4" aria-hidden />
            지우기
          </Link>
        )}
      </div>
    </>
  );
}
