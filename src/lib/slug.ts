// 아티스트 공개 주소(@슬러그) 규칙.
//
// 이 주소는 명함·QR·미디어킷·인스타 바이오에 박히는 영구 식별자다.
// 그래서 (1) 사람이 읽고 받아적을 수 있어야 하고 (2) 한번 정하면 바뀌어도
// 옛 주소가 살아 있어야 한다(previous_slugs + 301).

/** 앱 최상위 경로와 충돌하면 라우팅이 깨진다. + 사칭·오해 소지가 있는 이름. */
const RESERVED = new Set([
  // 실제 라우트
  "about", "account", "account-delete", "actions", "admin", "agency", "api",
  "app", "artists", "booking", "booking-topic", "d", "guide", "join", "login",
  "me", "p", "privacy", "recommend", "requests", "sets", "terms", "섭외",
  // 인프라·관례
  "www", "mail", "ftp", "cdn", "static", "assets", "public", "root", "null",
  "undefined", "sitemap", "robots", "favicon", "manifest", "_next",
  // 브랜드 사칭 방지
  "xong", "쏭", "official", "support", "help", "team", "contact", "info",
  "kakao", "naver", "google", "apple", "instagram", "youtube",
]);

export const SLUG_MIN = 3;
export const SLUG_MAX = 30;

/** 입력을 슬러그 후보로 정규화 — 소문자, 영문·숫자·하이픈만, 하이픈 중복·양끝 제거 */
export function normalizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX);
}

export type SlugError =
  | "tooShort"
  | "tooLong"
  | "charset"
  | "reserved"
  | "looksLikePath";

/** 형식 검증. 중복 검사는 DB를 봐야 하므로 여기서 하지 않는다. */
export function validateSlug(slug: string): SlugError | null {
  if (slug.length < SLUG_MIN) return "tooShort";
  if (slug.length > SLUG_MAX) return "tooLong";
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(slug)) return "charset";
  if (RESERVED.has(slug)) return "reserved";
  // 자동 발급 접두사를 사용자가 직접 쓰면 시스템 생성분과 구분이 안 된다
  if (/^artist-[a-z0-9]{8,}$/.test(slug)) return "reserved";
  // 숫자만이면 내부 id와 헷갈린다
  if (/^\d+$/.test(slug)) return "looksLikePath";
  return null;
}

/** 이름에서 초기 슬러그 후보를 제안 — 한글은 로마자 변환이 없으므로 영문만 살린다 */
export function suggestSlug(name: string): string {
  const s = normalizeSlug(name);
  return s.length >= SLUG_MIN ? s : "";
}
