import type { ListItemData } from "./ListCard";
import CloseIcon from "../Common/CloseIcon";

interface ListItemProps {
  item: ListItemData;
  onToggle: () => void;
  onDelete: () => void;
}

export default function ListItem({ item, onToggle, onDelete }: ListItemProps) {
  return (
    <li className="flex items-center gap-3 group min-h-[44px]">
      <button
        type="button"
        onClick={onToggle}
        className="h-11 w-11 shrink-0 p-0"
        aria-label={item.completed ? "Mark incomplete" : "Mark complete"}
      >
        <span
          className={`flex h-7 w-7 items-center justify-center rounded border-2 border-skydark-border ${item.completed ? "bg-skydark-checkbox-completed" : "bg-skydark-surface"}`}
        >
          {item.completed && <span className="text-white text-sm font-bold">✓</span>}
        </span>
      </button>
      <span
        className={`flex-1 text-base text-skydark-text truncate ${
          item.completed ? "line-through text-skydark-text-secondary" : ""
        }`}
      >
        {item.content}
      </span>
      <button
        type="button"
        onClick={onDelete}
        className="[@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus:opacity-100 h-11 w-11 shrink-0 rounded p-0 text-skydark-text-secondary hover:bg-skydark-surface-muted hover:text-red-500"
        aria-label="Remove"
      >
        <CloseIcon className="w-4 h-4" />
      </button>
    </li>
  );
}
