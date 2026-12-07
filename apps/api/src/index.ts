import path from 'node:path';
import dotenv from 'dotenv';
import { createApp, logger } from './app.js';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../.env') });

const port = Number(process.env.PORT ?? 3040);
const app = createApp();

// Captura global de excepciones para evitar que errores asíncronos o imprevistos tumben la API
app.on('error', (err: unknown) => {
  logger.error({ err }, 'Error no controlado en Koa/API');
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error({ err: reason }, 'Promesa rechazada no manejada (unhandledRejection) en API');
});

process.on('uncaughtException', (err: Error) => {
  logger.error({ err }, 'Excepción no capturada (uncaughtException) en API');
});

app
  .listen(port)
  .then(() => {
    logger.info({ port }, 'CondominioSystems API escuchando');
  })
  .catch((err) => {
    logger.error({ err }, 'Error iniciando CondominioSystems API');
    process.exit(1);
  });
