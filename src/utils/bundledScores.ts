import type { ScoreRecord } from '../types';
import { parseMusicXmlBuffer } from './mxlParser';

/**
 * ローカル開発時 (npm run dev) のみ、プロジェクトルート直下の MusicXML/ フォルダ内の
 * 楽譜ファイルを自動検出して読み込む。本番ビルドには一切含めない。
 */
export async function loadBundledScores(): Promise<ScoreRecord[]> {
  if (!import.meta.env.DEV) {
    return [];
  }

  const bundledScoreLoaders = import.meta.glob<string>('../../MusicXML/*.{mxl,musicxml,xml}', {
    query: '?url',
    import: 'default',
  });

  const entries = Object.entries(bundledScoreLoaders).sort(([a], [b]) => a.localeCompare(b, 'ja'));
  const results: ScoreRecord[] = [];

  for (const [relativePath, loadUrl] of entries) {
    try {
      const assetUrl = await loadUrl();
      const rawFileName = relativePath.split('/').pop() ?? 'score.mxl';
      const fileName = rawFileName.normalize('NFC');
      const res = await fetch(assetUrl);
      if (!res.ok) continue;
      const buffer = await res.arrayBuffer();
      const { xml, title } = await parseMusicXmlBuffer(buffer, fileName);

      results.push({
        id: `bundled-${fileName}`,
        title,
        fileName,
        xml,
        addedAt: 0,
        isBundled: true,
      });
    } catch (err) {
      console.error(`Failed to load bundled score: ${relativePath}`, err);
    }
  }

  return results;
}
