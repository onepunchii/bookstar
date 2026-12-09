// 모집 공고 카드 — 게시판 목록용(서버 컴포넌트).
import Link from "next/link";
import { BadgeCheck, CalendarClock, MapPin } from "lucide-react";
import { dday } from "@/lib/campaign-options";
import {
  GENRE_LABEL,
  PAY_TYPE_LABEL,
  POSTER_TYPE_LABEL,
  ROLE_TYPE_LABEL,
  feeText,
  labelOf,
  roleCriteriaText,
} from "@/lib/casting-options";
import type { CastingCard as Card } from "@/lib/data/casting";
import { cn } from "@/lib/utils";

export function CastingCard({ c }: { c: Card }) {
  const d = dday(c.deadline);
  const open = c.roles.filter((r) => r.filled < r.headcount);
  const shown = open.slice(0, 3);
  return (
    <Link
      href={`/casting/${c.id}`}
      className="premium-ease group flex flex-col rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10 hover:bg-white/[0.06] hover:ring-brand-500/40"
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        {labelOf(GENRE_LABEL, c.genre) && (
          <span className="rounded-full bg-brand-500/15 px-2 py-0.5 text-brand-300">
            {labelOf(GENRE_LABEL, c.genre)}
          </span>
        )}
        <span
          className={cn(
            "rounded-full px-2 py-0.5",
            c.payType === "unpaid" ? "bg-white/5 text-white/40" : "bg-emerald-500/15 text-emerald-300"
          )}
        >
          {labelOf(PAY_TYPE_LABEL, c.payType) ?? "페이 미정"}
        </span>
        {(c.matchedRoles ?? 0) > 0 && (
          <span className="rounded-full bg-white px-2 py-0.5 text-neutral-900">내 조건에 맞음</span>
        )}
        <span className={cn("ml-auto", d.urgent ? "text-brand-400" : "text-white/40")}>{d.label}</span>
      </div>

      <h2 className="mt-3 line-clamp-2 text-base font-bold text-white group-hover:text-brand-200">{c.title}</h2>

      <p className="mt-1 flex items-center gap-1 text-xs text-white/45">
        {labelOf(POSTER_TYPE_LABEL, c.posterType) ?? "작성자"}
        {c.posterName && <> · {c.posterName}</>}
        {c.posterVerified && <BadgeCheck className="h-3.5 w-3.5 text-brand-400" aria-label="인증된 작성자" />}
      </p>

      <ul className="mt-4 space-y-1.5">
        {shown.map((r) => (
          <li key={r.id} className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 truncate text-white/85">
              <span className="text-white/40">{labelOf(ROLE_TYPE_LABEL, r.roleType)} · </span>
              {r.title}
              <span className="ml-1.5 text-white/40">{roleCriteriaText(r)}</span>
            </span>
            <span className="shrink-0 text-white/55">{feeText(c.payType, r.fee, r.feeUnit)}</span>
          </li>
        ))}
        {open.length > shown.length && (
          <li className="text-xs text-white/35">외 {open.length - shown.length}개 역할</li>
        )}
      </ul>

      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-4 text-xs text-white/40">
        {c.location && (
          <span className="flex items-center gap-1">
            <MapPin className="h-3 w-3" /> {c.location}
          </span>
        )}
        {c.shootDates && (
          <span className="flex items-center gap-1">
            <CalendarClock className="h-3 w-3" /> {c.shootDates}
          </span>
        )}
      </div>
    </Link>
  );
}
