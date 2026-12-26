export const config = {
  env: process.env.NODE_ENV ?? "development",
  port: Number.parseInt(process.env.PORT ?? "3000", 10),
  bodyLimit: Number.parseInt(
    process.env.BODY_LIMIT_BYTES ?? String(2 * 1024 * 1024),
    10,
  ),
};
