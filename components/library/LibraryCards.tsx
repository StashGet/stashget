import { fileURL } from "@/lib/api";
import { useBatch } from "@/hooks/useBatch";
import { memo } from "react";
import { Lightbox } from "@/components/ui/Lightbox";
import { type Media, type LibraryItem } from "@/lib/library";
import { size } from "@/lib/size";
import { Icon } from "@/components/ui/Icon";
import { RevealButton } from "@/components/library/RevealButton";
import { Thumbnail } from "@/components/library/Thumbnail";
import { Player } from "@/components/media/Player";
import { CardTitle } from "@/components/library/CardTitle";

const libraryDate = new Intl.DateTimeFormat();

export const LibraryCards = memo(function LibraryCards({
  files,
  libraryBatch,
  busy,
  confirmDelete,
}: {
  files: LibraryItem[];
  libraryBatch: ReturnType<typeof useBatch>;
  busy: boolean;
  confirmDelete: (file: Media) => void;
}) {
  return files.map((f) => (
    <article className="card tile file" key={f.ID}>
      {libraryBatch.toggle(f.ID, f.Title)}
      <div className="tile-head">
        <Thumbnail file={f} audio={f.kind === "Audio"} />
        {f.kind !== "Captions" && (
          <Lightbox
            className={
              f.kind === "Images"
                ? "image-preview"
                : "play-overlay"
            }
            alt={f.Title}
            triggerLabel={
              f.kind === "Images" ? "View image" : "Play"
            }
            trigger={
              f.kind === "Images" ? (
                <></>
              ) : (
                <span>
                  <Icon name="play" />
                </span>
              )
            }
          >
            <Player file={f} files={files} />
          </Lightbox>
        )}
      </div>
      <div className="grow">
        <CardTitle
          id={f.ID}
          title={f.Title}
          format={f.Name.split(".").pop()}
        >
          {size(f.Size)} ·{" "}
          {libraryDate.format(f.Date * 1000)}
        </CardTitle>
      </div>
      <div className="actions">
        <a
          aria-label={"Save " + f.Name}
          download
          href={fileURL(f.ID, true)}
        >
          <Icon name="download" />
          Save
        </a>
        <RevealButton name={f.Name} />
        <button
          className="danger"
          disabled={busy}
          aria-label={"Delete " + f.Name}
          onClick={() => confirmDelete(f)}
        >
          <Icon name="trash" />
        </button>
      </div>
    </article>
  ));
});
