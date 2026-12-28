"use client";

import { useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { Label } from "@/components/ui/input";
import {
  PHOTO_SIDES,
  PHOTO_SIDE_LABEL,
  type CastingPrivate,
  type PhotoSide,
} from "@/lib/casting-private";
import { fileToWebP } from "@/lib/image";
import { cn } from "@/lib/utils";

// 현재 모습 사진 4장 — 고르면 바로 저장된다(아래 저장 단추와 무관).
export function CurrentPhotos({
  slug,
  photos,
  onChange,
}: {
  slug: string;
  photos: CastingPrivate["photos"];
  onChange: (side: PhotoSide, url: string | undefined) => void;
}) {
  const [busy, setBusy] = useState<PhotoSide | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (side: PhotoSide, request: () => Promise<Response>) => {
    if (busy) return;
    setBusy(side);
    setError(null);
    try {
      const res = await request();
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok) throw new Error(data.error);
      onChange(side, data.url);
    } catch (e) {
      setError((e instanceof Error && e.message) || "사진을 저장하지 못했어요. 다시 해주세요.");
    } finally {
      setBusy(null);
    }
  };

  const upload = (side: PhotoSide, file?: File) =>
    file &&
    run(side, async () => {
      const img = await fileToWebP(file, 1200).catch(() => {
        throw new Error("이 사진은 열 수 없어요. JPG나 PNG 사진으로 골라주세요.");
      });
      const fd = new FormData();
      fd.append("slug", slug);
      fd.append("side", side);
      fd.append("file", img.blob, img.fileName);
      return fetch("/api/artists/current-photo", { method: "POST", body: fd });
    });

  const remove = (side: PhotoSide) => {
    if (!window.confirm(`${PHOTO_SIDE_LABEL[side]} 사진을 지울까요?`)) return;
    void run(side, () =>
      fetch("/api/artists/current-photo", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, side }),
      })
    );
  };

  return (
    <div>
      <Label>현재 모습 사진</Label>
      <p className="mb-2 text-xs text-neutral-500">
        보정하지 않은 요즘 모습으로 올려주세요. 고르면 바로 저장돼요.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {PHOTO_SIDES.map((side) => {
          const url = photos[side];
          const name = PHOTO_SIDE_LABEL[side];
          return (
            <div key={side} className="relative">
              <label
                className={cn(
                  "relative flex aspect-[3/4] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl transition-colors focus-within:ring-2 focus-within:ring-brand-500",
                  url
                    ? "ring-1 ring-neutral-200"
                    : "border-2 border-dashed border-neutral-300 text-neutral-400 hover:border-brand-500 hover:text-brand-600"
                )}
              >
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={busy !== null}
                  aria-label={`${name} 사진 ${url ? "바꾸기" : "올리기"}`}
                  onChange={(e) => {
                    void upload(side, e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                {url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover object-top" />
                ) : (
                  <Camera className="h-5 w-5" />
                )}
                <span
                  className={cn(
                    "text-xs font-semibold",
                    url
                      ? "absolute bottom-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5 text-white"
                      : "mt-1.5"
                  )}
                >
                  {name}
                </span>
                {busy === side && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </span>
                )}
              </label>
              {url && busy !== side && (
                <button
                  type="button"
                  onClick={() => remove(side)}
                  aria-label={`${name} 사진 지우기`}
                  className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
