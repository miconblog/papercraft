'use client';

/**
 * 회전 곡선 — 움직임 세기가 시간에 따라 어떻게 줄어드는가 (IDE-047)
 *
 * 랭킹 기록에 담긴 0~100 숫자 배열(`measure.ts` 의 `downsampleTrace`)을 그린다.
 * **영상 없이도 "얼마나 돌았나"를 보는 자리**다 — 처음에 세게 돌다 서서히
 * 잦아드는지, 오래 버티다 갑자기 쓰러졌는지가 곡선 모양으로 보인다.
 *
 * 계열이 하나라 범례가 없다. 색은 테마의 `primary` 를 따르므로 밝은 · 어두운
 * 테마가 각자 맞는 단계를 쓴다. 마우스를 올리면 그 순간의 시각과 세기가 뜬다.
 */
import { useId, useState } from 'react';
import { formatCentiseconds } from '@/lib/spin-records/measure';

export type SpinTraceProps = {
  trace: readonly number[];
  /** 기록 시간(0.01초). 가로축의 끝이다. */
  durationCs: number;
  /** 작게(목록 줄 안) 그릴 때. 축 글자와 마우스 반응을 뺀다. */
  compact?: boolean;
  className?: string;
};

const W = 600;
const H = 140;
const PAD = { top: 10, right: 8, bottom: 22, left: 8 };

export function SpinTrace({
  trace,
  durationCs,
  compact = false,
  className,
}: SpinTraceProps) {
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  if (trace.length < 2) return null;

  const height = compact ? 36 : H;
  const pad = compact ? { top: 2, right: 0, bottom: 2, left: 0 } : PAD;
  const plotW = W - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / (trace.length - 1)) * plotW;
  const y = (v: number) => pad.top + plotH - (v / 100) * plotH;

  const line = trace
    .map(
      (v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`,
    )
    .join(' ');
  const baseline = pad.top + plotH;
  const area = `${line} L${x(trace.length - 1).toFixed(1)} ${baseline} L${x(0).toFixed(1)} ${baseline} Z`;

  const seconds = durationCs / 100;
  const atCs = (i: number) => Math.round((i / (trace.length - 1)) * durationCs);

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.left) / plotW) * (trace.length - 1));
    setHover(Math.max(0, Math.min(trace.length - 1, i)));
  };

  // 스크린리더에게는 곡선 대신 요약 한 줄 — 처음 · 가운데 · 끝의 세기.
  const mid = trace[Math.floor(trace.length / 2)];
  const summary =
    `회전 곡선: ${formatCentiseconds(durationCs)}초 동안의 움직임 세기. ` +
    `처음 ${trace[0]}, 가운데 ${mid}, 끝 ${trace[trace.length - 1]} (가장 셀 때 100).`;

  return (
    <figure className={className}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="block h-auto w-full touch-none"
        role="img"
        aria-labelledby={titleId}
        onPointerMove={compact ? undefined : onMove}
        onPointerLeave={compact ? undefined : () => setHover(null)}
      >
        <title id={titleId}>{summary}</title>
        {!compact && (
          <line
            x1={pad.left}
            x2={W - pad.right}
            y1={baseline}
            y2={baseline}
            className="stroke-border"
            strokeWidth={1}
          />
        )}
        <path d={area} className="fill-primary/15" />
        <path
          d={line}
          fill="none"
          className="stroke-primary"
          strokeWidth={compact ? 1.5 : 2}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {!compact && (
          <>
            <text
              x={pad.left}
              y={height - 6}
              className="fill-muted-foreground text-[11px]"
            >
              0초 · 놓은 순간
            </text>
            <text
              x={W - pad.right}
              y={height - 6}
              textAnchor="end"
              className="fill-muted-foreground text-[11px]"
            >
              {formatCentiseconds(durationCs)}초 · 원판이 닿은 순간
            </text>
          </>
        )}
        {hover !== null && (
          <g pointerEvents="none">
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={pad.top}
              y2={baseline}
              className="stroke-foreground/50"
              strokeWidth={1}
            />
            <circle
              cx={x(hover)}
              cy={y(trace[hover])}
              r={4}
              className="fill-primary stroke-background"
              strokeWidth={2}
            />
          </g>
        )}
      </svg>
      {!compact && (
        <figcaption
          className="mt-1 min-h-5 text-xs text-muted-foreground tabular-nums"
          aria-live="polite"
        >
          {hover !== null
            ? `${formatCentiseconds(atCs(hover))}초 — 움직임 세기 ${trace[hover]}`
            : `세로는 움직임 세기(가장 셀 때 100), 가로는 ${seconds.toFixed(2)}초입니다. 줄무늬가 빨리 돌수록 높습니다.`}
        </figcaption>
      )}
    </figure>
  );
}
