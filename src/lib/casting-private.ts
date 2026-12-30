// 지원한 공고의 담당자에게만 보이는 캐스팅 정보 — profileExtras.castingPrivate.
// 공개 조회(rowToArtist)에서는 항상 떼어낸다. 편집 화면과 공고 관리 화면만 따로 읽는다.
import { isMinor } from "./profile-fields";

export const PHOTO_SIDES = ["front", "back", "left", "right"] as const;
export type PhotoSide = (typeof PHOTO_SIDES)[number];
export const PHOTO_SIDE_LABEL: Record<PhotoSide, string> = {
  front: "앞",
  back: "뒤",
  left: "왼쪽",
  right: "오른쪽",
};

export const SIZE_KEYS = ["top", "bottom", "shoe"] as const;
export type SizeKey = (typeof SIZE_KEYS)[number];
export const SIZE_LABEL: Record<SizeKey, string> = { top: "상의", bottom: "하의", shoe: "발 사이즈" };
/** 캐스팅 블록에서 받는 옷 사이즈 — 발 사이즈는 신체 정보 블록에서 키와 함께 받는다(저장 위치는 같다) */
export const CASTING_SIZE_KEYS = ["top", "bottom"] as const satisfies readonly SizeKey[];

export interface CastingPrivate {
  sizes: Partial<Record<SizeKey, string>>;
  photos: Partial<Record<PhotoSide, string>>;
}

/** 저장된 값에서 아는 항목만 꺼낸다 */
export function readCastingPrivate(extras: unknown): CastingPrivate {
  const raw = ((extras as Record<string, unknown> | null)?.castingPrivate ?? {}) as {
    sizes?: Record<string, unknown>;
    photos?: Record<string, unknown>;
  };
  return {
    sizes: sanitizeSizes(raw.sizes),
    photos: Object.fromEntries(
      PHOTO_SIDES.flatMap((k) => {
        const v = raw.photos?.[k];
        return typeof v === "string" && v.startsWith("https://") ? [[k, v]] : [];
      })
    ),
  };
}

export function sanitizeSizes(input: unknown): CastingPrivate["sizes"] {
  const src = (input ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    SIZE_KEYS.flatMap((k) => {
      const v = src[k];
      return typeof v === "string" && v.trim() ? [[k, v.trim().slice(0, 12)]] : [];
    })
  );
}

/**
 * 미성년은 사이즈·현재 모습 사진을 받지도 보여주지도 않는다(체중과 같은 원칙).
 * 출생연도가 없으면 성인인지 알 수 없으므로 적을 때까지 잠근다.
 */
export function castingPrivateLocked(a: {
  birthYear?: number | null;
  categories?: readonly string[] | null;
}): "minor" | "noBirthYear" | null {
  if (a.categories?.includes("child") || isMinor(a.birthYear ?? undefined)) return "minor";
  return a.birthYear ? null : "noBirthYear";
}

export const LOCKED_MESSAGE = {
  minor: "미성년자는 보호를 위해 옷·신발 사이즈와 현재 모습 사진을 받지 않아요.",
  noBirthYear: "출생연도를 적고 저장하면 옷·신발 사이즈와 현재 모습 사진을 넣을 수 있어요.",
};
