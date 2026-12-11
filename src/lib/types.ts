// 카테고리 — 출연자(talent)와 스태프(staff) 두 갈래. 값은 artists.categories(jsonb 텍스트)에
// 저장되므로 추가해도 DB 변경이 없다. 순서 = 화면 노출 순서.
export const TALENT_CATEGORIES = [
  "actor",
  "model",
  "idol",
  "musician",
  "dancer",
  "voice",
  "mc",
  "comedian",
  "influencer",
  "athlete",
  "speaker",
  "extra",
  "child",
] as const;

export const STAFF_CATEGORIES = [
  "director",
  "assistant_director",
  "producer",
  "writer",
  "cinematographer",
  "lighting",
  "sound",
  "photographer",
  "art",
  "stylist",
  "makeup",
  "editor",
  "vfx",
  "composer",
  "choreographer",
  "casting_director",
] as const;

export type TalentCategory = (typeof TALENT_CATEGORIES)[number];
export type StaffCategory = (typeof STAFF_CATEGORIES)[number];
export type ArtistCategory = TalentCategory | StaffCategory;
export type CategoryKind = "talent" | "staff";

/** 스태프 세부 묶음 — 가입·편집 화면에서 분야를 찾기 쉽게 */
export const STAFF_GROUPS: { label: string; items: StaffCategory[] }[] = [
  { label: "연출·제작", items: ["director", "assistant_director", "producer", "writer", "casting_director"] },
  { label: "촬영·조명·음향", items: ["cinematographer", "lighting", "sound", "photographer"] },
  { label: "미술·의상·분장", items: ["art", "stylist", "makeup"] },
  { label: "후반·음악·안무", items: ["editor", "vfx", "composer", "choreographer"] },
];

const STAFF_SET = new Set<string>(STAFF_CATEGORIES);
export function isStaffCategory(c: string): c is StaffCategory {
  return STAFF_SET.has(c);
}
/** 프로필의 갈래 — 대표 카테고리(categories[0]) 기준 */
export function categoryKindOf(categories: readonly string[]): CategoryKind {
  return categories[0] && isStaffCategory(categories[0]) ? "staff" : "talent";
}
export function isArtistCategory(c: string): c is ArtistCategory {
  return c in CATEGORY_LABELS;
}

export type EventType =
  | "행사"
  | "광고"
  | "유튜브"
  | "예능"
  | "팬미팅"
  | "축제"
  | "강연";

export type Availability = "available" | "partial" | "busy" | "hold";

export type BookingStatus =
  | "pending"
  | "reviewing"
  | "negotiating"
  | "accepted"
  | "rejected"
  | "completed";

export interface QuotePreset {
  baseFee: number; // 만원
  includes: string; // 기본 포함 항목
  note?: string; // 조건 메모 (이동비, 러닝타임 등)
}

// ── 프로필 확장 필드 타입 ──
/** 특기 — 이름만이 아니라 숙련도까지 있어야 실무 값이 된다("수영"보다 "수영·상급") */
export interface ArtistSkill {
  name: string;
  level?: "beginner" | "intermediate" | "advanced";
}
/** 활동 이력 — 문자열이 아닌 구조체여야 "2024년 드라마 출연"으로 필터링된다 */
export interface ArtistCredit {
  type: string; // 드라마·영화·광고·페스티벌·기업행사 등 (카테고리별 사전)
  year?: number;
  title: string;
  role?: string; // 배역·역할 (배우) / 파트 (가수)
  org?: string; // 방송사·브랜드·주최
  highlighted?: boolean; // 대표작(상위 고정, 최대 3)
}
/** 대표 영상 — galleryUrls는 이미지 전제라 영상 자리가 따로 필요 */
export interface ArtistVideo {
  url: string;
  title?: string;
}
/** 외부 링크 — JSON-LD sameAs로도 그대로 나간다 */
export interface ArtistLink {
  type: string; // homepage·tiktok·x·threads·naverBlog·spotify·portfolio 등
  url: string;
}
export interface ArtistLanguage {
  lang: string;
  level?: "native" | "business" | "conversational";
}
/**
 * 채널별 실적 — 인플루언서·아이돌.
 * 브랜드가 미디어킷을 읽는 순서는 참여율 → 오디언스 → 과거 성과 → 팔로워(5번째)다.
 * followers 단일 숫자만으로는 광고주가 판단할 수 없어서 플랫폼별로 나눠 받는다.
 */
export interface ArtistChannel {
  platform: string; // instagram·youtube·tiktok·naverBlog 등
  handle?: string;
  followers?: number;
  avgViews?: number;
  engagementRate?: number; // %
  /** 값의 출처 — 검증 배지와 '자가 신고' 라벨을 가른다 */
  source?: "oauth" | "self";
}
/** 항목별 공개 범위 — 민감 필드를 "넣되 강제하지 않기" 위한 장치 */
export type FieldVisibility = "public" | "members" | "private";

export interface Artist {
  id: string;
  slug: string; // 공개 페이지 URL (`/@슬러그`)
  previousSlugs?: string[]; // 변경 전 주소 — 301 리다이렉트용
  name: string;
  nameLocalized?: Record<string, string> | null; // 소속사 입력 로케일별 표기명. 없으면 name 폴백
  groupName?: string;
  agencyName: string;
  category: ArtistCategory;
  categories: ArtistCategory[];
  gender?: "male" | "female" | "group"; // 미입력 허용 — 폴백하면 JSON-LD가 잘못 발행된다
  tagline: string;
  imageUrl?: string;
  galleryUrls?: string[]; // 추가 사진 (대표 외 최대 3장)
  followers: number;
  responseRate: number; // 0-100
  responseHours: number; // 평균 응답 시간
  budgetRange: [number, number]; // 만원 단위
  tags: string[];
  verified: boolean;
  recentWork: string[];
  quotePreset?: QuotePreset;
  // 소속사:아티스트 분배율 (0.3 = 소속사 30%). 정산 생성 시 기본값
  defaultAgencyRate?: number;
  instagram?: string;
  youtube?: string;

  // ── 프로필 확장 필드 (전부 선택 — 값이 없으면 화면에서 행 자체를 숨긴다) ──
  bio?: string; // 상세 소개 (schema의 profile 컬럼)
  birthYear?: number;
  careerStartYear?: number;
  activeRegions?: string[];
  heightCm?: number;
  weightKg?: number;
  skills?: ArtistSkill[];
  credits?: ArtistCredit[];
  videos?: ArtistVideo[];
  links?: ArtistLink[];
  languages?: ArtistLanguage[];
  channels?: ArtistChannel[];
  acceptedEventTypes?: string[];
  minLeadDays?: number;
  fieldVisibility?: Record<string, FieldVisibility>;
  profileExtras?: Record<string, unknown>;
}

export interface ScheduleDay {
  date: string; // YYYY-MM-DD
  availability: Availability;
  note?: string; // 공개 메모 (예: "오전만 가능")
}

export interface BookingRequest {
  id: string;
  artistId: string;
  artistName: string;
  companyName: string;
  companyVerified: boolean; // 사업자 인증 여부
  companyEventCount?: number; // 플랫폼 내 행사 이력
  eventType: EventType;
  budget: number; // 만원
  location: string;
  date: string;
  message: string;
  status: BookingStatus;
  createdAt: string;
  unreadCount?: number;
  advancingChecked?: string[]; // 어드밴싱 완료 항목
}

export interface ThreadMessage {
  id: string;
  requestId: string;
  sender: "company" | "agency" | "system";
  senderName: string;
  body: string;
  createdAt: string;
}

// ── 데일리 스케줄표 ──
export interface DayStop {
  time: string; // HH:mm
  label: string; // 픽업, 헤메코, 현장 도착, 리허설, 본번, 종료 …
  location?: string;
}

export interface DaySchedule {
  id: string;
  artistId: string;
  artistName: string;
  date: string; // YYYY-MM-DD
  title: string; // 행사명
  eventType: string;
  manager: string;
  vehicle?: string;
  stops: DayStop[];
  memo?: string;
}

// ── 휴가/개인 일정 ──
export interface LeaveRequest {
  id: string;
  artistId: string;
  artistName: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
}

// ── 정산 ──
export interface Settlement {
  id: string;
  artistId: string;
  artistName: string;
  eventTitle: string;
  date: string;
  gross: number; // 총 출연료 (만원)
  agencyRate: number; // 소속사 분배율 (0~1)
  status: "paid" | "pending" | "overdue";
  taxInvoice: boolean; // 세금계산서 발행 여부
}

export const WITHHOLDING_RATE = 0.033; // 원천징수 3.3%

export function settlementBreakdown(s: Settlement) {
  const agencyShare = Math.round(s.gross * s.agencyRate);
  const artistGross = s.gross - agencyShare;
  const withholding = Math.round(artistGross * WITHHOLDING_RATE * 10) / 10;
  const artistNet = Math.round((artistGross - withholding) * 10) / 10;
  return { agencyShare, artistGross, withholding, artistNet };
}

// ── 서류함 ──
export type DocType = "계약서" | "큐시트" | "공문" | "정산서";

export interface DocumentItem {
  id: string;
  name: string;
  type: DocType;
  eventTitle: string;
  artistName: string;
  date: string;
  fileUrl?: string;
  demo?: boolean; // 데모 예시(실데이터 아님) — 표기+비활성
}

// ── 라인업 번들 ──
export interface LineupBundle {
  id: string;
  title: string;
  subtitle: string;
  artistIds: string[];
  eventTypes: EventType[];
  totalBudget: [number, number]; // 만원
  discountPct?: number; // 세트 할인율
}

// ── 리뷰 ──
export interface Review {
  id: string;
  artistId: string;
  companyName: string;
  eventTitle: string;
  rating: number; // 1~5
  comment: string;
  createdAt: string;
}

// ── 매니저 ──
export interface Manager {
  id: string;
  name: string;
  role: string; // 실장, 팀장, 로드매니저
  phone: string;
  artistIds: string[];
  demo?: boolean; // 데모 예시(실데이터 아님) — 표기+비활성
}

export const CATEGORY_LABELS: Record<ArtistCategory, string> = {
  // 출연자
  actor: "배우",
  model: "모델",
  idol: "아이돌",
  musician: "가수·뮤지션",
  dancer: "댄서",
  voice: "성우",
  mc: "MC",
  comedian: "코미디언",
  influencer: "인플루언서",
  athlete: "스포츠",
  speaker: "강연자",
  extra: "보조출연",
  child: "아역",
  // 스태프
  director: "감독·연출",
  assistant_director: "조연출",
  producer: "PD·제작",
  writer: "작가",
  cinematographer: "촬영감독",
  lighting: "조명",
  sound: "동시녹음·음향",
  photographer: "스틸·사진",
  art: "미술·소품",
  stylist: "의상·스타일리스트",
  makeup: "헤어·메이크업",
  editor: "편집",
  vfx: "색보정·VFX",
  composer: "작곡·음악감독",
  choreographer: "안무가",
  casting_director: "캐스팅디렉터",
};

export const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "답변 대기",
  reviewing: "검토 중",
  negotiating: "협의 중",
  accepted: "수락됨",
  rejected: "거절됨",
  completed: "완료",
};

export const AVAILABILITY_LABELS: Record<Availability, string> = {
  available: "가능",
  partial: "부분 가능",
  busy: "불가",
  hold: "협의 필요",
};

// 금액은 만원 단위. 한국어는 "N만원/N억원", 그 외 언어는 실통화(KRW) 콤팩트 표기.
export function formatBudget(manwon: number, locale: string = "ko"): string {
  if (locale === "ko") {
    if (manwon >= 10000) {
      const eok = manwon / 10000;
      return `${Number.isInteger(eok) ? eok : eok.toFixed(1)}억원`;
    }
    return `${manwon.toLocaleString()}만원`;
  }
  const won = manwon * 10000;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "KRW",
      maximumFractionDigits: 1,
      notation: "compact",
    }).format(won);
  } catch {
    return `₩${won.toLocaleString()}`;
  }
}

export function formatFollowers(n: number, locale: string = "ko"): string {
  if (locale === "ko") {
    if (n >= 10000000) return `${(n / 10000000).toFixed(1)}천만`;
    if (n >= 10000) return `${Math.round(n / 10000)}만`;
    return n.toLocaleString();
  }
  try {
    return new Intl.NumberFormat(locale, {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(n);
  } catch {
    return n.toLocaleString();
  }
}

// 저장된 한국어 EventType 값 → i18n 키. 표시용으로 t()와 함께 사용.
const EVENT_TYPE_KEY: Record<string, string> = {
  행사: "booking.typeEvent",
  광고: "booking.typeAd",
  유튜브: "booking.typeYoutube",
  예능: "booking.typeVariety",
  팬미팅: "booking.typeFanmeeting",
  축제: "booking.typeFestival",
  강연: "booking.typeLecture",
};
export function eventTypeLabel(
  value: string | null | undefined,
  t: (k: string) => string
): string {
  if (!value) return "";
  const k = EVENT_TYPE_KEY[value];
  return k ? t(k) : value;
}
