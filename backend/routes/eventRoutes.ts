import { Router } from "express";
import { AppContext } from "../AppContext";
import { ApiEvent } from "../types";

export function createEventRoutes(context: AppContext): Router {
  const router = Router();

  router.get("/events", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const send = (event: ApiEvent) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    const heartbeat = setInterval(() => {
      res.write(": heartbeat\n\n");
    }, 15000);

    context.events.on("event", send);
    send({ type: "notification", payload: { level: "info", message: "Connected" }, createdAt: new Date().toISOString() });

    req.on("close", () => {
      clearInterval(heartbeat);
      context.events.off("event", send);
      res.end();
    });
  });

  return router;
}
