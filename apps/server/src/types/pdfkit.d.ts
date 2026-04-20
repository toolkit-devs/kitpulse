declare module "pdfkit" {
  import { Readable } from "stream";
  class PDFDocument extends Readable {
    constructor(options?: Record<string, unknown>);
    pipe<T extends NodeJS.WritableStream>(destination: T): T;
    end(): void;
    moveDown(n?: number): PDFDocument;
    fontSize(size: number): PDFDocument;
    font(name: string): PDFDocument;
    text(text: string, options?: Record<string, unknown>): PDFDocument;
    fillColor(color: string): PDFDocument;
  }
  export default PDFDocument;
}
