import { EventEmitter } from "events";
import { ApiEvent } from "../types";
import { nowIso } from "../utils/time";

export class EventBus extends EventEmitter {
  publish(type: ApiEvent["type"], payload: unknown): void {
    const event: ApiEvent = {
      type,
      payload,
      createdAt: nowIso()
    };
    this.emit("event", event);
  }
}
