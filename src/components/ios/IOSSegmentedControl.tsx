interface SegmentOption<T extends string> {
  id: T;
  label: string;
}

interface IOSSegmentedControlProps<T extends string> {
  options: Array<SegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
}

export function IOSSegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: IOSSegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  const count = Math.max(1, options.length);

  return (
    <div
      role="tablist"
      className="relative grid rounded-[9px] bg-[#E5E5EA]/85 p-[2px] dark:bg-fill-dark"
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[2px] bottom-[2px] left-[2px] rounded-[7px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.14)] transition-transform duration-200 ease-out dark:bg-[#636366]"
        style={{
          width: `calc((100% - 4px) / ${count})`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />

      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`relative z-10 min-h-[34px] truncate rounded-[7px] px-2 text-[13px] font-semibold tracking-tight transition-colors ${
              active
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-white/65'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
