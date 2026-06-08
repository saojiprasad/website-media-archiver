import { Router } from "express";
import { AppContext } from "../AppContext";
import { asyncHandler } from "./asyncHandler";

export function createDashboardRoutes(context: AppContext): Router {
  const router = Router();

  router.get(
    "/dashboard",
    asyncHandler(async (_req, res) => {
      const storage = await context.storage.snapshot();
      res.json({
        ...context.db.getDashboardStats(),
        storageUsed: storage.storageUsed
      });
    })
  );

  return router;
}
