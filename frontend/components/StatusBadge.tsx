import clsx from "clsx";
import { JobStatus, MediaStatus } from "../types";

type Status = JobStatus | MediaStatus;

const styles: Record<string, string> = {
  queued: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  running: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  failed: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  cancelled: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  discovered: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  paused: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  already_exists: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={clsx("inline-flex h-7 items-center rounded-md px-2 text-xs font-semibold", styles[status])}>
      {status.replace("_", " ")}
    </span>
  );
}
