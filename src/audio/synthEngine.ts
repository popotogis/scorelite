import type {
  DrumKind,
  LoopConfig,
  PartState,
  ScoreTimeline,
  SynthPreset,
  TimelineNote,
} from '../types';

export interface PlaybackPositionCallback {
  (info: {
    stepIndex: number;
    beat: number;
    measureNumber: number;
    isPlaying: boolean;
    countInBeat: number | null;
  }): void;
}

/**
 * Web Audio APIベースのオフライン対応マルチパート音源エンジン。
 * - PeriodicWaveによる軽量メロディシンセ
 * - キック・スネア・ハイハット・タム・シンバルを鳴らし分けるドラムシンセ（専用バス）
 * - 事前カウント（カウントイン）＆メトロノーム
 * - パート別GainNodeによるリアルタイム音量/ミュート/ソロ制御
 */
export class SynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private partGains: Map<number, GainNode> = new Map();
  private drumPartGains: Map<number, GainNode> = new Map();
  private noiseBuffer: AudioBuffer | null = null;
  private pianoWave: PeriodicWave | null = null;
  private padWave: PeriodicWave | null = null;

  private timeline: ScoreTimeline | null = null;
  private parts: PartState[] = [];
  private preset: SynthPreset = 'piano';
  private tempoRate = 1.0;
  private metronomeEnabled = false;
  private metronomeVolume = 1.0;
  private countInEnabled = false;
  private loop: LoopConfig = { enabled: false, startMeasure: 1, endMeasure: 4 };

  private isPlaying = false;
  private currentStepIndex = 0;
  private nextStepTime = 0;
  private lastMetronomeBeat = -1;
  private schedulerTimer: number | null = null;
  private pendingUiTimers: number[] = [];
  private onPositionChange: PlaybackPositionCallback | null = null;

  private readonly LOOKAHEAD_SEC = 0.18;
  private readonly SCHEDULE_INTERVAL_MS = 25;

  public setOnPositionChange(cb: PlaybackPositionCallback | null) {
    this.onPositionChange = cb;
  }

  public loadTimeline(timeline: ScoreTimeline, parts: PartState[]) {
    this.stop();
    this.timeline = timeline;
    this.parts = parts;
    this.currentStepIndex = 0;
    this.syncPartGains();
  }

  public updateParts(parts: PartState[]) {
    this.parts = parts;
    this.syncPartGains();
  }

  public setPreset(preset: SynthPreset) {
    this.preset = preset;
    this.updateMasterFilter();
  }

  public setTempoRate(rate: number) {
    this.tempoRate = Math.max(0.4, Math.min(2.0, rate));
  }

  public setMetronome(enabled: boolean) {
    this.metronomeEnabled = enabled;
  }

  public setMetronomeVolume(volume: number) {
    this.metronomeVolume = Math.max(0, Math.min(1.5, volume));
  }

  public setCountIn(enabled: boolean) {
    this.countInEnabled = enabled;
  }

  public setLoop(loop: LoopConfig) {
    this.loop = loop;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public seekToStep(stepIndex: number) {
    if (!this.timeline || this.timeline.steps.length === 0) return;
    const clamped = Math.max(0, Math.min(this.timeline.steps.length - 1, stepIndex));
    this.currentStepIndex = clamped;
    this.lastMetronomeBeat = -1;
    const step = this.timeline.steps[clamped];

    if (this.isPlaying && this.ctx) {
      this.clearPendingUiTimers();
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }

    this.onPositionChange?.({
      stepIndex: clamped,
      beat: step.startBeat,
      measureNumber: step.measureNumber,
      isPlaying: this.isPlaying,
      countInBeat: null,
    });
  }

  public seekToMeasure(measureNumber: number) {
    if (!this.timeline || this.timeline.steps.length === 0) return;
    const idx = this.timeline.steps.findIndex((s) => s.measureNumber >= measureNumber);
    this.seekToStep(idx >= 0 ? idx : 0);
  }

  public async play() {
    if (!this.timeline || this.timeline.steps.length === 0) return;
    await this.ensureAudioContext();
    if (!this.ctx) return;

    if (this.isPlaying) return;

    if (this.loop.enabled) {
      const curMeasure = this.timeline.steps[this.currentStepIndex]?.measureNumber ?? 1;
      if (curMeasure < this.loop.startMeasure || curMeasure > this.loop.endMeasure) {
        const startIdx = this.timeline.steps.findIndex((s) => s.measureNumber >= this.loop.startMeasure);
        this.currentStepIndex = startIdx >= 0 ? startIdx : 0;
      }
    } else if (this.currentStepIndex >= this.timeline.steps.length - 1) {
      this.currentStepIndex = 0;
    }

    this.isPlaying = true;
    this.lastMetronomeBeat = -1;
    this.clearPendingUiTimers();

    const startStep = this.timeline.steps[this.currentStepIndex];
    const now = this.ctx.currentTime;

    if (this.countInEnabled) {
      const countBeats = Math.max(2, Math.min(6, Math.round(this.timeline.beatsPerMeasure) || 4));
      const effectiveBpm = startStep.bpm * this.tempoRate;
      const secPerBeat = 60 / effectiveBpm;
      const countStart = now + 0.06;

      for (let i = 0; i < countBeats; i++) {
        const clickTime = countStart + i * secPerBeat;
        this.scheduleClick(clickTime, i === 0, 0.34);

        const uiDelay = Math.max(0, (clickTime - now) * 1000);
        const beatNum = i + 1;
        const timerId = window.setTimeout(() => {
          if (!this.isPlaying) return;
          this.onPositionChange?.({
            stepIndex: this.currentStepIndex,
            beat: startStep.startBeat,
            measureNumber: startStep.measureNumber,
            isPlaying: true,
            countInBeat: beatNum,
          });
        }, uiDelay);
        this.pendingUiTimers.push(timerId);
      }

      // カウントイン終了時刻から本編スケジューラを開始
      const mainStartTime = countStart + countBeats * secPerBeat;
      this.nextStepTime = mainStartTime;

      const startTimerDelay = Math.max(0, (mainStartTime - now - this.LOOKAHEAD_SEC) * 1000);
      const startTimerId = window.setTimeout(() => {
        if (!this.isPlaying) return;
        this.schedulerTimer = window.setInterval(() => this.scheduler(), this.SCHEDULE_INTERVAL_MS);
        this.scheduler();
      }, startTimerDelay);
      this.pendingUiTimers.push(startTimerId);
    } else {
      this.nextStepTime = now + 0.06;
      this.schedulerTimer = window.setInterval(() => this.scheduler(), this.SCHEDULE_INTERVAL_MS);
      this.onPositionChange?.({
        stepIndex: this.currentStepIndex,
        beat: startStep.startBeat,
        measureNumber: startStep.measureNumber,
        isPlaying: true,
        countInBeat: null,
      });
    }
  }

  public pause() {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.clearPendingUiTimers();
    this.isPlaying = false;
    const step = this.timeline?.steps[this.currentStepIndex];
    this.onPositionChange?.({
      stepIndex: this.currentStepIndex,
      beat: step?.startBeat ?? 0,
      measureNumber: step?.measureNumber ?? 1,
      isPlaying: false,
      countInBeat: null,
    });
  }

  public stop() {
    this.pause();
    this.currentStepIndex = 0;
    this.lastMetronomeBeat = -1;
    const step = this.timeline?.steps[0];
    this.onPositionChange?.({
      stepIndex: 0,
      beat: step?.startBeat ?? 0,
      measureNumber: step?.measureNumber ?? 1,
      isPlaying: false,
      countInBeat: null,
    });
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.partGains.clear();
    this.drumPartGains.clear();
  }

  private clearPendingUiTimers() {
    for (const id of this.pendingUiTimers) {
      window.clearTimeout(id);
    }
    this.pendingUiTimers = [];
  }

  private async ensureAudioContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterFilter = this.ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.Q.value = 0.7;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 10;
      this.compressor.ratio.value = 12;
      this.compressor.attack.value = 0.001;
      this.compressor.release.value = 0.08;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.68;

      this.masterFilter.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.pianoWave = this.createPeriodicWave(this.ctx, [0, 1.0, 0.38, 0.16, 0.07, 0.03]);
      this.padWave = this.createPeriodicWave(this.ctx, [0, 1.0, 0.22, 0.08, 0.03]);

      this.updateMasterFilter();
      this.syncPartGains();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  private createPeriodicWave(ctx: AudioContext, harmonics: number[]): PeriodicWave {
    const real = new Float32Array(harmonics.length);
    const imag = new Float32Array(harmonics.length);
    for (let i = 1; i < harmonics.length; i++) {
      imag[i] = harmonics[i];
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  private updateMasterFilter() {
    if (!this.ctx || !this.masterFilter) return;
    const cutoff = this.preset === 'piano' ? 4200 : this.preset === 'pad' ? 2200 : 8000;
    this.masterFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.02);
  }

  private getPerPartBaseGain(): number {
    const activeCount = Math.max(
      1,
      this.parts.filter((p) => !p.muted).length || this.parts.length || 1
    );
    return Math.min(0.28, 0.58 / Math.sqrt(activeCount));
  }

  private syncPartGains() {
    if (!this.ctx || !this.masterFilter || !this.masterGain) return;
    const hasSolo = this.parts.some((p) => p.solo);
    const now = this.ctx.currentTime;
    const baseGain = this.getPerPartBaseGain();

    for (const part of this.parts) {
      const audible = !part.muted && (!hasSolo || part.solo);

      // メロディ用GainNode（masterFilter経由）
      let gainNode = this.partGains.get(part.index);
      if (!gainNode) {
        gainNode = this.ctx.createGain();
        gainNode.connect(this.masterFilter);
        this.partGains.set(part.index, gainNode);
      }
      gainNode.gain.setTargetAtTime(audible ? part.volume * baseGain : 0, now, 0.02);

      // パーカッション用GainNode（masterFilterをバイパスして高域のキレを保つ）
      let drumGainNode = this.drumPartGains.get(part.index);
      if (!drumGainNode) {
        drumGainNode = this.ctx.createGain();
        drumGainNode.connect(this.masterGain);
        this.drumPartGains.set(part.index, drumGainNode);
      }
      drumGainNode.gain.setTargetAtTime(audible ? part.volume * 0.55 : 0, now, 0.02);
    }
  }

  private getPartGainNode(instrumentIndex: number, isPercussion: boolean): GainNode | null {
    if (!this.ctx || !this.masterFilter || !this.masterGain) return null;
    if (isPercussion) {
      let node = this.drumPartGains.get(instrumentIndex);
      if (!node) {
        node = this.ctx.createGain();
        node.gain.value = 0.55;
        node.connect(this.masterGain);
        this.drumPartGains.set(instrumentIndex, node);
      }
      return node;
    }
    let node = this.partGains.get(instrumentIndex);
    if (!node) {
      node = this.ctx.createGain();
      node.gain.value = this.getPerPartBaseGain();
      node.connect(this.masterFilter);
      this.partGains.set(instrumentIndex, node);
    }
    return node;
  }

  private scheduler() {
    if (!this.ctx || !this.timeline || !this.isPlaying) return;
    const steps = this.timeline.steps;
    if (steps.length === 0) return;

    if (this.nextStepTime < this.ctx.currentTime - 0.05) {
      this.nextStepTime = this.ctx.currentTime + 0.02;
    }

    while (this.nextStepTime < this.ctx.currentTime + this.LOOKAHEAD_SEC) {
      if (this.currentStepIndex >= steps.length) {
        const delayMs = Math.max(0, (this.nextStepTime - this.ctx.currentTime) * 1000);
        const endTimer = window.setTimeout(() => {
          if (this.isPlaying) this.stop();
        }, delayMs);
        this.pendingUiTimers.push(endTimer);
        this.isPlaying = false;
        if (this.schedulerTimer !== null) {
          window.clearInterval(this.schedulerTimer);
          this.schedulerTimer = null;
        }
        return;
      }

      const step = steps[this.currentStepIndex];
      const effectiveBpm = step.bpm * this.tempoRate;
      const secPerBeat = 60 / effectiveBpm;
      const stepTime = this.nextStepTime;
      const stepIndexSnapshot = this.currentStepIndex;

      const countByInstrument = new Map<number, number>();
      for (const n of step.notes) {
        if (n.isPercussion) continue;
        countByInstrument.set(n.instrumentIndex, (countByInstrument.get(n.instrumentIndex) ?? 0) + 1);
      }

      for (const note of step.notes) {
        const durSec = Math.max(0.05, note.durationBeats * secPerBeat);
        const chordCount = countByInstrument.get(note.instrumentIndex) ?? 1;
        const noteScale = note.isPercussion ? 1 : chordCount > 1 ? 1 / Math.sqrt(chordCount) : 1;
        this.scheduleNote(note, stepTime, durSec, noteScale);
      }

      if (this.metronomeEnabled) {
        this.scheduleMetronome(step.startBeat, step.durationBeats, stepTime, secPerBeat);
      }

      const uiDelayMs = Math.max(0, (stepTime - this.ctx.currentTime) * 1000);
      const uiTimer = window.setTimeout(() => {
        if (!this.isPlaying) return;
        this.onPositionChange?.({
          stepIndex: stepIndexSnapshot,
          beat: step.startBeat,
          measureNumber: step.measureNumber,
          isPlaying: true,
          countInBeat: null,
        });
      }, uiDelayMs);
      this.pendingUiTimers.push(uiTimer);

      const stepDurSec = Math.max(0.02, step.durationBeats * secPerBeat);
      this.nextStepTime += stepDurSec;
      this.currentStepIndex++;

      if (this.loop.enabled) {
        const nextStep = steps[this.currentStepIndex];
        if (!nextStep || nextStep.measureNumber > this.loop.endMeasure) {
          const loopStartIdx = steps.findIndex((s) => s.measureNumber >= this.loop.startMeasure);
          this.currentStepIndex = loopStartIdx >= 0 ? loopStartIdx : 0;
          this.lastMetronomeBeat = -1;
        }
      }
    }
  }

  private scheduleNote(
    note: TimelineNote,
    startTime: number,
    durationSec: number,
    noteScale: number
  ) {
    if (!this.ctx) return;
    const partGain = this.getPartGainNode(note.instrumentIndex, note.isPercussion);
    if (!partGain) return;

    if (note.isPercussion) {
      this.scheduleDrum(partGain, note.drumKind ?? 'snare', startTime);
      return;
    }

    const freq = 440 * Math.pow(2, (note.midi - 69) / 12);
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.frequency.setValueAtTime(freq, startTime);

    let peak = 0.85 * noteScale;
    let sustain = 0.55 * noteScale;
    let attack = 0.014;
    let decay = 0.16;
    let release = 0.1;

    if (this.preset === 'piano' && this.pianoWave) {
      osc.setPeriodicWave(this.pianoWave);
    } else if (this.preset === 'pad' && this.padWave) {
      osc.setPeriodicWave(this.padWave);
      peak = 0.72 * noteScale;
      sustain = 0.65 * noteScale;
      attack = 0.045;
      decay = 0.12;
      release = 0.14;
    } else {
      osc.type = 'sine';
      peak = 0.72 * noteScale;
      sustain = 0.68 * noteScale;
      attack = 0.015;
      decay = 0.05;
      release = 0.07;
    }

    const safeAttack = Math.min(attack, durationSec * 0.35);
    const attackEnd = startTime + Math.max(0.006, safeAttack);
    const noteEnd = startTime + Math.max(0.03, durationSec);
    const decayEnd = Math.min(noteEnd, attackEnd + decay);
    const releaseEnd = noteEnd + release;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, attackEnd);
    if (decayEnd > attackEnd + 0.004) {
      env.gain.linearRampToValueAtTime(sustain, decayEnd);
    }
    if (noteEnd > decayEnd + 0.004) {
      env.gain.setValueAtTime(sustain, noteEnd);
    }
    env.gain.linearRampToValueAtTime(0.0001, releaseEnd);
    env.gain.setValueAtTime(0, releaseEnd + 0.005);

    osc.connect(env);
    env.connect(partGain);

    osc.start(startTime);
    osc.stop(releaseEnd + 0.02);
  }

  private scheduleDrum(dest: AudioNode, kind: DrumKind, t: number) {
    if (!this.ctx) return;

    switch (kind) {
      case 'kick':
        this.playKick(dest, t);
        break;
      case 'snare':
        this.playSnare(dest, t);
        break;
      case 'rim':
        this.playRim(dest, t);
        break;
      case 'hihat-closed':
        this.playHiHat(dest, t, 0.045, 7200, 0.24);
        break;
      case 'hihat-pedal':
        this.playHiHat(dest, t, 0.065, 5800, 0.18);
        break;
      case 'hihat-open':
        this.playHiHat(dest, t, 0.28, 6500, 0.24);
        break;
      case 'crash':
        this.playHiHat(dest, t, 0.65, 4200, 0.28);
        break;
      case 'ride':
        this.playHiHat(dest, t, 0.32, 6200, 0.18);
        break;
      case 'tom-high':
        this.playTom(dest, t, 220, 125, 0.2);
        break;
      case 'tom-low':
        this.playTom(dest, t, 165, 92, 0.22);
        break;
      case 'tom-floor':
        this.playTom(dest, t, 120, 62, 0.26);
        break;
    }
  }

  private playKick(dest: AudioNode, t: number) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.075);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.85, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    env.gain.setValueAtTime(0, t + 0.23);

    osc.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  private playSnare(dest: AudioNode, t: number) {
    if (!this.ctx || !this.noiseBuffer) return;

    // スナッピー（ハイパスノイズ）
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1300, t);
    const nEnv = this.ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, t);
    nEnv.gain.linearRampToValueAtTime(0.45, t + 0.003);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    nEnv.gain.setValueAtTime(0, t + 0.15);

    noise.connect(hp);
    hp.connect(nEnv);
    nEnv.connect(dest);
    noise.start(t);
    noise.stop(t + 0.16);

    // 胴鳴り（短いピッチドロップ）
    const osc = this.ctx.createOscillator();
    const oEnv = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, t);
    osc.frequency.exponentialRampToValueAtTime(115, t + 0.06);
    oEnv.gain.setValueAtTime(0.0001, t);
    oEnv.gain.linearRampToValueAtTime(0.42, t + 0.003);
    oEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    oEnv.gain.setValueAtTime(0, t + 0.1);

    osc.connect(oEnv);
    oEnv.connect(dest);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  private playRim(dest: AudioNode, t: number) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.025);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.4, t + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    env.gain.setValueAtTime(0, t + 0.04);

    osc.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + 0.045);
  }

  private playHiHat(
    dest: AudioNode,
    t: number,
    decaySec: number,
    cutoffHz: number,
    peakGain: number
  ) {
    if (!this.ctx || !this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(cutoffHz, t);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peakGain, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decaySec);
    env.gain.setValueAtTime(0, t + decaySec + 0.01);

    noise.connect(hp);
    hp.connect(env);
    env.connect(dest);
    noise.start(t);
    noise.stop(t + decaySec + 0.02);
  }

  private playTom(dest: AudioNode, t: number, startHz: number, endHz: number, decaySec: number) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(endHz, t + decaySec * 0.7);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.6, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decaySec);
    env.gain.setValueAtTime(0, t + decaySec + 0.01);

    osc.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + decaySec + 0.02);
  }

  private scheduleClick(clickTime: number, isDownbeat: boolean, gainScale = 0.28) {
    if (!this.ctx || !this.masterGain) return;
    if (this.metronomeVolume <= 0.001) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownbeat ? 1180 : 820, clickTime);

    const scaled = gainScale * this.metronomeVolume;
    const peak = isDownbeat ? scaled : scaled * 0.68;
    env.gain.setValueAtTime(0.0001, clickTime);
    env.gain.linearRampToValueAtTime(peak, clickTime + 0.003);
    env.gain.linearRampToValueAtTime(0.0001, clickTime + 0.04);
    env.gain.setValueAtTime(0, clickTime + 0.045);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(clickTime);
    osc.stop(clickTime + 0.05);
  }

  private scheduleMetronome(
    startBeat: number,
    durationBeats: number,
    stepTime: number,
    secPerBeat: number
  ) {
    if (!this.ctx || !this.timeline) return;
    const firstIntBeat = Math.ceil(startBeat - 0.0001);
    const endBeat = startBeat + durationBeats;
    const beatsPerMeasure = Math.max(1, Math.round(this.timeline.beatsPerMeasure));

    for (let b = firstIntBeat; b < endBeat - 0.0001; b++) {
      if (b <= this.lastMetronomeBeat) continue;
      this.lastMetronomeBeat = b;
      const offsetSec = (b - startBeat) * secPerBeat;
      const clickTime = stepTime + offsetSec;
      const isDownbeat = b % beatsPerMeasure === 0;
      this.scheduleClick(clickTime, isDownbeat, 0.28);
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}
