// 모집 공고(캐스팅) 데이터 레이어 — campaigns.kind = 'casting'.
// 설계: docs/CASTING-PHASE1.md
//
// 광고주 캠페인(data/campaigns.ts)과 테이블은 같이 쓰지만 흐름은 분리한다:
// 광고주 캠페인은 "1명 선정 → 나머지 자동 미선정", 모집 공고는 "역할마다 정원만큼 여러 명 선정".
import { and, asc, desc, eq, gte, ilike, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { todayKST } from "@/lib/date";
import { notify } from "@/lib/data/notify";
import { busyDatesFor } from "@/lib/data/personal-schedules";
import { castingPrivateLocked, readCastingPrivate, type CastingPrivate } from "@/lib/casting-private";
import { dateRangeLabels } from "@/lib/date-range";
import { CASTING_FIELDS, usesCasting } from "@/lib/profile-fields";
import type { ArtistCategory } from "@/lib/types";
import {
  GENRE_LABEL,
  LIMITS,
  isMinorRole,
  matchRole,
  maskContacts,
  type ArtistTraits,
  type CastingInput,
  type Genre,
} from "@/lib/casting-options";

// ── 타입 ─────────────────────────────
export interface CastingRole {
  id: string;
  title: string;
  roleType: string;
  gender: string | null;
  ageMin: number | null;
  ageMax: number | null;
  heightMin: number | null;
  heightMax: number | null;
  headcount: number;
  filled: number;
  fee: number | null;
  feeUnit: string;
  description: string | null;
  isMinor: boolean;
  applicantCount: number;
}

export interface CastingCard {
  id: string;
  title: string;
  posterType: string | null;
  posterName: string | null;
  posterVerified: boolean;
  genre: string | null;
  payType: string | null;
  location: string | null;
  shootDates: string | null;
  deadline: string;
  imageUrl: string | null;
  status: string; // open | closed | awarded | cancelled (마감일 지난 open 은 closed)
  roles: CastingRole[];
  createdAt: string;
  /** 로그인한 사람의 프로필이 맞는 역할 수 — 맞춤 정렬용(비로그인은 0) */
  matchedRoles?: number;
}

export interface CastingDetail extends CastingCard {
  description: string | null;
  ownerUserId: string;
}

export interface CastingFilters {
  genre?: string;
  roleType?: string;
  gender?: string;
  age?: number; // 이 나이가 들어가는 역할이 있는 공고
  region?: string; // location 부분 일치
  paidOnly?: boolean;
}

type CampaignRow = typeof schema.campaigns.$inferSelect;
type RoleRow = typeof schema.campaignRoles.$inferSelect;

function effectiveStatus(status: string, deadline: string): string {
  if (status === "open" && deadline < todayKST()) return "closed";
  return status;
}

function toRole(r: RoleRow, applicantCount = 0): CastingRole {
  return {
    id: r.id,
    title: r.title,
    roleType: r.roleType,
    gender: r.gender,
    ageMin: r.ageMin,
    ageMax: r.ageMax,
    heightMin: r.heightMin,
    heightMax: r.heightMax,
    headcount: r.headcount,
    filled: r.filled,
    fee: r.fee,
    feeUnit: r.feeUnit,
    description: r.description,
    isMinor: isMinorRole(r),
    applicantCount,
  };
}

function toCard(c: CampaignRow, roles: CastingRole[], posterVerified: boolean): CastingCard {
  return {
    id: c.id,
    title: c.title,
    posterType: c.posterType,
    posterName: c.companyName,
    posterVerified,
    genre: c.genre,
    payType: c.payType,
    location: c.location,
    shootDates: c.shootDates,
    deadline: c.deadline,
    imageUrl: c.imageUrl,
    status: effectiveStatus(c.status, c.deadline),
    roles,
    createdAt: c.createdAt.toISOString(),
  };
}

/** 작성자 인증 여부 — 작성자가 소유한 소속사/회사가 인증 완료(verified)인지. */
async function verifiedOwners(userIds: string[]): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const db = getDb();
  const rows = await db
    .select({ ownerId: schema.agencies.ownerId })
    .from(schema.agencies)
    .where(
      and(
        inArray(schema.agencies.ownerId, userIds),
        eq(schema.agencies.verificationStatus, "verified")
      )
    );
  return new Set(rows.map((r) => r.ownerId).filter((x): x is string => !!x));
}

async function rolesFor(campaignIds: string[]): Promise<Map<string, CastingRole[]>> {
  const out = new Map<string, CastingRole[]>();
  if (!campaignIds.length) return out;
  const db = getDb();
  const rows = await db
    .select({
      r: schema.campaignRoles,
      applicantCount: sql<number>`(
        select count(*)::int from ${schema.campaignApplications}
        where ${schema.campaignApplications.roleId} = ${schema.campaignRoles.id}
          and ${schema.campaignApplications.status} <> 'withdrawn'
      )`,
    })
    .from(schema.campaignRoles)
    .where(inArray(schema.campaignRoles.campaignId, campaignIds))
    .orderBy(asc(schema.campaignRoles.sortOrder), asc(schema.campaignRoles.createdAt));
  for (const { r, applicantCount } of rows) {
    const list = out.get(r.campaignId) ?? [];
    list.push(toRole(r, Number(applicantCount)));
    out.set(r.campaignId, list);
  }
  return out;
}

// ── 생성 ─────────────────────────────
export async function createCastingCall(
  ownerUserId: string,
  input: CastingInput
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const db = getDb();

  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.campaigns)
    .where(
      and(
        eq(schema.campaigns.companyUserId, ownerUserId),
        eq(schema.campaigns.kind, "casting"),
        eq(schema.campaigns.status, "open"),
        gte(schema.campaigns.deadline, todayKST())
      )
    );
  if (Number(n) >= LIMITS.maxOpenPerUser)
    return {
      ok: false,
      error: `동시에 모집할 수 있는 공고는 ${LIMITS.maxOpenPerUser}개까지예요. 끝난 공고를 마감해주세요`,
    };

  // neon-http 는 대화형 트랜잭션이 없다 → id 를 미리 만들고 batch(원자적)로 한 번에 넣는다.
  const id = crypto.randomUUID();
  const campaignInsert = db.insert(schema.campaigns).values({
    id,
    companyUserId: ownerUserId,
    companyName: input.posterName,
    title: input.title,
    eventType: GENRE_LABEL[input.genre as Genre] ?? "캐스팅",
    categories: [],
    location: input.location,
    deadline: input.deadline,
    description: input.description,
    imageUrl: input.imageUrl,
    brief: input.minorConsent ? { minorConsent: "confirmed" } : null,
    kind: "casting",
    posterType: input.posterType,
    genre: input.genre,
    payType: input.payType,
    shootDates: input.shootDates,
    isPublic: true,
  });
  const roleInsert = db.insert(schema.campaignRoles).values(
    input.roles.map((r, i) => ({
      campaignId: id,
      title: r.title,
      roleType: r.roleType,
      gender: r.gender,
      ageMin: r.ageMin,
      ageMax: r.ageMax,
      heightMin: r.heightMin,
      heightMax: r.heightMax,
      headcount: r.headcount,
      fee: r.fee,
      feeUnit: r.feeUnit,
      description: r.description,
      sortOrder: i,
    }))
  );
  await db.batch([campaignInsert, roleInsert]);
  return { ok: true, id };
}

// ── 공개 게시판 목록 ───────────────────
export async function listCastingCalls(
  filters: CastingFilters = {},
  viewer?: ArtistTraits | null
): Promise<CastingCard[]> {
  const db = getDb();
  const conds = [
    eq(schema.campaigns.kind, "casting"),
    eq(schema.campaigns.isPublic, true),
    eq(schema.campaigns.status, "open"),
    gte(schema.campaigns.deadline, todayKST()),
  ];
  if (filters.genre) conds.push(eq(schema.campaigns.genre, filters.genre));
  if (filters.paidOnly) conds.push(eq(schema.campaigns.payType, "paid"));
  if (filters.region) conds.push(ilike(schema.campaigns.location, `%${filters.region.replace(/[%_\\]/g, "")}%`));

  const rows = await db
    .select()
    .from(schema.campaigns)
    .where(and(...conds))
    .orderBy(asc(schema.campaigns.deadline))
    .limit(200);

  const roleMap = await rolesFor(rows.map((r) => r.id));
  const verified = await verifiedOwners([...new Set(rows.map((r) => r.companyUserId))]);

  const cards: CastingCard[] = [];
  for (const c of rows) {
    let roles = roleMap.get(c.id) ?? [];
    // 역할 단위 필터 — 조건에 맞는 역할이 하나라도 있어야 공고가 남는다
    const roleOk = (r: CastingRole) =>
      r.filled < r.headcount &&
      (!filters.roleType || r.roleType === filters.roleType) &&
      (!filters.gender || r.gender == null || r.gender === filters.gender) &&
      (filters.age == null ||
        ((r.ageMin == null || filters.age >= r.ageMin) && (r.ageMax == null || filters.age <= r.ageMax)));
    if (filters.roleType || filters.gender || filters.age != null) {
      if (!roles.some(roleOk)) continue;
    }
    if (!roles.some((r) => r.filled < r.headcount)) continue; // 전 역할 정원 마감
    roles = roles.slice();
    const card = toCard(c, roles, verified.has(c.companyUserId));
    if (viewer) card.matchedRoles = roles.filter((r) => r.filled < r.headcount && matchRole(r, viewer).match).length;
    cards.push(card);
  }
  // 로그인 프로필이 있으면 맞는 역할이 있는 공고를 위로(마감 임박순은 그룹 안에서 유지 — 안정 정렬)
  if (viewer) cards.sort((a, b) => Number((b.matchedRoles ?? 0) > 0) - Number((a.matchedRoles ?? 0) > 0));
  return cards;
}

// ── 상세 (공개) ────────────────────────
export async function getCastingCall(id: string): Promise<CastingDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = getDb();
  const [c] = await db
    .select()
    .from(schema.campaigns)
    .where(and(eq(schema.campaigns.id, id), eq(schema.campaigns.kind, "casting")))
    .limit(1);
  if (!c || c.status === "cancelled") return null;
  const roles = (await rolesFor([c.id])).get(c.id) ?? [];
  const verified = await verifiedOwners([c.companyUserId]);
  return {
    ...toCard(c, roles, verified.has(c.companyUserId)),
    description: c.description,
    ownerUserId: c.companyUserId,
  };
}

/** 사이트맵용 — 모집 중인 공개 공고 id·수정 시각 */
export async function listOpenCastingIds(): Promise<{ id: string; createdAt: Date }[]> {
  const db = getDb();
  return db
    .select({ id: schema.campaigns.id, createdAt: schema.campaigns.createdAt })
    .from(schema.campaigns)
    .where(
      and(
        eq(schema.campaigns.kind, "casting"),
        eq(schema.campaigns.isPublic, true),
        eq(schema.campaigns.status, "open"),
        gte(schema.campaigns.deadline, todayKST())
      )
    );
}

// ── 지원 ──────────────────────────────
export async function applyToRole(input: {
  campaignId: string;
  roleId: string;
  artistId: string;
  agencyId: string | null;
  applicantUserId: string;
  pitch: string | null;
  guardianConsent: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = getDb();
  const [row] = await db
    .select({ c: schema.campaigns, r: schema.campaignRoles })
    .from(schema.campaignRoles)
    .innerJoin(schema.campaigns, eq(schema.campaignRoles.campaignId, schema.campaigns.id))
    .where(and(eq(schema.campaignRoles.id, input.roleId), eq(schema.campaigns.id, input.campaignId)))
    .limit(1);
  if (!row || row.c.kind !== "casting") return { ok: false, error: "공고를 찾을 수 없어요" };
  const { c, r } = row;
  if (c.status !== "open" || c.deadline < todayKST()) return { ok: false, error: "이미 마감된 공고예요" };
  if (r.filled >= r.headcount) return { ok: false, error: "이 역할은 모집이 끝났어요" };
  if (c.companyUserId === input.applicantUserId) return { ok: false, error: "내가 올린 공고에는 지원할 수 없어요" };
  if (isMinorRole(r) && !input.guardianConsent)
    return { ok: false, error: "미성년자 역할은 보호자 동의를 확인해야 지원할 수 있어요" };

  try {
    await db.insert(schema.campaignApplications).values({
      campaignId: c.id,
      roleId: r.id,
      artistId: input.artistId,
      agencyId: input.agencyId,
      applicantUserId: input.applicantUserId,
      pitch: input.pitch ? maskContacts(input.pitch.slice(0, LIMITS.pitchMax)) : null,
      // 보호자 동의 기록 — 전용 컬럼이 생기기 전까지 제안 조건 칸에 남긴다
      proposedIncludes: isMinorRole(r) ? "보호자 동의 확인" : null,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("23505") || msg.includes("duplicate key"))
      return { ok: false, error: "이미 이 역할에 지원했어요" };
    console.error("[applyToRole]", e);
    return { ok: false, error: "지원에 실패했어요. 잠시 후 다시 시도해주세요." };
  }

  const [artist] = await db
    .select({ name: schema.artists.name })
    .from(schema.artists)
    .where(eq(schema.artists.id, input.artistId))
    .limit(1);
  await notify(c.companyUserId, {
    type: "casting_application",
    title: "새 지원자가 있어요",
    body: `${artist?.name ?? "지원자"} · ${c.title} — ${r.title}`,
    link: `/casting/${c.id}/manage`,
  });
  return { ok: true };
}

// ── 작성자: 지원자 관리 ─────────────────
export interface CastingApplicant {
  id: string;
  roleId: string | null;
  artistId: string;
  artistName: string;
  artistSlug: string | null;
  artistImage: string | null;
  agencyName: string | null;
  gender: string | null;
  birthYear: number | null;
  heightCm: number | null;
  recentWork: string[];
  pitch: string | null;
  status: string;
  matched: boolean;
  createdAt: string;
  /** 가능한 배역·외모·사투리 (공개 정보) */
  castingTags: string[];
  /** 사이즈·현재 모습 사진 — 이 공고에 지원한 사람만, 철회·미성년이면 null */
  casting: CastingPrivate | null;
  /** 안 되는 날(제목 없이 날짜만). 확인하지 못했으면 null */
  busyDays: string[] | null;
}

export async function getCastingForOwner(
  id: string,
  ownerUserId: string
): Promise<{ casting: CastingDetail; applicants: CastingApplicant[] } | null> {
  const casting = await getCastingCall(id);
  if (!casting || casting.ownerUserId !== ownerUserId) return null;
  const db = getDb();
  const rows = await db
    .select({
      a: schema.campaignApplications,
      name: schema.artists.name,
      slug: schema.artists.slug,
      image: schema.artists.imageUrl,
      agencyName: schema.artists.agencyName,
      gender: schema.artists.gender,
      birthYear: schema.artists.birthYear,
      heightCm: schema.artists.heightCm,
      recentWork: schema.artists.recentWork,
      categories: schema.artists.categories,
      extras: schema.artists.profileExtras,
    })
    .from(schema.campaignApplications)
    .leftJoin(schema.artists, eq(schema.campaignApplications.artistId, schema.artists.id))
    .where(eq(schema.campaignApplications.campaignId, id))
    .orderBy(desc(schema.campaignApplications.createdAt));
  const roleById = new Map(casting.roles.map((r) => [r.id, r]));
  const active = rows.filter((r) => r.a.status !== "withdrawn").map((r) => r.a.artistId);
  const busy = await busyDatesFor(active).catch((e) => {
    console.error("[casting] 안 되는 날 조회 실패", e);
    return null;
  });
  const applicants = rows.map(({ a, ...j }) => {
    const withdrawn = a.status === "withdrawn";
    const spec = (j.extras?.spec ?? {}) as Record<string, unknown>;
    const role = a.roleId ? roleById.get(a.roleId) : undefined;
    return {
      id: a.id,
      roleId: a.roleId,
      artistId: a.artistId,
      artistName: j.name ?? "지원자",
      artistSlug: j.slug ?? null,
      artistImage: j.image ?? null,
      agencyName: j.agencyName ?? null,
      gender: j.gender ?? null,
      birthYear: j.birthYear ?? null,
      heightCm: j.heightCm ?? null,
      recentWork: ((j.recentWork as string[]) ?? []).slice(0, 3),
      pitch: a.pitch,
      status: a.status,
      matched: role
        ? matchRole(role, { gender: j.gender ?? null, birthYear: j.birthYear ?? null, heightCm: j.heightCm ?? null }).match
        : false,
      castingTags: usesCasting((j.categories ?? []) as ArtistCategory[])
        ? CASTING_FIELDS.flatMap((f) => {
            const v = spec[f.key];
            return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
          })
        : [],
      casting: withdrawn || castingPrivateLocked(j) ? null : readCastingPrivate(j.extras),
      busyDays:
        withdrawn || !busy ? null : dateRangeLabels(busy.get(a.artistId) ?? []),
      createdAt: a.createdAt.toISOString(),
    };
  });
  return { casting, applicants };
}

export type DecisionStatus = "applied" | "shortlisted" | "selected" | "rejected";

/**
 * 지원 상태 변경(작성자 전용). 선정은 역할 정원 안에서만 — filled 를 조건부로 올려서
 * 동시에 두 명을 눌러도 정원을 넘지 않는다. 선정 → 다른 상태로 되돌리면 자리를 반납한다.
 */
export async function decideApplication(
  campaignId: string,
  applicationId: string,
  ownerUserId: string,
  next: DecisionStatus
): Promise<{ ok: true; requestId?: string } | { ok: false; error: string }> {
  const db = getDb();
  const [row] = await db
    .select({ a: schema.campaignApplications, c: schema.campaigns })
    .from(schema.campaignApplications)
    .innerJoin(schema.campaigns, eq(schema.campaignApplications.campaignId, schema.campaigns.id))
    .where(and(eq(schema.campaignApplications.id, applicationId), eq(schema.campaigns.id, campaignId)))
    .limit(1);
  if (!row || row.c.kind !== "casting" || row.c.companyUserId !== ownerUserId)
    return { ok: false, error: "권한이 없어요" };
  const { a, c } = row;
  if (!a.roleId) return { ok: false, error: "역할 정보가 없는 지원이에요" };
  if (a.status === "withdrawn") return { ok: false, error: "지원자가 철회한 지원이에요" };
  if (a.status === next) return { ok: true };

  const wasSelected = a.status === "selected";

  if (next === "selected") {
    // 1) 자리 선점 — 정원 안일 때만 +1 (단일 statement 라 동시 클릭에도 안전)
    const claimed = await db
      .update(schema.campaignRoles)
      .set({ filled: sql`${schema.campaignRoles.filled} + 1` })
      .where(
        and(
          eq(schema.campaignRoles.id, a.roleId),
          sql`${schema.campaignRoles.filled} < ${schema.campaignRoles.headcount}`
        )
      )
      .returning({ id: schema.campaignRoles.id });
    if (!claimed.length) return { ok: false, error: "이 역할은 정원이 다 찼어요" };
    // 2) 상태 전환 — 이전 상태가 그대로일 때만(다른 탭에서 먼저 바꿨으면 자리 반납)
    const moved = await db
      .update(schema.campaignApplications)
      .set({ status: "selected" })
      .where(and(eq(schema.campaignApplications.id, a.id), eq(schema.campaignApplications.status, a.status)))
      .returning({ id: schema.campaignApplications.id });
    if (!moved.length) {
      await releaseSeat(a.roleId);
      return { ok: false, error: "상태가 이미 바뀌었어요. 새로고침해주세요" };
    }

    // 3) 협의 스레드 — 기존 요청함/인박스 흐름 재사용(선정 1건당 1회)
    let requestId = a.requestId ?? undefined;
    if (!requestId) {
      const [role] = await db
        .select({ title: schema.campaignRoles.title, fee: schema.campaignRoles.fee })
        .from(schema.campaignRoles)
        .where(eq(schema.campaignRoles.id, a.roleId))
        .limit(1);
      const [req] = await db
        .insert(schema.bookingRequests)
        .values({
          companyUserId: ownerUserId,
          artistId: a.artistId,
          companyName: c.companyName,
          eventType: `${c.eventType} · ${role?.title ?? "캐스팅"}`,
          budget: role?.fee ?? 0,
          location: c.location,
          message: a.pitch,
          source: "casting",
          status: "reviewing",
        })
        .returning({ id: schema.bookingRequests.id });
      requestId = req.id;
      await db
        .update(schema.campaignApplications)
        .set({ requestId })
        .where(eq(schema.campaignApplications.id, a.id));
    }
    await notify(a.applicantUserId, {
      type: "casting_selected",
      title: "축하해요, 캐스팅됐어요!",
      body: `${c.title} · 메시지로 일정을 맞춰보세요`,
      link: `/requests/${requestId}`,
    });
    await syncCampaignFilled(c.id);
    return { ok: true, requestId };
  }

  // 선정 외 상태로 — 이전 상태가 그대로일 때만 바꾼다
  const moved = await db
    .update(schema.campaignApplications)
    .set({ status: next })
    .where(and(eq(schema.campaignApplications.id, a.id), eq(schema.campaignApplications.status, a.status)))
    .returning({ id: schema.campaignApplications.id });
  if (!moved.length) return { ok: false, error: "상태가 이미 바뀌었어요. 새로고침해주세요" };
  if (wasSelected) {
    await releaseSeat(a.roleId);
    await syncCampaignFilled(c.id);
  }
  if (next === "rejected")
    await notify(a.applicantUserId, {
      type: "casting_rejected",
      title: "이번엔 함께하지 못하게 됐어요",
      body: `${c.title} · 다른 공고도 확인해보세요`,
      link: `/casting`,
    });
  return { ok: true };
}

async function releaseSeat(roleId: string) {
  const db = getDb();
  await db
    .update(schema.campaignRoles)
    .set({ filled: sql`greatest(${schema.campaignRoles.filled} - 1, 0)` })
    .where(eq(schema.campaignRoles.id, roleId));
}

/** 모든 역할이 정원을 채우면 공고를 awarded 로, 자리가 다시 나면 open 으로 되돌린다. */
async function syncCampaignFilled(campaignId: string) {
  const db = getDb();
  const roles = await db
    .select({ filled: schema.campaignRoles.filled, headcount: schema.campaignRoles.headcount })
    .from(schema.campaignRoles)
    .where(eq(schema.campaignRoles.campaignId, campaignId));
  const full = roles.length > 0 && roles.every((r) => r.filled >= r.headcount);
  await db
    .update(schema.campaigns)
    .set({ status: full ? "awarded" : "open" })
    .where(
      and(
        eq(schema.campaigns.id, campaignId),
        inArray(schema.campaigns.status, full ? ["open"] : ["awarded"])
      )
    );
}

// ── 작성자: 마감·취소 ───────────────────
export async function setCastingStatus(
  id: string,
  ownerUserId: string,
  status: "closed" | "cancelled"
): Promise<boolean> {
  const db = getDb();
  const res = await db
    .update(schema.campaigns)
    .set({ status })
    .where(
      and(
        eq(schema.campaigns.id, id),
        eq(schema.campaigns.kind, "casting"),
        eq(schema.campaigns.companyUserId, ownerUserId),
        inArray(schema.campaigns.status, ["open", "awarded"])
      )
    )
    .returning({ id: schema.campaigns.id });
  return res.length > 0;
}

// ── 지원자: 내가 지원할 수 있는 프로필 ─────
/** 로그인 사용자가 지원에 쓸 수 있는 아티스트 — 본인 계정에 연결된 프로필 + 내 소속사 소속. */
export async function getApplicableArtists(
  userId: string
): Promise<{ id: string; name: string; agencyId: string | null; traits: ArtistTraits }[]> {
  const db = getDb();
  const [agency] = await db
    .select({ id: schema.agencies.id })
    .from(schema.agencies)
    .where(eq(schema.agencies.ownerId, userId))
    .limit(1);
  const cols = {
    id: schema.artists.id,
    name: schema.artists.name,
    agencyId: schema.artists.agencyId,
    gender: schema.artists.gender,
    birthYear: schema.artists.birthYear,
    heightCm: schema.artists.heightCm,
  };
  const own = await db.select(cols).from(schema.artists).where(eq(schema.artists.userId, userId));
  const roster = agency
    ? await db.select(cols).from(schema.artists).where(eq(schema.artists.agencyId, agency.id))
    : [];
  const seen = new Set<string>();
  return [...own, ...roster]
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .map((a) => ({
      id: a.id,
      name: a.name,
      agencyId: a.agencyId,
      traits: { gender: a.gender, birthYear: a.birthYear, heightCm: a.heightCm },
    }));
}

/** 이 공고에서 내가(내 프로필들로) 이미 지원한 역할 id — 상세 화면 "지원 완료" 표시용 */
export async function getMyAppliedRoleIds(campaignId: string, userId: string): Promise<Set<string>> {
  const db = getDb();
  const rows = await db
    .select({ roleId: schema.campaignApplications.roleId })
    .from(schema.campaignApplications)
    .where(
      and(
        eq(schema.campaignApplications.campaignId, campaignId),
        eq(schema.campaignApplications.applicantUserId, userId),
        sql`${schema.campaignApplications.status} <> 'withdrawn'`
      )
    );
  return new Set(rows.map((r) => r.roleId).filter((x): x is string => !!x));
}

/** 내가 올린 모집 공고(취소 제외) — 게시판 상단 "내가 올린 공고"용. 새 지원(applied) 수 포함. */
export async function listMyCastings(
  ownerUserId: string
): Promise<{ id: string; title: string; status: string; deadline: string; newCount: number; total: number }[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.campaigns.id,
      title: schema.campaigns.title,
      status: schema.campaigns.status,
      deadline: schema.campaigns.deadline,
      newCount: sql<number>`(
        select count(*)::int from ${schema.campaignApplications}
        where ${schema.campaignApplications.campaignId} = ${schema.campaigns.id}
          and ${schema.campaignApplications.status} = 'applied'
      )`,
      total: sql<number>`(
        select count(*)::int from ${schema.campaignApplications}
        where ${schema.campaignApplications.campaignId} = ${schema.campaigns.id}
          and ${schema.campaignApplications.status} <> 'withdrawn'
      )`,
    })
    .from(schema.campaigns)
    .where(
      and(
        eq(schema.campaigns.companyUserId, ownerUserId),
        eq(schema.campaigns.kind, "casting"),
        sql`${schema.campaigns.status} <> 'cancelled'`
      )
    )
    .orderBy(desc(schema.campaigns.createdAt))
    .limit(20);
  return rows.map((r) => ({
    ...r,
    status: effectiveStatus(r.status, r.deadline),
    newCount: Number(r.newCount),
    total: Number(r.total),
  }));
}
