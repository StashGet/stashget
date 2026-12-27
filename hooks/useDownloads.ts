import { useEffect, useState } from "react";
import type { DownloadRow } from "@/types/desktop";

export function isActive(row: DownloadRow) {
  return !["completed", "failed", "cancelled"].includes(row.status);
}

export function useDownloads() {
  const [rows, setRows] = useState<DownloadRow[]>([]);
  useEffect(() => {
    const desktop = window.stashDesktop;
    if (!desktop) return;
    let initial = true;
    const unsubscribe = desktop.onDownloads(items => {
      initial = false;
      setRows(items);
    });
    desktop.listDownloads().then(items => {
      if (initial) setRows(items);
    });
    return () => {
      initial = false;
      unsubscribe();
    };
  }, []);
  return rows;
}
