import path from "path";
import fs from "fs-extra";
import winston from "winston";
import { LoggerSet } from "../types";

function createFileLogger(logDir: string, filename: string): LoggerSet["crawl"] {
  const logger = winston.createLogger({
    level: "info",
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.printf((info) => {
        const meta = Object.keys(info)
          .filter((key) => !["level", "message", "timestamp", "stack"].includes(key))
          .reduce<Record<string, unknown>>((acc, key) => {
            acc[key] = info[key];
            return acc;
          }, {});
        const metaText = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
        const stack = typeof info.stack === "string" ? ` ${info.stack}` : "";
        return `${info.timestamp} ${info.level.toUpperCase()} ${info.message}${metaText}${stack}`;
      })
    ),
    transports: [
      new winston.transports.File({
        filename: path.join(logDir, filename),
        maxsize: 10 * 1024 * 1024,
        maxFiles: 5
      })
    ]
  });

  if (process.env.NODE_ENV === "development") {
    logger.add(new winston.transports.Console({ format: winston.format.simple() }));
  }

  return {
    info: (message, meta) => logger.info(message, meta),
    warn: (message, meta) => logger.warn(message, meta),
    error: (message, meta) => logger.error(message, meta)
  };
}

export async function createLoggers(dataDir: string): Promise<LoggerSet> {
  const runtimeLogDir = path.join(dataDir, "logs");
  await fs.ensureDir(runtimeLogDir);

  return {
    crawl: createFileLogger(runtimeLogDir, "crawl.log"),
    download: createFileLogger(runtimeLogDir, "download.log"),
    error: createFileLogger(runtimeLogDir, "error.log")
  };
}
