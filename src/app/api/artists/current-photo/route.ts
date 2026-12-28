// 현재 모습 사진(앞·뒤·왼쪽·오른쪽) — 지원한 공고의 담당자에게만 보인다.
//  POST   form: slug, side, file
//  DELETE { slug, side }
// 주소를 짐작할 수 없게 저장하고, 바꾸거나 지우면 옛 파일도 지운다.
import { del, put } from "@vercel/blob";
import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/lib/db";
import { editableArtistId } from "@/lib/data/editable";
import {
  LOCKED_MESSAGE,
  PHOTO_SIDES,
  castingPrivateLocked,
  readCastingPrivate,
  type PhotoSide,
} from "@/lib/casting-private";

const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg" };

const isSide = (v: unknown): v is PhotoSide => PHOTO_SIDES.includes(v as PhotoSide);

async function load(slug: unknown) {
  if (typeof slug !== "string") return null;
  const id = await editableArtistId(slug);
  if (!id) return null;
  const [row] = await getDb()
    .select({
      id: schema.artists.id,
      birthYear: schema.artists.birthYear,
      categories: schema.artists.categories,
      extras: schema.artists.profileExtras,
    })
    .from(schema.artists)
    .where(eq(schema.artists.id, id))
    .limit(1);
  return row ?? null;
}

/** photos 안의 한 칸만 바꾼다 — 여러 장을 동시에 올려도 서로 덮어쓰지 않는다 */
async function setPhoto(artistId: string, side: PhotoSide, url: string | null) {
  const col = schema.artists.profileExtras;
  const photos = sql`coalesce(${col}->'castingPrivate'->'photos', '{}'::jsonb)`;
  const next = url
    ? sql`${photos} || jsonb_build_object(${side}::text, ${url}::text)`
    : sql`${photos} - ${side}::text`;
  await getDb()
    .update(schema.artists)
    .set({
      profileExtras: sql`coalesce(${col}, '{}'::jsonb) || jsonb_build_object('castingPrivate', coalesce(${col}->'castingPrivate', '{}'::jsonb) || jsonb_build_object('photos', ${next}))`,
    })
    .where(eq(schema.artists.id, artistId));
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const side = form.get("side");
    const file = form.get("file");
    if (!isSide(side) || !(file instanceof Blob) || !EXT[file.type])
      return NextResponse.json({ error: "사진을 다시 골라주세요" }, { status: 400 });
    if (file.size > 4 * 1024 * 1024)
      return NextResponse.json({ error: "사진이 너무 커요" }, { status: 413 });
    const artist = await load(form.get("slug"));
    if (!artist) return NextResponse.json({ error: "편집 권한이 없어요" }, { status: 403 });
    const locked = castingPrivateLocked(artist);
    if (locked) return NextResponse.json({ error: LOCKED_MESSAGE[locked] }, { status: 403 });

    const old = readCastingPrivate(artist.extras).photos[side];
    const blob = await put(`casting-photos/${artist.id}/${side}.${EXT[file.type]}`, file, {
      access: "public",
      contentType: file.type,
      addRandomSuffix: true,
    });
    await setPhoto(artist.id, side, blob.url);
    if (old) await del(old).catch((e) => console.error("[current photo] 옛 사진 삭제 실패", e));
    return NextResponse.json({ url: blob.url });
  } catch (e) {
    console.error("[current photo]", e);
    return NextResponse.json({ error: "사진을 저장하지 못했어요" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const b = (await req.json().catch(() => ({}))) as { slug?: string; side?: string };
    if (!isSide(b.side)) return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
    const artist = await load(b.slug);
    if (!artist) return NextResponse.json({ error: "편집 권한이 없어요" }, { status: 403 });
    const old = readCastingPrivate(artist.extras).photos[b.side];
    await setPhoto(artist.id, b.side, null);
    if (old) await del(old).catch((e) => console.error("[current photo] 삭제 실패", e));
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[current photo delete]", e);
    return NextResponse.json({ error: "사진을 지우지 못했어요" }, { status: 500 });
  }
}
