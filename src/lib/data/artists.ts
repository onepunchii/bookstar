/**
 * 공개 아티스트 읽기 레이어 — Neon(Drizzle)에서 읽어 UI가 쓰는 `Artist` 모양으로 변환.
 *
 * 소속사가 아티스트를 등록하면(= artists 행 추가) 이 레이어를 읽는 사이트맵·
 * 공개 프로필·브라우즈가 자동으로 반영한다. DATABASE_URL이 없거나 쿼리가
 * 실패하면 목데이터로 폴백해 로컬/빌드가 깨지지 않게 한다.
 */
import { revalidateTag, unstable_cache } from "next/cache";
import { and, asc, eq, gte, ne, sql as sqlRaw } from "drizzle-orm";
import { todayKST } from "@/lib/date";
import { eachDate } from "@/lib/date-range";
import { getDb, schema } from "@/lib/db";
import {
  ARTISTS as MOCK_ARTISTS,
  SCHEDULES as MOCK_SCHEDULES,
} from "@/lib/mock-data";
import type { Artist, ArtistCategory, ScheduleDay } from "@/lib/types";

/**
 * 공개 목록은 저장해 두고 다시 쓴다 — 로봇이 /artists 필터 조합을 하루 3만 번 넘게 열어
 * 그때마다 DB를 깨웠고, Neon이 24시간 켜져 있었다(2026-12-27).
 * 아티스트·일정을 바꾸는 곳은 반드시 refreshPublicArtists()를 부른다. 빠뜨려도 한 시간 뒤엔 맞는다.
 */
const PUBLIC_ARTISTS_TAG = "public-artists";
const PUBLIC_TTL = 3600;

export function refreshPublicArtists() {
  try {
    revalidateTag(PUBLIC_ARTISTS_TAG, { expire: 0 });
  } catch {
    /* 저장은 이미 끝났다 — 목록 갱신 실패가 저장을 실패로 만들면 안 된다 */
  }
}

type ArtistRow = typeof schema.artists.$inferSelect;

/** 담당자 전용 캐스팅 정보는 기본으로 떼어낸다 — 공개 화면 데이터에 실리면 안 된다 */
function publicExtras(extras: ArtistRow["profileExtras"]) {
  if (!extras || !("castingPrivate" in extras)) return extras ?? undefined;
  const rest = { ...extras };
  delete rest.castingPrivate;
  return rest;
}

function rowToArtist(row: ArtistRow): Artist {
  const categories = (row.categories as ArtistCategory[]) ?? [];
  return {
    id: row.id,
    slug: row.slug,
    previousSlugs: row.previousSlugs ?? undefined,
    name: row.name,
    nameLocalized: (row.nameLocalized as Record<string, string> | null) ?? null,
    groupName: row.groupName ?? undefined,
    // 프로필 확장 필드 — null은 undefined로 정규화(화면에서 "값 없으면 행 숨김" 판정 단순화)
    bio: row.profile ?? undefined,
    birthYear: row.birthYear ?? undefined,
    careerStartYear: row.careerStartYear ?? undefined,
    activeRegions: row.activeRegions ?? undefined,
    heightCm: row.heightCm ?? undefined,
    weightKg: row.weightKg ?? undefined,
    skills: row.skills ?? undefined,
    credits: row.credits ?? undefined,
    videos: row.videos ?? undefined,
    links: row.links ?? undefined,
    languages: row.languages ?? undefined,
    channels: row.channels ?? undefined,
    acceptedEventTypes: row.acceptedEventTypes ?? undefined,
    minLeadDays: row.minLeadDays ?? undefined,
    fieldVisibility:
      (row.fieldVisibility as Artist["fieldVisibility"]) ?? undefined,
    profileExtras: publicExtras(row.profileExtras),
    agencyName: row.agencyName ?? "",
    category: categories[0] ?? "idol",
    categories,
    // null을 'group'으로 폴백하면 미입력 솔로 아티스트가 전부 그룹으로 취급돼
    // 공개 프로필 JSON-LD가 Person 대신 PerformingGroup으로 발행된다. 미입력은 미입력으로.
    gender: (row.gender as Artist["gender"]) ?? undefined,
    tagline: row.tagline ?? "",
    imageUrl: row.imageUrl ?? undefined,
    galleryUrls: (row.galleryUrls as string[]) ?? [],
    followers: row.followers,
    responseRate: row.responseRate,
    responseHours: row.responseHours,
    budgetRange: [row.budgetMin ?? 0, row.budgetMax ?? 0],
    tags: (row.tags as string[]) ?? [],
    verified: row.verified,
    recentWork: (row.recentWork as string[]) ?? [],
    quotePreset: row.presetFee
      ? {
          baseFee: row.presetFee,
          includes: row.presetIncludes ?? "",
          note: row.presetNote ?? undefined,
        }
      : undefined,
    defaultAgencyRate: row.defaultAgencyRateBp / 10000,
    instagram: row.instagram ?? undefined,
    youtube: row.youtube ?? undefined,
  };
}

/** 편집 화면용 — 떼어낸 값까지 그대로 */
const withPrivate = (row: ArtistRow): Artist => ({
  ...rowToArtist(row),
  profileExtras: row.profileExtras ?? undefined,
});

/**
 * 소속사 콘솔용 아티스트.
 * agencyId 주면 그 소속사 것만(=가입한 실 소속사), 없으면 전체(=데모/테스터).
 */
export async function getAgencyArtists(agencyId?: string): Promise<Artist[]> {
  try {
    const db = getDb();
    const rows = agencyId
      ? await db
          .select()
          .from(schema.artists)
          .where(eq(schema.artists.agencyId, agencyId))
          .orderBy(asc(schema.artists.createdAt))
      : await db
          .select()
          .from(schema.artists)
          .orderBy(asc(schema.artists.createdAt));
    // 실 소속사(가입)면 빈 목록도 그대로 반환
    if (agencyId) return rows.map(rowToArtist);
  } catch {
    /* 폴백 */
  }
  // agencyId가 없으면 둘러보기(데모) — 실제 고객 아티스트를 보여주면
  // 남의 프로필·내부값이 데모 화면에 노출되므로 항상 샘플 데이터만 쓴다.
  return agencyId ? [] : MOCK_ARTISTS;
}

// DB 오류는 던져서 빈 목록이 저장되지 않게 한다
const readPublicArtists = unstable_cache(
  async (): Promise<Artist[]> => {
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.artists)
      .where(
        and(
          eq(schema.artists.status, "active"),
          // 이름 미설정(기본값) 빈 프로필은 공개 노출 제외
          ne(schema.artists.name, "새 아티스트")
        )
      )
      .orderBy(asc(schema.artists.createdAt));
    return rows.map(rowToArtist);
  },
  ["public-artists-v1"],
  { tags: [PUBLIC_ARTISTS_TAG], revalidate: PUBLIC_TTL }
);

/** 공개 아티스트 전체 — 브라우즈·사이트맵용 */
export async function getPublicArtists(): Promise<Artist[]> {
  try {
    return await readPublicArtists();
  } catch {
    // 공개 경로는 목데이터로 폴백하지 않는다 — 샘플 프로필(실존 소속사명 포함)이
    // 검색·사이트맵에 노출되던 사고가 있었다. 데모(둘러보기)만 목을 쓴다.
    return [];
  }
}

/** uuid로 공개 아티스트 1명 (공유 링크 OG 등) */
export async function getPublicArtistById(id: string): Promise<Artist | null> {
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(schema.artists)
      .where(eq(schema.artists.id, id))
      .limit(1);
    if (row) return rowToArtist(row);
  } catch {
    /* 조회 실패 → 404 (목데이터로 되살리지 않는다) */
  }
  return null;
}

/**
 * 소속사 소유 아티스트 1명 — 편집기 전용(내부 운영값 포함).
 * 공개용 getPublicArtistBySlug를 편집기가 그대로 쓰면 남의 slug로 편집기를 열어
 * 견적 프리셋·분배율까지 볼 수 있다(저장만 IDOR로 막혀 있었음).
 */
export async function getOwnedArtistBySlug(
  agencyId: string,
  slug: string
): Promise<Artist | null> {
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(schema.artists)
      .where(
        and(eq(schema.artists.slug, slug), eq(schema.artists.agencyId, agencyId))
      )
      .limit(1);
    if (row) return withPrivate(row);
  } catch {
    /* 조회 실패 → null */
  }
  return null;
}

/** 본인 편집 화면 전용 — 담당자 전용 캐스팅 정보까지 포함. 호출부에서 본인 확인 필수 */
export async function getArtistForSelfEdit(artistId: string): Promise<Artist | null> {
  try {
    const [row] = await getDb()
      .select()
      .from(schema.artists)
      .where(eq(schema.artists.id, artistId))
      .limit(1);
    return row ? withPrivate(row) : null;
  } catch {
    return null;
  }
}

/** 슬러그로 공개 아티스트 1명 */
export async function getPublicArtistBySlug(
  slug: string
): Promise<Artist | null> {
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(schema.artists)
      .where(eq(schema.artists.slug, slug))
      .limit(1);
    if (row) return rowToArtist(row);
  } catch {
    /* 조회 실패 → 404 (목데이터로 되살리지 않는다) */
  }
  return null;
}

/** 아티스트를 운영하는 유저 id — 연결된 크리에이터 계정 우선, 없으면 소속사 대표.
 *  신고·차단(App Store 1.2) 대상 식별용. 목데이터·조회 실패면 null(차단 항목 숨김). */
export async function getArtistOwnerUserId(
  artistId: string
): Promise<string | null> {
  try {
    const db = getDb();
    const [row] = await db
      .select({
        userId: schema.artists.userId,
        ownerId: schema.agencies.ownerId,
      })
      .from(schema.artists)
      .leftJoin(schema.agencies, eq(schema.artists.agencyId, schema.agencies.id))
      .where(eq(schema.artists.id, artistId))
      .limit(1);
    return row?.userId ?? row?.ownerId ?? null;
  } catch {
    return null;
  }
}

/** 개인 일정을 "바쁨"으로 겹친다 — 제목은 읽지도 않는다 */
async function readPersonalBusy(artistId?: string) {
  const t = schema.personalSchedules;
  try {
    return await getDb()
      .select({ artistId: t.artistId, startDate: t.startDate, endDate: t.endDate })
      .from(t)
      .where(and(gte(t.endDate, todayKST()), artistId ? eq(t.artistId, artistId) : undefined));
  } catch (e) {
    console.error("[personal schedules]", e);
    return [];
  }
}

function overlayBusy(days: ScheduleDay[], ranges: { startDate: string; endDate: string }[]) {
  if (!ranges.length) return days;
  const byDate = new Map(days.map((d) => [d.date, d]));
  for (const r of ranges)
    for (const date of eachDate(r.startDate, r.endDate)) byDate.set(date, { date, availability: "busy" });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** 특정 아티스트의 공개 가능 일정 (availability 캘린더용) */
export async function getPublicSchedule(
  artistId: string
): Promise<ScheduleDay[]> {
  try {
    const db = getDb();
    const [rows, personal] = await Promise.all([
      db
        .select()
        .from(schema.schedules)
        .where(eq(schema.schedules.artistId, artistId))
        .orderBy(asc(schema.schedules.date)),
      readPersonalBusy(artistId),
    ]);
    return overlayBusy(
      rows.map((r) => ({
        date: r.date,
        availability: r.availability,
        note: r.publicNote ?? undefined,
      })),
      personal
    );
  } catch {
    // 폴백: 목 일정은 mock id 키 → uuid로는 못 찾으니 빈 배열
    return MOCK_SCHEDULES[artistId] ?? [];
  }
}

async function readScheduleMap(): Promise<Record<string, ScheduleDay[]>> {
  const db = getDb();
  const [rows, personal] = await Promise.all([
    db.select().from(schema.schedules).orderBy(asc(schema.schedules.date)),
    readPersonalBusy(),
  ]);
  const map: Record<string, ScheduleDay[]> = {};
  for (const r of rows) {
    (map[r.artistId] ??= []).push({
      date: r.date,
      availability: r.availability,
      note: r.publicNote ?? undefined,
    });
  }
  for (const id of new Set(personal.map((p) => p.artistId)))
    map[id] = overlayBusy(map[id] ?? [], personal.filter((p) => p.artistId === id));
  return map;
}

const readScheduleMapCached = unstable_cache(
  readScheduleMap,
  ["public-schedule-map-v1"],
  { tags: [PUBLIC_ARTISTS_TAG], revalidate: PUBLIC_TTL }
);

/** 아티스트별 일정 맵 — 소속사 화면용(항상 새로 읽음) */
export async function getPublicScheduleMap(
  read: () => Promise<Record<string, ScheduleDay[]>> = readScheduleMap
): Promise<Record<string, ScheduleDay[]>> {
  try {
    const map = await read();
    if (Object.keys(map).length > 0) return map;
  } catch {
    /* 폴백 */
  }
  return MOCK_SCHEDULES;
}

/** 공개 목록의 날짜 검색용 — 저장해 둔 것을 쓴다 */
export const getBrowseScheduleMap = () =>
  getPublicScheduleMap(readScheduleMapCached);

/**
 * 옛 주소로 들어온 경우 현재 주소를 찾는다.
 * 주소를 바꾸면 명함·QR·미디어킷·검색 색인이 전부 옛 주소를 가리키므로,
 * 404가 아니라 301로 새 주소에 넘겨야 한다.
 */
export async function findCurrentSlugByPrevious(
  oldSlug: string
): Promise<string | null> {
  try {
    const db = getDb();
    const [row] = await db
      .select({ slug: schema.artists.slug })
      .from(schema.artists)
      .where(
        sqlRaw`${schema.artists.previousSlugs} @> ${JSON.stringify([oldSlug])}::jsonb`
      )
      .limit(1);
    return row?.slug ?? null;
  } catch {
    return null;
  }
}
