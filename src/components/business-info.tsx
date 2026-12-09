// 사업자 정보 블록 — 모든 공개 푸터 하단에 공통으로 붙는다. 값은 lib/business.ts.
import { BUSINESS } from "@/lib/business";
import { cn } from "@/lib/utils";

export function BusinessInfo({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-1 text-[11px] leading-relaxed text-white/30", className)}>
      <p>
        상호 {BUSINESS.name}
        <span className="mx-1.5 opacity-50">|</span>
        대표 {BUSINESS.ceo}
        <span className="mx-1.5 opacity-50">|</span>
        사업자등록번호 {BUSINESS.bizNumber}
      </p>
      <p>주소 {BUSINESS.address}</p>
      <p className="pt-1 text-white/25">
        © {new Date().getFullYear()} {BUSINESS.name} · {BUSINESS.brand} · www.xong.co.kr
      </p>
    </div>
  );
}
