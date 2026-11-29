export function onRouterTransitionStart(url: string) {
  const next = new URL(url, location.href);
  if (next.pathname !== location.pathname || next.search !== location.search) {
    document.documentElement.dataset.navigating = "true";
  } else delete document.documentElement.dataset.navigating;
}
