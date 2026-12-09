import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * A password box with an eye button to show or hide what was typed.
 * Keep both copies identical:
 *   resources/js/Components/PasswordInput.tsx
 *   src/components/giftnify/PasswordInput.tsx
 */
export function PasswordInput({ className = '', ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false);
  const cls = `${className.replace(/(^|\s)pr-\S+/g, ' ')} pr-12`.trim();
  return (
    <span className="relative block">
      <input {...props} type={show ? 'text' : 'password'} className={cls} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
        className="absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-[#7B6674] transition hover:bg-black/5 hover:text-[#22101D]"
      >
        {show ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
      </button>
    </span>
  );
}
