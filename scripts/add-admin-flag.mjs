// 관리자 권한 플래그 — 슈퍼관리자가 가입자에게 관리자 권한을 부여.
//
// 미리보기(DB 접속 안 함):  node scripts/add-admin-flag.mjs
// 실제 적용:               node --env-file=.env.local scripts/add-admin-flag.mjs --apply
//
// 안전: 컬럼 추가만(IF NOT EXISTS). 기본값 false → 기존 가입자는 아무 권한도 생기지 않는다.
import { neon } from "@neondatabase/serverless";

const STEPS = [
  ["users.is_admin", `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false`],
  ["users.admin_granted_by", `ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_granted_by uuid`],
  ["users.admin_granted_at", `ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_granted_at timestamp`],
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
const [{ n: before }] = await sql`SELECT count(*)::int AS n FROM users`;
for (const [label, q] of STEPS) {
  await sql.query(q);
  console.log(`  ✓ ${label}`);
}
const [{ n: after, admins }] = await sql`
  SELECT count(*)::int AS n, count(*) FILTER (WHERE is_admin)::int AS admins FROM users`;
console.log(`\n가입자 ${before} → ${after}명 (같아야 정상), 부여된 관리자 ${admins}명 (0이어야 정상)`);
