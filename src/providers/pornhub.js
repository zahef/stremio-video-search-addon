import { fetchJson } from "../http.js";

export const BASE_URL = "https://www.pornhub.com";
export const PREFIX = "ph:";

export function apiSearchUrl(query = "", page = 1) {
  const p = Math.max(1, Number(page) || 1);
  const params = new URLSearchParams({
    page: String(p),
    thumbsize: "large",
  });
  const q = query.trim();
  if (q) {
    params.set("search", q);
  } else {
    params.set("ordering", "mostviewed");
    params.set("period", "weekly");
  }
  return `${BASE_URL}/webmasters/search?${params.toString()}`;
}

export function apiVideoUrl(id) {
  const vkey = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id;
  return `${BASE_URL}/webmasters/video_by_id?id=${encodeURIComponent(vkey)}&thumbsize=large`;
}

export function videoUrlFromId(id) {
  const vkey = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id;
  return `${BASE_URL}/view_video.php?viewkey=${encodeURIComponent(vkey)}`;
}

function collectGenres(video) {
  const genres = [];
  for (const c of video.categories || []) {
    const name = c?.category?.trim();
    if (name && !genres.includes(name)) genres.push(name);
  }
  for (const t of video.tags || []) {
    const name = t?.tag_name?.trim();
    if (name && !genres.includes(name)) genres.push(name);
  }
  return genres.slice(0, 12);
}

export function parseApiCatalog(data) {
  const videos = Array.isArray(data?.videos) ? data.videos : [];
  return videos
    .filter((v) => v?.video_id && v?.title)
    .map((v) => {
      const genres = collectGenres(v);
      const poster = v.default_thumb || v.thumb || undefined;
      const parts = [v.duration, genres.slice(0, 3).join(", ")].filter(Boolean);
      return {
        id: `${PREFIX}${v.video_id}`,
        type: "movie",
        name: String(v.title).trim(),
        poster,
        posterShape: "landscape",
        releaseInfo: v.duration || undefined,
        genres: genres.length ? genres : undefined,
        description: parts.length ? parts.join(" • ") : undefined,
      };
    });
}

export function parseApiMeta(data, id) {
  const v = data?.video;
  if (!v) {
    return { id, type: "movie", name: id };
  }
  const poster = v.default_thumb || v.thumb || undefined;
  const genres = collectGenres(v);
  return {
    id,
    type: "movie",
    name: String(v.title || id).trim(),
    poster,
    background: poster,
    posterShape: "landscape",
    releaseInfo: v.duration || undefined,
    genres: genres.length ? genres : undefined,
    description: v.duration ? `Duration: ${v.duration}` : undefined,
  };
}

export async function search({ query = "", skip = 0 } = {}) {
  const page = Math.floor((Number(skip) || 0) / 30) + 1;
  const data = await fetchJson(apiSearchUrl(query, page));
  return parseApiCatalog(data);
}

export async function getMeta(id) {
  const data = await fetchJson(apiVideoUrl(id));
  return parseApiMeta(data, id);
}

export async function getStreams(id) {
  return [
    {
      name: "Pornhub",
      title: "Watch in Browser",
      externalUrl: videoUrlFromId(id),
    },
  ];
}
