import React from 'react';

interface FormInputProps {
  id: string;
  label?: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: 'text' | 'number' | 'email' | 'password' | 'date';
  error?: string;
  className?: string;
  required?: boolean;
  placeholder?: string;
  min?: string | number;
  max?: string | number;
}

export const FormInput: React.FC<FormInputProps> = ({
  id,
  label,
  value,
  onChange,
  type = 'text',
  error,
  className = '',
  required = false,
  placeholder = '',
  min,
  max,
  ...props
}) => (
  <div className="flex flex-col h-full">
    <div className="flex-1 flex flex-col">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-(--text-primary) mb-2 min-h-[20px]">
          {label} {required && (!value || String(value).trim() === '') && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="flex-1 flex flex-col">
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full px-3 py-2 bg-(--bg-primary) border-ui ${
            error ? 'border-red-500' : 'border-(--border-primary)'
          } rounded-lg text-(--text-primary) placeholder-(--text-secondary) focus:outline-none focus:border-(--accent-primary) ${className}`}
          placeholder={placeholder}
          min={min}
          max={max}
          {...props}
        />
      </div>
    </div>
    {error && <p className="mt-1 text-base text-red-500">{error}</p>}
  </div>
);

interface FormTextareaProps {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  className?: string;
  required?: boolean;
  placeholder?: string;
  rows?: number;
}

export const FormTextarea: React.FC<FormTextareaProps> = ({
  id,
  label,
  value,
  onChange,
  error,
  className = '',
  required = false,
  placeholder = '',
  rows = 3,
  ...props
}) => (
  <div className="mb-4">
    {label && (
      <label htmlFor={id} className="block text-base font-medium text-(--text-primary) mb-2">
        {label} {required && (!value || value.trim() === '') && <span className="text-red-500">*</span>}
      </label>
    )}
    <textarea
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full px-3 py-2 bg-(--bg-primary) border-ui ${
        error ? 'border-red-500' : 'border-(--border-primary)'
      } rounded-lg text-(--text-primary) placeholder-(--text-secondary) focus:outline-none focus:border-(--accent-primary) ${className}`}
      placeholder={placeholder}
      rows={rows}
      {...props}
    />
    {error && <p className="mt-1 text-base text-red-500">{error}</p>}
  </div>
);
