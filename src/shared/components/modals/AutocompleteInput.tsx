import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import React from 'react';

interface AutocompleteInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  suggestions?: string[];
  placeholder?: string;
  error?: string;
  required?: boolean;
  className?: string;
  inputClassName?: string;
}

const AutocompleteInput: React.FC<AutocompleteInputProps> = ({
  id,
  value,
  onChange,
  suggestions = [],
  placeholder = '',
  error,
  required = false,
  className = '',
  inputClassName = '',
  ...props
}) => {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filtered, setFiltered] = useState<string[]>([]); // Explicitly type as string[]
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (showSuggestions && filtered.length > 0 && activeIndex >= 0) {
      const el = document.getElementById(`${id}-suggestion-${activeIndex}`);
      if (el) el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, showSuggestions, filtered, id]);

  useEffect(() => {
    if (!showSuggestions) setActiveIndex(-1);
  }, [showSuggestions]);

  const resizeToContent = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    // scrollHeight excludes borders; add them back so border-box doesn't squeeze the text
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  };

  useEffect(() => {
    if (inputRef.current) resizeToContent(inputRef.current);
  }, [value]);

  // Show every suggestion when empty, otherwise the ones that match
  const filterFor = (val: string) => (val
    ? suggestions.filter(s => s.toLowerCase().includes(val.toLowerCase()))
    : suggestions);
  const openList = () => {
    setFiltered(filterFor(value));
    setShowSuggestions(true);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    resizeToContent(e.target);
    onChange(val);
    setFiltered(filterFor(val));
    setShowSuggestions(true);
  };

  const handleSuggestionClick = (suggestion: string) => {
    onChange(suggestion);
    setShowSuggestions(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (!showSuggestions || filtered.length === 0)) {
      // Prevent newline insertion; let the form's onKeyDown handle submit
      e.preventDefault();
      return;
    }
    if (!showSuggestions || filtered.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      setActiveIndex((prev) => {
        const nextIndex = prev < 0 ? 0 : prev + (e.shiftKey ? -1 : 1);
        return (nextIndex + filtered.length) % filtered.length;
      });
      return;
    }

    if (e.key === 'Enter') {
      const indexToUse = activeIndex >= 0 ? activeIndex : 0;
      if (filtered[indexToUse]) {
        e.preventDefault();
        e.stopPropagation();
        onChange(filtered[indexToUse]);
        setShowSuggestions(false);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.stopPropagation();
      setShowSuggestions(false);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <textarea
        id={id}
        ref={inputRef}
        rows={1}
        value={value}
        onChange={handleInputChange}
        onFocus={openList}
        onClick={openList}
        onBlur={() => setTimeout(() => setShowSuggestions(false), 100)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`block w-full border-0 py-2 pl-3 pr-9 rounded-xl bg-(--text-primary)/6 hover:bg-(--text-primary)/9 ring-1 ring-transparent focus:outline-none focus:ring-(--accent-primary)/50 focus:bg-(--text-primary)/9 transition-colors ${
          error ? 'ring-red-500/60!' : ''
        } font-medium tracking-tight text-(--text-primary) placeholder-(--text-secondary)/60 resize-none overflow-hidden leading-6 ${inputClassName}`}
        autoComplete="off"
        {...props}
      />
      {suggestions.length > 0 && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Show suggestions"
          onMouseDown={e => { e.preventDefault(); if (showSuggestions) setShowSuggestions(false); else { inputRef.current?.focus(); openList(); } }}
          className="absolute right-1.5 top-[1.25rem] -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-(--text-secondary) hover:text-(--text-primary)"
        >
          <ChevronDown size={16} className={showSuggestions && filtered.length > 0 ? 'rotate-180' : ''} />
        </button>
      )}
      {showSuggestions && filtered.length > 0 && (
        <ul
          ref={listRef}
          role="listbox"
          className="absolute z-9999 mt-1.5 w-full max-h-60 overflow-y-auto rounded-2xl border border-(--text-primary)/12 bg-(--bg-primary)/95 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl"
        >
          {filtered.map((suggestion, idx) => (
            <li
              id={`${id}-suggestion-${idx}`}
              key={suggestion}
              role="option"
              aria-selected={suggestion === value}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 cursor-pointer select-none transition-colors font-medium tracking-tight ${
                idx === activeIndex ? 'bg-(--text-primary)/8' : ''
              } ${suggestion === value ? 'text-(--accent-primary)' : 'text-(--text-primary)'}`}
              onMouseDown={() => handleSuggestionClick(suggestion)}
              onMouseEnter={() => setActiveIndex(idx)}
            >
              <span className="flex-1 truncate">{suggestion}</span>
              {suggestion === value && <Check size={16} className="shrink-0" />}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
    </div>
  );
};

export default AutocompleteInput; 