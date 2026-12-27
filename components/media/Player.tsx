import { fileURL } from "@/lib/api";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ImageViewer } from "@/components/media/ImageViewer";
import { MediaPlayer } from "@/components/media/MediaPlayer";
import { useState } from "react";
import { type LibraryItem } from "@/lib/library";
import { size } from "@/lib/size";
import { Icon } from "@/components/ui/Icon";
import { RevealButton } from "@/components/library/RevealButton";

export function Player({
  file: initial,
  files,
}: {
  file: LibraryItem;
  files: LibraryItem[];
}) {
  const [id, setId] = useState(initial.ID);
  const type = initial.kind;
  const group = files.filter((f) => f.kind === type);
  const file = group.find((f) => f.ID === id) ?? initial;
  const index = group.indexOf(file);
  const title = file.Title;
  const kind = type === "Images" ? "image" : type.toLowerCase();
  function move(step: number) {
    setId(group[(index + step + group.length) % group.length].ID);
  }
  return (
    <>
      <div
        className="viewer-stage"
        data-kind={kind}
        onKeyDown={(e) => {
          if (
            kind !== "image" ||
            group.length < 2 ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey
          )
            return;
          if (e.key === "ArrowLeft") move(-1);
          else if (e.key === "ArrowRight") move(1);
          else return;
          e.preventDefault();
        }}
      >
        {kind === "image" ? (
          <ImageViewer key={file.ID} src={fileURL(file.ID)} title={title} />
        ) : (
          <MediaPlayer
            key={file.ID}
            src={fileURL(file.ID)}
            title={title}
            audio={type === "Audio"}
          />
        )}
        {group.length > 1 && (
          <>
            <button
              className="viewer-prev"
              aria-label={"Previous " + kind}
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="viewer-next"
              aria-label={"Next " + kind}
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      <div className="player-footer">
        <strong title={title}>{title}</strong>
        <small>
          {file.Name.split(".").pop()?.toUpperCase()} · {size(file.Size)}
        </small>
        <RevealButton name={file.Name} />
        <a download aria-label="Save" href={fileURL(file.ID, true)}>
          <Icon name="download" />
          <span>Save</span>
        </a>
      </div>
    </>
  );
}
