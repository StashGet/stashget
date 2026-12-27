import { fileURL, coverURL } from "@/lib/api";
import { useEffect, useRef, useState } from "react";
import { mediaType, type Media } from "@/lib/library";
import { type Job } from "@/types/downloads";
import { Icon } from "@/components/ui/Icon";

export function Thumbnail({
  file,
  job,
  audio,
}: {
  file?: Media;
  job?: Job;
  audio: boolean;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [frameFailed, setFrameFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const cover = !coverFailed && (file?.Cover || (job?.Cover && job.ID));
  const kind = file && mediaType(file.Name);
  const image = file && kind === "Images";
  const captions = file
    ? kind === "Captions"
    : job?.Mode.match(/^(srt|vtt|txt|ttml|sbv|scc|dfxp):/);
  const frame = !cover && file && !audio && !image && !captions && !frameFailed;
  useEffect(() => {
    if (!frame || visible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
      },
      { rootMargin: "150px" },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [frame, visible]);
  return (
    <div ref={ref} className="thumbnail" aria-hidden="true">
      <Icon
        name={
          captions
            ? "captions"
            : image || job?.Mode === "gallery"
              ? "image"
              : audio
                ? "music"
                : "video"
        }
      />
      {image ? (
        <img loading="lazy" alt="" src={fileURL(file.ID)} />
      ) : cover ? (
        <img
          loading="lazy"
          alt=""
          src={coverURL(cover)}
          onError={() => setCoverFailed(true)}
        />
      ) : (
        frame &&
        visible && (
          <video
            muted
            playsInline
            preload="metadata"
            src={fileURL(file.ID)}
            onLoadedMetadata={({ currentTarget: v }) => {
              if (Number.isFinite(v.duration))
                v.currentTime = Math.min(v.duration * 0.1, 10);
            }}
            onError={() => setFrameFailed(true)}
          />
        )
      )}
    </div>
  );
}
