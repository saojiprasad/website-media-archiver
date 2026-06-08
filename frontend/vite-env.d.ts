/// <reference types="vite/client" />

interface Window {
  desktop?: {
    getApiBaseUrl: () => Promise<string>;
    selectFolder: () => Promise<string | null>;
    showItemInFolder: (itemPath: string) => Promise<void>;
  };
}
