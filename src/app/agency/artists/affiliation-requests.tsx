"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CATEGORY_LABELS, type ArtistCategory } from "@/lib/types";

export type AffiliationRequestView = {
  id: string;
  message: string | null;
  createdAt: string;
  artist: { name: string; slug: string; imageUrl: string | null; categories: string[] };
  blockers: string[];
};

// 소속 신청함 — 혼자 가입한 아티스트가 보낸 소속 신청을 승인·거절한다.
export function AffiliationRequests({ requests }: { requests: AffiliationRequestView[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!requests.length) return null;

  const decide = async (r: AffiliationRequestView, approve: boolean) => {
    if (busy) return;
    const text = approve
      ? `${r.artist.name}님을 소속 아티스트로 받을까요? 승인하면 프로필·일정을 함께 관리하게 돼요.`
      : `${r.artist.name}님의 신청을 거절할까요?`;
    if (!window.confirm(text)) return;
    setBusy(r.id);
    setError(null);
    try {
      const res = await fetch(`/api/agency/affiliations/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approve }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setError(d.error ?? "처리하지 못했어요.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="mb-5 p-5">
      <div className="flex items-center gap-2">
        <UserPlus className="h-4 w-4 text-brand-500" />
        <h2 className="font-bold text-neutral-900">소속 신청</h2>
        <span className="rounded-full bg-brand-500 px-2 py-0.5 text-xs font-bold text-white">
          {requests.length}
        </span>
      </div>
      <ul className="mt-3 divide-y divide-neutral-100">
        {requests.map((r) => {
          const cats = r.artist.categories
            .map((c) => CATEGORY_LABELS[c as ArtistCategory])
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={r.id} className="flex flex-wrap items-start gap-3 py-3">
              {r.artist.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.artist.imageUrl} alt="" className="h-11 w-11 rounded-xl object-cover" />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-100 text-sm font-black text-neutral-400">
                  {r.artist.name.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <Link
                  href={`/p/${r.artist.slug}`}
                  target="_blank"
                  className="font-bold text-neutral-900 hover:underline"
                >
                  {r.artist.name}
                </Link>
                <p className="text-xs text-neutral-500">
                  {cats || "분야 미입력"} · {new Date(r.createdAt).toLocaleDateString("ko-KR")}
                </p>
                {r.message && (
                  <p className="mt-1.5 whitespace-pre-line text-sm text-neutral-600">{r.message}</p>
                )}
                {r.blockers.length > 0 && (
                  <p className="mt-1.5 text-xs text-neutral-500">
                    {r.blockers.join(", ")}이 끝나야 승인할 수 있어요.
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => decide(r, false)}
                >
                  거절
                </Button>
                <Button
                  size="sm"
                  disabled={busy !== null || r.blockers.length > 0}
                  onClick={() => decide(r, true)}
                >
                  승인
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600">
          {error}
        </p>
      )}
    </Card>
  );
}
