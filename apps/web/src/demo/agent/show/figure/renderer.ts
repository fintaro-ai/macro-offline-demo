/**
 * Draws the figure on a canvas with WebGL. `createFigureRenderer` gives an
 * error where the browser has no WebGL (or loses it): the figure then shows
 * the persona's round picture instead (`../ui/figure.tsx`).
 */
import { err, ok, type Result } from 'neverthrow';
import type { Arrival } from '../core/arrival';
import type { FigurePose } from '../core/figure-pose';
import type { ChestMark } from './chest-mark';
import { FIGURE_FRAGMENT, FIGURE_VERTEX } from './shader';

export type FigureRendererError = {
  kind: 'no-webgl' | 'shader';
  detail: string;
};

export type FigureRenderer = {
  /** Draws one frame at the canvas' own size. */
  draw: (pose: FigurePose, arrival: Arrival, time: number) => void;
  /** Puts the brand's mark on the figure's chest. */
  wear: (mark: ChestMark) => void;
  dispose: () => void;
};

/** One triangle that covers the whole canvas. */
const CORNERS = new Float32Array([-1, -1, 3, -1, -1, 3]);

function compile(
  gl: WebGLRenderingContext,
  kind: number,
  source: string
): Result<WebGLShader, FigureRendererError> {
  const shader = gl.createShader(kind);
  if (!shader) return err({ kind: 'shader', detail: 'no shader' });
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return ok(shader);
  return err({
    kind: 'shader',
    detail: gl.getShaderInfoLog(shader) ?? 'the shader did not compile',
  });
}

function link(
  gl: WebGLRenderingContext
): Result<WebGLProgram, FigureRendererError> {
  return compile(gl, gl.VERTEX_SHADER, FIGURE_VERTEX).andThen((vertex) =>
    compile(gl, gl.FRAGMENT_SHADER, FIGURE_FRAGMENT).andThen((fragment) => {
      const program = gl.createProgram();
      if (!program) {
        return err<WebGLProgram, FigureRendererError>({
          kind: 'shader',
          detail: 'no program',
        });
      }
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (gl.getProgramParameter(program, gl.LINK_STATUS)) return ok(program);
      return err<WebGLProgram, FigureRendererError>({
        kind: 'shader',
        detail: gl.getProgramInfoLog(program) ?? 'the program did not link',
      });
    })
  );
}

export function createFigureRenderer(
  canvas: HTMLCanvasElement
): Result<FigureRenderer, FigureRendererError> {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    // A recording reads the canvas after the frame was drawn.
    preserveDrawingBuffer: true,
  });
  if (!gl) return err({ kind: 'no-webgl', detail: 'the browser has no WebGL' });

  return link(gl).map((program) => {
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, CORNERS, gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'aCorner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    const places = new Map<string, WebGLUniformLocation | null>();
    const place = (name: string) => {
      const known = places.get(name);
      if (known !== undefined) return known;
      const found = gl.getUniformLocation(program, name);
      places.set(name, found);
      return found;
    };
    const one = (name: string, value: number) =>
      gl.uniform1f(place(name), value);
    const three = (
      name: string,
      [x, y, z]: readonly [number, number, number]
    ) => gl.uniform3f(place(name), x, y, z);

    let markSize = { width: 0, height: 0 };
    const wear = ({ picture, size }: ChestMark) => {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        picture
      );
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      markSize = size;
    };

    return {
      wear,
      draw: (pose, arrival, time) => {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(place('uRes'), canvas.width, canvas.height);
        gl.uniform2f(place('uGaze'), pose.gazeX, pose.gazeY);
        three('uHandL', pose.left);
        three('uHandR', pose.right);
        three('uFinger', pose.finger);
        one('uTime', time);
        one('uBlink', pose.blink);
        one('uMouth', pose.mouth);
        one('uSmile', pose.smile);
        one('uYaw', pose.yaw);
        one('uPitch', pose.pitch);
        one('uRoll', pose.roll);
        one('uBody', pose.body);
        one('uPointL', pose.pointLeft);
        one('uPointR', pose.pointRight);
        one('uGlow', pose.glow);
        one('uKick', pose.kick);
        one('uLean', pose.lean);
        gl.uniform2f(place('uMarkSize'), markSize.width, markSize.height);
        one('uSpin', arrival.spin);
        one('uWake', arrival.wake);
        one('uMarkLit', arrival.lit);
        one('uShine', arrival.shine);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose: () => {
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      },
    };
  });
}
