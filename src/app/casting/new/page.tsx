// 모집 공고 작성 — 로그인 필수(누구나 작성 가능: 광고주·제작사·극단·독립/학생).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionProfile, getSessionUser } from "@/lib/data/session";
import { CastingForm } from "./casting-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "캐스팅 공고 올리기",
  robots: { index: false, follow: false },
};

export default async function NewCastingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?callbackUrl=/casting/new");
  const profile = await getSessionProfile().catch(() => null);
  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:px-8 sm:py-14">
      <h1 className="display-kr text-2xl font-black text-white sm:text-3xl">캐스팅 공고 올리기</h1>
      <p className="mt-2 text-sm text-white/50">
        작품 정보와 역할을 적으면 배우·모델·스태프가 프로필로 지원해요. 무료예요.
      </p>
      <CastingForm defaultPosterName={profile?.company ?? null} />
    </div>
  );
}
