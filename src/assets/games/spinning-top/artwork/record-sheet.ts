/**
 * 팽이 기록표 (IDE-047)
 *
 * 한 사람이 세 번 돌리고 가장 긴 것을 「최고」에 적는다. 랭킹에 올리는 것은
 * 그 최고 기록의 영상이다.
 */
import { RECORD_SHEET } from '../dimensions.ts';
import {
  ART_LAYER_ID,
  INK_COLOR,
  RULE_COLOR,
  group,
  line,
  markLayer,
  rect,
  svgDocument,
  text,
} from '../../../shared/svg.ts';

const MARGIN_MM = 8;
const TITLE_H_MM = 14;
const HEADER_H_MM = 9;

export const renderRecordSheet = (): string => {
  const {
    widthMm: w,
    heightMm: h,
    rows,
    columns,
    columnWeights,
  } = RECORD_SHEET;
  const tableX = MARGIN_MM;
  const tableY = MARGIN_MM + TITLE_H_MM;
  const tableW = w - MARGIN_MM * 2;
  const tableH = h - tableY - MARGIN_MM - 6;
  const rowH = (tableH - HEADER_H_MM) / rows;

  const total = columnWeights.reduce((sum, v) => sum + v, 0);
  const xs: number[] = [tableX];
  for (const weight of columnWeights) {
    xs.push(xs[xs.length - 1] + (tableW * weight) / total);
  }

  const vertical = xs
    .slice(1, -1)
    .map((x) => line(x, tableY, x, tableY + tableH));
  const horizontal = Array.from({ length: rows }, (_, i) => {
    const y = tableY + HEADER_H_MM + rowH * i;
    return line(tableX, y, tableX + tableW, y);
  });
  const headers = columns.map((label, i) =>
    text(label, (xs[i] + xs[i + 1]) / 2, tableY + HEADER_H_MM / 2, 3.2, {
      'text-anchor': 'middle',
      'font-weight': 700,
      fill: INK_COLOR,
    }),
  );
  // 기록 칸마다 오른쪽 끝에 "초"를 미리 찍는다 — 숫자만 적으면 된다.
  const units = columns.flatMap((label, i) =>
    label.endsWith('회') || label === '최고'
      ? Array.from({ length: rows }, (_, r) =>
          text(
            '초',
            xs[i + 1] - 2,
            tableY + HEADER_H_MM + rowH * (r + 0.5),
            2.6,
            { 'text-anchor': 'end', fill: RULE_COLOR },
          ),
        )
      : [],
  );

  return svgDocument({
    widthMm: w,
    heightMm: h,
    title: '종이 팽이 · 기록표',
    children: [
      group({ id: ART_LAYER_ID }, [
        text('팽이 기록표', MARGIN_MM, MARGIN_MM + 5, 5, {
          'font-weight': 700,
          fill: INK_COLOR,
        }),
        text(
          '놓은 순간부터 원판이 바닥에 닿을 때까지 · 0.01초까지',
          w - MARGIN_MM,
          MARGIN_MM + 5,
          2.8,
          { 'text-anchor': 'end', fill: RULE_COLOR },
        ),
        rect(tableX, tableY, tableW, tableH, {
          fill: 'none',
          stroke: INK_COLOR,
          'stroke-width': 0.5,
        }),
        group({ stroke: RULE_COLOR, 'stroke-width': 0.25 }, [
          ...vertical,
          ...horizontal,
        ]),
        ...headers,
        ...units,
        text(
          '최고 기록은 영상으로 찍어 daddyscraft.com 팽이 랭킹에 올릴 수 있다',
          w / 2,
          h - MARGIN_MM - 1,
          2.6,
          { 'text-anchor': 'middle', fill: RULE_COLOR },
        ),
      ]),
      markLayer('cut', [rect(0.5, 0.5, w - 1, h - 1)]),
    ],
  });
};
