import { slides, type Art, type PitchSlide } from "./slides";

// Presentation points. A 960 × 540 page is 13⅓ × 7½ inches in PowerPoint.
export const page = { width: 960, height: 540 };
export const colors = {
  paper: "#FFFFFF",
  ink: "#0F172A",
  secondary: "#475569",
  rule: "#D7E0EC",
  blue: "#1D4ED8",
  tint: "#EFF6FF",
  pale: "#BBD0FA",
  night: "#142544",
};
export const type = {
  cover: { serif: true, size: 74, leading: 70 },
  title: { serif: true, size: 57, leading: 55 },
  stat: { serif: true, size: 52, leading: 54 },
  heading: { serif: true, size: 29, leading: 32 },
  body: { serif: false, size: 17, leading: 25 },
  detail: { serif: false, size: 15, leading: 21 },
  brand: { serif: false, size: 19, leading: 21 },
  label: { serif: false, size: 13, leading: 17 },
} as const;
type Style = keyof typeof type;
type Box = { x: number; y: number; w: number; h: number };
export type Element =
  | {
      kind: "text";
      value: string;
      x: number;
      baseline: number;
      w: number;
      style: Style;
      color: string;
      link?: string;
    }
  | ({ kind: "rect"; color: string } & Box)
  | ({ kind: "image"; art: Art } & Box);

export function layout(slide: PitchSlide, index: number): Element[] {
  const { panel } = slide;
  const elements: Element[] = [];
  const ink = slide.dark ? colors.paper : colors.ink;
  const secondary = slide.dark ? "#D1DDF1" : colors.secondary;
  const accent = slide.dark ? colors.pale : colors.blue;
  const rule = slide.dark ? "#40516F" : colors.rule;
  const plate = panel.kind === "plate";
  function text(
    value: string,
    x: number,
    baseline: number,
    w: number,
    style: Style,
    color = ink,
    link?: string,
  ) {
    elements.push({ kind: "text", value, x, baseline, w, style, color, link });
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    elements.push({ kind: "rect", x, y, w, h, color });
  }
  function image(art: Art, x: number, y: number, w: number, h: number) {
    elements.push({ kind: "image", art, x, y, w, h });
  }

  rect(0, 0, page.width, page.height, slide.dark ? colors.night : colors.paper);
  if (plate) {
    image(panel.art, 578, 0, 382, 540);
    rect(600, 467, 306, 54, colors.paper);
    text(panel.species, 612, 489, 281, "detail");
    text(
      slide.source.label,
      612,
      508,
      286,
      "label",
      colors.secondary,
      slide.source.url,
    );
    image("mark", 48, 36, 32, 32);
    text("Moxie Learn", 91, 59, 180, "brand");
  } else {
    text(slide.section, 48, 55, 407, "detail", accent);
  }

  text(
    slide.title,
    48,
    plate ? 206 : 163,
    plate ? 519 : 443,
    plate ? "cover" : "title",
  );
  text(slide.body, 49, plate ? 337 : 278, plate ? 508 : 439, "body", secondary);
  if (slide.action)
    text(slide.action.label, 49, 464, 457, "detail", accent, slide.action.url);

  switch (panel.kind) {
    case "entries": {
      const top = panel.entries.length === 2 ? 165 : 121;
      for (const [i, entry] of panel.entries.entries()) {
        const y = top + i * (panel.entries.length === 2 ? 127 : 118);
        rect(525, y - 34, 382, 1, rule);
        text(entry.heading, 525, y, 385, "heading");
        text(entry.text, 525, y + 29, 392, "detail", secondary);
      }
      break;
    }
    case "chart": {
      rect(509, 91, 411, 333, colors.tint);
      text(panel.heading, 532, 130, 366, "detail");
      text(panel.unit, 532, 153, 366, "label", secondary);
      const barX = 583,
        barWidth = 245;
      panel.points.forEach((point, i) => {
        const y = 201 + i * 52;
        text(String(point.year), 532, y + 4, 44, "label");
        rect(barX, y - 7, barWidth, 9, "#D3E1F7");
        rect(barX, y - 7, (barWidth * point.value) / 100, 9, colors.blue);
        text(point.value.toFixed(1) + "%", 843, y + 4, 62, "label");
      });
      text("0%", barX, 395, 40, "label", secondary);
      text("100%", barX + barWidth - 32, 395, 48, "label", secondary);
      break;
    }
    case "product":
      rect(515, 25, 384, 413, colors.rule);
      image(panel.art, 516, 26, 382, 411);
      text(panel.caption, 516, 458, 400, "label", secondary);
      break;
    case "figures":
      rect(518, 73, 396, 367, colors.tint);
      panel.figures.forEach((figure, i) => {
        const y = 141 + i * 100;
        text(figure.value, 548, y, 341, "stat");
        text(figure.label, 549, y + 24, 335, "detail", secondary);
        if (i < panel.figures.length - 1)
          rect(549, y + 40, 329, 1, colors.rule);
      });
      text(panel.date, 549, 415, 333, "label", secondary);
      break;
  }

  rect(48, 477, plate ? 475 : 864, 1, rule);
  if (plate)
    text(
      "An academic workspace",
      49,
      509,
      374,
      "label",
      secondary,
    );
  else
    text(slide.source.label, 49, 509, 538, "label", accent, slide.source.url);
  const folio =
    String(index + 1).padStart(2, "0") +
    " / " +
    String(slides.length).padStart(2, "0");
  text(folio, plate ? 470 : 857, 509, 59, "label", secondary);
  return elements;
}
