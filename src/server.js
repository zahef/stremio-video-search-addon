import cors from "cors";
import express from "express";
import { manifest } from "./manifest.js";
import * as xnxx from "./providers/xnxx.js";

export function parseExtra(extraSegment = "", query = {}) {
  const params = new URLSearchParams(extraSegment);
  const search = (params.get("search") ?? query.search ?? "").trim();
  const skipRaw = params.get("skip") ?? query.skip ?? "0";
  const skip = Math.max(0, parseInt(String(skipRaw), 10) || 0);
  return { search, skip };
}

export function createApp({ providers = { xnxx } } = {}) {
  const app = express();
  app.use(cors());

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/manifest.json", (_req, res) => {
    res.setHeader("Cache-Control", "max-age=3600, public");
    res.json(manifest);
  });

  async function handleCatalog(req, res) {
    const { type, id, extra } = req.params;
    if (type !== "movie") {
      return res.json({ metas: [] });
    }
    const { search, skip } = parseExtra(extra, req.query);
    try {
      if (id !== "xn-search") {
        return res.status(404).json({ metas: [] });
      }
      const metas = await providers.xnxx.search({ query: search, skip });
      res.setHeader("Cache-Control", "max-age=300, public");
      return res.json({ metas });
    } catch (err) {
      console.error(`[catalog:${id}]`, err.message);
      return res.status(502).json({ metas: [], error: err.message });
    }
  }

  app.get("/catalog/:type/:id.json", handleCatalog);
  app.get("/catalog/:type/:id/:extra.json", handleCatalog);

  app.get("/meta/:type/:id.json", async (req, res) => {
    const { type, id } = req.params;
    if (type !== "movie") {
      return res.json({ meta: null });
    }
    try {
      if (!id.startsWith(xnxx.PREFIX)) {
        return res.status(404).json({ meta: null });
      }
      const meta = await providers.xnxx.getMeta(id);
      res.setHeader("Cache-Control", "max-age=600, public");
      return res.json({ meta });
    } catch (err) {
      console.error(`[meta:${id}]`, err.message);
      return res.status(502).json({ meta: null, error: err.message });
    }
  });

  app.get("/stream/:type/:id.json", async (req, res) => {
    const { type, id } = req.params;
    if (type !== "movie") {
      return res.json({ streams: [] });
    }
    try {
      if (!id.startsWith(xnxx.PREFIX)) {
        return res.status(404).json({ streams: [] });
      }
      const streams = await providers.xnxx.getStreams(id);
      res.setHeader("Cache-Control", "max-age=120, public");
      return res.json({ streams });
    } catch (err) {
      console.error(`[stream:${id}]`, err.message);
      return res.status(502).json({ streams: [], error: err.message });
    }
  });

  return app;
}
