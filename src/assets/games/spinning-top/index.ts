/**
 * 종이 팽이 도안 (IDE-047)
 *
 * 치수는 전부 [`./dimensions.ts`](./dimensions.ts)에서 온다. 아트워크
 * (`public/games/spinning-top/*.svg`)도 같은 상수로 그리므로 슬롯 좌표와 그림이
 * 어긋나지 않는다 — 치수를 고칠 때는 `dimensions.ts`만 고치고
 * `npm run artwork spinning-top`을 돌린다.
 *
 * ## 앞선 게임들과 다른 점
 *
 * **판 위에서 말을 옮기는 게임이 아니다.** 접어 만든 팽이를 얼마나 오래
 * 돌리는가가 놀이이고, 그 기록을 영상으로 재서 랭킹에 올린다
 * (`lib/spin-records/` · 2026-12-21 사용자 요청). 도안이 하는 일은 셋이다 —
 * 팽이를 만들 전개도, 돌릴 경기장, 적어 둘 기록표.
 *
 * 랭킹은 **스키마 밖에 있다.** 도안 규격은 "무엇을 인쇄하나"를 말하는 것이고,
 * 랭킹은 인쇄물과 상관없이 이 게임 화면에 붙는 곁붙이다(댓글처럼). 어느 게임이
 * 랭킹을 갖는지는 `lib/spin-records/config.ts`가 안다.
 */
import { defineGame } from '@/lib/schema';
import { RULES } from './rules';
import {
  BOARD,
  DEFAULT_TOP_COLOR,
  DISCS,
  NAME,
  RECORD_SHEET,
  TOP_COLOR_LAYER_ID,
  TOP_SHEET,
  artworkPath,
  hubRadiusMm,
  nameMaxWidthMm,
} from './dimensions';

const ARENA_PART_ID = 'arena';
const TOPS_PART_ID = 'tops';
const RECORD_PART_ID = 'record-sheet';

export default defineGame({
  schemaVersion: 1,
  id: 'spinning-top',
  title: '종이 팽이',
  tagline: '접어 만든 종이 팽이를 돌려 0.01초까지 겨루는 랭킹 놀이',
  description:
    '줄무늬 원판 셋(대·중·소)과 종이를 말아 만드는 축을 인쇄해 팽이를 만든다. ' +
    '원판을 과자 상자에 붙이고 축을 꽂으면 풀 없이도 단단히 선다. 경기장 위에서 ' +
    '돌려 누가 더 오래 돌리는지, 쓰러진 팽이가 몇 점 고리에 멈추는지 겨룬다. ' +
    '돌리는 영상을 고르면 브라우저가 놓은 순간부터 원판이 바닥에 닿은 순간까지를 ' +
    '0.01초 단위로 재 주고, 유튜브 주소와 함께 보내면 팽이 랭킹에 오른다. ' +
    '팽이 색과 이름을 넣어 인쇄할 수 있다.',
  players: { min: 1, max: 8 },
  supplies: ['가위', '풀', '연필', '두꺼운 종이(과자 상자)'],
  thumbnail: artworkPath(TOPS_PART_ID),

  rules: [...RULES],

  parts: [
    {
      id: ARENA_PART_ID,
      kind: 'board',
      title: '경기장',
      description:
        '한 변 198mm의 정사각 판이다. 배율 100%에서 A4 세로 한 장에 들어간다. ' +
        '과녁 고리 다섯(5~1점)이 멈춘 자리 놀이의 점수이고, 네 모서리의 ㄱ자는 ' +
        '랭킹 영상을 찍을 때 화면에 다 들어오게 맞추는 표식이다.',
      widthMm: BOARD.widthMm,
      heightMm: BOARD.heightMm,
      // 정사각이다. 검증이 `widthMm >= heightMm`를 가로로 읽는다.
      orientation: 'landscape',
      minScale: 0.6,
      maxScale: 2,
      artwork: artworkPath(ARENA_PART_ID),
    },
    {
      id: TOPS_PART_ID,
      kind: 'buildable',
      title: '팽이 전개도',
      description:
        '줄무늬 원판 셋과 축 띠 셋이 한 장에 있다. 원판은 두꺼운 종이에 붙여 ' +
        '오리고, 축 띠는 파선에서 한 번 접어 심을 만든 뒤 단단히 말아 끝을 ' +
        '붙인다. 말린 축은 아래로 가늘어지는 원뿔이 되어 원판이 저절로 끼어 선다.',
      widthMm: TOP_SHEET.widthMm,
      heightMm: TOP_SHEET.heightMm,
      orientation: 'portrait',
      // 크기가 곧 팽이의 성질이다. 랭킹끼리 견주려면 100% 가 원칙이고,
      // 큰 팽이를 만들어 보고 싶은 사람을 위해 위쪽만 조금 열어 둔다.
      minScale: 0.9,
      maxScale: 1.5,
      marks: ['cut', 'fold-valley', 'glue'],
      artwork: artworkPath(TOPS_PART_ID),
    },
    {
      id: RECORD_PART_ID,
      kind: 'cutout',
      title: '기록표',
      description:
        '여덟 사람이 세 번씩 적는 칸. 기록 칸에는 「초」가 미리 찍혀 있다.',
      widthMm: RECORD_SHEET.widthMm,
      heightMm: RECORD_SHEET.heightMm,
      orientation: 'landscape',
      minScale: 0.7,
      maxScale: 2,
      marks: ['cut'],
      artwork: artworkPath(RECORD_PART_ID),
    },
  ],

  groups: [],

  slots: [
    {
      id: 'top-color',
      kind: 'color',
      label: '팽이 색',
      help: '줄무늬의 칠한 쪽이 이 색이 된다. 흰 쪽과 밝기가 크게 다를수록 도는 것이 잘 보인다.',
      default: DEFAULT_TOP_COLOR,
      placements: [
        {
          partId: TOPS_PART_ID,
          mode: 'paint',
          layerId: TOP_COLOR_LAYER_ID,
          property: 'fill',
        },
      ],
    },
    {
      id: 'top-name',
      kind: 'text',
      label: '팽이 이름',
      help: '원판 셋의 흰 가운데에 찍힌다. 비워 두면 오린 뒤 손으로 써도 된다.',
      maxLength: 6,
      default: '',
      placeholder: '이름',
      placements: DISCS.map((disc) => ({
        partId: TOPS_PART_ID,
        mode: 'text' as const,
        align: 'center' as const,
        xMm: disc.cx,
        yMm: disc.cy + Math.min(NAME.offsetMm, hubRadiusMm(disc) * 0.6),
        fontSizeMm: NAME.fontSizeMm,
        maxWidthMm: nameMaxWidthMm(disc),
      })),
    },
  ],
});
