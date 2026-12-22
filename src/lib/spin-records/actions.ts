'use server';

/**
 * 팽이 기록 올리기 — 누구나 부르는 서버 액션 (IDE-047)
 *
 * 댓글 쓰기(`lib/comments/actions.ts`)와 같은 문지기를 그대로 세운다 — 게임이
 * 열려 있나 · 덫 칸 · 봇 · 도배. 그리고 승인 전에는 아무 데도 보이지 않는다.
 *
 * **영상은 여기 오지 않는다.** 폼이 보내는 것은 잰 숫자와 유튜브 주소뿐이다.
 */
import { headers } from 'next/headers';
import { hashSalt } from '@/lib/analytics/config';
import { isBot } from '@/lib/analytics/request';
import { analyticsDay, clientIp, visitorId } from '@/lib/analytics/visitor';
import { getGame } from '@/lib/games';
import { isOpen, releasesForRequest } from '@/lib/games/release';
import { parseSpinInput, type SpinFormState } from './input';
import { RATE_LIMIT, createRecord, recentRecordCount } from './records';

const fail = (message: string): SpinFormState => ({ ok: false, message });

const str = (form: FormData, name: string): string =>
  String(form.get(name) ?? '');

export async function submitSpinRecord(
  _state: SpinFormState,
  form: FormData,
): Promise<SpinFormState> {
  if (str(form, 'website').trim()) {
    return fail('기록을 보내지 못했습니다. 새로고침하고 다시 보내 주세요.');
  }

  const parsed = parseSpinInput({
    gameId: str(form, 'gameId'),
    nickname: str(form, 'nickname'),
    topName: str(form, 'topName'),
    durationCs: str(form, 'durationCs'),
    startMs: str(form, 'startMs'),
    endMs: str(form, 'endMs'),
    fps: str(form, 'fps'),
    youtubeUrl: str(form, 'youtubeUrl'),
    trace: str(form, 'trace'),
    method: str(form, 'method'),
  });
  if (!parsed.ok) return fail(parsed.message);

  const { gameId } = parsed.value;
  if (!getGame(gameId) || !isOpen(await releasesForRequest(), gameId)) {
    return fail('지금은 이 게임에 기록을 올릴 수 없습니다.');
  }

  const jar = await headers();
  const userAgent = jar.get('user-agent');
  if (isBot(userAgent)) {
    return fail('기록을 보내지 못했습니다. 새로고침하고 다시 보내 주세요.');
  }

  const salt = hashSalt();
  const visitorHash = salt
    ? visitorId(
        {
          ip: clientIp(jar),
          userAgent: userAgent ?? '',
          host: jar.get('host') ?? '',
        },
        salt,
        analyticsDay(),
      )
    : null;

  if ((await recentRecordCount(visitorHash)) >= RATE_LIMIT) {
    return fail('잠시 뒤에 다시 보내 주세요. 한꺼번에 너무 많이 보냈습니다.');
  }

  const written = await createRecord({ ...parsed.value, visitorHash });
  if (!written.ok) return fail(written.message);

  // 캐시를 깨우지 않는다 — 대기 상태라 화면에 나올 것이 없다(댓글과 같다).
  return {
    ok: true,
    message:
      '받았습니다! 영상을 확인한 뒤에 랭킹에 올려 둘게요. 유튜브 영상은 그때까지 지우지 말아 주세요.',
  };
}
