import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

let cachedContext: string | null = null;
let contextPromise: Promise<string> | null = null;
let workerConfigured = false;

function normalizePdfText(text: string): string {
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

async function extractPdfText(filePath: string): Promise<string> {
  const buffer = await readFile(filePath);
  const { PDFParse } = await import("pdf-parse");

  if (!workerConfigured) {
    const workerPath = path.join(
      process.cwd(),
      "node_modules",
      "pdf-parse",
      "dist",
      "worker",
      "pdf.worker.mjs",
    );
    PDFParse.setWorker(pathToFileURL(workerPath).href);
    workerConfigured = true;
  }

  const parser = new PDFParse({ data: buffer });

  try {
    const parsed = await parser.getText();
    return normalizePdfText(parsed.text ?? "");
  } finally {
    await parser.destroy();
  }
}

export async function getLinkedinPdfContext(): Promise<string> {
  if (cachedContext) {
    return cachedContext;
  }

  if (!contextPromise) {
    const pdfPath = path.join(process.cwd(), "Linkedin.pdf");
    contextPromise = extractPdfText(pdfPath)
      .then((text) => {
        cachedContext = text;
        return text;
      })
      .catch((error) => {
        contextPromise = null;
        throw error;
      });
  }

  return contextPromise;
}
