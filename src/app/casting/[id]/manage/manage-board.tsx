"use client";
// 지원자 관리 보드 — 역할 탭 + 상태 필터 + 지원자 카드(후보·선정·미선정·되돌리기) + 공고 마감/취소.
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Loader2, MessageCircle, Star, X } from "lucide-react";
import { ageRange } from "@/lib/casting-options";
import { PHOTO_SIDES, PHOTO_SIDE_LABEL, SIZE_KEYS, SIZE_LABEL } from "@/lib/casting-private";
import type { CastingApplicant } from "@/lib/data/casting";
import { cn } from "@/lib/utils";

type Role = { id: string; title: string; headcount: number; filled: number };
type Status = "applied" | "shortlisted" | "selected" | "rejected";

const STATUS_LABEL: Record<string, string> = {
  applied: "새 지원",
  shortlisted: "후보",
  selected: "선정",
  rejected: "미선정",
  withdrawn: "철회",
};
const FILTERS = ["all", "applied", "shortlisted", "selected", "rejected"] as const;

const BUSY_SHOWN = 6;

/** 지원자가 이 공고의 담당자에게 공개한 정보 — 안 되는 날은 늘 보이고, 나머지는 펼쳐서 본다 */
function CastingInfo({ a }: { a: CastingApplicant }) {
  const sizes = SIZE_KEYS.flatMap((k) =>
    a.casting?.sizes[k] ? [`${SIZE_LABEL[k]} ${a.casting.sizes[k]}`] : []
  );
  const photos = PHOTO_SIDES.flatMap((side) =>
    a.casting?.photos[side] ? [{ side, url: a.casting.photos[side] }] : []
  );
  const more = sizes.length > 0 || photos.length > 0 || a.castingTags.length > 0;
  return (
    <>
      <p className="mt-3 text-xs text-white/60">
        <span className="font-semibold text-white/80">안 되는 날</span>{" "}
        {a.busyDays === null
          ? "지금은 확인할 수 없어요"
          : a.busyDays.length
            ? a.busyDays.slice(0, BUSY_SHOWN).join(", ") +
              (a.busyDays.length > BUSY_SHOWN ? ` 외 ${a.busyDays.length - BUSY_SHOWN}건` : "")
            : "적어둔 날이 없어요"}
      </p>
      {more && (
        <details className="mt-2 rounded-xl bg-white/[0.04] px-3 py-2">
          <summary className="cursor-pointer py-1 text-xs font-semibold text-white/80">
            캐스팅 정보{photos.length > 0 && ` · 현재 사진 ${photos.length}장`}
          </summary>
          {a.castingTags.length > 0 && (
            <p className="mt-1.5 text-xs leading-relaxed text-white/65">{a.castingTags.join(" · ")}</p>
          )}
          {sizes.length > 0 && <p className="mt-1.5 text-xs text-white/65">{sizes.join(" · ")}</p>}
          {photos.length > 0 && (
            <div className="mt-2 grid grid-cols-4 gap-2 pb-1">
              {photos.map((p) => (
                <a key={p.side} href={p.url} target="_blank" rel="noopener noreferrer" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.url}
                    alt={`${a.artistName} 현재 모습 ${PHOTO_SIDE_LABEL[p.side]}`}
                    loading="lazy"
                    className="aspect-[3/4] w-full rounded-lg object-cover object-top ring-1 ring-white/10"
                  />
                  <span className="mt-1 block text-center text-[11px] text-white/50">
                    {PHOTO_SIDE_LABEL[p.side]}
                  </span>
                </a>
              ))}
            </div>
          )}
        </details>
      )}
    </>
  );
}

export function ManageBoard({
  castingId,
  status,
  roles,
  applicants: initial,
}: {
  castingId: string;
  status: string;
  roles: Role[];
  applicants: CastingApplicant[];
}) {
  const router = useRouter();
  const [apps, setApps] = useState(initial);
  const [roleTab, setRoleTab] = useState<string>(roles[0]?.id ?? "");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  // 선정 인원은 화면의 지원 상태로 다시 센다 → 버튼을 누르면 탭 숫자도 바로 맞춰진다
  const filledBy = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of apps) if (a.status === "selected" && a.roleId) m.set(a.roleId, (m.get(a.roleId) ?? 0) + 1);
    return m;
  }, [apps]);

  const role = roles.find((r) => r.id === roleTab);
  const inRole = apps.filter((a) => a.roleId === roleTab && a.status !== "withdrawn");
  const shown = inRole
    .filter((a) => filter === "all" || a.status === filter)
    .filter((a) => !matchedOnly || a.matched);
  const full = role ? (filledBy.get(role.id) ?? 0) >= role.headcount : false;
  // 마감(closed) 후에도 이미 받은 지원자는 계속 고를 수 있다 — 취소된 공고만 잠근다
  const editable = status !== "cancelled";

  async function decide(a: CastingApplicant, next: Status) {
    setBusyId(a.id);
    setError(null);
    try {
      const res = await fetch(`/api/casting/${castingId}/applications/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "변경에 실패했어요");
      setApps((xs) => xs.map((x) => (x.id === a.id ? { ...x, status: next } : x)));
      router.refresh(); // 공고 상태(모집 완료 전환 등) 반영
    } catch (e) {
      setError(e instanceof Error ? e.message : "변경에 실패했어요");
    } finally {
      setBusyId(null);
    }
  }

  async function setCasting(next: "closed" | "cancelled") {
    const msg =
      next === "closed"
        ? "모집을 마감할까요? 더 이상 지원을 받지 않아요. 이미 받은 지원자는 계속 관리할 수 있어요."
        : "공고를 취소할까요? 게시판과 공고 페이지에서 사라지고 되돌릴 수 없어요.";
    if (!window.confirm(msg)) return;
    setClosing(true);
    setError(null);
    try {
      const res = await fetch(`/api/casting/${castingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "변경에 실패했어요");
      if (next === "cancelled") router.push("/casting");
      else router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "변경에 실패했어요");
    } finally {
      setClosing(false);
    }
  }

  const chip = (active: boolean) =>
    cn(
      "premium-ease shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium",
      active ? "bg-white text-neutral-900" : "bg-white/5 text-white/60 ring-1 ring-white/10 hover:text-white"
    );

  return (
    <div className="mt-8">
      {/* 역할 탭 */}
      <div className="flex gap-2 overflow-x-auto hide-scrollbar">
        {roles.map((r) => {
          const n = apps.filter((a) => a.roleId === r.id && a.status !== "withdrawn").length;
          const f = filledBy.get(r.id) ?? 0;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setRoleTab(r.id)}
              className={cn(
                "premium-ease shrink-0 rounded-2xl px-4 py-2.5 text-left ring-1",
                roleTab === r.id ? "bg-brand-500/15 ring-brand-500/50" : "bg-white/[0.03] ring-white/10 hover:ring-white/25"
              )}
            >
              <span className="block max-w-48 truncate text-sm font-bold text-white">{r.title}</span>
              <span className="mt-0.5 block text-xs text-white/50">
                지원 {n} · 선정 {f}/{r.headcount}
              </span>
            </button>
          );
        })}
      </div>

      {/* 상태 필터 */}
      <div className="mt-4 flex gap-2 overflow-x-auto hide-scrollbar">
        {FILTERS.map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={chip(filter === f)}>
            {f === "all" ? "전체" : STATUS_LABEL[f]}
            <span className="ml-1 opacity-50">
              {f === "all" ? inRole.length : inRole.filter((a) => a.status === f).length}
            </span>
          </button>
        ))}
        <span className="mx-1 w-px shrink-0 bg-white/10" aria-hidden />
        <button type="button" onClick={() => setMatchedOnly((v) => !v)} className={chip(matchedOnly)}>
          조건 맞는 사람만
        </button>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}
      {full && editable && (
        <p className="mt-4 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          이 역할은 정원을 다 채웠어요. 다른 사람을 선정하려면 먼저 선정을 되돌려주세요.
        </p>
      )}

      {shown.length === 0 ? (
        <p className="mt-12 text-center text-sm text-white/45">
          {inRole.length === 0 ? "아직 이 역할에 지원한 사람이 없어요." : "이 조건에 해당하는 지원자가 없어요."}
        </p>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {shown.map((a) => {
            const age = a.birthYear ? ageRange(a.birthYear)[1] : null;
            const busy = busyId === a.id;
            return (
              <li key={a.id} className="flex flex-col rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
                <div className="flex gap-3">
                  {a.artistImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- 프로필 WebP
                    <img src={a.artistImage} alt="" className="h-20 w-16 shrink-0 rounded-xl object-cover ring-1 ring-white/10" />
                  ) : (
                    <div className="h-20 w-16 shrink-0 rounded-xl bg-white/5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-base font-bold text-white">{a.artistName}</p>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          a.status === "selected"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : a.status === "shortlisted"
                              ? "bg-brand-500/20 text-brand-300"
                              : a.status === "rejected"
                                ? "bg-white/5 text-white/35"
                                : "bg-white/10 text-white/70"
                        )}
                      >
                        {STATUS_LABEL[a.status] ?? a.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-white/50">
                      {[
                        a.gender === "male" ? "남" : a.gender === "female" ? "여" : null,
                        age != null ? `${age}세` : null,
                        a.heightCm ? `${a.heightCm}cm` : null,
                        a.agencyName,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "프로필 정보 없음"}
                    </p>
                    {a.matched ? (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-300">역할 조건에 맞아요</p>
                    ) : (
                      <p className="mt-1 text-[11px] text-white/35">조건과 다르거나 정보가 부족해요</p>
                    )}
                    {a.recentWork.length > 0 && (
                      <p className="mt-1 truncate text-xs text-white/45">{a.recentWork.join(" · ")}</p>
                    )}
                  </div>
                </div>

                <CastingInfo a={a} />

                {a.pitch && (
                  <p className="mt-3 whitespace-pre-line rounded-xl bg-white/[0.04] px-3 py-2 text-sm leading-relaxed text-white/75">
                    {a.pitch}
                  </p>
                )}

                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
                  {a.artistSlug && (
                    <Link
                      href={`/p/${a.artistSlug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-white/60 ring-1 ring-white/10 hover:text-white"
                    >
                      프로필 <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                  <span className="flex-1" />
                  {busy && <Loader2 className="h-4 w-4 animate-spin text-white/50" />}
                  {editable && !busy && a.status === "selected" && (
                    <>
                      <Link
                        href="/requests"
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-neutral-900"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> 메시지
                      </Link>
                      <button
                        type="button"
                        onClick={() => decide(a, "shortlisted")}
                        className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/50 hover:text-white"
                      >
                        선정 취소
                      </button>
                    </>
                  )}
                  {editable && !busy && a.status === "rejected" && (
                    <button
                      type="button"
                      onClick={() => decide(a, "applied")}
                      className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/50 hover:text-white"
                    >
                      되돌리기
                    </button>
                  )}
                  {editable && !busy && (a.status === "applied" || a.status === "shortlisted") && (
                    <>
                      <button
                        type="button"
                        onClick={() => decide(a, "rejected")}
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-white/50 ring-1 ring-white/10 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" /> 미선정
                      </button>
                      {a.status === "applied" && (
                        <button
                          type="button"
                          onClick={() => decide(a, "shortlisted")}
                          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-brand-300 ring-1 ring-brand-500/40 hover:bg-brand-500/10"
                        >
                          <Star className="h-3.5 w-3.5" /> 후보
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => decide(a, "selected")}
                        disabled={full}
                        title={full ? "정원이 다 찼어요" : undefined}
                        className="inline-flex items-center gap-1 rounded-full bg-brand-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-400 disabled:opacity-30"
                      >
                        <Check className="h-3.5 w-3.5" /> 선정
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-8 text-xs leading-relaxed text-white/35">
        선정하면 지원자에게 알림이 가고 섭외 관리에 대화방이 생겨요. 미선정도 알림이 가니 신중하게 눌러주세요.
      </p>

      {/* 공고 상태 */}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6">
        <p className="text-sm text-white/50">
          공고 상태:{" "}
          <b className="text-white">
            {status === "open" ? "모집 중" : status === "awarded" ? "모집 완료" : status === "closed" ? "마감" : status}
          </b>
        </p>
        {(status === "open" || status === "awarded") && (
          <div className="flex gap-2">
            {status === "open" && (
              <button
                type="button"
                disabled={closing}
                onClick={() => setCasting("closed")}
                className="rounded-full px-4 py-2 text-sm font-semibold text-white/70 ring-1 ring-white/15 hover:text-white disabled:opacity-40"
              >
                모집 마감
              </button>
            )}
            <button
              type="button"
              disabled={closing}
              onClick={() => setCasting("cancelled")}
              className="rounded-full px-4 py-2 text-sm font-semibold text-red-300/80 hover:text-red-300 disabled:opacity-40"
            >
              공고 취소
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
