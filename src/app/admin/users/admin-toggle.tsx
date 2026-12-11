"use client";

// 슈퍼관리자 전용 — 가입자 관리자 권한 부여·회수 버튼.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";

export function AdminToggle({
  userId,
  name,
  isAdmin,
}: {
  userId: string;
  name: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const act = async () => {
    const grant = !isAdmin;
    const ok = window.confirm(
      grant
        ? `${name} 님에게 관리자 권한을 줄까요?\n관리자 화면 전체(가입자 연락처·소속사 인증·아웃리치 발송 포함)를 볼 수 있게 돼요.`
        : `${name} 님의 관리자 권한을 회수할까요? 바로 관리자 화면에 들어올 수 없게 돼요.`
    );
    if (!ok) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grant }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "처리에 실패했어요.");
      router.refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : "처리에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  return isAdmin ? (
    <button
      onClick={act}
      disabled={busy}
      className="flex items-center gap-1 rounded-lg bg-red-500/15 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-500/25 disabled:opacity-50"
    >
      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldOff className="h-3 w-3" />}
      권한 회수
    </button>
  ) : (
    <button
      onClick={act}
      disabled={busy}
      className="flex items-center gap-1 rounded-lg bg-white/8 px-2.5 py-1 text-[11px] font-bold text-white/70 hover:bg-white/12 hover:text-white disabled:opacity-50"
    >
      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />}
      관리자 지정
    </button>
  );
}
