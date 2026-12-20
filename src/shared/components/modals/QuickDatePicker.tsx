import 'react-datepicker/dist/react-datepicker.css';

import { Clock } from 'lucide-react';
import React, { useState } from 'react';
import { decrementTime, incrementTime, to12Hour, to24Hour } from '@/shared/utils/timeUtils';

import BaseModal from '@/shared/components/modals/BaseModal';
import DatePicker from 'react-datepicker';
import { registerLocale } from 'react-datepicker';
import { useDatePickerLocale, withMondayStart } from '@/shared/hooks/useDatePickerLocale';
import { parseDateFromString } from '@/shared/utils/dateUtils';

// Register all supported locales (date-fns v4 named exports)
import { enUS } from 'date-fns/locale/en-US';
import { es } from 'date-fns/locale/es';
import { hi } from 'date-fns/locale/hi';

registerLocale('en', withMondayStart(enUS));
registerLocale('es', withMondayStart(es));
registerLocale('hi', withMondayStart(hi));

interface QuickDatePickerProps {
  task: any;
  onClose: () => void;
  onSave: (task: any) => void;
}

export const QuickDatePicker: React.FC<QuickDatePickerProps> = ({
  task,
  onClose,
  onSave
}) => {
  const datePickerLocale = useDatePickerLocale();
  const [selectedDate, setSelectedDate] = useState<Date | null>(() => {
    if (!task.deadline) return null;
    const parsed = parseDateFromString(task.deadline);
    return parsed;
  });
  
  const [startTime, setStartTime] = useState(() => {
    if (task.start_at) {
      return to12Hour(task.start_at);
    }
    return '8:00 AM';
  });

  const [endTime, setEndTime] = useState(() => {
    if (task.end_at) {
      return to12Hour(task.end_at);
    }
    return '9:00 AM';
  });

  const handleSave = () => {
    const updatedTask = { ...task };

    if (selectedDate) {
      // Convert to DD/MM/YYYY format (same as TaskForm)
      const day = String(selectedDate.getDate()).padStart(2, '0');
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const year = selectedDate.getFullYear();
      const dateStr = `${day}/${month}/${year}`;

      // Set deadline in DD/MM/YYYY format
      updatedTask.deadline = dateStr;
      updatedTask.due_date = dateStr;

      // Convert start time to timestamptz format using the deadline date
      const start24 = to24Hour(startTime);
      if (start24) {
        const timeParts = start24.split(':');
        const hours = timeParts[0] || '0';
        const minutes = timeParts[1] || '0';

        // Create timestamp manually to avoid timezone conversion
        const dateStr = `${year}-${month}-${day}`;
        updatedTask.start_at = `${dateStr} ${hours}:${minutes}:00+00`;
      }

      // Convert end time to timestamptz format using the deadline date
      const end24 = to24Hour(endTime);
      if (end24) {
        const timeParts = end24.split(':');
        const hours = timeParts[0] || '0';
        const minutes = timeParts[1] || '0';

        // Create timestamp manually to avoid timezone conversion
        const dateStr = `${year}-${month}-${day}`;
        updatedTask.end_at = `${dateStr} ${hours}:${minutes}:00+00`;
      }
    } else {
      updatedTask.deadline = '';
      updatedTask.due_date = '';
      updatedTask.start_at = null;
      updatedTask.end_at = null;
    }

    onSave(updatedTask);
    onClose();
  };

  const handleClearDate = () => {
    setSelectedDate(null);
    setStartTime('8:00 AM');
    setEndTime('9:00 AM');
  };

  return (
    <BaseModal isOpen onClose={onClose} title="Set Date & Time" maxWidth="max-w-md">
      {/* Calendar */}
      <div className="mb-4">
        <DatePicker
          selected={selectedDate}
          onChange={setSelectedDate}
          dateFormat="dd/MM/yyyy"
          placeholderText="Select date"
          inline
          calendarClassName="bg-(--bg-primary) border-0 text-(--text-primary) w-full"
          dayClassName={(date: Date) =>
            date.getDay() === 0 || date.getDay() === 6 ? 'text-red-500' : ''
          }
          locale={datePickerLocale?.locale}
        />
      </div>

      {/* Clear Date Button */}
      <div className="mb-4">
        <button
          onClick={handleClearDate}
          className="w-full px-3 py-2 text-sm text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) rounded-md transition-colors"
        >
          Clear Date
        </button>
      </div>

      {/* Time - Only show if date is selected */}
      {selectedDate && (
        <div className="border-t border-(--border-primary) pt-4">
          <div className="flex items-center gap-2 mb-3">
            <Clock size={16} className="text-(--text-primary)" />
            <span className="text-sm font-medium text-(--text-primary)">Task Time</span>
          </div>
          
          <div className="max-w-xs mx-auto space-y-3">
            {/* Task Start Time */}
            <div>
              <label className="block text-xs font-medium text-(--text-secondary) mb-1">
                Task Start Time
              </label>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setStartTime(decrementTime(startTime))}
                  className="p-1 text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) rounded transition-colors"
                >
                  −
                </button>
                <input
                  type="text"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="flex-1 px-2 py-1 text-sm bg-(--bg-primary) border-ui border-(--border-primary) rounded text-(--text-primary) text-center"
                  placeholder="8:00 AM"
                />
                <button
                  onClick={() => setStartTime(incrementTime(startTime))}
                  className="p-1 text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) rounded transition-colors"
                >
                  +
                </button>
              </div>
            </div>

            {/* Task End Time */}
            <div>
              <label className="block text-xs font-medium text-(--text-secondary) mb-1">
                Task End Time
              </label>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setEndTime(decrementTime(endTime))}
                  className="p-1 text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) rounded transition-colors"
                >
                  −
                </button>
                <input
                  type="text"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="flex-1 px-2 py-1 text-sm bg-(--bg-primary) border-ui border-(--border-primary) rounded text-(--text-primary) text-center"
                  placeholder="9:00 AM"
                />
                <button
                  onClick={() => setEndTime(incrementTime(endTime))}
                  className="p-1 text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) rounded transition-colors"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2 mt-4 pt-4 border-t border-(--border-primary)">
        <button
          onClick={onClose}
          className="flex-1 px-3 py-2 text-sm text-(--text-secondary) hover:text-(--text-primary) hover:bg-(--bg-secondary) rounded-md transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          className="flex-1 px-3 py-2 text-sm text-(--accent-primary) border-ui border-(--accent-primary) bg-transparent hover:bg-(--accent-primary)/10 rounded-md transition-colors"
        >
          Save
        </button>
      </div>
    </BaseModal>
  );
};
