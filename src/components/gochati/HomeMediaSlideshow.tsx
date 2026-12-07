import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import useSWR from "swr";
import { fetchHomeMedia, getHomeMediaUrl, HOME_MEDIA_KEY } from "@/lib/gochati-home-media";
import { HOME_MEDIA_IMAGE_DURATION_MS, nextHomeMediaIndex } from "@/lib/home-media-rotation";

export function HomeMediaSlideshow() {
  const { data: items = [] } = useSWR(HOME_MEDIA_KEY, fetchHomeMedia, {
    revalidateOnFocus: false,
  });
  const [index, setIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);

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
          <>
            <video
              key={current.id}
              src={src}
              className="size-full object-cover"
              autoPlay
              muted={isMuted}
              controls
              playsInline
              preload="auto"
              loop={!hasMany}
              onEnded={advance}
              onError={advance}
              aria-label={label}
            />
            <button
              type="button"
              onClick={() => setIsMuted((value) => !value)}
              aria-label={isMuted ? "Washa sauti" : "Zima sauti"}
              aria-pressed={!isMuted}
              className="absolute right-3 top-3 z-10 flex size-10 items-center justify-center rounded-full bg-background/80 text-foreground backdrop-blur transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {isMuted ? (
                <VolumeX className="size-5" aria-hidden="true" />
              ) : (
                <Volume2 className="size-5" aria-hidden="true" />
              )}
            </button>
          </>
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
