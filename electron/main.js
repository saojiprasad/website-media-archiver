const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const path = require("path");

let mainWindow;
let backendServer;
let backendApiBase = process.env.BACKEND_URL || "http://127.0.0.1:4317/api";

async function startEmbeddedBackend() {
  if (process.env.NODE_ENV === "development" && process.env.BACKEND_URL) {
    return;
  }

  const backendEntry = path.join(__dirname, "..", "dist", "backend", "server.js");
  const backend = require(backendEntry);
  const result = await backend.startServer({
    port: 0,
    dataDir: app.getPath("userData")
  });
  backendServer = result.server;
  backendApiBase = `http://127.0.0.1:${result.port}/api`;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1080,
    minHeight: 720,
    title: "Website Media Archiver",
    backgroundColor: "#f8fafc",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const startUrl = process.env.ELECTRON_START_URL || `file://${path.join(__dirname, "..", "dist", "frontend", "index.html")}`;
  mainWindow.loadURL(startUrl);
}

app.whenReady().then(async () => {
  await startEmbeddedBackend();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", async () => {
  if (backendServer) {
    await new Promise((resolve) => backendServer.close(resolve));
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});

ipcMain.handle("app:getApiBaseUrl", () => backendApiBase);

ipcMain.handle("dialog:selectFolder", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory", "createDirectory"]
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle("shell:showItem", async (_event, itemPath) => {
  if (typeof itemPath === "string" && itemPath.length > 0) {
    shell.showItemInFolder(itemPath);
  }
});
