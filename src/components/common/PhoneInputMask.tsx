import React from 'react';
import { Phone } from 'lucide-react';
import { formatPhoneNumber, cleanPhoneNumber } from '../../utils/phoneFormatter';

interface PhoneInputMaskProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (formatted: string, rawDigits: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  label?: string;
  error?: string;
  helpText?: string;
}

export const PhoneInputMask: React.FC<PhoneInputMaskProps> = ({
  id,
  name,
  value,
  onChange,
  required = false,
  disabled = false,
  placeholder = '(425) 555-0199',
  className = '',
  label,
  error,
  helpText,
}) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const formatted = formatPhoneNumber(rawVal);
    const rawDigits = cleanPhoneNumber(rawVal);
    onChange(formatted, rawDigits);
  };

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
        >
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      <div className="relative rounded-xl shadow-2xs">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
          <Phone className="h-4 w-4" />
        </div>
        <input
          type="tel"
          id={id}
          name={name}
          required={required}
          disabled={disabled}
          value={value}
          onChange={handleChange}
          maxLength={14}
          placeholder={placeholder}
          className={`block w-full rounded-xl border pl-10 pr-3.5 py-2 text-sm transition-colors focus:outline-none focus:ring-2 ${
            error
              ? 'border-rose-300 text-rose-900 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 text-slate-900 focus:border-indigo-500 focus:ring-indigo-500/20'
          } ${disabled ? 'bg-slate-100 cursor-not-allowed text-slate-500' : 'bg-white'} ${className}`}
        />
      </div>

      {helpText && !error && (
        <p className="mt-1 text-[11px] text-slate-500">{helpText}</p>
      )}
      {error && <p className="mt-1 text-[11px] text-rose-600 font-medium">{error}</p>}
    </div>
  );
};
