import { getTranslations } from "next-intl/server";
import type { MediaItem } from "@/services/media";

export interface Labelled {
  item: MediaItem;
  /** The game of the item as a text ("Ann – Bea"), or null for the tournament itself. */
  game: string | null;
}

function Video({ item, label }: { item: MediaItem; label: string }) {
  if (item.youtubeId) {
    return <iframe title={item.caption ?? label} src={`https://www.youtube-nocookie.com/embed/${item.youtubeId}`} allowFullScreen loading="lazy" className="aspect-video w-full rounded" />;
  }
  if (item.vimeoId) {
    return <iframe title={item.caption ?? label} src={`https://player.vimeo.com/video/${item.vimeoId}`} allowFullScreen loading="lazy" className="aspect-video w-full rounded" />;
  }
  return (
    <a href={item.url ?? "#"} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
      {item.caption ?? item.url}
    </a>
  );
}

/** The images and videos of a tournament: thumbnails that open the full image, videos in their player. */
export async function Gallery({ items }: { items: Labelled[] }) {
  const t = await getTranslations("tournaments");
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {items.map(({ item, game }) => (
        <li key={item.id} className="flex flex-col gap-1 text-sm">
          {item.kind === "image" ? (
            <a href={item.fileUrl!} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- the thumbnail is already small and served by us */}
              <img src={item.thumbnailUrl!} alt={item.caption ?? (game ? t("photoOf", { game }) : t("photo"))} loading="lazy" className="w-full rounded border border-current/20" />
            </a>
          ) : (
            <Video item={item} label={t("video")} />
          )}
          {item.caption && item.kind === "image" && <span>{item.caption}</span>}
          <span className="opacity-60">
            {game ?? t("tournamentItem")}
            {item.category === "stats" ? ` · ${t("categoryStats")}` : item.category === "pose" ? ` · ${t("categoryPose")}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
