import { useCallback, useEffect, useMemo, useState } from "react";
import { Layout } from "./components/Layout";
import { useInterval } from "./hooks/useInterval";
import { useLiveEvents } from "./hooks/useLiveEvents";
import { Dashboard } from "./pages/Dashboard";
import { Downloads } from "./pages/Downloads";
import { Jobs } from "./pages/Jobs";
import { MediaInventory } from "./pages/MediaInventory";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";
import { api } from "./services/api";
import { readDarkModePreference, writeDarkModePreference } from "./store/preferences";
import { ApiEvent, DashboardStats, JobRow, PageKey } from "./types";

export default function App() {
  const [activePage, setActivePage] = useState<PageKey>("dashboard");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [notification, setNotification] = useState("Ready");
  const [refreshKey, setRefreshKey] = useState(0);
  const [darkMode, setDarkMode] = useState(readDarkModePreference);

  const refreshShell = useCallback(async () => {
    const [nextStats, nextJobs] = await Promise.all([api.dashboard(), api.jobs()]);
    setStats(nextStats);
    setJobs(nextJobs);
  }, []);

  const markChanged = useCallback(() => {
    setRefreshKey((value) => value + 1);
    void refreshShell();
  }, [refreshShell]);

  useEffect(() => {
    void refreshShell().catch((error) => setNotification(error instanceof Error ? error.message : "Unable to connect"));
  }, [refreshShell]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    writeDarkModePreference(darkMode);
  }, [darkMode]);

  useInterval(() => {
    void refreshShell().catch(() => undefined);
  }, 4000);

  const handleEvent = useCallback(
    (event: ApiEvent) => {
      if (event.type === "notification") {
        const payload = event.payload as { message?: string };
        if (payload.message && payload.message !== "Connected") {
          setNotification(payload.message);
        }
      }
      if (["dashboard", "job", "media", "download", "settings"].includes(event.type)) {
        setRefreshKey((value) => value + 1);
        void refreshShell().catch(() => undefined);
      }
    },
    [refreshShell]
  );

  useLiveEvents(handleEvent);

  const runningJob = useMemo(() => jobs.find((job) => job.status === "running") || null, [jobs]);

  return (
    <Layout
      activePage={activePage}
      onPageChange={setActivePage}
      stats={stats}
      runningJob={runningJob}
      notification={notification}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((value) => !value)}
    >
      {activePage === "dashboard" ? <Dashboard stats={stats} jobs={jobs} /> : null}
      {activePage === "jobs" ? <Jobs jobs={jobs} refreshKey={refreshKey} onChanged={markChanged} /> : null}
      {activePage === "media" ? <MediaInventory refreshKey={refreshKey} onChanged={markChanged} /> : null}
      {activePage === "downloads" ? <Downloads refreshKey={refreshKey} onChanged={markChanged} /> : null}
      {activePage === "reports" ? <Reports jobs={jobs} refreshKey={refreshKey} /> : null}
      {activePage === "settings" ? <Settings refreshKey={refreshKey} onChanged={markChanged} /> : null}
    </Layout>
  );
}
