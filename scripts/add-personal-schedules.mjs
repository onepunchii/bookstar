// 개인 일정 표 — 아티스트가 직접 넣는 "안 되는 날".
//
// 미리보기(DB 접속 안 함):  node scripts/add-personal-schedules.mjs
// 실제 적용:               node --env-file=.env.local scripts/add-personal-schedules.mjs --apply
//
// 안전: 새 표·인덱스 생성만(IF NOT EXISTS). 기존 표는 건드리지 않는다.
import { neon } from "@neondatabase/serverless";

const STEPS = [
  ["personal_schedules 표", `CREATE TABLE IF NOT EXISTS personal_schedules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    artist_id uuid NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
    start_date date NOT NULL,
    end_date date NOT NULL,
    title text NOT NULL,
    memo text,
    created_at timestamp NOT NULL DEFAULT now(),
    CHECK (end_date >= start_date)
  )`],
  ["아티스트별 인덱스", `CREATE INDEX IF NOT EXISTS personal_schedules_artist_end_idx ON personal_schedules (artist_id, end_date)`],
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
const [{ n: reqs }] = await sql`SELECT count(*)::int AS n FROM personal_schedules`;
console.log(`\n아티스트 ${before} → ${after}명 (같아야 정상), 개인 일정 ${reqs}건`);
