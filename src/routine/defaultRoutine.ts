import type { Routine } from './types';

export const DEFAULT_ROUTINE: Routine = {
  id: 'daily-reset',
  name: 'Daily Reset',
  description: 'Stability, activation, release and recovery.',
  phases: [
    {
      id: 'stability',
      name: 'Stability',
      repetitions: 8,
      intervals: [
        { id: 'hold', label: 'Hold', durationSeconds: 5, type: 'active' },
        { id: 'rest', label: 'Rest', durationSeconds: 5, type: 'rest' },
      ],
    },
    {
      id: 'activation',
      name: 'Activation',
      repetitions: 10,
      intervals: [
        { id: 'pulse', label: 'Pulse', durationSeconds: 1, type: 'active' },
        { id: 'rest', label: 'Rest', durationSeconds: 2, type: 'rest' },
      ],
    },
    {
      id: 'release',
      name: 'Release',
      repetitions: 12,
      intervals: [
        { id: 'inhale', label: 'Inhale', durationSeconds: 5, type: 'breathing', breath: 'in' },
        { id: 'exhale', label: 'Exhale', durationSeconds: 5, type: 'breathing', breath: 'out' },
      ],
    },
    {
      id: 'recovery',
      name: 'Recovery',
      repetitions: 1,
      intervals: [{ id: 'relax', label: 'Relax', durationSeconds: 70, type: 'recovery' }],
    },
  ],
};
