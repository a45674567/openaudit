// Optional Apple-only path. Never send a path, URL or native command from a document.
export const appleDesktop =
  typeof window !== "undefined" &&
  "__TAURI_INTERNALS__" in window &&
  /Macintosh/.test(navigator.userAgent);
async function accelerate(data: string, page: number) {
  if (!appleDesktop) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<string>("mac_evidence", { data, page });
  } catch {
    return;
  }
}
export async function nativeThumbnail(data: string, page: number) {
  const png = await accelerate(data, page);
  if (!png) return;
  try {
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    return image;
  } catch {
    return;
  }
}
export async function vision(canvas: HTMLCanvasElement) {
  if (!appleDesktop || localStorage.getItem("oaVision") !== "on") return;
  const result = await accelerate(canvas.toDataURL().split(",")[1], 0);
  if (!result) return;
  try {
    const { text, confidence } = JSON.parse(result);
    if (
      typeof text === "string" &&
      text.trim() &&
      Number.isFinite(confidence) &&
      confidence >= 0 &&
      confidence <= 100
    )
      return { text, confidence };
  } catch {
    return;
  }
}
