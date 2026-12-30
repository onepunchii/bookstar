import { refreshPublicArtists } from "@/lib/data/artists";
import { put } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/lib/db";
import { editableArtistId } from "@/lib/data/editable";

// 아티스트 사진 업로드 → Vercel Blob → DB 반영.
// slot 0 = 대표(image_url), slot 1~MAX_GALLERY = 갤러리(gallery_urls[slot-1]).
// 1인 기획사에게 이 프로필이 사실상 홈페이지이므로 포트폴리오로 쓸 만큼은 받아야 한다.
// 클라이언트에서 이미 WebP로 변환한 Blob을 FormData(file)로 전송한다.
const MAX_GALLERY = 8; // 갤러리 슬롯 수(대표 제외)

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const slug = form.get("slug");
    const file = form.get("file");
    const slot = Number(form.get("slot") ?? 0);

    if (typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug)) {
      return NextResponse.json({ error: "잘못된 slug" }, { status: 400 });
    }
    // 소속사 또는 본인만 (IDOR — 남의 대표/갤러리 덮어쓰기 방어)
    if (!(await editableArtistId(slug)))
      return NextResponse.json({ error: "편집 권한이 없어요" }, { status: 403 });
    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "file 누락" }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "5MB 초과" }, { status: 413 });
    }
    if (!Number.isInteger(slot) || slot < 0 || slot > MAX_GALLERY) {
      return NextResponse.json({ error: "잘못된 slot" }, { status: 400 });
    }

    // 아티스트 존재 확인 (업로드 전에)
    const db = getDb();
    const [artist] = await db
      .select({
        id: schema.artists.id,
        galleryUrls: schema.artists.galleryUrls,
      })
      .from(schema.artists)
      .where(eq(schema.artists.slug, slug))
      .limit(1);
    if (!artist) {
      return NextResponse.json(
        { error: "해당 아티스트를 찾을 수 없습니다" },
        { status: 404 }
      );
    }

    // 슬롯별 고정 경로 덮어쓰기
    const path =
      slot === 0
        ? `artists/${slug}/cover.webp`
        : `artists/${slug}/gallery-${slot}.webp`;
    const blob = await put(path, file, {
      access: "public",
      contentType: file.type === "image/jpeg" ? "image/jpeg" : "image/webp",
      allowOverwrite: true,
      addRandomSuffix: false,
    });
    // 같은 경로를 덮어쓰면 주소가 그대로라 브라우저·CDN이 옛 사진을 계속 보여준다(기본 캐시 한 달).
    // 저장하는 주소에 버전을 붙여 사진을 바꾸면 바로 새 사진이 보이게 한다.
    const url = `${blob.url}?v=${Date.now()}`;

    if (slot === 0) {
      await db
        .update(schema.artists)
        .set({ imageUrl: url })
        .where(eq(schema.artists.id, artist.id));
    } else {
      const gallery = [...((artist.galleryUrls as string[]) ?? [])];
      while (gallery.length < MAX_GALLERY) gallery.push("");
      gallery[slot - 1] = url;
      await db
        .update(schema.artists)
        .set({ galleryUrls: gallery })
        .where(eq(schema.artists.id, artist.id));
    }

    refreshPublicArtists();
    return NextResponse.json({ url, slot });
  } catch (e) {
    console.error("[artist photo upload]", e);
    return NextResponse.json({ error: "업로드 실패" }, { status: 500 });
  }
}
