/**
 * 종이 팽이 아트워크 (IDE-047)
 *
 * 파트 id → SVG 문자열. 산출물은 `public/games/spinning-top/<파트 id>.svg`이고
 * `npm run artwork spinning-top`으로 다시 만든다.
 */
import { renderArena } from './arena.ts';
import { renderRecordSheet } from './record-sheet.ts';
import { renderTops } from './tops.ts';

export { artworkPath } from '../dimensions.ts';

export const ARTWORK: Readonly<Record<string, () => string>> = {
  arena: renderArena,
  tops: renderTops,
  'record-sheet': renderRecordSheet,
};
