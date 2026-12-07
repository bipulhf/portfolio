// The studio theme pulls in the journey page and, once the visitor interacts,
// the three.js engine. Warming both on hover/focus means switching is instant.
let started = false;

export function prefetchStudioScene() {
  if (started) return;
  started = true;
  void Promise.all([
    import("./studio/journey-home"),
    import("./studio/journey-engine"),
  ]).catch(() => {
    started = false;
  });
}
