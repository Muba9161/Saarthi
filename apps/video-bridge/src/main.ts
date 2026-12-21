import pino from 'pino';
import { createAuthorizer } from './authorize';
import { createBridge } from './bridge-server';
import { config } from './config';
import { createEncoderLauncher } from './ffmpeg';

const logger = pino({
  level: config.logLevel,
  base: { service: 'video-bridge' },
  ...(process.env.NODE_ENV === 'production'
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss' },
        },
      }),
});

const bridge = createBridge({
  authorize: createAuthorizer(config.authorizeUrl),
  startEncoder: createEncoderLauncher(config.ffmpegPath, logger),
  whipBaseUrl: config.whipBaseUrl,
  maxStreams: config.maxStreams,
  idleTimeoutMs: config.idleTimeoutMs,
  logger,
});

bridge.server.listen(config.port, config.host, () => {
  logger.info(
    { host: config.host, port: config.port, gateway: config.whipBaseUrl },
    'Video bridge listening',
  );
});

function shutdown(signal: string): void {
  logger.info({ signal, streams: bridge.activeStreams() }, 'Video bridge shutting down');
  bridge.closeAll('The video bridge is shutting down.');
  bridge.server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
