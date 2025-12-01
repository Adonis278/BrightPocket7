declare module "pdf-parse" {
  interface PdfParseResult {
    numpages: number;
    numrender: number;
    info: Record<string, unknown>;
    metadata?: unknown;
    version: string;
    text: string;
  }

  type PdfParseInput = Buffer | Uint8Array | ArrayBuffer | string;

  export default function pdfParse(data: PdfParseInput, options?: Record<string, unknown>): Promise<PdfParseResult>;
}
