import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useUpdateTaskSuccess } from "@/store/appStore";

/** Shown on a task the user marked as "Working on this"; clicking it clears the flag */
const ActiveTaskPill = ({ task }: { task: any }) => {
  const { user } = useAuth();
  const updateTaskSuccess = useUpdateTaskSuccess();

  const stopWorking = async () => {
    const updated = { ...task, activetask: false, status: task.completed ? "completed" : "todo" };
    updateTaskSuccess(updated);
    if (!user) return;
    const { error } = await supabase
      .from("tasks")
      .update({ activetask: false, status: updated.status })
      .eq("id", task.id);
    if (error) {
      console.error("Error clearing active task:", error);
      updateTaskSuccess(task); // revert optimistic update
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void stopWorking();
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      title="Working on it — click to stop"
      aria-label="Working on this task. Click to stop"
      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-(length:--t-meta,13px) font-semibold leading-none select-none text-(--accent-primary)"
      style={{ backgroundColor: "color-mix(in srgb, currentColor 12%, transparent)" }}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-(--accent-primary) animate-pulse" />
      Working on it
    </button>
  );
};

export default ActiveTaskPill;
