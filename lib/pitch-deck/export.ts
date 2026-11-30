import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import PDFDocument from "pdfkit";
import PptxGenJS from "pptxgenjs";
import sharp from "sharp";
import { artwork, deckTitle, slides, type Art } from "./slides";
import { layout, page, type as typography, type Element } from "./layout";

export type DeckFormat = "pdf" | "pptx";
type Picture = Extract<Element, { kind: "image" }>;
const scenes = slides.map(layout);
const readArtwork = {
  demoCode: () =>
    readFile(path.join(process.cwd(), "docs/school-access-qr.png")),
  explorer: () =>
    readFile(path.join(process.cwd(), "docs/education-explorer.webp")),
  mark: () => readFile(path.join(process.cwd(), "public/icon.png")),
  teamJethro: () =>
    readFile(path.join(process.cwd(), "public/team/kingjethrojerry.jpg")),
  teamHaku: () =>
    readFile(path.join(process.cwd(), "public/team/hakuclement.jpeg")),
};

async function preparePictures() {
  const pictures = new Map<Art, Buffer>();
  const elements = scenes
    .flat()
    .filter((element): element is Picture => element.kind === "image");
  for (const { art, w, h } of elements) {
    if (pictures.has(art)) continue;
    // Export formats embed PNG/JPEG. Crop the original to the same frame as the web slide.
    const original = await readArtwork[art]();
    const resized = sharp(original).resize(
      Math.round(w * 2),
      Math.round(h * 2),
      { fit: "cover" },
    );
    pictures.set(
      art,
      await (
        art === "explorer" || art.startsWith("team")
          ? resized.jpeg({ quality: 94 })
          : resized.png()
      ).toBuffer(),
    );
  }
  return pictures;
}

async function makePdf(pictures: Map<Art, Buffer>) {
  const doc = new PDFDocument({
    size: [page.width, page.height],
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: deckTitle,
      Author: "Moxie Learn",
      Subject: "Education research workspace pitch deck",
    },
  });
  // Static TrueType instances of the OFL fonts in public/fonts support PDF font subsetting.
  doc.registerFont(
    "display",
    await readFile(
      path.join(process.cwd(), "lib/pitch-deck/fonts/instrument.ttf"),
    ),
  );
  doc.registerFont(
    "body",
    await readFile(path.join(process.cwd(), "lib/pitch-deck/fonts/geist.ttf")),
  );
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const elements of scenes) {
    doc.addPage();
    for (const item of elements) {
      if (item.kind === "rect") {
        doc.rect(item.x, item.y, item.w, item.h).fill(item.color);
      } else if (item.kind === "image") {
        doc.image(pictures.get(item.art)!, item.x, item.y, {
          width: item.w,
          height: item.h,
        });
      } else {
        const style = typography[item.style];
        doc
          .font(style.serif ? "display" : "body")
          .fontSize(style.size)
          .fillColor(item.color);
        item.value.split("\n").forEach((line, i) => {
          if (line)
            doc.text(line, item.x, item.baseline + i * style.leading, {
              baseline: "alphabetic",
              lineBreak: false,
              link: item.link,
            });
        });
      }
    }
  }
  doc.end();
  return finished;
}

async function makePowerPoint(pictures: Map<Art, Buffer>) {
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.author = "Moxie Learn";
  deck.title = deckTitle;
  deck.subject = "Education research workspace pitch deck";
  deck.theme = { headFontFace: "Georgia", bodyFontFace: "Arial" };
  for (const [index, elements] of scenes.entries()) {
    const slide = deck.addSlide();
    slide.addNotes(slides[index].note);
    for (const item of elements) {
      const x = item.x / 72,
        w = item.w / 72;
      if (item.kind === "text") {
        const style = typography[item.style];
        // Office's wider Georgia face needs slightly more room than Instrument Serif.
        const size = style.serif ? style.size * 0.83 : style.size;
        slide.addText(item.value, {
          x,
          w,
          y: (item.baseline - size * 0.99) / 72,
          h:
            (style.leading * (item.value.split("\n").length - 1) + size * 1.3) /
            72,
          fontFace: style.serif ? "Georgia" : "Arial",
          fontSize: size,
          color: item.color.slice(1),
          lineSpacing: style.leading,
          margin: 0,
          valign: "top",
          paraSpaceAfter: 0,
          paraSpaceBefore: 0,
          wrap: false,
          ...(item.link && { hyperlink: { url: item.link } }),
        });
      } else if (item.kind === "image") {
        const mime = item.art === "explorer" ? "image/jpeg" : "image/png";
        slide.addImage({
          x,
          w,
          y: item.y / 72,
          h: item.h / 72,
          altText: artwork[item.art],
          data:
            "data:" +
            mime +
            ";base64," +
            pictures.get(item.art)!.toString("base64"),
        });
      } else {
        const color = item.color.slice(1);
        slide.addShape(deck.ShapeType.rect, {
          x,
          w,
          y: item.y / 72,
          h: item.h / 72,
          fill: { color },
          line: { type: "none" },
        });
      }
    }
  }
  const bytes = await deck.write({
    outputType: "arraybuffer",
    compression: true,
  });
  return new Uint8Array(bytes as ArrayBuffer);
}

export async function exportDeck(format: DeckFormat) {
  "use cache";
  cacheLife("max");
  const pictures = await preparePictures();
  const bytes =
    format === "pdf" ? await makePdf(pictures) : await makePowerPoint(pictures);
  return Uint8Array.from(bytes).buffer;
}
