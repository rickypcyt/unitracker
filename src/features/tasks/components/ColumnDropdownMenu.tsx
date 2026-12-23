import { ArrowUpDown, MoreHorizontal, Pencil, Pin, PinOff, FolderInput, Trash2 } from 'lucide-react';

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
          className={`flex h-8 w-8 items-center justify-center rounded-full ${
            columnMenu ? 'text-(--accent-primary)' : 'text-(--text-secondary) hover:text-(--text-primary)'
          }`}
          aria-label="More options"
        >
          <MoreHorizontal size={20} />
        </Dropdown.Trigger>

      <Dropdown.Popover
        className="z-9999 min-w-60 rounded-2xl border border-(--text-primary)/12 bg-(--bg-primary)/95 p-1.5 shadow-2xl backdrop-blur-xl"
        offset={6}
        placement="bottom end"
        containerPadding={10}
      >
        <Dropdown.Menu aria-label="Column options">
          <Dropdown.Item
            id="edit"
            textValue="Edit assignment name"
            onAction={() => onEditAssignment?.()}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight text-(--text-primary) cursor-pointer outline-none hover:bg-(--text-primary)/8 focus:bg-(--text-primary)/8"
          >
            <Pencil size={17} className="text-(--text-secondary)" />
            Rename
          </Dropdown.Item>

          <Dropdown.Item
            id="sort"
            textValue="Sort by"
            onAction={handleSortClick}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight text-(--text-primary) cursor-pointer outline-none hover:bg-(--text-primary)/8 focus:bg-(--text-primary)/8"
          >
            <ArrowUpDown size={17} className="text-(--text-secondary)" />
            Sort by
          </Dropdown.Item>

          <Separator className="mx-2 my-1 h-px bg-(--text-primary)/10" />

          {onTogglePin && (
            <Dropdown.Item
              id="pin"
              textValue="Pin column"
              onAction={onTogglePin}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight text-(--text-primary) cursor-pointer outline-none hover:bg-(--text-primary)/8 focus:bg-(--text-primary)/8"
            >
              {isPinned ? <PinOff size={17} className="text-(--text-secondary)" /> : <Pin size={17} className="text-(--text-secondary)" />}
              {isPinned ? 'Unpin column' : 'Pin column'}
            </Dropdown.Item>
          )}

          <Dropdown.Item
            id="move"
            textValue="Move to another workspace"
            onAction={() => onMoveToWorkspace(assignment)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight text-(--text-primary) cursor-pointer outline-none hover:bg-(--text-primary)/8 focus:bg-(--text-primary)/8"
          >
            <FolderInput size={17} className="text-(--text-secondary)" />
            Move to workspace
          </Dropdown.Item>
          
          <Separator className="mx-2 my-1 h-px bg-(--text-primary)/10" />
          <Dropdown.Item
            id="delete"
            textValue="Delete assignment"
            onAction={() => onDeleteAssignment?.(assignment)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight text-red-500 cursor-pointer outline-none hover:bg-(--text-primary)/8 focus:bg-(--text-primary)/8"
          >
            <Trash2 size={17} className="text-red-500" />
            Delete assignment
          </Dropdown.Item>
          
          
        </Dropdown.Menu>
        </Dropdown.Popover>
    </Dropdown>
  );
};

export default ColumnDropdownMenu; 