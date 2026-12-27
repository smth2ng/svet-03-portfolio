export class RequestBodyError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export async function readJsonBody(req: Request, limit = 2048): Promise<unknown> {
  const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") throw new RequestBodyError(415, "Ожидается JSON.");
  const length = req.headers.get("content-length");
  if (length && Number(length) > limit) throw new RequestBodyError(413, "Слишком большой запрос.");
  if (!req.body) throw new RequestBodyError(400, "Пустой запрос.");
  const reader = req.body.getReader();
  let total = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new RequestBodyError(413, "Слишком большой запрос.");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof RequestBodyError) throw error;
    throw new RequestBodyError(400, "Некорректный JSON.");
  } finally { reader.releaseLock(); }
}
