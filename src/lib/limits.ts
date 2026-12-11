export const MAX_PDF_BYTES = 350 * 1024 * 1024;
export const MAX_PDF_LABEL = "350 MB";
export const MAX_PDF_REQUEST_BYTES = MAX_PDF_BYTES + 1024 * 1024;

export function formatBookSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
