import * as cheerio from "cheerio";
import { absolutizeUrl, fetchHtml } from "../http.js";

export const BASE_URL = "https://www.pornhub.com";
export const PREFIX = "ph:";

export function searchUrl(query = "", page = 1) {
  const p = Math.max(1, Number(page) || 1);
  const q = query.trim();
  if (!q) {
    return `${BASE_URL}/video?page=${p}`;
  }
  return `${BASE_URL}/video/search?search=${encodeURIComponent(q)}&page=${p}`;
}

export function videoUrlFromId(id) {
  const vkey = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id;
  return `${BASE_URL}/view_video.php?viewkey=${encodeURIComponent(vkey)}`;
}

function extractVkey(href, attrVkey) {
  if (attrVkey && attrVkey.trim()) return attrVkey.trim();
  if (!href) return "";
  try {
    const u = new URL(href, BASE_URL);
    return u.searchParams.get("viewkey") || "";
  } catch {
    const match = href.match(/viewkey=([a-zA-Z0-9_-]+)/);
    return match ? match[1] : "";
  }
}

export function parseCatalog(html) {
  const $ = cheerio.load(html);
  const seen = new Set();
  const metas = [];

  const cards = $("li.pcVideoListItem, div.videoblock, li[data-video-vkey]");
  const elements = cards.length ? cards : $('a[href*="view_video.php?viewkey="]');

  elements.each((_, el) => {
    const $el = $(el);
    const link = $el.is("a")
      ? $el
      : $el.find('a[href*="view_video.php?viewkey="]').first();
    const href = link.attr("href") || "";
    const vkey = extractVkey(href, $el.attr("data-video-vkey"));
    if (!vkey || seen.has(vkey)) return;

    const img = $el.find("img").first();
    const name = (
      $el.find(".title a").first().attr("title") ||
      $el.find(".title a").first().text() ||
      link.attr("title") ||
      img.attr("alt") ||
      ""
    )
      .replace(/\s+/g, " ")
      .trim();

    if (!name) return;

    const poster = absolutizeUrl(
      img.attr("data-src") ||
        img.attr("data-mediumthumb") ||
        img.attr("data-thumb_url") ||
        img.attr("data-mediabook") ||
        img.attr("src") ||
        "",
      BASE_URL
    );

    const duration = $el.find(".duration, var.duration").first().text().trim();
    const uploader = $el.find(".usernameWrap a").first().text().trim();
    const parts = [uploader, duration].filter(Boolean);

    seen.add(vkey);
    metas.push({
      id: `${PREFIX}${vkey}`,
      type: "movie",
      name,
      poster: poster || undefined,
      posterShape: "landscape",
      releaseInfo: duration || undefined,
      description: parts.length ? parts.join(" • ") : undefined,
    });
  });

  return metas;
}

export function parseMeta(html, id) {
  const $ = cheerio.load(html);
  const name = (
    $('meta[property="og:title"]').attr("content") ||
    $("h1.title span, h1.title").first().text() ||
    $("title").text() ||
    id
  )
    .replace(/\s*-\s*Pornhub\.com\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  const poster = absolutizeUrl(
    $('meta[property="og:image"]').attr("content") || "",
    BASE_URL
  );

  const description = (
    $('meta[property="og:description"]').attr("content") || ""
  ).trim();

  const genres = [];
  $(".categoriesWrapper a, .tagsWrapper a").each((_, el) => {
    const g = $(el).text().trim();
    if (g && !g.startsWith("+") && !genres.includes(g)) {
      genres.push(g);
    }
  });

  return {
    id,
    type: "movie",
    name,
    poster: poster || undefined,
    background: poster || undefined,
    posterShape: "landscape",
    description: description || undefined,
    genres: genres.length ? genres.slice(0, 12) : undefined,
  };
}

export function parseStreams(html) {
  const streams = [];
  const seenUrls = new Set();

  // Extract mediaDefinitions array from flashvars_* script block
  const defMatch = html.match(/"mediaDefinitions"\s*:\s*(\[[\s\S]*?\])\s*,\s*"/);
  if (defMatch) {
    try {
      const defs = JSON.parse(defMatch[1]);
      const sorted = [...defs].sort((a, b) => {
        const qa = parseInt(String(a.quality || "0"), 10) || 0;
        const qb = parseInt(String(b.quality || "0"), 10) || 0;
        return qb - qa;
      });
      for (const item of sorted) {
        const url = item?.videoUrl;
        if (!url || typeof url !== "string" || seenUrls.has(url)) continue;
        // Skip JSON media-list endpoints if not directly playable video/HLS
        const format = String(item.format || "mp4").toUpperCase();
        const quality = Array.isArray(item.quality)
          ? item.quality.join("/")
          : String(item.quality || "Auto");
        seenUrls.add(url);
        streams.push({
          name: "Pornhub",
          title: `${quality}${/^\d+$/.test(quality) ? "p" : ""} (${format})`,
          url,
          behaviorHints: { notWebReady: false },
        });
      }
    } catch {
      // Fall through to regex fallback
    }
  }

  // Fallback: direct .mp4 / .m3u8 URLs in flashvars or <source>
  if (streams.length === 0) {
    const $ = cheerio.load(html);
    $("video source").each((_, el) => {
      const url = $(el).attr("src");
      if (url && !seenUrls.has(url)) {
        seenUrls.add(url);
        streams.push({
          name: "Pornhub",
          title: $(el).attr("label") || "Video",
          url,
          behaviorHints: { notWebReady: false },
        });
      }
    });
  }

  return streams;
}

const PH_HEADERS = {
  Cookie: "accessAgeDisclaimerPH=1; age_verified=1",
  Referer: `${BASE_URL}/`,
};

export async function search({ query = "", skip = 0 } = {}) {
  const page = Math.floor((Number(skip) || 0) / 32) + 1;
  const html = await fetchHtml(searchUrl(query, page), { headers: PH_HEADERS });
  return parseCatalog(html);
}

export async function getMeta(id) {
  const html = await fetchHtml(videoUrlFromId(id), { headers: PH_HEADERS });
  return parseMeta(html, id);
}

export async function getStreams(id) {
  const html = await fetchHtml(videoUrlFromId(id), { headers: PH_HEADERS });
  return parseStreams(html);
}
