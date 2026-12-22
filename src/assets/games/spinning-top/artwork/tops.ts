/**
 * 팽이 전개도 — 줄무늬 원판 셋 + 말아 만드는 축 띠 셋 (IDE-047)
 *
 * 원판은 칠한 쪽과 흰 쪽이 번갈아 여덟 쪽이다. 칠한 쪽이 팽이 색 슬롯을 받는다
 * (`pc-top-color`). 가운데 흰 원은 이름 자리이고, 그 위에 원판 크기(대·중·소)가
 * 적힌다 — 오린 뒤에도 어느 축과 짝인지 안다.
 *
 * 축 띠는 사다리꼴이다(`dimensions.ts`의 `AXLE`). 접는선 하나(심 만들기)와
 * 풀칠면 하나(감은 끝 붙이기)가 있다.
 */
import {
  AXLE,
  DISCS,
  DISC_SECTORS,
  DEFAULT_TOP_COLOR,
  HOLE_MARK_MM,
  TOP_COLOR_LAYER_ID,
  TOP_SHEET,
  axleTopMm,
  axleWidthAt,
  hubRadiusMm,
  type Disc,
} from '../dimensions.ts';
import {
  ART_LAYER_ID,
  INK_COLOR,
  RULE_COLOR,
  circle,
  glueHatch,
  group,
  line,
  markLayer,
  num,
  path,
  svgDocument,
  text,
} from '../../../shared/svg.ts';
import { SLOT_LAYER_ID } from '../../../../lib/schema/marks.ts';

const point = (cx: number, cy: number, r: number, angle: number) =>
  `${num(cx + r * Math.cos(angle))} ${num(cy + r * Math.sin(angle))}`;

/** 칠할 쪽 — 짝수 번째 부채꼴. 12시에서 시작한다. */
const paintedSectors = (disc: Disc): string[] => {
  const r = disc.diameterMm / 2;
  const step = (Math.PI * 2) / DISC_SECTORS;
  const sectors: string[] = [];
  for (let i = 0; i < DISC_SECTORS; i += 2) {
    const a0 = -Math.PI / 2 + step * i;
    const a1 = a0 + step;
    sectors.push(
      path(
        `M ${num(disc.cx)} ${num(disc.cy)} L ${point(disc.cx, disc.cy, r, a0)} ` +
          `A ${num(r)} ${num(r)} 0 0 1 ${point(disc.cx, disc.cy, r, a1)} Z`,
      ),
    );
  }
  return sectors;
};

/** 원판 그림 — 테두리 · 흰 가운데 원 · 구멍 십자 · 크기 글자. */
const discArt = (disc: Disc): string[] => {
  const r = disc.diameterMm / 2;
  const hub = hubRadiusMm(disc);
  return [
    circle(disc.cx, disc.cy, r, {
      fill: 'none',
      stroke: INK_COLOR,
      'stroke-width': 0.5,
    }),
    circle(disc.cx, disc.cy, hub, {
      fill: '#ffffff',
      stroke: INK_COLOR,
      'stroke-width': 0.35,
    }),
    line(disc.cx - HOLE_MARK_MM, disc.cy, disc.cx + HOLE_MARK_MM, disc.cy, {
      stroke: INK_COLOR,
      'stroke-width': 0.3,
    }),
    line(disc.cx, disc.cy - HOLE_MARK_MM, disc.cx, disc.cy + HOLE_MARK_MM, {
      stroke: INK_COLOR,
      'stroke-width': 0.3,
    }),
    text(disc.label, disc.cx, disc.cy - hub * 0.55, 2.4, {
      'text-anchor': 'middle',
      'font-weight': 700,
      fill: RULE_COLOR,
    }),
  ];
};

/** 축 띠 윤곽 — 윗변이 곧고 아랫변이 비스듬한 사다리꼴. */
const axleOutline = (disc: Disc, index: number): string => {
  const top = axleTopMm(index);
  const x0 = AXLE.xMm;
  const x1 = AXLE.xMm + AXLE.lengthMm;
  return path(
    `M ${num(x0)} ${num(top)} L ${num(x1)} ${num(top)} ` +
      `L ${num(x1)} ${num(top + axleWidthAt(disc, x1))} ` +
      `L ${num(x0)} ${num(top + axleWidthAt(disc, x0))} Z`,
  );
};

/** 심을 만드는 접는선 — 넓은 쪽 끝에서 `coreFoldMm` 안쪽, 띠를 가로지른다. */
const axleFold = (disc: Disc, index: number): string => {
  const top = axleTopMm(index);
  const x = AXLE.xMm + AXLE.coreFoldMm;
  return line(x, top, x, top + axleWidthAt(disc, x));
};

/** 감은 끝 풀칠면. 띠의 가장 좁은 폭만큼만 칠해 빗금이 오림선을 넘지 않는다. */
const axleGlue = (index: number): string[] => {
  const top = axleTopMm(index);
  const x = AXLE.xMm + AXLE.lengthMm - AXLE.glueMm;
  return glueHatch(x, top, AXLE.glueMm, AXLE.tailWidthMm);
};

const axleLabel = (disc: Disc, index: number): string => {
  const top = axleTopMm(index);
  return text(
    `${disc.label} 축 — 접는선부터 단단히 말기 →`,
    AXLE.xMm + AXLE.coreFoldMm + 4,
    top + 5,
    2.8,
    { fill: RULE_COLOR },
  );
};

/** 큰 원판 아래 빈자리에 두는 짧은 만드는 법. 자세한 것은 게임 방법에 있다. */
const HOW_TO = [
  '만드는 법',
  '1. 원판을 두꺼운 종이(과자 상자)에 붙여 오린다',
  '2. 가운데 십자를 연필 끝으로 뚫는다',
  '3. 축 띠를 접는선부터 단단히 말고 끝을 붙인다',
  '4. 가는 끝으로 원판 구멍에 꽂아 밀어 올린다',
] as const;

const howTo = (): string[] => {
  const x = 12;
  const y0 = 104;
  return HOW_TO.map((value, i) =>
    text(value, x, y0 + i * 6, i === 0 ? 3.2 : 2.7, {
      fill: i === 0 ? INK_COLOR : RULE_COLOR,
      'font-weight': i === 0 ? 700 : undefined,
    }),
  );
};

export const renderTops = (): string =>
  svgDocument({
    widthMm: TOP_SHEET.widthMm,
    heightMm: TOP_SHEET.heightMm,
    title: '종이 팽이 · 팽이 전개도',
    children: [
      group({ id: ART_LAYER_ID }, [
        group(
          { id: TOP_COLOR_LAYER_ID, fill: DEFAULT_TOP_COLOR, stroke: 'none' },
          DISCS.flatMap(paintedSectors),
        ),
        ...DISCS.flatMap(discArt),
        ...DISCS.map(axleLabel),
        ...howTo(),
      ]),
      markLayer(
        'glue',
        DISCS.flatMap((_, i) => axleGlue(i)),
      ),
      markLayer('fold-valley', DISCS.map(axleFold)),
      markLayer('cut', [
        ...DISCS.map((disc) => circle(disc.cx, disc.cy, disc.diameterMm / 2)),
        ...DISCS.map(axleOutline),
      ]),
      `<g id="${SLOT_LAYER_ID}" />`,
    ],
  });
