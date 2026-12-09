// 모집 공고 마감·취소 — 작성자 전용.
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { setCastingStatus } from "@/lib/data/casting";
import { UUID, requireUser } from "../_auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if ("res" in u) return u.res;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "공고를 찾을 수 없어요" }, { status: 404 });

  const b = (await req.json().catch(() => ({}))) as { status?: string };
  if (b.status !== "closed" && b.status !== "cancelled")
    return NextResponse.json({ error: "잘못된 요청이에요" }, { status: 400 });

  const ok = await setCastingStatus(id, u.uid, b.status);
  if (!ok) return NextResponse.json({ error: "바꿀 수 없는 공고예요" }, { status: 403 });
  revalidatePath("/casting");
  revalidatePath(`/casting/${id}`);
  return NextResponse.json({ ok: true });
}
