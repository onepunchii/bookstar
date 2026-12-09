// 지원자 관리 — 공고 작성자 전용. 역할별로 지원자를 보고 후보·선정·미선정을 정한다.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCastingForOwner } from "@/lib/data/casting";
import { getSessionUser } from "@/lib/data/session";
import { ManageBoard } from "./manage-board";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "지원자 관리", robots: { index: false, follow: false } };

export default async function ManageCastingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?callbackUrl=/casting/${id}/manage`);
  // 남의 공고면 존재 여부도 숨긴다(404)
  const data = await getCastingForOwner(id, user.id);
  if (!data) notFound();
  const { casting, applicants } = data;

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
      <Link href={`/casting/${casting.id}`} className="inline-flex items-center gap-1 text-sm text-white/50 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> 공고 보기
      </Link>
      <h1 className="display-kr mt-4 text-2xl font-black text-white sm:text-3xl">지원자 관리</h1>
      <p className="mt-1 text-sm text-white/50">{casting.title}</p>
      <ManageBoard
        castingId={casting.id}
        status={casting.status}
        roles={casting.roles.map((r) => ({ id: r.id, title: r.title, headcount: r.headcount, filled: r.filled }))}
        applicants={applicants}
      />
    </div>
  );
}
