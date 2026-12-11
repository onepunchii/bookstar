import { redirect } from "next/navigation";
import { getMyAffiliation } from "@/lib/data/affiliation";
import { getSessionUser } from "@/lib/data/session";
import { AffiliationPanel } from "./affiliation-panel";

// 내 소속사 — 혼자 가입한 아티스트가 소속사에 소속을 신청·취소하거나, 소속을 나온다.
export default async function MyAgencyPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?callbackUrl=/me/agency");
  const me = await getMyAffiliation(user.id);
  if (!me) redirect("/me");
  return (
    <AffiliationPanel
      agency={me.agency}
      pending={me.pending ? { agencyName: me.pending.agencyName, createdAt: me.pending.createdAt.toISOString() } : null}
      blockers={me.blockers}
    />
  );
}
