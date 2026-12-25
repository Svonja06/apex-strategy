import { CATEGORY_COMPOUNDS, type Category, type Compound } from '../engine';
import { COMPOUND_STYLE } from '../lib/theme';

interface CompoundBadgeProps {
  compound: Compound;
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
  className?: string;
}

export function CompoundBadge({
  compound,
  size = 'sm',
  showLabel = false,
  className = '',
}: CompoundBadgeProps) {
  const style = COMPOUND_STYLE[compound];
  const ringSizes = {
    xs: 'h-4 w-4 text-[9px] border-[2px]',
    sm: 'h-5 w-5 text-[10px] border-[2.5px]',
    md: 'h-6 w-6 text-xs border-[3px]',
  };

  if (showLabel) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-carbon-600/80 bg-carbon-900/90 px-2 py-0.5 text-[11px] font-medium text-carbon-100 ${className}`}
      >
        <span
          className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-bold"
          style={{ backgroundColor: style.color, color: style.text }}
          aria-hidden="true"
        >
          {style.short}
        </span>
        <span>{style.label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-carbon-950 font-mono font-bold leading-none shadow-sm ${ringSizes[size]} ${className}`}
      style={{ borderColor: style.color, color: style.color }}
      title={style.label}
      aria-label={style.label}
    >
      {style.short}
    </span>
  );
}

interface CompoundSelectorProps {
  category: Category;
  value: Compound;
  onChange: (compound: Compound) => void;
  ariaLabel?: string;
}

export function CompoundSelector({
  category,
  value,
  onChange,
  ariaLabel = 'Select tyre compound',
}: CompoundSelectorProps) {
  const allowed = CATEGORY_COMPOUNDS[category];

  return (
    <div className="inline-flex items-center gap-1" role="radiogroup" aria-label={ariaLabel}>
      {allowed.map((compound) => {
        const style = COMPOUND_STYLE[compound];
        const selected = compound === value;
        return (
          <button
            key={compound}
            type="button"
            role="radio"
            aria-checked={selected}
            title={style.label}
            onClick={() => onChange(compound)}
            className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-stratA/70 ${
              selected
                ? 'scale-105 ring-2 ring-white/80 ring-offset-1 ring-offset-carbon-900'
                : 'opacity-45 hover:opacity-90'
            }`}
            style={{
              backgroundColor: selected ? style.color : '#0a0d12',
              color: selected ? style.text : style.color,
              border: `2px solid ${style.color}`,
            }}
          >
            {style.short}
          </button>
        );
      })}
    </div>
  );
}
