export const manifest = {
  id: "org.zahef.video-search",
  version: "1.0.0",
  name: "Video Search (PH + XNXX)",
  description:
    "Search and stream public videos from Pornhub and XNXX via Stremio",
  resources: ["catalog", "meta", "stream"],
  types: ["movie"],
  idPrefixes: ["ph:", "xn:"],
  catalogs: [
    {
      type: "movie",
      id: "ph-search",
      name: "Pornhub",
      extra: [
        { name: "search", isRequired: false },
        { name: "skip", isRequired: false },
      ],
    },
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
