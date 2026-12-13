"use client";

import { useState } from "react";
import { AlertCircle, ExternalLink } from "lucide-react";

// 앱 안 브라우저(카카오톡·인스타 등) — 카카오 인증 중 다른 브라우저로 튕겨 로그인이 끊기기 쉽다
export type InAppBrowser = "kakaotalk" | "android" | "ios" | null;

export function LoginHelp({
  error,
  inApp,
  url,
}: {
  error: string | null;
  inApp: InAppBrowser;
  url: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!error && !inApp) return null;

  const openExternal = () => {
    if (inApp === "kakaotalk") {
      window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
    } else if (inApp === "android") {
      const u = new URL(url);
      window.location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;end`;
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("이 주소를 복사해 Safari에 붙여넣어 주세요", url);
    }
  };

  return (
    <div
      role={error ? "alert" : undefined}
      className="mb-4 rounded-2xl border border-neutral-200 bg-white p-4 text-left"
    >
      {error && (
        <p className="flex items-start gap-2 text-sm font-bold text-neutral-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
          {error === "AccessDenied"
            ? "카카오 로그인이 취소됐어요. 다시 시도해 주세요."
            : "로그인이 끝나지 않았어요. 아래 버튼으로 다시 시도해 주세요."}
        </p>
      )}
      {inApp ? (
        <>
          <p className="mt-1 text-xs leading-relaxed text-neutral-500">
            {inApp === "kakaotalk" ? "카카오톡" : "앱"} 안에서 열린 화면이에요. 이 화면에서는 카카오 인증
            뒤 로그인이 끊길 수 있어요. {inApp === "ios" ? "Safari" : "기본 브라우저"}에서 열어 로그인해 주세요.
          </p>
          {inApp === "ios" ? (
            <button
              type="button"
              onClick={copy}
              className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-300 text-sm font-bold text-neutral-900 hover:border-neutral-900"
            >
              {copied ? "주소 복사됨 · Safari에 붙여넣어 주세요" : "주소 복사하기"}
            </button>
          ) : (
            <button
              type="button"
              onClick={openExternal}
              className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-300 text-sm font-bold text-neutral-900 hover:border-neutral-900"
            >
              <ExternalLink className="h-4 w-4" /> 기본 브라우저로 열기
            </button>
          )}
        </>
      ) : (
        error && (
          <p className="mt-1 text-xs leading-relaxed text-neutral-500">
            계속 안 되면 로그인 버튼을 한 번만 누르고 카카오 화면이 끝날 때까지 기다려 주세요. 다른
            브라우저(Chrome·Safari)에서 시도해도 돼요.
          </p>
        )
      )}
    </div>
  );
}
