interface ColorPickerProps {
  label: string;
  color: string;
  onChange: (color: string) => void;
  /** id of an element describing the current error, if any */
  errorId?: string;
}

export default function ColorPicker({
  label,
  color,
  onChange,
  errorId,
}: ColorPickerProps) {
  const inputId = label.replace(/\s+/g, "-").toLowerCase();
  const invalid = !/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color.trim());

  return (
    <div className="space-y-3">
      <label
        htmlFor={inputId}
        className="block text-xs font-medium text-muted-foreground uppercase tracking-wider"
      >
        {label}
      </label>
      <div className="flex gap-4">
        <div className="relative group">
          <input
            type="color"
            value={color}
            onChange={(e) => onChange(e.target.value)}
            className="relative h-12 w-24 rounded-lg cursor-pointer border border-[rgb(var(--rule)/0.55)] p-0 overflow-hidden"
            aria-label={`${label} Picker`}
          />
        </div>
        <div className="relative flex-1 group">
          <input
            id={inputId}
            type="text"
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            value={color}
            onChange={(e) => onChange(e.target.value)}
            className="relative w-full h-12 rounded-lg bg-black/50 border border-white/10 px-4 text-white placeholder-muted-foreground
                     focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all uppercase font-mono tracking-wider"
            placeholder="#000000"
          />
        </div>
      </div>
    </div>
  );
}
