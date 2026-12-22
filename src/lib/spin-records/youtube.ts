/**
 * 유튜브 주소 다루기 (IDE-047)
 *
 * 랭킹의 증거는 **유튜브에 있는 영상**이다. 우리 저장소에는 영상 id 열한 글자만
 * 남는다 — 영상을 내리고 싶으면 올린 사람이 유튜브에서 지우면 되고, 그 순간
 * 랭킹의 재생 칸도 함께 빈다. 우리가 지울 것을 기다릴 필요가 없다.
 *
 * 주소를 통째로 저장하지 않는 것은 **우리가 그리는 링크를 우리가 정하기
 * 위해서**다. 사람이 붙인 주소를 그대로 화면에 걸면 `javascript:` 든 남의 사이트든
 * 걸린다. id 만 꺼내 두면 링크는 늘 `youtube.com` 이다.
 */

/** 유튜브 영상 id — 영문 대소문자 · 숫자 · `-` · `_` 열한 글자. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]);

/** 경로가 `/<접두>/<id>` 모양인 것들 — 쇼츠 · 임베드 · 라이브. */
const PATH_PREFIXES = ['shorts', 'embed', 'live', 'v'];

export const isVideoId = (value: string): boolean => VIDEO_ID.test(value);

/**
 * 붙여 넣은 주소 → 영상 id. 못 알아보면 `null`.
 *
 * 받는 모양: `youtu.be/<id>`, `youtube.com/watch?v=<id>`, `/shorts/<id>`,
 * `/embed/<id>`, `/live/<id>`. 앞의 `https://` 를 빼고 붙여도 된다 — 휴대폰
 * 공유 단추가 주는 글자가 가끔 그렇다. id 만 붙여도 받는다.
 */
export function parseYouTubeId(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (isVideoId(value)) return value;

  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.toLowerCase();
  if (!HOSTS.has(host)) return null;

  const segments = url.pathname.split('/').filter(Boolean);
  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = segments[0] ?? null;
  } else if (segments[0] === 'watch') {
    candidate = url.searchParams.get('v');
  } else if (segments.length >= 2 && PATH_PREFIXES.includes(segments[0])) {
    candidate = segments[1];
  }
  return candidate && isVideoId(candidate) ? candidate : null;
}

/** 유튜브에서 그 순간부터 여는 주소. `t` 는 정수 초만 받는다 — 내림한다. */
export const watchUrl = (videoId: string, startMs = 0): string => {
  const t = Math.max(0, Math.floor(startMs / 1000));
  return `https://www.youtube.com/watch?v=${videoId}${t > 0 ? `&t=${t}s` : ''}`;
};

/**
 * 쿠키를 덜 남기는 임베드 주인. 재생을 누르기 전에는 이 주소에도 닿지 않는다
 * (`SpinReplay`) — 랭킹 목록을 열었다는 이유만으로 방문자가 유튜브에 알려지지
 * 않게 한다.
 */
export const EMBED_HOST = 'https://www.youtube-nocookie.com';
