import { Router } from "express";
import { AppContext } from "../AppContext";
import { asyncHandler, numericParam } from "./asyncHandler";

export function createMediaRoutes(context: AppContext): Router {
  const router = Router();

  router.get("/media", (req, res) => {
    const result = context.db.listMedia({
      search: typeof req.query.search === "string" ? req.query.search : "",
      type: typeof req.query.type === "string" ? req.query.type : "all",
      status: typeof req.query.status === "string" ? req.query.status : "all",
      sort: typeof req.query.sort === "string" ? req.query.sort : "date",
      order: req.query.order === "asc" ? "asc" : "desc",
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 100)
    });
    res.json(result);
  });

  router.get("/media/:id", (req, res) => {
    const id = numericParam(req.params.id, "Media ID");
    const media = context.db.getMedia(id);
    if (!media) {
      res.status(404).json({ error: "Media item was not found" });
      return;
    }
    res.json(media);
  });

  router.post("/media/:id/download", (req, res) => {
    const id = numericParam(req.params.id, "Media ID");
    const queued = context.downloads.enqueue([id]);
    res.json({ queued });
  });

  router.post("/media/download", (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
    const queued = context.downloads.enqueue(ids);
    res.json({ queued });
  });

  router.post("/media/download-all-videos", (_req, res) => {
    res.json(context.downloads.enqueueAllVideos());
  });

  router.post(
    "/media/:id/show",
    asyncHandler(async (req, res) => {
      const id = numericParam(req.params.id, "Media ID");
      const media = context.db.getMedia(id);
      if (!media) {
        res.status(404).json({ error: "Media item was not found" });
        return;
      }
      res.json({ path: media.download_path });
    })
  );

  return router;
}
