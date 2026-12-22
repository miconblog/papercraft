'use client';

/**
 * 팽이 영상으로 시간 재기 + 랭킹에 보내기 (IDE-047)
 *
 * ## 영상은 이 기기를 떠나지 않는다
 *
 * 고른 파일은 `URL.createObjectURL` 로 이 화면의 `<video>` 에만 걸린다. 서버로
 * 가는 것은 잰 숫자와 유튜브 주소뿐이다(`lib/spin-records/actions.ts`).
 *
 * ## 재는 차례
 *
 * 1. **한 번 재생하며 프레임마다 움직임을 잰다.** `requestVideoFrameCallback`
 *    이 화면에 나온 프레임마다 그 프레임의 **영상 속 시각**을 준다. 프레임을 작게
 *    (가로 64칸) 줄여 그려 앞 프레임과의 밝기 차 평균을 낸다. 영상 길이만큼
 *    걸린다 — 빨리 감으면 브라우저가 프레임을 건너뛰어 정밀도를 잃는다.
 * 2. **놓은 순간과 멈춘 순간을 제안한다**(`suggestSpan`).
 * 3. **사람이 한 프레임씩 넘기며 맞춘다.** 손가락이 떨어진 순간과 원판이 바닥에
 *    닿은 순간은 곡선만으로 못 가린다(`measure.ts` 머리말).
 * 4. 시간 = 두 프레임의 영상 속 시각 차. 0.01초로 반올림한다.
 *
 * 프레임 목록이 곧 눈금이다. 넘기기 · 고르기는 전부 목록의 번호로 하고, 영상의
 * 재생 위치는 그 번호를 보여 주는 수단일 뿐이다 — 그래서 같은 영상을 다시 재도
 * 같은 프레임을 고르면 같은 시간이 나온다.
 */
import {
  useActionState,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  FilmIcon,
  FlagIcon,
  HandIcon,
  PauseIcon,
  PlayIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { submitSpinRecord } from '@/lib/spin-records/actions';
import {
  CENTISECONDS_MAX,
  CENTISECONDS_MIN,
  NICKNAME_MAX,
  SPIN_FORM_INITIAL,
  TOP_NAME_MAX,
  type SpinFormState,
} from '@/lib/spin-records/input';
import {
  downsampleTrace,
  formatCentiseconds,
  frameInterval,
  framesPerSecond,
  spanCentiseconds,
  suggestSpan,
  type FrameSample,
  type Span,
} from '@/lib/spin-records/measure';
import { parseYouTubeId } from '@/lib/spin-records/youtube';

/** 움직임을 잴 때 줄여 그리는 가로 칸 수. 작을수록 빠르고 잡음에 둔하다. */
const PROBE_WIDTH = 64;

/** 이보다 긴 영상은 받지 않는다(초). 랭킹 한도(10분)에 앞뒤 여유를 더했다. */
const MAX_VIDEO_S = CENTISECONDS_MAX / 100 + 60;

type Status = 'idle' | 'analyzing' | 'ready' | 'error';

type VideoWithFrames = HTMLVideoElement & {
  requestVideoFrameCallback(
    callback: (now: number, meta: { mediaTime: number }) => void,
  ): number;
  cancelVideoFrameCallback(handle: number): void;
};

const supportsFrameCallback = (
  video: HTMLVideoElement,
): video is VideoWithFrames => 'requestVideoFrameCallback' in video;

/** 시각 `t` 에 화면에 있는 프레임 — `t` 보다 늦지 않은 마지막 프레임의 번호. */
function frameAt(samples: readonly FrameSample[], t: number): number {
  let lo = 0;
  let hi = samples.length - 1;
  if (hi < 0) return 0;
  if (t <= samples[0].t) return 0;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (samples[mid].t <= t + 1e-6) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export type SpinMeasureProps = { gameId: string; rankingHref: string };

export function SpinMeasure({ gameId, rankingHref }: SpinMeasureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const urlRef = useRef<string | null>(null);
  const samplesRef = useRef<FrameSample[]>([]);

  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState(0);
  const [samples, setSamples] = useState<FrameSample[]>([]);
  const [suggested, setSuggested] = useState<Span | null>(null);
  const [span, setSpan] = useState<Span | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);

  const interval = useMemo(() => frameInterval(samples), [samples]);
  const fps = useMemo(() => framesPerSecond(samples), [samples]);

  // 화면을 떠나면 파일을 놓아 준다.
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const fail = (text: string) => {
    setStatus('error');
    setMessage(text);
  };

  /** 프레임 번호로 영상을 옮긴다. 프레임 한가운데쯤을 짚어 앞 프레임에 걸리지 않게 한다. */
  const showFrame = useCallback(
    (index: number) => {
      const video = videoRef.current;
      if (!video || samples.length === 0) return;
      const i = Math.max(0, Math.min(samples.length - 1, index));
      video.pause();
      video.currentTime = samples[i].t + (interval ?? 1 / 30) * 0.3;
      setCursor(i);
    },
    [samples, interval],
  );

  const analyze = useCallback(async (video: VideoWithFrames) => {
    const width = PROBE_WIDTH;
    const height = Math.max(
      1,
      Math.round((PROBE_WIDTH * video.videoHeight) / video.videoWidth),
    );
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      fail('이 브라우저에서는 영상을 잴 수 없습니다.');
      return;
    }

    const collected: FrameSample[] = [];
    samplesRef.current = collected;
    let previous: Float32Array | null = null;
    let handle = 0;

    const onFrame = (_now: number, meta: { mediaTime: number }) => {
      ctx.drawImage(video, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const gray = new Float32Array(width * height);
      let diff = 0;
      for (let p = 0, q = 0; p < data.length; p += 4, q += 1) {
        gray[q] = data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114;
        if (previous) diff += Math.abs(gray[q] - previous[q]);
      }
      const last = collected[collected.length - 1];
      // 같은 프레임이 두 번 찍히면 건너뛴다(일시정지 · 탭 전환 뒤에 생긴다).
      if (!last || meta.mediaTime > last.t + 1e-4) {
        collected.push({
          t: meta.mediaTime,
          energy: previous ? diff / gray.length : 0,
        });
      }
      previous = gray;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setProgress(Math.min(1, meta.mediaTime / video.duration));
      }
      if (!video.ended) handle = video.requestVideoFrameCallback(onFrame);
    };

    // 탭을 가리면 프레임 콜백이 멈춘다 — 그동안 영상만 흘러가지 않게 같이 세운다.
    const onVisibility = () => {
      if (document.hidden) video.pause();
      else void video.play();
    };
    document.addEventListener('visibilitychange', onVisibility);

    await new Promise<void>((resolve) => {
      video.addEventListener('ended', () => resolve(), { once: true });
      handle = video.requestVideoFrameCallback(onFrame);
      video.currentTime = 0;
      video.playbackRate = 1;
      video.muted = true;
      video.play().catch(() => {
        fail('영상을 재생하지 못했습니다. 다른 파일로 해 보세요.');
        resolve();
      });
    });
    video.cancelVideoFrameCallback(handle);
    document.removeEventListener('visibilitychange', onVisibility);

    if (collected.length < 10) {
      fail('영상에서 프레임을 읽지 못했습니다. 다른 파일로 해 보세요.');
      return;
    }
    const proposal = suggestSpan(collected);
    setSamples([...collected]);
    setSuggested(proposal);
    const initial = proposal ?? { start: 0, end: collected.length - 1 };
    setSpan(initial);
    setStatus('ready');
    setMessage(
      proposal
        ? '움직임으로 놓은 순간과 멈춘 순간을 짐작했습니다. 한 프레임씩 넘기며 맞춰 주세요.'
        : '움직임을 찾지 못했습니다. 놓은 순간과 멈춘 순간을 직접 골라 주세요.',
    );
    video.pause();
    video.currentTime = collected[initial.start].t;
    setCursor(initial.start);
  }, []);

  const onFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const video = videoRef.current;
    if (!file || !video) return;

    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(file);
    urlRef.current = url;
    setSamples([]);
    setSpan(null);
    setSuggested(null);
    setProgress(0);
    setMessage('');

    if (!supportsFrameCallback(video)) {
      fail(
        '이 브라우저는 프레임 단위로 잴 수 없습니다. 최신 크롬 · 사파리 · 파이어폭스에서 열어 주세요.',
      );
      return;
    }

    setStatus('analyzing');
    video.src = url;
    video.addEventListener(
      'loadedmetadata',
      () => {
        // 길이를 모르는 영상(일부 webm 은 `Infinity` 다)은 재 보고 끝에서 판단한다.
        if (Number.isFinite(video.duration) && video.duration > MAX_VIDEO_S) {
          fail(
            `${Math.round(MAX_VIDEO_S / 60)}분보다 긴 영상은 잴 수 없습니다. 놓기 조금 전부터 멈춘 조금 뒤까지만 남겨 주세요.`,
          );
          return;
        }
        void analyze(video);
      },
      { once: true },
    );
    video.addEventListener(
      'error',
      () => fail('이 영상 파일을 열지 못했습니다. mp4 · mov 파일로 해 보세요.'),
      { once: true },
    );
  };

  // 사람이 영상 막대로 옮기거나 재생하면 프레임 번호를 따라간다.
  const syncCursor = () => {
    const video = videoRef.current;
    if (!video || status !== 'ready') return;
    setCursor(frameAt(samples, video.currentTime));
  };

  const step = (frames: number) => showFrame(cursor + frames);
  const stepSeconds = (seconds: number) =>
    showFrame(frameAt(samples, samples[cursor].t + seconds));

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play();
    else video.pause();
  };

  const markStart = () =>
    setSpan((s) =>
      s ? { start: Math.min(cursor, s.end - 1), end: s.end } : s,
    );
  const markEnd = () =>
    setSpan((s) =>
      s ? { start: s.start, end: Math.max(cursor, s.start + 1) } : s,
    );

  const durationCs =
    span && samples.length ? spanCentiseconds(samples, span) : 0;
  const method =
    suggested &&
    span &&
    suggested.start === span.start &&
    suggested.end === span.end
      ? 'auto'
      : 'manual';

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (status !== 'ready') return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const sign = event.key === 'ArrowLeft' ? -1 : 1;
      if (event.shiftKey) stepSeconds(sign);
      else step(sign);
    }
  };

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-bold tracking-tight">1. 영상 고르기</h2>
        <p className="text-sm text-muted-foreground">
          영상은 <strong>이 기기를 떠나지 않습니다.</strong> 브라우저가 화면에서
          바로 재고, 보내는 것은 잰 시간과 유튜브 주소뿐입니다. 놓기 조금 전부터
          멈춘 조금 뒤까지 끊지 않고 찍은 영상을 골라 주세요. 슬로모션 영상은
          시간이 늘어나 쓸 수 없습니다.
        </p>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-secondary">
          <FilmIcon className="size-4" aria-hidden />
          영상 파일 고르기
          <input
            type="file"
            accept="video/*"
            className="sr-only"
            onChange={onFile}
          />
        </label>
      </section>

      <div
        className={status === 'idle' ? 'hidden' : 'space-y-4'}
        onKeyDown={onKeyDown}
      >
        <div className="overflow-hidden rounded-lg bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            preload="auto"
            controls={status === 'ready'}
            onSeeked={syncCursor}
            onTimeUpdate={playing ? syncCursor : undefined}
            onPlay={() => setPlaying(true)}
            onPause={() => {
              setPlaying(false);
              syncCursor();
            }}
            className="mx-auto max-h-[60vh] w-full"
          />
        </div>

        {status === 'analyzing' && (
          <div role="status" className="space-y-2">
            <p className="text-sm">
              한 프레임씩 움직임을 재는 중입니다 — 영상 길이만큼 걸립니다. 이
              탭을 열어 두세요.
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-primary transition-[width]"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {message && (
          <p
            role={status === 'error' ? 'alert' : 'status'}
            className={
              status === 'error'
                ? 'text-sm text-destructive'
                : 'text-sm text-muted-foreground'
            }
          >
            {message}
          </p>
        )}

        {status === 'ready' && span && (
          <>
            <EnergyChart
              samples={samples}
              span={span}
              cursor={cursor}
              onPick={(t) => showFrame(frameAt(samples, t))}
            />

            <section className="space-y-3">
              <h2 className="text-lg font-bold tracking-tight">
                2. 놓은 순간 · 멈춘 순간 맞추기
              </h2>
              <p className="text-sm text-muted-foreground">
                <strong>놓은 순간</strong>은 손가락이 축에서 떨어진 첫 프레임,{' '}
                <strong>멈춘 순간</strong>은 원판이 바닥에 처음 닿은
                프레임입니다. ← → 키로 한 프레임, Shift 와 함께 누르면 1초씩
                옮깁니다.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => stepSeconds(-1)}
                  aria-label="1초 전으로"
                >
                  <ChevronsLeftIcon className="size-4" aria-hidden />
                  1초
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => step(-1)}
                  aria-label="이전 프레임"
                >
                  <ChevronLeftIcon className="size-4" aria-hidden />
                  프레임
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={togglePlay}
                  aria-label={playing ? '멈추기' : '재생'}
                >
                  {playing ? (
                    <PauseIcon className="size-4" aria-hidden />
                  ) : (
                    <PlayIcon className="size-4" aria-hidden />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => step(1)}
                  aria-label="다음 프레임"
                >
                  프레임
                  <ChevronRightIcon className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => stepSeconds(1)}
                  aria-label="1초 후로"
                >
                  1초
                  <ChevronsRightIcon className="size-4" aria-hidden />
                </Button>
                <span className="text-xs text-muted-foreground tabular-nums">
                  영상 속 {samples[cursor].t.toFixed(3)}초 · {cursor + 1}번째
                  프레임
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <MarkCard
                  icon={<HandIcon className="size-4" aria-hidden />}
                  title="놓은 순간"
                  time={samples[span.start].t}
                  onMark={markStart}
                  onShow={() => showFrame(span.start)}
                  markLabel="지금 프레임을 놓은 순간으로"
                />
                <MarkCard
                  icon={<FlagIcon className="size-4" aria-hidden />}
                  title="멈춘 순간"
                  time={samples[span.end].t}
                  onMark={markEnd}
                  onShow={() => showFrame(span.end)}
                  markLabel="지금 프레임을 멈춘 순간으로"
                />
              </div>

              <div className="rounded-lg border border-border bg-secondary/40 p-4">
                <p className="text-sm text-muted-foreground">잰 시간</p>
                <p className="font-mono text-4xl font-bold tabular-nums">
                  {formatCentiseconds(durationCs)}
                  <span className="ml-1 text-lg font-normal">초</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {fps && interval
                    ? `이 영상은 1초에 ${Math.round(fps)}장이라 한 프레임이 ${interval.toFixed(3)}초입니다 — 기록은 ±${interval.toFixed(2)}초 안에서 맞습니다.`
                    : '프레임 간격을 알 수 없습니다.'}
                  {fps && fps < 25
                    ? ' 1초에 30장보다 적게 찍힌 영상입니다. 60장으로 찍으면 더 정확합니다.'
                    : ''}
                  {fps && fps >= 100
                    ? ' 1초에 100장이 넘습니다 — 슬로모션으로 늘린 영상이면 기록이 되지 않습니다.'
                    : ''}
                </p>
              </div>
            </section>

            <SubmitForm
              gameId={gameId}
              rankingHref={rankingHref}
              durationCs={durationCs}
              startMs={Math.round(samples[span.start].t * 1000)}
              fps={fps}
              trace={downsampleTrace(samples, span)}
              method={method}
            />
          </>
        )}
      </div>
    </div>
  );
}

function MarkCard({
  icon,
  title,
  time,
  onMark,
  onShow,
  markLabel,
}: {
  icon: React.ReactNode;
  title: string;
  time: number;
  onMark: () => void;
  onShow: () => void;
  markLabel: string;
}) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-medium">
          {icon}
          {title}
        </span>
        <button
          type="button"
          onClick={onShow}
          className="text-xs text-muted-foreground tabular-nums hover:underline"
        >
          영상 속 {time.toFixed(3)}초 보기
        </button>
      </div>
      <Button type="button" className="mt-2 w-full" onClick={onMark}>
        {markLabel}
      </Button>
    </div>
  );
}

/**
 * 영상 전체의 움직임 곡선 — 놓은 · 멈춘 순간 표시와 지금 프레임 막대.
 *
 * 누르면 그 시각의 프레임으로 간다. 그리는 점은 600개로 줄인다(칸마다 최댓값) —
 * 1분 60fps 영상이면 프레임이 3,600개라 그대로 그리면 선이 뭉개진다.
 */
function EnergyChart({
  samples,
  span,
  cursor,
  onPick,
}: {
  samples: readonly FrameSample[];
  span: Span;
  cursor: number;
  onPick: (t: number) => void;
}) {
  const W = 600;
  const H = 110;
  const top = 8;
  // 글자 두 줄 — 놓음 · 멈춤이 붙어 있어도 겹치지 않게 줄을 나눈다.
  const bottom = 32;
  const plotH = H - top - bottom;
  const t0 = samples[0].t;
  const t1 = samples[samples.length - 1].t;
  const width = Math.max(t1 - t0, 1e-6);
  const x = (t: number) => ((t - t0) / width) * W;

  const path = useMemo(() => {
    const buckets = Math.min(600, samples.length);
    const peaks = Array.from({ length: buckets }, () => 0);
    for (const s of samples) {
      const i = Math.min(
        buckets - 1,
        Math.floor(((s.t - t0) / width) * buckets),
      );
      peaks[i] = Math.max(peaks[i], s.energy);
    }
    const max = Math.max(...peaks, 1e-6);
    return peaks
      .map(
        (v, i) =>
          `${i === 0 ? 'M' : 'L'}${((i / (buckets - 1 || 1)) * W).toFixed(1)} ${(top + plotH - (v / max) * plotH).toFixed(1)}`,
      )
      .join(' ');
  }, [samples, t0, width, plotH]);

  const sx = x(samples[span.start].t);
  const ex = x(samples[span.end].t);
  const cx = x(samples[cursor].t);

  const onClick = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    onPick(t0 + ratio * width);
  };

  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full cursor-crosshair touch-none"
        onClick={onClick}
        role="img"
        aria-label={`영상 전체의 움직임 곡선. 놓은 순간 ${samples[span.start].t.toFixed(2)}초, 멈춘 순간 ${samples[span.end].t.toFixed(2)}초. 누르면 그 순간으로 갑니다.`}
      >
        <rect
          x={sx}
          y={top}
          width={Math.max(0, ex - sx)}
          height={plotH}
          className="fill-primary/10"
        />
        <line
          x1={0}
          x2={W}
          y1={top + plotH}
          y2={top + plotH}
          className="stroke-border"
          strokeWidth={1}
        />
        <path
          d={path}
          fill="none"
          className="stroke-primary"
          strokeWidth={2}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {[
          { at: sx, label: '놓음', anchor: 'start' as const, row: 0 },
          { at: ex, label: '멈춤', anchor: 'end' as const, row: 1 },
        ].map(({ at, label, anchor, row }) => (
          <g key={label}>
            <line
              x1={at}
              x2={at}
              y1={top}
              y2={top + plotH}
              className="stroke-foreground"
              strokeWidth={1.5}
            />
            <text
              x={anchor === 'start' ? at + 3 : at - 3}
              y={top + plotH + 12 + row * 13}
              textAnchor={anchor}
              className="fill-foreground text-[11px]"
            >
              {label}
            </text>
          </g>
        ))}
        <line
          x1={cx}
          x2={cx}
          y1={top - 4}
          y2={top + plotH}
          className="stroke-retro-teal"
          strokeWidth={2}
          strokeDasharray="3 2"
        />
      </svg>
      <figcaption className="mt-1 text-xs text-muted-foreground">
        영상 전체의 움직임 세기입니다. 점선이 지금 프레임이고, 색칠한 구간이 잰
        시간입니다. 곡선을 누르면 그 순간으로 갑니다.
      </figcaption>
    </figure>
  );
}

const FIELD =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

function SubmitForm({
  gameId,
  rankingHref,
  durationCs,
  startMs,
  fps,
  trace,
  method,
}: {
  gameId: string;
  rankingHref: string;
  durationCs: number;
  startMs: number;
  fps: number | null;
  trace: number[];
  method: 'auto' | 'manual';
}) {
  const [state, action, pending] = useActionState<SpinFormState, FormData>(
    submitSpinRecord,
    SPIN_FORM_INITIAL,
  );
  const [youtube, setYoutube] = useState('');
  const uid = useId();
  const youtubeId = parseYouTubeId(youtube);
  const tooShort = durationCs < CENTISECONDS_MIN;

  if (state.ok) {
    return (
      <section className="rounded-lg border border-border bg-secondary/40 p-4">
        <p role="status" className="text-sm">
          {state.message}
        </p>
        <Link
          href={rankingHref}
          className="mt-2 inline-block text-sm underline"
        >
          랭킹 보러 가기
        </Link>
      </section>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <h2 className="text-lg font-bold tracking-tight">3. 랭킹에 보내기</h2>
      <p className="text-sm text-muted-foreground">
        방금 고른 영상을 <strong>자르지 말고 그대로</strong> 유튜브에 올려
        주세요 (「일부 공개」면 됩니다). 잰 시각이 원본 영상 기준이라, 자르면
        랭킹의 다시 보기가 어긋납니다. 영상을 보고 확인한 뒤에 랭킹에 올립니다.
      </p>

      <input type="hidden" name="gameId" value={gameId} />
      <input type="hidden" name="durationCs" value={durationCs} />
      <input type="hidden" name="startMs" value={startMs} />
      <input type="hidden" name="endMs" value={startMs + durationCs * 10} />
      <input type="hidden" name="fps" value={fps ?? ''} />
      <input type="hidden" name="trace" value={JSON.stringify(trace)} />
      <input type="hidden" name="method" value={method} />

      {/* 덫 칸 — 댓글 폼과 같다. */}
      <div
        className="absolute left-[-9999px] h-0 w-0 overflow-hidden"
        aria-hidden
      >
        <label htmlFor={`${uid}-website`}>홈페이지</label>
        <input
          id={`${uid}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${uid}-nickname`} className="text-sm font-medium">
            이름
          </label>
          <input
            id={`${uid}-nickname`}
            name="nickname"
            maxLength={NICKNAME_MAX}
            placeholder="비워 두면 «이름 없음»"
            autoComplete="nickname"
            className={FIELD}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${uid}-top`} className="text-sm font-medium">
            팽이 이름
          </label>
          <input
            id={`${uid}-top`}
            name="topName"
            maxLength={TOP_NAME_MAX}
            placeholder="예) 빨강 대 · 이쑤시개 축"
            className={FIELD}
          />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor={`${uid}-youtube`} className="text-sm font-medium">
          유튜브 영상 주소
        </label>
        <input
          id={`${uid}-youtube`}
          name="youtubeUrl"
          required
          inputMode="url"
          value={youtube}
          onChange={(event) => setYoutube(event.target.value)}
          placeholder="https://youtu.be/…"
          aria-describedby={`${uid}-youtube-note`}
          className={FIELD}
        />
        <p id={`${uid}-youtube-note`} className="text-xs text-muted-foreground">
          {youtube && !youtubeId
            ? '유튜브 영상 주소가 아닌 것 같습니다. 공유 단추가 주는 주소를 붙여 주세요.'
            : youtubeId
              ? `영상 ${youtubeId} 을(를) 붙였습니다.`
              : 'youtu.be/… · youtube.com/shorts/… 모두 됩니다.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          role={state.message ? 'alert' : undefined}
          className={
            state.message
              ? 'text-sm text-destructive'
              : 'text-xs text-muted-foreground'
          }
        >
          {state.message ||
            (tooShort
              ? '1초보다 짧은 기록은 올릴 수 없습니다.'
              : `${formatCentiseconds(durationCs)}초로 보냅니다.`)}
        </p>
        <Button
          type="submit"
          size="lg"
          disabled={pending || !youtubeId || tooShort}
        >
          {pending ? '보내는 중…' : '기록 보내기'}
        </Button>
      </div>
    </form>
  );
}
