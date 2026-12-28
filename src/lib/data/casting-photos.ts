// 아티스트를 지울 때 현재 모습 사진 파일도 함께 지운다. 실패해도 삭제는 계속한다.
import { del } from "@vercel/blob";
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { readCastingPrivate } from "@/lib/casting-private";

export async function purgeCastingPhotos(artistIds: string[]): Promise<void> {
  if (!artistIds.length) return;
  try {
    const rows = await getDb()
      .select({ extras: schema.artists.profileExtras })
      .from(schema.artists)
      .where(inArray(schema.artists.id, artistIds));
    const urls = rows.flatMap((r) => Object.values(readCastingPrivate(r.extras).photos));
    if (urls.length) await del(urls);
  } catch (e) {
    console.error("[casting photos] 삭제 실패", e);
  }
}
