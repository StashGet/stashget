"use client";

import dynamic from "next/dynamic";

const Stash = dynamic(() => import("@/components/StashApp"), { ssr: false });

export function StashShell({ children }: { children: React.ReactNode }) {
  return <div id="root"><Stash>{children}</Stash></div>;
}
