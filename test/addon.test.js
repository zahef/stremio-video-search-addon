import assert from "node:assert/strict";
import test from "node:test";
import { manifest } from "../src/manifest.js";
import * as xnxx from "../src/providers/xnxx.js";
import { createApp, parseExtra } from "../src/server.js";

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

test("manifest declares XNXX catalog and adult hint", () => {
  assert.equal(manifest.catalogs.length, 1);
  assert.equal(manifest.catalogs[0].id, "xn-search");
  assert.deepEqual(manifest.idPrefixes, ["xn:"]);
  assert.equal(manifest.behaviorHints.adult, true);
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

    const xnCat = await fetch(
      `${base}/catalog/movie/xn-search/search=demo&skip=27.json`
    ).then((r) => r.json());
    assert.deepEqual(xnCat.metas, [
      { id: "xn:abc", type: "movie", name: "demo:27" },
    ]);

    const xnStream = await fetch(`${base}/stream/movie/xn:abc.json`).then((r) =>
      r.json()
    );
    assert.equal(xnStream.streams[0].url, "https://cdn/xn:abc.m3u8");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
