// 앱 푸시 토큰 표 — XONG 앱이 알림 허용 후 등록하는 휴대폰 토큰을 저장한다.
// /api/push/native 가 이 표에 쓰고, src/lib/push-native.ts 가 이 표를 읽어 푸시를 보낸다.
// 저장소에 이 표를 만드는 코드가 없었다 — 운영 DB 에 이미 있으면 아무것도 바꾸지 않는다.
//
// 미리보기(DB 접속 안 함):  node scripts/add-native-push-tokens.mjs
// 실제 적용:               node --env-file=.env.local scripts/add-native-push-tokens.mjs --apply
//
// 안전: 표·인덱스 추가만(IF NOT EXISTS). 기존 표가 있으면 그 표의 열 구성을 보여주기만 한다.
import { neon } from "@neondatabase/serverless";

const STEPS = [
  ["native_push_tokens 표", `CREATE TABLE IF NOT EXISTS native_push_tokens (
  token text PRIMARY KEY,
  user_id uuid,
  platform text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
)`],
  ["native_push_tokens.user_id 인덱스", `CREATE INDEX IF NOT EXISTS native_push_tokens_user_idx ON native_push_tokens (user_id)`],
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
const [{ exists }] = await sql`SELECT to_regclass('public.native_push_tokens') IS NOT NULL AS exists`;
if (exists) {
  const cols = await sql`SELECT column_name, data_type, is_nullable FROM information_schema.columns
    WHERE table_name = 'native_push_tokens' ORDER BY ordinal_position`;
  console.log("이미 있는 표예요. 열 구성:");
  for (const c of cols) console.log(`  ${c.column_name}  ${c.data_type}  ${c.is_nullable === "YES" ? "null 허용" : "필수"}`);
}
for (const [label, q] of STEPS) {
  await sql.query(q);
  console.log(`  ✓ ${label}`);
}
const [{ n, users }] = await sql`
  SELECT count(*)::int AS n, count(user_id)::int AS users FROM native_push_tokens`;
console.log(`\n등록된 휴대폰 ${n}대, 그중 로그인 계정에 연결된 ${users}대`);
