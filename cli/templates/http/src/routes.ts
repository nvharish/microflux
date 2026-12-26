import type { HttpContext, HttpServer } from "@microflux/http";

type CreateUserBody = {
  name?: string;
};

const users = new Map([
  ["1", "Ada"],
  ["2", "Grace"],
]);

export function registerRoutes(server: HttpServer): void {
  server.get("/users/:id", (ctx: HttpContext) => {
    const name = users.get(ctx.req.params.id);
    if (!name) {
      ctx.res.status(404).json({ error: "User not found" });
      return;
    }

    ctx.res.json({ id: ctx.req.params.id, name });
  });

  server.post("/users", async (ctx: HttpContext) => {
    const body = await ctx.req.body<CreateUserBody>();
    const name = body?.name?.trim();
    if (!name) {
      ctx.res.status(400).json({ error: "name is required" });
      return;
    }

    const id = String(users.size + 1);
    users.set(id, name);
    ctx.res.status(201).json({ id, name });
  });
}
