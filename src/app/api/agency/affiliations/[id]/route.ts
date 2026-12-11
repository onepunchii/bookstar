// 소속 신청 승인·거절 — 신청받은 소속사 소유자만.
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireUser, UUID } from "@/app/api/casting/_auth";
import { decideAffiliation } from "@/lib/data/affiliation";
import { getSessionAgency } from "@/lib/data/session";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if ("res" in u) return u.res;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
  const agency = await getSessionAgency();
  if (!agency) return NextResponse.json({ error: "소속사 계정만 처리할 수 있어요" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { approve?: unknown };
  if (typeof b.approve !== "boolean")
    return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
  const r = await decideAffiliation(u.uid, agency.id, id, b.approve);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
  revalidatePath("/agency/artists");
  return NextResponse.json({ ok: true });
}
