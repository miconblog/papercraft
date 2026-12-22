import { describe, expect, it } from 'vitest';
import { getGame } from '@/lib/games/registry';
import {
  SPIN_RANKING_GAMES,
  parseSpinInput,
  parseTrace,
  type SpinRecordRaw,
} from '../input';
import { parseYouTubeId, watchUrl } from '../youtube';

const ID = 'dQw4w9WgXcQ';

describe('유튜브 주소', () => {
  it.each([
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/watch?v=${ID}&t=3s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtube.com/shorts/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `youtu.be/${ID}`,
    ` ${ID} `,
  ])('%s 에서 id 를 꺼낸다', (url) => {
    expect(parseYouTubeId(url)).toBe(ID);
  });

  it.each([
    '',
    'https://vimeo.com/123456',
    `https://youtube.com.evil.example/watch?v=${ID}`,
    `javascript:alert(1)//youtu.be/${ID}`,
    'https://youtu.be/short',
    `https://www.youtube.com/watch?v=${ID}x`,
    'https://www.youtube.com/@channel',
  ])('%s 는 받지 않는다', (url) => {
    expect(parseYouTubeId(url)).toBeNull();
  });

  it('보는 주소는 정수 초로 내림한다', () => {
    expect(watchUrl(ID, 3999)).toBe(
      `https://www.youtube.com/watch?v=${ID}&t=3s`,
    );
    expect(watchUrl(ID, 400)).toBe(`https://www.youtube.com/watch?v=${ID}`);
  });
});

const raw = (over: Partial<SpinRecordRaw> = {}): SpinRecordRaw => ({
  gameId: 'spinning-top',
  nickname: '  민준 ',
  topName: '빨강 대',
  durationCs: '1234',
  startMs: '3000',
  endMs: '15340',
  fps: '29.97',
  youtubeUrl: `https://youtu.be/${ID}`,
  trace: '[100,80,40,10]',
  method: 'auto',
  ...over,
});

describe('기록 입력', () => {
  it('랭킹이 붙은 게임은 등록소에 있다', () => {
    for (const id of SPIN_RANKING_GAMES) expect(getGame(id)).toBeDefined();
  });

  it('맞는 값을 다듬어 받는다', () => {
    const result = parseSpinInput(raw());
    expect(result).toEqual({
      ok: true,
      value: {
        gameId: 'spinning-top',
        nickname: '민준',
        topName: '빨강 대',
        durationCs: 1234,
        startMs: 3000,
        endMs: 15340,
        fps: 29.97,
        youtubeId: ID,
        trace: [100, 80, 40, 10],
        method: 'auto',
      },
    });
  });

  it('이름이 비면 «이름 없음»', () => {
    const result = parseSpinInput(raw({ nickname: ' ' }));
    expect(result.ok && result.value.nickname).toBe('이름 없음');
  });

  it.each([
    [{ gameId: 'soccer' }, '게임'],
    [{ youtubeUrl: 'https://example.com' }, '유튜브'],
    [{ durationCs: '' }, '재 주세요'],
    [{ endMs: '2000' }, '뒤여야'],
    [{ endMs: '16000' }, '맞지 않습니다'],
    [{ durationCs: '50', endMs: '3500' }, '1초'],
    [{ durationCs: '60001', endMs: '603010' }, '10분'],
    [{ nickname: '가'.repeat(21) }, '이름은'],
    [{ topName: '가'.repeat(21) }, '팽이 이름은'],
  ])('%o 는 거절한다', (over, needle) => {
    const result = parseSpinInput(raw(over));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toContain(needle);
  });

  it('시작 · 끝과 시간이 반올림만큼 어긋나도 받는다', () => {
    expect(parseSpinInput(raw({ endMs: '15345' })).ok).toBe(true);
  });

  it('곡선이 망가지면 빈 곡선으로 받는다', () => {
    expect(parseTrace('[1,2,300]')).toEqual([]);
    expect(parseTrace('{"a":1}')).toEqual([]);
    expect(parseTrace('nope')).toEqual([]);
    expect(parseTrace(JSON.stringify(Array(121).fill(1)))).toEqual([]);
    const result = parseSpinInput(raw({ trace: 'nope' }));
    expect(result.ok && result.value.trace).toEqual([]);
  });

  it('fps 가 이상하면 모르는 것으로', () => {
    const result = parseSpinInput(raw({ fps: 'abc' }));
    expect(result.ok && result.value.fps).toBeNull();
  });
});
