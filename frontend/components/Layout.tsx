import {
  Archive,
  BarChart3,
  Bell,
  Briefcase,
  Database,
  Download,
  FileText,
  HardDrive,
  Moon,
  Search,
  Settings,
  Sun
} from "lucide-react";
import clsx from "clsx";
import { ReactNode } from "react";
import { DashboardStats, JobRow, PageKey } from "../types";
import { formatBytes } from "../utils/format";
import { IconButton } from "./IconButton";

const navItems: { key: PageKey; label: string; icon: typeof BarChart3 }[] = [
  { key: "dashboard", label: "Dashboard", icon: BarChart3 },
  { key: "jobs", label: "Jobs", icon: Briefcase },
  { key: "media", label: "Media", icon: Search },
  { key: "downloads", label: "Downloads", icon: Download },
  { key: "reports", label: "Reports", icon: FileText },
  { key: "settings", label: "Settings", icon: Settings }
];

export function Layout({
  activePage,
  onPageChange,
  stats,
  runningJob,
  notification,
  darkMode,
  onToggleDarkMode,
  children
}: {
  activePage: PageKey;
  onPageChange: (page: PageKey) => void;
  stats: DashboardStats | null;
  runningJob: JobRow | null;
  notification: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-white">
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5 dark:border-slate-800">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-600 text-white">
            <Archive size={21} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">Website Media</div>
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">Archiver</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.key;
            return (
              <button
                key={item.key}
                onClick={() => onPageChange(item.key)}
                className={clsx(
                  "flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium transition",
                  active
                    ? "bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                )}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center gap-3 rounded-lg bg-slate-100 p-3 dark:bg-slate-800">
            <HardDrive size={18} className="text-teal-600 dark:text-teal-300" />
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400">Storage Used</div>
              <div className="truncate text-sm font-semibold">{formatBytes(stats?.storageUsed || 0)}</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <Database size={18} className="text-teal-600 dark:text-teal-300" />
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400">Current Job</div>
              <div className="truncate text-sm font-semibold">
                {runningJob ? `#${runningJob.id} ${runningJob.website_url}` : "No running job"}
              </div>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <div className="hidden min-w-0 items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300 lg:flex">
              <Bell size={16} />
              <span className="max-w-80 truncate">{notification || "Ready"}</span>
            </div>
            <IconButton
              icon={darkMode ? Sun : Moon}
              label="Toggle dark mode"
              variant="secondary"
              onClick={onToggleDarkMode}
              className="px-2"
            />
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
