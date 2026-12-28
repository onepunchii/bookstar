import { refreshPublicArtists } from "@/lib/data/artists";
import { eq, or, sql as raw, type SQL } from "drizzle-orm";
import { sanitizeSizes } from "@/lib/casting-private";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/lib/db";
import { normalizeSlug, validateSlug } from "@/lib/slug";
import { isArtistCategory } from "@/lib/types";
import { getSessionAgency, getSessionArtistId } from "@/lib/data/session";
import { agencyArtistIdBySlug, artistIdBySlug } from "@/lib/data/ownership";
import type {
  ArtistCategory,
  ArtistChannel,
  ArtistCredit,
  ArtistLanguage,
  ArtistLink,
  ArtistSkill,
  ArtistVideo,
} from "@/lib/types";

// 소속사 아티스트 프로필 저장 → artists UPDATE(slug 기준).
// 저장 즉시 공개 프로필(/@slug)·사이트맵에 반영되도록 캐시 무효화.
interface Payload {
  slug: string;
  /** 새 주소 — 지정하면 slug를 바꾸고 옛 주소를 previousSlugs에 보관한다 */
  newSlug?: string;
  name?: string;
  groupName?: string | null;
  tagline?: string;
  categories?: ArtistCategory[];
  tags?: string[];
  budgetMin?: number;
  budgetMax?: number;
  recentWork?: string[];
  presetFee?: number | null;
  presetIncludes?: string | null;
  presetNote?: string | null;
  defaultAgencyRateBp?: number;
  instagram?: string | null;
  youtube?: string | null;
  nameLocalized?: Record<string, string> | null;
  // 성별 — 컬럼은 있었지만 저장 경로가 없어 항상 null로 남던 것을 개통
  gender?: "male" | "female" | "group" | null;
  // 프로필 확장 필드
  bio?: string | null;
  birthYear?: number | null;
  careerStartYear?: number | null;
  activeRegions?: string[] | null;
  heightCm?: number | null;
  weightKg?: number | null;
  skills?: ArtistSkill[] | null;
  credits?: ArtistCredit[] | null;
  videos?: ArtistVideo[] | null;
  links?: ArtistLink[] | null;
  languages?: ArtistLanguage[] | null;
  channels?: ArtistChannel[] | null;
  acceptedEventTypes?: string[] | null;
  minLeadDays?: number | null;
  fieldVisibility?: Record<string, string> | null;
  profileExtras?: Record<string, unknown> | null;
  /** 옷·신발 사이즈 — 지원한 공고의 담당자에게만 보인다 */
  castingSizes?: Record<string, unknown>;
}

// 빈 배열은 null로 — "값 없음"을 한 가지 형태로 통일해 화면 판정을 단순하게.
function emptyToNull<T>(v: T[] | null | undefined): T[] | null {
  return v && v.length ? v : null;
}
function clampNum(
  v: number | null | undefined,
  min: number,
  max: number
): number | null {
  if (v === null || v === undefined || Number.isNaN(v)) return null;
  const n = Math.round(v);
  return n >= min && n <= max ? n : null;
}
function clampYear(v: number | null | undefined): number | null {
  return clampNum(v, 1900, new Date().getFullYear());
}

// 지원 로케일 키만, 문자열·트림·길이제한. 유효값 없으면 null(=초기화).
const NAME_LOCALES = ["en", "ja", "zh-TW", "th"] as const;
function sanitizeNameLocalized(
  input: Record<string, string> | null | undefined
): Record<string, string> | null {
  if (!input || typeof input !== "object") return null;
  const out: Record<string, string> = {};
  for (const loc of NAME_LOCALES) {
    const v = input[loc];
    if (typeof v === "string" && v.trim()) out[loc] = v.trim().slice(0, 80);
  }
  return Object.keys(out).length ? out : null;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Payload;
    if (!body.slug) {
      return NextResponse.json({ error: "slug 누락" }, { status: 400 });
    }

    // 두 가지 편집 주체 — 소속사(콘솔)와 본인(크리에이터 셀프).
    // 소속사 전속 아티스트가 본인 계정으로 단가·분배율을 임의로 바꾸면 안 되므로
    // 본인 편집은 운영값을 만지지 못하게 잘라낸다.
    const agency = await getSessionAgency();
    const ownsViaAgency =
      agency !== null && (await agencyArtistIdBySlug(agency.id, body.slug));
    const selfArtistId = ownsViaAgency ? null : await getSessionArtistId();
    const isSelf =
      selfArtistId !== null &&
      selfArtistId === (await artistIdBySlug(body.slug));

    if (!ownsViaAgency && !isSelf) {
      return NextResponse.json(
        { error: "편집 권한이 없습니다" },
        { status: ownsViaAgency === false && !agency ? 401 : 404 }
      );
    }

    // 본인 편집이면 운영값(견적 프리셋·분배율)은 무시한다 — 소속사만 정한다.
    if (isSelf && !ownsViaAgency) {
      delete body.presetFee;
      delete body.presetIncludes;
      delete body.presetNote;
      delete body.defaultAgencyRateBp;
      delete body.budgetMin;
      delete body.budgetMax;
    }

    // undefined 필드는 건드리지 않음 (부분 업데이트)
    const patch: Partial<typeof schema.artists.$inferInsert> = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.groupName !== undefined) patch.groupName = body.groupName;
    if (body.tagline !== undefined) patch.tagline = body.tagline;
    if (body.categories !== undefined) {
      // 알 수 없는 값은 버린다 — 대표(첫) 카테고리가 메타·JSON-LD 를 결정하므로 빈 배열도 막는다
      const cats = Array.isArray(body.categories)
        ? [...new Set(body.categories.filter((c) => typeof c === "string" && isArtistCategory(c)))]
        : [];
      if (!cats.length)
        return NextResponse.json({ error: "분야를 하나 이상 골라주세요" }, { status: 400 });
      patch.categories = cats;
    }
    if (body.tags !== undefined) patch.tags = body.tags;
    if (body.budgetMin !== undefined) patch.budgetMin = body.budgetMin;
    if (body.budgetMax !== undefined) patch.budgetMax = body.budgetMax;
    if (body.recentWork !== undefined) patch.recentWork = body.recentWork;
    if (body.presetFee !== undefined) patch.presetFee = body.presetFee;
    if (body.presetIncludes !== undefined)
      patch.presetIncludes = body.presetIncludes;
    if (body.presetNote !== undefined) patch.presetNote = body.presetNote;
    if (body.defaultAgencyRateBp !== undefined)
      patch.defaultAgencyRateBp = body.defaultAgencyRateBp;
    if (body.instagram !== undefined) patch.instagram = body.instagram;
    if (body.youtube !== undefined) patch.youtube = body.youtube;
    if (body.nameLocalized !== undefined)
      patch.nameLocalized = sanitizeNameLocalized(body.nameLocalized);
    if (body.gender !== undefined) patch.gender = body.gender;

    // 프로필 확장 필드 — 빈 값은 null로 정규화(공개 화면에서 "행 숨김" 판정 단순화)
    if (body.bio !== undefined) patch.profile = body.bio?.trim() || null;
    if (body.birthYear !== undefined) patch.birthYear = clampYear(body.birthYear);
    if (body.careerStartYear !== undefined)
      patch.careerStartYear = clampYear(body.careerStartYear);
    if (body.activeRegions !== undefined)
      patch.activeRegions = emptyToNull(body.activeRegions?.slice(0, 3));
    if (body.heightCm !== undefined)
      patch.heightCm = clampNum(body.heightCm, 50, 250);
    if (body.weightKg !== undefined)
      patch.weightKg = clampNum(body.weightKg, 20, 250);
    if (body.skills !== undefined) patch.skills = emptyToNull(body.skills);
    if (body.credits !== undefined) patch.credits = emptyToNull(body.credits);
    if (body.videos !== undefined) patch.videos = emptyToNull(body.videos);
    if (body.links !== undefined) patch.links = emptyToNull(body.links);
    if (body.languages !== undefined)
      patch.languages = emptyToNull(body.languages);
    if (body.channels !== undefined) patch.channels = emptyToNull(body.channels);
    if (body.acceptedEventTypes !== undefined)
      patch.acceptedEventTypes = emptyToNull(body.acceptedEventTypes);
    if (body.minLeadDays !== undefined)
      patch.minLeadDays = clampNum(body.minLeadDays, 0, 365);
    if (body.fieldVisibility !== undefined)
      patch.fieldVisibility = body.fieldVisibility ?? null;
    // 담당자 전용 캐스팅 정보는 화면이 보낸 값으로 덮지 않고 DB 값을 지킨다(사진은 따로 저장된다).
    // 사이즈만 castingSizes 로 받아 그 안에서 바꾼다.
    let extrasSql: SQL | undefined;
    if (body.profileExtras !== undefined) {
      const open = { ...(body.profileExtras ?? {}) };
      delete open.castingPrivate;
      delete open._locked;
      const col = schema.artists.profileExtras;
      const sizes =
        body.castingSizes === undefined ? {} : { sizes: sanitizeSizes(body.castingSizes) };
      extrasSql = raw`${JSON.stringify(open)}::jsonb || jsonb_build_object('castingPrivate', coalesce(${col}->'castingPrivate', '{}'::jsonb) || ${JSON.stringify(sizes)}::jsonb)`;
    }

    // ── 주소(@슬러그) 변경 ──
    // 옛 주소는 previousSlugs에 남겨 301로 넘긴다. 안 그러면 명함·QR·미디어킷·
    // 검색 색인이 한꺼번에 죽는다.
    let finalSlug = body.slug;
    if (body.newSlug !== undefined) {
      const next = normalizeSlug(body.newSlug);
      if (next && next !== body.slug) {
        const err = validateSlug(next);
        if (err) {
          return NextResponse.json(
            { error: "사용할 수 없는 주소입니다", reason: err },
            { status: 400 }
          );
        }
        const db0 = getDb();
        const [taken] = await db0
          .select({ id: schema.artists.id })
          .from(schema.artists)
          .where(
            or(
              eq(schema.artists.slug, next),
              raw`${schema.artists.previousSlugs} @> ${JSON.stringify([next])}::jsonb`
            )
          )
          .limit(1);
        if (taken) {
          return NextResponse.json(
            { error: "이미 사용 중인 주소입니다", reason: "taken" },
            { status: 409 }
          );
        }
        const [cur] = await db0
          .select({ prev: schema.artists.previousSlugs })
          .from(schema.artists)
          .where(eq(schema.artists.slug, body.slug))
          .limit(1);
        const history = [...(cur?.prev ?? []), body.slug];
        patch.slug = next;
        // 최근 10개만 유지 — 무한 증가 방지
        patch.previousSlugs = history.slice(-10);
        finalSlug = next;
      }
    }

    if (Object.keys(patch).length === 0 && !extrasSql) {
      return NextResponse.json({ error: "변경 필드 없음" }, { status: 400 });
    }

    const db = getDb();
    const updated = await db
      .update(schema.artists)
      .set({ ...patch, ...(extrasSql ? { profileExtras: extrasSql } : {}) })
      .where(eq(schema.artists.slug, body.slug))
      .returning({ slug: schema.artists.slug });

    if (updated.length === 0) {
      return NextResponse.json(
        { error: "해당 아티스트를 찾을 수 없습니다" },
        { status: 404 }
      );
    }

    // 공개 노출 캐시 무효화
    revalidatePath(`/p/${body.slug}`);
    if (finalSlug !== body.slug) revalidatePath(`/p/${finalSlug}`);
    revalidatePath("/sitemap.xml");
    revalidatePath("/artists");
    refreshPublicArtists();
    revalidatePath("/agency/artists");

    return NextResponse.json({ ok: true, slug: finalSlug });
  } catch (e) {
    console.error("[artist update]", e);
    return NextResponse.json({ error: "저장 실패" }, { status: 500 });
  }
}
