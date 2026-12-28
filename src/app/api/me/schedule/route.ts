// 내 개인 일정 — 아티스트 본인만. 제목·메모는 본인 화면에만 나온다.
import { NextResponse } from "next/server";
import { UUID } from "@/app/api/casting/_auth";
import { refreshPublicArtists } from "@/lib/data/artists";
import { addPersonalSchedule, removePersonalSchedule } from "@/lib/data/personal-schedules";
import { getSessionArtistId } from "@/lib/data/session";

const denied = () => NextResponse.json({ error: "아티스트로 로그인해 주세요" }, { status: 401 });

export async function POST(req: Request) {
  const artistId = await getSessionArtistId();
  if (!artistId) return denied();
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  try {
    const r = await addPersonalSchedule(artistId, {
      startDate: str(b.startDate),
      endDate: str(b.endDate) || str(b.startDate),
      title: str(b.title),
      memo: str(b.memo),
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
    refreshPublicArtists();
    return NextResponse.json({ item: r.item });
  } catch (e) {
    console.error("[me schedule]", e);
    return NextResponse.json({ error: "저장하지 못했어요" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const artistId = await getSessionArtistId();
  if (!artistId) return denied();
  const b = (await req.json().catch(() => ({}))) as { id?: string };
  if (!b.id || !UUID.test(b.id)) return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
  try {
    if (!(await removePersonalSchedule(artistId, b.id)))
      return NextResponse.json({ error: "이미 지워진 일정이에요" }, { status: 404 });
    refreshPublicArtists();
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[me schedule delete]", e);
    return NextResponse.json({ error: "지우지 못했어요" }, { status: 500 });
  }
}
