import { useEffect } from "react";
import { ApiEvent } from "../types";
import { getApiBaseUrl } from "../services/api";

export function useLiveEvents(onEvent: (event: ApiEvent) => void): void {
  useEffect(() => {
    let source: EventSource | null = null;
    let disposed = false;

    getApiBaseUrl().then((base) => {
      if (disposed) {
        return;
      }
      source = new EventSource(`${base}/events`);
      source.onmessage = (message) => {
        try {
          onEvent(JSON.parse(message.data) as ApiEvent);
        } catch {
          return;
        }
      };
    });

    return () => {
      disposed = true;
      source?.close();
    };
  }, [onEvent]);
}
