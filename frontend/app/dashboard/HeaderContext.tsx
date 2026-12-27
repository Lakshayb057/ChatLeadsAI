'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

interface HeaderContextValue {
  actions: React.ReactNode;
  setActions: (node: React.ReactNode) => void;
  filters: React.ReactNode;
  setFilters: (node: React.ReactNode) => void;
}

const HeaderContext = createContext<HeaderContextValue>({
  actions: null,
  setActions: () => {},
  filters: null,
  setFilters: () => {},
});

export function HeaderProvider({ children }: { children: React.ReactNode }) {
  const [actions, setActions] = useState<React.ReactNode>(null);
  const [filters, setFilters] = useState<React.ReactNode>(null);
  return (
    <HeaderContext.Provider value={{ actions, setActions, filters, setFilters }}>
      {children}
    </HeaderContext.Provider>
  );
}

export function useHeaderActions() {
  return useContext(HeaderContext);
}

export function TopBarActions({ children }: { children: React.ReactNode }) {
  const { setActions } = useHeaderActions();

  useEffect(() => {
    setActions(children);
    return () => setActions(null);
  }, [children, setActions]);

  return null;
}

export function TopBarFilters({ children }: { children: React.ReactNode }) {
  const { setFilters } = useHeaderActions();

  useEffect(() => {
    setFilters(children);
    return () => setFilters(null);
  }, [children, setFilters]);

  return null;
}
