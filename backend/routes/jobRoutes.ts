import { Router } from "express";
import { AppContext } from "../AppContext";
import { MediaType, StartJobInput } from "../types";
import { asyncHandler, numericParam } from "./asyncHandler";

const MEDIA_TYPES: MediaType[] = ["video", "image", "audio", "document"];

export function createJobRoutes(context: AppContext): Router {
  const router = Router();

  router.get("/jobs", (_req, res) => {
    res.json(context.db.listJobs());
  });

  router.get("/jobs/:id", (req, res) => {
    const id = numericParam(req.params.id, "Job ID");
    const job = context.db.getJob(id);
    if (!job) {
      res.status(404).json({ error: "Job was not found" });
      return;
    }
    res.json(job);
  });

  router.post("/jobs", (req, res) => {
    const body = req.body as Partial<StartJobInput>;
    const input: StartJobInput = {
      websiteUrl: String(body.websiteUrl || ""),
      maxPages: Number(body.maxPages || 500),
      maxDepth: Number(body.maxDepth || 5),
      onlyEnteredDomain: body.onlyEnteredDomain !== false,
      allowedDomains: Array.isArray(body.allowedDomains) ? body.allowedDomains.map(String) : [],
      mediaTypes: Array.isArray(body.mediaTypes)
        ? body.mediaTypes.filter((type): type is MediaType => MEDIA_TYPES.includes(type))
        : MEDIA_TYPES,
      outputFolder: String(body.outputFolder || "")
    };

    const job = context.crawler.start(input);
    res.status(201).json(job);
  });

  router.post(
    "/jobs/:id/cancel",
    asyncHandler(async (req, res) => {
      const id = numericParam(req.params.id, "Job ID");
      const job = await context.crawler.cancel(id);
      if (!job) {
        res.status(404).json({ error: "Job was not found" });
        return;
      }
      res.json(job);
    })
  );

  return router;
}
