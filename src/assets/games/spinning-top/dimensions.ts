/**
 * 종이 팽이 치수 (IDE-047)
 *
 * 도안 정의(`./index.ts`)와 아트워크 생성기(`./artwork/`)가 **이 파일 하나**를
 * 읽는다. 슬롯 좌표와 그림이 같은 상수에서 나와야 어긋나지 않는다.
 *
 * 단위는 전부 mm, 원점은 파트 좌상단이다.
 */

export const GAME_ID = 'spinning-top';

export const artworkPath = (partId: string): string =>
  `/games/${GAME_ID}/${partId}.svg`;

// ── 경기장 (보드) ─────────────────────────────────────────────────────

/**
 * 경기장 — **정사각**이다. 윷판과 같은 198mm라 A4 세로 한 장에 들어간다.
 *
 * 파트 검증이 `widthMm >= heightMm`를 `landscape`로 읽으므로 정사각 보드는
 * `landscape`로 선언한다(윷놀이가 처음 밟은 규칙).
 */
export const BOARD = { widthMm: 198, heightMm: 198 } as const;

export const ARENA_CENTER = {
  xMm: BOARD.widthMm / 2,
  yMm: BOARD.heightMm / 2,
} as const;

/**
 * 과녁 고리 — 안쪽부터 5 · 4 · 3 · 2 · 1점.
 *
 * 영상 없이 둘이 겨루는 「멈춘 자리」 놀이가 이 고리를 쓴다. 한 칸 18mm는
 * 가장 큰 원판(지름 80)이 쓰러져도 고리 두 칸 안에 눕는 폭이다 — 그보다 좁으면
 * 원판 하나가 고리 셋을 덮어 어느 칸인지 다투게 된다.
 */
export const RINGS = {
  /** 가운데 5점 원의 반지름. */
  bullRadiusMm: 14,
  stepMm: 18,
  points: [5, 4, 3, 2, 1],
  lineWidthMm: 0.6,
} as const;

/** 고리 바깥 끝 = 경기장 끝. 이 원 밖으로 굴러 나가면 0점이다. */
export const ARENA_RADIUS_MM =
  RINGS.bullRadiusMm + RINGS.stepMm * (RINGS.points.length - 1); // 86

/**
 * 촬영 틀 — 네 모서리의 ㄱ자 표식.
 *
 * 휴대폰 화면에 이 넷이 다 들어오게 찍으면 경기장 전체가 담긴다. 영상의 움직임을
 * 재는 것(`lib/spin-records/measure.ts`)은 화면 전체를 보므로, 판 밖의 손이나
 * 그림자가 덜 들어올수록 멈춘 순간이 또렷해진다.
 */
export const FRAME_MARK = {
  insetMm: 5,
  armMm: 14,
  lineWidthMm: 1.2,
} as const;

// ── 팽이 전개도 (조립물) ──────────────────────────────────────────────

/** A4 세로에서 가장자리 10mm씩을 뺀 자리. */
export const TOP_SHEET = { widthMm: 190, heightMm: 277 } as const;

/**
 * 원판 셋 — 대 · 중 · 소.
 *
 * 크면 무거워 오래 돌지만 처음에 세게 돌리기 어렵고, 작으면 그 반대다. 어느
 * 것이 가장 오래 도는지는 접어 본 사람이 랭킹으로 알려 준다.
 *
 * 각 원판에 **줄무늬 여덟 쪽**이 있다. 칠한 쪽과 흰 쪽이 번갈아 도는 것이
 * 눈에도, 영상으로 재는 프로그램에도 "아직 돈다"를 가장 크게 말해 준다.
 */
export const DISCS = [
  { id: 'large', label: '대', diameterMm: 80, cx: 52, cy: 52 },
  { id: 'medium', label: '중', diameterMm: 64, cx: 140, cy: 44 },
  { id: 'small', label: '소', diameterMm: 50, cx: 140, cy: 112 },
] as const;

export type Disc = (typeof DISCS)[number];

export const DISC_SECTORS = 8;

/** 이름이 앉는 흰 가운데 원 — 원판 반지름의 비율이다. */
export const HUB_RATIO = 0.36;

/** 축이 꽂히는 구멍 표시(십자)의 반 길이. */
export const HOLE_MARK_MM = 2.2;

/** 이름 글자. 가장 작은 원판의 흰 원에도 두 줄로 들어가지 않고 한 줄로 앉는다. */
export const NAME = {
  fontSizeMm: 2.8,
  /** 구멍 아래로 이만큼 내려 적는다 — 축이 글자를 뚫지 않는다. */
  offsetMm: 4.6,
} as const;

/** 원판의 흰 가운데 원 반지름. */
export const hubRadiusMm = (disc: Disc): number =>
  (disc.diameterMm / 2) * HUB_RATIO;

/** 이름 칸 폭 — 흰 원 안에서 글자가 원을 넘지 않는 폭. */
export const nameMaxWidthMm = (disc: Disc): number => hubRadiusMm(disc) * 1.5;

/**
 * 축 띠 — 원판마다 하나.
 *
 * **긴 사다리꼴을 넓은 쪽부터 단단히 만다.** 윗변이 곧은 선이라 만 뒤에도
 * 위끝이 평평하고, 아랫변이 비스듬해서 바깥 겹일수록 짧아진다 — 그래서 만 것이
 * 위가 굵고 아래로 가늘어지는 **원뿔**이 된다. 가는 끝이 팽이의 발이고, 원판을
 * 발 쪽에서 밀어 올리면 굵어지는 자리에 저절로 끼어 멈춘다(풀 없이 선다).
 *
 * 처음 `coreFoldMm`을 한 번 접어 심을 만든다 — 맨 종이부터 말면 가운데가 비어
 * 축이 휜다. 마지막 `glueMm`에 풀을 발라 감은 것이 풀리지 않게 한다.
 */
export const AXLE = {
  xMm: 10,
  lengthMm: 170,
  /** 끝(풀칠 쪽)의 폭. 이보다 좁으면 풀 바를 자리가 없다. */
  tailWidthMm: 9,
  coreFoldMm: 12,
  glueMm: 28,
  gapMm: 7,
  /** 첫 띠의 윗변. 원판 아래로 내려온다. */
  topMm: 152,
} as const;

/** 원판마다의 축 띠 폭(= 축 길이). 큰 원판일수록 축이 길다. */
export const AXLE_WIDTH_MM: Record<Disc['id'], number> = {
  large: 42,
  medium: 36,
  small: 30,
};

/** 띠 하나의 윗변 y. 위에서부터 대 · 중 · 소 차례로 쌓는다. */
export const axleTopMm = (index: number): number => {
  let y = AXLE.topMm;
  for (let i = 0; i < index; i += 1) {
    y += AXLE_WIDTH_MM[DISCS[i].id] + AXLE.gapMm;
  }
  return y;
};

/** 띠의 아랫변 높이 — x 에서의 띠 폭. 왼쪽이 넓고 오른쪽 끝이 `tailWidthMm`다. */
export const axleWidthAt = (disc: Disc, xMm: number): number => {
  const head = AXLE_WIDTH_MM[disc.id];
  const t = (xMm - AXLE.xMm) / AXLE.lengthMm;
  return head + (AXLE.tailWidthMm - head) * t;
};

// ── 기록표 (부속) ────────────────────────────────────────────────────

/** A4 가로 반 장쯤. 냉장고에 붙여 두고 쓰는 크기다. */
export const RECORD_SHEET = {
  widthMm: 190,
  heightMm: 128,
  rows: 8,
  columns: ['이름', '팽이', '1회', '2회', '3회', '최고'],
  /** 열 너비 비율. 이름·팽이가 넓고 기록 칸은 "12.34초"가 들어갈 만큼이다. */
  columnWeights: [1.4, 1.2, 1, 1, 1, 1.1],
} as const;

/** 팽이 색 기본값 — 흑백으로 뽑아도 흰 쪽과 또렷이 갈리는 진한 빨강. */
export const DEFAULT_TOP_COLOR = '#c8412f';

/** 칠한 쪽이 받는 레이어. 색 슬롯의 `layerId`와 같다. */
export const TOP_COLOR_LAYER_ID = 'pc-top-color';
