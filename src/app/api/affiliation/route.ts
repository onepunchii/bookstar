// 소속 신청 — 아티스트 본인.
//  GET    ?q=   신청 가능한 소속사 검색(인증 완료만)
//  POST   { agencyId, message }  신청
//  DELETE       대기 중 신청 취소
import { NextResponse } from "next/server";
import { requireUser, UUID } from "@/app/api/casting/_auth";
import {
  cancelAffiliationRequest,
  requestAffiliation,
  searchAgencies,
} from "@/lib/data/affiliation";

export async function GET(req: Request) {
  const u = await requireUser();
  if ("res" in u) return u.res;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json({ agencies: await searchAgencies(u.uid, q) });
}

export async function POST(req: Request) {
  const u = await requireUser();
  if ("res" in u) return u.res;
  const b = (await req.json().catch(() => ({}))) as { agencyId?: string; message?: string };
  if (!b.agencyId || !UUID.test(b.agencyId))
    return NextResponse.json({ error: "소속사를 골라주세요" }, { status: 400 });
  const r = await requestAffiliation(u.uid, b.agencyId, String(b.message ?? ""));
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 409 });
}

export async function DELETE() {
  const u = await requireUser();
  if ("res" in u) return u.res;
  const r = await cancelAffiliationRequest(u.uid);
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 409 });
}
