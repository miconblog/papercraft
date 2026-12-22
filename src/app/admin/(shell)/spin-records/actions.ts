'use server';

/**
 * 팽이 기록 승인 · 시간 고치기 · 삭제 (IDE-047)
 *
 * 댓글 관리(`admin/comments/actions.ts`)와 같은 모양이다 — 세션부터 보고,
 * 결과는 쿼리로 돌아가 화면에 남긴다. 공개가 바뀌면 그 게임의 랭킹 캐시를 깨운다.
 */
import { revalidatePath, updateTag } from 'next/cache';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { ADMIN_COOKIE, hasAdminSession } from '@/lib/analytics/session';
import {
  CENTISECONDS_MAX,
  CENTISECONDS_MIN,
  hasSpinRanking,
} from '@/lib/spin-records/input';
import {
  correctRecordDuration,
  deleteRecord,
  setRecordApproved,
  spinRecordsTag,
  type WriteResult,
} from '@/lib/spin-records/records';

const LIST = '/admin/spin-records';

async function requireAdmin(): Promise<void> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!hasAdminSession(token)) notFound();
}

const str = (form: FormData, name: string): string =>
  String(form.get(name) ?? '').trim();

const back = (params: Record<string, string>): never =>
  redirect(`${LIST}?${new URLSearchParams(params)}`);

async function change(
  form: FormData,
  run: (id: string) => Promise<WriteResult>,
  done: string,
): Promise<never> {
  await requireAdmin();

  const id = str(form, 'id');
  if (!id) back({ error: '어느 기록인지 알 수 없습니다.' });

  const result = await run(id);
  const gameId = str(form, 'gameId');
  if (hasSpinRanking(gameId)) updateTag(spinRecordsTag(gameId));
  revalidatePath('/admin', 'layout');

  if (!result.ok) back({ error: result.message });
  return back({ done });
}

export async function approveSpinRecord(form: FormData): Promise<never> {
  return change(form, (id) => setRecordApproved(id, true), '승인했습니다.');
}

export async function unapproveSpinRecord(form: FormData): Promise<never> {
  return change(
    form,
    (id) => setRecordApproved(id, false),
    '대기로 돌렸습니다.',
  );
}

export async function removeSpinRecord(form: FormData): Promise<never> {
  return change(form, deleteRecord, '삭제했습니다.');
}

/**
 * 영상을 보고 시간을 고친다 — `12.34` 처럼 초로 받는다.
 *
 * 놓은 순간은 그대로 두고 끝만 옮긴다. 놓은 순간이 틀렸으면 지우고 다시 올려
 * 달라고 하는 편이 낫다 — 둘 다 고칠 수 있게 하면 이 화면이 재는 도구가 된다.
 */
export async function correctSpinRecord(form: FormData): Promise<never> {
  const seconds = Number(str(form, 'seconds').replace(',', '.'));
  const startMs = Number(str(form, 'startMs'));
  const durationCs = Math.round(seconds * 100);
  if (
    !Number.isFinite(seconds) ||
    !Number.isInteger(startMs) ||
    durationCs < CENTISECONDS_MIN ||
    durationCs > CENTISECONDS_MAX
  ) {
    await requireAdmin();
    return back({ error: '시간은 1 ~ 600 초 사이의 숫자로 적어 주세요.' });
  }
  return change(
    form,
    (id) => correctRecordDuration(id, startMs, durationCs),
    '시간을 고쳤습니다.',
  );
}
