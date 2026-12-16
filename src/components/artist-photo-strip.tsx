// 아티스트 사진 모음 — 폰은 손가락으로 넘기기(scroll-snap), PC는 3열 격자.
// JS 없이 CSS 만 쓴다. 사진은 Blob CDN 에서 바로 받아 서버를 거치지 않는다.
// 3:4 세로 + 위쪽 기준 자르기 — 배우·모델 사진의 머리가 잘리지 않게.
export function ArtistPhotoStrip({ photos, name }: { photos: string[]; name: string }) {
  if (!photos.length) return null;
  return (
    <div className="-mx-5 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-5 pb-1 hide-scrollbar sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0">
      {photos.map((url, i) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="adv-card group relative w-[72%] shrink-0 snap-center overflow-hidden rounded-2xl sm:w-auto"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={`${name} 사진 ${i + 1}`}
            loading="lazy"
            decoding="async"
            className="aspect-[3/4] w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <span className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white/85 backdrop-blur sm:hidden">
            {i + 1} / {photos.length}
          </span>
        </a>
      ))}
    </div>
  );
}
