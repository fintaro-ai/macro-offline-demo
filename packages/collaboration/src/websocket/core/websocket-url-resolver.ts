export type UrlResolver = string | (() => string | Promise<string>);

/**
 * Thrown by a resolver whose caller was definitively refused. The websocket
 * then waits to be asked again instead of retrying on its own.
 */
export class UrlRefusedError extends Error {
  public constructor(message = 'Connection refused') {
    super(message);
    this.name = 'UrlRefusedError';
  }
}

function isThunk(
  url: UrlResolver
): url is (() => string) | (() => Promise<string>) {
  return typeof url === 'function';
}

export function isString(url: UrlResolver): url is string {
  return typeof url === 'string';
}

export async function resolveUrl(url: UrlResolver): Promise<string> {
  if (isThunk(url)) {
    return await url();
  }
  return url as string;
}
