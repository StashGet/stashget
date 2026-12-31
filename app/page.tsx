"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useStash } from "@/hooks/useStash";

export default function HomePage() {
  const { activeCount, setQueueFilter, search } = useStash();
  if (!activeCount) return null;
  return (
    <Link className="active-downloads" href="/downloads" onClick={() => {
      search("");
      setQueueFilter("Active");
    }}>
      {activeCount} active {activeCount === 1 ? "download" : "downloads"}
      <ArrowRight size={16} />
    </Link>
  );
}
