import { RequestError } from "./http";

export async function readLimitedMultipartForm(request: Request, maxBytes: number) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maxBytes) throw new RequestError(413, "Ukuran unggahan terlalu besar.");
  if (!request.body || !request.headers.get("content-type")?.startsWith("multipart/form-data;")) {
    throw new RequestError(422, "Data formulir tidak valid.");
  }
  const reader = request.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      throw new RequestError(413, "Ukuran unggahan terlalu besar.");
    }
    parts.push(new Uint8Array(value));
  }
  const form = await new Response(new Blob(parts), { headers: request.headers }).formData().catch(() => null);
  if (!form) throw new RequestError(422, "Data formulir tidak valid.");
  return form;
}
