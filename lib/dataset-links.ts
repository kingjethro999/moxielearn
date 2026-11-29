/** A dataset page is a reference. The provider API is the only metadata origin. */
export function datasetLink(input: string) {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return null;
  const kaggle = ["kaggle.com", "www.kaggle.com"].includes(url.hostname);
  const hub = ["huggingface.co", "hf.co"].includes(url.hostname);
  if (!kaggle && !hub) return null;
  const [route, owner, slug, ...rest] = url.pathname.split("/").filter(Boolean);
  if (route !== "datasets" || !owner || (kaggle && !slug)) return null;
  const valid = (part: string) => /^[a-z0-9][a-z0-9_.-]{0,95}$/i.test(part);
  if (!valid(owner) || (slug && !valid(slug))) return null;
  if (
    rest.length &&
    !(
      kaggle
        ? ["versions", "data", "code", "discussion"]
        : ["viewer", "tree", "blob", "resolve", "discussions"]
    ).includes(rest[0])
  )
    return null;
  const ref = slug ? owner + "/" + slug : owner;
  return kaggle
    ? {
        provider: "Kaggle",
        ref,
        url: "https://www.kaggle.com/datasets/" + ref,
        api: "https://api.kaggle.com/v1/datasets/view/" + ref,
      }
    : {
        provider: "Hugging Face",
        ref,
        url: "https://huggingface.co/datasets/" + ref,
        api: "https://huggingface.co/api/datasets/" + ref,
      };
}

export async function readDatasetLink(
  link: NonNullable<ReturnType<typeof datasetLink>>,
) {
  const reference = {
    title: link.ref,
    content:
      "Dataset link only. Open the publisher page or upload a CSV to inspect observations.",
    metadata: { access: "link", externalRef: link.ref },
  };
  try {
    const response = await fetch(link.api, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return reference;
    const info = await response.json();
    const name = link.provider === "Kaggle" ? info.title : info.id;
    if (typeof name !== "string" || !name.trim()) return reference;
    const description =
      typeof info.description === "string"
        ? info.description.trim().slice(0, 6500)
        : "";
    const license = info.licenseName || info.cardData?.license;
    return {
      title: name.slice(0, 300),
      content: [
        "Publisher metadata for " +
          name +
          ". Observations are available from the publisher.",
        typeof license === "string" && "License: " + license,
        description,
      ]
        .filter(Boolean)
        .join("\n\n"),
      metadata: { access: "metadata", externalRef: link.ref },
    };
  } catch {
    return reference;
  }
}
