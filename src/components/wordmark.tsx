import Image from "next/image";
import { cn } from "@/lib/utils";

// xong 워드마크 — 로고 파일 xong1.webp + "1.5" (운영사 일점오 협동조합).
// 원본 838 × 229 (~3.66:1). 1.5는 X와 같은 브랜드 오렌지, 높이에 비례해 붙는다.
interface WordmarkProps {
  height?: number;
  className?: string;
  priority?: boolean;
}

export function Wordmark({
  height = 22,
  className,
  priority = false,
}: WordmarkProps) {
  const width = Math.round((height * 838) / 229);
  return (
    <span
      className={cn("inline-flex select-none items-end", className)}
      style={{ height, gap: Math.round(height * 0.18) }}
    >
      <Image
        src="/xong1.webp"
        alt="xong 1.5 · eXperience ON"
        width={width}
        height={height}
        priority={priority}
        style={{ height, width }}
      />
      <span
        aria-hidden
        className="font-black tracking-tight text-brand-500"
        style={{ fontSize: Math.round(height * 0.72), lineHeight: 0.8 }}
      >
        1.5
      </span>
    </span>
  );
}
