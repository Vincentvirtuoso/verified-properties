import { cn } from "@/utils";
import { useState, useRef, useEffect } from "react";
import { LuSend } from "react-icons/lu";

const LINE_HEIGHT = 20;
const VERTICAL_PADDING = 20;
const MAX_MESSAGE_LENGTH = 2000;

interface ChatComposerProps {
  /** Returns `false` (or a rejected promise) if the send failed. */
  onSend: (text: string) => Promise<boolean> | boolean;
  placeholder?: string;
  disabled?: boolean;
  minRows?: number;
  maxRows?: number;
  className?: string;
  error?: string | null;
}

export function ChatComposer({
  onSend,
  placeholder = "Type a message...",
  disabled = false,
  minRows = 1,
  maxRows = 5,
  className,
  error,
}: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const [isOverflowing, setIsOverflowing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const minHeight = LINE_HEIGHT * minRows + VERTICAL_PADDING;
  const maxHeight = LINE_HEIGHT * maxRows + VERTICAL_PADDING;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${next}px`;
    setIsOverflowing(el.scrollHeight > maxHeight);
  }, [draft, maxHeight]);

  const resetHeight = () => {
    const el = textareaRef.current;
    if (el) el.style.height = `${minHeight}px`;
  };

  const submit = async () => {
    const text = draft.trim();
    if (!text || disabled) return;

    const ok = await onSend(text);
    if (ok === false) return;

    setDraft("");
    resetHeight();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  };

  return (
    <div
      className={cn(
        "shrink-0 border-t border-border bg-card px-4 py-3",
        className,
      )}
    >
      {error && (
        <p role="alert" className="mb-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          rows={minRows}
          maxLength={MAX_MESSAGE_LENGTH}
          style={{ minHeight, maxHeight }}
          className={cn(
            "flex-1 resize-none rounded-2xl border border-border",
            isOverflowing ? "overflow-y-auto" : "overflow-hidden",
            "bg-background px-4 py-2.5 text-sm leading-5 text-foreground",
            "placeholder:text-muted",
            "focus:outline-none focus:ring-2 focus:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        />

        <button
          type="submit"
          disabled={!draft.trim() || disabled}
          aria-label="Send message"
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
            "bg-primary text-primary-foreground transition-opacity",
            "disabled:opacity-40",
          )}
        >
          <LuSend className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
