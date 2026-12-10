import {
  cleanExtractedText,
  computeContentFingerprint,
  type DocumentPageInput,
} from '../../packages/campus-ai-core/src/index.ts';

export type SupportedExtractedFileType = 'PDF' | 'DOCX' | 'TEXT' | 'JSON' | 'CSV';

export interface ExtractedDocumentResult {
  text: string;
  pages: DocumentPageInput[];
  pageCount: number;
  fileType: SupportedExtractedFileType;
  contentHash: string;
  wordCount: number;
  warnings: string[];
}

const MAX_EXTRACT_BYTES = 25 * 1024 * 1024; // 25 MB safety limit

function detectFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

async function extractPdfFromUint8(bytes: Uint8Array): Promise<{
  pages: DocumentPageInput[];
  pageCount: number;
  warnings: string[];
}> {
  const pdfjsLib: any = await import('pdfjs-dist/legacy/build/pdf.mjs');

  if (typeof window !== 'undefined' && pdfjsLib?.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
    } catch {
      // Fall back to default worker resolution if import.meta.url rewrite is unavailable
    }
  }

  let pdfDoc: any;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: bytes,
      verbosity: 0,
      useSystemFonts: true,
    });
    pdfDoc = await loadingTask.promise;
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('password')) {
      throw new Error('This PDF is password-protected or encrypted. Unlock it before uploading.');
    }
    throw new Error(`Unable to parse PDF file (${msg || 'corrupted or unsupported PDF structure'}).`);
  }

  const pageCount = Number(pdfDoc?.numPages || 0);
  if (pageCount === 0) {
    throw new Error('The uploaded PDF contains zero pages.');
  }

  const pages: DocumentPageInput[] = [];
  const warnings: string[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const rawPageText = (textContent.items || [])
      .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
      .join(' ');
    const cleaned = cleanExtractedText(rawPageText);
    if (cleaned) {
      pages.push({ pageNumber: pageNum, text: cleaned });
    }
  }

  if (pages.length === 0) {
    throw new Error(
      'No extractable text was found in this PDF. Scanned image-only PDFs require OCR before offline indexing.'
    );
  }

  if (pages.length < pageCount) {
    warnings.push(
      `Extracted text from ${pages.length} of ${pageCount} PDF pages (remaining pages may be image-only or blank).`
    );
  }

  return { pages, pageCount, warnings };
}

async function extractDocxFromBuffer(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  warnings: string[];
}> {
  const mammothModule: any = await import('mammoth');
  const mammoth = mammothModule?.default || mammothModule;

  let result: any;
  try {
    const input =
      typeof Buffer !== 'undefined' && typeof window === 'undefined'
        ? { buffer: Buffer.from(arrayBuffer) }
        : { arrayBuffer };
    result = await mammoth.extractRawText(input);
  } catch (err: any) {
    throw new Error(`Unable to parse DOCX document (${err?.message || 'corrupted Word archive'}).`);
  }

  const cleaned = cleanExtractedText(String(result?.value || ''));
  if (!cleaned) {
    throw new Error('The uploaded DOCX file contains no readable text.');
  }

  const warnings = Array.isArray(result?.messages)
    ? result.messages
        .filter((m: any) => m?.type === 'warning' && m?.message)
        .map((m: any) => String(m.message))
    : [];

  return { text: cleaned, warnings };
}

export async function extractDocumentFromBuffer(
  input: ArrayBuffer | Uint8Array,
  fileName: string,
  mimeType = ''
): Promise<ExtractedDocumentResult> {
  const uint8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (uint8.byteLength === 0) {
    throw new Error('The selected file is empty (0 bytes).');
  }
  if (uint8.byteLength > MAX_EXTRACT_BYTES) {
    throw new Error('File exceeds the 25 MB offline parsing limit.');
  }

  const ext = detectFileExtension(fileName);
  const lowerMime = mimeType.toLowerCase();

  if (ext === 'doc') {
    throw new Error(
      'Legacy binary .doc files cannot be reliably parsed offline. Please save or export as .docx, .pdf, .txt, or .md.'
    );
  }

  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) || lowerMime.startsWith('image/')) {
    throw new Error(
      'Image files do not contain machine-readable text without OCR. Export as selectable PDF, DOCX, TXT, or MD.'
    );
  }

  if (ext === 'pdf' || lowerMime === 'application/pdf') {
    const { pages, pageCount, warnings } = await extractPdfFromUint8(uint8);
    const combinedText = pages.map((p) => p.text).join('\n\n');
    const contentHash = computeContentFingerprint(combinedText);
    return {
      text: combinedText,
      pages,
      pageCount,
      fileType: 'PDF',
      contentHash,
      wordCount: combinedText.split(/\s+/).filter(Boolean).length,
      warnings,
    };
  }

  if (
    ext === 'docx' ||
    lowerMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const ab = uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength) as ArrayBuffer;
    const { text, warnings } = await extractDocxFromBuffer(ab);
    const contentHash = computeContentFingerprint(text);
    return {
      text,
      pages: [{ pageNumber: 1, text }],
      pageCount: 1,
      fileType: 'DOCX',
      contentHash,
      wordCount: text.split(/\s+/).filter(Boolean).length,
      warnings,
    };
  }

  if (['txt', 'md', 'markdown', 'csv', 'json', 'log'].includes(ext) || lowerMime.startsWith('text/')) {
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const rawText = decoder.decode(uint8);
    let cleaned = cleanExtractedText(rawText);

    if (ext === 'json') {
      try {
        cleaned = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        throw new Error('Malformed JSON file. Verify syntax before importing.');
      }
    }

    if (!cleaned) {
      throw new Error('The uploaded text document is empty.');
    }

    const fileType: SupportedExtractedFileType =
      ext === 'json' ? 'JSON' : ext === 'csv' ? 'CSV' : 'TEXT';

    return {
      text: cleaned,
      pages: [{ pageNumber: 1, text: cleaned }],
      pageCount: 1,
      fileType,
      contentHash: computeContentFingerprint(cleaned),
      wordCount: cleaned.split(/\s+/).filter(Boolean).length,
      warnings: [],
    };
  }

  throw new Error(
    `Unsupported file format ".${ext || 'unknown'}". Supported offline formats: PDF, DOCX, TXT, MD, CSV, and JSON.`
  );
}

export async function extractDocumentFromFile(file: File): Promise<ExtractedDocumentResult> {
  const buffer = await file.arrayBuffer();
  return extractDocumentFromBuffer(buffer, file.name, file.type);
}
