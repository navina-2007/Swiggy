import pino from 'pino';
import { config } from './config';

export const logger = pino({
  level: config.isProd ? 'info' : 'debug',
  transport: config.isProd
    ? undefined
    : {
        target: 'pino/file',
        options: { destination: 1 },
      },
});
