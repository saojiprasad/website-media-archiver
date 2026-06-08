# Website Media Archiver

Website Media Archiver is a local-only Electron desktop app for crawling authorized websites, inventorying media, downloading selected files, and exporting crawl reports. It does not use cloud services, paid APIs, user accounts, or external authentication.

## Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- Windows, macOS, or Linux desktop environment
- Permission to archive the website you enter

Puppeteer downloads a Chromium browser during `npm install`. That is expected and keeps crawling local to the machine.

## Install Dependencies

Open a terminal in the project folder:

```bash
cd website-media-archiver
npm install
```

## Run In Development

```bash
npm run dev
```

This starts:

- Express backend on `http://127.0.0.1:4317`
- Vite React frontend on `http://127.0.0.1:5173`
- Electron desktop window connected to the local backend

## Build

```bash
npm run build
```

The compiled app files are written to `dist/`.

## Package Desktop App

```bash
npm run package
```

Windows-only packaging:

```bash
npm run package:win
```

Unpacked directory build:

```bash
npm run package:dir
```

Packaged output is written to `release/`.

## Local Data

During development, the backend stores local data under the project folder unless `WMA_DATA_DIR` is set. In the packaged app, Electron stores app data in the operating system's application data folder.

The archive folder defaults to:

```text
downloads/Archive/
```

Each crawl job creates:

```text
Archive/
  Job_001/
    Videos/
    Images/
    Audio/
    Documents/
```

## Useful Commands

```bash
npm run typecheck
npm run build:backend
npm run build:frontend
```

## Notes

- Use the app only for websites you own or are authorized to archive.
- Large crawls can create significant disk usage.
- If a site blocks automated browsers, the job records the HTTP or network error and continues with the remaining queue where possible.
- For sites where videos appear only after a player starts, select the `Videos` media type. The crawler records `.mp4` and other media requests seen by Puppeteer during light player interaction, then automatically queues every newly discovered video for download.
- If videos were already discovered before this change, open Media and use `All Videos` to queue all discovered, failed, or paused videos at once.
