/**
 * Hermes gaps hit by three r18x / @react-three/fiber on React Native.
 * Must be imported before anything that loads three.
 */
const g = globalThis as any;

// three uses FinalizationRegistry only to drop internal caches when objects are
// garbage collected. A no-op keeps rendering correct; we dispose explicitly.
if (typeof g.FinalizationRegistry === "undefined") {
  g.FinalizationRegistry = class {
    register() {}
    unregister() { return false; }
  };
}

// React's dev-mode profiling (bundled inside the fiber reconciler) calls these.
if (g.performance) {
  for (const fn of ["mark", "measure", "clearMarks", "clearMeasures"]) {
    if (typeof g.performance[fn] !== "function") g.performance[fn] = () => undefined;
  }
}
