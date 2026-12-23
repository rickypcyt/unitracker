import BaseMenu from '@/shared/components/modals/BaseMenu';

interface SortMenuProps {
  x: number;
  y: number;
  assignmentId: string;
  onSelectSort: (assignmentId: string, sortType: string, direction: string) => void;
  onClose: () => void;
  currentSortType?: string;
  currentSortDirection?: string;
}

export const SortMenu = ({
  x,
  y,
  assignmentId,
  onSelectSort,
  onClose,
  currentSortType = 'deadline',
  currentSortDirection = 'asc'
}: SortMenuProps) => {

  const handleOptionClick = (sortOption: string) => () => {
    onSelectSort(assignmentId, sortOption, currentSortDirection);
    onClose();
  };

  const handleDirectionClick = (direction: string) => () => {
    if (currentSortType) {
      onSelectSort(assignmentId, currentSortType, direction);
    } else {
      onSelectSort(assignmentId, 'deadline', direction);
    }
    onClose();
  };

  // Floating-menu rows: soft gray on hover; the chosen option is accent text + check (no fills, no borders)
  const getOptionClassName = (optionType: string, optionValue: string) => {
    const selected = optionType === 'type' ? currentSortType === optionValue : currentSortDirection === optionValue;
    return `flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold tracking-tight hover:bg-(--text-primary)/8 ${
      selected ? 'text-(--accent-primary) after:content-["✓"]' : 'text-(--text-primary)'
    }`;
  };

  return (
    <BaseMenu
      x={x}
      y={y}
      onClose={onClose}
      aria-label="Sort options"
      className="z-9999 rounded-2xl! border! border-(--text-primary)/12! bg-(--bg-primary)/95! p-1.5! shadow-2xl! backdrop-blur-xl"
    >
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        <li
          className={getOptionClassName('type', 'alphabetical')}
          onClick={handleOptionClick('alphabetical')}
        >
          Alphabetical
        </li>
        <li
          className={getOptionClassName('type', 'deadline')}
          onClick={handleOptionClick('deadline')}
        >
          Deadline
        </li>
        <li
          className={getOptionClassName('type', 'difficulty')}
          onClick={handleOptionClick('difficulty')}
        >
          Difficulty
        </li>
        <li
          className={getOptionClassName('type', 'dateAdded')}
          onClick={handleOptionClick('dateAdded')}
        >
          Date added
        </li>

        {/* Separator */}
        <li aria-hidden className="mx-2 my-1 h-px bg-(--text-primary)/10" />

        {/* Direction Options */}
        <li
          className={getOptionClassName('direction', 'asc')}
          onClick={handleDirectionClick('asc')}
        >
          Ascending
        </li>
        <li
          className={getOptionClassName('direction', 'desc')}
          onClick={handleDirectionClick('desc')}
        >
          Descending
        </li>
      </ul>
    </BaseMenu>
  );
}; 