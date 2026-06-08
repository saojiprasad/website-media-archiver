import { Router } from "express";
import { AppContext } from "../AppContext";
import { asyncHandler, numericParam } from "./asyncHandler";

export function createReportRoutes(context: AppContext): Router {
  const router = Router();

  router.get(
    "/reports/jobs/:id/summary",
    asyncHandler(async (req, res) => {
      const id = numericParam(req.params.id, "Job ID");
      res.json(await context.reports.summary(id));
    })
  );

  router.post(
    "/reports/jobs/:id/:format",
    asyncHandler(async (req, res) => {
      const id = numericParam(req.params.id, "Job ID");
      const format = req.params.format === "json" ? "json" : req.params.format === "csv" ? "csv" : null;
      if (!format) {
        res.status(400).json({ error: "Report format must be csv or json" });
        return;
      }
      res.json(await context.reports.export(id, format));
    })
  );

  return router;
}
