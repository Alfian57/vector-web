import { ZodError } from "zod";
import { dependencyFailure } from "./dependencies";

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

export function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function checkExpectedAccount(request: Request, accountId?: string) {
  const expected = request.headers.get("x-vektor-account");
  if (!expected) return;
  if (!accountId) throw new RequestError(401, "Sesi telah berakhir. Masuk kembali untuk melanjutkan.");
  if (expected !== accountId) throw new RequestError(403, "Akun aktif sudah berubah. Buka kembali halaman.");
}

export async function readBoundedBody(body: ReadableStream<Uint8Array>, limit: number, message: string) {
  const reader = body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      await reader.cancel();
      throw new RequestError(413, message);
    }
    parts.push(new Uint8Array(value));
  }
  return new Blob(parts);
}

export function unavailable(error?: unknown) {
  console.error("VEKTOR request failed", dependencyFailure(error) ?? "service_unavailable");
  return json({ message: "Layanan sedang tidak tersedia. Coba lagi nanti." }, 503);
}

export async function handle(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof RequestError) return json({ message: error.message, code: error.code }, error.status);
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return json({ message: "Data tidak valid. Periksa kembali isian Anda." }, 422);
    }
    return unavailable(error);
  }
}

export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = new URL(process.env.BETTER_AUTH_URL ?? request.url).origin;
  if (origin !== expected) throw new RequestError(403, "Asal permintaan tidak diizinkan.");
}
