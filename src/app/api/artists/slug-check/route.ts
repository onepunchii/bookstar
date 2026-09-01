import { eq, or, sql as raw } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/lib/db";
import { getSessionAgency, getSessionArtistId } from "@/lib/data/session";
import { normalizeSlug, validateSlug } from "@/lib/slug";

// 주소(@슬러그) 사용 가능 여부 — 편집기에서 타이핑 중에 확인한다.
// 로그인한 소속사/크리에이터만 호출 가능(주소 목록을 훑는 스크래핑 방지).
export async function GET(req: Request) {
  const [agency, artistId] = await Promise.all([
    getSessionAgency(),
    getSessionArtistId(),
  ]);
  if (!agency && !artistId) {
    return NextResponse.json({ error: "권한 없음" }, { status: 401 });
  }

  const input = new URL(req.url).searchParams.get("slug") ?? "";
  const slug = normalizeSlug(input);
  const err = validateSlug(slug);
  if (err) return NextResponse.json({ slug, available: false, reason: err });

  try {
    const db = getDb();
    // 현재 슬러그뿐 아니라 남이 쓰던 옛 슬러그도 막는다 —
    // 그걸 내주면 그 사람의 QR·명함이 엉뚱한 프로필로 연결된다.
    const [taken] = await db
      .select({ id: schema.artists.id })
      .from(schema.artists)
      .where(
        or(
          eq(schema.artists.slug, slug),
          raw`${schema.artists.previousSlugs} @> ${JSON.stringify([slug])}::jsonb`
        )
      )
      .limit(1);
    return NextResponse.json({
      slug,
      available: !taken,
      reason: taken ? "taken" : null,
    });
  } catch {
    return NextResponse.json({ error: "확인 실패" }, { status: 500 });
  }
}
