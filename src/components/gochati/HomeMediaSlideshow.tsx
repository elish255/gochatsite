import { useEffect, useState, type SyntheticEvent } from "react";
import useSWR from "swr";
import { fetchHomeMedia, getHomeMediaUrl, HOME_MEDIA_KEY } from "@/lib/gochati-home-media";
import { HOME_MEDIA_IMAGE_DURATION_MS, nextHomeMediaIndex } from "@/lib/home-media-rotation";

export function HomeMediaSlideshow() {
  const { data: items = [] } = useSWR(HOME_MEDIA_KEY, fetchHomeMedia, {
    revalidateOnFocus: false,
  });
  const [index, setIndex] = useState(0);

  const position = items.length > 0 ? index % items.length : 0;
  const current = items[position];
  const hasMany = items.length > 1;

  useEffect(() => {
    if (!current || current.kind !== "image" || !hasMany) return;
    const timer = window.setTimeout(
      () => setIndex((value) => nextHomeMediaIndex(value, items.length)),
      HOME_MEDIA_IMAGE_DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [current, hasMany, items.length]);

  if (!current) return null;

  const advance = () => setIndex((value) => nextHomeMediaIndex(value, items.length));
  const playWithFallback = (event: SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    // Browsers block autoplay with sound until the visitor interacts; fall back to muted so the rotation keeps moving.
    video.play().catch(() => {
      video.muted = true;
      void video.play().catch(() => {});
    });
  };
  const src = getHomeMediaUrl(current.storage_path);
  const label = `Tangazo ${position + 1} kati ya ${items.length}`;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Matangazo ya Gochati"
      className="card-soft mt-4 overflow-hidden"
    >
      <div className="relative aspect-video w-full bg-muted">
        {current.kind === "video" ? (
          <video
            key={current.id}
            src={src}
            className="size-full object-cover"
            autoPlay
            controls
            playsInline
            preload="auto"
            loop={!hasMany}
            onCanPlay={playWithFallback}
            onEnded={advance}
            onError={advance}
            aria-label={label}
          />
        ) : (
          <img
            key={current.id}
            src={src}
            alt={label}
            className="size-full object-cover"
            onError={advance}
          />
        )}
      </div>
      {hasMany && (
        <div className="flex justify-center gap-1.5 p-3" aria-hidden="true">
          {items.map((item, i) => (
            <span
              key={item.id}
              className={`h-1.5 rounded-full transition-all ${
                i === position ? "w-6 bg-primary" : "w-1.5 bg-muted-foreground/40"
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
