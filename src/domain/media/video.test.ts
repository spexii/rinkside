import { describe, expect, it } from "vitest";
import { parseVideo } from "./video";

const yt = (id: string) => ({ youtubeId: id, vimeoId: null, url: null });

describe("parseVideo", () => {
  it("finds a YouTube id in every kind of link, and takes a bare id", () => {
    for (const text of [
      "dQw4w9WgXcQ",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ?si=x",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "https://youtube.com/shorts/dQw4w9WgXcQ",
    ]) expect(parseVideo(text), text).toEqual(yt("dQw4w9WgXcQ"));
  });

  it("finds a Vimeo id", () => {
    const vimeo = { youtubeId: null, vimeoId: "123456789", url: null };
    for (const text of ["123456789", "https://vimeo.com/123456789", "https://player.vimeo.com/video/123456789"]) expect(parseVideo(text), text).toEqual(vimeo);
  });

  it("keeps another https link as a link", () => {
    expect(parseVideo("https://example.com/clip.mp4")).toEqual({ youtubeId: null, vimeoId: null, url: "https://example.com/clip.mp4" });
  });

  it("refuses what is not a video", () => {
    for (const text of ["", "  ", "hello", "javascript:alert(1)", "ftp://x.test/a", "https://youtube.com/watch?v=short", "https://youtube.com/watch?v=\"><script>x", "https://vimeo.com/abc"]) {
      expect(parseVideo(text), text).toBeNull();
    }
  });
});
