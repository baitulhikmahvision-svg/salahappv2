export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data;
}

export async function uploadBook(title: string, file: File): Promise<void> {
  const data = new FormData();
  data.set("title", title);
  data.set("file", file);
  const response = await fetch("/api/books", { method: "POST", body: data, credentials: "same-origin" });
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(payload.error || "The book could not be uploaded.");
}

export async function removeBook(id: string): Promise<void> {
  const response = await fetch("/api/books", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id }),
    credentials: "same-origin",
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(payload.error || "The book could not be removed.");
}
