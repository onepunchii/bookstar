// 모집 공고 공개 게시판 — 비로그인 열람, 검색 노출. 설계: docs/CASTING-PHASE1.md
// 필터는 전부 URL 쿼리(서버 렌더) → 크롤러가 필터 조합 페이지도 읽을 수 있고 JS 없이 동작한다.
import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Eyebrow } from "@/components/premium/eyebrow";
import { Reveal } from "@/components/premium/reveal";
import { SiteFooter } from "@/components/site-footer";
import {
  GENRES,
  GENRE_LABEL,
  ROLE_TYPES,
  ROLE_TYPE_LABEL,
  type Genre,
  type RoleType,
} from "@/lib/casting-options";
import { getApplicableArtists, listCastingCalls, listMyCastings, type CastingCard as Card } from "@/lib/data/casting";
import { getSessionUser } from "@/lib/data/session";
import { REGIONS } from "@/lib/profile-fields";
import { cn } from "@/lib/utils";
import { CastingCard } from "./casting-card";

export const dynamic = "force-dynamic";

const TITLE = "배우·모델 캐스팅 공고 — 영화·드라마·광고·연극 오디션 | XONG";
const DESC =
  "제작사·극단·광고주가 올린 배우·모델·스태프 모집 공고. 역할별 조건과 출연료를 확인하고 내 프로필로 바로 지원하세요.";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const genre = sp.genre && (GENRES as readonly string[]).includes(sp.genre) ? (sp.genre as Genre) : null;
  // 분야 필터만 색인(영화 오디션·연극 오디션 등) — 나머지 조합은 중복 콘텐츠라 noindex
  const extra = ["role", "gender", "age", "region", "paid"].some((k) => sp[k]);
  const title = genre ? `${GENRE_LABEL[genre]} 배우 캐스팅·오디션 공고 | XONG` : TITLE;
  return {
    title: { absolute: title },
    description: DESC,
    alternates: { canonical: genre ? `/casting?genre=${genre}` : "/casting" },
    openGraph: { title, description: DESC },
    robots: extra || (sp.genre && !genre) ? { index: false, follow: true } : undefined,
  };
}

const AGE_FILTERS = [
  { key: "10", label: "10대", age: 15 },
  { key: "20", label: "20대", age: 25 },
  { key: "30", label: "30대", age: 35 },
  { key: "40", label: "40대", age: 45 },
  { key: "50", label: "50대+", age: 55 },
] as const;

export default async function CastingBoardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const genre = sp.genre && (GENRES as readonly string[]).includes(sp.genre) ? sp.genre : undefined;
  const role = sp.role && (ROLE_TYPES as readonly string[]).includes(sp.role) ? sp.role : undefined;
  const gender = sp.gender === "male" || sp.gender === "female" ? sp.gender : undefined;
  const ageF = AGE_FILTERS.find((a) => a.key === sp.age);
  const region = sp.region && (REGIONS as readonly string[]).includes(sp.region) ? sp.region : undefined;
  const paid = sp.paid === "1";

  // 로그인 + 본인 프로필이 있으면 "내 조건에 맞는 공고"를 위로
  const user = await getSessionUser().catch(() => null);
  let viewer = null;
  let myPosts: Awaited<ReturnType<typeof listMyCastings>> = [];
  if (user) {
    const [mine, posts] = await Promise.all([
      getApplicableArtists(user.id).catch(() => []),
      listMyCastings(user.id).catch(() => []),
    ]);
    viewer = mine[0]?.traits ?? null;
    myPosts = posts;
  }

  let cards: Card[] = [];
  let failed = false;
  try {
    cards = await listCastingCalls(
      { genre, roleType: role, gender, age: ageF?.age, region, paidOnly: paid },
      viewer
    );
  } catch (e) {
    console.error("[casting:list]", e);
    failed = true;
  }

  const q = (patch: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = {
      genre,
      role,
      gender,
      age: ageF?.key,
      region,
      paid: paid ? "1" : undefined,
      ...patch,
    };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/casting?${s}` : "/casting";
  };
  const chip = (active: boolean, accent = false) =>
    cn(
      "premium-ease shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium",
      active
        ? accent
          ? "bg-brand-500 text-white"
          : "bg-white text-neutral-900"
        : "bg-white/5 text-white/60 ring-1 ring-white/10 hover:text-white"
    );
  const anyFilter = !!(genre || role || gender || ageF || region || paid);

  return (
    <>
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Eyebrow>Casting</Eyebrow>
              <h1 className="display-kr mt-3 text-3xl font-black text-white sm:text-4xl">캐스팅 공고</h1>
              <p className="mt-2 text-sm text-white/50 sm:text-base">
                영화·드라마·광고·연극 — 지금 모집 중인 역할 {cards.length}건
              </p>
            </div>
            <Link
              href="/casting/new"
              className="premium-ease inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-400"
            >
              <Plus className="h-4 w-4" /> 공고 올리기
            </Link>
          </div>
        </Reveal>

        {myPosts.length > 0 && (
          <section className="mt-8 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
            <h2 className="text-sm font-bold text-white">내가 올린 공고</h2>
            <ul className="mt-2 divide-y divide-white/5">
              {myPosts.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/casting/${p.id}/manage`}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand-200"
                  >
                    <span className="min-w-0 truncate text-white/85">{p.title}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-white/45">
                      {p.newCount > 0 && (
                        <span className="rounded-full bg-brand-500 px-2 py-0.5 font-bold text-white">새 지원 {p.newCount}</span>
                      )}
                      지원 {p.total} ·{" "}
                      {p.status === "open" ? "모집 중" : p.status === "awarded" ? "모집 완료" : "마감"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 분야 */}
        <nav aria-label="분야" className="mt-8 flex gap-2 overflow-x-auto hide-scrollbar">
          <Link href={q({ genre: undefined })} className={chip(!genre)}>
            전체
          </Link>
          {GENRES.map((g) => (
            <Link key={g} href={q({ genre: g })} className={chip(genre === g)}>
              {GENRE_LABEL[g]}
            </Link>
          ))}
        </nav>

        {/* 역할 · 성별 · 나이 · 페이 */}
        <div className="mt-2 flex gap-2 overflow-x-auto hide-scrollbar">
          {ROLE_TYPES.map((r) => (
            <Link key={r} href={q({ role: role === r ? undefined : r })} className={chip(role === r, true)}>
              {ROLE_TYPE_LABEL[r as RoleType]}
            </Link>
          ))}
          <span className="mx-1 w-px shrink-0 bg-white/10" aria-hidden />
          {(["female", "male"] as const).map((g) => (
            <Link key={g} href={q({ gender: gender === g ? undefined : g })} className={chip(gender === g, true)}>
              {g === "female" ? "여자 역할" : "남자 역할"}
            </Link>
          ))}
          <span className="mx-1 w-px shrink-0 bg-white/10" aria-hidden />
          {AGE_FILTERS.map((a) => (
            <Link
              key={a.key}
              href={q({ age: ageF?.key === a.key ? undefined : a.key })}
              className={chip(ageF?.key === a.key, true)}
            >
              {a.label}
            </Link>
          ))}
          <span className="mx-1 w-px shrink-0 bg-white/10" aria-hidden />
          <Link href={q({ paid: paid ? undefined : "1" })} className={chip(paid, true)}>
            유급만
          </Link>
        </div>

        {/* 지역 */}
        <div className="mt-2 flex gap-2 overflow-x-auto hide-scrollbar">
          {REGIONS.map((r) => (
            <Link key={r} href={q({ region: region === r ? undefined : r })} className={chip(region === r, true)}>
              {r}
            </Link>
          ))}
        </div>

        {failed ? (
          <p className="mt-16 text-center text-sm text-white/50">
            공고를 불러오지 못했어요. 잠시 후 새로고침해주세요.
          </p>
        ) : cards.length === 0 ? (
          <div className="mt-16 rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
            <p className="text-base font-bold text-white">
              {anyFilter ? "조건에 맞는 공고가 아직 없어요" : "아직 올라온 공고가 없어요"}
            </p>
            <p className="mt-2 text-sm text-white/45">
              {anyFilter ? "필터를 줄여 보거나, " : ""}배우·모델·스태프가 필요하다면 첫 공고를 올려보세요.
            </p>
            <div className="mt-6 flex justify-center gap-2">
              {anyFilter && (
                <Link href="/casting" className={chip(false)}>
                  필터 초기화
                </Link>
              )}
              <Link href="/casting/new" className={chip(true, true)}>
                공고 올리기
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => (
              <CastingCard key={c.id} c={c} />
            ))}
          </div>
        )}

        <p className="mt-10 text-xs leading-relaxed text-white/30">
          공고의 연락처는 자동으로 가려져요. 오디션 비용·교육비·선입금을 요구하는 공고는 신고해주세요.
        </p>
      </div>
      <SiteFooter />
    </>
  );
}
