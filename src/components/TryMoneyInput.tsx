import { useRef, type InputHTMLAttributes } from 'react';
import { formatTryDisplay } from '../lib/format.mjs';
import { maskTryMoneyInput } from '../lib/try-money.mjs';

type TryMoneyInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'inputMode' | 'type'> & {
  value: string;
  onValueChange: (value: string) => void;
};

export function TryMoneyInput({ value, onValueChange, onBlur, ...rest }: TryMoneyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <input
      {...rest}
      ref={inputRef}
      type="text"
      inputMode="decimal"
      pattern="[0-9.,]*"
      autoComplete="off"
      value={value}
      onChange={(event) => {
        const el = event.target;
        const caret = el.selectionStart ?? el.value.length;
        const { display, caret: nextCaret } = maskTryMoneyInput(el.value, caret);
        onValueChange(display);
        requestAnimationFrame(() => {
          const node = inputRef.current;
          if (!node) return;
          const pos = Math.min(nextCaret, node.value.length);
          node.setSelectionRange(pos, pos);
        });
      }}
      onBlur={(event) => {
        onValueChange(formatTryDisplay(event.target.value));
        onBlur?.(event);
      }}
    />
  );
}