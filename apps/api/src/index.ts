import path from 'node:path';
import dotenv from 'dotenv';
import { createApp, logger } from './app.js';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../.env') });

const port = Number(process.env.PORT ?? 3040);
const app = createApp();

app
  .listen(port)
  .then(() => {
    logger.info({ port }, 'CondominioSystems API escuchando');
  })
  .catch((err) => {
    logger.error({ err }, 'Error iniciando CondominioSystems API');
    process.exit(1);
  });
