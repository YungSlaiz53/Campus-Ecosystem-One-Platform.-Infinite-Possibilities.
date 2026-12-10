import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractDocumentFromBuffer } from '../src/utils/documentExtractor';

/**
 * Generates a syntactically valid uncompressed single-page PDF in memory containing the supplied ASCII text.
 */
function buildMinimalPdfBytes(text: string): Uint8Array {
  const safeText = text.replace(/[()\\]/g, '');
  const streamContent = `BT\n/F1 12 Tf\n72 720 Td\n(${safeText}) Tj\nET`;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'ascii')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Uint8Array(Buffer.from(pdf, 'ascii'));
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Generates a minimal valid store-mode ZIP archive representing a .docx package for mammoth extraction tests.
 */
function buildMinimalDocxBytes(paragraphText: string): Uint8Array {
  const files: Array<{ name: string; content: Buffer }> = [
    {
      name: '[Content_Types].xml',
      content: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          '</Types>',
        'utf-8'
      ),
    },
    {
      name: '_rels/.rels',
      content: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
          '</Relationships>',
        'utf-8'
      ),
    },
    {
      name: 'word/document.xml',
      content: Buffer.from(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
          `<w:body><w:p><w:r><w:t>${paragraphText}</w:t></w:r></w:p></w:body>` +
          '</w:document>',
        'utf-8'
      ),
    },
  ];

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf-8');
    const crc = crc32(file.content);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // store
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(file.content.length, 18);
    localHeader.writeUInt32LE(file.content.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, file.content);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(file.content.length, 20);
    centralHeader.writeUInt32LE(file.content.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + file.content.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...localParts, centralDir, eocd]));
}

describe('Real Offline Document Extraction (PDF, DOCX, TXT, JSON & Honest Failures)', () => {
  it('extracts selectable text and page metadata from a real PDF byte stream', async () => {
    const pdfBytes = buildMinimalPdfBytes('Campus Ecosystem Offline Academic Policy 2026');
    const extracted = await extractDocumentFromBuffer(pdfBytes, 'handbook.pdf', 'application/pdf');

    assert.equal(extracted.fileType, 'PDF');
    assert.equal(extracted.pageCount, 1);
    assert.ok(extracted.text.includes('Campus Ecosystem Offline Academic Policy 2026'));
    assert.equal(extracted.pages[0].pageNumber, 1);
    assert.ok(extracted.contentHash.startsWith('fp-'));
  });

  it('extracts real body text from a valid DOCX OOXML archive via mammoth', async () => {
    const docxBytes = buildMinimalDocxBytes('Students must maintain 75 percent attendance for final examinations.');
    const extracted = await extractDocumentFromBuffer(
      docxBytes,
      'regulations.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );

    assert.equal(extracted.fileType, 'DOCX');
    assert.ok(extracted.text.includes('75 percent attendance'));
    assert.ok(extracted.wordCount >= 8);
  });

  it('parses UTF-8 text and JSON files and computes content hashes', async () => {
    const txt = await extractDocumentFromBuffer(
      Buffer.from('Data Structures Lecture 1: Binary trees and balanced AVL rotations.', 'utf-8'),
      'cs201.md',
      'text/markdown'
    );
    assert.equal(txt.fileType, 'TEXT');
    assert.ok(txt.text.includes('AVL rotations'));

    const jsonDoc = await extractDocumentFromBuffer(
      Buffer.from('{"course":"COSC 201","credits":3}', 'utf-8'),
      'syllabus.json',
      'application/json'
    );
    assert.equal(jsonDoc.fileType, 'JSON');
    assert.ok(jsonDoc.text.includes('COSC 201'));
  });

  it('rejects empty files, legacy .doc, image files, and malformed PDFs cleanly with actionable errors', async () => {
    await assert.rejects(
      () => extractDocumentFromBuffer(new Uint8Array(0), 'empty.pdf', 'application/pdf'),
      /empty \(0 bytes\)/i
    );

    await assert.rejects(
      () => extractDocumentFromBuffer(Buffer.from('legacy'), 'notes.doc'),
      /Legacy binary \.doc files/i
    );

    await assert.rejects(
      () => extractDocumentFromBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'scan.png', 'image/png'),
      /Image files do not contain/i
    );

    await assert.rejects(
      () => extractDocumentFromBuffer(Buffer.from('not-a-valid-pdf'), 'corrupt.pdf', 'application/pdf'),
      /Unable to parse PDF/i
    );
  });
});
