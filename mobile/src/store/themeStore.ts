import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

type ThemeStore = {
  isDark: boolean;
  toggle: () => void;
};

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      isDark: true,
      toggle: () => set(s => ({ isDark: !s.isDark })),
    }),
    {
      name: 'al-gazi-theme',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
