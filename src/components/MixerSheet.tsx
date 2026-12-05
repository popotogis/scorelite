import React from 'react';
import { Eye, EyeOff, RotateCcw, X } from 'lucide-react';
import type { PartState, SynthPreset } from '../types';

interface MixerSheetProps {
  open: boolean;
  parts: PartState[];
  preset: SynthPreset;
  onClose: () => void;
  onUpdatePart: (index: number, patch: Partial<PartState>) => void;
  onResetParts: () => void;
  onChangePreset: (preset: SynthPreset) => void;
}

const PRESETS: { id: SynthPreset; label: string }[] = [
  { id: 'piano', label: 'ピアノ' },
  { id: 'pad', label: 'ソフトパッド' },
  { id: 'sine', label: '純音 (ピッチ確認)' },
];

export const MixerSheet: React.FC<MixerSheetProps> = ({
  open,
  parts,
  preset,
  onClose,
  onUpdatePart,
  onResetParts,
  onChangePreset,
}) => {
  if (!open) return null;

  const visibleCount = parts.filter((p) => p.visible).length;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2>パートミキサー</h2>
          <div className="sheet-header-actions">
            <button type="button" className="icon-text-btn" onClick={onResetParts}>
              <RotateCcw size={15} />
              <span>リセット</span>
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="sheet-section">
          <div className="section-label">音色</div>
          <div className="segmented-control">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`segment-btn ${preset === p.id ? 'active' : ''}`}
                onClick={() => onChangePreset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="sheet-body">
          {parts.map((part) => {
            const disableHide = part.visible && visibleCount <= 1;
            return (
              <div key={part.index} className="mixer-row">
                <div className="mixer-row-top">
                  <span className="mixer-part-name">{part.name}</span>
                  <div className="mixer-buttons">
                    <button
                      type="button"
                      className={`pill-btn ${!part.visible ? 'inactive' : ''}`}
                      disabled={disableHide}
                      onClick={() => onUpdatePart(part.index, { visible: !part.visible })}
                      title={part.visible ? '譜面から隠す' : '譜面に表示する'}
                    >
                      {part.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                    </button>
                    <button
                      type="button"
                      className={`pill-btn ${part.muted ? 'mute-active' : ''}`}
                      onClick={() => onUpdatePart(part.index, { muted: !part.muted })}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      className={`pill-btn ${part.solo ? 'solo-active' : ''}`}
                      onClick={() => onUpdatePart(part.index, { solo: !part.solo })}
                    >
                      S
                    </button>
                  </div>
                </div>
                <div className="mixer-slider-row">
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={part.volume}
                    onChange={(e) => onUpdatePart(part.index, { volume: parseFloat(e.target.value) })}
                    aria-label={`${part.name}の音量`}
                  />
                  <span className="slider-value">{Math.round(part.volume * 100)}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
