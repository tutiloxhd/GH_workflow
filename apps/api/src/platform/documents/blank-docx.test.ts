import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createBlankDocx } from './blank-docx.js';

// Lee las entradas de un ZIP sin compresión recorriendo sus cabeceras locales.
function readStoredEntries(zip: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    const crc = zip.readUInt32LE(offset + 14);
    const size = zip.readUInt32LE(offset + 18);
    const nameLength = zip.readUInt16LE(offset + 26);
    const name = zip.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
    const data = zip.subarray(offset + 30 + nameLength, offset + 30 + nameLength + size);
    expect(crc32(data)).toBe(crc);
    entries.set(name, data);
    offset += 30 + nameLength + size;
  }
  return entries;
}

describe('createBlankDocx', () => {
  it('genera un paquete Word mínimo y válido', () => {
    const docx = createBlankDocx();
    const entries = readStoredEntries(docx);

    expect([...entries.keys()]).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'word/document.xml',
    ]);
    expect(entries.get('word/document.xml')?.toString()).toContain('<w:body><w:p/>');
    // Fin del directorio central: 3 entradas.
    const end = docx.subarray(docx.length - 22);
    expect(end.readUInt32LE(0)).toBe(0x06054b50);
    expect(end.readUInt16LE(10)).toBe(3);
  });

  it('es idéntico en cada generación', () => {
    expect(createBlankDocx().equals(createBlankDocx())).toBe(true);
  });
});
