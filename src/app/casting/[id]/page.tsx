// 모집 공고 상세 — 공개. 역할마다 조건·출연료·남은 인원 + 지원 패널.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, CalendarClock, MapPin, ShieldAlert } from "lucide-react";
import { SafetyMenu } from "@/components/safety-menu";
import { SiteFooter } from "@/components/site-footer";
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
import { getApplicableArtists, getCastingCall, getMyAppliedRoleIds } from "@/lib/data/casting";
import { getSessionUser } from "@/lib/data/session";
import { cn } from "@/lib/utils";
import { ApplyPanel } from "./apply-panel";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const c = await getCastingCall(id).catch(() => null);
  if (!c) return { title: "공고를 찾을 수 없어요", robots: { index: false } };
  const genre = labelOf(GENRE_LABEL, c.genre);
  const roles = c.roles.map((r) => r.title).slice(0, 3).join(", ");
  const title = `${c.title} — ${genre ?? "캐스팅"} 공고 | XONG`;
  const description = `${roles} 모집 · ${labelOf(PAY_TYPE_LABEL, c.payType) ?? ""} · 마감 ${c.deadline}${
    c.location ? ` · ${c.location}` : ""
  }`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/casting/${c.id}` },
    openGraph: { title, description, images: c.imageUrl ? [c.imageUrl] : undefined },
    // 마감·모집 완료 공고는 색인에서 빠지게
    robots: c.status !== "open" ? { index: false, follow: true } : undefined,
  };
}

export default async function CastingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getCastingCall(id);
  if (!c) notFound();

  const user = await getSessionUser().catch(() => null);
  const isOwner = !!user && user.id === c.ownerUserId;
  const [artists, applied] = user && !isOwner
    ? await Promise.all([
        getApplicableArtists(user.id).catch(() => []),
        getMyAppliedRoleIds(c.id, user.id).catch(() => new Set<string>()),
      ])
    : [[], new Set<string>()];

  const d = dday(c.deadline);
  const closed = c.status !== "open";
  const hasMinor = c.roles.some((r) => r.isMinor);

  return (
    <>
      <article className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex items-center justify-between">
          <Link href="/casting" className="inline-flex items-center gap-1 text-sm text-white/50 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> 캐스팅 공고
          </Link>
          {!isOwner && <SafetyMenu targetType="casting" targetId={c.id} loggedIn={!!user} dark />}
        </div>

        {c.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- Blob WebP, 크기 가변
          <img src={c.imageUrl} alt="" className="mt-6 aspect-[16/9] w-full rounded-2xl object-cover ring-1 ring-white/10" />
        )}

        <div className="mt-6 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          {labelOf(GENRE_LABEL, c.genre) && (
            <span className="rounded-full bg-brand-500/15 px-2.5 py-1 text-brand-300">{labelOf(GENRE_LABEL, c.genre)}</span>
          )}
          <span
            className={cn(
              "rounded-full px-2.5 py-1",
              c.payType === "unpaid" ? "bg-white/5 text-white/45" : "bg-emerald-500/15 text-emerald-300"
            )}
          >
            {labelOf(PAY_TYPE_LABEL, c.payType) ?? "페이 미정"}
          </span>
          <span className={cn("rounded-full px-2.5 py-1", closed ? "bg-white/5 text-white/40" : d.urgent ? "bg-brand-500 text-white" : "bg-white/5 text-white/60")}>
            {c.status === "awarded" ? "모집 완료" : closed ? "마감" : `마감 ${d.label}`}
          </span>
        </div>

        <h1 className="display-kr mt-3 text-2xl font-black leading-snug text-white sm:text-3xl">{c.title}</h1>
        <p className="mt-2 flex items-center gap-1 text-sm text-white/50">
          {labelOf(POSTER_TYPE_LABEL, c.posterType) ?? "작성자"}
          {c.posterName && <> · {c.posterName}</>}
          {c.posterVerified && (
            <span className="inline-flex items-center gap-0.5 text-brand-300">
              <BadgeCheck className="h-4 w-4" /> 인증
            </span>
          )}
        </p>

        <dl className="mt-6 grid gap-3 rounded-2xl bg-white/[0.03] p-5 text-sm ring-1 ring-white/10 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-white/40">지원 마감</dt>
            <dd className="mt-0.5 font-semibold text-white">{c.deadline}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-white/40">
              <CalendarClock className="h-3 w-3" /> 일정
            </dt>
            <dd className="mt-0.5 font-semibold text-white">{c.shootDates ?? "협의"}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-white/40">
              <MapPin className="h-3 w-3" /> 장소
            </dt>
            <dd className="mt-0.5 font-semibold text-white">{c.location ?? "협의"}</dd>
          </div>
        </dl>

        {c.description && (
          <section className="mt-8">
            <h2 className="text-sm font-bold text-white/60">작품 소개</h2>
            <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-white/85">{c.description}</p>
          </section>
        )}

        <section className="mt-10">
          <h2 className="text-lg font-bold text-white">모집 역할 {c.roles.length}개</h2>
          <ul className="mt-4 space-y-3">
            {c.roles.map((r) => {
              const left = Math.max(r.headcount - r.filled, 0);
              return (
                <li key={r.id} className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-white/40">
                        {labelOf(ROLE_TYPE_LABEL, r.roleType)}
                        {r.isMinor && <span className="ml-1.5 text-amber-300">미성년 · 보호자 동의 필요</span>}
                      </p>
                      <h3 className="mt-0.5 text-base font-bold text-white">{r.title}</h3>
                      <p className="mt-1 text-sm text-white/60">{roleCriteriaText(r)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-bold text-white">{feeText(c.payType, r.fee, r.feeUnit)}</p>
                      <p className="mt-0.5 text-xs text-white/40">
                        {left > 0 ? `${left}명 모집 중` : "모집 완료"} · 지원 {r.applicantCount}
                      </p>
                    </div>
                  </div>
                  {r.description && (
                    <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-white/70">{r.description}</p>
                  )}
                  <div className="mt-4 flex justify-end">
                    {applied.has(r.id) && artists.length <= 1 ? (
                      <span className="text-sm font-bold text-emerald-300">지원 완료</span>
                    ) : (
                      <ApplyPanel
                        castingId={c.id}
                        role={r}
                        isMinor={r.isMinor}
                        full={left === 0}
                        closed={closed}
                        loggedIn={!!user}
                        isOwner={isOwner}
                        artists={artists.map((a) => ({ id: a.id, name: a.name, traits: a.traits }))}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {isOwner && (
          <Link
            href={`/casting/${c.id}/manage`}
            className="premium-ease mt-8 flex items-center justify-center rounded-2xl bg-white py-3.5 text-sm font-bold text-neutral-900 hover:bg-white/90"
          >
            지원자 관리
          </Link>
        )}

        <aside className="mt-10 flex gap-3 rounded-2xl bg-amber-500/[0.07] p-4 text-xs leading-relaxed text-amber-100/80 ring-1 ring-amber-500/20">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
          <p>
            오디션 비용·교육비·프로필 촬영비 등 <b>돈을 먼저 요구하면 사기</b>일 가능성이 높아요. 연락은 XONG
            메시지로 하고, 의심되면 우측 상단 메뉴로 신고해주세요.
            {hasMinor && " 미성년자 촬영은 보호자 동행과 근로시간 규정을 지켜야 해요."}
          </p>
        </aside>
      </article>
      <SiteFooter />
    </>
  );
}
