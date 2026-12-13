import Link from "next/link";
import { headers } from "next/headers";
import { captureError } from "@/lib/error-log";
import { LoginHelp, type InAppBrowser } from "./login-help";
import { auth, signIn, signOut } from "@/auth";
import { EulaConsent } from "@/components/eula-consent";
import { Wordmark } from "@/components/wordmark";

export const metadata = {
  title: "로그인 · xong",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const { callbackUrl, error } = await searchParams;
  const session = await auth();
  const redirectTo = callbackUrl || "/agency";

  // 앱 안 브라우저 감지 — 카카오 인증 후 다른 브라우저로 돌아가 로그인이 끊기는 주원인
  const ua = (await headers()).get("user-agent") ?? "";
  const inApp: InAppBrowser = /KAKAOTALK/i.test(ua)
    ? "kakaotalk"
    : /Instagram|FBAN|FBAV|NAVER\(inapp|Line\/|DaumApps|everytimeApp|Threads/i.test(ua)
      ? /iPhone|iPad|iPod/i.test(ua)
        ? "ios"
        : "android"
      : null;
  const errorCode = error ? error.replace(/[^A-Za-z]/g, "").slice(0, 40) || "Default" : null;
  if (errorCode) {
    // 어떤 환경에서 실패하는지 남긴다(원인은 auth logger 가 따로 기록)
    await captureError({
      source: "auth",
      message: `[login] 실패 화면 error=${errorCode}${inApp ? ` inApp=${inApp}` : ""}`,
      url: "/login",
      method: "GET",
      userAgent: ua.slice(0, 300),
    });
  }
  const retryUrl = `https://www.xong.co.kr/login${callbackUrl ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-neutral-50 px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Link href="/" aria-label="xong 홈">
            <Wordmark height={28} />
          </Link>
          <p className="text-sm text-neutral-500">
            소속사·크리에이터 콘솔에 로그인하세요
          </p>
        </div>

        {!session?.user && <LoginHelp error={errorCode} inApp={inApp} url={retryUrl} />}

        {session?.user ? (
          <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 text-center">
            <p className="text-sm text-neutral-600">
              <span className="font-bold text-neutral-900">
                {session.user.name ?? session.user.email ?? "사용자"}
              </span>
              님으로 로그인됨
            </p>
            <Link
              href={redirectTo}
              className="flex h-11 items-center justify-center rounded-xl bg-brand-500 text-sm font-bold text-white"
            >
              콘솔로 이동
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button
                type="submit"
                className="text-xs font-semibold text-neutral-400 hover:text-neutral-700"
              >
                로그아웃
              </button>
            </form>
          </div>
        ) : (
          <form
            action={async () => {
              "use server";
              await signIn("kakao", { redirectTo });
            }}
          >
            {/* EULA 동의 체크 전에는 제출 비활성 — App Store 1.2 */}
            <EulaConsent label="카카오로 3초 만에 로그인" redirectTo={redirectTo} />
          </form>
        )}

        <p className="mt-6 text-center text-xs text-neutral-400">
          <Link href="/terms" className="underline">
            이용약관
          </Link>{" "}
          ·{" "}
          <Link href="/privacy" className="underline">
            개인정보처리방침
          </Link>
        </p>
      </div>
    </div>
  );
}
