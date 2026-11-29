// Pulls the readable text out of lesson files for the AI. Word and PowerPoint (.docx / .pptx) are zip
// archives of XML; legacy binary .doc / .ppt are not supported. PDF text is used by the class chat
// only: the summariser hands the whole PDF to Gemini instead, which also reads scanned pages.
import JSZip from "jszip";

export async function extractPdfText(data: ArrayBuffer): Promise<string> {
  // Loaded on demand: only a chat over a PDF lesson needs the PDF engine.
  const { extractText } = await import("unpdf");
  const { text } = await extractText(new Uint8Array(data), { mergePages: true });
  return text.trim();
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

/** Text of every `<tag>...</tag>` run, with a line break at each paragraph end tag. */
function runs(xml: string, tag: string, paragraph: string): string {
  const text = new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>|</${paragraph}>`, "g");
  let out = "";
  for (const m of xml.matchAll(text)) out += m[1] !== undefined ? decode(m[1]) : "\n";
  return out;
}

export async function extractOfficeText(data: ArrayBuffer, extension: string): Promise<string> {
  const zip = await JSZip.loadAsync(data);
  if (extension === "docx") {
    const xml = await zip.file("word/document.xml")?.async("string");
    return xml ? runs(xml, "w:t", "w:p").replace(/\n{3,}/g, "\n\n").trim() : "";
  }
  if (extension === "pptx") {
    const slides = Object.keys(zip.files)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]));
    const parts: string[] = [];
    for (const [i, name] of slides.entries()) {
      const xml = await zip.file(name)!.async("string");
      parts.push(`Slide ${i + 1}:\n${runs(xml, "a:t", "a:p").trim()}`);
    }
    return parts.join("\n\n").trim();
  }
  return "";
}
