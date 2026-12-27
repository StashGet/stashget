"use client";

import { useStash } from "@/hooks/useStash";
import { BatchActions } from "@/components/downloads/BatchActions";
import { LibraryCards } from "@/components/library/LibraryCards";
import { useBatch } from "@/hooks/useBatch";

export default function LibraryPage() {
  const { files, query, filter, setFilter, search, online, busy, batchProps, confirmDelete } = useStash();
  const libraryBatch = useBatch();
  return (
    <section aria-label="Library">
      <BatchActions
        {...batchProps}
        scope="Library"
        rows={files}
        batch={libraryBatch}
      />
      <div className="list">
        {!files.length && (
          <div className="card empty">
            <img src="/library.svg" alt="" width="152" height="112" />
            {query || filter !== "All files" ? (
              <>
                <h2>No matching files</h2>
                <button
                  onClick={() => {
                    search("");
                    setFilter("All files");
                  }}
                >
                  Clear filters
                </button>
              </>
            ) : (
              <>
                <h2>
                  {online
                    ? "Your library is empty"
                    : "Connecting to Stash…"}
                </h2>
                <p>Finished downloads will appear here.</p>
              </>
            )}
          </div>
        )}
        <LibraryCards
          files={files}
          libraryBatch={libraryBatch}
          busy={busy}
          confirmDelete={confirmDelete}
        />
      </div>
    </section>
  );
}
