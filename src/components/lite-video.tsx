"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { parseVideo } from "@/lib/video-embed";
import type { ArtistVideo } from "@/lib/types";

// 대표 영상 — 처음엔 썸네일만, 누르면 그 자리에서 재생(유튜브).
// 화면을 열 때 플레이어를 미리 불러오지 않아 폰에서도 가볍다. 영상 파일은 우리 서버에 두지 않는다.
// 인스타·틱톡은 임베드가 무거워 원본으로 보낸다.
const KIND_LABEL = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", other: "영상" } as const;

export function LiteVideoGrid({ videos }: { videos: ArtistVideo[] }) {
  const items = videos.flatMap((v) => {
    const meta = parseVideo(v.url);
    return meta ? [{ meta, title: v.title }] : [];
  });
  if (!items.length) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map((v, i) => (
        <LiteVideo key={`${v.meta.href}-${i}`} meta={v.meta} title={v.title} />
      ))}
    </div>
  );
}

function LiteVideo({ meta, title }: { meta: NonNullable<ReturnType<typeof parseVideo>>; title?: string }) {
  const [playing, setPlaying] = useState(false);
  const label = title || `${KIND_LABEL[meta.kind]} 영상`;

  const face = (
    <>
      {meta.thumbnail ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={meta.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-xs font-bold uppercase tracking-wider text-white/35">
          {KIND_LABEL[meta.kind]}
        </span>
      )}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition-transform group-hover:scale-110">
          <Play className="ml-0.5 h-5 w-5 fill-current" />
        </span>
      </span>
    </>
  );

  return (
    <div className="adv-card overflow-hidden rounded-2xl">
      <div className="relative aspect-video bg-black">
        {playing && meta.embedUrl ? (
          <iframe
            src={`${meta.embedUrl}?autoplay=1&playsinline=1&rel=0`}
            title={label}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 h-full w-full"
          />
        ) : meta.embedUrl ? (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={`${label} 재생`}
            className="group absolute inset-0"
          >
            {face}
          </button>
        ) : (
          <a
            href={meta.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            aria-label={`${label} ${KIND_LABEL[meta.kind]}에서 보기`}
            className="group absolute inset-0"
          >
            {face}
          </a>
        )}
      </div>
      {title && <p className="truncate px-4 py-3 text-sm font-medium text-white/80">{title}</p>}
    </div>
  );
}
