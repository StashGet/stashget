export type DownloadRow = {
  id: string;
  name: string;
  source: string;
  status: "waiting" | "connecting" | "downloading" | "paused" | "interrupted" | "failed" | "completed" | "cancelled";
  received: number;
  total: number;
  speed: number;
  retryable: boolean;
};

export type DownloadAction = "pause" | "resume" | "cancel" | "retry" | "forget" | "reveal" | "folder";

export type DesktopCommand = string | { url: string; mode: "auto" | "file" };

declare global {
  interface Window {
    stashDesktop?: {
      mac: boolean;
      listDownloads: () => Promise<DownloadRow[]>;
      addDownloads: (urls: string[]) => Promise<number>;
      addDownload: (url: string) => Promise<void>;
      downloadAction: (action: DownloadAction, id?: string) => Promise<void | string>;
      onDownloads: (callback: (rows: DownloadRow[]) => void) => () => void;
      onCommand: (callback: (action: DesktopCommand) => void) => () => void;
      reveal: (name: string) => Promise<boolean>;
    };
  }
}
