export function readDarkModePreference(): boolean {
  return localStorage.getItem("wma.theme") === "dark";
}

export function writeDarkModePreference(enabled: boolean): void {
  localStorage.setItem("wma.theme", enabled ? "dark" : "light");
}
