-- 018 · 팽이 기록 랭킹 (IDE-047)
--
-- 종이 팽이를 돌린 영상에서 잰 시간이다. 009(댓글)와 같은 성격의 표다 —
-- **누구나 쓰고, 사람이 승인해야 세상에 나간다.** 칸 대부분이 그 이유로 009 를
-- 닮았다.
--
-- ## 영상은 여기 없다
--
-- 영상 파일을 어디에도 담지 않는다(2026-12-21 결정). 시간은 브라우저가 영상을
-- 풀어 재고, 증거는 올린 사람이 유튜브에 둔다. 이 표에 남는 것은 그 영상의
-- **id 열한 글자**와 잰 숫자들, 그리고 움직임 세기 곡선(숫자 배열)뿐이다.
-- 사진도 영상 조각도 없으니 누구의 얼굴도 여기 담기지 않는다.
--
-- ## 시간은 0.01초 정수
--
-- `duration_cs` 가 정수 센티초다(12.34초 → 1234). 실수로 두면 정렬은 되지만
-- 같은 기록이 `12.340000001` 로 갈려 동점 판정이 흔들린다. 시작 · 끝 시각은
-- 영상 속 ms 정수다 — 유튜브에서 그 자리부터 다시 볼 때 쓴다.
--
-- 재실행 가능하다.

create table if not exists daddys_craft.spin_records (
  -- 앱이 만들어 넣는다(`crypto.randomUUID()`). 009 와 같은 이유다.
  id           uuid        primary key,
  -- 등록소의 게임 id. 지금은 `spinning-top` 하나지만 칸을 두는 비용이 없다.
  game_id      text        not null,
  nickname     text        not null,
  -- 팽이 이름(대 · 중 · 소, 이쑤시개 축 같은 것). 비어도 된다.
  top_name     text        not null default '',
  -- 한도는 `lib/spin-records/limits.ts` 와 같다 — 1초 ~ 10분.
  duration_cs  integer     not null check (duration_cs between 100 and 60000),
  -- 영상 속 시작 · 끝(ms). 끝이 시작보다 뒤여야 한다.
  start_ms     integer     not null check (start_ms >= 0),
  end_ms       integer     not null,
  -- 영상의 초당 프레임 수. 정밀도를 말해 준다(30 이면 ±0.03초). 모르면 비어 있다.
  fps          real,
  -- 유튜브 영상 id. 주소를 통째로 담지 않는다 — 링크는 우리가 짓는다.
  youtube_id   text        not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  -- 움직임 세기 곡선. 0~100 정수 배열, 많아야 120 점.
  trace        jsonb       not null default '[]'::jsonb,
  -- `auto` = 제안을 그대로 썼다 · `manual` = 사람이 프레임을 옮겼다.
  method       text        not null default 'manual' check (method in ('auto', 'manual')),
  -- 비어 있으면 대기 — 세상에 없는 기록이다(009 와 같다).
  approved_at  timestamptz,
  -- 도배 제한에만 쓴다(009 와 같다). 비밀값이 없는 환경에서는 비어 있다.
  visitor_hash text,
  created_at   timestamptz not null default now(),
  check (end_ms > start_ms)
);

-- 랭킹이 늘 묻는 것 — "이 게임의 승인된 기록을 긴 순으로".
create index if not exists spin_records_rank_idx
  on daddys_craft.spin_records (game_id, duration_cs desc, created_at)
  where approved_at is not null;

-- 관리자 화면 — 대기 중인 것을 최근 순으로.
create index if not exists spin_records_pending_idx
  on daddys_craft.spin_records (created_at desc)
  where approved_at is null;

-- 도배 제한 — 이 브라우저가 방금 올린 것.
create index if not exists spin_records_visitor_idx
  on daddys_craft.spin_records (visitor_hash, created_at desc)
  where visitor_hash is not null;

-- ── 잠금 ─────────────────────────────────────────────────────────────
-- 009 와 같다. RLS 를 켜고 정책을 만들지 않는다. 쓰기는 서버 액션이 대신한다.
alter table daddys_craft.spin_records enable row level security;

revoke all on daddys_craft.spin_records from anon, authenticated;

grant select, insert, update, delete on daddys_craft.spin_records to service_role;
