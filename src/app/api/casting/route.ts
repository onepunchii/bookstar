// 모집 공고 작성 — 로그인한 누구나(광고주·제작사·극단·독립/학생). 설계: docs/CASTING-PHASE1.md
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { parseCastingInput } from "@/lib/casting-options";
import { createCastingCall } from "@/lib/data/casting";
import { requireUser } from "./_auth";

export async function POST(req: Request) {
  const u = await requireUser();
  if ("res" in u) return u.res;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "잘못된 요청이에요" }, { status: 400 });
  }
  const parsed = parseCastingInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const res = await createCastingCall(u.uid, parsed.value);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 429 });
    revalidatePath("/casting");
    return NextResponse.json({ id: res.id });
  } catch (e) {
    console.error("[casting:create]", e);
    return NextResponse.json({ error: "공고 등록에 실패했어요. 잠시 후 다시 시도해주세요." }, { status: 500 });
  }
}
