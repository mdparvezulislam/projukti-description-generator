/** Create a small JPEG thumbnail data URL for library cards (keeps the JSON store lean). */
export async function makeThumbnail(sourceDataUrl: string, size = 420): Promise<string | undefined> {
  if (!sourceDataUrl) return undefined;
  try {
    const image = await loadImage(sourceDataUrl);
    const scale = Math.min(1, size / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.74);
    if (dataUrl.length > 600_000) {
      const smaller = document.createElement("canvas");
      const ratio = 260 / Math.max(image.width, image.height);
      smaller.width = Math.max(1, Math.round(image.width * ratio));
      smaller.height = Math.max(1, Math.round(image.height * ratio));
      smaller.getContext("2d")?.drawImage(image, 0, 0, smaller.width, smaller.height);
      return smaller.toDataURL("image/jpeg", 0.62);
    }
    return dataUrl;
  } catch {
    return undefined;
  }
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read image"));
    image.src = source;
  });
}
