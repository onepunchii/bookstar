import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // 로그인 뒤 앱 화면·비공개 데이터는 색인 차단
        disallow: [
          "/agency",
          "/me",
          "/requests",
          // 슬래시 필수 — robots는 접두사 매칭이라 "/booking"은 공개 SEO 랜딩인
          // /booking-topic/*(=/섭외/*의 리라이트 대상)까지 함께 막아버린다.
          "/booking/",
          "/recommend",
          "/d/", // 데일리 시트 공유 링크
          "/api/",
          // 목록 필터 조합 — 분야(category)만 색인한다. 나머지는 조합이 수천 개라 로봇이 끝없이 돈다.
          "/artists?*kind=",
          "/artists?*budget=",
          "/artists?*age=",
          "/artists?*region=",
          "/artists?*q=",
          "/admin", // 관리자 — 크롤 예산 낭비·URL 노출 방지
        ],
      },
      // 검색 노출에 도움이 안 되는 수집 로봇 — 전체 글을 훑으며 DB·서버 비용만 만든다. (구글·네이버·다음·빙과 AI 검색은 막지 않는다)
      { userAgent: ["AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "BLEXBot", "DataForSeoBot", "Bytespider", "PetalBot", "Amazonbot", "CCBot", "meta-externalagent"], disallow: "/" },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
