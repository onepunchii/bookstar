// 아티스트 프로필 테마 — "분위기"만 고른다.
//
// 카페24·아임웹식 빌더(자유 레이아웃)를 만들지 않는 이유:
// 레이아웃을 열면 반드시 깨진다(모바일 넘침·대비 붕괴·여백 제각각). 그리고 광고주는
// 20개 프로필을 훑으며 비교하는데 페이지마다 구조가 다르면 비교 자체가 불가능해진다.
// 대신 콘텐츠(이미지·문구)는 아티스트가, 레이아웃·간격·타이포는 우리가 고정한다.
// 그래서 누가 채워도 세련되게 나온다.

export interface ProfileTheme {
  id: string;
  /** 편집기에 보이는 이름 */
  label: string;
  /** 어떤 아티스트에게 맞는지 */
  hint: string;
  /** 미리보기 스와치 (편집기 카드용) */
  swatch: string[];
  /** 공개 프로필 래퍼에 붙는 클래스 */
  className: string;
}

export const PROFILE_THEMES: ProfileTheme[] = [
  {
    id: "studio",
    label: "스튜디오",
    hint: "차분한 다크 — 사진과 영상이 주인공",
    swatch: ["#0a0a0b", "#ff6b35", "#ffffff"],
    className: "pf",
  },
  {
    id: "bold",
    label: "볼드",
    hint: "애시드 컬러블록 — 무대·페스티벌 감성",
    swatch: ["#141414", "#ceff00", "#ff3eba"],
    className: "pf pf-bold",
  },
  {
    id: "editorial",
    label: "에디토리얼",
    hint: "스위스 그리드 — 사진과 이력이 주인공",
    swatch: ["#ececec", "#181818", "#ff4949"],
    className: "pf pf-editorial",
  },
];

export const DEFAULT_THEME = "studio";

export function themeClass(id: string | undefined): string {
  return (
    PROFILE_THEMES.find((t) => t.id === id)?.className ??
    PROFILE_THEMES[0].className
  );
}

/** profileExtras에서 테마 id를 꺼낸다 */
export function themeOf(
  profileExtras: Record<string, unknown> | undefined
): string {
  const v = profileExtras?.theme;
  return typeof v === "string" && PROFILE_THEMES.some((t) => t.id === v)
    ? v
    : DEFAULT_THEME;
}
