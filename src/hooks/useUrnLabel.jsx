import { createContext, useContext } from 'react';

export const UrnLabelContext = createContext('URN');

export function useUrnLabel() {
  return useContext(UrnLabelContext) || 'URN';
}
