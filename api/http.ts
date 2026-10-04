/** The few HTTP primitives every route needs. Separate from `index.ts` so `auth.ts` can use
 *  them without the two importing each other. */

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  /** Extra fields for the client, sent beside `error` and `message` (an id to go to, say). */
  readonly data?: Record<string, unknown>;

  constructor(status: number, code: string, message?: string, data?: Record<string, unknown>) {
    super(message ?? code);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

/** 204, for answers that must carry nothing — including whether anything happened. */
export function noContent(headers: Record<string, string> = {}): Response {
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store', ...headers } });
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'bad_json', 'Request body is not valid JSON');
  }
}
