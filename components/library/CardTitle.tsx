import { post } from "@/lib/api";
import { EditableTitle } from "@/components/library/EditableTitle";

export function CardTitle({
  id,
  title,
  format,
  children,
}: {
  title: string;
  id: string;
  format?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <EditableTitle
        title={title}
        onSave={async (name) => {
          await post("rename", { ID: id, Title: name });
        }}
      />
      <small className="metadata">
        {format && <span className="badge">{format.toUpperCase()}</span>}
        <span>{children}</span>
      </small>
    </>
  );
}
