import { useRef, useState } from "react";
import { toast } from "@/lib/toast-store";
import { Icon } from "@/components/ui/Icon";

export function EditableTitle({
  title,
  onSave,
  onDraft,
}: {
  title: string;
  onSave?: (name: string) => Promise<void>;
  onDraft?: (name: string) => void;
}) {
  const [draft, editTitle] = useState<string>();
  const [saving, setSaving] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const original = useRef(title);
  function cancel() {
    onDraft?.(original.current);
    close();
  }
  function close() {
    editTitle(undefined);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  async function rename() {
    const name = draft?.trim();
    if (!name || saving) return;
    onDraft?.(name);
    if (name === title) {
      close();
      return;
    }
    setSaving(true);
    try {
      if (onSave) await onSave(name);
      close();
      if (onSave) toast.success("Name updated");
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      {draft === undefined ? (
        <button
          ref={trigger}
          className="edit-title"
          title={title}
          aria-label={"Rename " + title}
          onClick={() => {
            original.current = title;
            editTitle(title);
          }}
        >
          <strong>{title}</strong>
          <Icon name="pencil" />
        </button>
      ) : (
        <form
          className="rename"
          onSubmit={(e) => {
            e.preventDefault();
            void rename();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !saving) cancel();
          }}
        >
          <input
            aria-label="New name"
            autoFocus
            onFocus={(e) => e.target.select()}
            value={draft}
            onChange={(e) => {
              editTitle(e.target.value);
              onDraft?.(e.target.value);
            }}
            disabled={saving}
          />
          <button aria-label="Save name" disabled={saving || !draft.trim()}>
            <Icon name="check" />
          </button>
          <button
            aria-label="Cancel rename"
            disabled={saving}
            type="button"
            onClick={cancel}
          >
            <Icon name="close" />
          </button>
        </form>
      )}
    </>
  );
}
