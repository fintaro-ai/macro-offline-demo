/**
 * Drawing the 3D figure is most of a frame's work. While an act is passed
 * without being filmed nothing is drawn; `on` then draws the picture that
 * was held back last.
 */
export type FigureCanvas = { show: (on: boolean) => void };

type HeldBack = { gl: WebGLRenderingContext; values: [number, number, number] };

export function watchFigureCanvas(
  host: Window & typeof globalThis
): FigureCanvas {
  const { prototype } = host.WebGLRenderingContext;
  const { drawArrays } = prototype;
  let shown = true;
  let heldBack: HeldBack | undefined;

  prototype.drawArrays = function (...values) {
    if (shown) Reflect.apply(drawArrays, this, values);
    else heldBack = { gl: this, values };
  };

  return {
    show: (on) => {
      shown = on;
      if (!on || !heldBack) return;
      Reflect.apply(drawArrays, heldBack.gl, heldBack.values);
      heldBack = undefined;
    },
  };
}
