import { type Subscription } from "@/lib/downloadSettings";
import { type Media } from "@/lib/library";

export type Job = {
  File: string;
  Cover: boolean;
  ID: string;
  Title: string;
  Status: string;
  Error: string;
  Mode: string;
  Done: number;
  Size: number;
  Speed: number;
  ETA: number;
};
export type Snapshot = {
  performance?: {
    Workers: number;
    Engines: string[] | null;
    Active: number;
    Queued: number;
    Inspecting: number;
    Speed: number;
    InspectMS: number;
    DownloadMS: number;
    ProcessMS: number;
  };
  cookies?: boolean;
  cookieSummary?: { total: number; session: number; expired: number; next: number } | null;
  subscriptions?: Subscription[];
  jobs: Job[];
  files: Media[];
  free: number;
  reserve: number;
};
export type Preview = {
  Gallery?: boolean;
  Truncated?: boolean;
  HasThumbnail?: boolean;
  Captions?: { Code: string; Name: string; Auto: boolean }[] | null;
  Playlist?: string;
  Inspection?: string;
  Items?: {
    Format?: string;
    Audio?: boolean;
    Title: string;
    Duration: number;
    Unavailable: boolean;
  }[];
  Title: string;
  Thumb: string;
  Duration: number;
  Source: string;
  Estimates: Record<string, number>;
  Heights: number[];
  Audio: boolean;
  Video: boolean;
};
