import { Calendar, CheckCircle2, Circle, Clock, Edit2, Flame, ListChecks, Target, Trash2 } from 'lucide-react';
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

    return (
        <BaseModal
            isOpen={true}
            onClose={onClose}
            title="Session Details"
            maxWidth="max-w-2xl"
            className="overflow-visible"
        >
            <div className="text-(--text-primary)">
                {/* Header */}
                <div className="bg-linear-to-r from-(--accent-primary) to-(--accent-secondary) p-4 text-white">
                    <div className="flex items-start justify-between">
                        <div className="flex-1">
                            <div className="flex items-center gap-3 mb-1">
                                <span className="text-sm font-medium bg-white/20 px-3 py-1 rounded-full">
                                    Session #{session.session_number}
                                </span>
                            </div>
                            <h2 className="text-xl font-bold mb-1">
                                {isEditing ? (
                                    <input
                                        type="text"
                                        value={editedSession.name}
                                        onChange={(e) => handleEditChange('name', e.target.value)}
                                        className="bg-white/20 border-ui border-white/30 rounded-lg px-3 py-1 text-white placeholder-white/70 w-full max-w-md"
                                        placeholder="Session title"
                                    />
                                ) : (
                                    session.name || 'Untitled Session'
                                )}
                            </h2>
                            <div className="flex items-center gap-2 mb-1">
                                <div 
                                    className="w-4 h-4 rounded-full"
                                    style={{ backgroundColor: session.subject_color || pickedColor || '#9CA3AF' }}
                                />
                                <span className="text-white/90 text-sm font-medium">
                                    {subjectName || 'No assignment'}
                                </span>
                            </div>
                            <p className="text-white/90 text-sm">
                                {formatDate(session.created_at)} • {formatTime(session.created_at)}
                            </p>
                        </div>
                        <div className="flex gap-2">
                            {isEditing ? (
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setIsEditing(false)}
                                        className="border-ui border-white/40 hover:bg-white/15 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleSaveEdit}
                                        className="border-ui border-white text-white hover:bg-white/15 rounded-lg px-3 py-2 text-sm font-semibold transition-colors"
                                    >
                                        Save
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <button
                                        onClick={handleStartEditing}
                                        className="bg-white/20 hover:bg-white/30 rounded-lg p-2 transition-colors"
                                    >
                                        <Edit2 size={16} />
                                    </button>
                                    <button
                                        onClick={handleDelete}
                                        className="bg-red-500/80 hover:bg-red-500 rounded-lg p-2 transition-colors"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="p-6 space-y-6">
                    {/* Description */}
                    {isEditing ? (
                        <div>
                            <label className="block text-sm font-medium text-(--text-secondary) mb-2">
                                Description
                            </label>
                            <textarea
                                value={editedSession.description || ''}
                                onChange={(e) => handleEditChange('description', e.target.value)}
                                className="w-full p-3 border-ui border-(--border-primary) rounded-lg bg-(--bg-secondary) text-(--text-primary) resize-none"
                                rows={3}
                                placeholder="Add session description..."
                            />
                        </div>
                    ) : (
                        session.description && (
                            <div className="bg-(--bg-secondary) rounded-lg p-4">
                                <h3 className="text-sm font-medium text-(--text-secondary) mb-2">Description</h3>
                                <p className="text-(--text-primary) whitespace-pre-wrap">{session.description}</p>
                            </div>
                        )
                    )}

                    {/* Session Information List */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <h3 className="text-lg font-semibold text-(--text-primary) mb-4 lg:col-span-2">Session Information</h3>
                        
                        {/* Duration */}
                        <div className="flex items-center justify-between p-4 bg-(--bg-secondary) rounded-lg border-ui border-(--border-primary) hover:bg-(--bg-tertiary) transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="bg-blue-100 dark:bg-blue-900/30 p-2 rounded-lg">
                                    <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                                </div>
                                <div>
                                    <div className="font-medium text-(--text-primary)">Duration</div>
                                    <div className="text-sm text-(--text-secondary)">Total session time</div>
                                </div>
                            </div>
                            <div className="text-lg font-semibold text-(--text-primary)">
                                {formatDuration(session.duration)}
                            </div>
                        </div>

                        {/* Tasks Completed */}
                        <div className="flex items-center justify-between p-4 bg-(--bg-secondary) rounded-lg border-ui border-(--border-primary) hover:bg-(--bg-tertiary) transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="bg-green-100 dark:bg-green-900/30 p-2 rounded-lg">
                                    <Target className="w-5 h-5 text-green-600 dark:text-green-400" />
                                </div>
                                <div>
                                    <div className="font-medium text-(--text-primary)">Tasks Completed</div>
                                    <div className="text-sm text-(--text-secondary)">Tasks finished during session</div>
                                </div>
                            </div>
                            <div className="text-lg font-semibold text-(--text-primary)">
                                {session.tasks_completed}
                            </div>
                        </div>

                        {/* Pomodoros */}
                        <div className="flex items-center justify-between p-4 bg-(--bg-secondary) rounded-lg border-ui border-(--border-primary) hover:bg-(--bg-tertiary) transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="bg-orange-100 dark:bg-orange-900/30 p-2 rounded-lg">
                                    <Flame className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                                </div>
                                <div>
                                    <div className="font-medium text-(--text-primary)">Pomodoros Completed</div>
                                    <div className="text-sm text-(--text-secondary)">Focus sessions completed</div>
                                </div>
                            </div>
                            <div className="text-lg font-semibold text-(--text-primary)">
                                {session.pomodoros_completed || 0}
                            </div>
                        </div>

                        {/* Session Date */}
                        <div className="flex items-center justify-between p-4 bg-(--bg-secondary) rounded-lg border-ui border-(--border-primary) hover:bg-(--bg-tertiary) transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="bg-indigo-100 dark:bg-indigo-900/30 p-2 rounded-lg">
                                    <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                                </div>
                                <div>
                                    <div className="font-medium text-(--text-primary)">Session Date</div>
                                    <div className="text-sm text-(--text-secondary)">When the session took place</div>
                                </div>
                            </div>
                            <div className="text-lg font-semibold text-(--text-primary)">
                                {formatDate(session.created_at)}
                            </div>
                        </div>

                        </div>

                    {/* Tasks worked on in this session */}
                    <div>
                        <h3 className="text-lg font-semibold text-(--text-primary) mb-3 flex items-center gap-2">
                            <ListChecks size={18} /> Tasks this session
                        </h3>
                        {sessionTasks === null ? (
                            <p className="text-sm text-(--text-secondary)">Loading…</p>
                        ) : sessionTasks.length === 0 ? (
                            <p className="text-sm text-(--text-secondary)">No tasks were linked to this session.</p>
                        ) : (
                            <ul className="space-y-2">
                                {sessionTasks.map(task => (
                                    <li key={task.id} className="flex items-center gap-3 p-3 bg-(--bg-secondary) rounded-lg border-ui border-(--border-primary)">
                                        {task.done
                                            ? <CheckCircle2 size={18} className="shrink-0 text-green-500" aria-label="Done" />
                                            : <Circle size={18} className="shrink-0 text-(--text-secondary)" aria-label="Worked on" />}
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate font-medium text-(--text-primary)">{task.title}</div>
                                            {task.assignment && <div className="truncate text-xs text-(--text-secondary)">{task.assignment}</div>}
                                        </div>
                                        <span className={`shrink-0 text-xs font-medium ${task.done ? 'text-green-500' : 'text-(--text-secondary)'}`}>
                                            {task.done ? 'Done' : 'Worked on'}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </div>
        </BaseModal>
    );
};

export default SessionDetailsModal; 