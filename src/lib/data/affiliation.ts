// 소속 신청 — 혼자 가입한 아티스트가 인증된 소속사에 소속을 신청하고, 소속사가 승인한다.
//
// 규칙
//  · 신청할 수 있는 사람: 본인 계정으로 가입한 아티스트(artists.userId) 중 지금 본인 1인 기획사에 있는 사람.
//  · 받을 수 있는 소속사: 인증 완료(verified) 소속사. 본인 소속사는 제외.
//  · 대기 중 신청은 하나만. 다른 곳에 신청하려면 먼저 취소한다.
//  · 승인 = artists.agencyId 를 옮긴다. 소속을 나오면 본인 1인 기획사로 돌아간다.
//  · 섭외·정산은 아티스트의 현재 소속사를 따라간다 → 진행 중 섭외·미지급 정산이 있으면 옮기지 않는다
//    (옮기는 순간 진행 중인 건이 다른 소속사 화면으로 넘어가 버린다).
import { refreshPublicArtists } from "@/lib/data/artists";
import { and, desc, eq, ilike, inArray, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { artistLimit } from "@/lib/plan";
import { notify } from "./notify";

const ACTIVE_BOOKING = ["pending", "reviewing", "negotiating", "accepted"] as const;

export type AffiliationResult = { ok: true } | { ok: false; error: string };

export type MyAffiliation = {
  artistId: string;
  artistName: string;
  agency: { id: string; name: string; isOwn: boolean };
  pending: { id: string; agencyName: string; createdAt: Date } | null;
  blockers: string[];
} | null;

/** 소속을 옮길 수 없는 이유 — 비어 있으면 옮겨도 된다 */
async function moveBlockers(artistId: string): Promise<string[]> {
  const db = getDb();
  const [[b], [s]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.bookingRequests)
      .where(
        and(
          eq(schema.bookingRequests.artistId, artistId),
          inArray(schema.bookingRequests.status, [...ACTIVE_BOOKING])
        )
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.settlements)
      .where(and(eq(schema.settlements.artistId, artistId), ne(schema.settlements.status, "paid"))),
  ]);
  const out: string[] = [];
  if (b?.n) out.push(`진행 중인 섭외 ${b.n}건`);
  if (s?.n) out.push(`지급 전 정산 ${s.n}건`);
  return out;
}

async function homeAgencyId(uid: string): Promise<string | null> {
  const db = getDb();
  const [a] = await db
    .select({ id: schema.agencies.id })
    .from(schema.agencies)
    .where(eq(schema.agencies.ownerId, uid))
    .limit(1);
  return a?.id ?? null;
}

export async function getMyAffiliation(uid: string): Promise<MyAffiliation> {
  const db = getDb();
  const [row] = await db
    .select({
      artistId: schema.artists.id,
      artistName: schema.artists.name,
      agencyId: schema.agencies.id,
      agencyName: schema.agencies.companyName,
      ownerId: schema.agencies.ownerId,
    })
    .from(schema.artists)
    .innerJoin(schema.agencies, eq(schema.artists.agencyId, schema.agencies.id))
    .where(eq(schema.artists.userId, uid))
    .limit(1);
  if (!row) return null;
  const [pending] = await db
    .select({
      id: schema.affiliationRequests.id,
      agencyName: schema.agencies.companyName,
      createdAt: schema.affiliationRequests.createdAt,
    })
    .from(schema.affiliationRequests)
    .innerJoin(schema.agencies, eq(schema.affiliationRequests.agencyId, schema.agencies.id))
    .where(
      and(
        eq(schema.affiliationRequests.artistId, row.artistId),
        eq(schema.affiliationRequests.status, "pending")
      )
    )
    .limit(1);
  return {
    artistId: row.artistId,
    artistName: row.artistName,
    agency: { id: row.agencyId, name: row.agencyName, isOwn: row.ownerId === uid },
    pending: pending ?? null,
    blockers: await moveBlockers(row.artistId),
  };
}

/** 신청 가능한 소속사 검색 — 인증 완료만, 본인 소속사 제외 */
export async function searchAgencies(uid: string, q: string) {
  const db = getDb();
  const term = q.trim().slice(0, 40);
  const conds = [
    eq(schema.agencies.verificationStatus, "verified"),
    // 1인 기획사 요금제는 아티스트 1팀 한도라 소속을 받을 수 없다
    ne(schema.agencies.agencyType, "solo"),
    sql`${schema.agencies.ownerId} IS DISTINCT FROM ${uid}`,
  ];
  if (term) conds.push(ilike(schema.agencies.companyName, `%${term.replace(/[%_]/g, "")}%`));
  return db
    .select({
      id: schema.agencies.id,
      name: schema.agencies.companyName,
      logoUrl: schema.agencies.logoUrl,
      artistCount: sql<number>`(select count(*)::int from artists a where a.agency_id = ${schema.agencies.id})`,
    })
    .from(schema.agencies)
    .where(and(...conds))
    .orderBy(schema.agencies.companyName)
    .limit(20);
}

export async function requestAffiliation(
  uid: string,
  agencyId: string,
  message: string
): Promise<AffiliationResult> {
  const me = await getMyAffiliation(uid);
  if (!me) return { ok: false, error: "아티스트 프로필이 없어요. 먼저 아티스트로 가입해 주세요." };
  if (!me.agency.isOwn)
    return { ok: false, error: `지금 ${me.agency.name} 소속이에요. 소속을 나온 뒤 신청할 수 있어요.` };
  if (me.pending) return { ok: false, error: `${me.pending.agencyName}에 보낸 신청이 아직 대기 중이에요.` };

  const db = getDb();
  const [agency] = await db
    .select({
      id: schema.agencies.id,
      name: schema.agencies.companyName,
      ownerId: schema.agencies.ownerId,
      status: schema.agencies.verificationStatus,
      agencyType: schema.agencies.agencyType,
    })
    .from(schema.agencies)
    .where(eq(schema.agencies.id, agencyId))
    .limit(1);
  if (!agency || agency.status !== "verified" || agency.agencyType === "solo" || agency.ownerId === uid)
    return { ok: false, error: "신청할 수 없는 소속사예요." };

  try {
    await db.insert(schema.affiliationRequests).values({
      artistId: me.artistId,
      agencyId: agency.id,
      message: message.trim().slice(0, 500) || null,
      requestedBy: uid,
    });
  } catch {
    // 동시에 두 번 눌러 부분 유니크 인덱스에 걸린 경우
    return { ok: false, error: "이미 대기 중인 신청이 있어요." };
  }
  await notify(agency.ownerId, {
    type: "affiliation",
    title: `${me.artistName}님이 소속을 신청했어요`,
    body: message.trim().slice(0, 120) || undefined,
    link: "/agency/artists",
  });
  return { ok: true };
}

export async function cancelAffiliationRequest(uid: string): Promise<AffiliationResult> {
  const me = await getMyAffiliation(uid);
  if (!me?.pending) return { ok: false, error: "대기 중인 신청이 없어요." };
  const db = getDb();
  await db
    .update(schema.affiliationRequests)
    .set({ status: "cancelled", decidedBy: uid, decidedAt: new Date() })
    .where(
      and(
        eq(schema.affiliationRequests.id, me.pending.id),
        eq(schema.affiliationRequests.status, "pending")
      )
    );
  return { ok: true };
}

export type AgencyRequestRow = {
  id: string;
  message: string | null;
  createdAt: Date;
  artist: { id: string; name: string; slug: string; imageUrl: string | null; categories: string[] };
  blockers: string[];
};

export async function listAgencyRequests(agencyId: string): Promise<AgencyRequestRow[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.affiliationRequests.id,
      message: schema.affiliationRequests.message,
      createdAt: schema.affiliationRequests.createdAt,
      artistId: schema.artists.id,
      name: schema.artists.name,
      slug: schema.artists.slug,
      imageUrl: schema.artists.imageUrl,
      categories: schema.artists.categories,
    })
    .from(schema.affiliationRequests)
    .innerJoin(schema.artists, eq(schema.affiliationRequests.artistId, schema.artists.id))
    .where(
      and(
        eq(schema.affiliationRequests.agencyId, agencyId),
        eq(schema.affiliationRequests.status, "pending")
      )
    )
    .orderBy(desc(schema.affiliationRequests.createdAt));
  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      message: r.message,
      createdAt: r.createdAt,
      artist: { id: r.artistId, name: r.name, slug: r.slug, imageUrl: r.imageUrl, categories: r.categories },
      blockers: await moveBlockers(r.artistId),
    }))
  );
}

/** 소속사가 신청을 승인·거절 — agencyId 는 세션 소속사(호출부에서 확인) */
export async function decideAffiliation(
  deciderUid: string,
  agencyId: string,
  requestId: string,
  approve: boolean
): Promise<AffiliationResult> {
  const db = getDb();
  const [req] = await db
    .select({
      id: schema.affiliationRequests.id,
      artistId: schema.affiliationRequests.artistId,
      status: schema.affiliationRequests.status,
      artistUserId: schema.artists.userId,
      artistName: schema.artists.name,
      currentAgencyId: schema.artists.agencyId,
      agencyName: schema.agencies.companyName,
    })
    .from(schema.affiliationRequests)
    .innerJoin(schema.artists, eq(schema.affiliationRequests.artistId, schema.artists.id))
    .innerJoin(schema.agencies, eq(schema.affiliationRequests.agencyId, schema.agencies.id))
    .where(
      and(
        eq(schema.affiliationRequests.id, requestId),
        eq(schema.affiliationRequests.agencyId, agencyId)
      )
    )
    .limit(1);
  if (!req) return { ok: false, error: "신청을 찾을 수 없어요." };
  if (req.status !== "pending") return { ok: false, error: "이미 처리된 신청이에요." };

  if (!approve) {
    await db
      .update(schema.affiliationRequests)
      .set({ status: "rejected", decidedBy: deciderUid, decidedAt: new Date() })
      .where(
        and(
          eq(schema.affiliationRequests.id, req.id),
          eq(schema.affiliationRequests.status, "pending")
        )
      );
    await notify(req.artistUserId, {
      type: "affiliation",
      title: `${req.agencyName}에서 소속 신청을 받지 않았어요`,
      link: "/me/agency",
    });
    return { ok: true };
  }

  // 신청 이후 본인이 다른 데로 옮겨졌다면(본인 소속사가 아님) 승인하지 않는다
  const home = req.artistUserId ? await homeAgencyId(req.artistUserId) : null;
  if (!home || req.currentAgencyId !== home)
    return { ok: false, error: "아티스트의 소속 상태가 바뀌어 승인할 수 없어요." };
  // 요금제 아티스트 한도
  const [ag] = await db
    .select({ agencyType: schema.agencies.agencyType })
    .from(schema.agencies)
    .where(eq(schema.agencies.id, agencyId))
    .limit(1);
  const limit = artistLimit(ag?.agencyType ?? "solo");
  if (Number.isFinite(limit)) {
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.artists)
      .where(eq(schema.artists.agencyId, agencyId));
    if (n >= limit) return { ok: false, error: "요금제의 아티스트 한도가 찼어요. 요금제를 올린 뒤 승인해 주세요." };
  }
  const blockers = await moveBlockers(req.artistId);
  if (blockers.length)
    return { ok: false, error: `${blockers.join(", ")}이 끝난 뒤 승인할 수 있어요.` };

  // 한 트랜잭션: 아티스트 이동(대기 신청이 있을 때만) → 신청 승인(이동이 됐을 때만)
  await db.batch([
    db
      .update(schema.artists)
      .set({ agencyId, agencyName: req.agencyName })
      .where(
        and(
          eq(schema.artists.id, req.artistId),
          eq(schema.artists.agencyId, home),
          sql`exists (select 1 from affiliation_requests r where r.id = ${req.id} and r.status = 'pending')`
        )
      ),
    db
      .update(schema.affiliationRequests)
      .set({ status: "approved", decidedBy: deciderUid, decidedAt: new Date() })
      .where(
        and(
          eq(schema.affiliationRequests.id, req.id),
          eq(schema.affiliationRequests.status, "pending"),
          sql`exists (select 1 from artists a where a.id = ${req.artistId} and a.agency_id = ${agencyId})`
        )
      ),
  ]);
  const [after] = await db
    .select({ agencyId: schema.artists.agencyId })
    .from(schema.artists)
    .where(eq(schema.artists.id, req.artistId))
    .limit(1);
  if (after?.agencyId !== agencyId) return { ok: false, error: "처리 중 상태가 바뀌었어요. 새로고침해 주세요." };

  await notify(req.artistUserId, {
    type: "affiliation",
    title: `${req.agencyName} 소속이 되었어요`,
    body: "이제 소속사도 프로필과 일정을 함께 관리할 수 있어요.",
    link: "/me/agency",
  });
  refreshPublicArtists();
  return { ok: true };
}

/** 아티스트가 소속사를 나와 본인 1인 기획사로 돌아간다 */
export async function leaveAgency(uid: string): Promise<AffiliationResult> {
  const me = await getMyAffiliation(uid);
  if (!me) return { ok: false, error: "아티스트 프로필이 없어요." };
  if (me.agency.isOwn) return { ok: false, error: "지금 소속사가 없어요." };
  if (me.blockers.length)
    return { ok: false, error: `${me.blockers.join(", ")}이 끝난 뒤 나올 수 있어요.` };

  const db = getDb();
  let home = await homeAgencyId(uid);
  if (!home) {
    // 예전 데이터 등으로 본인 1인 기획사가 없으면 만든다(artists.agencyId 는 필수)
    const [created] = await db
      .insert(schema.agencies)
      .values({ ownerId: uid, companyName: me.artistName, agencyType: "solo" })
      .returning({ id: schema.agencies.id });
    home = created.id;
  }
  const [homeRow] = await db
    .select({ name: schema.agencies.companyName })
    .from(schema.agencies)
    .where(eq(schema.agencies.id, home))
    .limit(1);
  const [prev] = await db
    .select({ ownerId: schema.agencies.ownerId })
    .from(schema.agencies)
    .where(eq(schema.agencies.id, me.agency.id))
    .limit(1);

  await db
    .update(schema.artists)
    .set({ agencyId: home, agencyName: homeRow?.name ?? null })
    .where(and(eq(schema.artists.id, me.artistId), eq(schema.artists.agencyId, me.agency.id)));

  await notify(prev?.ownerId, {
    type: "affiliation",
    title: `${me.artistName}님이 소속을 나왔어요`,
    link: "/agency/artists",
  });
  refreshPublicArtists();
  return { ok: true };
}
