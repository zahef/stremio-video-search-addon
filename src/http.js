const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

/**
 * Fetches a public HTML page with standard browser headers and timeout.
 * Does not attempt to bypass CAPTCHAs or anti-bot challenges.
 */
export async function fetchHtml(url, { timeoutMs = 6500, headers = {} } = {}) {
  const res = await fetch(url, {
    headers: { ...DEFAULT_HEADERS, ...headers },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }

  const html = await res.text();
  if (
    html.includes("cf-browser-verification") ||
    html.includes("<title>Just a moment...</title>")
  ) {
    throw new Error(`Blocked by bot verification on ${url}`);
  }
  return html;
}

export async function fetchJson(url, { timeoutMs = 6500, headers = {} } = {}) {
  const res = await fetch(url, {
    headers: {
      ...DEFAULT_HEADERS,
      Accept: "application/json,text/plain,*/*",
      ...headers,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response from ${url}`);
  }
}

export function encodeB64Url(value) {
  return Buffer.from(value, "utf8").toString("base64url");
}

export function decodeB64Url(encoded) {
  return Buffer.from(encoded, "base64url").toString("utf8");
}

export function absolutizeUrl(raw, baseUrl) {
  if (!raw) return "";
  if (raw.startsWith("//")) return `https:${raw}`;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  try {
    return new URL(raw, baseUrl).toString();
  } catch {
    return "";
  }
}
