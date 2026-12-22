/**
 * 팽이 경기장 — 과녁 고리 다섯 + 촬영 틀 (IDE-047)
 *
 * 팽이를 이 판 위에서 돌린다. 두 가지 쓰임이 한 장에 겹친다.
 *
 * 1. **멈춘 자리 놀이** — 쓰러진 팽이의 축 끝이 닿은 고리가 점수다(5~1점).
 * 2. **랭킹 영상** — 네 모서리의 ㄱ자 표식이 휴대폰 화면에 다 들어오게 찍는다.
 *    가운데 십자선이 놓을 자리다.
 *
 * 고리는 아주 옅게 번갈아 칠한다. 진하게 칠하면 팽이 줄무늬와 다투어 영상에서
 * 멈춘 순간이 흐려진다.
 */
import {
  ARENA_CENTER,
  ARENA_RADIUS_MM,
  BOARD,
  FRAME_MARK,
  RINGS,
} from '../dimensions.ts';
import {
  ART_LAYER_ID,
  INK_COLOR,
  RULE_COLOR,
  circle,
  group,
  line,
  path,
  svgDocument,
  text,
} from '../../../shared/svg.ts';

const RING_TINT = '#f3efe6';
const RING_LINE = '#8a7f6a';

/** 고리 i의 바깥 반지름 — 0이 가운데 5점 원이다. */
export const ringOuterRadiusMm = (i: number): number =>
  RINGS.bullRadiusMm + RINGS.stepMm * i;

/** 네 모서리 ㄱ자. 모서리마다 꺾인 선 하나다. */
const frameMarks = (): string[] => {
  const { insetMm: a, armMm: arm } = FRAME_MARK;
  const w = BOARD.widthMm;
  const h = BOARD.heightMm;
  const corners: readonly [number, number, number, number][] = [
    [a, a, 1, 1],
    [w - a, a, -1, 1],
    [a, h - a, 1, -1],
    [w - a, h - a, -1, -1],
  ];
  return corners.map(([x, y, dx, dy]) =>
    path(`M ${x + dx * arm} ${y} L ${x} ${y} L ${x} ${y + dy * arm}`, {
      fill: 'none',
      stroke: INK_COLOR,
      'stroke-width': FRAME_MARK.lineWidthMm,
      'stroke-linecap': 'square',
    }),
  );
};

export const renderArena = (): string => {
  const { xMm: cx, yMm: cy } = ARENA_CENTER;
  const count = RINGS.points.length;

  // 바깥 고리부터 그려 안쪽이 위에 앉게 한다.
  const rings = Array.from({ length: count }, (_, k) => count - 1 - k).map(
    (i) =>
      circle(cx, cy, ringOuterRadiusMm(i), {
        fill: i % 2 === 0 ? RING_TINT : '#ffffff',
        stroke: RING_LINE,
        'stroke-width': RINGS.lineWidthMm,
      }),
  );

  // 점수는 12시 방향에 고리 띠 한가운데에 적는다. 가운데 원은 십자 위에 적는다.
  const labels = RINGS.points.map((points, i) => {
    const inner = i === 0 ? 0 : ringOuterRadiusMm(i - 1);
    const mid = i === 0 ? 0 : (inner + ringOuterRadiusMm(i)) / 2;
    return text(String(points), cx, cy - (i === 0 ? 10.6 : mid), 4.2, {
      'text-anchor': 'middle',
      'font-weight': 700,
      fill: RING_LINE,
    });
  });

  // 놓을 자리 — 가운데 십자. 고리 하나 반만큼만 뻗는다(판 전체를 가르면 시끄럽다).
  const reach = RINGS.bullRadiusMm * 0.4;
  const crosshair = [
    line(cx - reach, cy, cx + reach, cy),
    line(cx, cy - reach, cx, cy + reach),
  ];

  return svgDocument({
    widthMm: BOARD.widthMm,
    heightMm: BOARD.heightMm,
    title: '종이 팽이 · 경기장',
    children: [
      group({ id: ART_LAYER_ID }, [
        ...rings,
        circle(cx, cy, ARENA_RADIUS_MM, {
          fill: 'none',
          stroke: INK_COLOR,
          'stroke-width': 1,
        }),
        group({ stroke: INK_COLOR, 'stroke-width': 0.35 }, crosshair),
        ...labels,
        ...frameMarks(),
        text(
          '놓은 순간부터 멈출 때까지 끊지 않고 · 네 모서리가 다 보이게',
          cx,
          6.4,
          2.6,
          {
            'text-anchor': 'middle',
            fill: RULE_COLOR,
          },
        ),
        text('종이 팽이 경기장', cx, BOARD.heightMm - 6.2, 3.6, {
          'text-anchor': 'middle',
          'font-weight': 700,
          fill: INK_COLOR,
        }),
      ]),
    ],
  });
};
