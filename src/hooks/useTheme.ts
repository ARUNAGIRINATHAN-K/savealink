import { useEffect } from 'react';

export function useThemeSync(): void {
  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);
}
