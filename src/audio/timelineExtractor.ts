import {
  ClefEnum,
  MidiInstrument,
  NoteEnum,
  NoteHeadShape,
  type Instrument,
  type Note,
  type OpenSheetMusicDisplay,
} from 'opensheetmusicdisplay';
import type { DrumKind, ScoreTimeline, TimelineNote, TimelineStep } from '../types';

/**
 * パーカッション音符の表示位置 (displayStepUnpitched / displayOctaveUnpitched) と
 * 音符頭 (Notehead.Shape) から、MuseScore標準ドラム記譜の楽器種別を判定する。
 */
function detectDrumKind(note: Note): DrumKind {
  const step =
    note.displayStepUnpitched != null ? note.displayStepUnpitched : note.Pitch?.FundamentalNote;
  const oct =
    note.displayOctaveUnpitched != null
      ? note.displayOctaveUnpitched
      : note.Pitch
        ? note.Pitch.Octave + 3
        : 4;
  const shape = note.Notehead?.Shape;
  const isX = shape === NoteHeadShape.X;
  const isCircleX = shape === NoteHeadShape.CIRCLEX;

  // ハイハット・シンバル系 (上段)
  if (step === NoteEnum.G && oct >= 5) {
    return isCircleX ? 'hihat-open' : 'hihat-closed';
  }
  if ((step === NoteEnum.A || step === NoteEnum.B) && oct >= 5) {
    return 'crash';
  }
  if (step === NoteEnum.F && oct >= 5) {
    return isX || isCircleX ? 'ride' : 'tom-high';
  }

  // ペダルハイハット (下段のx)
  if (step === NoteEnum.D && oct <= 4) {
    return 'hihat-pedal';
  }

  // キック (バスドラム: F4 / E4)
  if ((step === NoteEnum.F || step === NoteEnum.E) && oct <= 4) {
    return 'kick';
  }

  // スネア / リムショット (C5)
  if (step === NoteEnum.C && oct === 5) {
    return isX ? 'rim' : 'snare';
  }

  // タム類
  if (step === NoteEnum.E && oct === 5) {
    return 'tom-high';
  }
  if (step === NoteEnum.D && oct === 5) {
    return 'tom-low';
  }
  if ((step === NoteEnum.A || step === NoteEnum.G || step === NoteEnum.B) && oct <= 4) {
    return 'tom-floor';
  }

  return isX || isCircleX ? 'hihat-closed' : 'snare';
}

function isPercussionInstrument(instrument: Instrument | undefined): boolean {
  if (!instrument) return false;
  if (instrument.MidiInstrumentId === MidiInstrument.Percussion) return true;
  if (/(percussion|drum|beatbox|ボイパ|パーカス)/i.test(instrument.Name || '')) {
    return true;
  }
  const hasPercClef = instrument.Staves?.some((staff) => {
    const firstClef = (staff as unknown as { Voices?: unknown[] }) &&
      (staff as unknown as { activeClef?: { ClefType?: ClefEnum } }).activeClef?.ClefType;
    return firstClef === ClefEnum.percussion;
  });
  if (hasPercClef) return true;
  return false;
}

function isPercussionNote(note: Note, instrument: Instrument | undefined): boolean {
  if (!note.Pitch) return true;
  return isPercussionInstrument(instrument);
}

/**
 * OSMDの読み込み済みスコアから再生用のタイムラインを抽出する。
 * 全パートが表示状態のときに1回実行し、絶対拍位置 (startBeat) ベースで管理する。
 */
export function extractTimelineFromOsmd(osmd: OpenSheetMusicDisplay): ScoreTimeline {
  const sheet = osmd.Sheet;
  const cursor = osmd.cursor;
  const steps: TimelineStep[] = [];

  if (!sheet || !cursor) {
    return {
      steps: [],
      totalBeats: 0,
      totalMeasures: 0,
      baseBpm: 120,
      beatsPerMeasure: 4,
    };
  }

  const instruments = sheet.Instruments ?? [];
  const defaultBpm = sheet.DefaultStartTempoInBpm > 0 ? sheet.DefaultStartTempoInBpm : 120;
  let currentBpm = defaultBpm;
  let beatsPerMeasure = 4;

  const firstMeasure = sheet.SourceMeasures?.[0];
  if (firstMeasure?.ActiveTimeSignature) {
    const ts = firstMeasure.ActiveTimeSignature;
    if (ts.Numerator > 0 && ts.Denominator > 0) {
      beatsPerMeasure = (ts.Numerator * 4) / ts.Denominator;
    }
  }

  cursor.reset();
  const iterator = cursor.iterator;
  let safetyCounter = 0;
  const MAX_STEPS = 50000;

  while (!iterator.EndReached && safetyCounter < MAX_STEPS) {
    const currentMeasure = iterator.CurrentMeasure;
    const measureNumber = currentMeasure ? currentMeasure.MeasureNumber : 1;
    if (currentMeasure && currentMeasure.TempoInBPM > 0) {
      currentBpm = currentMeasure.TempoInBPM;
    }

    const startBeat = iterator.currentTimeStamp.RealValue * 4;
    const notes: TimelineNote[] = [];

    const voiceEntries = iterator.CurrentVoiceEntries ?? [];
    for (const voiceEntry of voiceEntries) {
      const entryNotes = voiceEntry.Notes ?? [];
      for (const note of entryNotes) {
        if (note.isRest()) continue;

        // タイの継続音符はスキップし、開始音符側で長さを合算する
        const noteTie = note.NoteTie;
        if (noteTie && noteTie.StartNote && noteTie.StartNote !== note) {
          continue;
        }

        let durationBeats = note.Length.RealValue * 4;
        if (noteTie && noteTie.StartNote === note && noteTie.Notes?.length) {
          durationBeats = noteTie.Notes.reduce((sum, n) => sum + n.Length.RealValue * 4, 0);
        }

        const parentInstrument = note.ParentStaff?.ParentInstrument;
        let instrumentIndex = parentInstrument ? instruments.indexOf(parentInstrument) : 0;
        if (instrumentIndex < 0) instrumentIndex = 0;

        const percussion = isPercussionNote(note, parentInstrument);
        const drumKind = percussion ? detectDrumKind(note) : undefined;
        // OSMDのhalfToneはMIDIノートより12低い (C4 = halfTone 48 => MIDI 60)
        const midi = percussion ? 36 : Math.round(note.halfTone + 12);

        notes.push({
          instrumentIndex,
          midi,
          durationBeats: Math.max(0.05, durationBeats),
          isPercussion: percussion,
          drumKind,
          isTieContinuation: false,
        });
      }
    }

    steps.push({
      stepIndex: steps.length,
      measureNumber,
      startBeat,
      durationBeats: 0,
      bpm: currentBpm,
      notes,
    });

    iterator.moveToNext();
    safetyCounter++;
  }

  for (let i = 0; i < steps.length; i++) {
    if (i < steps.length - 1) {
      steps[i].durationBeats = Math.max(0, steps[i + 1].startBeat - steps[i].startBeat);
    } else {
      const maxNoteLen = steps[i].notes.reduce((m, n) => Math.max(m, n.durationBeats), 1);
      steps[i].durationBeats = maxNoteLen;
    }
  }

  const totalMeasures =
    sheet.SourceMeasures?.length ?? (steps.length > 0 ? steps[steps.length - 1].measureNumber : 0);
  const lastStep = steps[steps.length - 1];
  const totalBeats = lastStep ? lastStep.startBeat + lastStep.durationBeats : 0;

  cursor.reset();

  return {
    steps,
    totalBeats,
    totalMeasures,
    baseBpm: defaultBpm,
    beatsPerMeasure,
  };
}
