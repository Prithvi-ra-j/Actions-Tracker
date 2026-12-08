import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { ReduceMotion, ReducedMotionConfig } from 'react-native-reanimated';
import { settingsRepository } from '../db/launchRepositories';

const MotionContext = createContext({ liteMotion: false, setLiteMotion: (_value: boolean) => {} });

export function MotionPreferenceProvider({ children }: { children: ReactNode }) {
  const [liteMotion, setLiteMotionState] = useState(false);

  useEffect(() => {
    settingsRepository.getById('liteMotion').then(record => setLiteMotionState(record?.value === true)).catch(() => undefined);
  }, []);

  function setLiteMotion(value: boolean) {
    setLiteMotionState(value);
    void settingsRepository.create({ id: 'liteMotion', key: 'liteMotion', value });
  }

  return (
    <MotionContext.Provider value={{ liteMotion, setLiteMotion }}>
      <ReducedMotionConfig mode={liteMotion ? ReduceMotion.Always : ReduceMotion.System} />
      {children}
    </MotionContext.Provider>
  );
}

export function useMotionPreference() {
  return useContext(MotionContext);
}