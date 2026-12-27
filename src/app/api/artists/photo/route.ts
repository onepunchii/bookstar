import { refreshPublicArtists } from "@/lib/data/artists";
import { put } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/lib/db";
import { getSessionAgency } from "@/lib/data/session";
import { agencyArtistIdBySlug } from "@/lib/data/ownership";

// 아티스트 사진 업로드 → Vercel Blob → DB 반영.
// slot 0 = 대표(image_url), slot 1~MAX_GALLERY = 갤러리(gallery_urls[slot-1]).
// 1인 기획사에게 이 프로필이 사실상 홈페이지이므로 포트폴리오로 쓸 만큼은 받아야 한다.
// 클라이언트에서 이미 WebP로 변환한 Blob을 FormData(file)로 전송한다.
const MAX_GALLERY = 8; // 갤러리 슬롯 수(대표 제외)

export async function POST(req: Request) {
  try {
    const agency = await getSessionAgency();
    if (!agency) {
      return NextResponse.json({ error: "소속사 인증이 필요합니다" }, { status: 401 });
    }

    const form = await req.formData();
    const slug = form.get("slug");
    const file = form.get("file");
    const slot = Number(form.get("slot") ?? 0);

    if (typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug)) {
      return NextResponse.json({ error: "잘못된 slug" }, { status: 400 });
    }
    // 이 slug가 세션 소속사 소유인지 확인 (IDOR — 남의 대표/갤러리 덮어쓰기 방어)
    if (!(await agencyArtistIdBySlug(agency.id, slug)))
      return NextResponse.json(
        { error: "해당 아티스트를 찾을 수 없습니다" },
        { status: 404 }
      );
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
      contentType: "image/webp",
      allowOverwrite: true,
      addRandomSuffix: false,
    });

    if (slot === 0) {
      await db
        .update(schema.artists)
        .set({ imageUrl: blob.url })
        .where(eq(schema.artists.id, artist.id));
    } else {
      const gallery = [...((artist.galleryUrls as string[]) ?? [])];
      while (gallery.length < MAX_GALLERY) gallery.push("");
      gallery[slot - 1] = blob.url;
      await db
        .update(schema.artists)
        .set({ galleryUrls: gallery })
        .where(eq(schema.artists.id, artist.id));
    }

    refreshPublicArtists();
    return NextResponse.json({ url: blob.url, slot });
  } catch (e) {
    console.error("[artist photo upload]", e);
    return NextResponse.json({ error: "업로드 실패" }, { status: 500 });
  }
}
