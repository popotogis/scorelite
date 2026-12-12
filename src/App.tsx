import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FolderOpen,
  Pause,
  Play,
  Settings,
  SkipBack,
  SlidersHorizontal,
  Timer,
  Volume2,
} from 'lucide-react';
import type { LoopConfig, PartState, ScoreRecord, ScoreTimeline, SynthPreset } from './types';
import { SynthEngine } from './audio/synthEngine';
import { ScoreCanvas } from './components/ScoreCanvas';
import { MixerSheet } from './components/MixerSheet';
import { LoopTempoSheet } from './components/LoopTempoSheet';
import { LibrarySheet } from './components/LibrarySheet';
import { ExportPdfSheet } from './components/ExportPdfSheet';
import { parseMusicXmlFile } from './utils/mxlParser';
import { deleteScore, getAllScores, saveScore } from './utils/storage';
import { loadBundledScores } from './utils/bundledScores';
import { SAMPLE_SCORE_RECORD } from './utils/sampleScore';

function getInitialZoom(): number {
  if (typeof window !== 'undefined' && window.innerWidth < 640) {
    return 0.65;
  }
  return 0.9;
}

export function App() {
  const engineRef = useRef<SynthEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new SynthEngine();
  }

  const [bundledScores, setBundledScores] = useState<ScoreRecord[]>([]);
  const [savedScores, setSavedScores] = useState<ScoreRecord[]>([]);
  const [activeScore, setActiveScore] = useState<ScoreRecord | null>(null);
  const [timeline, setTimeline] = useState<ScoreTimeline | null>(null);
  const [parts, setParts] = useState<PartState[]>([]);
  const [preset, setPreset] = useState<SynthPreset>('piano');

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(0);
  const [currentMeasure, setCurrentMeasure] = useState(1);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);

  const [tempoRate, setTempoRate] = useState(1.0);
  const [metronome, setMetronome] = useState(false);
  const [metronomeVolume, setMetronomeVolume] = useState(1.0);
  const [countIn, setCountIn] = useState(false);
  const [loop, setLoop] = useState<LoopConfig>({ enabled: false, startMeasure: 1, endMeasure: 4 });
  const [zoom, setZoom] = useState<number>(getInitialZoom);

  const [activeSheet, setActiveSheet] = useState<'none' | 'mixer' | 'tempo' | 'library' | 'pdf'>('none');
  const [toast, setToast] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const allScores = useMemo(
    () => [...bundledScores, ...savedScores, SAMPLE_SCORE_RECORD],
    [bundledScores, savedScores]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  // 起動時に MusicXML/ フォルダの同梱譜面と IndexedDB の保存済み楽譜を読み込む
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      loadBundledScores().catch(() => [] as ScoreRecord[]),
      getAllScores().catch(() => [] as ScoreRecord[]),
    ]).then(([bundled, saved]) => {
      if (cancelled) return;
      setBundledScores(bundled);
      setSavedScores(saved);
      if (bundled.length > 0) {
        setActiveScore(bundled[0]);
      } else if (saved.length > 0) {
        setActiveScore(saved[0]);
      } else {
        setActiveScore(SAMPLE_SCORE_RECORD);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 音源エンジンの位置コールバック登録と破棄
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setOnPositionChange(({ beat, measureNumber, isPlaying: playing, countInBeat: cBeat }) => {
      setCurrentBeat(beat);
      setCurrentMeasure(measureNumber);
      setIsPlaying(playing);
      setCountInBeat(cBeat);
    });
    return () => {
      engine.dispose();
    };
  }, []);

  // スペースキーでの再生・一時停止 (PC利用時)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && activeSheet === 'none') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleScoreLoaded = useCallback((newTimeline: ScoreTimeline, initialParts: PartState[]) => {
    setTimeline(newTimeline);
    setParts(initialParts);
    setCurrentBeat(0);
    setCurrentMeasure(1);
    setIsPlaying(false);
    const defaultLoop: LoopConfig = {
      enabled: false,
      startMeasure: 1,
      endMeasure: Math.max(1, newTimeline.totalMeasures),
    };
    setLoop(defaultLoop);

    const engine = engineRef.current;
    if (engine) {
      engine.loadTimeline(newTimeline, initialParts);
      engine.setLoop(defaultLoop);
    }
  }, []);

  const togglePlay = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.getIsPlaying()) {
      engine.pause();
    } else {
      engine.play();
    }
  };

  const handleStop = () => {
    engineRef.current?.stop();
  };

  const handleStepMeasure = (delta: number) => {
    if (!timeline) return;
    const next = Math.max(1, Math.min(timeline.totalMeasures, currentMeasure + delta));
    engineRef.current?.seekToMeasure(next);
  };

  const handleMeasureSelect = useCallback((measureNumber: number) => {
    engineRef.current?.seekToMeasure(measureNumber);
  }, []);

  const handleUpdatePart = (index: number, patch: Partial<PartState>) => {
    setParts((prev) => {
      const next = prev.map((p) => (p.index === index ? { ...p, ...patch } : p));
      engineRef.current?.updateParts(next);
      return next;
    });
  };

  const handleResetParts = () => {
    setParts((prev) => {
      const next = prev.map((p) => ({
        ...p,
        volume: 1.0,
        muted: false,
        solo: false,
        visible: true,
      }));
      engineRef.current?.updateParts(next);
      return next;
    });
  };

  const handleChangePreset = (nextPreset: SynthPreset) => {
    setPreset(nextPreset);
    engineRef.current?.setPreset(nextPreset);
  };

  const handleChangeTempoRate = (rate: number) => {
    setTempoRate(rate);
    engineRef.current?.setTempoRate(rate);
  };

  const handleChangeLoop = (nextLoop: LoopConfig) => {
    setLoop(nextLoop);
    engineRef.current?.setLoop(nextLoop);
  };

  const handleChangeMetronome = (enabled: boolean) => {
    setMetronome(enabled);
    engineRef.current?.setMetronome(enabled);
  };

  const handleChangeMetronomeVolume = (volume: number) => {
    setMetronomeVolume(volume);
    engineRef.current?.setMetronomeVolume(volume);
  };

  const handleChangeCountIn = (enabled: boolean) => {
    setCountIn(enabled);
    engineRef.current?.setCountIn(enabled);
  };

  const handleImportFile = async (file: File) => {
    try {
      const { xml, title } = await parseMusicXmlFile(file);
      const record: ScoreRecord = {
        id: `score-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        fileName: file.name,
        xml,
        addedAt: Date.now(),
      };
      await saveScore(record).catch(() => {});
      setSavedScores((prev) => [record, ...prev]);
      engineRef.current?.stop();
      setActiveScore(record);
      setActiveSheet('none');
      showToast(`「${title}」を読み込みました`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ファイルの読み込みに失敗しました');
    }
  };

  const handleDeleteScore = async (id: string) => {
    await deleteScore(id).catch(() => {});
    setSavedScores((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeScore?.id === id) {
        engineRef.current?.stop();
        setActiveScore(bundledScores[0] ?? next[0] ?? SAMPLE_SCORE_RECORD);
      }
      return next;
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleImportFile(file);
    }
  };

  const mixerActive = parts.some((p) => p.muted || p.solo || !p.visible || Math.abs(p.volume - 1) > 0.01);
  const tempoLoopActive = loop.enabled || Math.abs(tempoRate - 1) > 0.01 || metronome || countIn;
  const totalMeasures = timeline?.totalMeasures ?? 1;
  const beatsPerMeasure = timeline?.beatsPerMeasure ?? 4;
  const countInTotal = Math.max(2, Math.min(6, Math.round(beatsPerMeasure) || 4));

  return (
    <div
      className="app-shell"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      <header className="top-bar">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setActiveSheet('library')}
          aria-label="楽譜ライブラリを開く"
        >
          <FolderOpen size={20} />
        </button>

        <div className="top-title-area" onClick={() => setActiveSheet('library')}>
          <div className="top-title">{activeScore?.title ?? '読み込み中...'}</div>
          <div className="top-meta">
            <span>
              {currentMeasure} / {totalMeasures} 小節
            </span>
            {loop.enabled && (
              <span className="meta-pill">
                Loop {loop.startMeasure}-{loop.endMeasure}
              </span>
            )}
            {Math.abs(tempoRate - 1) > 0.01 && (
              <span className="meta-pill">{Math.round(tempoRate * 100)}%</span>
            )}
          </div>
        </div>

        <div className="top-quick-toggles">
          <button
            type="button"
            className={`quick-chip ${metronome ? 'active' : ''}`}
            onClick={() => handleChangeMetronome(!metronome)}
            aria-label="メトロノーム切替"
            title="メトロノーム"
          >
            <Volume2 size={14} />
            <span>クリック</span>
          </button>
          <button
            type="button"
            className={`quick-chip ${countIn ? 'active' : ''}`}
            onClick={() => handleChangeCountIn(!countIn)}
            aria-label="事前カウント切替"
            title="再生前に事前カウントを鳴らす"
          >
            <Timer size={14} />
            <span>{countInTotal}cnt</span>
          </button>
          <button
            type="button"
            className="icon-btn top-pdf-btn"
            onClick={() => setActiveSheet('pdf')}
            disabled={!activeScore}
            aria-label="PDFでエクスポート"
            title="PDFでエクスポート"
          >
            <FileDown size={18} />
          </button>
        </div>
      </header>

      {countInBeat !== null && (
        <div className="count-in-banner" role="status" aria-live="polite">
          <span className="count-in-label">COUNT</span>
          <span className="count-in-num">{countInBeat}</span>
          <span className="count-in-total">/ {countInTotal}</span>
        </div>
      )}

      <main className="score-viewport">
        {activeScore ? (
          <ScoreCanvas
            xml={activeScore.xml}
            parts={parts}
            zoom={zoom}
            currentBeat={currentBeat}
            isPlaying={isPlaying}
            onScoreLoaded={handleScoreLoaded}
            onMeasureSelect={handleMeasureSelect}
          />
        ) : (
          <div className="score-status">
            <div className="spinner" />
            <p>楽譜を読み込んでいます...</p>
          </div>
        )}
      </main>

      <nav className="bottom-bar" aria-label="再生コントロール">
        <button
          type="button"
          className={`nav-tool-btn ${mixerActive ? 'has-indicator' : ''}`}
          onClick={() => setActiveSheet('mixer')}
        >
          <SlidersHorizontal size={20} />
          <span>ミキサー</span>
        </button>

        <div className="transport-group">
          <button type="button" className="transport-btn" onClick={handleStop} aria-label="先頭に戻る">
            <SkipBack size={20} />
          </button>
          <button
            type="button"
            className="transport-btn"
            onClick={() => handleStepMeasure(-1)}
            aria-label="前の小節へ"
          >
            <ChevronLeft size={22} />
          </button>
          <button
            type="button"
            className={`play-btn ${isPlaying ? 'playing' : ''}`}
            onClick={togglePlay}
            aria-label={isPlaying ? '一時停止' : '再生'}
          >
            {isPlaying ? <Pause size={24} /> : <Play size={24} style={{ marginLeft: 2 }} />}
          </button>
          <button
            type="button"
            className="transport-btn"
            onClick={() => handleStepMeasure(1)}
            aria-label="次の小節へ"
          >
            <ChevronRight size={22} />
          </button>
        </div>

        <button
          type="button"
          className={`nav-tool-btn ${tempoLoopActive ? 'has-indicator' : ''}`}
          onClick={() => setActiveSheet('tempo')}
        >
          <Settings size={20} />
          <span>設定</span>
        </button>
      </nav>

      <MixerSheet
        open={activeSheet === 'mixer'}
        parts={parts}
        preset={preset}
        onClose={() => setActiveSheet('none')}
        onUpdatePart={handleUpdatePart}
        onResetParts={handleResetParts}
        onChangePreset={handleChangePreset}
      />

      <LoopTempoSheet
        open={activeSheet === 'tempo'}
        baseBpm={timeline?.baseBpm ?? 120}
        tempoRate={tempoRate}
        totalMeasures={totalMeasures}
        beatsPerMeasure={beatsPerMeasure}
        loop={loop}
        metronome={metronome}
        metronomeVolume={metronomeVolume}
        countIn={countIn}
        zoom={zoom}
        onClose={() => setActiveSheet('none')}
        onChangeTempoRate={handleChangeTempoRate}
        onChangeLoop={handleChangeLoop}
        onChangeMetronome={handleChangeMetronome}
        onChangeMetronomeVolume={handleChangeMetronomeVolume}
        onChangeCountIn={handleChangeCountIn}
        onChangeZoom={setZoom}
        onOpenPdfExport={() => setActiveSheet('pdf')}
      />

      <ExportPdfSheet
        open={activeSheet === 'pdf'}
        xml={activeScore?.xml ?? ''}
        title={activeScore?.title ?? 'score'}
        parts={parts}
        onClose={() => setActiveSheet('none')}
        onSuccess={showToast}
        onError={showToast}
      />

      <LibrarySheet
        open={activeSheet === 'library'}
        scores={allScores}
        activeScoreId={activeScore?.id ?? ''}
        onClose={() => setActiveSheet('none')}
        onSelectScore={(record) => {
          engineRef.current?.stop();
          setActiveScore(record);
        }}
        onImportFile={handleImportFile}
        onDeleteScore={handleDeleteScore}
      />

      {isDraggingFile && (
        <div className="drop-overlay">
          <div className="drop-overlay-box">.mxl / .musicxml ファイルをドロップして開く</div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export default App;
