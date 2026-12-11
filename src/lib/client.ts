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

export async function uploadBook(
  title: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<void> {
  const data = new FormData();
  data.set("title", title);
  data.set("file", file);
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/books");
    request.withCredentials = true;
    request.upload.onprogress = (event) => {
      if (!event.lengthComputable || !onProgress) return;
      onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    request.onerror = () => reject(new Error("The upload was interrupted. Check the connection and try again."));
    request.ontimeout = () => reject(new Error("The upload took too long. Try again."));
    request.onload = () => {
      let message = "";
      try {
        const payload = JSON.parse(request.responseText) as { error?: string };
        message = payload.error || "";
      } catch {
        message = "";
      }
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(100);
        resolve();
        return;
      }
      if (request.status === 413) {
        reject(new Error(message || "A PDF must be 350 MB or smaller."));
        return;
      }
      reject(new Error(message || "The book could not be uploaded."));
    };
    request.send(data);
  });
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
