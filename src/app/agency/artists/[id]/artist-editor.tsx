"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipMulti } from "@/components/ui/chip-multi";
import { Input, Label, Textarea } from "@/components/ui/input";
import { RepeatRows } from "@/components/ui/repeat-rows";
import { Segmented } from "@/components/ui/segmented";
import { VisibilityToggle } from "@/components/ui/visibility-toggle";
import { YearInput } from "@/components/ui/year-input";
import { useT } from "@/lib/i18n/client";
import { normalizeSlug, validateSlug } from "@/lib/slug";
import { fileToWebP, type WebPResult } from "@/lib/image";
import { profileCompleteness } from "@/lib/profile";
import {
  CASTING_FIELDS,
  creditTypesFor,
  EVENT_TYPES,
  LANGUAGE_LEVELS,
  LINK_TYPES,
  MAX_REGIONS,
  REGIONS,
  SKILL_LEVELS,
  SKILL_SUGGESTIONS,
  CHANNEL_PLATFORMS,
  specFieldsFor,
  usesCasting,
  usesChannels,
  usesHeight,
  usesWeight,
} from "@/lib/profile-fields";
import {
  STAFF_GROUPS,
  TALENT_CATEGORIES,
  type Artist,
  type ArtistCategory,
  type ArtistChannel,
  type ArtistCredit,
  type ArtistLanguage,
  type ArtistLink,
  type ArtistSkill,
  type ArtistVideo,
  type FieldVisibility,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ImagePlus,
  Plus,
  X,
} from "lucide-react";
import { FieldBlock } from "./field-block";
import { CurrentPhotos } from "./current-photos";
import {
  CASTING_SIZE_KEYS,
  LOCKED_MESSAGE,
  SIZE_LABEL,
  castingPrivateLocked,
  readCastingPrivate,
  type CastingPrivate,
} from "@/lib/casting-private";
import { PROFILE_THEMES, themeOf } from "@/lib/profile-themes";

// 카테고리별 추천 태그 — 뭘 적을지 모를 때 클릭으로 바로 추가.
const TAG_SUGGESTIONS: Record<ArtistCategory, string[]> = {
  idol: ["축제", "행사", "팬미팅", "라이브공연", "브랜드모델", "예능", "댄스"],
  actor: ["광고촬영", "브랜드모델", "화보", "행사", "토크쇼", "내레이션"],
  model: ["화보", "런웨이", "광고촬영", "브랜드모델", "SNS협업", "피팅"],
  mc: ["행사MC", "기업행사", "시상식", "결혼식", "쇼호스트", "진행"],
  influencer: ["유튜브출연", "SNS협업", "제품리뷰", "라이브커머스", "브이로그", "챌린지"],
  athlete: ["행사", "강연", "광고촬영", "브랜드모델", "원포인트레슨"],
  speaker: ["강연", "세미나", "기업특강", "동기부여", "북토크", "패널토론"],
  musician: ["라이브공연", "축제", "버스킹", "OST", "작사작곡", "행사"],
  dancer: ["안무", "뮤직비디오", "공연", "챌린지", "백업댄서", "행사"],
  voice: ["내레이션", "더빙", "애니메이션", "광고", "오디오북", "게임"],
  comedian: ["행사MC", "예능", "유튜브출연", "기업행사", "레크리에이션"],
  extra: ["영화", "드라마", "광고촬영", "뮤직비디오", "당일가능"],
  child: ["광고촬영", "드라마", "영화", "화보", "보호자동행"],
  director: ["단편영화", "광고", "뮤직비디오", "다큐", "유튜브콘텐츠", "연극"],
  assistant_director: ["스케줄링", "현장진행", "콘티", "광고", "영화"],
  producer: ["기획", "예산관리", "광고", "유튜브콘텐츠", "공연제작"],
  writer: ["시나리오", "광고카피", "구성작가", "웹드라마", "희곡"],
  cinematographer: ["시네마카메라", "드론", "짐벌", "광고", "뮤직비디오"],
  lighting: ["영화조명", "광고조명", "공연조명", "장비보유"],
  sound: ["동시녹음", "믹싱", "현장음향", "공연음향", "장비보유"],
  photographer: ["스틸", "프로필촬영", "화보", "행사촬영", "제품촬영"],
  art: ["세트", "소품", "공간연출", "미술감독"],
  stylist: ["의상", "스타일링", "광고", "화보", "시대극"],
  makeup: ["헤어", "메이크업", "특수분장", "웨딩", "현장상주"],
  editor: ["편집", "숏폼", "광고", "유튜브", "예고편"],
  vfx: ["색보정", "합성", "모션그래픽", "3D", "DI"],
  composer: ["OST", "광고음악", "편곡", "사운드디자인", "음악감독"],
  choreographer: ["안무창작", "뮤직비디오", "공연", "챌린지", "레슨"],
  casting_director: ["캐스팅", "오디션진행", "배우매칭", "광고"],
};
const COMMON_TAGS = ["기업행사", "신년회", "브랜드협업", "지방가능", "당일확정"];

/** 편집 중인 값 — 블록이 접히면 DOM에서 사라지므로 FormData가 아니라 상태로 든다 */
type Draft = {
  name: string;
  groupName: string;
  tagline: string;
  nameLocalized: Record<string, string>;
  categories: ArtistCategory[];
  gender?: "male" | "female" | "group";
  birthYear?: number;
  tags: string[];
  budgetMin?: number;
  budgetMax?: number;
  acceptedEventTypes: string[];
  activeRegions: string[];
  minLeadDays?: number;
  languages: ArtistLanguage[];
  channels: ArtistChannel[];
  careerStartYear?: number;
  credits: ArtistCredit[];
  bio: string;
  skills: ArtistSkill[];
  videos: ArtistVideo[];
  instagram: string;
  youtube: string;
  links: ArtistLink[];
  heightCm?: number;
  weightKg?: number;
  fieldVisibility: Record<string, FieldVisibility>;
  /** 카테고리 전용 스펙 — profileExtras.spec */
  spec: Record<string, unknown>;
  /** 옷·신발 사이즈 — 지원한 공고의 담당자에게만 보인다 */
  sizes: CastingPrivate["sizes"];
  /** 공개 프로필 테마 — profileExtras.theme */
  theme: string;
  presetFee?: number;
  presetIncludes: string;
  presetNote: string;
  agencyRate?: number;
};

export function ArtistEditor({
  artist,
  scope = "agency",
}: {
  artist: Artist;
  /** creator = 본인 셀프 편집 — 단가·분배율 같은 운영값은 소속사가 정하므로 숨긴다 */
  scope?: "agency" | "creator";
}) {
  const isCreator = scope === "creator";
  const t = useT();

  const [draft, setDraft] = useState<Draft>(() => ({
    name: artist.name,
    groupName: artist.groupName ?? "",
    tagline: artist.tagline ?? "",
    nameLocalized: artist.nameLocalized ?? {},
    categories: artist.categories,
    gender: artist.gender,
    birthYear: artist.birthYear,
    tags: artist.tags,
    budgetMin: artist.budgetRange[0] || undefined,
    budgetMax: artist.budgetRange[1] || undefined,
    acceptedEventTypes: artist.acceptedEventTypes ?? [],
    activeRegions: artist.activeRegions ?? [],
    minLeadDays: artist.minLeadDays,
    languages: artist.languages ?? [],
    channels: artist.channels ?? [],
    careerStartYear: artist.careerStartYear,
    credits: artist.credits ?? [],
    bio: artist.bio ?? "",
    skills: artist.skills ?? [],
    videos: artist.videos ?? [],
    instagram: artist.instagram ?? "",
    youtube: artist.youtube ?? "",
    links: artist.links ?? [],
    heightCm: artist.heightCm,
    weightKg: artist.weightKg,
    fieldVisibility: artist.fieldVisibility ?? {},
    spec: ((artist.profileExtras?.spec ?? {}) as Record<string, unknown>),
    sizes: readCastingPrivate(artist.profileExtras).sizes,
    theme: themeOf(artist.profileExtras),
    presetFee: artist.quotePreset?.baseFee,
    presetIncludes: artist.quotePreset?.includes ?? "",
    presetNote: artist.quotePreset?.note ?? "",
    agencyRate:
      artist.defaultAgencyRate !== undefined
        ? Math.round(artist.defaultAgencyRate * 100)
        : undefined,
  }));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  const router = useRouter();
  // 저장하지 않은 변경 — 마지막 저장본(baseline)과 다르면 저장 바에 표시하고, 창을 닫을 때 묻는다.
  // 예전엔 저장 결과가 화면 맨 위에만 떠서, 아래에서 저장을 누르면 된 건지 안 된 건지 알 수 없었다.
  const [baseline, setBaseline] = useState(() => JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== baseline;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const [tagInput, setTagInput] = useState("");
  // 주소(@슬러그) — 명함·QR·미디어킷에 박히는 영구 식별자라 별도 상태로 다룬다
  const [slugInput, setSlugInput] = useState(artist.slug);
  const [slugState, setSlugState] = useState<
    "idle" | "checking" | "ok" | "taken" | "invalid"
  >("idle");
  const checkSlug = async (v: string) => {
    const next = normalizeSlug(v);
    setSlugInput(next);
    if (!next || next === artist.slug) return setSlugState("idle");
    if (validateSlug(next)) return setSlugState("invalid");
    setSlugState("checking");
    try {
      const r = await fetch(`/api/artists/slug-check?slug=${encodeURIComponent(next)}`);
      const j = (await r.json()) as { available?: boolean };
      setSlugState(j.available ? "ok" : "taken");
    } catch {
      setSlugState("idle");
    }
  };
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // 사진은 별도 저장 모델(슬롯 즉시 업로드)이라 draft에 넣지 않는다
  // 대표 1 + 갤러리 8 — 1인 기획사에게 이 페이지가 사실상 홈페이지라 포트폴리오 분량이 필요하다
  const PHOTO_SLOTS = 9;
  const [photos, setPhotos] = useState<(WebPResult | null)[]>(
    () => Array(PHOTO_SLOTS).fill(null)
  );
  const [converting, setConverting] = useState<number | null>(null);
  const [savedUrls, setSavedUrls] = useState<(string | undefined)[]>(() => [
    artist.imageUrl,
    ...Array.from({ length: PHOTO_SLOTS - 1 }, (_, i) => artist.galleryUrls?.[i]),
  ]);
  const [currentPhotos, setCurrentPhotos] = useState(
    () => readCastingPrivate(artist.profileExtras).photos
  );
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  const handlePhoto = async (idx: number, file: File | undefined | null) => {
    if (!file) return;
    setConverting(idx);
    try {
      const result = await fileToWebP(file);
      setPhotos((prev) => prev.map((p, i) => (i === idx ? result : p)));
      setUploadingIdx(idx);
      setCoverError(null);
      try {
        const fd = new FormData();
        fd.append("slug", artist.slug);
        fd.append("slot", String(idx));
        fd.append("file", result.blob, result.fileName);
        const res = await fetch("/api/artists/photo", { method: "POST", body: fd });
        if (!res.ok) throw new Error(await res.text());
        const data = (await res.json()) as { url: string };
        setSavedUrls((prev) => prev.map((u, i) => (i === idx ? data.url : u)));
      } catch {
        setCoverError(t("agency.artistEditor.photoSaveError"));
      } finally {
        setUploadingIdx(null);
      }
    } finally {
      setConverting(null);
    }
  };

  // 완성도는 저장된 값이 아니라 편집 중인 draft 기준이어야 즉시 보상이 생긴다
  const { score, items } = useMemo(
    () =>
      profileCompleteness({
        ...artist,
        ...draft,
        imageUrl: savedUrls[0],
        budgetRange: [draft.budgetMin ?? 0, draft.budgetMax ?? 0],
      } as Artist),
    [artist, draft, savedUrls]
  );

  // 첫 진입에 펼쳐진 블록은 1~2장 — 미완 항목이 있는 첫 블록만 연다
  const firstTodo = items.find((i) => !i.done)?.block ?? "head";
  const [open, setOpen] = useState<Record<string, boolean>>({ [firstTodo]: true });
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const jumpTo = (id: string) => {
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() =>
      document.getElementById(`blk-${id}`)?.scrollIntoView({ block: "start", behavior: "smooth" })
    );
  };

  const cats = draft.categories;
  const creditTypes = useMemo(() => creditTypesFor(cats), [cats]);
  const showHeight = usesHeight(cats);
  const showWeight = usesWeight(cats);
  const showChannels = usesChannels(cats);
  const showCasting = usesCasting(cats);
  const privateLocked = castingPrivateLocked(draft);
  const specGroups = useMemo(() => specFieldsFor(cats), [cats]);
  const setSpec = (key: string, v: unknown) =>
    setDraft((d) => ({ ...d, spec: { ...d.spec, [key]: v } }));

  const vis = (k: string): FieldVisibility =>
    draft.fieldVisibility[k] ?? (k === "weight" ? "private" : "public");
  const setVis = (k: string, v: FieldVisibility) =>
    set("fieldVisibility", { ...draft.fieldVisibility, [k]: v });
  const visLabels: Record<FieldVisibility, string> = {
    public: t("agency.visibility.public"),
    members: t("agency.visibility.members"),
    private: t("agency.visibility.private"),
  };

  // 함수형 업데이트 — 렌더 클로저의 cats를 읽으면 같은 틱의 두 번째 토글이
  // 첫 번째를 덮어쓴다(칩을 빠르게 연달아 누르면 변경이 사라짐).
  const toggleCategory = (c: ArtistCategory) =>
    setDraft((d) => ({
      ...d,
      categories: d.categories.includes(c)
        ? d.categories.filter((x) => x !== c)
        : [...d.categories, c],
    }));
  /** 대표 카테고리 — categories[0]이 JSON-LD·메타데이터·관련 아티스트를 결정한다 */
  const makePrimary = (c: ArtistCategory) =>
    setDraft((d) => ({
      ...d,
      categories: [c, ...d.categories.filter((x) => x !== c)],
    }));

  const addTag = () => {
    const v = tagInput.trim();
    setDraft((d) =>
      v && !d.tags.includes(v) ? { ...d, tags: [...d.tags, v] } : d
    );
    setTagInput("");
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/artists/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: artist.slug,
          newSlug: slugState === "ok" ? slugInput : undefined,
          name: draft.name.trim() || undefined,
          groupName: draft.groupName.trim() || null,
          tagline: draft.tagline,
          nameLocalized: draft.nameLocalized,
          categories: cats,
          gender: draft.gender ?? null,
          birthYear: draft.birthYear ?? null,
          tags: draft.tags,
          acceptedEventTypes: draft.acceptedEventTypes,
          activeRegions: draft.activeRegions,
          minLeadDays: draft.minLeadDays ?? null,
          languages: draft.languages.filter((l) => l.lang.trim()),
          // 분야를 바꿔 칸이 숨겨져도 이미 적은 값은 지우지 않는다(undefined = 건드리지 않음).
          // 예전엔 null 을 보내서, 분야를 잠깐 바꿨다 저장하면 키·채널 실적이 조용히 사라졌다.
          channels: showChannels
            ? draft.channels.filter((c) => c.platform)
            : undefined,
          careerStartYear: draft.careerStartYear ?? null,
          credits: draft.credits.filter((c) => c.title.trim()),
          bio: draft.bio,
          skills: draft.skills.filter((s) => s.name.trim()),
          videos: draft.videos.filter((v) => v.url.trim()),
          instagram: draft.instagram.trim() || null,
          youtube: draft.youtube.trim() || null,
          links: draft.links.filter((l) => l.url.trim()),
          heightCm: showHeight ? (draft.heightCm ?? null) : undefined,
          weightKg: showWeight ? (draft.weightKg ?? null) : undefined,
          fieldVisibility: draft.fieldVisibility,
          profileExtras: {
            ...(artist.profileExtras ?? {}),
            spec: draft.spec,
            theme: draft.theme,
          },
          castingSizes: draft.sizes,
          ...(isCreator
            ? {}
            : {
                // 비운 칸은 null 로 보내야 지워진다(undefined 면 서버가 옛 값을 그대로 둔다)
                budgetMin: draft.budgetMin ?? null,
                budgetMax: draft.budgetMax ?? null,
                presetFee: draft.presetFee ?? null,
                presetIncludes: draft.presetIncludes.trim() || null,
                presetNote: draft.presetNote.trim() || null,
                defaultAgencyRateBp:
                  draft.agencyRate === undefined
                    ? undefined
                    : Math.round(draft.agencyRate * 100),
              }),
        }),
      });
      if (!res.ok) {
        // 서버가 이유를 주면(분야 미선택·주소 중복·권한 없음) 그대로 보여준다 — 뭉뚱그린 "실패"로는 고칠 수가 없다
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error ?? "");
      }
      const j = (await res.json()) as { slug?: string };
      setBaseline(JSON.stringify(draft));
      setSaved(true);
      setTimeout(() => setSaved(false), 4000);
      // 편집기 URL이 slug 기반이라 주소를 바꿨으면 새 주소로 옮겨야 한다
      if (j.slug && j.slug !== artist.slug) {
        window.location.replace(
          isCreator ? "/me/profile" : `/agency/artists/${j.slug}`
        );
      } else {
        router.refresh(); // 목록·대시보드로 돌아갔을 때 옛 값이 보이지 않게 서버 화면을 다시 받는다
      }
    } catch (e) {
      const reason = e instanceof Error && e.message ? e.message : "";
      setSaveError(
        reason ? `${t("agency.artistEditor.saveError")} (${reason})` : t("agency.artistEditor.saveError")
      );
    } finally {
      setSaving(false);
    }
  };

  const sum = (...parts: (string | number | undefined | null | false)[]) =>
    parts.filter(Boolean).join(" · ");

  return (
    // data-noswipe — 편집 중 좌우 스와이프로 다른 탭에 튕겨 입력이 날아가는 것을 막는다
    <div data-noswipe>
      <Link
        href={isCreator ? "/me" : "/agency/artists"}
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-neutral-500 hover:text-neutral-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />{" "}
        {isCreator ? t("me.profile.back") : t("agency.artistEditor.backToList")}
      </Link>

      {saved && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700">
          <CheckCircle2 className="h-4 w-4" /> {t("agency.artistEditor.savedNotice")}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {/* ── 0. 홈페이지 테마 ── */}
          <div id="blk-theme">
            <FieldBlock
              title={t("agency.block.theme")}
              hint={t("agency.block.themeHint")}
              summary={PROFILE_THEMES.find((x) => x.id === draft.theme)?.label}
              done
              open={!!open.theme}
              onToggle={() => toggle("theme")}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {PROFILE_THEMES.map((th) => {
                  const active = draft.theme === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => set("theme", th.id)}
                      className={cn(
                        "premium-ease rounded-xl border-2 p-3 text-left",
                        active
                          ? "border-brand-500 bg-brand-50"
                          : "border-neutral-200 hover:border-neutral-300"
                      )}
                    >
                      {/* 스와치 — 지면·잉크·강조 세 색이 그 테마의 전부다 */}
                      <span
                        className="flex h-14 w-full overflow-hidden rounded-lg"
                        aria-hidden
                      >
                        {th.swatch.map((c) => (
                          <span key={c} className="flex-1" style={{ background: c }} />
                        ))}
                      </span>
                      <span className="mt-2 block text-sm font-bold">{th.label}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-neutral-500">
                        {th.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-neutral-400">
                {t("agency.block.themeNotice")}
              </p>
            </FieldBlock>
          </div>

          {/* ── 1. 프로필 헤드 ── */}
          <div id="blk-head">
            <FieldBlock
              title={t("agency.block.head")}
              hint={t("agency.block.headHint")}
              summary={sum(draft.name, draft.tagline)}
              done={Boolean(savedUrls[0] && draft.tagline.length >= 10)}
              open={!!open.head}
              onToggle={() => toggle("head")}
            >
              {/* 사진 — 슬롯마다 즉시 업로드(별도 저장 모델) */}
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Label>{t("agency.artistEditor.photosTitle")}</Label>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold text-brand-700">
                    {t("agency.artistEditor.webpBadge")}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-3">
                  {Array.from({ length: PHOTO_SLOTS }, (_, idx) => {
                    const photo = photos[idx];
                    const isCover = idx === 0;
                    const previewSrc = photo?.dataUrl ?? savedUrls[idx];
                    return (
                      <label
                        key={idx}
                        className={cn(
                          "relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl transition-colors aspect-square",
                          isCover && "col-span-2 row-span-2",
                          photo
                            ? "ring-1 ring-neutral-200"
                            : "border-2 border-dashed border-neutral-300 text-neutral-400 hover:border-brand-500 hover:text-brand-600",
                          converting === idx && "opacity-60"
                        )}
                      >
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handlePhoto(idx, e.target.files?.[0])}
                        />
                        {previewSrc ? (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={previewSrc}
                              alt=""
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                            {uploadingIdx === idx && (
                              <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-bold text-white">
                                {t("agency.artistEditor.saving")}
                              </span>
                            )}
                            {uploadingIdx !== idx && savedUrls[idx] && (
                              <span className="absolute right-1.5 top-1.5 rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                {isCover
                                  ? t("agency.artistEditor.coverApplied")
                                  : t("agency.artistEditor.savedBadge")}
                              </span>
                            )}
                          </>
                        ) : converting === idx ? (
                          <span className="text-xs font-semibold text-neutral-500">
                            {t("agency.artistEditor.convertingLabel")}
                          </span>
                        ) : isCover ? (
                          <>
                            <Camera className="h-6 w-6" />
                            <span className="mt-2 text-xs font-semibold">
                              {t("agency.artistEditor.coverUpload")}
                            </span>
                          </>
                        ) : (
                          <ImagePlus className="h-5 w-5" />
                        )}
                      </label>
                    );
                  })}
                </div>
                {coverError && (
                  <p className="mt-2 text-xs font-semibold text-red-600">{coverError}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-neutral-100 pt-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="name">{t("agency.artistEditor.stageName")}</Label>
                  <Input
                    id="name"
                    value={draft.name}
                    onChange={(e) => set("name", e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="group">{t("agency.artistEditor.groupName")}</Label>
                  <Input
                    id="group"
                    value={draft.groupName}
                    onChange={(e) => set("groupName", e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="slug">{t("agency.artistEditor.address")}</Label>
                <div className="flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 focus-within:border-brand-500">
                  <span className="shrink-0 text-sm text-neutral-400">
                    xong.co.kr/@
                  </span>
                  <input
                    id="slug"
                    value={slugInput}
                    onChange={(e) => checkSlug(e.target.value)}
                    className="h-10 flex-1 bg-transparent text-sm focus:outline-none"
                  />
                </div>
                <p className="mt-1.5 text-xs text-neutral-400">
                  {slugState === "checking" && t("agency.artistEditor.slugChecking")}
                  {slugState === "ok" && (
                    <span className="font-semibold text-brand-600">
                      {t("agency.artistEditor.slugOk")}
                    </span>
                  )}
                  {slugState === "taken" && (
                    <span className="font-semibold text-red-600">
                      {t("agency.artistEditor.slugTaken")}
                    </span>
                  )}
                  {slugState === "invalid" && (
                    <span className="font-semibold text-red-600">
                      {t("agency.artistEditor.slugInvalid")}
                    </span>
                  )}
                  {slugState === "idle" && t("agency.artistEditor.slugHint")}
                </p>
              </div>
              <div>
                <Label htmlFor="tagline">{t("agency.artistEditor.tagline")}</Label>
                <Input
                  id="tagline"
                  value={draft.tagline}
                  onChange={(e) => set("tagline", e.target.value)}
                />
                <p className="mt-1 text-xs text-neutral-400">
                  {t("agency.artistEditor.taglineHint")}
                </p>
              </div>
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-neutral-500">
                  {t("agency.artistEditor.localizedNames")}
                </summary>
                <p className="mb-2 mt-1 text-xs text-neutral-400">
                  {t("agency.artistEditor.localizedNamesHint")}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["en", "English", "Rescene"],
                      ["ja", "日本語", "リセンヌ"],
                      ["zh-TW", "繁體中文", "麗聲"],
                      ["th", "ไทย", "รีเซเนอ"],
                    ] as const
                  ).map(([loc, langLabel, ph]) => (
                    <div key={loc}>
                      <Label className="text-xs text-neutral-400">{langLabel}</Label>
                      <Input
                        placeholder={ph}
                        value={draft.nameLocalized[loc] ?? ""}
                        onChange={(e) =>
                          set("nameLocalized", {
                            ...draft.nameLocalized,
                            [loc]: e.target.value,
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </details>
            </FieldBlock>
          </div>

          {/* ── 2. 정체성 ── */}
          <div id="blk-identity">
            <FieldBlock
              title={t("agency.block.identity")}
              hint={t("agency.block.identityHint")}
              summary={sum(
                cats.map((c) => t(`category.${c}`)).join(", "),
                draft.gender && t(`profile.gender.${draft.gender}`),
                draft.birthYear && `${draft.birthYear}`
              )}
              done={cats.length > 0}
              open={!!open.identity}
              onToggle={() => toggle("identity")}
            >
              <div>
                <Label>{t("agency.artistEditor.categoryLabel")}</Label>
                {/* 출연자·스태프 묶음별로 — 29개를 한 줄로 늘어놓으면 찾기 어렵다 */}
                <div className="space-y-3">
                  {[
                    { label: t("category.kind.talent"), items: [...TALENT_CATEGORIES] as ArtistCategory[] },
                    ...STAFF_GROUPS.map((g) => ({
                      label: `${t("category.kind.staff")} · ${g.label}`,
                      items: g.items as ArtistCategory[],
                    })),
                  ].map((g) => (
                    <div key={g.label}>
                      <p className="mb-1.5 text-xs font-semibold text-neutral-400">{g.label}</p>
                      <div className="flex flex-wrap gap-2">
                        {g.items.map((c) => {
                    const on = cats.includes(c);
                    const primary = cats[0] === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleCategory(c)}
                        className={cn(
                          "flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                          on
                            ? "bg-brand-500 text-white"
                            : "border border-neutral-200 text-neutral-600 hover:border-brand-500"
                        )}
                      >
                        {on && <Check className="h-3 w-3" />}
                        {t(`category.${c}`)}
                        {primary && (
                          <span className="ml-0.5 rounded bg-white/25 px-1 text-[10px] font-bold">
                            {t("agency.artistEditor.primaryBadge")}
                          </span>
                        )}
                      </button>
                    );
                  })}
                      </div>
                    </div>
                  ))}
                </div>
                {cats.length > 1 && (
                  <p className="mt-2 text-xs text-neutral-400">
                    {t("agency.artistEditor.primaryHint")}{" "}
                    {cats.slice(1).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => makePrimary(c)}
                        className="mr-1.5 font-semibold text-brand-600 hover:underline"
                      >
                        {t(`category.${c}`)}
                      </button>
                    ))}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label>{t("profile.spec.gender")}</Label>
                  <Segmented
                    allowClear
                    value={draft.gender}
                    onChange={(v) => set("gender", v)}
                    options={[
                      { value: "male" as const, label: t("profile.gender.male") },
                      { value: "female" as const, label: t("profile.gender.female") },
                      { value: "group" as const, label: t("profile.gender.group") },
                    ]}
                  />
                </div>
                <div>
                  <Label htmlFor="birthYear">{t("profile.spec.birthYear")}</Label>
                  <YearInput
                    id="birthYear"
                    value={draft.birthYear}
                    onChange={(v) => set("birthYear", v)}
                    placeholder="1996"
                    badge={
                      draft.birthYear
                        ? t("agency.artistEditor.ageBadge", {
                            n: new Date().getFullYear() - draft.birthYear + 1,
                          })
                        : undefined
                    }
                  />
                </div>
              </div>
            </FieldBlock>
          </div>

          {/* ── 3. 태그 ── */}
          <div id="blk-tags">
            <FieldBlock
              title={t("agency.block.tags")}
              hint={t("agency.block.tagsHint")}
              summary={draft.tags.join(", ")}
              done={draft.tags.length >= 3}
              open={!!open.tags}
              onToggle={() => toggle("tags")}
            >
              <div className="flex flex-wrap gap-2">
                {draft.tags.map((tag) => (
                  <span
                    key={tag}
                    className="flex items-center gap-1 rounded-full bg-neutral-100 px-3 py-1.5 text-sm font-medium"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, tags: d.tags.filter((x) => x !== tag) }))
                      }
                      className="text-neutral-400 hover:text-neutral-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder={t("agency.artistEditor.tagPlaceholder")}
                />
                <Button type="button" variant="outline" onClick={addTag}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[...new Set([...cats.flatMap((c) => TAG_SUGGESTIONS[c] ?? []), ...COMMON_TAGS])]
                  .filter((s) => !draft.tags.includes(s))
                  .slice(0, 12)
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, tags: [...d.tags, s] }))}
                      className="rounded-full border border-dashed border-neutral-300 px-2.5 py-1 text-xs text-neutral-500 hover:border-brand-500 hover:text-brand-600"
                    >
                      + {s}
                    </button>
                  ))}
              </div>
            </FieldBlock>
          </div>

          {/* ── 4. 섭외 조건 ── */}
          <div id="blk-booking">
            <FieldBlock
              title={t("agency.block.booking")}
              hint={t("agency.block.bookingHint")}
              summary={sum(
                draft.budgetMin && `${draft.budgetMin}~${draft.budgetMax ?? ""}만원`,
                draft.activeRegions.join("/"),
                draft.acceptedEventTypes.join("/")
              )}
              done={Boolean(draft.budgetMin) && draft.activeRegions.length > 0}
              open={!!open.booking}
              onToggle={() => toggle("booking")}
            >
              {!isCreator && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="budget-min">{t("agency.artistEditor.budgetMin")}</Label>
                  <Input
                    id="budget-min"
                    inputMode="numeric"
                    value={draft.budgetMin ?? ""}
                    onChange={(e) =>
                      set("budgetMin", Number(e.target.value.replace(/[^0-9]/g, "")) || undefined)
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="budget-max">{t("agency.artistEditor.budgetMax")}</Label>
                  <Input
                    id="budget-max"
                    inputMode="numeric"
                    value={draft.budgetMax ?? ""}
                    onChange={(e) =>
                      set("budgetMax", Number(e.target.value.replace(/[^0-9]/g, "")) || undefined)
                    }
                  />
                </div>
              </div>
              )}
              <div>
                <Label>{t("profile.spec.eventTypes")}</Label>
                <ChipMulti
                  options={EVENT_TYPES}
                  value={draft.acceptedEventTypes}
                  onChange={(v) => set("acceptedEventTypes", v)}
                />
              </div>
              <div>
                <Label>{t("profile.spec.regions")}</Label>
                <ChipMulti
                  options={REGIONS}
                  value={draft.activeRegions}
                  onChange={(v) => set("activeRegions", v)}
                  max={MAX_REGIONS}
                />
              </div>
              <div>
                <Label>{t("profile.spec.leadTime")}</Label>
                <div className="flex flex-wrap items-center gap-2">
                  {[3, 7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => set("minLeadDays", draft.minLeadDays === d ? undefined : d)}
                      className={cn(
                        "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                        draft.minLeadDays === d
                          ? "bg-brand-500 text-white"
                          : "border border-neutral-200 text-neutral-600 hover:border-brand-500"
                      )}
                    >
                      {t("profile.spec.leadTimeValue", { n: d })}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label>{t("profile.spec.languages")}</Label>
                <RepeatRows<ArtistLanguage>
                  value={draft.languages}
                  onChange={(v) => set("languages", v)}
                  blank={() => ({ lang: "" })}
                  max={5}
                  addLabel={t("agency.artistEditor.addRow")}
                  renderRow={(row, update) => (
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={row.lang}
                        onChange={(e) => update({ lang: e.target.value })}
                        placeholder={t("agency.artistEditor.langPlaceholder")}
                        className="w-32"
                      />
                      <Segmented
                        allowClear
                        value={row.level}
                        onChange={(v) => update({ level: v })}
                        options={LANGUAGE_LEVELS.map((l) => ({
                          value: l.value,
                          label: t(`profile.langLevel.${l.value}`),
                        }))}
                      />
                    </div>
                  )}
                />
              </div>
            </FieldBlock>
          </div>

          {/* ── 5. 커리어 ── */}
          <div id="blk-career">
            <FieldBlock
              title={t("agency.block.career")}
              hint={t("agency.block.careerHint")}
              summary={sum(
                draft.credits.length && t("agency.artistEditor.creditCount", { n: draft.credits.length }),
                draft.skills.map((s) => s.name).slice(0, 3).join("/")
              )}
              done={draft.credits.length >= 2 && draft.bio.length >= 30}
              open={!!open.career}
              onToggle={() => toggle("career")}
            >
              <div>
                <Label htmlFor="careerStart">{t("profile.spec.career")}</Label>
                <YearInput
                  id="careerStart"
                  value={draft.careerStartYear}
                  onChange={(v) => set("careerStartYear", v)}
                  placeholder="2019"
                  badge={
                    draft.careerStartYear
                      ? t("agency.artistEditor.careerBadge", {
                          n: Math.max(new Date().getFullYear() - draft.careerStartYear, 0),
                        })
                      : undefined
                  }
                />
              </div>
              <div>
                <Label>{t("profile.credits.heading")}</Label>
                <RepeatRows<ArtistCredit>
                  value={draft.credits}
                  onChange={(v) => set("credits", v)}
                  blank={() => ({ type: creditTypes[0] ?? "", title: "" })}
                  max={30}
                  reorderable
                  addLabel={t("agency.artistEditor.addRow")}
                  emptyHint={t("agency.artistEditor.creditsHint")}
                  renderRow={(row, update) => (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <select
                          value={row.type}
                          onChange={(e) => update({ type: e.target.value })}
                          className="h-10 w-28 shrink-0 rounded-lg border border-neutral-300 bg-white px-2 text-sm"
                        >
                          {creditTypes.map((ct) => (
                            <option key={ct} value={ct}>
                              {ct}
                            </option>
                          ))}
                        </select>
                        <Input
                          inputMode="numeric"
                          maxLength={4}
                          value={row.year ?? ""}
                          onChange={(e) =>
                            update({
                              year: Number(e.target.value.replace(/[^0-9]/g, "")) || undefined,
                            })
                          }
                          placeholder="2026"
                          className="w-20"
                        />
                        <Input
                          value={row.title}
                          onChange={(e) => update({ title: e.target.value })}
                          placeholder={t("agency.artistEditor.creditTitle")}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          value={row.role ?? ""}
                          onChange={(e) => update({ role: e.target.value })}
                          placeholder={t("agency.artistEditor.creditRole")}
                        />
                        <button
                          type="button"
                          onClick={() => update({ highlighted: !row.highlighted })}
                          className={cn(
                            "shrink-0 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors",
                            row.highlighted
                              ? "bg-brand-500 text-white"
                              : "border border-neutral-200 text-neutral-400 hover:border-brand-500"
                          )}
                        >
                          ★ {t("agency.artistEditor.highlight")}
                        </button>
                      </div>
                    </div>
                  )}
                />
              </div>
              <div>
                <Label htmlFor="bio">{t("profile.about.heading")}</Label>
                <Textarea
                  id="bio"
                  rows={5}
                  value={draft.bio}
                  onChange={(e) => set("bio", e.target.value)}
                  placeholder={t("agency.artistEditor.bioPlaceholder")}
                />
              </div>
              <div>
                <Label>{t("profile.spec.skills")}</Label>
                <RepeatRows<ArtistSkill>
                  value={draft.skills}
                  onChange={(v) => set("skills", v)}
                  blank={() => ({ name: "" })}
                  max={12}
                  addLabel={t("agency.artistEditor.addRow")}
                  renderRow={(row, update) => (
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={row.name}
                        onChange={(e) => update({ name: e.target.value })}
                        placeholder={t("agency.artistEditor.skillPlaceholder")}
                        className="w-36"
                      />
                      <Segmented
                        allowClear
                        value={row.level}
                        onChange={(v) => update({ level: v })}
                        options={SKILL_LEVELS.map((l) => ({
                          value: l.value,
                          label: t(`profile.skillLevel.${l.value}`),
                        }))}
                      />
                    </div>
                  )}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SKILL_SUGGESTIONS.flatMap((g) => g.items)
                    .filter((s) => !draft.skills.some((x) => x.name === s))
                    .slice(0, 10)
                    .map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            skills: [...d.skills.filter((x) => x.name), { name: s }],
                          }))
                        }
                        className="rounded-full border border-dashed border-neutral-300 px-2.5 py-1 text-xs text-neutral-500 hover:border-brand-500 hover:text-brand-600"
                      >
                        + {s}
                      </button>
                    ))}
                </div>
              </div>
            </FieldBlock>
          </div>

          {/* ── 6. 미디어 ── */}
          <div id="blk-media">
            <FieldBlock
              title={t("agency.block.media")}
              hint={t("agency.block.mediaHint")}
              summary={sum(
                draft.instagram,
                draft.youtube,
                draft.videos.length && t("agency.artistEditor.videoCount", { n: draft.videos.length })
              )}
              done={draft.videos.length > 0}
              open={!!open.media}
              onToggle={() => toggle("media")}
            >
              <div>
                <Label>{t("profile.videos.heading")}</Label>
                <RepeatRows<ArtistVideo>
                  value={draft.videos}
                  onChange={(v) => set("videos", v)}
                  blank={() => ({ url: "" })}
                  max={3}
                  addLabel={t("agency.artistEditor.addRow")}
                  renderRow={(row, update) => (
                    <div className="space-y-2">
                      <Input
                        value={row.url}
                        onChange={(e) => update({ url: e.target.value })}
                        placeholder="https://youtube.com/watch?v=..."
                      />
                      <Input
                        value={row.title ?? ""}
                        onChange={(e) => update({ title: e.target.value })}
                        placeholder={t("agency.artistEditor.videoTitle")}
                      />
                    </div>
                  )}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="instagram">{t("agency.artistEditor.instagram")}</Label>
                  <Input
                    id="instagram"
                    value={draft.instagram}
                    onChange={(e) => set("instagram", e.target.value)}
                    placeholder="@handle"
                  />
                </div>
                <div>
                  <Label htmlFor="youtube">{t("agency.artistEditor.youtube")}</Label>
                  <Input
                    id="youtube"
                    value={draft.youtube}
                    onChange={(e) => set("youtube", e.target.value)}
                    placeholder="@channel"
                  />
                </div>
              </div>
              {showChannels && (
                <div>
                  <Label>{t("profile.channels.heading")}</Label>
                  <p className="mb-2 text-xs text-neutral-400">
                    {t("agency.artistEditor.channelsHint")}
                  </p>
                  <RepeatRows<ArtistChannel>
                    value={draft.channels}
                    onChange={(v) => set("channels", v)}
                    blank={() => ({ platform: "instagram", source: "self" })}
                    max={6}
                    addLabel={t("agency.artistEditor.addRow")}
                    renderRow={(row, update) => (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <select
                            value={row.platform}
                            onChange={(e) => update({ platform: e.target.value })}
                            className="h-10 w-32 shrink-0 rounded-lg border border-neutral-300 bg-white px-2 text-sm"
                          >
                            {CHANNEL_PLATFORMS.map((pl) => (
                              <option key={pl.value} value={pl.value}>
                                {pl.label}
                              </option>
                            ))}
                          </select>
                          <Input
                            value={row.handle ?? ""}
                            onChange={(e) => update({ handle: e.target.value })}
                            placeholder="@handle"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <Input
                            inputMode="numeric"
                            value={row.followers ?? ""}
                            onChange={(e) =>
                              update({
                                followers:
                                  Number(e.target.value.replace(/[^0-9]/g, "")) ||
                                  undefined,
                              })
                            }
                            placeholder={t("profile.channels.followers")}
                          />
                          <Input
                            inputMode="numeric"
                            value={row.avgViews ?? ""}
                            onChange={(e) =>
                              update({
                                avgViews:
                                  Number(e.target.value.replace(/[^0-9]/g, "")) ||
                                  undefined,
                              })
                            }
                            placeholder={t("agency.artistEditor.avgViews")}
                          />
                          <Input
                            inputMode="decimal"
                            value={row.engagementRate ?? ""}
                            onChange={(e) =>
                              update({
                                engagementRate:
                                  Number(e.target.value.replace(/[^0-9.]/g, "")) ||
                                  undefined,
                              })
                            }
                            placeholder={t("profile.channels.engagement")}
                          />
                        </div>
                      </div>
                    )}
                  />
                </div>
              )}

              <div>
                <Label>{t("agency.artistEditor.externalLinks")}</Label>
                <RepeatRows<ArtistLink>
                  value={draft.links}
                  onChange={(v) => set("links", v)}
                  blank={() => ({ type: "homepage", url: "" })}
                  max={5}
                  addLabel={t("agency.artistEditor.addRow")}
                  renderRow={(row, update) => (
                    <div className="flex gap-2">
                      <select
                        value={row.type}
                        onChange={(e) => update({ type: e.target.value })}
                        className="h-10 w-32 shrink-0 rounded-lg border border-neutral-300 bg-white px-2 text-sm"
                      >
                        {LINK_TYPES.map((l) => (
                          <option key={l.value} value={l.value}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                      <Input
                        value={row.url}
                        onChange={(e) => update({ url: e.target.value })}
                        placeholder="https://"
                      />
                    </div>
                  )}
                />
              </div>
            </FieldBlock>
          </div>

          {/* ── 7. 전문 스펙 — 선택한 카테고리에만 나타난다(유니온 1장, 카드 N장 아님) ── */}
          {specGroups.length > 0 && (
            <div id="blk-specialty">
              <FieldBlock
                title={t("agency.block.specialty")}
                hint={t("agency.block.specialtyHint")}
                summary={specGroups
                  .flatMap((g) => g.fields)
                  .map((f) => {
                    const v = draft.spec[f.key];
                    const txt = Array.isArray(v) ? v.join("/") : v == null ? "" : String(v);
                    return txt ? `${f.label} ${txt}` : "";
                  })
                  .filter(Boolean)
                  .join(" · ")}
                done={specGroups
                  .flatMap((g) => g.fields)
                  .some((f) => {
                    const v = draft.spec[f.key];
                    return Array.isArray(v) ? v.length > 0 : Boolean(v);
                  })}
                open={!!open.specialty}
                onToggle={() => toggle("specialty")}
              >
                {specGroups.map((g) => (
                  <div key={g.category} className="space-y-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      {t(`category.${g.category}`)}
                    </p>
                    {g.fields.map((f) => (
                      <div key={f.key}>
                        <Label>{f.label}</Label>
                        {f.ui === "chips" && (
                          <ChipMulti
                            options={f.options ?? []}
                            value={(draft.spec[f.key] as string[]) ?? []}
                            onChange={(v) => setSpec(f.key, v)}
                          />
                        )}
                        {f.ui === "segmented" && (
                          <Segmented
                            allowClear
                            value={draft.spec[f.key] as string | undefined}
                            onChange={(v) => setSpec(f.key, v)}
                            options={(f.options ?? []).map((o) => ({ value: o, label: o }))}
                          />
                        )}
                        {f.ui === "number" && (
                          <Input
                            inputMode="numeric"
                            value={(draft.spec[f.key] as number | undefined) ?? ""}
                            onChange={(e) =>
                              setSpec(
                                f.key,
                                Number(e.target.value.replace(/[^0-9]/g, "")) || undefined
                              )
                            }
                            className="w-32"
                          />
                        )}
                        {f.ui === "text" && (
                          <Input
                            value={(draft.spec[f.key] as string | undefined) ?? ""}
                            onChange={(e) => setSpec(f.key, e.target.value)}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </FieldBlock>
            </div>
          )}

          {/* ── 7. 신체 정보 — 출연자 전 분야(스태프 제외). 체중은 배우·모델만 ── */}
          {showHeight && (
            <div id="blk-body">
              <FieldBlock
                title={t("agency.block.body")}
                hint={t("agency.block.bodyHint")}
                summary={sum(
                  draft.heightCm && `${draft.heightCm}cm`,
                  draft.weightKg && `${draft.weightKg}kg`,
                  !privateLocked && draft.sizes.shoe && `${SIZE_LABEL.shoe} ${draft.sizes.shoe}`
                )}
                done={Boolean(draft.heightCm)}
                open={!!open.body}
                onToggle={() => toggle("body")}
              >
                <p className="rounded-lg bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-500">
                  {t("agency.block.bodyNotice")}
                </p>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label htmlFor="heightCm">{t("profile.spec.height")}</Label>
                    <Input
                      id="heightCm"
                      inputMode="numeric"
                      value={draft.heightCm ?? ""}
                      onChange={(e) =>
                        set("heightCm", Number(e.target.value.replace(/[^0-9]/g, "")) || undefined)
                      }
                      placeholder="165"
                    />
                  </div>
                  <VisibilityToggle
                    value={vis("height")}
                    onChange={(v) => setVis("height", v)}
                    labels={visLabels}
                  />
                </div>
                {showWeight && (
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <Label htmlFor="weightKg">{t("profile.spec.weight")}</Label>
                      <Input
                        id="weightKg"
                        inputMode="numeric"
                        value={draft.weightKg ?? ""}
                        onChange={(e) =>
                          set("weightKg", Number(e.target.value.replace(/[^0-9]/g, "")) || undefined)
                        }
                        placeholder="52"
                      />
                    </div>
                    <VisibilityToggle
                      value={vis("weight")}
                      onChange={(v) => setVis("weight", v)}
                      labels={visLabels}
                    />
                  </div>
                )}
                {/* 발 사이즈 — 의상·신발 협찬 준비용. 옷 사이즈와 같은 원칙으로 지원한 공고의 담당자에게만 보인다 */}
                <div>
                  <Label htmlFor="size-shoe">
                    {SIZE_LABEL.shoe} <span className="font-normal text-neutral-400">(mm)</span>
                  </Label>
                  {privateLocked ? (
                    <p className="mt-1 rounded-lg bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-500">
                      {LOCKED_MESSAGE[privateLocked]}
                    </p>
                  ) : (
                    <>
                      <Input
                        id="size-shoe"
                        inputMode="numeric"
                        maxLength={12}
                        value={draft.sizes.shoe ?? ""}
                        onChange={(e) =>
                          set("sizes", { ...draft.sizes, shoe: e.target.value.replace(/[^0-9.]/g, "") })
                        }
                        placeholder="250"
                      />
                      <p className="mt-1 text-xs text-neutral-400">
                        공개 프로필에는 나오지 않아요. 지원한 공고의 담당자에게만 보여요.
                      </p>
                    </>
                  )}
                </div>
              </FieldBlock>
            </div>
          )}

          {/* ── 캐스팅 정보 — 앞쪽은 공개, 사이즈·현재 모습은 지원한 공고의 담당자에게만 ── */}
          {showCasting && (
            <div id="blk-casting">
              <FieldBlock
                title="캐스팅 정보"
                hint="가능한 배역과 사이즈, 현재 모습"
                summary={sum(
                  ...CASTING_FIELDS.map((f) => ((draft.spec[f.key] as string[]) ?? []).join("/")),
                  ...CASTING_SIZE_KEYS.map((k) => draft.sizes[k] && `${SIZE_LABEL[k]} ${draft.sizes[k]}`)
                )}
                done={CASTING_FIELDS.some((f) => ((draft.spec[f.key] as string[]) ?? []).length > 0)}
                open={!!open.casting}
                onToggle={() => toggle("casting")}
              >
                {CASTING_FIELDS.map((f) => (
                  <div key={f.key}>
                    <Label>{f.label}</Label>
                    <ChipMulti
                      options={f.options ?? []}
                      value={(draft.spec[f.key] as string[]) ?? []}
                      onChange={(v) => setSpec(f.key, v)}
                    />
                  </div>
                ))}
                <p className="rounded-lg bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-500">
                  {privateLocked
                    ? LOCKED_MESSAGE[privateLocked]
                    : "아래 사이즈와 현재 모습 사진은 공개 프로필에 나오지 않아요. 지원한 공고의 담당자에게만 보여요."}
                </p>
                {!privateLocked && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      {CASTING_SIZE_KEYS.map((k) => (
                        <div key={k}>
                          <Label htmlFor={`size-${k}`}>{SIZE_LABEL[k]}</Label>
                          <Input
                            id={`size-${k}`}
                            maxLength={12}
                            value={draft.sizes[k] ?? ""}
                            onChange={(e) => set("sizes", { ...draft.sizes, [k]: e.target.value })}
                            placeholder={{ top: "105", bottom: "34" }[k]}
                          />
                        </div>
                      ))}
                    </div>
                    <CurrentPhotos
                      slug={artist.slug}
                      photos={currentPhotos}
                      onChange={(side, url) => setCurrentPhotos((p) => ({ ...p, [side]: url }))}
                    />
                  </>
                )}
              </FieldBlock>
            </div>
          )}

          {/* ── 8. 내부 운영값 — 공개되지 않음. 단가·분배율은 소속사가 정한다 ── */}
          {!isCreator && (
          <div id="blk-internal">
            <FieldBlock
              title={t("agency.block.internal")}
              hint={t("agency.block.internalHint")}
              summary={sum(draft.presetFee && `${draft.presetFee}만원`, draft.presetIncludes)}
              open={!!open.internal}
              onToggle={() => toggle("internal")}
            >
              <p className="rounded-lg bg-neutral-100 p-3 text-xs font-semibold text-neutral-600">
                {t("agency.block.internalNotice")}
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="preset-fee">{t("agency.artistEditor.baseFee")}</Label>
                  <Input
                    id="preset-fee"
                    inputMode="numeric"
                    value={draft.presetFee ?? ""}
                    onChange={(e) =>
                      set("presetFee", Number(e.target.value.replace(/[^0-9]/g, "")) || undefined)
                    }
                  />
                </div>
                <div>
                  <Label htmlFor="preset-rate">{t("agency.artistEditor.agencyRate")}</Label>
                  <Input
                    id="preset-rate"
                    inputMode="numeric"
                    value={draft.agencyRate ?? ""}
                    onChange={(e) =>
                      set("agencyRate", Number(e.target.value.replace(/[^0-9]/g, "")) || undefined)
                    }
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="preset-includes">{t("agency.artistEditor.includes")}</Label>
                <Input
                  id="preset-includes"
                  value={draft.presetIncludes}
                  onChange={(e) => set("presetIncludes", e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="preset-note">{t("agency.artistEditor.conditionNote")}</Label>
                <Textarea
                  id="preset-note"
                  rows={3}
                  value={draft.presetNote}
                  onChange={(e) => set("presetNote", e.target.value)}
                />
              </div>
            </FieldBlock>
          </div>
          )}

          {saveError && (
            <p className="text-sm font-semibold text-red-600">{saveError}</p>
          )}
        </div>

        {/* ── 완성도 사이드바 ── */}
        <div>
          <Card className="sticky top-24 p-6">
            <h3 className="text-sm font-bold text-neutral-500">
              {t("agency.artistEditor.completeness")}
            </h3>
            <p className="mt-2 text-3xl font-black tabular-nums">
              {score}
              <span className="text-base font-semibold text-neutral-400">%</span>
            </p>
            <div className="mt-2 h-2 rounded-full bg-neutral-100">
              <div
                className="h-2 rounded-full bg-brand-500 transition-all"
                style={{ width: `${score}%` }}
              />
            </div>
            <ul className="mt-4 space-y-1">
              {items.map((item) => (
                <li key={item.key}>
                  <button
                    type="button"
                    onClick={() => jumpTo(item.block)}
                    className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left text-sm hover:bg-neutral-50"
                  >
                    <span
                      className={cn(
                        "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full",
                        item.done ? "bg-brand-500 text-white" : "bg-neutral-100 text-neutral-300"
                      )}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                    <span className={item.done ? "text-neutral-700" : "text-neutral-400"}>
                      {t(`agency.completeness.${item.key}`)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-4 rounded-xl bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-500">
              {t("agency.artistEditor.completenessHint")}
            </p>
          </Card>
        </div>
      </div>

      {/* ── 저장 바 — 모바일에서도 항상 닿는다 ── */}
      <div className="sticky bottom-0 -mx-4 mt-4 flex items-center gap-3 overflow-x-auto hide-scrollbar border-t border-neutral-100 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-4">
        <Button size="lg" type="button" onClick={save} disabled={saving}>
          {saving ? t("agency.artistEditor.saving") : t("agency.artistEditor.saveCta")}
        </Button>
        {/* 저장 결과는 누른 자리에서 보여야 한다 — 맨 위 안내만으로는 아래에서 저장한 사람이 못 본다 */}
        <span aria-live="polite" className="shrink-0 text-xs font-semibold">
          {saveError ? (
            <span className="text-red-600">{t("agency.artistEditor.saveFailedShort")}</span>
          ) : saved ? (
            <span className="inline-flex items-center gap-1 text-brand-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> {t("agency.artistEditor.savedShort")}
            </span>
          ) : dirty ? (
            <span className="text-amber-600">{t("agency.artistEditor.unsaved")}</span>
          ) : null}
        </span>
        <Button
          size="lg"
          variant="outline"
          type="button"
          onClick={() => window.open(`/@${artist.slug}`, "_blank")}
        >
          {t("agency.artistEditor.previewPublic")}
        </Button>
        <Button
          size="lg"
          variant="outline"
          type="button"
          onClick={() => window.open(`/p/${artist.slug}/kit`, "_blank")}
        >
          {t("profile.kitCta")}
        </Button>
      </div>
    </div>
  );
}
