// artists.previous_slugs — 주소 변경 시 옛 주소를 보관해 301 리다이렉트한다.
// 주소가 바뀌면 명함·QR·미디어킷·검색 색인이 통째로 죽으므로 반드시 필요하다.
import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
const e = await sql`SELECT 1 FROM information_schema.columns WHERE table_name='artists' AND column_name='previous_slugs'`;
if (e.length) { console.log("이미 존재 — 스킵"); } else {
  await sql`ALTER TABLE artists ADD COLUMN IF NOT EXISTS previous_slugs jsonb`;
  console.log("추가: artists.previous_slugs jsonb");
}
const n = await sql`SELECT count(*)::int n FROM artists`;
console.log("행 수(불변):", n[0].n);
