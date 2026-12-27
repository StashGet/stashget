export type DownloadRow = {
  id: string;
  name: string;
  source: string;
  status: "connecting" | "downloading" | "paused" | "interrupted" | "failed" | "completed" | "cancelled";
  received: number;
  total: number;
  speed: number;
  retryable: boolean;
};

export type DownloadAction = "pause" | "resume" | "cancel" | "retry" | "forget" | "reveal" | "folder";

declare global {
  interface Window {
    stashDesktop?: {
      mac: boolean;
      listDownloads: () => Promise<DownloadRow[]>;
      addDownload: (url: string) => Promise<void>;
      downloadAction: (action: DownloadAction, id?: string) => Promise<void | string>;
      onDownloads: (callback: (rows: DownloadRow[]) => void) => () => void;
      onCommand: (callback: (action: string) => void) => () => void;
      reveal: (name: string) => Promise<boolean>;
    };
  }
}
