import React, { useRef } from 'react';
import { FileMusic, Trash2, Upload, X } from 'lucide-react';
import type { ScoreRecord } from '../types';

interface LibrarySheetProps {
  open: boolean;
  scores: ScoreRecord[];
  activeScoreId: string;
  onClose: () => void;
  onSelectScore: (record: ScoreRecord) => void;
  onImportFile: (file: File) => void;
  onDeleteScore: (id: string) => void;
}

export const LibrarySheet: React.FC<LibrarySheetProps> = ({
  open,
  scores,
  activeScoreId,
  onClose,
  onSelectScore,
  onImportFile,
  onDeleteScore,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
      e.target.value = '';
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2>楽譜ライブラリ</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="閉じる">
            <X size={20} />
          </button>
        </div>

        <div className="sheet-section">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mxl,.musicxml,.xml"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="primary-full-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={18} />
            <span>MusicXML / MXL ファイルを読み込む</span>
          </button>
          <p className="helper-text">
            読み込んだ楽譜はこの端末のブラウザ内に保存され、オフラインでも開けます。
          </p>
        </div>

        <div className="sheet-body">
          {scores.map((item) => {
            const isActive = item.id === activeScoreId;
            return (
              <div
                key={item.id}
                className={`library-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  onSelectScore(item);
                  onClose();
                }}
              >
                <div className="library-item-info">
                  <FileMusic size={18} className="library-icon" />
                  <div className="library-text">
                    <div className="library-title">{item.title}</div>
                    <div className="library-sub">
                      {item.isBundled
                        ? `MusicXMLフォルダ (${item.fileName})`
                        : item.isSample
                          ? '内蔵サンプル譜面'
                          : item.fileName}
                    </div>
                  </div>
                </div>
                {!item.isSample && !item.isBundled && (
                  <button
                    type="button"
                    className="icon-btn danger-btn"
                    aria-label={`${item.title}を削除`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteScore(item.id);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
