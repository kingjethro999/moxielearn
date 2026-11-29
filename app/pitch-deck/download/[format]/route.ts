import { exportDeck, type DeckFormat } from "@/lib/pitch-deck/export";

const contentTypes = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function generateStaticParams(): { format: DeckFormat }[] {
  return [{ format: "pdf" }, { format: "pptx" }];
}

export async function GET(
  _request: Request,
  context: RouteContext<"/pitch-deck/download/[format]">,
) {
  const { format } = await context.params;
  if (format !== "pdf" && format !== "pptx")
    return new Response(null, { status: 404 });
  const bytes = await exportDeck(format);
  return new Response(bytes, {
    headers: {
      "Content-Type": contentTypes[format],
      "Content-Disposition":
        'attachment; filename="Moxie-Learn-Pitch-Deck.' + format + '"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
