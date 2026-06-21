import { bootstrapPlatform } from "./bootstrap.js";

const port = Number(process.env.CONTROL_PLANE_PORT ?? 3000);
const { app, config } = await bootstrapPlatform();
await app.listen({ port, host: "0.0.0.0" });
console.log(`platform ready on http://localhost:${port} using mode=${config.mode}`);
