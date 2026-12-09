// 지원자 상태 변경(후보·선정·미선정·되돌리기) — 공고 작성자 전용.
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { decideApplication, type DecisionStatus } from "@/lib/data/casting";
import { UUID, requireUser } from "../../../_auth";

const ALLOWED: DecisionStatus[] = ["applied", "shortlisted", "selected", "rejected"];

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; appId: string }> }
) {
  const u = await requireUser();
  if ("res" in u) return u.res;
  const { id, appId } = await params;
  if (!UUID.test(id) || !UUID.test(appId))
    return NextResponse.json({ error: "지원을 찾을 수 없어요" }, { status: 404 });

  const b = (await req.json().catch(() => ({}))) as { status?: string };
  const next = ALLOWED.find((s) => s === b.status);
  if (!next) return NextResponse.json({ error: "잘못된 요청이에요" }, { status: 400 });

  try {
    const res = await decideApplication(id, appId, u.uid, next);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 409 });
    revalidatePath(`/casting/${id}`);
    return NextResponse.json(res);
  } catch (e) {
    console.error("[casting:decide]", e);
    return NextResponse.json({ error: "변경에 실패했어요. 잠시 후 다시 시도해주세요." }, { status: 500 });
  }
}
