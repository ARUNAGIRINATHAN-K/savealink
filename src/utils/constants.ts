import { AppSettings } from '../types';

export const APP_VERSION = '2.0.0';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app-settings',
  theme: 'light',
  defaultView: 'grid',
  defaultSort: 'newest',
  cardDensity: 'comfortable',
  sidebarCollapsed: false,
  recentSearches: [],
  onboardingDismissed: false,
  updatedAt: 0,
};

