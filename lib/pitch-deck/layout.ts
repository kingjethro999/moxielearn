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
  introduction: { serif: true, size: 49, leading: 51 },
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
  if (panel.kind === "demo" || panel.kind === "product") {
    image("mark", 48, 36, 32, 32);
    text(
      panel.kind === "demo" ? "Moxie Learn" : "Education track",
      91,
      59,
      225,
      "brand",
    );
  } else {
    text(slide.section, 48, 55, 407, "detail", accent);
  }
  if (panel.kind === "product") {
    text(slide.title, 48, 142, 455, "introduction");
    text(slide.body, 49, 360, 445, "body", secondary);
  } else if (panel.kind === "demo") {
    text(slide.title, 48, 174, 472, "cover");
    text(slide.body, 49, 306, 466, "body", secondary);
  } else {
    text(slide.title, 48, 154, 451, "title");
    text(slide.body, 49, 260, 442, "body", secondary);
  }
  if (slide.action)
    text(slide.action.label, 49, 455, 457, "detail", accent, slide.action.url);

  switch (panel.kind) {
    case "demo":
      rect(526, 54, 387, 383, colors.tint);
      image(panel.art, 585, 87, 270, 270);
      text(panel.caption, 569, 399, 330, "detail");
      break;
    case "entries": {
      for (const [i, entry] of panel.entries.entries()) {
        const y = 118 + i * 121;
        rect(525, y - 34, 382, 1, rule);
        text(entry.heading, 525, y, 385, "heading");
        text(entry.text, 525, y + 29, 392, "detail", secondary);
      }
      break;
    }
    case "chart": {
      rect(512, 88, 401, 337, colors.tint);
      text(panel.heading, 536, 131, 353, "heading");
      text(panel.unit, 537, 160, 353, "detail", secondary);
      const barX = 538,
        barWidth = 319;
      panel.points.forEach((point, i) => {
        const y = 218 + i * 83;
        text(point.country, barX, y, 190, "detail");
        text(point.percent.toFixed(2) + "%", 821, y, 67, "detail");
        rect(barX, y + 11, barWidth, 13, "#D3E1F7");
        rect(
          barX,
          y + 11,
          (barWidth * point.percent) / panel.axisEnd,
          13,
          colors.blue,
        );
      });
      rect(barX, 359, barWidth, 1, rule);
      for (let tick = 0; tick <= panel.axisEnd; tick += 10) {
        const x = barX + (barWidth * tick) / panel.axisEnd;
        rect(x, 359, 1, 6, colors.secondary);
        text(
          tick + "%",
          x - (tick === 0 ? 0 : 10),
          385,
          40,
          "label",
          secondary,
        );
      }
      break;
    }
    case "product":
      rect(515, 0, 445, 472, colors.tint);
      rect(545, 23, 384, 413, colors.rule);
      image(panel.art, 546, 24, 382, 411);
      text(panel.caption, 545, 456, 390, "label", secondary);
      break;
    case "team": {
      const gap = 24;
      const blocks = panel.members.map(
        (m) => 53 + m.bio.split("\n").length * 17 + 6,
      );
      const zoneTop = 84;
      const zoneBottom = 465;
      const total =
        blocks.reduce((a, b) => a + b, 0) + gap * (blocks.length - 1);
      let y =
        zoneTop + Math.max(0, (zoneBottom - zoneTop - total) / 2);
      for (const [i, member] of panel.members.entries()) {
        image(member.art, 525, y, 54, 54);
        text(member.name, 596, y + 17, 314, "body");
        text(member.role, 596, y + 35, 314, "label", accent);
        text(member.bio, 596, y + 53, 316, "label", secondary);
        y += blocks[i] + gap;
      }
      break;
    }
    case "figures": {
      const rowHeight = panel.date ? 98 : 172;
      rect(518, 73, 396, 368, colors.tint);
      panel.figures.forEach((figure, i) => {
        const y = 137 + i * rowHeight;
        text(figure.value, 548, y, 341, "stat");
        text(figure.label, 549, y + 24, 335, "detail", secondary);
        if (figure.source) {
          const baseline =
            y + 28 + figure.label.split("\n").length * type.detail.leading;
          text(
            figure.source.label,
            549,
            baseline,
            335,
            "label",
            accent,
            figure.source.url,
          );
        }
        if (i < panel.figures.length - 1)
          rect(549, y + rowHeight - 58, 329, 1, colors.rule);
      });
      if (panel.date) text(panel.date, 549, 413, 347, "label", secondary);
      break;
    }
  }

  rect(48, 477, 864, 1, rule);
  text(slide.source.label, 49, 509, 605, "label", accent, slide.source.url);
  const folio =
    String(index + 1).padStart(2, "0") +
    " / " +
    String(slides.length).padStart(2, "0");
  text(folio, 857, 509, 59, "label", secondary);
  return elements;
}
