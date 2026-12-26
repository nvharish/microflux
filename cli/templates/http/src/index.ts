import { createApp } from "./app.js";
import { config } from "./config.js";

const server = createApp();

server.listen(config.port, () => {
  console.log(`HTTP template listening on 0.0.0.0:${config.port}`);
});
