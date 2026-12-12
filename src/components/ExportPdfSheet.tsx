import React, { useState } from 'react';
import { FileDown, X } from 'lucide-react';
import type { PartState } from '../types';
import {
  exportScoreToPdf,
  type PdfExportProgress,
  type PdfOrientation,
  type PdfPartScope,
} from '../utils/pdfExporter';

interface ExportPdfSheetProps {
  open: boolean;
  xml: string;
  title: string;
  parts: PartState[];
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const ZOOM_PRESETS: { label: string; value: number }[] = [
  { label: '小さめ', value: 0.75 },
  { label: '標準', value: 0.9 },
  { label: '大きめ', value: 1.05 },
];

export const ExportPdfSheet: React.FC<ExportPdfSheetProps> = ({
  open,
  xml,
  title,
  parts,
  onClose,
  onSuccess,
  onError,
}) => {
  const visibleCount = parts.filter((p) => p.visible).length;
  const hasHiddenParts = parts.length > 0 && visibleCount > 0 && visibleCount < parts.length;

  const [partScopeOverride, setPartScopeOverride] = useState<PdfPartScope | null>(null);
  const [orientation, setOrientation] = useState<PdfOrientation>('portrait');
  const [pdfZoom, setPdfZoom] = useState<number>(0.9);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<PdfExportProgress | null>(null);

  if (!open) return null;

  const partScope: PdfPartScope = partScopeOverride ?? (hasHiddenParts ? 'visible' : 'all');

  const handleClose = () => {
    if (exporting) return;
    setPartScopeOverride(null);
    onClose();
  };

  const handleExport = async () => {
    if (exporting || !xml) return;
    setExporting(true);
    setProgress({ stage: 'layout', currentPage: 0, totalPages: 0 });
    try {
      const result = await exportScoreToPdf({
        xml,
        title,
        parts,
        partScope,
        orientation,
        zoom: pdfZoom,
        onProgress: setProgress,
      });
      onSuccess(`PDFを保存しました (${result.pageCount}ページ)`);
      setPartScopeOverride(null);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'PDFの書き出しに失敗しました');
    } finally {
      setExporting(false);
      setProgress(null);
    }
  };

  const progressText = (() => {
    if (!progress) return 'PDFを作成中...';
    if (progress.stage === 'layout') return 'A4ページをレイアウト中...';
    if (progress.stage === 'render') {
      return progress.totalPages > 0
        ? `ページを描画中 (${progress.currentPage} / ${progress.totalPages})...`
        : 'ページを描画中...';
    }
    return 'PDFファイルを保存中...';
  })();

  return (
    <div className="sheet-backdrop" onClick={handleClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2>PDFエクスポート</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={handleClose}
            disabled={exporting}
            aria-label="閉じる"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sheet-body">
          <div className="control-block">
            <span className="section-label">出力するパート</span>
            <div className="segmented-control segmented-two">
              <button
                type="button"
                className={`segment-btn ${partScope === 'all' ? 'active' : ''}`}
                disabled={exporting}
                onClick={() => setPartScopeOverride('all')}
              >
                全パート ({parts.length || 1})
              </button>
              <button
                type="button"
                className={`segment-btn ${partScope === 'visible' ? 'active' : ''}`}
                disabled={exporting || parts.length === 0}
                onClick={() => setPartScopeOverride('visible')}
              >
                表示中のみ ({visibleCount || parts.length})
              </button>
            </div>
          </div>

          <div className="control-block">
            <span className="section-label">用紙の向き</span>
            <div className="segmented-control segmented-two">
              <button
                type="button"
                className={`segment-btn ${orientation === 'portrait' ? 'active' : ''}`}
                disabled={exporting}
                onClick={() => setOrientation('portrait')}
              >
                A4 縦
              </button>
              <button
                type="button"
                className={`segment-btn ${orientation === 'landscape' ? 'active' : ''}`}
                disabled={exporting}
                onClick={() => setOrientation('landscape')}
              >
                A4 横
              </button>
            </div>
          </div>

          <div className="control-block">
            <div className="control-block-head">
              <span className="section-label">譜面のサイズ</span>
              <span className="value-badge">{Math.round(pdfZoom * 100)}%</span>
            </div>
            <div className="segmented-control">
              {ZOOM_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className={`segment-btn ${Math.abs(pdfZoom - preset.value) < 0.01 ? 'active' : ''}`}
                  disabled={exporting}
                  onClick={() => setPdfZoom(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pdf-action-area">
            <button
              type="button"
              className="primary-full-btn"
              disabled={exporting || !xml}
              onClick={handleExport}
            >
              {exporting ? (
                <>
                  <span className="btn-spinner" />
                  <span>{progressText}</span>
                </>
              ) : (
                <>
                  <FileDown size={18} />
                  <span>PDFを保存</span>
                </>
              )}
            </button>
            <p className="helper-text">
              段の途中で切れないようにA4ページ単位で自動レイアウトします。ミキサーで非表示にしたパートは「表示中のみ」を選ぶと反映されます。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
