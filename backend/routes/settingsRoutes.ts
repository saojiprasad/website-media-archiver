import { Router } from "express";
import { AppContext } from "../AppContext";

export function createSettingsRoutes(context: AppContext): Router {
  const router = Router();

  router.get("/settings", (_req, res) => {
    res.json(context.settings.getSettings());
  });

  router.put("/settings", (req, res) => {
    const settings = context.settings.updateSettings(req.body || {});
    context.events.publish("settings", settings);
    res.json(settings);
  });

  return router;
}
