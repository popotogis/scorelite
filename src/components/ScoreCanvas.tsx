import React, { useEffect, useRef, useState } from 'react';
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
import type { PartState, ScoreTimeline } from '../types';
import { extractTimelineFromOsmd } from '../audio/timelineExtractor';

interface ScoreCanvasProps {
  xml: string;
  parts: PartState[];
  zoom: number;
  currentBeat: number;
  isPlaying: boolean;
  onScoreLoaded: (timeline: ScoreTimeline, initialParts: PartState[]) => void;
  onMeasureSelect: (measureNumber: number) => void;
}

export const ScoreCanvas: React.FC<ScoreCanvasProps> = ({
  xml,
  parts,
  zoom,
  currentBeat,
  isPlaying,
  onScoreLoaded,
  onMeasureSelect,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null);
  const loadedXmlRef = useRef<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // OSMDカーソルを絶対拍位置 (beat) に合わせる
  const syncCursorToBeat = (osmd: OpenSheetMusicDisplay, beat: number, autoScroll: boolean) => {
    const cursor = osmd.cursor;
    if (!cursor || !cursor.iterator) return;

    cursor.show();
    const curBeat = cursor.iterator.EndReached
      ? Number.POSITIVE_INFINITY
      : cursor.iterator.currentTimeStamp.RealValue * 4;

    if (beat < curBeat - 0.001 || cursor.iterator.EndReached) {
      cursor.reset();
    }

    let guard = 0;
    while (!cursor.iterator.EndReached && guard < 20000) {
      const iterBeat = cursor.iterator.currentTimeStamp.RealValue * 4;
      if (iterBeat >= beat - 0.001) {
        break;
      }
      cursor.next();
      guard++;
    }

    if (autoScroll && cursor.cursorElement) {
      const rect = cursor.cursorElement.getBoundingClientRect();
      const viewHeight = window.innerHeight;
      if (rect.top < 80 || rect.bottom > viewHeight - 130) {
        cursor.cursorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  // XML読み込みと初回レンダリング
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !xml) return;
    if (loadedXmlRef.current === xml && osmdRef.current) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        container.innerHTML = '';
        const osmd = new OpenSheetMusicDisplay(container, {
          autoResize: true,
          backend: 'svg',
          drawTitle: true,
          drawSubtitle: true,
          drawComposer: true,
          drawPartNames: true,
          drawPartAbbreviations: true,
          drawMeasureNumbers: true,
          drawTimeSignatures: true,
          drawLyrics: true,
          followCursor: false,
          cursorsOptions: [
            {
              type: 0,
              color: '#2563eb',
              alpha: 0.28,
              follow: false,
            },
          ],
        });

        await osmd.load(xml);
        if (cancelled) return;

        // 初回は全パート表示でレンダリングして完全なタイムラインを抽出
        const instruments = osmd.Sheet?.Instruments ?? [];
        instruments.forEach((inst) => {
          inst.Visible = true;
        });

        osmd.Zoom = zoom;
        osmd.render();
        if (cancelled) return;

        const timeline = extractTimelineFromOsmd(osmd);
        const initialParts: PartState[] = instruments.map((inst, index) => ({
          index,
          name: inst.Name || inst.NameLabel?.text || `Part ${index + 1}`,
          volume: 1.0,
          muted: false,
          solo: false,
          visible: true,
        }));

        osmd.cursor.reset();
        osmd.cursor.show();

        osmdRef.current = osmd;
        loadedXmlRef.current = xml;
        onScoreLoaded(timeline, initialParts);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : '楽譜の読み込みに失敗しました。');
        setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [xml]);

  // ズームやパート表示切替時の再レンダリング
  const visibilityKey = parts.map((p) => (p.visible ? '1' : '0')).join('');
  useEffect(() => {
    const osmd = osmdRef.current;
    if (!osmd || !osmd.Sheet || parts.length === 0) return;

    const instruments = osmd.Sheet.Instruments ?? [];
    if (instruments.length !== parts.length) return;

    // 最低1パートは表示状態を維持
    const anyVisible = parts.some((p) => p.visible);
    instruments.forEach((inst, idx) => {
      inst.Visible = anyVisible ? parts[idx].visible : idx === 0;
    });

    osmd.Zoom = zoom;
    try {
      osmd.render();
      syncCursorToBeat(osmd, currentBeat, false);
    } catch {
      // レンダリング中の一時エラーを無視
    }
  }, [zoom, visibilityKey]);

  // 再生位置 (currentBeat) に合わせたカーソル追従
  useEffect(() => {
    const osmd = osmdRef.current;
    if (!osmd || !osmd.Sheet) return;
    syncCursorToBeat(osmd, currentBeat, isPlaying);
  }, [currentBeat, isPlaying]);

  // 譜面上のタップで最寄りの小節へジャンプ
  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const osmd = osmdRef.current;
    const container = containerRef.current;
    if (!osmd || !osmd.GraphicSheet || !container) return;

    const svg = container.querySelector('svg');
    if (!svg) return;

    const svgRect = svg.getBoundingClientRect();
    const clickX = e.clientX - svgRect.left;
    const clickY = e.clientY - svgRect.top;

    // OSMD内部座標は 1 unit = 10px * zoom が基準
    const unitScale = 10 * osmd.Zoom;
    const osmdX = clickX / unitScale;
    const osmdY = clickY / unitScale;

    let bestMeasure = -1;
    let bestDist = Number.POSITIVE_INFINITY;

    const measureList = osmd.GraphicSheet.MeasureList ?? [];
    for (const staffMeasures of measureList) {
      if (!staffMeasures) continue;
      for (const gm of staffMeasures) {
        if (!gm || !gm.PositionAndShape) continue;
        const pos = gm.PositionAndShape.AbsolutePosition;
        const borderLeft = gm.PositionAndShape.BorderLeft;
        const borderRight = gm.PositionAndShape.BorderRight;
        const borderTop = gm.PositionAndShape.BorderTop;
        const borderBottom = gm.PositionAndShape.BorderBottom;

        const left = pos.x + borderLeft;
        const right = pos.x + borderRight;
        const top = pos.y + borderTop;
        const bottom = pos.y + borderBottom;

        const dx = osmdX < left ? left - osmdX : osmdX > right ? osmdX - right : 0;
        const dy = osmdY < top ? top - osmdY : osmdY > bottom ? osmdY - bottom : 0;
        const dist = dx * dx + dy * dy;

        if (dist < bestDist) {
          bestDist = dist;
          bestMeasure = gm.MeasureNumber;
        }
      }
    }

    if (bestMeasure > 0) {
      onMeasureSelect(bestMeasure);
    }
  };

  return (
    <div className="score-canvas-wrapper">
      {loading && (
        <div className="score-status">
          <div className="spinner" />
          <p>楽譜を読み込んでいます...</p>
        </div>
      )}
      {error && (
        <div className="score-status score-error">
          <p>{error}</p>
        </div>
      )}
      <div
        ref={containerRef}
        className="osmd-container"
        onClick={handleContainerClick}
        role="region"
        aria-label="楽譜表示エリア"
      />
    </div>
  );
};
