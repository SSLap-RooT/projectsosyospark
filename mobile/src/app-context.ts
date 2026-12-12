import { createContext, useContext } from 'react';
import type { SessionUser } from '@sosyospark/contracts';
import type { Route } from './routes';
export type AppContextValue = {
  user: SessionUser;
  navigate: (route: Route) => void;
  logout: () => Promise<void>;
  updateUser: (user: SessionUser) => void;
  setComposeBusy: (busy: boolean) => void;
  revision: number;
};
export const AppContext = createContext<AppContextValue | null>(null);
export const useApp = () => useContext(AppContext)!;
