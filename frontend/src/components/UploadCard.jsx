import { useRef, useState } from "react";
import SourceCard from "../ui/SourceCard";
import Button from "../ui/Button";
import Icon from "../ui/Icon";
import { sourceMeta } from "../lib/sources";

/*
 * One evidence source that can be added: a SourceCard wired to a file picker or a text field.
 * The card shows the points this source earns; the message under it says what happened to the
 * last upload, including why something was not counted.
 */
const NOT_COUNTED = new Set(["name_mismatch", "name_unverified"]);

// Only a processed file counts. Name mismatches and unreadable files are reported with the reason.
function summarizeOne(result) {
  const name = result?.original_filename || "file";
  if (result?.status === "processed") {
    const count = result?.extracted_skills?.length ?? 0;
    return { name, ok: true, status: "processed", text: `Found ${count} skill${count === 1 ? "" : "s"}.` };
  }
  const reasons = {
    name_mismatch: "Name does not match your account, so it was not counted.",
    name_unverified: "No name found on this file, so it was not counted.",
  };
  return {
    name,
    ok: false,
    status: result?.status,
    text: result?.error_message || reasons[result?.status] || "Couldn't process this file.",
  };
}

export default function UploadCard({
  source = "resume",
  title,
  description,
  accept,
  buttonLabel = "Upload",
  onSubmit, // file mode: (file) => Promise<SubmissionOut>. multiFile mode: (files[]) => Promise<SubmissionOut[]>
  mode = "file", // "file" | "text" | "multiFile"
  textPlaceholder,
  points = 0,
}) {
  const [status, setStatus] = useState("idle"); // idle | loading | done | error | not_counted
  const [fileResults, setFileResults] = useState([]);
  const [message, setMessage] = useState(null);
  const [textValue, setTextValue] = useState("");
  const inputRef = useRef(null);
  const meta = sourceMeta(source);

  const finish = (ok, resultStatus, text) => {
    // A repeat of a counted file is not a failure: the first copy still counts.
    setStatus(ok || resultStatus === "duplicate" ? "done" : NOT_COUNTED.has(resultStatus) ? "not_counted" : "error");
    setMessage(text);
  };

  const handleFile = async (file) => {
    if (!file) return;
    setStatus("loading");
    setMessage(null);
    try {
      const summary = summarizeOne(await onSubmit(file));
      finish(summary.ok, summary.status, summary.text);
    } catch (e) {
      finish(false, null, e.message || "Something went wrong.");
    }
  };

  const handleMultiFile = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setFileResults([]);
    setStatus("loading");
    setMessage(null);
    try {
      const results = await onSubmit(files);
      const summaries = results.map(summarizeOne);
      setFileResults(summaries);
      const failed = summaries.filter((s) => !s.ok).length;
      const skills = results.reduce((sum, r) => sum + (r?.extracted_skills?.length ?? 0), 0);
      const found = `found ${skills} skill${skills === 1 ? "" : "s"} total.`;
      if (failed === 0) finish(true, null, `Processed ${files.length} file${files.length === 1 ? "" : "s"} — ${found}`);
      else if (failed === files.length) finish(false, summaries[0]?.status, summaries[0]?.text || "None of these could be processed.");
      else finish(true, null, `Processed ${files.length - failed}/${files.length} files (${failed} failed) — ${found}`);
    } catch (e) {
      finish(false, null, e.message || "Something went wrong.");
    }
  };

  const submitText = () => {
    if (textValue.trim()) handleFile(textValue.trim());
  };

  const busy = status === "loading";
  const state = busy ? "loading"
    : status === "error" ? "error"
    : status === "not_counted" ? "not_counted"
    : points > 0 ? "counted" : "empty";
  const picks = mode !== "text";

  return (
    <SourceCard
      source={source}
      state={state}
      title={title}
      description={description}
      detail={message}
      points={points}
      onAdd={picks ? () => inputRef.current?.click() : undefined}
      addLabel={buttonLabel}
    >
      {picks && (
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={mode === "multiFile"}
          className="hidden"
          aria-label={`${title} file`}
          onChange={(e) => {
            if (mode === "multiFile") {
              handleMultiFile(e.target.files);
            } else {
              handleFile(e.target.files?.[0]);
            }
            e.target.value = ""; // so picking the same file again still fires a change
          }}
        />
      )}

      {mode === "text" && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label={`${title} username or profile URL`}
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            placeholder={textPlaceholder}
            onKeyDown={(e) => e.key === "Enter" && submitText()}
            className="h-11 min-w-36 flex-1 rounded-pill border border-line bg-surface px-4 font-mono text-sm text-ink"
          />
          <Button onClick={submitText} disabled={busy} className="whitespace-nowrap">
            {busy ? "Reading…" : buttonLabel}
          </Button>
        </div>
      )}

      {mode === "multiFile" && (
        <p className="font-mono text-[11px] text-ink-soft">You can select more than one file</p>
      )}

      {fileResults.length > 0 && (
        <ul className="space-y-1.5 text-xs" aria-label="Results per file">
          {fileResults.map((r, i) => (
            <li key={`${r.name}-${i}`} className="flex gap-2">
              <Icon name={r.ok ? "check" : "close"} className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${r.ok ? meta.text : "text-gap-text"}`} />
              <span className="min-w-0 break-words">
                <span className="font-medium text-ink">{r.name}</span>
                <span className="text-ink-soft"> — {r.ok ? "" : "Not counted. "}{r.text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </SourceCard>
  );
}
