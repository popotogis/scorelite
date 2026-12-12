import React, { useEffect, useState } from 'react';
import { FileDown, Minus, Plus, Repeat, X } from 'lucide-react';
import type { LoopConfig } from '../types';

interface LoopTempoSheetProps {
  open: boolean;
  baseBpm: number;
  tempoRate: number;
  totalMeasures: number;
  beatsPerMeasure: number;
  loop: LoopConfig;
  metronome: boolean;
  metronomeVolume: number;
  countIn: boolean;
  zoom: number;
  onClose: () => void;
  onChangeTempoRate: (rate: number) => void;
  onChangeLoop: (loop: LoopConfig) => void;
  onChangeMetronome: (enabled: boolean) => void;
  onChangeMetronomeVolume: (volume: number) => void;
  onChangeCountIn: (enabled: boolean) => void;
  onChangeZoom: (zoom: number) => void;
  onOpenPdfExport: () => void;
}

const TEMPO_PRESETS = [0.7, 0.85, 1.0, 1.15];

export const LoopTempoSheet: React.FC<LoopTempoSheetProps> = ({
  open,
  baseBpm,
  tempoRate,
  totalMeasures,
  beatsPerMeasure,
  loop,
  metronome,
  metronomeVolume,
  countIn,
  zoom,
  onClose,
  onChangeTempoRate,
  onChangeLoop,
  onChangeMetronome,
  onChangeMetronomeVolume,
  onChangeCountIn,
  onChangeZoom,
  onOpenPdfExport,
}) => {
  const [draftZoom, setDraftZoom] = useState(zoom);

  useEffect(() => {
    setDraftZoom(zoom);
  }, [zoom]);

  if (!open) return null;

  const commitZoom = () => {
    if (Math.abs(draftZoom - zoom) > 0.001) {
      onChangeZoom(draftZoom);
    }
  };

  const handleClose = () => {
    commitZoom();
    onClose();
  };

  const effectiveBpm = Math.round(baseBpm * tempoRate);
  const maxMeasure = Math.max(1, totalMeasures);

  const updateStart = (val: number) => {
    const start = Math.max(1, Math.min(maxMeasure, val));
    const end = Math.max(start, loop.endMeasure);
    onChangeLoop({ ...loop, startMeasure: start, endMeasure: end });
  };

  const updateEnd = (val: number) => {
    const end = Math.max(1, Math.min(maxMeasure, val));
    const start = Math.min(loop.startMeasure, end);
    onChangeLoop({ ...loop, startMeasure: start, endMeasure: end });
  };

  return (
    <div className="sheet-backdrop" onClick={handleClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2>再生・表示設定</h2>
          <button type="button" className="icon-btn" onClick={handleClose} aria-label="閉じる">
            <X size={20} />
          </button>
        </div>

        <div className="sheet-body">
          <div className="control-block">
            <div className="control-block-head">
              <span className="section-label">テンポ</span>
              <span className="value-badge">
                {Math.round(tempoRate * 100)}% (約 {effectiveBpm} BPM)
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={tempoRate}
              onChange={(e) => onChangeTempoRate(parseFloat(e.target.value))}
            />
            <div className="preset-row">
              {TEMPO_PRESETS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  className={`preset-btn ${Math.abs(tempoRate - rate) < 0.01 ? 'active' : ''}`}
                  onClick={() => onChangeTempoRate(rate)}
                >
                  {Math.round(rate * 100)}%
                </button>
              ))}
            </div>
          </div>

          <div className="control-block">
            <div className="control-block-head">
              <span className="section-label">区間ループ</span>
              <button
                type="button"
                className={`toggle-btn ${loop.enabled ? 'active' : ''}`}
                onClick={() => onChangeLoop({ ...loop, enabled: !loop.enabled })}
              >
                <Repeat size={14} />
                <span>{loop.enabled ? 'オン' : 'オフ'}</span>
              </button>
            </div>
            <div className="loop-stepper-grid">
              <div className="stepper-box">
                <span className="stepper-label">開始小節</span>
                <div className="stepper-controls">
                  <button type="button" onClick={() => updateStart(loop.startMeasure - 1)} aria-label="開始小節を減らす">
                    <Minus size={16} />
                  </button>
                  <span className="stepper-num">{loop.startMeasure}</span>
                  <button type="button" onClick={() => updateStart(loop.startMeasure + 1)} aria-label="開始小節を増やす">
                    <Plus size={16} />
                  </button>
                </div>
              </div>
              <div className="stepper-box">
                <span className="stepper-label">終了小節</span>
                <div className="stepper-controls">
                  <button type="button" onClick={() => updateEnd(loop.endMeasure - 1)} aria-label="終了小節を減らす">
                    <Minus size={16} />
                  </button>
                  <span className="stepper-num">{loop.endMeasure}</span>
                  <button type="button" onClick={() => updateEnd(loop.endMeasure + 1)} aria-label="終了小節を増やす">
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="control-block">
            <div className="control-block-head">
              <span className="section-label">メトロノーム (クリック)</span>
              <button
                type="button"
                className={`toggle-btn ${metronome ? 'active' : ''}`}
                onClick={() => onChangeMetronome(!metronome)}
              >
                <span>{metronome ? 'オン' : 'オフ'}</span>
              </button>
            </div>
            <div className="mixer-slider-row">
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={metronomeVolume}
                onChange={(e) => onChangeMetronomeVolume(parseFloat(e.target.value))}
                aria-label="メトロノームの音量"
              />
              <span className="slider-value">{Math.round(metronomeVolume * 100)}%</span>
            </div>
          </div>

          <div className="control-block row-between">
            <span className="section-label">
              事前カウント (再生前に{Math.max(2, Math.min(6, Math.round(beatsPerMeasure) || 4))}カウント)
            </span>
            <button
              type="button"
              className={`toggle-btn ${countIn ? 'active' : ''}`}
              onClick={() => onChangeCountIn(!countIn)}
            >
              <span>{countIn ? 'オン' : 'オフ'}</span>
            </button>
          </div>

          <div className="control-block">
            <div className="control-block-head">
              <span className="section-label">譜面の拡大率</span>
              <span className="value-badge">{Math.round(draftZoom * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1.4}
              step={0.05}
              value={draftZoom}
              onChange={(e) => setDraftZoom(parseFloat(e.target.value))}
              onPointerUp={commitZoom}
              onTouchEnd={commitZoom}
              onMouseUp={commitZoom}
              onKeyUp={commitZoom}
            />
          </div>

          <button
            type="button"
            className="secondary-full-btn"
            onClick={() => {
              commitZoom();
              onOpenPdfExport();
            }}
          >
            <FileDown size={18} />
            <span>この楽譜をPDFでエクスポート</span>
          </button>
        </div>
      </div>
    </div>
  );
};
