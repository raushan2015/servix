// Author: RAUSHAN KUMAR CHAUDHARY
import { Eye, EyeOff } from 'lucide-react';
import { inputCls } from './input-class';
import { t } from '@/lib/i18n';

/** Password field with show/hide toggle. */
export function PasswordInput({
  value,
  onChange,
  visible,
  onToggle,
  bad,
  placeholder,
  autoComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  visible: boolean;
  onToggle: () => void;
  bad: boolean;
  placeholder: string;
  autoComplete: string;
}) {
  return (
    <span className="relative block">
      <input
        type={visible ? 'text' : 'password'}
        className={`${inputCls(bad, true)} pr-[2.4rem]`}
        placeholder={placeholder}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={visible ? t('Hide password') : t('Show password')}
        className="absolute top-1/2 right-[0.75rem] -translate-y-1/2 text-[#3b4658]"
      >
        {visible ? <Eye className="h-[1.05rem] w-[1.05rem]" /> : <EyeOff className="h-[1.05rem] w-[1.05rem]" />}
      </button>
    </span>
  );
}
