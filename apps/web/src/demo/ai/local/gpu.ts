/**
 * Whether this browser can run the local model: WebGPU in a secure context,
 * an adapter, and the limits WebLLM checks before it loads a model
 * (`detectGPUDevice` in the vendored bundle).
 */

export type GpuUnsupportedReason =
  | 'insecure-context'
  | 'no-webgpu'
  | 'no-adapter'
  | 'limits';

export type GpuInfo = {
  vendor: string;
  architecture: string;
  description: string;
  /** `shader-f16`: the q4f16 variants need it, the q4f32 ones do not. */
  f16: boolean;
  /** A software adapter (SwiftShader): works, but far too slow for a demo. */
  fallback: boolean;
  maxBufferSize: number;
  maxStorageBufferBindingSize: number;
};

export type GpuSupport =
  | { supported: true; gpu: GpuInfo }
  | { supported: false; reason: GpuUnsupportedReason; detail?: string };

const MIB = 1024 * 1024;

/** WebLLM's minimums. */
export const REQUIRED_GPU_LIMITS = {
  maxBufferSize: 256 * MIB,
  maxStorageBufferBindingSize: 128 * MIB,
  maxComputeWorkgroupStorageSize: 32_768,
  maxStorageBuffersPerShaderStage: 10,
} as const;

type AdapterLike = {
  features: { has(feature: string): boolean };
  limits: Record<string, number>;
  info?: { vendor?: string; architecture?: string; description?: string };
  isFallbackAdapter?: boolean;
};

type GpuLike = {
  requestAdapter(options?: {
    powerPreference?: 'high-performance' | 'low-power';
  }): Promise<AdapterLike | null>;
};

export type GpuEnvironment = {
  isSecureContext: boolean;
  gpu: GpuLike | undefined;
  /** Waits before each adapter request (tests pass zeros). */
  retryDelaysMs?: readonly number[];
};

const ADAPTER_RETRY_DELAYS_MS = [0, 750, 2000];

function browserEnvironment(): GpuEnvironment {
  const nav =
    typeof navigator === 'undefined'
      ? undefined
      : (navigator as Navigator & { gpu?: GpuLike });
  return {
    isSecureContext:
      typeof isSecureContext === 'undefined' ? false : isSecureContext,
    gpu: nav?.gpu,
  };
}

export async function detectGpu(
  environment: GpuEnvironment = browserEnvironment()
): Promise<GpuSupport> {
  if (!environment.isSecureContext)
    return { supported: false, reason: 'insecure-context' };
  if (!environment.gpu) return { supported: false, reason: 'no-webgpu' };

  let adapter: AdapterLike | null = null;
  // The GPU process may still be starting while the page loads: a first
  // request can answer null, a later one an adapter.
  for (const wait of environment.retryDelaysMs ?? ADAPTER_RETRY_DELAYS_MS) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      adapter = await environment.gpu.requestAdapter({
        powerPreference: 'high-performance',
      });
    } catch (error) {
      return { supported: false, reason: 'no-adapter', detail: String(error) };
    }
    if (adapter) break;
  }
  if (!adapter) return { supported: false, reason: 'no-adapter' };
  const limits = adapter.limits;

  const short = Object.entries(REQUIRED_GPU_LIMITS).filter(
    ([name, minimum]) => (limits[name] ?? 0) < minimum
  );
  if (short.length) {
    return {
      supported: false,
      reason: 'limits',
      detail: short.map(([name]) => name).join(', '),
    };
  }

  const info = adapter.info ?? {};
  return {
    supported: true,
    gpu: {
      vendor: info.vendor ?? '',
      architecture: info.architecture ?? '',
      description: info.description ?? '',
      f16: adapter.features.has('shader-f16'),
      fallback:
        Boolean(adapter.isFallbackAdapter) ||
        /swiftshader/i.test(`${info.architecture} ${info.description}`),
      maxBufferSize: adapter.limits.maxBufferSize ?? 0,
      maxStorageBufferBindingSize:
        adapter.limits.maxStorageBufferBindingSize ?? 0,
    },
  };
}

/** A short label: `NVIDIA · ampere`, `Apple · metal-3`, `google · swiftshader`. */
export function gpuLabel(gpu: GpuInfo): string {
  return (
    [gpu.description, gpu.vendor, gpu.architecture]
      .filter(Boolean)
      .slice(0, 2)
      .join(' · ') || 'WebGPU'
  );
}
