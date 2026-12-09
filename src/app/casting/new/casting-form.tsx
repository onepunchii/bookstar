"use client";
// 모집 공고 작성 폼 — 1 작품 정보 → 2 역할(여러 개) → 3 미리보기·등록.
// 검증은 서버와 같은 parseCastingInput 을 그대로 써서, 등록 전에 같은 오류를 미리 보여준다.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import {
  FEE_UNITS,
  GENRES,
  GENRE_LABEL,
  LIMITS,
  MASK,
  PAY_TYPES,
  PAY_TYPE_LABEL,
  POSTER_TYPES,
  POSTER_TYPE_LABEL,
  ROLE_TYPES,
  ROLE_TYPE_LABEL,
  feeText,
  isMinorRole,
  labelOf,
  parseCastingInput,
  roleCriteriaText,
} from "@/lib/casting-options";
import { todayKST } from "@/lib/date";
import { fileToWebP } from "@/lib/image";
import { cn } from "@/lib/utils";

type RoleDraft = {
  key: number;
  title: string;
  roleType: string;
  gender: string;
  ageMin: string;
  ageMax: string;
  heightMin: string;
  heightMax: string;
  headcount: string;
  fee: string;
  feeUnit: string;
  description: string;
};

let seq = 0;
const blankRole = (): RoleDraft => ({
  key: ++seq,
  title: "",
  roleType: "actor",
  gender: "",
  ageMin: "",
  ageMax: "",
  heightMin: "",
  heightMax: "",
  headcount: "1",
  fee: "",
  feeUnit: "total",
  description: "",
});

const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const input =
  "mt-1 w-full rounded-xl bg-neutral-900 px-3.5 py-2.5 text-sm text-white ring-1 ring-white/10 placeholder:text-white/25 focus:outline-none focus:ring-brand-500/60";
const labelCls = "block text-xs font-semibold text-white/60";

function Seg<T extends string>({
  value,
  options,
  labels,
  onChange,
}: {
  value: string;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={cn(
            "premium-ease rounded-full px-3.5 py-1.5 text-[13px] font-medium",
            value === o ? "bg-white text-neutral-900" : "bg-white/5 text-white/60 ring-1 ring-white/10 hover:text-white"
          )}
        >
          {labels[o]}
        </button>
      ))}
    </div>
  );
}

export function CastingForm({ defaultPosterName }: { defaultPosterName: string | null }) {
  const router = useRouter();
  const today = todayKST();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [title, setTitle] = useState("");
  const [posterType, setPosterType] = useState<string>("");
  const [posterName, setPosterName] = useState(defaultPosterName ?? "");
  const [genre, setGenre] = useState<string>("");
  const [payType, setPayType] = useState<string>("");
  const [location, setLocation] = useState("");
  const [shootDates, setShootDates] = useState("");
  const [deadline, setDeadline] = useState(addDays(today, 14));
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [roles, setRoles] = useState<RoleDraft[]>([blankRole()]);
  const [minorConsent, setMinorConsent] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const payload = useMemo(
    () => ({
      title,
      posterType,
      posterName,
      genre,
      payType,
      location,
      shootDates,
      deadline,
      description,
      imageUrl,
      minorConsent,
      roles: roles.map((r) => ({
        title: r.title,
        roleType: r.roleType,
        gender: r.gender || null,
        ageMin: r.ageMin,
        ageMax: r.ageMax,
        heightMin: r.heightMin,
        heightMax: r.heightMax,
        headcount: r.headcount,
        fee: r.fee,
        feeUnit: r.feeUnit,
        description: r.description,
      })),
    }),
    [title, posterType, posterName, genre, payType, location, shootDates, deadline, description, imageUrl, minorConsent, roles]
  );
  const parsed = useMemo(() => parseCastingInput(payload, today), [payload, today]);
  const hasMinor = roles.some((r) => isMinorRole({ ageMax: r.ageMax ? Number(r.ageMax) : null }));
  const masked = parsed.ok && (parsed.value.description ?? "").includes(MASK);

  const patchRole = (key: number, patch: Partial<RoleDraft>) =>
    setRoles((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function pickImage(file: File) {
    setUploading(true);
    setError(null);
    try {
      const webp = await fileToWebP(file);
      const fd = new FormData();
      fd.append("file", webp.blob, webp.fileName);
      const res = await fetch("/api/campaigns/image", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "업로드에 실패했어요");
      setImageUrl(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "업로드에 실패했어요");
    } finally {
      setUploading(false);
    }
  }

  // 단계별 최소 확인 — 다음 단계로 넘어갈 때 해당 단계 항목만 본다
  function next() {
    setError(null);
    if (step === 1) {
      if (!title.trim()) return setError("공고 제목을 입력해주세요");
      if (!posterType) return setError("작성자 유형을 골라주세요");
      if (!genre) return setError("분야를 골라주세요");
      if (!payType) return setError("페이를 유급·협의·무페이 중에서 골라주세요");
      if (!deadline || deadline < today) return setError("마감일은 오늘 이후여야 해요");
      setStep(2);
    } else if (step === 2) {
      if (!parsed.ok) return setError(parsed.error);
      setStep(3);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit() {
    if (!parsed.ok) return setError(parsed.error);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/casting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !data.id) throw new Error(data.error ?? "등록에 실패했어요");
      router.push(`/casting/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "등록에 실패했어요");
      setBusy(false);
    }
  }

  return (
    <div className="mt-8">
      {/* 진행 표시 */}
      <ol className="flex gap-2 text-xs font-semibold">
        {["작품 정보", "역할", "미리보기"].map((s, i) => (
          <li
            key={s}
            className={cn(
              "flex-1 rounded-full py-1.5 text-center",
              step === i + 1 ? "bg-brand-500 text-white" : step > i + 1 ? "bg-white/15 text-white/80" : "bg-white/5 text-white/35"
            )}
          >
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <section className="mt-8 space-y-6">
          <label className={labelCls}>
            공고 제목
            <input
              className={input}
              value={title}
              maxLength={LIMITS.titleMax}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 단편영화 〈여름의 끝〉 주·조연 배우 모집"
            />
          </label>

          <div>
            <span className={labelCls}>작성자 유형</span>
            <Seg value={posterType} options={POSTER_TYPES} labels={POSTER_TYPE_LABEL} onChange={setPosterType} />
          </div>
          <label className={labelCls}>
            회사·단체 이름 <span className="font-normal text-white/30">(선택)</span>
            <input className={input} value={posterName} maxLength={60} onChange={(e) => setPosterName(e.target.value)} placeholder="예: 극단 일점오" />
          </label>

          <div>
            <span className={labelCls}>분야</span>
            <Seg value={genre} options={GENRES} labels={GENRE_LABEL} onChange={setGenre} />
          </div>

          <div>
            <span className={labelCls}>페이</span>
            <Seg value={payType} options={PAY_TYPES} labels={PAY_TYPE_LABEL} onChange={setPayType} />
            {payType === "unpaid" && (
              <p className="mt-2 text-xs text-white/45">무페이 공고는 목록에 &lsquo;무페이&rsquo;로 표시되고 &lsquo;유급만&rsquo; 필터에서 빠져요.</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelCls}>
              장소 <span className="font-normal text-white/30">(선택)</span>
              <input className={input} value={location} maxLength={60} onChange={(e) => setLocation(e.target.value)} placeholder="예: 서울 마포" />
            </label>
            <label className={labelCls}>
              촬영·공연 일정 <span className="font-normal text-white/30">(선택)</span>
              <input className={input} value={shootDates} maxLength={120} onChange={(e) => setShootDates(e.target.value)} placeholder="예: 1월 둘째 주 3회차" />
            </label>
          </div>

          <label className={labelCls}>
            지원 마감일
            <input
              type="date"
              className={cn(input, "[color-scheme:dark]")}
              value={deadline}
              min={today}
              max={addDays(today, LIMITS.maxDeadlineDays)}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </label>

          <label className={labelCls}>
            작품 소개 <span className="font-normal text-white/30">(선택)</span>
            <textarea
              className={cn(input, "min-h-32 resize-y")}
              value={description}
              maxLength={LIMITS.descriptionMax}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="시놉시스, 연출 의도, 촬영 환경 등. 전화번호·이메일·카톡ID는 자동으로 가려져요 — 연락은 XONG 메시지로 해요."
            />
          </label>

          <div>
            <span className={labelCls}>
              대표 이미지 <span className="font-normal text-white/30">(선택 · 포스터나 레퍼런스)</span>
            </span>
            {imageUrl ? (
              <div className="relative mt-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- 업로드 미리보기 */}
                <img src={imageUrl} alt="" className="aspect-[16/9] w-full rounded-xl object-cover ring-1 ring-white/10" />
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white"
                  aria-label="이미지 빼기"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="premium-ease mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 py-8 text-sm text-white/50 hover:border-white/30 hover:text-white">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                {uploading ? "올리는 중…" : "이미지 고르기"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => e.target.files?.[0] && pickImage(e.target.files[0])}
                />
              </label>
            )}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="mt-8 space-y-4">
          {roles.map((r, i) => (
            <div key={r.key} className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-white">역할 {i + 1}</p>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => roles.length < LIMITS.maxRoles && setRoles((rs) => [...rs.slice(0, i + 1), { ...r, key: ++seq, title: "" }, ...rs.slice(i + 1)])}
                    className="rounded-lg p-1.5 text-white/40 hover:bg-white/5 hover:text-white"
                    aria-label="이 역할 복제"
                    title="복제"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  {roles.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRoles((rs) => rs.filter((x) => x.key !== r.key))}
                      className="rounded-lg p-1.5 text-white/40 hover:bg-white/5 hover:text-red-300"
                      aria-label="이 역할 삭제"
                      title="삭제"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 space-y-4">
                <label className={labelCls}>
                  역할 이름
                  <input className={input} value={r.title} maxLength={60} onChange={(e) => patchRole(r.key, { title: e.target.value })} placeholder="예: 주연 — 민준 역" />
                </label>
                <div>
                  <span className={labelCls}>구분</span>
                  <Seg value={r.roleType} options={ROLE_TYPES} labels={ROLE_TYPE_LABEL} onChange={(v) => patchRole(r.key, { roleType: v })} />
                </div>
                <div>
                  <span className={labelCls}>성별</span>
                  <Seg
                    value={r.gender || "any"}
                    options={["any", "male", "female"] as const}
                    labels={{ any: "무관", male: "남", female: "여" }}
                    onChange={(v) => patchRole(r.key, { gender: v === "any" ? "" : v })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <label className={labelCls}>
                    나이 최소
                    <input className={input} inputMode="numeric" value={r.ageMin} onChange={(e) => patchRole(r.key, { ageMin: e.target.value.replace(/\D/g, "") })} placeholder="세" />
                  </label>
                  <label className={labelCls}>
                    나이 최대
                    <input className={input} inputMode="numeric" value={r.ageMax} onChange={(e) => patchRole(r.key, { ageMax: e.target.value.replace(/\D/g, "") })} placeholder="세" />
                  </label>
                  <label className={labelCls}>
                    키 최소
                    <input className={input} inputMode="numeric" value={r.heightMin} onChange={(e) => patchRole(r.key, { heightMin: e.target.value.replace(/\D/g, "") })} placeholder="cm" />
                  </label>
                  <label className={labelCls}>
                    키 최대
                    <input className={input} inputMode="numeric" value={r.heightMax} onChange={(e) => patchRole(r.key, { heightMax: e.target.value.replace(/\D/g, "") })} placeholder="cm" />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <label className={labelCls}>
                    모집 인원
                    <input className={input} inputMode="numeric" value={r.headcount} onChange={(e) => patchRole(r.key, { headcount: e.target.value.replace(/\D/g, "") })} />
                  </label>
                  {payType !== "unpaid" && (
                    <>
                      <label className={labelCls}>
                        출연료(만원){payType === "negotiable" && <span className="font-normal text-white/30"> 선택</span>}
                        <input className={input} inputMode="numeric" value={r.fee} onChange={(e) => patchRole(r.key, { fee: e.target.value.replace(/\D/g, "") })} placeholder="예: 50" />
                      </label>
                      <div>
                        <span className={labelCls}>기준</span>
                        <Seg
                          value={r.feeUnit}
                          options={FEE_UNITS}
                          labels={{ total: "총액", per_session: "회당" }}
                          onChange={(v) => patchRole(r.key, { feeUnit: v })}
                        />
                      </div>
                    </>
                  )}
                </div>
                <label className={labelCls}>
                  캐릭터 설명 <span className="font-normal text-white/30">(선택)</span>
                  <textarea
                    className={cn(input, "min-h-20 resize-y")}
                    value={r.description}
                    maxLength={1000}
                    onChange={(e) => patchRole(r.key, { description: e.target.value })}
                    placeholder="성격, 분위기, 필요한 특기(사투리·악기·운동 등)"
                  />
                </label>
              </div>
            </div>
          ))}

          {roles.length < LIMITS.maxRoles && (
            <button
              type="button"
              onClick={() => setRoles((rs) => [...rs, blankRole()])}
              className="premium-ease flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/15 py-4 text-sm font-semibold text-white/60 hover:border-white/30 hover:text-white"
            >
              <Plus className="h-4 w-4" /> 역할 추가
            </button>
          )}

          {hasMinor && (
            <label className="flex items-start gap-2 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-100 ring-1 ring-amber-500/20">
              <input type="checkbox" checked={minorConsent} onChange={(e) => setMinorConsent(e.target.checked)} className="mt-1" />
              <span>
                만 19세 미만 역할이 있어요. 촬영·공연 시 <b>보호자(법정대리인) 동의</b>를 받고, 보호자 동행과
                청소년 근로시간 규정을 지킬게요.
              </span>
            </label>
          )}
        </section>
      )}

      {step === 3 && parsed.ok && (
        <section className="mt-8 space-y-4">
          <div className="rounded-2xl bg-white/[0.03] p-5 ring-1 ring-white/10">
            <p className="text-xs text-white/40">
              {labelOf(GENRE_LABEL, parsed.value.genre)} · {labelOf(PAY_TYPE_LABEL, parsed.value.payType)} · 마감{" "}
              {parsed.value.deadline}
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">{parsed.value.title}</h2>
            <p className="mt-0.5 text-sm text-white/50">
              {labelOf(POSTER_TYPE_LABEL, parsed.value.posterType)}
              {parsed.value.posterName && ` · ${parsed.value.posterName}`}
            </p>
            {parsed.value.description && (
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-white/75">{parsed.value.description}</p>
            )}
            {masked && (
              <p className="mt-2 text-xs text-amber-300">본문의 연락처는 위처럼 가려져서 올라가요.</p>
            )}
          </div>
          <ul className="space-y-2">
            {parsed.value.roles.map((r, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 rounded-xl bg-white/[0.03] px-4 py-3 text-sm ring-1 ring-white/10">
                <span className="min-w-0">
                  <span className="font-semibold text-white">{r.title}</span>
                  <span className="ml-2 text-white/45">
                    {roleCriteriaText(r)} · {r.headcount}명
                  </span>
                </span>
                <span className="shrink-0 text-white/70">{feeText(parsed.value.payType, r.fee, r.feeUnit)}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-relaxed text-white/40">
            등록하면 공개 게시판에 바로 올라가요. 지원자는 공고 상세의 &lsquo;지원자 관리&rsquo;에서 볼 수 있어요.
            오디션비·교육비 등 금전 요구는 금지되며, 신고되면 공고가 내려가요.
          </p>
        </section>
      )}

      {error && <p className="mt-6 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      <div className="mt-8 flex justify-between gap-3">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setStep((s) => (s - 1) as 1 | 2);
            }}
            className="premium-ease rounded-full px-5 py-3 text-sm font-semibold text-white/60 hover:text-white"
          >
            이전
          </button>
        ) : (
          <span />
        )}
        {step < 3 ? (
          <button
            type="button"
            onClick={next}
            className="premium-ease rounded-full bg-white px-6 py-3 text-sm font-bold text-neutral-900 hover:bg-white/90"
          >
            다음
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="premium-ease inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-6 py-3 text-sm font-bold text-white hover:bg-brand-400 disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} 공고 등록
          </button>
        )}
      </div>
    </div>
  );
}
