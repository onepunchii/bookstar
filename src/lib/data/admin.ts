// 관리자 대시보드 데이터 — 전체 가입자·유입·섭외 현황 집계.
//
// 권한 두 단계:
// - 슈퍼관리자: users.role='admin' (env ADMIN_KAKAO_IDS 로만 정해진다 — upsert-user.ts)
// - 관리자: users.is_admin=true — 슈퍼관리자가 가입자 화면에서 부여·회수
// 로그인 토큰(JWT)에 박힌 role 이 아니라 매 요청 DB 를 본다 → 부여·회수가 즉시 반영된다.
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getSessionUser, type SessionUser } from "@/lib/data/session";

export type AdminUser = SessionUser & { isSuper: boolean };

/** 이 유저가 관리자(슈퍼 포함)인지 DB 기준으로. 조회 실패는 권한 없음(fail-closed). */
export async function adminAccessFor(
  userId: string
): Promise<{ isAdmin: boolean; isSuper: boolean }> {
  try {
    const db = getDb();
    const [u] = await db
      .select({ role: schema.users.role, isAdmin: schema.users.isAdmin })
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .limit(1);
    if (!u) return { isAdmin: false, isSuper: false };
    const isSuper = u.role === "admin";
    return { isAdmin: isSuper || u.isAdmin, isSuper };
  } catch {
    return { isAdmin: false, isSuper: false };
  }
}

// 관리자 여부 가드 — 각 관리자 페이지·API 상단에서 호출.
export async function requireAdmin(): Promise<AdminUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const a = await adminAccessFor(user.id);
  return a.isAdmin ? { ...user, isSuper: a.isSuper } : null;
}

// 슈퍼관리자 전용 가드 — 관리자 권한 부여·회수.
export async function requireSuperAdmin(): Promise<AdminUser | null> {
  const admin = await requireAdmin();
  return admin?.isSuper ? admin : null;
}

/**
 * 관리자 권한 부여·회수. 슈퍼관리자(role=admin)는 대상이 될 수 없고, 자기 자신도 바꿀 수 없다.
 * 호출 전에 requireSuperAdmin 으로 권한을 확인할 것.
 */
export async function setUserAdmin(
  targetUserId: string,
  grant: boolean,
  byUserId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (targetUserId === byUserId) return { ok: false, error: "내 권한은 바꿀 수 없어요" };
  const db = getDb();
  const res = await db
    .update(schema.users)
    .set(
      grant
        ? { isAdmin: true, adminGrantedBy: byUserId, adminGrantedAt: new Date() }
        : { isAdmin: false, adminGrantedBy: null, adminGrantedAt: null }
    )
    .where(and(eq(schema.users.id, targetUserId), ne(schema.users.role, "admin")))
    .returning({ id: schema.users.id });
  if (!res.length) return { ok: false, error: "바꿀 수 없는 계정이에요" };
  return { ok: true };
}

export interface AdminOverview {
  totals: {
    users: number;
    advertisers: number; // company
    agencies: number; // 소속사 유저
    artists: number; // 크리에이터 유저(role=artist)
    admins: number;
    kakaoUsers: number; // 실제 카카오 로그인 유입
    seedUsers: number; // kakao_id 없는 시드
  };
  entities: {
    agencies: number; // agencies 테이블
    artists: number; // artists 테이블
    bookingRequests: number;
    outreachContacts: number;
    pendingReplies: number;
  };
  recentUsers: {
    id: string;
    name: string;
    role: string;
    accountType: string | null;
    company: string | null;
    source: "kakao" | "seed";
    createdAt: string;
  }[];
  recentBookings: {
    id: string;
    companyName: string | null;
    status: string;
    createdAt: string;
  }[];
}

const countOf = (v: unknown) => Number((v as { c: number }[] | undefined)?.[0]?.c ?? 0);

export async function getAdminOverview(): Promise<AdminOverview> {
  const db = getDb();

  const [
    byRole,
    kakaoCount,
    agenciesCount,
    artistsCount,
    bookingsCount,
    outreachCount,
    pendingCount,
    recentUsers,
    recentBookings,
  ] = await Promise.all([
    db
      .select({
        role: schema.users.role,
        c: sql<number>`count(*)::int`,
      })
      .from(schema.users)
      .groupBy(schema.users.role),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(schema.users)
      .where(sql`${schema.users.kakaoId} is not null`),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.agencies),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.artists),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.bookingRequests),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.outreachContacts),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(schema.outreachReplies)
      .where(sql`${schema.outreachReplies.status} = 'pending'`),
    db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        role: schema.users.role,
        accountType: schema.users.accountType,
        company: schema.users.company,
        kakaoId: schema.users.kakaoId,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .orderBy(desc(schema.users.createdAt))
      .limit(50),
    db
      .select({
        id: schema.bookingRequests.id,
        companyName: schema.bookingRequests.companyName,
        status: schema.bookingRequests.status,
        createdAt: schema.bookingRequests.createdAt,
      })
      .from(schema.bookingRequests)
      .orderBy(desc(schema.bookingRequests.createdAt))
      .limit(20),
  ]);

  const roleMap: Record<string, number> = {};
  for (const r of byRole) roleMap[r.role] = Number(r.c);
  const totalUsers = Object.values(roleMap).reduce((a, b) => a + b, 0);
  const kakaoUsers = countOf(kakaoCount);

  return {
    totals: {
      users: totalUsers,
      advertisers: roleMap.company ?? 0,
      agencies: roleMap.agency ?? 0,
      artists: roleMap.artist ?? 0,
      admins: roleMap.admin ?? 0,
      kakaoUsers,
      seedUsers: totalUsers - kakaoUsers,
    },
    entities: {
      agencies: countOf(agenciesCount),
      artists: countOf(artistsCount),
      bookingRequests: countOf(bookingsCount),
      outreachContacts: countOf(outreachCount),
      pendingReplies: countOf(pendingCount),
    },
    recentUsers: recentUsers.map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      accountType: u.accountType,
      company: u.company,
      source: u.kakaoId ? "kakao" : "seed",
      createdAt: u.createdAt.toISOString(),
    })),
    recentBookings: recentBookings.map((b) => ({
      id: b.id,
      companyName: b.companyName,
      status: b.status,
      createdAt: b.createdAt.toISOString(),
    })),
  };
}

// ── 가입자 상세 ─────────────────────────────
export interface AdminUserRow {
  id: string;
  name: string;
  role: string;
  accountType: string | null;
  company: string | null;
  phone: string | null;
  email: string | null;
  kakaoId: string | null;
  isAdmin: boolean; // 부여된 관리자(슈퍼관리자는 role=admin 으로 구분)
  adminGrantedAt: string | null;
  createdAt: string;
}

export async function getAdminUsers(): Promise<AdminUserRow[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.users)
    .orderBy(desc(schema.users.createdAt));
  return rows.map((u) => ({
    id: u.id,
    name: u.name,
    role: u.role,
    accountType: u.accountType,
    company: u.company,
    phone: u.phone,
    email: u.email,
    kakaoId: u.kakaoId,
    isAdmin: u.isAdmin,
    adminGrantedAt: u.adminGrantedAt ? u.adminGrantedAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  }));
}

// ── 소속사 상세 (아티스트 수 포함) ───────────
export interface AdminAgencyRow {
  id: string;
  companyName: string;
  agencyType: string;
  plan: string;
  manager: string | null;
  phone: string | null;
  email: string | null;
  verified: boolean;
  verificationStatus: string;
  businessDocUrl: string | null;
  businessNumber: string | null;
  businessType: string | null;
  artistCount: number;
  createdAt: string;
}

export async function getAdminAgencies(): Promise<AdminAgencyRow[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.agencies.id,
      companyName: schema.agencies.companyName,
      agencyType: schema.agencies.agencyType,
      plan: schema.agencies.plan,
      manager: schema.agencies.manager,
      phone: schema.agencies.phone,
      email: schema.agencies.email,
      verified: schema.agencies.verified,
      verificationStatus: schema.agencies.verificationStatus,
      businessDocUrl: schema.agencies.businessDocUrl,
      businessNumber: schema.agencies.businessNumber,
      businessType: schema.agencies.businessType,
      createdAt: schema.agencies.createdAt,
      artistCount: sql<number>`(
        select count(*)::int from ${schema.artists}
        where ${schema.artists.agencyId} = ${schema.agencies.id}
      )`,
    })
    .from(schema.agencies)
    // 심사 대기 먼저
    .orderBy(
      sql`case when ${schema.agencies.verificationStatus} = 'pending' then 0 else 1 end`,
      desc(schema.agencies.createdAt)
    );
  return rows.map((a) => ({
    id: a.id,
    companyName: a.companyName,
    agencyType: a.agencyType,
    plan: a.plan,
    manager: a.manager,
    phone: a.phone,
    email: a.email,
    verified: a.verified,
    verificationStatus: a.verificationStatus,
    businessDocUrl: a.businessDocUrl,
    businessNumber: a.businessNumber,
    businessType: a.businessType,
    artistCount: Number(a.artistCount),
    createdAt: a.createdAt.toISOString(),
  }));
}

// ── 아티스트 상세 ────────────────────────────
export interface AdminArtistRow {
  id: string;
  name: string;
  groupName: string | null;
  agencyName: string | null;
  categories: string[];
  followers: number | null;
  status: string;
  verified: boolean;
  slug: string | null;
  createdAt: string;
}

export async function getAdminArtists(): Promise<AdminArtistRow[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.artists.id,
      name: schema.artists.name,
      groupName: schema.artists.groupName,
      agencyName: schema.artists.agencyName,
      categories: schema.artists.categories,
      followers: schema.artists.followers,
      status: schema.artists.status,
      verified: schema.artists.verified,
      slug: schema.artists.slug,
      createdAt: schema.artists.createdAt,
    })
    .from(schema.artists)
    .orderBy(desc(schema.artists.createdAt));
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    groupName: a.groupName,
    agencyName: a.agencyName,
    categories: (a.categories as string[]) ?? [],
    followers: a.followers,
    status: a.status,
    verified: a.verified,
    slug: a.slug,
    createdAt: a.createdAt.toISOString(),
  }));
}

// ── 건의함 ───────────────────────────────
export interface AdminFeedbackRow {
  id: string;
  role: string;
  category: string;
  body: string;
  contact: string | null;
  userName: string | null;
  status: string;
  createdAt: string;
}

export async function getAdminFeedback(): Promise<AdminFeedbackRow[]> {
  const db = getDb();
  const rows = await db
    .select({
      f: schema.feedbacks,
      userName: schema.users.name,
    })
    .from(schema.feedbacks)
    .leftJoin(schema.users, eq(schema.feedbacks.userId, schema.users.id))
    .orderBy(
      sql`case when ${schema.feedbacks.status} = 'new' then 0 else 1 end`,
      desc(schema.feedbacks.createdAt)
    );
  return rows.map(({ f, userName }) => ({
    id: f.id,
    role: f.role,
    category: f.category,
    body: f.body,
    contact: f.contact,
    userName: userName ?? null,
    status: f.status,
    createdAt: f.createdAt.toISOString(),
  }));
}

// ── 섭외 요청 상세 (아티스트명 조인) ─────────
export interface AdminBookingRow {
  id: string;
  companyName: string | null;
  artistName: string | null;
  eventType: string | null;
  budget: number | null;
  location: string | null;
  eventDate: string | null;
  status: string;
  source: string | null;
  createdAt: string;
}

export async function getAdminBookings(): Promise<AdminBookingRow[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.bookingRequests.id,
      companyName: schema.bookingRequests.companyName,
      artistName: schema.artists.name,
      eventType: schema.bookingRequests.eventType,
      budget: schema.bookingRequests.budget,
      location: schema.bookingRequests.location,
      eventDate: schema.bookingRequests.eventDate,
      status: schema.bookingRequests.status,
      source: schema.bookingRequests.source,
      createdAt: schema.bookingRequests.createdAt,
    })
    .from(schema.bookingRequests)
    .leftJoin(
      schema.artists,
      eq(schema.bookingRequests.artistId, schema.artists.id)
    )
    .orderBy(desc(schema.bookingRequests.createdAt));
  return rows.map((b) => ({
    id: b.id,
    companyName: b.companyName,
    artistName: b.artistName,
    eventType: b.eventType,
    budget: b.budget,
    location: b.location,
    eventDate: b.eventDate,
    status: b.status,
    source: b.source,
    createdAt: b.createdAt.toISOString(),
  }));
}

// ---------- 에러 수집 ----------
export interface AdminErrorRow {
  id: string;
  fingerprint: string;
  source: string; // server | client
  message: string;
  stack: string | null;
  digest: string | null;
  url: string | null;
  method: string | null;
  userName: string | null;
  userAgent: string | null;
  status: string; // open | resolved | ignored
  count: number;
  firstSeen: string;
  lastSeen: string;
}

// 미해결 우선 → 최근 발생 순. 오래된 해결·무시 건은 뒤로 밀린다.
export async function getAdminErrors(): Promise<AdminErrorRow[]> {
  const db = getDb();
  const rows = await db
    .select({ e: schema.errorLogs, userName: schema.users.name })
    .from(schema.errorLogs)
    .leftJoin(schema.users, eq(schema.errorLogs.userId, schema.users.id))
    .orderBy(
      sql`case when ${schema.errorLogs.status} = 'open' then 0 when ${schema.errorLogs.status} = 'resolved' then 1 else 2 end`,
      desc(schema.errorLogs.lastSeen)
    )
    .limit(200);
  return rows.map(({ e, userName }) => ({
    id: e.id,
    fingerprint: e.fingerprint,
    source: e.source,
    message: e.message,
    stack: e.stack,
    digest: e.digest,
    url: e.url,
    method: e.method,
    userName: userName ?? null,
    userAgent: e.userAgent,
    status: e.status,
    count: e.count,
    firstSeen: e.firstSeen.toISOString(),
    lastSeen: e.lastSeen.toISOString(),
  }));
}
