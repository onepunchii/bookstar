// 소속 해제 — 아티스트가 소속사를 나와 본인 1인 기획사로 돌아간다.
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireUser } from "@/app/api/casting/_auth";
import { leaveAgency } from "@/lib/data/affiliation";

export async function POST() {
  const u = await requireUser();
  if ("res" in u) return u.res;
  const r = await leaveAgency(u.uid);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
  revalidatePath("/agency/artists");
  return NextResponse.json({ ok: true });
}
