import { createContext, useContext } from 'solid-js';
import type { Training } from './training';

export const TrainingContext = createContext<Training>();

export function useTraining(): Training {
  const training = useContext(TrainingContext);
  if (!training) throw new Error('useTraining needs the live agent above it');
  return training;
}
