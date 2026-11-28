declare module "pdf-parse/lib/pdf-parse.js" {
  interface PdfPageData {
    getTextContent: (options?: {
      normalizeWhitespace?: boolean;
      disableCombineTextItems?: boolean;
    }) => Promise<{ items: Array<{ str?: string; hasEOL?: boolean }> }>;
  }
  interface PdfParseOptions {
    pagerender?: (pageData: PdfPageData) => Promise<string> | string;
    max?: number;
  }
  interface PdfParseResult {
    numpages: number;
    numrender: number;
    info: Record<string, unknown>;
    metadata: unknown;
    text: string;
  }
  export default function pdfParse(
    dataBuffer: Buffer | Uint8Array,
    options?: PdfParseOptions
  ): Promise<PdfParseResult>;
}

declare module "sastrawijs" {
  export class Stemmer {
    stem(word: string): string;
  }
  export class Tokenizer {
    tokenize(text: string): string[];
  }
}
