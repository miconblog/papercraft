'use client';

/**
 * 기록 다시 보기 — 유튜브 영상 위에 스톱워치를 얹는다 (IDE-047)
 *
 * 랭킹을 보는 사람이 "정말 그만큼 돌았나"를 **자기 눈으로** 확인하는 자리다.
 * 영상이 놓은 순간 조금 앞에서 시작하고, 영상의 재생 위치를 읽어 스톱워치가
 * 함께 흐른다 — 놓은 순간에 0.00 에서 출발해 원판이 닿은 순간에 기록에서 멈춘다.
 * 관리자도 같은 것으로 승인한다(`admin/spin-records`).
 *
 * ## 누르기 전에는 유튜브에 닿지 않는다
 *
 * 처음에는 단추만 있다. 누르면 그때 유튜브 플레이어 스크립트를 부르고, 임베드도
 * 쿠키를 덜 남기는 `youtube-nocookie.com` 이다. 랭킹 목록을 연 것만으로 방문자가
 * 유튜브에 알려지지 않게 한다.
 *
 * ## 시각이 맞는 조건
 *
 * 기록의 시작 · 끝은 **올린 사람의 원본 파일** 속 시각이다. 유튜브에 자르지 않고
 * 그대로 올렸을 때만 맞는다 — 올리는 화면이 그렇게 안내한다. 어긋나 보이면
 * 관리자가 승인 전에 고친다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { PlayIcon, RotateCcwIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatCentiseconds } from '@/lib/spin-records/measure';
import { EMBED_HOST, watchUrl } from '@/lib/spin-records/youtube';

type YTPlayer = {
  getCurrentTime(): number;
  getPlayerState(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  destroy(): void;
};

type YTNamespace = {
  Player: new (
    element: HTMLElement,
    options: {
      host?: string;
      videoId: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, number | string>;
      events?: { onReady?: () => void };
    },
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

/** 플레이어 스크립트를 한 번만 부른다. 같은 화면에 재생 칸이 여럿이어도 그렇다. */
function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      reject(new Error('유튜브 플레이어를 부르지 못했습니다.'));
    };
    document.head.appendChild(script);
  });
  return apiPromise;
}

/** 놓은 순간보다 이만큼 앞에서 시작한다 — 손이 들어오는 것부터 보이게. */
const LEAD_IN_S = 1.5;
/** 멈춘 뒤 이만큼 더 보여 주고 멈춘다. */
const TAIL_S = 1.5;

export type SpinReplayProps = {
  youtubeId: string;
  startMs: number;
  endMs: number;
  durationCs: number;
};

type Phase = 'before' | 'spinning' | 'stopped';

export function SpinReplay({
  youtubeId,
  startMs,
  endMs,
  durationCs,
}: SpinReplayProps) {
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedCs, setElapsedCs] = useState(0);
  const [phase, setPhase] = useState<Phase>('before');
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);

  const startS = startMs / 1000;
  const endS = endMs / 1000;

  const replayFrom = useCallback((seconds: number) => {
    const player = playerRef.current;
    if (!player) return;
    player.seekTo(Math.max(0, seconds), true);
    player.playVideo();
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!opened || !container) return;
    let cancelled = false;
    let frame = 0;
    let pausedAtTail = false;

    const tick = () => {
      const player = playerRef.current;
      if (player) {
        const t = player.getCurrentTime();
        if (t < startS) {
          setPhase('before');
          setElapsedCs(0);
          pausedAtTail = false;
        } else if (t < endS) {
          setPhase('spinning');
          setElapsedCs(Math.round((t - startS) * 100));
          pausedAtTail = false;
        } else {
          setPhase('stopped');
          setElapsedCs(durationCs);
          // 멈춘 장면을 조금 보여 주고 세운다. 한 번만 — 사람이 다시 누르면 이어 본다.
          if (!pausedAtTail && t >= endS + TAIL_S) {
            pausedAtTail = true;
            player.pauseVideo();
          }
        }
      }
      frame = requestAnimationFrame(tick);
    };

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        // 플레이어가 자리를 iframe 으로 **바꿔 끼운다.** React 가 그린 요소를
        // 내주면 언마운트 때 React 가 없는 요소를 지우려다 터지므로, 안에 따로
        // 만든 요소를 내준다.
        const slot = document.createElement('div');
        container.replaceChildren(slot);
        playerRef.current = new YT.Player(slot, {
          host: EMBED_HOST,
          videoId: youtubeId,
          width: '100%',
          height: '100%',
          playerVars: {
            start: Math.max(0, Math.floor(startS - LEAD_IN_S)),
            playsinline: 1,
            rel: 0,
            autoplay: 1,
            mute: 1,
          },
          events: {
            onReady: () => replayFrom(startS - LEAD_IN_S),
          },
        });
        frame = requestAnimationFrame(tick);
      })
      .catch((cause: Error) => setError(cause.message));

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      playerRef.current?.destroy();
      playerRef.current = null;
      container.replaceChildren();
    };
  }, [opened, youtubeId, startS, endS, durationCs, replayFrom]);

  if (!opened) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => setOpened(true)}>
          <PlayIcon className="size-4" aria-hidden />
          스톱워치와 함께 영상 보기
        </Button>
        <a
          href={watchUrl(youtubeId, startMs)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-muted-foreground hover:underline"
        >
          유튜브에서 열기
        </a>
      </div>
    );
  }

  const label =
    phase === 'before'
      ? '곧 놓습니다'
      : phase === 'spinning'
        ? '도는 중'
        : '원판이 닿았다';

  return (
    <div className="space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
        <div ref={mountRef} className="absolute inset-0" />
        {/* 스톱워치 — 영상 위 왼쪽 위. 누르기를 막지 않게 포인터를 통과시킨다. */}
        <div
          className="pointer-events-none absolute top-3 left-3 rounded-md bg-black/70 px-3 py-1.5 text-white"
          aria-live="off"
        >
          <div className="text-[11px] opacity-80">{label}</div>
          <div className="font-mono text-2xl font-bold tabular-nums">
            {formatCentiseconds(elapsedCs)}
            <span className="ml-0.5 text-sm font-normal">초</span>
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}{' '}
          <a
            href={watchUrl(youtubeId, startMs)}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            유튜브에서 열기
          </a>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => replayFrom(startS - LEAD_IN_S)}
        >
          <RotateCcwIcon className="size-4" aria-hidden />
          놓는 순간부터 다시
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => replayFrom(endS - 2)}
        >
          멈추는 순간 보기
        </Button>
      </div>
    </div>
  );
}
