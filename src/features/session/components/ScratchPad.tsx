import { Check, CheckCircle2, CheckSquare, ChevronDown, Circle, Copy, Eraser, StickyNote, Trash2 } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "@/features/auth/hooks/useAuth";
import { useTranslation } from "react-i18next";
import { supabase } from "@/lib/supabaseClient";

const STORAGE_KEY = "unitracker.scratchpad";

const loadNote = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};

const PENDING_KEY = "unitracker.scratchpad.pending";

const isPending = () => {
  try {
    return localStorage.getItem(PENDING_KEY) === "1";
  } catch {
    return false;
  }
};

const setPending = (on: boolean) => {
  try {
    if (on) localStorage.setItem(PENDING_KEY, "1");
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
};

// Which account the local copy belongs to. Empty = a guest note (never signed in).
const OWNER_KEY = "unitracker.scratchpad.owner";

const getOwner = () => {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
};

const setOwner = (userId: string) => {
  try {
    localStorage.setItem(OWNER_KEY, userId);
  } catch {
    // ignore
  }
};

const clearLocal = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PENDING_KEY);
    localStorage.removeItem(OWNER_KEY);
  } catch {
    // ignore
  }
};

const saveLocal = (value: string) => {
  try {
    setPending(true);
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // storage full or unavailable — keep in-memory only
  }
};

const CHECKBOX_RE = /^\[( |x)\]\s?(.*)$/;
const TIME_SUFFIX_RE = /^(.*?)\s*·\s*(\d{1,2}:\d{2})$/;

const parseLine = (line: string) => {
  const match = line.match(CHECKBOX_RE);
  if (!match) return { type: "text" as const, text: line };
  const checked = match[1] === "x";
  const body = match[2] ?? "";
  const timeMatch = body.match(TIME_SUFFIX_RE);
  return {
    type: "checkbox" as const,
    checked,
    text: checked && timeMatch ? timeMatch[1] ?? body : body,
    doneAt: checked && timeMatch ? timeMatch[2] : null,
  };
};

const isDoneLine = (line: string) => {
  const p = parseLine(line);
  return p.type === "checkbox" && p.checked;
};

// The stored note is one string. Checked lines are shown apart from the editor (in the
// Completed section); the editor only holds the rest. compose() keeps the stored format.
const splitNote = (note: string) => {
  const all = note === "" ? [] : note.split("\n");
  return {
    active: all.filter(l => !isDoneLine(l)).join("\n"),
    done: all.filter(isDoneLine),
  };
};

const composeNote = (active: string, done: string[]) =>
  (active === "" ? done : [active, ...done]).join("\n");


type SyncStatus = "saved" | "saving" | "error";

const SAVE_DEBOUNCE_MS = 600;
const RETRY_BASE_MS = 3000;
const RETRY_MAX_MS = 60000;

/** `fillHeight`: no height cap, the pad fills whatever its parent gives it (session grid). */
const ScratchPad = memo(({ fillHeight = false }: { fillHeight?: boolean }) => {
  const { user, isAuthLoading } = useAuth();
  const { t } = useTranslation();
  const [text, setText] = useState(loadNote);
  const [status, setStatus] = useState<SyncStatus>("saved");
  const [hoverLine, setHoverLine] = useState<number | null>(null);
  // Which line was just copied ("a3" = active line 3, "d1" = completed item 1), for the check feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Completed always starts collapsed; it only opens when the user clicks it
  const [showDone, setShowDone] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const userIdRef = useRef<string | null>(null);
  const latestRef = useRef(text);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);
  const inFlightRef = useRef(false);
  const loadedRef = useRef(false); // never push to the cloud before reconciling with it
  const lastSyncedRef = useRef<string | null>(null);

  userIdRef.current = user?.id ?? null;

  // Serialized push: one request at a time, always sends the newest text, retries with backoff.
  const pushRemote = async () => {
    const userId = userIdRef.current;
    if (!userId || !loadedRef.current || inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      while (userIdRef.current === userId) {
        const value = latestRef.current;
        if (value === lastSyncedRef.current) {
          setPending(false);
          setStatus("saved");
          retryCountRef.current = 0;
          return;
        }
        setStatus("saving");
        const { data, error } = await supabase
          .from("scratchpads")
          .upsert({ user_id: userId, content: value }, { onConflict: "user_id" })
          .select("user_id");
        // No row back means nothing was stored: that is a failure, not a save
        if (error || !data || data.length === 0) {
          setStatus("error");
          const delay = Math.min(RETRY_BASE_MS * 2 ** retryCountRef.current, RETRY_MAX_MS);
          retryCountRef.current += 1;
          if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
          retryTimerRef.current = setTimeout(() => void pushRemote(), delay);
          return;
        }
        lastSyncedRef.current = value;
        // loop: if more was typed while this request was in flight, send that too
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  // Last-chance save when the page hides/closes: fetch with keepalive survives unload
  const flushBeacon = async () => {
    const userId = userIdRef.current;
    const value = latestRef.current;
    if (!userId || !loadedRef.current || value === lastSyncedRef.current) return;
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const env = import.meta.env as Record<string, string>;
      void fetch(`${env['VITE_SUPABASE_URL']}/rest/v1/scratchpads?on_conflict=user_id`, {
        method: "POST",
        keepalive: true,
        headers: {
          apikey: env['VITE_SUPABASE_ANON_KEY'] ?? "",
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify({ user_id: userId, content: value }),
      });
    } catch {
      // local copy + pending flag still protect the data
    }
  };

  const scheduleSave = () => {
    if (!userIdRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setStatus("saving");
    saveTimerRef.current = setTimeout(() => void pushRemote(), SAVE_DEBOUNCE_MS);
  };

  // Reconcile with the cloud: pending local edits win, otherwise the cloud copy wins
  const pullRemote = async (userId: string) => {
    const { data, error } = await supabase
      .from("scratchpads")
      .select("content")
      .eq("user_id", userId)
      .maybeSingle(); // no row until the first save
    if (userIdRef.current !== userId) return;
    if (error) {
      setStatus("error");
      retryTimerRef.current = setTimeout(() => void pullRemote(userId), RETRY_BASE_MS);
      return;
    }
    const remote = (data?.content as string | undefined) ?? "";
    lastSyncedRef.current = remote;
    // A local copy left by another account must never be pushed into this one
    const owner = getOwner();
    const isGuestCopy = !owner;
    const isMine = owner === userId;
    const local = isGuestCopy || isMine ? loadNote() : "";
    setOwner(userId);

    let next: string | null = null;
    if (isMine && isPending()) {
      // This account's edits never reached the cloud (refresh/crash/offline)
      next = local;
    } else if (local && !remote) {
      // First-time migration of a guest note into an empty account
      next = local;
    } else if (isGuestCopy && local && local !== remote && !remote.includes(local)) {
      // Guest note + account that already has one: keep both instead of overwriting the cloud copy
      next = `${remote}\n${local}`;
    }

    if (next !== null) {
      latestRef.current = next;
      setText(next);
      saveLocal(next);
      loadedRef.current = true;
      void pushRemote();
    } else {
      loadedRef.current = true;
      if (remote !== latestRef.current) {
        latestRef.current = remote;
        setText(remote);
        saveLocal(remote);
        setPending(false);
      }
      setStatus("saved");
    }
  };

  // Signed out (logout, expired session, other tab): drop the account's note from this
  // device. Waits for auth to settle so a refresh doesn't wipe unsynced edits.
  useEffect(() => {
    if (isAuthLoading || user?.id) return;
    if (!getOwner()) return; // guest note: keep it
    clearLocal();
    latestRef.current = "";
    lastSyncedRef.current = null;
    setText("");
    setStatus("saved");
  }, [isAuthLoading, user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const userId = user.id;
    loadedRef.current = false;
    lastSyncedRef.current = null;
    void pullRemote(userId);

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        void flushBeacon();
      } else if (!isPending() && !inFlightRef.current) {
        // Pick up edits from other devices, never clobbering unsynced local ones
        void pullRemote(userId);
      }
    };
    const onPageHide = () => void flushBeacon();
    const onOnline = () => void pushRemote();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("online", onOnline);
      // Unmount (route change): send what's pending now instead of dropping the debounce
      void flushBeacon();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      loadedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleChange = (value: string) => {
    setText(value);
    latestRef.current = value;
    saveLocal(value);
    scheduleSave();
  };

  const { active, done } = useMemo(() => splitNote(text), [text]);
  const setActive = (value: string) => handleChange(composeNote(value, done));
  const lines = active === "" ? [] : active.split("\n");
  const parsedLines = lines.map(parseLine);
  const doneTodos = done.length;
  const totalTodos = parsedLines.filter(p => p.type === "checkbox").length + doneTodos;

  const toggleShowDone = () => setShowDone(prev => !prev);

  // Completed section: uncheck sends the item back to the end of the editor
  const uncheckDone = (index: number) => {
    const p = parseLine(done[index] ?? "");
    if (p.type !== "checkbox") return;
    const nextActive = active === "" ? `[ ] ${p.text}` : `${active}\n[ ] ${p.text}`;
    handleChange(composeNote(nextActive, done.filter((_, i) => i !== index)));
  };

  const deleteDone = (index: number) => handleChange(composeNote(active, done.filter((_, i) => i !== index)));

  // Text mode: toggle the checkbox marker on every line touched by the selection
  const toggleCheckboxInSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const before = active.slice(0, start);
    const firstLine = before.split("\n").length - 1;
    const lastLine = firstLine + active.slice(start, end).split("\n").length - 1;
    const all = active.split("\n");
    const targets = all.slice(firstLine, lastLine + 1).map(parseLine);
    const allAreBoxes = targets.every(p => p.type === "checkbox");
    for (let i = firstLine; i <= lastLine; i++) {
      const p = parseLine(all[i] ?? "");
      all[i] = allAreBoxes ? (p.type === "checkbox" ? p.text : all[i] ?? "") : (p.type === "checkbox" ? all[i] ?? "" : `[ ] ${all[i] ?? ""}`);
    }
    setActive(all.join("\n"));
    requestAnimationFrame(() => el.focus());
  };

  const MARKER_RE = /^\[( |x)\]\s?/;

  // Which rendered checkbox (if any) sits under the pointer? The mirror layer holds the real elements.
  const checkboxAt = (clientX: number, clientY: number): number | null => {
    const mirror = mirrorRef.current;
    if (!mirror) return null;
    const icons = mirror.querySelectorAll<HTMLElement>("[data-checkbox]");
    for (const icon of Array.from(icons)) {
      const r = icon.getBoundingClientRect();
      if (clientX >= r.left - 4 && clientX <= r.right + 4 && clientY >= r.top - 2 && clientY <= r.bottom + 2) {
        return Number(icon.dataset['checkbox']);
      }
    }
    return null;
  };

  const toggleLine = (index: number) => {
    const el = textareaRef.current;
    const selStart = el?.selectionStart ?? 0;
    const selEnd = el?.selectionEnd ?? 0;
    const all = active.split("\n");
    const p = parseLine(all[index] ?? "");
    if (p.type !== "checkbox" || p.checked) return;
    // The line leaves the editor: shift the caret back if it sat after it
    const lineStart = all.slice(0, index).reduce((n, l) => n + l.length + 1, 0);
    const removed = (all[index] ?? "").length + 1;
    const shift = (pos: number) => (pos > lineStart ? Math.max(lineStart, pos - removed) : pos);
    all.splice(index, 1);
    const doneLine = `[x] ${p.text} · ${new Date().toTimeString().slice(0, 5)}`;
    handleChange(composeNote(all.join("\n"), [...done, doneLine]));
    setHoverLine(null);
    requestAnimationFrame(() => {
      if (!el) return;
      el.setSelectionRange(shift(selStart), shift(selEnd));
    });
  };

  // Same hit-test, for the trash icon shown on every non-empty line
  const trashAt = (clientX: number, clientY: number): number | null => {
    const mirror = mirrorRef.current;
    if (!mirror) return null;
    const icons = mirror.querySelectorAll<HTMLElement>("[data-trash]");
    for (const icon of Array.from(icons)) {
      const r = icon.getBoundingClientRect();
      if (clientX >= r.left - 4 && clientX <= r.right + 4 && clientY >= r.top - 2 && clientY <= r.bottom + 2) {
        return Number(icon.dataset['trash']);
      }
    }
    return null;
  };

  // Same hit-test, for the copy icon next to the trash icon
  const copyAt = (clientX: number, clientY: number): number | null => {
    const mirror = mirrorRef.current;
    if (!mirror) return null;
    const icons = mirror.querySelectorAll<HTMLElement>("[data-copy]");
    for (const icon of Array.from(icons)) {
      const r = icon.getBoundingClientRect();
      if (clientX >= r.left - 2 && clientX <= r.right + 2 && clientY >= r.top - 2 && clientY <= r.bottom + 2) {
        return Number(icon.dataset['copy']);
      }
    }
    return null;
  };

  // Copies the line's text without the checkbox marker (or the done time)
  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Fallback for browsers/contexts without the async clipboard API
      const tmp = document.createElement("textarea");
      tmp.value = value;
      tmp.style.position = "fixed";
      tmp.style.opacity = "0";
      document.body.appendChild(tmp);
      tmp.select();
      try {
        document.execCommand("copy");
      } finally {
        document.body.removeChild(tmp);
      }
    }
    setCopiedKey(key);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => setCopiedKey(null), 1200);
  };

  useEffect(() => () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
  }, []);

  const copyLine = (index: number) => {
    const p = parseLine(active.split("\n")[index] ?? "");
    void copyText(p.text, `a${index}`);
  };

  const deleteLine = (index: number) => {
    const all = active.split("\n");
    all.splice(index, 1);
    setActive(all.join("\n"));
  };

  const handleSurfaceMouseDown = (e: React.MouseEvent<HTMLTextAreaElement>) => {
    const trash = trashAt(e.clientX, e.clientY);
    if (trash !== null) {
      e.preventDefault();
      deleteLine(trash);
      return;
    }
    const copy = copyAt(e.clientX, e.clientY);
    if (copy !== null) {
      e.preventDefault();
      copyLine(copy);
      return;
    }
    const index = checkboxAt(e.clientX, e.clientY);
    if (index === null) return;
    e.preventDefault();
    toggleLine(index);
  };

  // Which line is under the pointer (the mirror is pointer-events-none, so CSS :hover can't tell)
  const lineAt = (clientY: number): number | null => {
    const mirror = mirrorRef.current;
    if (!mirror) return null;
    for (const row of Array.from(mirror.querySelectorAll<HTMLElement>("[data-line]"))) {
      const r = row.getBoundingClientRect();
      if (clientY >= r.top && clientY < r.bottom) return Number(row.dataset['line']);
    }
    return null;
  };

  const handleSurfaceMouseMove = (e: React.MouseEvent<HTMLTextAreaElement>) => {
    const overIcon =
      checkboxAt(e.clientX, e.clientY) !== null ||
      trashAt(e.clientX, e.clientY) !== null ||
      copyAt(e.clientX, e.clientY) !== null;
    e.currentTarget.style.cursor = overIcon ? "pointer" : "text";
    const line = lineAt(e.clientY);
    if (line !== hoverLine) setHoverLine(line);
  };

  // Enter on a checkbox line continues the list; Enter on an empty one exits it
  const handleSurfaceKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey) return;
    const el = e.currentTarget;
    if (el.selectionStart !== el.selectionEnd) return;
    const caret = el.selectionStart;
    const lineStart = active.lastIndexOf("\n", caret - 1) + 1;
    const nextBreak = active.indexOf("\n", caret);
    const lineEnd = nextBreak === -1 ? active.length : nextBreak;
    const line = active.slice(lineStart, lineEnd);
    const p = parseLine(line);
    if (p.type !== "checkbox") return;
    e.preventDefault();
    if (p.text === "") {
      // Empty checkbox: strip the marker and leave the list
      setActive(active.slice(0, lineStart) + active.slice(lineEnd));
      requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
      return;
    }
    const insert = "\n[ ] ";
    setActive(active.slice(0, caret) + insert + active.slice(caret));
    const pos = caret + insert.length;
    requestAnimationFrame(() => el.setSelectionRange(pos, pos));
  };

  const surfaceFont: React.CSSProperties = {
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    fontSize: "15px",
    lineHeight: "28px",
    // Textareas don't inherit the page's letter-spacing, the mirror div does: pin both to the same value
    // (and turn ligatures off) so the typed text and the drawn text never drift apart.
    letterSpacing: "normal",
    fontVariantLigatures: "none",
    fontKerning: "none",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    // Extra room on the right for the per-line copy + delete icons, on BOTH layers so wrapping stays identical.
    // Hanging indent: each line (the checkbox) starts flush left at 0, and when its text wraps the
    // continuation starts 4ch in (the width of "[ ] "), aligned with the text instead of under the check.
    padding: "10px 60px 10px 4ch",
    textIndent: "-4ch each-line",
  };

  return (
    <div className={`w-full h-full ${fillHeight ? "min-h-0" : "min-h-[260px] max-h-[460px]"} flex flex-col gap-3 overflow-hidden border border-(--text-primary)/15 rounded-3xl p-5`}>
      {/* Header hidden: no title, counter or toolbar, the card is just the note (kept in code) */}
      <div hidden className="hidden">
        <div className="flex items-center gap-2">
          <StickyNote size={18} className="text-(--text-secondary)" />
          <h3 className="text-base font-semibold tracking-tight text-(--text-primary) leading-tight">
            {t('session.scratchpad.title')}
          </h3>
          {totalTodos > 0 && (
            <span className="rounded-full bg-(--accent-primary)/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-(--accent-primary)">
              {doneTodos}/{totalTodos}
            </span>
          )}
          <button
            onClick={toggleCheckboxInSelection}
            className="flex h-8 w-8 items-center justify-center rounded-full text-(--text-secondary) transition-colors hover:bg-(--text-primary)/10 hover:text-(--text-primary)"
            title={t('session.scratchpad.insertCheckbox')}
            aria-label={t('session.scratchpad.insertCheckbox')}
          >
            <CheckSquare size={15} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          {user?.id && (
            <span
              className={`text-xs ${status === "error" ? "text-red-500" : "text-(--text-secondary)"}`}
              role="status"
            >
              {status === "saving" ? "Saving…" : status === "error" ? "Not synced – retrying" : "Saved"}
            </span>
          )}
          {text && (
            <button
              onClick={() => handleChange("")}
              className="flex h-8 w-8 items-center justify-center rounded-full text-(--text-secondary) transition-colors hover:bg-(--text-primary)/10 hover:text-(--text-primary)"
              title={t('session.scratchpad.clearNote')}
              aria-label={t('session.scratchpad.clearNote')}
            >
              <Eraser size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Body — one selectable surface: a transparent textarea over a mirror layer that draws the checkboxes */}
      {/* One scroll for everything: the editor grows with its text (it never scrolls by itself) and the
          Completed section sits right below it inside the same scroll container. */}
      <div className="custom-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <div className="grid min-h-[140px] shrink-0 grow">
        <div
          ref={mirrorRef}
          aria-hidden="true"
          className="scratchpad-mono pointer-events-none relative col-start-1 row-start-1 text-(--text-primary)"
          style={surfaceFont}
        >
          {lines.map((line, i) => {
            const p = parsedLines[i];
            const marker = line.match(MARKER_RE);
            // Copy + delete icons on every line with content, centered vertically on the line (also
            // when it wraps). The hovered line gets a soft rounded box behind it, icons included.
            const copied = copiedKey === `a${i}`;
            const hovered = hoverLine === i && line.trim() !== "";
            const trash = line.trim() !== "" && (
              <>
                {/* The box starts 4ch further left (the hanging indent) so it also covers the checkbox */}
                {hovered && <span aria-hidden className="absolute -inset-y-0.5 -right-[58px] -z-10 rounded-lg bg-(--text-primary)/7" style={{ left: "calc(-4ch - 0.5rem)" }} />}
                <span
                  data-copy={i}
                  className={`absolute -right-[52px] top-1/2 flex h-7 w-6 -translate-y-1/2 items-center justify-center ${
                    copied ? "text-emerald-400" : hovered ? "text-(--text-primary)" : "text-(--text-secondary)"
                  }`}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </span>
                <span
                  data-trash={i}
                  className={`absolute -right-7 top-1/2 flex h-7 w-6 -translate-y-1/2 items-center justify-center ${
                    hovered ? "text-red-500" : "text-(--text-secondary)"
                  }`}
                >
                  <Trash2 size={14} />
                </span>
              </>
            );
            if (!p || p.type !== "checkbox" || !marker) {
              return <div key={i} data-line={i} className="relative isolate">{trash}{line === "" ? <br /> : line}</div>;
            }
            const rest = line.slice(marker[0].length);
            return (
              <div key={i} data-line={i} className="relative isolate">
                {trash}
                {/* The raw marker stays in the layout (transparent) so widths match the textarea exactly */}
                <span className="text-transparent">{marker[0]}</span>
                {/* The check is drawn on the line box itself, centered vertically on the whole line (also
                    when it wraps), like the copy / delete icons. left -4ch = where the hanging indent puts
                    the marker. data-checkbox is the click target. */}
                <span data-checkbox={i} className="absolute top-1/2 flex h-7 -translate-y-1/2 items-center indent-0" style={{ left: "-4ch" }}>
                  {p.checked ? (
                    <CheckCircle2 size={19} strokeWidth={2} className="text-(--accent-primary)" />
                  ) : (
                    <Circle size={19} strokeWidth={1.75} className="text-(--text-secondary)/80" />
                  )}
                </span>
                <span className={p.checked ? "text-(--text-secondary) line-through" : ""}>{rest}</span>
              </div>
            );
          })}
        </div>
        <textarea
          ref={textareaRef}
          value={active}
          onChange={(e) => setActive(e.target.value)}
          onMouseDown={handleSurfaceMouseDown}
          onMouseMove={handleSurfaceMouseMove}
          onMouseLeave={() => setHoverLine(null)}
          onKeyDown={handleSurfaceKeyDown}
          spellCheck={false}
          placeholder={t('session.scratchpad.textPlaceholder', { defaultValue: 'Write everything you need to do. Start a line with [ ] to make it a checkbox.' })}
          aria-label={t('session.scratchpad.title')}
          className="scratchpad-mono hide-scrollbar relative col-start-1 row-start-1 h-full w-full resize-none overflow-hidden border-0 bg-transparent text-transparent caret-(--text-primary) outline-none placeholder:text-(--text-secondary)/50 selection:bg-(--accent-primary)/30 focus:outline-none"
          style={surfaceFont}
        />
      </div>

      </div>

      {/* Completed: checked items live here instead of staying crossed out in the note */}
      {done.length > 0 && (
        // Pinned to the bottom of the card like Pending tasks' "Add task": full-width row with a top
        // border; when expanded the list opens below the row and scrolls on its own
        <div className="-mx-5 -mb-5 shrink-0 border-t border-(--text-primary)/15">
          <button
            type="button"
            onClick={toggleShowDone}
            aria-expanded={showDone}
            className="flex w-full items-center gap-3.5 px-5 py-4 text-left text-[16px] font-medium text-(--text-secondary) select-none transition-colors hover:text-(--text-primary)"
          >
            <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center">
              <ChevronDown size={20} className={showDone ? "" : "-rotate-90"} />
            </span>
            <span>
              <span className="tabular-nums">{done.length}</span>{" "}
              {t('session.scratchpad.completed', { defaultValue: 'Completed' }).toLowerCase()}
            </span>
          </button>
          {showDone && (
            <ul className="custom-scrollbar max-h-48 overflow-y-auto overscroll-contain px-5 pb-3">
              {done.map((line, i) => {
                const p = parseLine(line);
                if (p.type !== "checkbox") return null;
                return (
                  <li key={`${i}-${line}`} className="-mx-2 flex h-9 items-center gap-2.5 rounded-lg px-2 hover:bg-(--text-primary)/7">
                    <button
                      type="button"
                      onClick={() => uncheckDone(i)}
                      className="shrink-0 opacity-60 hover:opacity-100"
                      title={t('session.scratchpad.markNotDone')}
                      aria-label={t('session.scratchpad.markNotDone')}
                    >
                      <CheckCircle2 size={19} strokeWidth={2} className="text-(--accent-primary)" />
                    </button>
                    <span className="scratchpad-mono min-w-0 flex-1 truncate text-[15px] text-(--text-secondary)/80 line-through decoration-(--text-secondary)/50">{p.text}</span>
                    {p.doneAt && <span className="shrink-0 text-xs tabular-nums text-(--text-secondary)/70">{p.doneAt}</span>}
                    <button
                      type="button"
                      onClick={() => void copyText(p.text, `d${i}`)}
                      className={`shrink-0 ${
                        copiedKey === `d${i}`
                          ? "text-emerald-400 opacity-100"
                          : "text-(--text-secondary) hover:text-(--text-primary)"
                      }`}
                      title={copiedKey === `d${i}` ? t('session.scratchpad.copied') : t('session.scratchpad.copyLine')}
                      aria-label={t('session.scratchpad.copyLine')}
                    >
                      {copiedKey === `d${i}` ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDone(i)}
                      className="shrink-0 text-(--text-secondary) hover:text-red-500"
                      title={t('common.delete', { defaultValue: 'Delete' })}
                      aria-label={t('common.delete', { defaultValue: 'Delete' })}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
});

ScratchPad.displayName = "ScratchPad";

export default ScratchPad;
