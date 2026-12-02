import { Check } from 'lucide-react';

interface M3SwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
}

export function M3Switch({ checked, onChange, ariaLabel }: M3SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className="hub-switch"
    >
      <span aria-hidden="true" className="hub-switch-track">
        <span className="hub-switch-thumb">
          {checked && <Check size={12} strokeWidth={3} />}
        </span>
      </span>
    </button>
  );
}
