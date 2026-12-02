import { forwardRef, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { formatNumber, parseNumber } from '../domain/number';

interface Props {
  value: number;
  onChange: (v: number) => void;
  decimal?: boolean;
  min?: number;
  max?: number;
  id?: string;
  className?: string;
  style?: CSSProperties;
  'aria-label'?: string;
  /** called on Enter, e.g. to move to the next box */
  onEnter?: () => void;
}

/**
 * Number box that's easy to type into on a phone:
 * number keypad, select-all on focus (no more "010"), may be empty while typing,
 * accepts decimal commas, and falls back to the last good value on blur.
 */
export const NumberInput = forwardRef<HTMLInputElement, Props>(function NumberInput(
  { value, onChange, decimal = false, min = 0, max, id, className = 'input num', style, onEnter, ...rest },
  ref,
) {
  const [text, setText] = useState(formatNumber(value));
  const [focused, setFocused] = useState(false);
  // The tap that focuses the box would otherwise move the caret and undo our select-all.
  const justFocused = useRef(false);

  useEffect(() => {
    if (!focused) setText(formatNumber(value));
  }, [value, focused]);

  const clamp = (n: number) => {
    let v = Math.max(min, n);
    if (max !== undefined) v = Math.min(max, v);
    return decimal ? v : Math.round(v);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (onEnter) onEnter();
      else (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <input
      ref={ref}
      id={id}
      className={className}
      style={style}
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      enterKeyHint={onEnter ? 'next' : 'done'}
      autoComplete="off"
      value={text}
      aria-label={rest['aria-label']}
      onFocus={(e) => {
        setFocused(true);
        justFocused.current = true;
        e.currentTarget.select();
      }}
      onMouseUp={(e) => {
        if (justFocused.current) e.preventDefault();
        justFocused.current = false;
      }}
      onTouchEnd={() => {
        justFocused.current = false;
      }}
      onChange={(e) => {
        const t = e.target.value.replace(/[^0-9.,]/g, '');
        setText(t);
        const n = parseNumber(t);
        if (n !== null) onChange(clamp(n));
      }}
      onBlur={() => {
        setFocused(false);
        const n = parseNumber(text);
        const v = n === null ? value : clamp(n);
        if (v !== value) onChange(v);
        setText(formatNumber(v));
      }}
      onKeyDown={onKey}
    />
  );
});
