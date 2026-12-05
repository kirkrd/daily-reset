export const INTERVAL_TYPES = ['active', 'rest', 'breathing', 'recovery'] as const;
export type IntervalType = (typeof INTERVAL_TYPES)[number];

/** Direction of a breathing interval. Drives the expand/contract animation. */
export type BreathDirection = 'in' | 'out' | 'hold';

export interface Interval {
  id: string;
  label: string;
  durationSeconds: number;
  type: IntervalType;
  breath?: BreathDirection;
}

export interface Phase {
  id: string;
  name: string;
  repetitions: number;
  intervals: Interval[];
}

export interface Routine {
  id: string;
  name: string;
  description?: string;
  phases: Phase[];
}

/** One executable step: a single interval of a single repetition, with its position on the timeline. */
export interface CompiledStep {
  index: number;
  phaseId: string;
  phaseName: string;
  phaseIndex: number;
  /** 1-based repetition within the phase. */
  repetition: number;
  totalRepetitions: number;
  interval: Interval;
  durationMs: number;
  /** Offset from the start of the session (excluding preparation). */
  startMs: number;
  endMs: number;
}

export interface CompiledRoutine {
  routine: Routine;
  steps: CompiledStep[];
  totalMs: number;
}
