import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { auth } from "@/auth";

// 수집 로봇만. 링크 미리보기(facebookexternalhit·kakaotalk-scrap·twitterbot)는 막지 않는다.
const CRAWLER_RE =
  /googlebot|google-extended|googleother|bingbot|yeti|daumoa|gptbot|oai-searchbot|claudebot|perplexitybot|meta-externalagent|meta-webindexer|amazonbot|applebot|bytespider|petalbot|semrush|ahrefs|mj12bot|dotbot|yandex|baiduspider|ccbot|dataforseo|crawler|spider/i;
const FILTER_KEYS = ["kind", "budget", "age", "region", "q"];

// 페이지 보호만 미들웨어로(미인증 → /login 리다이렉트).
// 쓰기 API는 각 라우트에서 401을 반환한다(fetch가 리다이렉트를 성공으로 오인하지 않게).
export function middleware(req: NextRequest, ev: NextFetchEvent) {
  if (req.nextUrl.pathname === "/artists") {
    // 필터 조합(분야×예산×나이×지역)은 로봇에게 끝없는 미로다 — 화면을 만들지 않고 여기서 끝낸다.
    const filtered = FILTER_KEYS.some((k) => req.nextUrl.searchParams.has(k));
    if (filtered && CRAWLER_RE.test(req.headers.get("user-agent") ?? ""))
      return new NextResponse(null, {
        status: 410,
        headers: { "x-robots-tag": "noindex" },
      });
    return NextResponse.next();
  }
  return (auth as unknown as (r: NextRequest, e: NextFetchEvent) => Response)(req, ev);
}

export const config = {
  matcher: ["/agency/:path*", "/me/:path*", "/artists"],
};
