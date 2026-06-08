import { Router } from "express";
import { AppContext } from "../AppContext";
import { asyncHandler } from "./asyncHandler";

export function createStorageRoutes(context: AppContext): Router {
  const router = Router();

  router.get(
    "/storage",
    asyncHandler(async (_req, res) => {
      res.json(await context.storage.snapshot());
    })
  );

  return router;
}
