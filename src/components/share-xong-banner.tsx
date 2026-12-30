"use client";

import { useState } from "react";
import { Check, Link2, Send, Share2 } from "lucide-react";
import { Wordmark } from "@/components/wordmark";
import { useT } from "@/lib/i18n/client";
import { SITE } from "@/lib/site";

// 메인 "xong 공유하기" 배너 — 써 본 사람이 주변 소속사·광고주·크리에이터에게 링크를 건네게 한다.
// 폰은 기기 공유 시트(카톡·문자·인스타 DM 등)를 열고, 공유 시트가 없는 곳(PC·안드로이드 웹뷰)은 링크를 복사한다.
// 링크에 utm 을 붙여 공유로 들어온 방문을 따로 셀 수 있게 한다.
const SHARE_URL = `${SITE.url}/?utm_source=share&utm_medium=home_banner&utm_campaign=share_xong`;

export function ShareXongBanner() {
  const t = useT();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
    } catch {
      // 클립보드 권한이 막힌 브라우저 — 숨은 입력칸으로 한 번 더 시도
      const el = document.createElement("textarea");
      el.value = SHARE_URL;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand("copy");
      } finally {
        el.remove();
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: t("home.share.shareTitle"),
          text: t("home.share.shareText"),
          url: SHARE_URL,
        });
        return;
      } catch (e) {
        // 사용자가 시트를 닫은 것 — 복사로 넘기지 않는다
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await copy();
  };

  return (
    <section
      aria-labelledby="share-xong-title"
      className="relative isolate overflow-hidden rounded-[1.75rem] bg-[#101012] ring-1 ring-white/[0.08]"
    >
      {/* 배경 — 브랜드 오렌지 빛이 오른쪽 위에서 번진다 */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-brand-500/35 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-brand-400/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.05] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:18px_18px]"
      />

      <div className="relative grid items-center gap-8 px-6 py-8 sm:px-10 sm:py-10 md:grid-cols-[1.15fr_1fr]">
        {/* 왼쪽 — 문구와 버튼 */}
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-[11px] font-bold tracking-wide text-brand-300 ring-1 ring-white/10">
            <Share2 className="h-3 w-3" />
            {t("home.share.eyebrow")}
          </span>
          <h2
            id="share-xong-title"
            className="display-kr mt-4 text-2xl font-black leading-tight text-white sm:text-[2rem]"
          >
            {t("home.share.titlePre")}
            <br />
            <span className="bg-gradient-to-r from-brand-400 to-brand-500 bg-clip-text text-transparent">
              {t("home.share.titleAccent")}
            </span>
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/55">
            {t("home.share.desc")}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={share}
              className="premium-ease inline-flex h-12 items-center gap-2 rounded-full bg-brand-500 px-6 text-sm font-bold text-white shadow-[0_8px_30px_rgba(255,90,0,0.35)] hover:-translate-y-0.5 hover:bg-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#101012]"
            >
              <Send className="h-4 w-4" />
              {t("home.share.cta")}
            </button>
            <button
              type="button"
              onClick={copy}
              aria-live="polite"
              className="premium-ease inline-flex h-12 items-center gap-2 rounded-full bg-white/[0.06] px-5 text-sm font-semibold text-white/85 ring-1 ring-white/15 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-brand-400" />
                  {t("home.share.copied")}
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" />
                  {t("home.share.copy")}
                </>
              )}
            </button>
          </div>
        </div>

        {/* 오른쪽 — 받는 사람 채팅방에 뜰 링크 미리보기를 미리 보여준다 */}
        <div aria-hidden className="relative mx-auto hidden w-full max-w-[19rem] sm:block">
          <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-500 px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">
            {t("home.share.bubble")}
          </div>
          <div className="mt-2.5 overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/10 backdrop-blur">
            <div className="relative flex h-28 items-center justify-center bg-gradient-to-br from-[#1c1c20] via-[#141416] to-[#2a1408]">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(255,90,0,0.35),transparent_60%)]" />
              <Wordmark height={30} className="relative" />
            </div>
            <div className="px-4 py-3">
              <p className="truncate text-[13px] font-bold text-white">{SITE.fullName}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/50">
                {t("home.share.previewDesc")}
              </p>
              <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wider text-white/30">
                xong.co.kr
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-white/35">
            <span className="flex -space-x-1.5">
              {["bg-brand-500", "bg-amber-400", "bg-rose-400"].map((c) => (
                <span key={c} className={`h-4 w-4 rounded-full ring-2 ring-[#101012] ${c}`} />
              ))}
            </span>
            {t("home.share.social")}
          </div>
        </div>
      </div>
    </section>
  );
}
