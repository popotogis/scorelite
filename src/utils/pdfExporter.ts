import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import type { PartState } from '../types';

export type PdfOrientation = 'portrait' | 'landscape';
export type PdfPartScope = 'visible' | 'all';

export interface PdfExportOptions {
  xml: string;
  title: string;
  parts: PartState[];
  partScope: PdfPartScope;
  orientation: PdfOrientation;
  zoom: number;
  onProgress?: (progress: PdfExportProgress) => void;
}

export interface PdfExportProgress {
  stage: 'layout' | 'render' | 'save';
  currentPage: number;
  totalPages: number;
}

export interface PdfExportResult {
  fileName: string;
  pageCount: number;
}

// A4サイズ (mm)
const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

// 約200 DPI相当のラスタライズ基準解像度 (文字・五線がくっきり保たれるサイズ)
const CANVAS_LONG_SIDE_PX = 2339;
const CANVAS_SHORT_SIDE_PX = 1654;

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 80) : 'score';
}

function buildPdfFileName(title: string, parts: PartState[], partScope: PdfPartScope): string {
  const base = sanitizeFileName(title);
  if (partScope === 'visible' && parts.length > 0) {
    const visibleParts = parts.filter((p) => p.visible);
    if (visibleParts.length > 0 && visibleParts.length < parts.length) {
      if (visibleParts.length === 1) {
        return `${base}_${sanitizeFileName(visibleParts[0].name)}.pdf`;
      }
      return `${base}_${visibleParts.length}parts.pdf`;
    }
  }
  return `${base}.pdf`;
}

function getSvgDimensions(svg: SVGSVGElement): { width: number; height: number } {
  const attrW = parseFloat(svg.getAttribute('width') ?? '');
  const attrH = parseFloat(svg.getAttribute('height') ?? '');
  if (Number.isFinite(attrW) && attrW > 0 && Number.isFinite(attrH) && attrH > 0) {
    return { width: attrW, height: attrH };
  }

  const viewBox = svg.viewBox?.baseVal;
  if (viewBox && viewBox.width > 0 && viewBox.height > 0) {
    return { width: viewBox.width, height: viewBox.height };
  }

  const rect = svg.getBoundingClientRect();
  return {
    width: Math.max(1, rect.width || 1050),
    height: Math.max(1, rect.height || 1485),
  };
}

function serializeSvgElement(svg: SVGSVGElement, width: number, height: number): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }
  return new XMLSerializer().serializeToString(clone);
}

function loadSvgAsImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('楽譜ページの画像変換に失敗しました。'));
    };
    img.src = url;
  });
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

export async function exportScoreToPdf(options: PdfExportOptions): Promise<PdfExportResult> {
  const { xml, title, parts, partScope, orientation, zoom, onProgress } = options;

  if (!xml) {
    throw new Error('エクスポートする楽譜データがありません。');
  }

  onProgress?.({ stage: 'layout', currentPage: 0, totalPages: 0 });
  await yieldToMain();

  // OSMDのページ分割レイアウト用オフスクリーンコンテナを用意
  const isPortrait = orientation === 'portrait';
  const containerWidth = isPortrait ? 1050 : 1485;

  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.width = `${containerWidth}px`;
  container.style.background = '#ffffff';
  container.style.pointerEvents = 'none';
  container.style.opacity = '0';
  container.style.zIndex = '-1';
  document.body.appendChild(container);

  try {
    const osmd = new OpenSheetMusicDisplay(container, {
      autoResize: false,
      backend: 'svg',
      pageFormat: isPortrait ? 'A4_P' : 'A4_L',
      pageBackgroundColor: '#FFFFFF',
      disableCursor: true,
      drawTitle: true,
      drawSubtitle: true,
      drawComposer: true,
      drawPartNames: true,
      drawPartAbbreviations: true,
      drawMeasureNumbers: true,
      drawTimeSignatures: true,
      drawLyrics: true,
      drawCredits: true,
    });

    await osmd.load(xml);

    const instruments = osmd.Sheet?.Instruments ?? [];
    if (partScope === 'visible' && parts.length === instruments.length && parts.length > 0) {
      const anyVisible = parts.some((p) => p.visible);
      instruments.forEach((inst, idx) => {
        inst.Visible = anyVisible ? parts[idx].visible : idx === 0;
      });
    } else {
      instruments.forEach((inst) => {
        inst.Visible = true;
      });
    }

    osmd.Zoom = zoom;
    osmd.render();

    const svgElements = Array.from(container.querySelectorAll('svg'));
    if (svgElements.length === 0) {
      throw new Error('PDF用の楽譜ページを生成できませんでした。');
    }

    const totalPages = svgElements.length;
    onProgress?.({ stage: 'render', currentPage: 0, totalPages });
    await yieldToMain();

    // 初期バンドル肥大化を防ぐため、PDF生成時のみ jsPDF を動的インポート
    const { jsPDF } = await import('jspdf');
    const pageWidthMm = isPortrait ? A4_WIDTH_MM : A4_HEIGHT_MM;
    const pageHeightMm = isPortrait ? A4_HEIGHT_MM : A4_WIDTH_MM;

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const canvas = document.createElement('canvas');
    canvas.width = isPortrait ? CANVAS_SHORT_SIDE_PX : CANVAS_LONG_SIDE_PX;
    canvas.height = isPortrait ? CANVAS_LONG_SIDE_PX : CANVAS_SHORT_SIDE_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvasコンテキストの初期化に失敗しました。');
    }

    for (let i = 0; i < totalPages; i++) {
      onProgress?.({ stage: 'render', currentPage: i + 1, totalPages });
      await yieldToMain();

      const svg = svgElements[i];
      const { width: svgW, height: svgH } = getSvgDimensions(svg);
      const markup = serializeSvgElement(svg, svgW, svgH);
      const img = await loadSvgAsImage(markup);

      // 白背景で初期化し、アスペクト比を保ってページ内に収める
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const scale = Math.min(canvas.width / svgW, canvas.height / svgH);
      const drawW = svgW * scale;
      const drawH = svgH * scale;
      const drawX = (canvas.width - drawW) / 2;
      const drawY = 0;

      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const pngDataUrl = canvas.toDataURL('image/png');
      if (i > 0) {
        pdf.addPage('a4', orientation);
      }
      pdf.addImage(pngDataUrl, 'PNG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
    }

    onProgress?.({ stage: 'save', currentPage: totalPages, totalPages });
    await yieldToMain();

    const fileName = buildPdfFileName(title, parts, partScope);
    pdf.save(fileName);

    return {
      fileName,
      pageCount: totalPages,
    };
  } finally {
    container.remove();
  }
}
