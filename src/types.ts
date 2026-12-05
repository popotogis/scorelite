export type SynthPreset = 'piano' | 'pad' | 'sine';

export interface ScoreRecord {
  id: string;
  title: string;
  fileName: string;
  xml: string;
  addedAt: number;
  isSample?: boolean;
  isBundled?: boolean;
}

export interface PartState {
  index: number;
  name: string;
  volume: number; // 0.0 - 1.5 (1.0 = 100%)
  muted: boolean;
  solo: boolean;
  visible: boolean;
}

export type DrumKind =
  | 'kick'
  | 'snare'
  | 'rim'
  | 'hihat-closed'
  | 'hihat-open'
  | 'hihat-pedal'
  | 'tom-high'
  | 'tom-low'
  | 'tom-floor'
  | 'crash'
  | 'ride';

export interface TimelineNote {
  instrumentIndex: number;
  midi: number;
  durationBeats: number;
  isPercussion: boolean;
  drumKind?: DrumKind;
  isTieContinuation: boolean;
}

export interface TimelineStep {
  stepIndex: number;
  measureNumber: number;
  startBeat: number;
  durationBeats: number;
  bpm: number;
  notes: TimelineNote[];
}

export interface ScoreTimeline {
  steps: TimelineStep[];
  totalBeats: number;
  totalMeasures: number;
  baseBpm: number;
  beatsPerMeasure: number;
}

export interface LoopConfig {
  enabled: boolean;
  startMeasure: number;
  endMeasure: number;
}
