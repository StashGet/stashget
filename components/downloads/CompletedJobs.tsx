import { memo } from "react";
import Link from "next/link";
import { Thumbnail } from "@/components/library/Thumbnail";
import { RevealButton } from "@/components/library/RevealButton";
import { mediaType, titleFor, type Media } from "@/lib/library";
import { size } from "@/lib/size";

export const CompletedJobs = memo(function CompletedJobs({ files }: { files: Media[] }) {
  return files.map(file => (
    <article className="card tile job" key={file.ID}>
      <div className="tile-head">
        <Thumbnail file={file} audio={mediaType(file.Name) === "Audio"} />
        <span className="badge">Completed</span>
      </div>
      <div className="grow">
        <strong className="block truncate" title={file.Name}>{titleFor(file)}</strong>
        <small className="metadata">{size(file.Size)} · {new Date(file.Date * 1000).toLocaleDateString()}</small>
      </div>
      <div className="actions">
        <RevealButton name={file.Name} />
        <Link href="/library">View library</Link>
      </div>
    </article>
  ));
});
