import { createApp } from "./app";
import { getConfig } from "./config/env";
import { logger } from "./infrastructure/logging/logger";

const config = getConfig();
const app = createApp();

app.listen(config.PORT, () => {
  logger.info({ port: config.PORT }, "API escuchando");
});
