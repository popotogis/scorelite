import JSZip from 'jszip';

/**
 * .mxl (圧縮MusicXML) または .musicxml / .xml の ArrayBuffer を
 * OSMDへ渡せるMusicXML文字列として読み込む。
 */
export async function parseMusicXmlBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ xml: string; title: string }> {
  const normalizedName = fileName.normalize('NFC');
  const lower = normalizedName.toLowerCase();
  const bytes = new Uint8Array(buffer);
  const isZipHeader = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  let xmlText: string;

  if (lower.endsWith('.mxl') || isZipHeader) {
    const zip = await JSZip.loadAsync(buffer);

    // META-INF/container.xml からルートXMLパスを特定
    let rootPath: string | null = null;
    const containerFile = zip.file('META-INF/container.xml');
    if (containerFile) {
      const containerXml = await containerFile.async('string');
      const match = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
      if (match && match[1]) {
        rootPath = match[1];
      }
    }

    // container.xml から取れなければ拡張子 .xml / .musicxml のエントリを探す
    if (!rootPath) {
      const candidates = Object.keys(zip.files).filter(
        (name) =>
          !name.startsWith('META-INF/') &&
          !name.startsWith('__MACOSX/') &&
          (name.toLowerCase().endsWith('.xml') || name.toLowerCase().endsWith('.musicxml'))
      );
      rootPath = candidates[0] ?? null;
    }

    if (!rootPath) {
      throw new Error('MXLファイル内にMusicXML本体が見つかりませんでした。');
    }

    const entry = zip.file(rootPath);
    if (!entry) {
      throw new Error(`MXL内のファイル「${rootPath}」を読み込めませんでした。`);
    }
    xmlText = await entry.async('string');
  } else {
    xmlText = new TextDecoder('utf-8').decode(buffer);
  }

  const title = extractTitleFromXml(xmlText) || normalizedName.replace(/\.(mxl|musicxml|xml)$/i, '');
  return { xml: xmlText, title: title.normalize('NFC') };
}

/**
 * FileオブジェクトからMusicXMLを読み込む。
 */
export async function parseMusicXmlFile(file: File): Promise<{ xml: string; title: string }> {
  const buffer = await file.arrayBuffer();
  return parseMusicXmlBuffer(buffer, file.name);
}

export function extractTitleFromXml(xml: string): string | null {
  const workTitle = xml.match(/<work-title[^>]*>([^<]+)<\/work-title>/i);
  if (workTitle && workTitle[1].trim()) {
    return decodeXmlEntities(workTitle[1].trim());
  }
  const movementTitle = xml.match(/<movement-title[^>]*>([^<]+)<\/movement-title>/i);
  if (movementTitle && movementTitle[1].trim()) {
    return decodeXmlEntities(movementTitle[1].trim());
  }
  return null;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}
