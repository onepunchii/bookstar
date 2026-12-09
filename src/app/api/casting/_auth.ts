// 캐스팅 API 공통 — 로그인 + 유령 세션(삭제된 계정 토큰) 확인.
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { sessionUserExists, STALE_SESSION_MSG } from "@/lib/data/session";

export const UUID = /^[0-9a-f-]{36}$/i;

export async function requireUser(): Promise<{ uid: string } | { res: NextResponse }> {
  const session = await auth();
  const uid = session?.user?.id;
  if (!uid || !UUID.test(uid))
    return { res: NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 }) };
  if (!(await sessionUserExists(uid)))
    return { res: NextResponse.json({ error: STALE_SESSION_MSG }, { status: 401 }) };
  return { uid };
}
