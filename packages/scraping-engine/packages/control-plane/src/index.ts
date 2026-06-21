import { createControlPlaneApp } from "./app.js";
import { readPlatformConfig } from "../../infrastructure/src/config.js";
import { createPlatformContextFromConfig } from "../../infrastructure/src/context.js";

const port = Number(process.env.CONTROL_PLANE_PORT ?? 3000);
const context = await createPlatformContextFromConfig(readPlatformConfig());
const { app } = createControlPlaneApp(context);

app
  .listen({ port, host: "0.0.0.0" })
  .then(() => {
    console.log(`control-plane listening on ${port}`);
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
