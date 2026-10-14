import { useState } from 'react';
import { inputCls } from './ui';
import { Icon } from './Icon';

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
            aria-label={`Remove ${tag}`}
            onClick={() => props.onChange(props.value.filter((t) => t !== tag))}
            className="flex items-center gap-1 rounded-full border border-line bg-soft px-2.5 py-1 text-xs text-ink transition-colors hover:border-ink"
          >
            {tag}
            <Icon name="close" size={11} strokeWidth={2} className="text-muted" />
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
