# Stremio Video Search Addon

Standalone Node.js (Express) Stremio addon for searching and streaming public videos from **Pornhub** and **XNXX**.

## Features
- **Catalogs & Search**: `Pornhub` (`ph-search`) and `XNXX` (`xn-search`) catalogs with pagination (`skip`) and keyword search (`search`).
- **Metadata**: Extracts title, thumbnail, description, and tags (`meta` resource).
- **Streams**: Extracts direct MP4 / HLS stream URLs with quality labels (`stream` resource).

## Setup & Run

```bash
npm install
npm start
```

By default, the server listens on `http://0.0.0.0:7000` (override with `PORT` and `HOST` environment variables).

Install the addon in Stremio (or Mister Download Manager) using:

```text
http://localhost:7000/manifest.json
```

## Tests

```bash
npm test
```

> **Note**: This addon only queries publicly accessible pages using standard HTTP requests. If a site presents a CAPTCHA or bot-verification challenge to your IP, requests will return an error instead of bypassing the check.
