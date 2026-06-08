import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { AppContext } from "./AppContext";
import { createHealthRoutes } from "./routes/healthRoutes";
import { createDashboardRoutes } from "./routes/dashboardRoutes";
import { createJobRoutes } from "./routes/jobRoutes";
import { createMediaRoutes } from "./routes/mediaRoutes";
import { createDownloadRoutes } from "./routes/downloadRoutes";
import { createReportRoutes } from "./routes/reportRoutes";
import { createSettingsRoutes } from "./routes/settingsRoutes";
import { createStorageRoutes } from "./routes/storageRoutes";
import { createEventRoutes } from "./routes/eventRoutes";
import { errorMessage } from "./utils/errors";

export function createApp(context: AppContext) {
  const app = express();

  app.use(cors({ origin: true }));
  app.use(express.json({ limit: "2mb" }));

  app.use("/api", createHealthRoutes());
  app.use("/api", createDashboardRoutes(context));
  app.use("/api", createJobRoutes(context));
  app.use("/api", createMediaRoutes(context));
  app.use("/api", createDownloadRoutes(context));
  app.use("/api", createReportRoutes(context));
  app.use("/api", createSettingsRoutes(context));
  app.use("/api", createStorageRoutes(context));
  app.use("/api", createEventRoutes(context));

  app.use((_req, res) => {
    res.status(404).json({ error: "Route was not found" });
  });

  app.use((error: Error & { statusCode?: number }, _req: Request, res: Response, _next: NextFunction) => {
    context.loggers.error.error("API error", { error: errorMessage(error) });
    res.status(error.statusCode || 500).json({ error: errorMessage(error) });
  });

  return app;
}
