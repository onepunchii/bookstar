"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type AgencyHit = { id: string; name: string; logoUrl: string | null; artistCount: number };

export function AffiliationPanel({
  agency,
  pending,
  blockers,
}: {
  agency: { id: string; name: string; isOwn: boolean };
  pending: { agencyName: string; createdAt: string } | null;
  blockers: string[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<AgencyHit[] | null>(null);
  const [picked, setPicked] = useState<AgencyHit | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canRequest = agency.isOwn && !pending;

  // 검색 — 입력이 멈추면 조회(인증 완료 소속사만 나온다)
  useEffect(() => {
    if (!canRequest) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/affiliation?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : { agencies: [] }))
        .then((d: { agencies: AgencyHit[] }) => setHits(d.agencies))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q, canRequest]);

  const call = async (url: string, init: RequestInit, confirmText?: string) => {
    if (busy) return;
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, init);
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setError(d.error ?? "처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
        return;
      }
      setPicked(null);
      setMessage("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-black tracking-tight">내 소속사</h1>
      <p className="mt-1 text-sm text-neutral-500">
        소속사에 들어가면 소속사도 내 프로필·일정·섭외를 함께 관리해요.
      </p>

      {/* 현재 상태 */}
      <Card className="mt-6 p-5">
        <p className="text-xs font-semibold text-neutral-400">현재 소속</p>
        <div className="mt-2 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100">
            <Building2 className="h-5 w-5 text-neutral-500" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-neutral-900">
              {agency.isOwn ? "소속 없음 (개인 활동)" : agency.name}
            </p>
            <p className="text-xs text-neutral-500">
              {agency.isOwn ? "혼자 프로필과 섭외를 관리하고 있어요" : "소속사와 함께 관리 중"}
            </p>
          </div>
          {!agency.isOwn && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy || blockers.length > 0}
              onClick={() =>
                call(
                  "/api/affiliation/leave",
                  { method: "POST" },
                  `${agency.name} 소속을 나올까요? 나오면 다시 혼자 관리하게 돼요.`
                )
              }
            >
              소속 나오기
            </Button>
          )}
        </div>
        {!agency.isOwn && blockers.length > 0 && (
          <p className="mt-3 text-xs text-neutral-500">
            {blockers.join(", ")}이 끝나면 소속을 나올 수 있어요.
          </p>
        )}
      </Card>

      {/* 대기 중 신청 */}
      {pending && (
        <Card className="mt-4 p-5">
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-neutral-900 px-2.5 py-0.5 text-xs font-bold text-white">
              승인 대기
            </span>
            <p className="min-w-0 flex-1 truncate text-sm font-bold text-neutral-900">
              {pending.agencyName}
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => call("/api/affiliation", { method: "DELETE" }, "신청을 취소할까요?")}
            >
              신청 취소
            </Button>
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            {new Date(pending.createdAt).toLocaleDateString("ko-KR")}에 보냈어요. 소속사가 승인하면 알림으로 알려드려요.
          </p>
        </Card>
      )}

      {/* 신청 */}
      {canRequest && (
        <Card className="mt-4 p-5">
          <h2 className="font-bold text-neutral-900">소속사에 신청하기</h2>
          <p className="mt-1 text-xs text-neutral-500">
            xong 인증을 마친 소속사만 나와요. 한 번에 한 곳에만 신청할 수 있어요.
          </p>
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 focus-within:border-brand-500">
            <Search className="h-4 w-4 text-neutral-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="소속사 이름"
              aria-label="소속사 이름으로 찾기"
              className="h-10 flex-1 bg-transparent text-sm focus:outline-none"
            />
          </div>
          <ul className="mt-3 max-h-72 divide-y divide-neutral-100 overflow-y-auto">
            {hits === null && (
              <li className="flex items-center gap-2 py-3 text-sm text-neutral-400">
                <Loader2 className="h-4 w-4 animate-spin" /> 불러오는 중
              </li>
            )}
            {hits?.length === 0 && (
              <li className="py-3 text-sm text-neutral-400">찾는 소속사가 없어요.</li>
            )}
            {hits?.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => setPicked(a)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors",
                    picked?.id === a.id ? "bg-brand-50" : "hover:bg-neutral-50"
                  )}
                >
                  {a.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.logoUrl} alt="" className="h-8 w-8 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-100">
                      <Building2 className="h-4 w-4 text-neutral-400" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-neutral-900">{a.name}</span>
                    <span className="block text-xs text-neutral-500">아티스트 {a.artistCount}명</span>
                  </span>
                  {picked?.id === a.id && <Check className="h-4 w-4 text-brand-500" />}
                </button>
              </li>
            ))}
          </ul>

          {picked && (
            <div className="mt-4 border-t border-neutral-100 pt-4">
              <Label htmlFor="aff-msg">{picked.name}에 보낼 말 (선택)</Label>
              <Textarea
                id="aff-msg"
                rows={3}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="활동 분야, 경력, 연락받을 시간 등"
              />
              <Button
                className="mt-3 w-full"
                disabled={busy}
                onClick={() =>
                  call("/api/affiliation", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ agencyId: picked.id, message }),
                  })
                }
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : `${picked.name}에 소속 신청`}
              </Button>
            </div>
          )}
        </Card>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
