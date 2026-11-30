import { createContext, useContext } from 'react';

export const UrnLabelContext = createContext({ label: 'URN', length: 7 });

export function useUrnConfig() {
  const ctx = useContext(UrnLabelContext);
  if (typeof ctx === 'string') return { label: ctx, length: 7 };
  return ctx || { label: 'URN', length: 7 };
}

export function useUrnLabel() {
  const config = useUrnConfig();
  return config.label;
}

export function useUrnLength() {
  const config = useUrnConfig();
  return config.length || 7;
}

