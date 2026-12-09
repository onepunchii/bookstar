// 모집 공고 역할에 지원 — 본인 프로필 또는 내 소속사 소속 아티스트로만.
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { applyToRole, getApplicableArtists } from "@/lib/data/casting";
import { UUID, requireUser } from "../../_auth";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if ("res" in u) return u.res;
  const { id } = await params;

  const b = (await req.json().catch(() => ({}))) as {
    roleId?: string;
    artistId?: string;
    pitch?: string;
    guardianConsent?: boolean;
  };
  if (!UUID.test(id) || !b.roleId || !UUID.test(b.roleId))
    return NextResponse.json({ error: "지원할 역할을 골라주세요" }, { status: 400 });
  if (!b.artistId || !UUID.test(b.artistId))
    return NextResponse.json({ error: "지원할 프로필을 골라주세요" }, { status: 400 });

  // 남의 프로필로 위장 지원 방지 — 내가 쓸 수 있는 프로필 목록 안에 있어야 한다
  const mine = await getApplicableArtists(u.uid);
  const artist = mine.find((a) => a.id === b.artistId);
  if (!artist)
    return NextResponse.json({ error: "내 프로필이나 내 소속 아티스트로만 지원할 수 있어요" }, { status: 403 });

  try {
    const res = await applyToRole({
      campaignId: id,
      roleId: b.roleId,
      artistId: artist.id,
      agencyId: artist.agencyId,
      applicantUserId: u.uid,
      pitch: typeof b.pitch === "string" ? b.pitch.trim() || null : null,
      guardianConsent: b.guardianConsent === true,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    revalidatePath(`/casting/${id}`);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[casting:apply]", e);
    return NextResponse.json({ error: "지원에 실패했어요. 잠시 후 다시 시도해주세요." }, { status: 500 });
  }
}
