/**
 * 팽이 영상에서 시간 재기 — 순수 계산 (IDE-047)
 *
 * **영상은 브라우저를 떠나지 않는다**(2026-12-21 결정). 서버로 올려 계산하고
 * 지우는 길도 있었지만, 그러려면 영상 파일(수십~수백 MB)이 서버 액션 한도를
 * 넘어 저장소에 잠깐이라도 놓여야 하고 서버에 영상 디코더가 있어야 한다. 그
 * 계산은 브라우저가 이미 할 줄 안다 — `<video>` 가 프레임을 풀고 `<canvas>` 가
 * 픽셀을 준다. 그래서 이 파일은 DOM 을 모른다. 브라우저가 프레임마다 뽑은
 * 숫자(`FrameSample`)를 받아 판정만 하고, 테스트가 그 숫자를 직접 넣는다.
 *
 * ## 무엇을 재나
 *
 * 프레임마다 **앞 프레임과 얼마나 다른가**(움직임 세기)를 하나의 숫자로 뽑는다.
 * 줄무늬 원판이 도는 동안은 프레임이 계속 바뀌고, 쓰러져 멈추면 카메라 잡음만
 * 남는다. 그 곡선에서 "움직임이 시작된 순간"과 "끝난 순간"을 **제안**한다.
 *
 * 제안일 뿐이다. 손가락이 떠난 순간과 원판이 바닥에 닿은 순간(`rules.ts` 의
 * 잣대)은 움직임 곡선만으로는 못 가린다 — 손이 비비는 동안도 움직이고, 원판이
 * 닿은 뒤에도 구른다. 사람이 한 프레임씩 넘기며 맞추고, 시간은 **고른 두
 * 프레임의 영상 속 시각 차**다. 그래서 정밀도는 영상의 프레임 간격이 정한다
 * (30fps 면 0.033초, 60fps 면 0.017초) — 화면이 그 값을 숨기지 않고 적는다.
 */

/** 프레임 하나 — 영상 속 시각(초)과 앞 프레임과의 차이(0~255 평균). */
export type FrameSample = { t: number; energy: number };

/** 시작 · 끝 프레임의 번호. 시간은 `samples[end].t - samples[start].t` 다. */
export type Span = { start: number; end: number };

/** 0.01초 단위 정수. 저장도 비교도 이 값으로 한다 — 실수를 쌓지 않는다. */
export type Centiseconds = number;

/**
 * 두 시각 사이의 시간 → 0.01초 정수.
 *
 * 반올림한다. 버리면 59.996초가 59.99초가 되어, 같은 영상을 다른 브라우저로
 * 쟀을 때 0.01초씩 갈린다.
 */
export const toCentiseconds = (seconds: number): Centiseconds =>
  Math.round(seconds * 100);

/** `1234` → `"12.34"`. 화면 · 기록표 · 관리자 화면이 모두 이 모양으로 쓴다. */
export const formatCentiseconds = (cs: Centiseconds): string => {
  const sign = cs < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cs));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
};

const quantile = (values: readonly number[], q: number): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};

/**
 * 프레임 간격(초) — 이웃 프레임 시각 차의 **중앙값**.
 *
 * 평균을 쓰지 않는 것은 브라우저가 가끔 프레임을 건너뛰기 때문이다. 건너뛴
 * 자리는 간격이 두세 배로 튀는데, 중앙값은 그 몇 개에 끌려가지 않는다.
 *
 * 2ms 보다 짧은 간격은 버린다 — 같은 프레임이 두 번 찍힌 것이다.
 */
export function frameInterval(samples: readonly FrameSample[]): number | null {
  const deltas: number[] = [];
  for (let i = 1; i < samples.length; i += 1) {
    const d = samples[i].t - samples[i - 1].t;
    if (d > 0.002) deltas.push(d);
  }
  return deltas.length === 0 ? null : quantile(deltas, 0.5);
}

/** 초당 프레임 수 — 소수 둘째 자리까지. 간격을 모르면 `null`. */
export const framesPerSecond = (
  samples: readonly FrameSample[],
): number | null => {
  const interval = frameInterval(samples);
  return interval ? Math.round(100 / interval) / 100 : null;
};

/**
 * 가운데 정렬 이동 평균. 창의 반폭은 프레임 수다.
 *
 * 카메라 잡음 한 프레임이 문턱을 넘거나, 줄무늬가 우연히 같은 자리에 와서 한
 * 프레임 조용해지는 것을 눌러 준다.
 */
export function smooth(values: readonly number[], halfWidth: number): number[] {
  if (halfWidth <= 0) return [...values];
  const out: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    const lo = Math.max(0, i - halfWidth);
    const hi = Math.min(values.length - 1, i + halfWidth);
    let sum = 0;
    for (let j = lo; j <= hi; j += 1) sum += values[j];
    out.push(sum / (hi - lo + 1));
  }
  return out;
}

/** 움직임 문턱 — 잡음 바닥에서 움직임 높이의 이만큼 위. */
export const THRESHOLD_RATIO = 0.2;

/** 이보다 짧게 조용한 틈은 같은 움직임으로 잇는다(초). 팽이가 비틀거리는 사이다. */
export const BRIDGE_GAP_S = 0.4;

/**
 * 움직인 구간 제안 — **가장 긴** 움직임 덩어리의 처음과 끝 프레임.
 *
 * 1. 곡선을 0.1초쯤 폭으로 고른다.
 * 2. 하위 20% 를 잡음 바닥, 상위 10% 를 움직임 높이로 보고 그 사이 20% 를
 *    문턱으로 삼는다. 영상마다 밝기 · 흔들림이 달라 고정 문턱은 맞지 않는다.
 * 3. 문턱을 넘는 프레임을 덩어리로 묶되, `BRIDGE_GAP_S` 보다 짧은 틈은 잇는다.
 * 4. 가장 긴 덩어리를 고른다 — 찍기 전 휴대폰을 만지는 짧은 흔들림, 다 찍고
 *    팽이를 줍는 손보다 팽이가 도는 시간이 길다.
 *
 * 움직임이 없거나(높이와 바닥이 거의 같다) 프레임이 너무 적으면 `null`.
 */
export function suggestSpan(samples: readonly FrameSample[]): Span | null {
  if (samples.length < 5) return null;
  const interval = frameInterval(samples) ?? 1 / 30;
  const half = Math.max(1, Math.round(0.05 / interval));
  const curve = smooth(
    samples.map((s) => s.energy),
    half,
  );

  const floor = quantile(curve, 0.2);
  const peak = quantile(curve, 0.9);
  if (peak - floor < 0.5) return null;
  const threshold = floor + (peak - floor) * THRESHOLD_RATIO;

  let best: Span | null = null;
  let current: Span | null = null;
  let lastActive = -1;

  const close = () => {
    if (!current) return;
    const length = samples[current.end].t - samples[current.start].t;
    const bestLength = best ? samples[best.end].t - samples[best.start].t : -1;
    if (length > bestLength) best = current;
    current = null;
  };

  for (let i = 0; i < curve.length; i += 1) {
    if (curve[i] < threshold) continue;
    if (current && samples[i].t - samples[lastActive].t <= BRIDGE_GAP_S) {
      current.end = i;
    } else {
      close();
      current = { start: i, end: i };
    }
    lastActive = i;
  }
  close();
  return best;
}

/** 시작과 끝 프레임 사이의 시간(0.01초). */
export const spanCentiseconds = (
  samples: readonly FrameSample[],
  span: Span,
): Centiseconds => toCentiseconds(samples[span.end].t - samples[span.start].t);

/** 저장하는 곡선의 점 수 상한. 랭킹 화면의 작은 그래프에 이 이상은 안 보인다. */
export const TRACE_POINTS = 120;

/**
 * 회전 곡선 — 시작부터 끝까지를 `points` 칸으로 나눠 칸마다 **가장 센 값**을
 * 0~100 정수로.
 *
 * 평균이 아니라 최댓값인 것은 줄무늬가 프레임마다 깜박이기 때문이다. 평균을
 * 내면 그 깜박임이 곡선을 낮게 눌러 "아직 세게 돈다"가 흐려진다.
 *
 * **숫자만 남는다.** 사진도 영상 조각도 아니라 누구의 얼굴도 담기지 않는다 —
 * 랭킹에서 "얼마나 돌았나"를 보여 주는 데 영상 없이 쓸 수 있는 몫이다.
 */
export function downsampleTrace(
  samples: readonly FrameSample[],
  span: Span,
  points: number = TRACE_POINTS,
): number[] {
  const slice = samples.slice(span.start, span.end + 1);
  if (slice.length === 0) return [];
  const t0 = slice[0].t;
  const t1 = slice[slice.length - 1].t;
  const width = Math.max(t1 - t0, 1e-9);
  const count = Math.min(points, slice.length);

  const buckets: number[] = Array.from({ length: count }, () => 0);
  for (const s of slice) {
    const i = Math.min(count - 1, Math.floor(((s.t - t0) / width) * count));
    buckets[i] = Math.max(buckets[i], s.energy);
  }
  const top = Math.max(...buckets);
  if (top <= 0) return buckets.map(() => 0);
  return buckets.map((v) => Math.round((v / top) * 100));
}
