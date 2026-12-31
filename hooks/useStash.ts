"use client";

import type { StatusFilter } from "@/components/downloads/StatusFilters";
import { type Action } from "@/lib/api";
import { createContext, useContext, type ReactNode } from "react";
import type { useBatch } from "@/hooks/useBatch";
import type { LibraryItem, Media } from "@/lib/library";
import type { Snapshot } from "@/types/downloads";

type StashState = {
  downloads: import("@/types/desktop").DownloadRow[];
  activeCount: number;
  counts: Record<StatusFilter, number>;
  queueFilter: StatusFilter;
  setQueueFilter: (filter: StatusFilter) => void;
  queueRows: import("@/lib/queue").QueueRow[];
  queueJobs: Snapshot["jobs"];
  data: Snapshot;
  busy: boolean;
  online: boolean;
  act: (action: Action, body?: object) => Promise<void>;
  batchProps: {
    ask: (title: string, message: string, label: string) => Promise<boolean>;
    disabled: boolean;
  };
  queueBatch: ReturnType<typeof useBatch>;
  updateCookies: (file?: File) => Promise<void>;
  useServerCookies: boolean;
  extensionSettings: ReactNode;
  bulk: ReactNode;
  files: LibraryItem[];
  confirmDelete: (file: Media) => void;
  query: string;
  search: (value: string) => void;
};

export const StashContext = createContext<StashState | null>(null);

export function useStash() {
  const state = useContext(StashContext);
  if (!state) throw Error("Missing Stash shell");
  return state;
}
