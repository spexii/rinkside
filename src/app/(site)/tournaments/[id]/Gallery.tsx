import type { MediaItem } from "@/services/media";

export interface Labelled {
  item: MediaItem;
  /** The game of the item as a text ("Ann – Bea"), or null for the tournament itself. */
  game: string | null;
}

function Video({ item }: { item: MediaItem }) {
  if (item.youtubeId) {
    return <iframe title={item.caption ?? "Video"} src={`https://www.youtube-nocookie.com/embed/${item.youtubeId}`} allowFullScreen loading="lazy" className="aspect-video w-full rounded" />;
  }
  if (item.vimeoId) {
    return <iframe title={item.caption ?? "Video"} src={`https://player.vimeo.com/video/${item.vimeoId}`} allowFullScreen loading="lazy" className="aspect-video w-full rounded" />;
  }
  return (
    <a href={item.url ?? "#"} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
      {item.caption ?? item.url}
    </a>
  );
}

/** The images and videos of a tournament: thumbnails that open the full image, videos in their player. */
export function Gallery({ items }: { items: Labelled[] }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {items.map(({ item, game }) => (
        <li key={item.id} className="flex flex-col gap-1 text-sm">
          {item.kind === "image" ? (
            <a href={item.fileUrl!} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- the thumbnail is already small and served by us */}
              <img src={item.thumbnailUrl!} alt={item.caption ?? (game ? `Photo of ${game}` : "Photo")} loading="lazy" className="w-full rounded border border-current/20" />
            </a>
          ) : (
            <Video item={item} />
          )}
          {item.caption && item.kind === "image" && <span>{item.caption}</span>}
          <span className="opacity-60">
            {game ?? "Tournament"}
            {item.category === "stats" ? " · stats" : item.category === "pose" ? " · pose" : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
