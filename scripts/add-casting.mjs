// 캐스팅 1단계 DB 변경 — docs/CASTING-PHASE1.md
//
// 미리보기(DB 접속 안 함):  node scripts/add-casting.mjs
// 실제 적용:               node --env-file=.env.local scripts/add-casting.mjs --apply
//
// 안전:
// - 전부 추가만 한다(IF NOT EXISTS). 기존 데이터·컬럼은 지우거나 바꾸지 않는다.
// - 새 컬럼은 nullable 이거나 상수 기본값 → 테이블 리라이트/긴 락 없음.
// - 유니크 인덱스 교체는 "새 인덱스 생성 → 옛 인덱스 삭제" 순서. 기존 지원은 role_id 가
//   전부 null 이고 NULLS NOT DISTINCT 라 옛 인덱스와 똑같이 동작 → 위반 행이 생길 수 없다.
// - 여러 번 실행해도 결과가 같다.
import { neon } from "@neondatabase/serverless";

const STEPS = [
  // 1) campaigns — 모집 공고용 컬럼
  ["campaigns.kind", `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'brand'`],
  ["campaigns.poster_type", `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS poster_type text`],
  ["campaigns.genre", `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS genre text`],
  ["campaigns.pay_type", `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS pay_type text`],
  ["campaigns.shoot_dates", `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS shoot_dates text`],
  ["campaigns.is_public", `ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true`],

  // 2) campaign_roles — 공고 1개에 역할 여러 개
  [
    "campaign_roles 테이블",
    `CREATE TABLE IF NOT EXISTS campaign_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  title text NOT NULL,
  role_type text NOT NULL DEFAULT 'actor',
  gender text,
  age_min integer,
  age_max integer,
  height_min integer,
  height_max integer,
  headcount integer NOT NULL DEFAULT 1,
  fee integer,
  fee_unit text NOT NULL DEFAULT 'total',
  description text,
  filled integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now()
)`,
  ],
  ["campaign_roles 인덱스", `CREATE INDEX IF NOT EXISTS campaign_roles_campaign_idx ON campaign_roles (campaign_id)`],

  // 3) campaign_applications — 지원한 역할
  ["campaign_applications.role_id", `ALTER TABLE campaign_applications ADD COLUMN IF NOT EXISTS role_id uuid REFERENCES campaign_roles(id)`],

  // 4) 유니크 인덱스 교체: (공고, 아티스트) → (공고, 역할, 아티스트)
  [
    "새 유니크 인덱스",
    `CREATE UNIQUE INDEX IF NOT EXISTS campaign_app_role_unique ON campaign_applications (campaign_id, role_id, artist_id) NULLS NOT DISTINCT`,
  ],
  ["옛 유니크 인덱스 삭제", `DROP INDEX IF EXISTS campaign_app_unique`],
];

const apply = process.argv.includes("--apply");

if (!apply) {
  console.log("미리보기 — DB에 접속하지 않았어요. 실제 적용은 --apply\n");
  for (const [label, q] of STEPS) console.log(`-- ${label}\n${q};\n`);
  process.exit(0);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL 없음. --env-file=.env.local 로 실행하세요.");
  process.exit(1);
}
const sql = neon(url);

// NULLS NOT DISTINCT 는 Postgres 15+ 전용 — 미만이면 아무것도 바꾸지 않고 멈춘다.
const [{ server_version_num }] = await sql`SHOW server_version_num`;
if (Number(server_version_num) < 150000) {
  console.error(`Postgres ${server_version_num} — 15 이상이 필요해요. 변경 없이 종료.`);
  process.exit(1);
}

const [{ n: before }] = await sql`SELECT count(*)::int AS n FROM campaign_applications`;

for (const [label, q] of STEPS) {
  await sql.query(q);
  console.log(`  ✓ ${label}`);
}

// 검증
const cols = await sql`
  SELECT column_name FROM information_schema.columns
  WHERE table_name = 'campaigns'
    AND column_name IN ('kind','poster_type','genre','pay_type','shoot_dates','is_public')`;
const [{ n: after }] = await sql`SELECT count(*)::int AS n FROM campaign_applications`;
const idx = await sql`
  SELECT indexname FROM pg_indexes
  WHERE tablename = 'campaign_applications' AND indexname LIKE 'campaign_app%'`;

console.log(`\ncampaigns 새 컬럼 ${cols.length}/6`);
console.log(`지원 데이터 ${before} → ${after}건 (같아야 정상)`);
console.log(`지원 유니크 인덱스: ${idx.map((r) => r.indexname).join(", ")}`);
