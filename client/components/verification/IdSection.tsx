import {
  ID_DOC_LABEL,
  type IdDocType,
  type MyIdentityDocument,
} from "@affilhomes/shared/supabase";
import FileUpload from "@affilhomes/shared/ui/FileUpload";
import Select from "@affilhomes/shared/ui/Select";
import { LuFileText, LuMessageSquare } from "react-icons/lu";
import { Badge } from "./Badge";
import { ID_STATUS, type Tone } from "./verification.types";

export function IdSection({
  docs,
  hasUsableId,
  docType,
  onDocTypeChange,
  onUpload,
  busy,
}: {
  docs: MyIdentityDocument[];
  hasUsableId: boolean;
  docType: IdDocType;
  onDocTypeChange: (t: IdDocType) => void;
  onUpload: (file: File | undefined) => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-4">
      {docs.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border text-sm">
          {docs.map((d) => {
            const info = ID_STATUS[d.status] ?? {
              label: d.status,
              tone: "neutral" as Tone,
            };
            return (
              <li key={d.id} className="space-y-2 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-foreground">
                    <LuFileText className="h-3.5 w-3.5 text-muted" />
                    {ID_DOC_LABEL[d.docType as IdDocType] ?? "ID document"}
                  </span>
                  <Badge tone={info.tone}>{info.label}</Badge>
                </div>
                {d.reviewNote && d.status !== "approved" && (
                  <div className="flex items-start gap-2 rounded-lg bg-muted/30 px-3 py-2 text-xs text-muted">
                    <LuMessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{d.reviewNote}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!hasUsableId && (
        <div className="space-y-3">
          <Select
            label="Document type"
            value={docType}
            onChange={(value) => onDocTypeChange(value as IdDocType)}
            options={(Object.keys(ID_DOC_LABEL) as IdDocType[]).map((k) => ({
              label: ID_DOC_LABEL[k],
              value: k,
            }))}
          />
          <FileUpload
            variant="document"
            maxFiles={1}
            maxSizeInMB={10}
            accept="image/jpeg,image/png,image/webp,application/pdf"
            allowedTypes={[
              "image/jpeg",
              "image/png",
              "image/webp",
              "application/pdf",
            ]}
            label={busy ? "Uploading..." : "Upload your government ID"}
            description="JPG, PNG, WebP or PDF, up to 10 MB. Only our team can see it."
            onUploadComplete={(files) => {
              void onUpload(files[0]);
            }}
          />
        </div>
      )}
    </div>
  );
}
