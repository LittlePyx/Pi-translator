/**
 * IDE-style multi-step reading location history stack (inspired by Sioyek / VS Code)
 * enabling Alt+Left / Alt+Right navigation across cross-references, TOC jumps, and pages.
 */

export interface ReadingLocation {
  pageNumber: number;
  ratio: number;
}

export interface ReadingHistoryStack {
  recordJump(origin: ReadingLocation, destination: ReadingLocation): void;
  back(current: ReadingLocation): ReadingLocation | undefined;
  forward(current: ReadingLocation): ReadingLocation | undefined;
  canBack(): boolean;
  canForward(): boolean;
  clear(): void;
}

function sameLocation(a: ReadingLocation, b: ReadingLocation): boolean {
  return a.pageNumber === b.pageNumber && Math.abs(a.ratio - b.ratio) < 0.06;
}

export function createReadingHistoryStack(maxEntries = 30): ReadingHistoryStack {
  let backStack: ReadingLocation[] = [];
  let forwardStack: ReadingLocation[] = [];

  const pushBack = (loc: ReadingLocation) => {
    const top = backStack[backStack.length - 1];
    if (top && sameLocation(top, loc)) return;
    backStack.push({ pageNumber: loc.pageNumber, ratio: loc.ratio });
    if (backStack.length > maxEntries) {
      backStack = backStack.slice(backStack.length - maxEntries);
    }
  };

  return {
    recordJump(origin, destination) {
      if (sameLocation(origin, destination)) return;
      pushBack(origin);
      forwardStack = [];
    },
    back(current) {
      const target = backStack.pop();
      if (!target) return undefined;
      const topForward = forwardStack[forwardStack.length - 1];
      if (!topForward || !sameLocation(topForward, current)) {
        forwardStack.push({ pageNumber: current.pageNumber, ratio: current.ratio });
      }
      return target;
    },
    forward(current) {
      const target = forwardStack.pop();
      if (!target) return undefined;
      pushBack(current);
      return target;
    },
    canBack: () => backStack.length > 0,
    canForward: () => forwardStack.length > 0,
    clear() {
      backStack = [];
      forwardStack = [];
    },
  };
}
