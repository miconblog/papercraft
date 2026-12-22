import { describe, expect, it } from 'vitest';
import {
  downsampleTrace,
  formatCentiseconds,
  frameInterval,
  framesPerSecond,
  spanCentiseconds,
  suggestSpan,
  toCentiseconds,
  type FrameSample,
} from '../measure';

/**
 * 가짜 영상 — `fps` 로 `seconds` 동안. 놓기 전 · 멈춘 뒤는 잡음(0.3 언저리),
 * 그 사이는 처음 세게 돌다 잦아드는 움직임이다.
 */
function fakeSpin({
  fps = 30,
  seconds = 20,
  spinFrom = 3,
  spinTo = 15,
}: {
  fps?: number;
  seconds?: number;
  spinFrom?: number;
  spinTo?: number;
} = {}): FrameSample[] {
  const samples: FrameSample[] = [];
  for (let i = 0; i < fps * seconds; i += 1) {
    const t = i / fps;
    const noise = 0.3 + ((i * 7919) % 13) / 100;
    const spinning = t >= spinFrom && t < spinTo;
    const decay = spinning
      ? 2 + 10 * (1 - (t - spinFrom) / (spinTo - spinFrom))
      : 0;
    samples.push({ t, energy: noise + decay });
  }
  return samples;
}

describe('시간 단위', () => {
  it('0.01초 정수로 반올림한다', () => {
    expect(toCentiseconds(12.344)).toBe(1234);
    expect(toCentiseconds(12.345 + 1e-9)).toBe(1235);
    expect(toCentiseconds(59.996)).toBe(6000);
  });

  it('두 자리 소수로 적는다', () => {
    expect(formatCentiseconds(1234)).toBe('12.34');
    expect(formatCentiseconds(5)).toBe('0.05');
    expect(formatCentiseconds(6000)).toBe('60.00');
  });
});

describe('프레임 간격', () => {
  it('중앙값이라 건너뛴 프레임 몇 개에 끌려가지 않는다', () => {
    const samples = fakeSpin({ fps: 60, seconds: 2 }).filter(
      (_, i) => i % 17 !== 5,
    );
    expect(frameInterval(samples)).toBeCloseTo(1 / 60, 5);
    expect(framesPerSecond(samples)).toBe(60);
  });

  it('프레임이 하나면 모른다', () => {
    expect(frameInterval([{ t: 0, energy: 0 }])).toBeNull();
  });
});

describe('구간 제안', () => {
  it('도는 구간의 처음과 끝을 한 프레임 안팎으로 찾는다', () => {
    const samples = fakeSpin({ fps: 30, spinFrom: 3, spinTo: 15 });
    const span = suggestSpan(samples)!;
    expect(samples[span.start].t).toBeCloseTo(3, 0);
    expect(Math.abs(samples[span.end].t - 15)).toBeLessThan(0.15);
    expect(Math.abs(spanCentiseconds(samples, span) - 1200)).toBeLessThan(20);
  });

  it('짧게 조용한 틈은 잇고, 가장 긴 움직임을 고른다', () => {
    const samples = fakeSpin({ fps: 30, seconds: 30, spinFrom: 5, spinTo: 20 });
    // 찍기 전 휴대폰을 만진 짧은 흔들림.
    for (const s of samples) if (s.t > 0.5 && s.t < 1) s.energy = 12;
    // 비틀거리며 잠깐 조용한 틈(0.2초).
    for (const s of samples) if (s.t > 10 && s.t < 10.2) s.energy = 0.3;
    const span = suggestSpan(samples)!;
    expect(samples[span.start].t).toBeGreaterThan(4.5);
    expect(samples[span.end].t).toBeGreaterThan(19.5);
  });

  it('움직임이 없으면 제안하지 않는다', () => {
    const still = fakeSpin().map((s) => ({ ...s, energy: 0.3 }));
    expect(suggestSpan(still)).toBeNull();
  });
});

describe('회전 곡선', () => {
  it('120 점 이하의 0~100 정수이고 처음이 끝보다 세다', () => {
    const samples = fakeSpin({ fps: 60 });
    const span = suggestSpan(samples)!;
    const trace = downsampleTrace(samples, span);
    expect(trace.length).toBeLessThanOrEqual(120);
    expect(Math.max(...trace)).toBe(100);
    expect(trace.every((v) => Number.isInteger(v) && v >= 0 && v <= 100)).toBe(
      true,
    );
    expect(trace[0]).toBeGreaterThan(trace[trace.length - 1]);
  });

  it('프레임이 점 수보다 적으면 프레임 수만큼', () => {
    const samples = fakeSpin({ fps: 10, seconds: 3, spinFrom: 0, spinTo: 3 });
    expect(downsampleTrace(samples, { start: 0, end: 29 })).toHaveLength(30);
  });
});
