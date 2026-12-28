// 이 slug 의 프로필을 지금 로그인한 사람이 고칠 수 있는가 — 소속사(소유) 또는 본인.
import { getSessionAgency, getSessionArtistId } from "./session";
import { agencyArtistIdBySlug, artistIdBySlug } from "./ownership";

export async function editableArtistId(slug: string): Promise<string | null> {
  const agency = await getSessionAgency();
  const viaAgency = agency ? await agencyArtistIdBySlug(agency.id, slug) : null;
  if (viaAgency) return viaAgency;
  const selfId = await getSessionArtistId();
  return selfId && selfId === (await artistIdBySlug(slug)) ? selfId : null;
}
