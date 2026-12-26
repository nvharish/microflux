import { HttpServer } from "@microflux/http";
import { config } from "./config.js";
import { errorHandler } from "./error-handler.js";
import { requestContextMiddleware } from "./middleware.js";
import { registerRoutes } from "./routes.js";

export function createApp(): HttpServer {
  const server = new HttpServer(
    {
      bodyLimit: config.bodyLimit,
      onError: errorHandler,
    },
    {
      env: config.env,
    },
  );

  server.use(requestContextMiddleware);
  registerRoutes(server);
  return server;
}
