declare module 'pdf-parse' {
  export interface PdfParseResult {
    text?: string;
    numpages?: number;
    info?: Record<string, unknown>;
  }
  export default function pdfParse(dataBuffer: Buffer): Promise<PdfParseResult>;
}

declare module 'pdfmake/interfaces.js' {
  export interface TDocumentDefinitions {
    defaultStyle?: Record<string, unknown>;
    pageMargins?: number | [number, number] | [number, number, number, number];
    content: unknown;
    footer?: (currentPage: number, pageCount: number) => unknown;
    [key: string]: unknown;
  }
}

declare module 'pdfmake' {
  import type { TDocumentDefinitions } from 'pdfmake/interfaces.js';
  import type { EventEmitter } from 'node:events';

  interface PdfKitDocument extends EventEmitter {
    end(): void;
  }

  export default class PdfPrinter {
    constructor(fonts: Record<string, Record<string, string>>);
    createPdfKitDocument(docDefinition: TDocumentDefinitions): PdfKitDocument;
  }
}
