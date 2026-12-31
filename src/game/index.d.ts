export declare function createGame(
  THREE: any,
  canvas: any,
  opts: {
    api: any
    pixelRatio?: number
    safeTop?: number
    safeRight?: number
    audio?: Record<string, string>
    onFirstFrame?: () => void
    onError?: (e: any) => void
  },
): {
  layout: (w: number, h: number, safe?: { top?: number; right?: number }) => void
  start: () => void
  pause: () => void
  tap: (x: number, y: number) => string
  pointerDown: (x: number, y: number, id?: number) => string
  pointerMove: (x: number, y: number, id?: number) => string
  pointerUp: (x: number, y: number, id?: number) => string
  pointerCancel: (id?: number) => void
  getPerf: () => Record<string, unknown>
  dispose: () => void
}
