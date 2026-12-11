import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireSuperAdmin, setUserAdmin } from "@/lib/data/admin";

const UUID = /^[0-9a-f-]{36}$/i;

// 슈퍼관리자 전용: 가입자에게 관리자 권한 부여·회수. body { grant: boolean }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sup = await requireSuperAdmin();
  if (!sup) return NextResponse.json({ error: "슈퍼관리자만 할 수 있어요" }, { status: 403 });

  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "가입자를 찾을 수 없어요" }, { status: 404 });
  const { grant } = (await req.json().catch(() => ({}))) as { grant?: unknown };
  if (typeof grant !== "boolean") return NextResponse.json({ error: "알 수 없는 요청" }, { status: 400 });

  try {
    const res = await setUserAdmin(id, grant, sup.id);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    revalidatePath("/admin/users");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin:set-admin]", e);
    return NextResponse.json({ error: "처리에 실패했어요" }, { status: 500 });
  }
}
