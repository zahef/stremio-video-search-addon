import { createApp } from "./server.js";

const PORT = Number(process.env.PORT) || 7000;
const HOST = process.env.HOST || "0.0.0.0";

const app = createApp();
app.listen(PORT, HOST, () => {
  console.log(`Stremio addon listening at http://${HOST}:${PORT}/manifest.json`);
});
