import * as cheerio from "cheerio";
import {
  absolutizeUrl,
  decodeB64Url,
  encodeB64Url,
  fetchHtml,
} from "../http.js";

export const BASE_URL = "https://www.xnxx.com";
export const PREFIX = "xn:";

export function searchUrl(query = "", page = 1) {
  const p = Math.max(1, Number(page) || 1);
  const q = query.trim();
  if (!q) {
    return p === 1 ? `${BASE_URL}/hits` : `${BASE_URL}/hits/${p - 1}`;
  }
  const encoded = encodeURIComponent(q);
  return p === 1
    ? `${BASE_URL}/search/${encoded}`
    : `${BASE_URL}/search/${encoded}/${p - 1}`;
}

export function encodeVideoId(href) {
  const path = href.startsWith("http") ? new URL(href).pathname : href;
  return `${PREFIX}${encodeB64Url(path)}`;
}

export function videoUrlFromId(id) {
  const encoded = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id;
  const path = decodeB64Url(encoded);
  return absolutizeUrl(path, BASE_URL);
}

export function parseCatalog(html) {
  const $ = cheerio.load(html);
  const seen = new Set();
  const metas = [];

  $(".thumb-block").each((_, el) => {
    const $el = $(el);
    const link = $el.find('.thumb a[href*="/video-"], a[href*="/video-"]').first();
    const href = link.attr("href") || "";
    if (!href || !href.includes("/video-")) return;

    const id = encodeVideoId(href);
    if (seen.has(id)) return;

    const titleEl = $el.find(".thumb-under p a").first();
    const img = $el.find("img").first();
    const name = (
      titleEl.attr("title") ||
      titleEl.text() ||
      img.attr("alt") ||
      ""
    )
      .replace(/\s+/g, " ")
      .trim();

    if (!name) return;

    const poster = absolutizeUrl(
      img.attr("data-src") || img.attr("src") || "",
      BASE_URL
    );

    const metadataText = $el
      .find(".metadata")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();

    seen.add(id);
    metas.push({
      id,
      type: "movie",
      name,
      poster: poster || undefined,
      posterShape: "landscape",
      description: metadataText || undefined,
    });
  });

  return metas;
}

export function parseMeta(html, id) {
  const $ = cheerio.load(html);
  const name = (
    $('meta[property="og:title"]').attr("content") ||
    $(".video-title strong, .video-title").first().text() ||
    $("title").text() ||
    id
  )
    .replace(/\s*-\s*XNXX\.COM\s*$/i, "")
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
  $(".video-tags a").each((_, el) => {
    const g = $(el).text().trim();
    if (g && g !== "+" && !genres.includes(g)) {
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
  const seen = new Set();

  const add = (label, regex) => {
    const match = html.match(regex);
    const url = match?.[1]?.trim();
    if (url && !seen.has(url)) {
      seen.add(url);
      streams.push({
        name: "XNXX",
        title: label,
        url,
        behaviorHints: { notWebReady: false },
      });
    }
  };

  add("HLS (Adaptive)", /setVideoHLS\(\s*['"]([^'"]+)['"]\s*\)/);
  add("High Quality (MP4)", /setVideoUrlHigh\(\s*['"]([^'"]+)['"]\s*\)/);
  add("Low Quality (MP4)", /setVideoUrlLow\(\s*['"]([^'"]+)['"]\s*\)/);

  return streams;
}

export async function search({ query = "", skip = 0 } = {}) {
  const page = Math.floor((Number(skip) || 0) / 27) + 1;
  const html = await fetchHtml(searchUrl(query, page));
  return parseCatalog(html);
}

export async function getMeta(id) {
  const html = await fetchHtml(videoUrlFromId(id));
  return parseMeta(html, id);
}

export async function getStreams(id) {
  const html = await fetchHtml(videoUrlFromId(id));
  return parseStreams(html);
}
