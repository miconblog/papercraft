import 'server-only';

/**
 * 팽이 기록 — 읽기와 쓰기 (IDE-047)
 *
 * 댓글(`lib/comments/comments.ts`)의 형제 모듈이고 규약이 같다 — **읽기는 절대
 * 던지지 않고 쓰기는 실패를 감추지 않는다.** 랭킹은 곁붙이라 Supabase 가 꺼져
 * 있어도 게임 화면은 서야 하고, 그때는 "아직 기록이 없습니다"가 보인다.
 */
import {
  RENDER_REVALIDATE_S,
  restRead,
  restWrite,
  type WriteResult,
} from '@/lib/supabase/rest';
import type { MeasureMethod, SpinRecordInput } from './input';

export type { WriteResult };

export type SpinRecord = {
  id: string;
  gameId: string;
  nickname: string;
  topName: string;
  durationCs: number;
  startMs: number;
  endMs: number;
  fps: number | null;
  youtubeId: string;
  trace: number[];
  method: MeasureMethod;
  approvedAt: number | null;
  createdAt: number;
};

const TABLE = 'spin_records';
const LABEL = 'spin-records';

/** 게임 하나의 랭킹 캐시 태그. 승인하면 그 게임의 랭킹 · 게임 화면만 깨운다. */
export const spinRecordsTag = (gameId: string): string =>
  `spin-records:${gameId}`;

export { RENDER_REVALIDATE_S };

/** 랭킹 화면이 보여 주는 줄 수. */
export const RANKING_SIZE = 100;

/** 관리자 메뉴의 대기 숫자 한도 — 댓글과 같은 값을 쓴다. */
export const PENDING_COUNT_CAP = 99;

/** 도배 제한 — 같은 브라우저가 10분에 다섯 개까지(댓글과 같다). */
export const RATE_WINDOW_MS = 10 * 60 * 1000;
export const RATE_LIMIT = 5;

// ── 줄 읽기 ─────────────────────────────────────────────────────────

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const instant = (value: unknown): number | null => {
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
};

const integer = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) ? value : null;

const traceOf = (value: unknown): number[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'number')
    ? (value as number[])
    : [];

/**
 * 한 줄을 `SpinRecord` 로. 못 읽으면 `null`.
 *
 * 필수는 id · 게임 · 시간 · 시작 · 끝 · 영상 id 다 — 하나라도 없으면 랭킹에
 * 세울 수도, 영상으로 확인할 수도 없다.
 */
export function toSpinRecord(row: unknown): SpinRecord | null {
  if (typeof row !== 'object' || row === null) return null;
  const r = row as Record<string, unknown>;

  const id = text(r.id);
  const gameId = text(r.game_id);
  const youtubeId = text(r.youtube_id);
  const durationCs = integer(r.duration_cs);
  const startMs = integer(r.start_ms);
  const endMs = integer(r.end_ms);
  if (
    !id ||
    !gameId ||
    !youtubeId ||
    durationCs === null ||
    startMs === null ||
    endMs === null
  ) {
    return null;
  }

  return {
    id,
    gameId,
    nickname: text(r.nickname),
    topName: text(r.top_name),
    durationCs,
    startMs,
    endMs,
    fps: typeof r.fps === 'number' ? r.fps : null,
    youtubeId,
    trace: traceOf(r.trace),
    method: r.method === 'auto' ? 'auto' : 'manual',
    approvedAt: instant(r.approved_at),
    createdAt: instant(r.created_at) ?? 0,
  };
}

export function toSpinRecords(rows: unknown): SpinRecord[] {
  if (!Array.isArray(rows)) return [];
  const records: SpinRecord[] = [];
  for (const row of rows) {
    const record = toSpinRecord(row);
    if (record) records.push(record);
    else console.warn('[spin-records] 읽을 수 없는 줄을 건너뛴다:', row);
  }
  return records;
}

export const isApproved = (record: SpinRecord): boolean =>
  record.approvedAt !== null;

const fetchRecords = async (
  init: RequestInit,
  query: string,
): Promise<SpinRecord[]> =>
  toSpinRecords(await restRead({ table: TABLE, query, init, label: LABEL }));

const eq = (value: string): string => `eq.${encodeURIComponent(value)}`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── 렌더 경로 ───────────────────────────────────────────────────────

const renderInit = (gameId: string): RequestInit => ({
  next: { revalidate: RENDER_REVALIDATE_S, tags: [spinRecordsTag(gameId)] },
});

/**
 * 랭킹 — **승인된 것만, 긴 순으로.** 같은 시간이면 먼저 올린 사람이 위다.
 *
 * 거르기를 SQL 에 맡긴다(댓글과 같은 이유) — 대기 중인 기록이 페이지를 그리는
 * 서버까지 오지 않는다.
 */
export const rankedRecords = (
  gameId: string,
  limit: number = RANKING_SIZE,
): Promise<SpinRecord[]> =>
  fetchRecords(
    renderInit(gameId),
    `?select=*&game_id=${eq(gameId)}&approved_at=not.is.null` +
      `&order=duration_cs.desc,created_at.asc&limit=${limit}`,
  );

/**
 * 승인된 기록 하나와 그 순위. 대기 중이거나 없으면 `null`.
 *
 * 순위는 "이 기록보다 긴 것 + 같은 시간인데 먼저 올린 것"의 개수 + 1 이다.
 * 한 번 더 묻는 대신 랭킹 전체(100줄)에서 찾는다 — 그 밖이면 순위를 적지 않는다.
 */
export async function approvedRecord(
  gameId: string,
  id: string,
): Promise<{ record: SpinRecord; rank: number | null } | null> {
  if (!UUID.test(id)) return null;
  const [rows, ranking] = await Promise.all([
    fetchRecords(
      renderInit(gameId),
      `?select=*&id=${eq(id)}&game_id=${eq(gameId)}&approved_at=not.is.null&limit=1`,
    ),
    rankedRecords(gameId),
  ]);
  const record = rows[0];
  if (!record) return null;
  const index = ranking.findIndex((r) => r.id === record.id);
  return { record, rank: index === -1 ? null : index + 1 };
}

// ── 관리자 경로 ─────────────────────────────────────────────────────

export const ADMIN_PAGE_SIZE = 200;

/** 최근 순. 대기와 공개를 화면이 가른다(댓글과 같다). */
export const allRecords = (): Promise<SpinRecord[]> =>
  fetchRecords(
    { cache: 'no-store' },
    `?select=*&order=created_at.desc&limit=${ADMIN_PAGE_SIZE}`,
  );

export async function pendingRecordCount(): Promise<number> {
  const rows = await restRead({
    table: TABLE,
    query: `?select=id&approved_at=is.null&limit=${PENDING_COUNT_CAP + 1}`,
    init: { cache: 'no-store' },
    label: LABEL,
  });
  return rows?.length ?? 0;
}

/** 이 브라우저가 최근 창 안에 올린 개수. 해시가 없거나 못 읽으면 0(댓글과 같다). */
export async function recentRecordCount(
  visitorHash: string | null,
  now: number = Date.now(),
): Promise<number> {
  if (!visitorHash) return 0;
  const since = new Date(now - RATE_WINDOW_MS).toISOString();
  const rows = await restRead({
    table: TABLE,
    query:
      `?select=id&visitor_hash=${eq(visitorHash)}` +
      `&created_at=gte.${encodeURIComponent(since)}&limit=${RATE_LIMIT + 1}`,
    init: { cache: 'no-store' },
    label: LABEL,
  });
  return rows?.length ?? 0;
}

// ── 쓰기 ────────────────────────────────────────────────────────────

const write = (query: string, init: RequestInit): Promise<WriteResult> =>
  restWrite({ table: TABLE, query, init, label: LABEL });

/** 새 기록. `approved_at` 을 보내지 않는다 — 비어 있는 것이 대기다. */
export const createRecord = (
  input: SpinRecordInput & { visitorHash: string | null },
  id: string = crypto.randomUUID(),
): Promise<WriteResult> =>
  write('', {
    method: 'POST',
    body: JSON.stringify({
      id,
      game_id: input.gameId,
      nickname: input.nickname,
      top_name: input.topName,
      duration_cs: input.durationCs,
      start_ms: input.startMs,
      end_ms: input.endMs,
      fps: input.fps,
      youtube_id: input.youtubeId,
      trace: input.trace,
      method: input.method,
      visitor_hash: input.visitorHash,
    }),
  });

/** 승인 · 승인 취소. 취소하면 대기로 돌아간다(댓글과 같다). */
export const setRecordApproved = (
  id: string,
  approved: boolean,
  now: number = Date.now(),
): Promise<WriteResult> =>
  write(`?id=${eq(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      approved_at: approved ? new Date(now).toISOString() : null,
    }),
  });

/**
 * 관리자가 영상을 보고 시간을 고친다. 시작 · 끝도 같이 옮겨 셋이 늘 맞게 한다 —
 * 끝을 시작 + 시간으로 다시 적는다.
 */
export const correctRecordDuration = (
  id: string,
  startMs: number,
  durationCs: number,
): Promise<WriteResult> =>
  write(`?id=${eq(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      duration_cs: durationCs,
      end_ms: startMs + durationCs * 10,
      method: 'manual',
    }),
  });

export const deleteRecord = (id: string): Promise<WriteResult> =>
  write(`?id=${eq(id)}`, { method: 'DELETE' });
