// 소속 신청 테이블 — 개인 아티스트가 소속사에 소속을 신청하고 소속사가 승인한다.
//
// 미리보기(DB 접속 안 함):  node scripts/add-affiliation.mjs
// 실제 적용:               node --env-file=.env.local scripts/add-affiliation.mjs --apply
//
// 안전: 새 테이블·인덱스 생성만(IF NOT EXISTS). 기존 테이블은 건드리지 않는다.
import { neon } from "@neondatabase/serverless";

const STEPS = [
  ["affiliation_requests 테이블", `CREATE TABLE IF NOT EXISTS affiliation_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    artist_id uuid NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    agency_id uuid NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'pending',
    message text,
    requested_by uuid REFERENCES users(id),
    decided_by uuid REFERENCES users(id),
    decided_at timestamp,
    created_at timestamp NOT NULL DEFAULT now()
  )`],
  ["소속사별 인덱스", `CREATE INDEX IF NOT EXISTS affiliation_requests_agency_idx ON affiliation_requests (agency_id, status)`],
  ["아티스트별 인덱스", `CREATE INDEX IF NOT EXISTS affiliation_requests_artist_idx ON affiliation_requests (artist_id)`],
  ["대기 신청 1건 제한", `CREATE UNIQUE INDEX IF NOT EXISTS affiliation_requests_one_pending ON affiliation_requests (artist_id) WHERE status = 'pending'`],
];

if (!process.argv.includes("--apply")) {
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
const [{ n: before }] = await sql`SELECT count(*)::int AS n FROM artists`;
for (const [label, q] of STEPS) {
  await sql.query(q);
  console.log(`  ✓ ${label}`);
}
const [{ n: after }] = await sql`SELECT count(*)::int AS n FROM artists`;
const [{ n: reqs }] = await sql`SELECT count(*)::int AS n FROM affiliation_requests`;
console.log(`\n아티스트 ${before} → ${after}명 (같아야 정상), 소속 신청 ${reqs}건`);
