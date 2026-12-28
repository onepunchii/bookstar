"use client";
// 역할별 지원 패널 — 프로필 선택 + 한 줄 메시지 + (미성년 역할) 보호자 동의.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { matchRole, type ArtistTraits, type RoleCriteria } from "@/lib/casting-options";
import { cn } from "@/lib/utils";

export interface ApplicableArtist {
  id: string;
  name: string;
  traits: ArtistTraits;
}

export function ApplyPanel({
  castingId,
  role,
  isMinor,
  full,
  closed,
  loggedIn,
  isOwner,
  artists,
}: {
  castingId: string;
  role: RoleCriteria & { id: string; title: string };
  isMinor: boolean;
  full: boolean;
  closed: boolean;
  loggedIn: boolean;
  isOwner: boolean;
  artists: ApplicableArtist[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [artistId, setArtistId] = useState(artists[0]?.id ?? "");
  const [pitch, setPitch] = useState("");
  const [guardian, setGuardian] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const btn =
    "premium-ease inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold";

  if (isOwner) return <span className="text-xs text-white/35">내가 올린 공고</span>;
  if (closed || full)
    return <span className="text-xs font-semibold text-white/35">{full ? "모집 완료" : "마감"}</span>;
  if (done)
    return (
      <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-300">
        <Check className="h-4 w-4" /> 지원 완료
      </span>
    );
  if (!loggedIn)
    return (
      <Link href={`/login?callbackUrl=/casting/${castingId}`} className={cn(btn, "bg-brand-500 text-white hover:bg-brand-400")}>
        로그인하고 지원
      </Link>
    );
  if (artists.length === 0)
    return (
      <Link href="/join/creator" className={cn(btn, "bg-white text-neutral-900 hover:bg-white/90")}>
        프로필 만들고 지원
      </Link>
    );

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn(btn, "bg-brand-500 text-white hover:bg-brand-400")}>
        지원하기
      </button>
    );

  const selected = artists.find((a) => a.id === artistId);
  const fit = selected ? matchRole(role, selected.traits) : null;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/casting/${castingId}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId: role.id, artistId, pitch, guardianConsent: guardian }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "지원에 실패했어요");
      setDone(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "지원에 실패했어요");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 w-full space-y-3 rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/10">
      {artists.length > 1 ? (
        <label className="block text-xs text-white/50">
          지원할 프로필
          <select
            value={artistId}
            onChange={(e) => setArtistId(e.target.value)}
            className="mt-1 w-full rounded-lg bg-neutral-900 px-3 py-2 text-sm text-white ring-1 ring-white/10"
          >
            {artists.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-xs text-white/50">
          <span className="font-semibold text-white">{selected?.name}</span> 프로필로 지원해요
        </p>
      )}
      {fit && !fit.match && (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          프로필 정보가 역할 조건과 달라요. 그래도 지원할 수 있어요.
        </p>
      )}
      <label className="block text-xs text-white/50">
        한 줄 메시지 (선택)
        <textarea
          value={pitch}
          onChange={(e) => setPitch(e.target.value.slice(0, 500))}
          rows={3}
          placeholder="이 역할에 맞는 이유, 비슷한 출연 경험 등"
          className="mt-1 w-full resize-none rounded-lg bg-neutral-900 px-3 py-2 text-sm text-white ring-1 ring-white/10 placeholder:text-white/25"
        />
      </label>
      <p className="text-xs leading-relaxed text-white/45">
        지원하면 이 공고의 담당자가 프로필에 적어둔 옷·신발 사이즈, 현재 모습 사진, 안 되는 날짜를 볼 수
        있어요. 일정 제목은 보이지 않아요.
      </p>
      {isMinor && (
        <label className="flex items-start gap-2 text-xs text-white/70">
          <input type="checkbox" checked={guardian} onChange={(e) => setGuardian(e.target.checked)} className="mt-0.5" />
          미성년자 역할이에요. 보호자(법정대리인)의 동의를 받았어요.
        </label>
      )}
      {error && <p className="text-xs text-red-300">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={cn(btn, "text-white/60 hover:text-white")}>
          취소
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={busy || !artistId || (isMinor && !guardian)}
          className={cn(btn, "bg-brand-500 text-white hover:bg-brand-400 disabled:opacity-40")}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} 지원 보내기
        </button>
      </div>
    </div>
  );
}
