// 모집 공고(캐스팅) 공용 옵션·검증·매칭 — DB 없이 동작하는 순수 함수만.
// 설계: docs/CASTING-PHASE1.md
import { todayKST } from "@/lib/date";

export const POSTER_TYPES = ["company", "production", "theater", "indie"] as const;
export const GENRES = [
  "film",
  "drama",
  "webdrama",
  "ad",
  "mv",
  "theater",
  "musical",
  "youtube",
] as const;
export const PAY_TYPES = ["paid", "negotiable", "unpaid"] as const;
export const ROLE_TYPES = ["actor", "model", "staff", "other"] as const;
export const GENDERS = ["male", "female"] as const; // null = 무관
export const FEE_UNITS = ["total", "per_session"] as const;

export type PosterType = (typeof POSTER_TYPES)[number];
export type Genre = (typeof GENRES)[number];
export type PayType = (typeof PAY_TYPES)[number];
export type RoleType = (typeof ROLE_TYPES)[number];

// 한국어 라벨 — 1단계는 한국어 먼저(i18n 은 6단계).
export const POSTER_TYPE_LABEL: Record<PosterType, string> = {
  company: "광고주",
  production: "제작사",
  theater: "극단",
  indie: "독립·학생",
};
export const GENRE_LABEL: Record<Genre, string> = {
  film: "영화",
  drama: "드라마",
  webdrama: "웹드라마",
  ad: "광고",
  mv: "뮤직비디오",
  theater: "연극",
  musical: "뮤지컬",
  youtube: "유튜브",
};
export const PAY_TYPE_LABEL: Record<PayType, string> = {
  paid: "유급",
  negotiable: "협의",
  unpaid: "무페이",
};
export const ROLE_TYPE_LABEL: Record<RoleType, string> = {
  actor: "배우",
  model: "모델",
  staff: "스태프",
  other: "기타",
};

export const LIMITS = {
  maxRoles: 20,
  maxOpenPerUser: 5, // 동시에 모집 중일 수 있는 공고 수 — 스팸 억제
  titleMax: 80,
  descriptionMax: 3000,
  pitchMax: 500,
  maxDeadlineDays: 90,
} as const;

// 미성년 역할 판정 — 나이 상한이 만 19세 미만이면 미성년 모집.
export const MINOR_AGE = 19;
export function isMinorRole(r: { ageMax: number | null }): boolean {
  return r.ageMax != null && r.ageMax < MINOR_AGE;
}

// ── 연락처 가림 ─────────────────────────
// 공고 본문의 전화번호·이메일·카톡ID 를 가린다 → 연락은 앱 안 메시지로만.
// 연락처를 공개하면 사칭·외부 유인(가짜 오디션) 피해가 플랫폼 밖에서 생긴다.
const PHONE = /(?:\+?82[-\s.]?)?0?1[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g;
const LANDLINE = /0\d{1,2}[-\s.)]\d{3,4}[-\s.]\d{4}/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const KAKAO = /(카톡|카카오톡|kakao|오픈채팅|open\.kakao\.com)\s*(?:id|아이디)?\s*[:：]?\s*[\w./-]+/gi;
export const MASK = "[연락처 비공개 — 메시지로 문의]";

export function maskContacts(text: string): string {
  return text
    .replace(KAKAO, MASK)
    .replace(EMAIL, MASK)
    .replace(PHONE, MASK)
    .replace(LANDLINE, MASK);
}

// ── 매칭 ────────────────────────────────
export interface RoleCriteria {
  gender: string | null;
  ageMin: number | null;
  ageMax: number | null;
  heightMin: number | null;
  heightMax: number | null;
}
export interface ArtistTraits {
  gender: string | null;
  birthYear: number | null;
  heightCm: number | null;
}

/** 출생연도 → 올해 기준 나이(연 나이 기준 만 나이 근사: 올해 - 출생연도 - 1 ~ 올해 - 출생연도). */
export function ageRange(birthYear: number, today = todayKST()): [number, number] {
  const y = Number(today.slice(0, 4));
  return [y - birthYear - 1, y - birthYear];
}

/**
 * 역할 조건에 아티스트가 맞는지. 아티스트 정보가 비어 있으면 그 항목은 "모름"으로 보고
 * 탈락시키지 않는다(프로필을 덜 채웠다고 기회를 막지 않는다). 반환: match 여부 + 확인된 일치 항목 수.
 */
export function matchRole(
  role: RoleCriteria,
  a: ArtistTraits,
  today = todayKST()
): { match: boolean; hits: number } {
  let hits = 0;
  if (role.gender) {
    if (a.gender) {
      if (a.gender !== role.gender) return { match: false, hits: 0 };
      hits++;
    }
  }
  if ((role.ageMin != null || role.ageMax != null) && a.birthYear) {
    const [lo, hi] = ageRange(a.birthYear, today);
    // 근사 범위가 조건과 한 살이라도 겹치면 통과
    if (role.ageMin != null && hi < role.ageMin) return { match: false, hits: 0 };
    if (role.ageMax != null && lo > role.ageMax) return { match: false, hits: 0 };
    hits++;
  }
  if ((role.heightMin != null || role.heightMax != null) && a.heightCm) {
    if (role.heightMin != null && a.heightCm < role.heightMin) return { match: false, hits: 0 };
    if (role.heightMax != null && a.heightCm > role.heightMax) return { match: false, hits: 0 };
    hits++;
  }
  return { match: true, hits };
}

// ── 입력 검증 ───────────────────────────
export interface RoleInput {
  title: string;
  roleType: RoleType;
  gender: string | null;
  ageMin: number | null;
  ageMax: number | null;
  heightMin: number | null;
  heightMax: number | null;
  headcount: number;
  fee: number | null;
  feeUnit: (typeof FEE_UNITS)[number];
  description: string | null;
}
export interface CastingInput {
  title: string;
  posterType: PosterType;
  posterName: string | null;
  genre: Genre;
  payType: PayType;
  location: string | null;
  shootDates: string | null;
  deadline: string; // YYYY-MM-DD
  description: string | null;
  imageUrl: string | null;
  minorConsent: boolean; // 미성년 역할이 있으면 보호자 동의 절차 안내 확인 필수
  roles: RoleInput[];
}

const str = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t ? t : null;
};
const int = (v: unknown, lo: number, hi: number): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < lo || n > hi) return null;
  return n;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;

function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 요청 본문 → 검증된 입력. 실패하면 사용자에게 보여줄 한국어 오류. 본문 텍스트는 연락처를 가린다. */
export function parseCastingInput(
  b: Record<string, unknown>,
  today = todayKST()
): { ok: true; value: CastingInput } | { ok: false; error: string } {
  const title = str(b.title, LIMITS.titleMax);
  if (!title) return { ok: false, error: "공고 제목을 입력해주세요" };
  const posterType = oneOf(b.posterType, POSTER_TYPES);
  if (!posterType) return { ok: false, error: "작성자 유형을 골라주세요" };
  const genre = oneOf(b.genre, GENRES);
  if (!genre) return { ok: false, error: "분야를 골라주세요" };
  const payType = oneOf(b.payType, PAY_TYPES);
  if (!payType) return { ok: false, error: "페이를 유급·협의·무페이 중에서 골라주세요" };

  const deadline = typeof b.deadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.deadline) ? b.deadline : null;
  if (!deadline) return { ok: false, error: "지원 마감일을 정해주세요" };
  if (deadline < today) return { ok: false, error: "마감일은 오늘 이후여야 해요" };
  if (deadline > addDays(today, LIMITS.maxDeadlineDays))
    return { ok: false, error: `마감일은 ${LIMITS.maxDeadlineDays}일 이내로 정해주세요` };

  if (!Array.isArray(b.roles) || b.roles.length === 0)
    return { ok: false, error: "모집할 역할을 하나 이상 추가해주세요" };
  if (b.roles.length > LIMITS.maxRoles)
    return { ok: false, error: `역할은 최대 ${LIMITS.maxRoles}개까지예요` };

  const roles: RoleInput[] = [];
  for (const [i, raw] of (b.roles as Record<string, unknown>[]).entries()) {
    const r = raw ?? {};
    const rt = str(r.title, 60);
    if (!rt) return { ok: false, error: `${i + 1}번째 역할 이름을 입력해주세요` };
    const ageMin = int(r.ageMin, 0, 100);
    const ageMax = int(r.ageMax, 0, 100);
    if (ageMin != null && ageMax != null && ageMin > ageMax)
      return { ok: false, error: `${i + 1}번째 역할의 나이 범위를 확인해주세요` };
    const heightMin = int(r.heightMin, 50, 250);
    const heightMax = int(r.heightMax, 50, 250);
    if (heightMin != null && heightMax != null && heightMin > heightMax)
      return { ok: false, error: `${i + 1}번째 역할의 키 범위를 확인해주세요` };
    const fee = int(r.fee, 0, 1_000_000);
    if (payType === "paid" && fee == null)
      return { ok: false, error: `유급 공고는 ${i + 1}번째 역할의 출연료를 적어주세요` };
    roles.push({
      title: rt,
      roleType: oneOf(r.roleType, ROLE_TYPES) ?? "actor",
      gender: oneOf(r.gender, GENDERS),
      ageMin,
      ageMax,
      heightMin,
      heightMax,
      headcount: int(r.headcount, 1, 100) ?? 1,
      fee: payType === "unpaid" ? null : fee,
      feeUnit: oneOf(r.feeUnit, FEE_UNITS) ?? "total",
      description: (() => {
        const d = str(r.description, 1000);
        return d ? maskContacts(d) : null;
      })(),
    });
  }

  const minorConsent = b.minorConsent === true;
  if (roles.some(isMinorRole) && !minorConsent)
    return { ok: false, error: "미성년자 역할이 있어요. 보호자 동의 절차 안내를 확인해주세요" };

  const description = str(b.description, LIMITS.descriptionMax);
  const imageUrl = str(b.imageUrl, 500);
  return {
    ok: true,
    value: {
      title: maskContacts(title),
      posterType,
      posterName: str(b.posterName, 60),
      genre,
      payType,
      location: str(b.location, 60),
      shootDates: str(b.shootDates, 120),
      deadline,
      description: description ? maskContacts(description) : null,
      // 업로드 API(Blob)가 돌려준 URL 만 허용 — 임의 외부 이미지 차단
      imageUrl: imageUrl && /^https:\/\/[\w.-]+\.public\.blob\.vercel-storage\.com\//.test(imageUrl) ? imageUrl : null,
      minorConsent,
      roles,
    },
  };
}

// ── 표시 ────────────────────────────────
const GENDER_LABEL: Record<string, string> = { male: "남", female: "여" };

/** "남 · 30~39세 · 175cm 이상" — 조건이 없으면 "조건 무관" */
export function roleCriteriaText(r: RoleCriteria): string {
  const parts: string[] = [];
  if (r.gender) parts.push(GENDER_LABEL[r.gender] ?? r.gender);
  if (r.ageMin != null || r.ageMax != null) {
    if (r.ageMin != null && r.ageMax != null)
      parts.push(r.ageMin === r.ageMax ? `${r.ageMin}세` : `${r.ageMin}~${r.ageMax}세`);
    else if (r.ageMin != null) parts.push(`${r.ageMin}세 이상`);
    else parts.push(`${r.ageMax}세 이하`);
  }
  if (r.heightMin != null || r.heightMax != null) {
    if (r.heightMin != null && r.heightMax != null) parts.push(`${r.heightMin}~${r.heightMax}cm`);
    else if (r.heightMin != null) parts.push(`${r.heightMin}cm 이상`);
    else parts.push(`${r.heightMax}cm 이하`);
  }
  return parts.length ? parts.join(" · ") : "조건 무관";
}

/** 출연료 표시 — 무페이/협의/금액(회당·총액) */
export function feeText(payType: string | null, fee: number | null, feeUnit: string): string {
  if (payType === "unpaid") return "무페이";
  if (fee == null) return "출연료 협의";
  const amount = fee >= 10000 ? `${(fee / 10000).toFixed(fee % 10000 ? 1 : 0)}억원` : `${fee.toLocaleString()}만원`;
  return feeUnit === "per_session" ? `회당 ${amount}` : amount;
}

export function labelOf<T extends string>(map: Record<T, string>, key: string | null | undefined): string | null {
  return key && key in map ? map[key as T] : null;
}
