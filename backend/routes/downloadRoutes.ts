import { Router } from "express";
import { AppContext } from "../AppContext";
import { numericParam } from "./asyncHandler";

export function createDownloadRoutes(context: AppContext): Router {
  const router = Router();

  router.get("/downloads", (_req, res) => {
    res.json(context.downloads.list());
  });

  router.post("/downloads", (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
    res.json({ queued: context.downloads.enqueue(ids) });
  });

  router.post("/downloads/:id/pause", (req, res) => {
    const id = numericParam(req.params.id, "Media ID");
    const media = context.downloads.pause(id);
    if (!media) {
      res.status(404).json({ error: "Media item was not found" });
      return;
    }
    res.json(media);
  });

  router.post("/downloads/:id/resume", (req, res) => {
    const id = numericParam(req.params.id, "Media ID");
    res.json({ queued: context.downloads.resume(id) });
  });

  return router;
}
