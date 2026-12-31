export const manifest = {
  id: "org.zahef.video-search",
  version: "1.0.1",
  name: "Video Search (XNXX)",
  description: "Search and stream public videos from XNXX via Stremio",
  resources: ["catalog", "meta", "stream"],
  types: ["movie"],
  idPrefixes: ["xn:"],
  catalogs: [
    {
      type: "movie",
      id: "xn-search",
      name: "XNXX",
      extra: [
        { name: "search", isRequired: false },
        { name: "skip", isRequired: false },
      ],
    },
  ],
  behaviorHints: {
    adult: true,
    configurable: false,
  },
};
