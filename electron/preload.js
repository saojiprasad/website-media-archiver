const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  getApiBaseUrl: () => ipcRenderer.invoke("app:getApiBaseUrl"),
  selectFolder: () => ipcRenderer.invoke("dialog:selectFolder"),
  showItemInFolder: (itemPath) => ipcRenderer.invoke("shell:showItem", itemPath)
});
