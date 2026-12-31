import assert from "node:assert/strict";
import test from "node:test";
import { manifest } from "../src/manifest.js";
import * as pornhub from "../src/providers/pornhub.js";
import * as xnxx from "../src/providers/xnxx.js";
import { createApp, parseExtra } from "../src/server.js";

const PH_API_SEARCH = {
  videos: [
    {
      video_id: "ph654321abc",
      title: "Sample PH Video",
      default_thumb: "https://cdn.example.com/ph-thumb.jpg",
      duration: "12:34",
      categories: [{ category: "HD" }],
      tags: [{ tag_name: "Sample" }],
    },
  ],
};

const PH_API_META = {
  video: {
    video_id: "ph654321abc",
    title: "Sample PH Video",
    default_thumb: "https://cdn.example.com/ph-poster.jpg",
    duration: "12:34",
    categories: [{ category: "HD" }],
    tags: [{ tag_name: "Sample" }],
  },
};

const XN_CATALOG_HTML = `
<div class="mozaique">
  <div class="thumb-block">
    <div class="thumb">
      <a href="/video-abc123/sample_xn_video">
        <img data-src="//img.example.com/xn-thumb.jpg" alt="Sample XN Video" />
      </a>
    </div>
    <div class="thumb-under">
      <p><a href="/video-abc123/sample_xn_video" title="Sample XN Video">Sample XN Video</a></p>
      <p class="metadata">8min - 1080p</p>
    </div>
  </div>
</div>`;

const XN_VIDEO_HTML = `
<html>
  <head>
    <meta property="og:title" content="Sample XN Video - XNXX.COM" />
    <meta property="og:image" content="https://img.example.com/xn-poster.jpg" />
  </head>
  <body>
    <div class="video-tags"><a href="/tags/hd">HD</a><a href="/tags/sample">Sample</a></div>
    <script>
      html5player.setVideoUrlLow('https://cdn.example.com/low.mp4');
      html5player.setVideoUrlHigh('https://cdn.example.com/high.mp4');
      html5player.setVideoHLS('https://cdn.example.com/hls.m3u8');
    </script>
  </body>
</html>`;

test("manifest declares both catalogs and adult hint", () => {
  assert.equal(manifest.catalogs.length, 2);
  assert.deepEqual(manifest.idPrefixes, ["ph:", "xn:"]);
  assert.equal(manifest.behaviorHints.adult, true);
});

test("pornhub Webmasters JSON feed and externalUrl stream", async () => {
  assert.equal(
    pornhub.apiSearchUrl("summer trip", 2),
    "https://www.pornhub.com/webmasters/search?page=2&thumbsize=large&search=summer+trip"
  );
  assert.equal(
    pornhub.apiSearchUrl("", 1),
    "https://www.pornhub.com/webmasters/search?page=1&thumbsize=large&ordering=mostviewed&period=weekly"
  );

  const metas = pornhub.parseApiCatalog(PH_API_SEARCH);
  assert.equal(metas.length, 1);
  assert.equal(metas[0].id, "ph:ph654321abc");
  assert.equal(metas[0].name, "Sample PH Video");
  assert.equal(metas[0].poster, "https://cdn.example.com/ph-thumb.jpg");
  assert.equal(metas[0].releaseInfo, "12:34");
  assert.deepEqual(metas[0].genres, ["HD", "Sample"]);

  const meta = pornhub.parseApiMeta(PH_API_META, "ph:ph654321abc");
  assert.equal(meta.name, "Sample PH Video");
  assert.deepEqual(meta.genres, ["HD", "Sample"]);

  const streams = await pornhub.getStreams("ph:ph654321abc");
  assert.equal(streams.length, 1);
  assert.equal(
    streams[0].externalUrl,
    "https://www.pornhub.com/view_video.php?viewkey=ph654321abc"
  );
});

test("xnxx searchUrl, ID roundtrip, and HTML parsers", () => {
  assert.equal(
    xnxx.searchUrl("beach", 1),
    "https://www.xnxx.com/search/beach"
  );
  assert.equal(
    xnxx.searchUrl("beach", 2),
    "https://www.xnxx.com/search/beach/1"
  );

  const metas = xnxx.parseCatalog(XN_CATALOG_HTML);
  assert.equal(metas.length, 1);
  assert.ok(metas[0].id.startsWith("xn:"));
  assert.equal(
    xnxx.videoUrlFromId(metas[0].id),
    "https://www.xnxx.com/video-abc123/sample_xn_video"
  );
  assert.equal(metas[0].poster, "https://img.example.com/xn-thumb.jpg");

  const meta = xnxx.parseMeta(XN_VIDEO_HTML, metas[0].id);
  assert.equal(meta.name, "Sample XN Video");
  assert.deepEqual(meta.genres, ["HD", "Sample"]);

  const streams = xnxx.parseStreams(XN_VIDEO_HTML);
  assert.equal(streams.length, 3);
  assert.equal(streams[0].title, "HLS (Adaptive)");
  assert.equal(streams[0].url, "https://cdn.example.com/hls.m3u8");
});

test("parseExtra parses Stremio extra path segments", () => {
  assert.deepEqual(parseExtra("search=hello%20world&skip=32"), {
    search: "hello world",
    skip: 32,
  });
  assert.deepEqual(parseExtra("", { search: "q", skip: "10" }), {
    search: "q",
    skip: 10,
  });
});

test("Express server routes respond with Stremio JSON payloads", async () => {
  const mockProviders = {
    pornhub: {
      PREFIX: "ph:",
      async search({ query, skip }) {
        return [{ id: "ph:123", type: "movie", name: `${query}:${skip}` }];
      },
      async getMeta(id) {
        return { id, type: "movie", name: "PH Meta" };
      },
      async getStreams(id) {
        return [
          {
            name: "Pornhub",
            title: "Watch in Browser",
            externalUrl: `https://www.pornhub.com/view_video.php?viewkey=${id.slice(3)}`,
          },
        ];
      },
    },
    xnxx: {
      PREFIX: "xn:",
      async search({ query, skip }) {
        return [{ id: "xn:abc", type: "movie", name: `${query}:${skip}` }];
      },
      async getMeta(id) {
        return { id, type: "movie", name: "XN Meta" };
      },
      async getStreams(id) {
        return [{ name: "XNXX", title: "HLS", url: `https://cdn/${id}.m3u8` }];
      },
    },
  };

  const app = createApp({ providers: mockProviders });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    const mf = await fetch(`${base}/manifest.json`).then((r) => r.json());
    assert.equal(mf.id, manifest.id);

    const phCat = await fetch(
      `${base}/catalog/movie/ph-search/search=demo&skip=32.json`
    ).then((r) => r.json());
    assert.deepEqual(phCat.metas, [
      { id: "ph:123", type: "movie", name: "demo:32" },
    ]);

    const phStream = await fetch(`${base}/stream/movie/ph:123.json`).then((r) =>
      r.json()
    );
    assert.equal(
      phStream.streams[0].externalUrl,
      "https://www.pornhub.com/view_video.php?viewkey=123"
    );

    const xnStream = await fetch(`${base}/stream/movie/xn:abc.json`).then((r) =>
      r.json()
    );
    assert.equal(xnStream.streams[0].url, "https://cdn/xn:abc.m3u8");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
