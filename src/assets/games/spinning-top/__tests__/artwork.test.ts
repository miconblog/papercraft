/**
 * 종이 팽이 도안 검증 (IDE-047)
 *
 * 종이 없이 확인할 수 있는 것만 본다. 축이 원판에 꽉 끼는지 · 얼마나 오래
 * 도는지는 실물로 확인해야 한다(이슈에 ⚠︎).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getGame } from '@/lib/games/registry';
import { ARTWORK } from '../artwork';
import {
  ARENA_RADIUS_MM,
  AXLE,
  AXLE_WIDTH_MM,
  BOARD,
  DEFAULT_TOP_COLOR,
  DISCS,
  FRAME_MARK,
  TOP_COLOR_LAYER_ID,
  TOP_SHEET,
  axleTopMm,
  axleWidthAt,
} from '../dimensions';

const game = getGame('spinning-top')!;

const svgOf = (partId: string): Document =>
  new DOMParser().parseFromString(ARTWORK[partId](), 'image/svg+xml');

describe('도안 구조', () => {
  it('경기장 · 팽이 전개도 · 기록표로 나뉜다', () => {
    expect(game.parts.map((p) => [p.id, p.kind])).toEqual([
      ['arena', 'board'],
      ['tops', 'buildable'],
      ['record-sheet', 'cutout'],
    ]);
  });

  it('커밋된 SVG가 생성기와 같다', () => {
    for (const part of game.parts) {
      const committed = readFileSync(
        join(process.cwd(), 'public', part.artwork!),
        'utf8',
      );
      expect(
        committed,
        `${part.id}.svg가 낡았다 — \`npm run artwork spinning-top\``,
      ).toBe(ARTWORK[part.id]());
    }
  });

  it('SVG 치수가 파트 치수와 같다', () => {
    for (const part of game.parts) {
      expect(svgOf(part.id).documentElement.getAttribute('viewBox')).toBe(
        `0 0 ${part.widthMm} ${part.heightMm}`,
      );
    }
  });

  it('팽이 색 레이어가 전개도에 있고 기본값이 슬롯과 같다', () => {
    const layer = svgOf('tops').getElementById(TOP_COLOR_LAYER_ID);
    expect(layer).not.toBeNull();
    expect(layer!.getAttribute('fill')).toBe(DEFAULT_TOP_COLOR);
    expect(layer!.querySelectorAll('path')).toHaveLength(DISCS.length * 4);
    expect(game.slots.find((s) => s.id === 'top-color')!.default).toBe(
      DEFAULT_TOP_COLOR,
    );
  });

  it('표시 레이어가 선언한 marks 와 같다', () => {
    const tops = svgOf('tops');
    for (const id of ['pc-cut', 'pc-fold-valley', 'pc-glue']) {
      expect(tops.getElementById(id), id).not.toBeNull();
    }
    expect(svgOf('record-sheet').getElementById('pc-cut')).not.toBeNull();
  });
});

describe('경기장', () => {
  it('고리가 종이 안에 있고 촬영 틀 표식과 겹치지 않는다', () => {
    const half = BOARD.widthMm / 2;
    expect(ARENA_RADIUS_MM).toBeLessThan(half - 5);
    // 모서리 표식의 안쪽 끝이 경기장 원 밖에 있어야 원판이 굴러도 표식을 덮지 않는다.
    const corner = FRAME_MARK.insetMm + FRAME_MARK.armMm;
    expect(
      Math.hypot(half - corner, half - FRAME_MARK.insetMm),
    ).toBeGreaterThan(ARENA_RADIUS_MM);
  });
});

describe('팽이 전개도', () => {
  it('원판끼리 겹치지 않고 종이 안에 있다', () => {
    for (const [i, a] of DISCS.entries()) {
      const r = a.diameterMm / 2;
      expect(a.cx - r).toBeGreaterThan(0);
      expect(a.cy - r).toBeGreaterThan(0);
      expect(a.cx + r).toBeLessThan(TOP_SHEET.widthMm);
      for (const b of DISCS.slice(i + 1)) {
        expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThan(
          r + b.diameterMm / 2 + 2,
        );
      }
    }
  });

  it('축 띠가 원판 아래에 있고 종이를 넘지 않는다', () => {
    const lowestDisc = Math.max(...DISCS.map((d) => d.cy + d.diameterMm / 2));
    expect(axleTopMm(0)).toBeGreaterThan(lowestDisc);
    const last = DISCS.length - 1;
    expect(axleTopMm(last) + AXLE_WIDTH_MM[DISCS[last].id]).toBeLessThan(
      TOP_SHEET.heightMm,
    );
    expect(AXLE.xMm + AXLE.lengthMm).toBeLessThan(TOP_SHEET.widthMm);
  });

  it('축은 원판보다 짧지 않을 만큼 길고, 끝으로 갈수록 좁아진다', () => {
    for (const disc of DISCS) {
      const head = axleWidthAt(disc, AXLE.xMm);
      const tail = axleWidthAt(disc, AXLE.xMm + AXLE.lengthMm);
      expect(head).toBe(AXLE_WIDTH_MM[disc.id]);
      expect(tail).toBeCloseTo(AXLE.tailWidthMm);
      expect(head).toBeGreaterThan(disc.diameterMm * 0.45);
    }
  });

  it('팽이 이름이 원판마다 흰 가운데에 찍힌다', () => {
    const slot = game.slots.find((s) => s.id === 'top-name')!;
    expect(slot.placements).toHaveLength(DISCS.length);
  });
});
