import { CalendarClock, Check, Clock, Flame, Target, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { deleteLap, updateLap } from '@/store/LapActions';
import { format, parseISO } from 'date-fns';

import BaseModal from '@/shared/components/modals/BaseModal';
import { formatDurationHMS, formatHMS } from '@/shared/utils/timeUtils';
import { toast } from 'sonner';
import type { Lap } from '@/types/lap';
import { SessionTaskService } from '@/services/StudyService';
import { useSubjectColor } from '@/features/tasks/subjectColors';

interface SessionDetailsModalProps {
  session: Lap;
  onClose: () => void;
}

const SessionDetailsModal: React.FC<SessionDetailsModalProps> = ({ session, onClose }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editedSession, setEditedSession] = useState(session);
    const subjectName = session.subject_name || session.session_assignment || null;
    const pickedColor = useSubjectColor(subjectName);
    // Tasks linked to this session when it was finished (session_tasks)
    const [sessionTasks, setSessionTasks] = useState<{ id: string; title: string; assignment: string | null; done: boolean }[] | null>(null);

    useEffect(() => {
        let cancelled = false;
        SessionTaskService.getSessionTaskDetails(session.id)
            .then(list => { if (!cancelled) setSessionTasks(list); })
            .catch(error => {
                console.error("Error loading session tasks:", error);
                if (!cancelled) setSessionTasks([]);
            });
        return () => { cancelled = true; };
    }, [session.id]);

    const handleStartEditing = () => {
        setIsEditing(true);
        setEditedSession({ ...session });
    };

    const handleSaveEdit = async () => {
        try {
            const updateData = {
                name: editedSession.name,
                description: editedSession.description || "",
                session_number: editedSession.session_number,
                duration: editedSession.duration,
            };
            await updateLap(editedSession.id, updateData);
            setIsEditing(false);
        } catch (error) {
            console.error("Error updating session:", error);
            toast.error("Failed to update session");
        }
    };

    const handleDelete = async () => {
        try {
            await deleteLap(session.id);
            onClose();
        } catch (error) {
            console.error("Error deleting session:", error);
            toast.error("Failed to delete session");
        }
    };

    const handleEditChange = (field: keyof Lap, value: any) => {
        setEditedSession((prev: Lap) => ({
            ...prev,
            [field]: value,
        }));
    };

    const formatDuration = (duration: string) => {
        if (duration && duration.includes(':')) {
            return formatDurationHMS(duration);
        }

        // Fallback for original format (total minutes)
        const totalMinutes = parseInt(duration || '0') || 0;
        return formatHMS(totalMinutes * 60);
    };

    const formatDate = (dateString: string) => {
        return format(parseISO(dateString), 'MMMM d, yyyy');
    };

    const formatTime = (dateString: string) => {
        return format(parseISO(dateString), 'h:mm a');
    };

    const CAPTION = "mb-2 px-1 text-[15px] font-semibold tracking-tight text-(--text-secondary)";
    const FIELD = "w-full rounded-xl border-none bg-(--text-primary)/6 px-3 py-2 text-(--text-primary) outline-none ring-2 ring-inset ring-transparent focus:ring-(--accent-primary)/50 placeholder:text-(--text-secondary)/60";
    const doneCount = sessionTasks?.filter(t => t.done).length ?? 0;
    const stats = [
        { icon: <Clock size={15} className="text-(--accent-primary)" />, label: 'Duration', value: formatDuration(session.duration) },
        { icon: <Flame size={15} className="text-orange-500" />, label: 'Pomodoros', value: String(session.pomodoros_completed || 0) },
        { icon: <Target size={15} className="text-green-500" />, label: 'Tasks done', value: String(session.tasks_completed ?? 0) },
        { icon: <CalendarClock size={15} className="text-(--text-secondary)" />, label: 'Started', value: formatTime(session.created_at) },
    ];

    return (
        <BaseModal
            isOpen={true}
            onClose={onClose}
            title="Session Details"
            maxWidth="max-w-2xl"
            footer={
                <div className="flex items-center justify-between gap-2">
                    {isEditing ? <span /> : (
                        <button onClick={handleDelete} className="flex items-center gap-2 rounded-full px-3 py-2 text-[17px] font-semibold tracking-tight text-red-500">
                            <Trash2 size={17} /> Delete
                        </button>
                    )}
                    <div className="flex items-center gap-1">
                        {isEditing ? (
                            <>
                                <button onClick={() => setIsEditing(false)} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)">Cancel</button>
                                <button onClick={handleSaveEdit} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary)">Save</button>
                            </>
                        ) : (
                            <>
                                <button onClick={handleStartEditing} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--text-secondary) hover:text-(--text-primary)">Edit</button>
                                <button onClick={onClose} className="rounded-full px-4 py-2 text-[17px] font-semibold tracking-tight text-(--accent-primary)">Close</button>
                            </>
                        )}
                    </div>
                </div>
            }
        >
            <div className="flex flex-col gap-5 p-4 text-(--text-primary) sm:p-6">
                {/* Header: number · date, title, subject */}
                <div className="flex flex-col gap-1.5 px-1">
                    <span className="text-[15px] font-semibold tracking-tight text-(--text-secondary)">
                        Session #{session.session_number} · {formatDate(session.created_at)}
                    </span>
                    {isEditing ? (
                        <input
                            type="text"
                            value={editedSession.name}
                            onChange={(e) => handleEditChange('name', e.target.value)}
                            className={`${FIELD} text-[22px] font-semibold tracking-tight`}
                            placeholder="Session title"
                            autoFocus
                        />
                    ) : (
                        <h2 className="text-[26px] font-semibold leading-tight tracking-tight">{session.name || 'Untitled Session'}</h2>
                    )}
                    <span className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--text-secondary)">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: session.subject_color || pickedColor || '#9CA3AF' }} />
                        {subjectName || 'No assignment'}
                    </span>
                </div>

                {/* Numbers: one card, centered cells with hairlines */}
                <div className="overflow-hidden rounded-3xl border border-(--text-primary)/15">
                    <div className="-mr-px -mb-px grid grid-cols-2 *:border-r *:border-b *:border-(--text-primary)/10 sm:grid-cols-4">
                        {stats.map(({ icon, label, value }) => (
                            <div key={label} className="flex min-w-0 flex-col items-center justify-center gap-0.5 px-3 py-4 text-center">
                                <span className="flex items-center gap-1.5 text-[13px] font-semibold tracking-tight text-(--text-secondary)">{icon}{label}</span>
                                <span className="text-[22px] font-semibold leading-tight tracking-tight tabular-nums">{value}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Description */}
                {isEditing ? (
                    <div>
                        <h3 className={CAPTION}>Description</h3>
                        <textarea
                            value={editedSession.description || ''}
                            onChange={(e) => handleEditChange('description', e.target.value)}
                            className={`${FIELD} min-h-24 resize-none text-[17px] tracking-tight [field-sizing:content]`}
                            placeholder="What did you work on?"
                        />
                    </div>
                ) : session.description ? (
                    <div>
                        <h3 className={CAPTION}>Description</h3>
                        <p className="rounded-3xl border border-(--text-primary)/15 whitespace-pre-wrap px-5 py-4 text-[17px] leading-relaxed tracking-tight">{session.description}</p>
                    </div>
                ) : null}

                {/* Tasks worked on in this session */}
                <div>
                    <h3 className={`${CAPTION} flex items-baseline justify-between`}>
                        Tasks
                        {!!sessionTasks?.length && <span className="text-[13px] tabular-nums">{doneCount}/{sessionTasks.length} done</span>}
                    </h3>
                    {sessionTasks === null ? (
                        <p className="px-1 text-[15px] tracking-tight text-(--text-secondary)">Loading…</p>
                    ) : sessionTasks.length === 0 ? (
                        <p className="px-1 text-[15px] tracking-tight text-(--text-secondary)">No tasks were linked to this session.</p>
                    ) : (
                        <ul className="divide-y divide-(--text-primary)/10 overflow-hidden rounded-3xl border border-(--text-primary)/15">
                            {sessionTasks.map(task => (
                                <li key={task.id} className="flex items-center gap-3 px-5 py-3.5">
                                    <span
                                        className={`flex size-6 shrink-0 items-center justify-center rounded-full ring-2 ring-inset ${task.done ? 'text-green-500 ring-green-500' : 'ring-(--text-primary)/20'}`}
                                        aria-label={task.done ? 'Done' : 'Worked on'}
                                    >
                                        {task.done && <Check size={14} strokeWidth={3.5} />}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <div className={`truncate text-[17px] font-semibold tracking-tight ${task.done ? 'text-(--text-secondary) line-through' : ''}`}>{task.title}</div>
                                        {task.assignment && <div className="truncate text-[14px] font-semibold tracking-tight text-(--text-secondary)">{task.assignment}</div>}
                                    </div>
                                    <span className={`shrink-0 text-[14px] font-semibold tracking-tight ${task.done ? 'text-green-500' : 'text-(--text-secondary)'}`}>
                                        {task.done ? 'Done' : 'Worked on'}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </BaseModal>
    );
};

export default SessionDetailsModal; 