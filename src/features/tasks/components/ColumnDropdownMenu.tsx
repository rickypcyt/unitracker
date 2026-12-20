import { Edit2, ListOrdered, MoreVertical, Move, Pin, PinOff, Trash2 } from 'lucide-react';

import { Dropdown, Separator } from '@heroui/react';
import { useRef } from 'react';

interface ColumnDropdownMenuProps {
  assignment: string;
  tasks: any[];
  onMoveToWorkspace: (assignment: string) => void;
  columnMenu: any;
  onDeleteAssignment?: (assignment: string) => void;
  onEditAssignment?: () => void;
  onSortClick?: (assignmentId: string, position: { x: number; y: number }) => void;
  isPinned?: boolean;
  onTogglePin?: () => void;
}

const ColumnDropdownMenu = ({
  assignment,
  tasks: _tasks,
  onMoveToWorkspace,
  columnMenu,
  onDeleteAssignment,
  onEditAssignment,
  onSortClick,
  isPinned = false,
  onTogglePin,
}: ColumnDropdownMenuProps) => {
  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleSortClick = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) onSortClick?.(assignment, { x: rect.left, y: rect.bottom });
  };

  return (
    <Dropdown>
      {/* Static trigger (no scale/rotate) — same size and style as the column's "+" button */}
      <Dropdown.Trigger
          ref={triggerRef}
          className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
            columnMenu
              ? 'bg-(--accent-primary)/10 text-(--accent-primary)'
              : 'text-(--text-secondary) hover:bg-(--accent-primary)/10 hover:text-(--accent-primary)'
          }`}
          aria-label="More options"
        >
          <MoreVertical size={18} />
        </Dropdown.Trigger>

      <Dropdown.Popover
        className="min-w-[220px] bg-(--bg-secondary) rounded-lg p-1 shadow-lg border-ui border-(--border-primary) z-9999"
        offset={5}
        placement="bottom end"
        containerPadding={10}
      >
        <Dropdown.Menu aria-label="Column options">
          <Dropdown.Item
            id="edit"
            textValue="Edit assignment name"
            onAction={() => onEditAssignment?.()}
            className="flex items-center gap-2 px-3 py-2 text-sm text-(--text-primary) hover:bg-(--bg-primary) rounded-md cursor-pointer outline-none transition-colors focus:bg-(--bg-primary) focus:text-(--text-primary)"
          >
            <Edit2 size={16} className="text-(--text-secondary)" />
            Edit assignment name
          </Dropdown.Item>

          <Dropdown.Item
            id="sort"
            textValue="Sort by"
            onAction={handleSortClick}
            className="flex items-center gap-2 px-3 py-2 text-sm text-(--text-primary) hover:bg-(--bg-primary) rounded-md cursor-pointer outline-none transition-colors focus:bg-(--bg-primary) focus:text-(--text-primary)"
          >
            <ListOrdered size={16} className="text-(--text-secondary)" />
            Sort by
          </Dropdown.Item>

          <Separator className="h-px bg-(--border-primary) my-1" />

          {onTogglePin && (
            <Dropdown.Item
              id="pin"
              textValue="Pin column"
              onAction={onTogglePin}
              className="flex items-center gap-2 px-3 py-2 text-sm text-(--text-primary) hover:bg-(--bg-primary) rounded-md cursor-pointer outline-none transition-colors focus:bg-(--bg-primary) focus:text-(--text-primary)"
            >
              {isPinned ? <PinOff size={16} className="text-(--text-secondary)" /> : <Pin size={16} className="text-(--text-secondary)" />}
              {isPinned ? 'Unpin column' : 'Pin column'}
            </Dropdown.Item>
          )}

          <Dropdown.Item
            id="move"
            textValue="Move to another workspace"
            onAction={() => onMoveToWorkspace(assignment)}
            className="flex items-center gap-2 px-3 py-2 text-sm text-(--text-primary) hover:bg-(--bg-primary) rounded-md cursor-pointer outline-none transition-colors focus:bg-(--bg-primary) focus:text-(--text-primary)"
          >
            <Move size={16} className="text-(--text-secondary)" />
            Move to another workspace
          </Dropdown.Item>
          
          <Separator className="h-px bg-(--border-primary) my-1" />
          <Dropdown.Item
            id="delete"
            textValue="Delete assignment"
            onAction={() => onDeleteAssignment?.(assignment)}
            className="flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-500/10 rounded-md cursor-pointer outline-none transition-colors focus:bg-red-500/10 focus:text-red-500"
          >
            <Trash2 size={16} className="text-red-500" />
            Delete assignment (and all tasks)
          </Dropdown.Item>
          
          
        </Dropdown.Menu>
        </Dropdown.Popover>
    </Dropdown>
  );
};

export default ColumnDropdownMenu; 