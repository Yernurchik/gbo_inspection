import 'server-only';
import { unzipSync } from 'fflate';
export function wordMime(buffer: Buffer, filename: string): string {
  const extension = filename.toLowerCase().split('.').pop();
  if (
    extension === 'doc' &&
    buffer.length >= 512 &&
    buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) &&
    buffer.readUInt16LE(28) === 0xfffe &&
    [9, 12].includes(buffer.readUInt16LE(30)) &&
    buffer.includes(Buffer.from('WordDocument\0', 'utf16le'))
  )
    return 'application/msword';
  if (extension !== 'docx' || buffer.length < 8 || buffer.readUInt32LE(0) !== 0x04034b50) return '';
  try {
    // Only inspect bounded XML parts; never extract an archive to the filesystem.
    let total = 0;
    const names = new Set<string>();
    const parts = unzipSync(buffer, {
      filter(entry) {
        if (names.has(entry.name)) throw new Error('Duplicate ZIP entry');
        names.add(entry.name);
        if (/vbaProject\.bin$/i.test(entry.name)) throw new Error('Macros are not supported');
        if (!['[Content_Types].xml', 'word/document.xml'].includes(entry.name)) return false;
        total += entry.originalSize;
        if (total > 5 * 1024 * 1024) throw new Error('XML exceeds size limit');
        return true;
      },
    });
    const types = Buffer.from(parts['[Content_Types].xml'] || []).toString('utf8');
    const document = Buffer.from(parts['word/document.xml'] || []).toString('utf8');
    return types.includes(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml',
    ) &&
      !/macroEnabled|vbaProject/i.test(types) &&
      document.includes('http://schemas.openxmlformats.org/wordprocessingml/2006/main') &&
      /<(?:[\w-]+:)?document[\s>]/.test(document)
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : '';
  } catch {
    return '';
  }
}
