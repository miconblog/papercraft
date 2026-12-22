/**
 * 팽이 기록 입력 다듬기와 검사 (IDE-047)
 *
 * 댓글의 `input.ts` 와 같은 자리다 — **`server-only` 를 붙이지 않는다.** 한도를
 * 브라우저의 폼(`SpinMeasure`)이 그대로 써야 하고, 한도가 두 곳에 따로 적히면
 * 언젠가 한쪽만 고쳐진다.
 *
 * ## 서버는 시간을 다시 재지 못한다
 *
 * 영상은 브라우저를 떠나지 않으므로(`measure.ts`) 서버가 받는 것은 **잰 결과**
 * 뿐이다. 마음먹으면 누구나 아무 숫자나 보낼 수 있다. 여기서 막는 것은 숫자끼리
 * 앞뒤가 맞는가까지다 — 시작 · 끝 시각과 잰 시간이 서로 맞는지, 터무니없이
 * 길지 않은지. **진짜 문지기는 사람이다**: 유튜브 영상을 보고 승인해야 랭킹에
 * 오른다. 그래서 유튜브 주소가 필수다.
 */
import { CENTISECONDS_MAX, CENTISECONDS_MIN } from './limits';
import { TRACE_POINTS } from './measure';
import { parseYouTubeId } from './youtube';
import { stripInvisible } from '@/lib/comments/input';

export { CENTISECONDS_MAX, CENTISECONDS_MIN };

/** 랭킹이 붙은 게임. 늘리면 랭킹 화면 · 관리자 화면이 따라 생긴다. */
export const SPIN_RANKING_GAMES = ['spinning-top'] as const;

export type SpinGameId = (typeof SPIN_RANKING_GAMES)[number];

export const hasSpinRanking = (gameId: string): gameId is SpinGameId =>
  (SPIN_RANKING_GAMES as readonly string[]).includes(gameId);

export const NICKNAME_MAX = 20;
export const TOP_NAME_MAX = 20;
export const ANONYMOUS_NICKNAME = '이름 없음';

/** 시작 · 끝 시각과 잰 시간이 이만큼(ms)까지 어긋나도 받는다 — 반올림 몫이다. */
const SPAN_TOLERANCE_MS = 10;

/** 재는 방식 — 제안을 그대로 썼나(`auto`), 사람이 프레임을 옮겼나(`manual`). */
export type MeasureMethod = 'auto' | 'manual';

export type SpinRecordInput = {
  gameId: SpinGameId;
  nickname: string;
  topName: string;
  durationCs: number;
  startMs: number;
  endMs: number;
  fps: number | null;
  youtubeId: string;
  trace: number[];
  method: MeasureMethod;
};

export type SpinRecordRaw = {
  gameId: string;
  nickname: string;
  topName: string;
  durationCs: string;
  startMs: string;
  endMs: string;
  fps: string;
  youtubeUrl: string;
  trace: string;
  method: string;
};

export type SpinInputResult =
  { ok: true; value: SpinRecordInput } | { ok: false; message: string };

const oneLine = (value: string): string =>
  stripInvisible(value).replace(/\s+/g, ' ').trim();

const int = (value: string): number | null => {
  if (!/^-?\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
};

/** 곡선 — 0~100 정수 배열, `TRACE_POINTS` 개까지. 망가졌으면 빈 배열로 받는다. */
export function parseTrace(raw: string): number[] {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.length > TRACE_POINTS) return [];
    if (
      !value.every(
        (v) =>
          Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100,
      )
    ) {
      return [];
    }
    return value as number[];
  } catch {
    return [];
  }
}

/**
 * 폼에서 온 값 → 담을 값. 거절할 때는 무엇을 고쳐야 하는지를 돌려준다.
 *
 * 곡선은 망가져도 거절하지 않는다 — 랭킹 화면의 작은 그래프가 빌 뿐이고,
 * 그것 때문에 다 잰 기록을 못 보내면 억울하다.
 */
export function parseSpinInput(raw: SpinRecordRaw): SpinInputResult {
  if (!hasSpinRanking(raw.gameId)) {
    return { ok: false, message: '기록을 올릴 게임을 찾지 못했습니다.' };
  }

  const youtubeId = parseYouTubeId(raw.youtubeUrl);
  if (!youtubeId) {
    return {
      ok: false,
      message:
        '유튜브 영상 주소를 붙여 주세요. youtu.be/… 나 youtube.com/shorts/… 모양입니다.',
    };
  }

  const durationCs = int(raw.durationCs);
  const startMs = int(raw.startMs);
  const endMs = int(raw.endMs);
  if (durationCs === null || startMs === null || endMs === null) {
    return { ok: false, message: '먼저 영상으로 시간을 재 주세요.' };
  }
  if (startMs < 0 || endMs <= startMs) {
    return {
      ok: false,
      message: '멈춘 순간이 놓은 순간보다 뒤여야 합니다.',
    };
  }
  if (Math.abs(endMs - startMs - durationCs * 10) > SPAN_TOLERANCE_MS) {
    return {
      ok: false,
      message: '잰 시간이 맞지 않습니다. 새로고침하고 다시 재 주세요.',
    };
  }
  if (durationCs < CENTISECONDS_MIN) {
    return { ok: false, message: '1초보다 짧은 기록은 올릴 수 없습니다.' };
  }
  if (durationCs > CENTISECONDS_MAX) {
    return {
      ok: false,
      message:
        '10분이 넘는 기록은 올릴 수 없습니다. 영상을 다시 확인해 주세요.',
    };
  }

  const nickname = oneLine(raw.nickname);
  if (nickname.length > NICKNAME_MAX) {
    return {
      ok: false,
      message: `이름은 ${NICKNAME_MAX}자까지 쓸 수 있습니다.`,
    };
  }
  const topName = oneLine(raw.topName);
  if (topName.length > TOP_NAME_MAX) {
    return {
      ok: false,
      message: `팽이 이름은 ${TOP_NAME_MAX}자까지 쓸 수 있습니다.`,
    };
  }

  const fpsValue = Number(raw.fps);
  const fps =
    raw.fps.trim() &&
    Number.isFinite(fpsValue) &&
    fpsValue > 0 &&
    fpsValue <= 1000
      ? Math.round(fpsValue * 100) / 100
      : null;

  return {
    ok: true,
    value: {
      gameId: raw.gameId,
      nickname: nickname || ANONYMOUS_NICKNAME,
      topName,
      durationCs,
      startMs,
      endMs,
      fps,
      youtubeId,
      trace: parseTrace(raw.trace),
      method: raw.method === 'auto' ? 'auto' : 'manual',
    },
  };
}

/** 폼이 주고받는 결과. `'use server'` 파일은 상수를 못 내보내 여기 둔다. */
export type SpinFormState = { ok: boolean; message: string };

export const SPIN_FORM_INITIAL: SpinFormState = { ok: false, message: '' };
