import { useState } from 'react';
import { inputCls } from './ui';

/** Free tags editor: type + Enter (or comma) to add, tap a tag to remove. */
export function TagInput(props: {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState('');

  const add = () => {
    const tag = draft.trim().replace(/,+$/, '');
    if (tag && !props.value.includes(tag)) props.onChange([...props.value, tag]);
    setDraft('');
  };

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap gap-1.5">
        {props.value.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => props.onChange(props.value.filter((t) => t !== tag))}
            className="rounded-full bg-accent-100 px-2.5 py-0.5 text-xs font-medium text-accent-700 dark:bg-accent-700/30 dark:text-accent-300"
          >
            {tag} ✕
          </button>
        ))}
      </div>
      <input
        className={inputCls}
        value={draft}
        placeholder={props.placeholder ?? 'Add and press Enter'}
        onChange={(e) => {
          if (e.target.value.endsWith(',')) {
            setDraft(e.target.value.slice(0, -1));
            add();
          } else setDraft(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
        onBlur={() => draft.trim() && add()}
      />
    </div>
  );
}
