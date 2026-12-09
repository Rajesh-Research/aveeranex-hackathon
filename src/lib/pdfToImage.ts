/**
 * Client-side converter turning uploaded Certificate PDFs (page 1) or Images
 * into crisp, size-optimized data URLs ready for Postgres storage and <canvas> overlay rendering.
 */
export interface ConvertedTemplateUpload {
  dataUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
  orientation: 'landscape' | 'portrait';
  fileName: string;
}

function exportCanvasOptimalDataUrl(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL('image/webp', 0.9);
  if (webp.startsWith('data:image/webp') && webp.length < 950_000) {
    return webp;
  }
  const jpg = canvas.toDataURL('image/jpeg', 0.88);
  if (jpg.length <= webp.length) return jpg;
  return webp;
}

export async function convertCustomTemplateFileToDataUrl(
  file: File,
  maxDim = 2500
): Promise<ConvertedTemplateUpload> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const nativeImport = new Function('u', 'return import(u);') as (
      u: string
    ) => Promise<any>;
    const pdfjsLib = await nativeImport(`${origin}/pdf.min.mjs`);
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = `${origin}/pdf.worker.legacy.min.mjs`;
    }

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);

    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(
      3.5,
      Math.max(1.5, maxDim / Math.max(baseViewport.width, baseViewport.height))
    );
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize canvas context for PDF rendering.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
    const orientation: 'landscape' | 'portrait' =
      canvas.height > canvas.width ? 'portrait' : 'landscape';

    return {
      dataUrl: exportCanvasOptimalDataUrl(canvas),
      width: canvas.width,
      height: canvas.height,
      aspectRatio: canvas.width / canvas.height,
      orientation,
      fileName: file.name,
    };
  }

  // Image upload path (PNG / JPG / WebP / SVG)
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted template image.'));
      img.onload = () => {
        const longest = Math.max(img.width, img.height) || 1;
        const scale = longest > maxDim ? maxDim / longest : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: String(reader.result || ''),
            width: img.width,
            height: img.height,
            aspectRatio: img.width / Math.max(1, img.height),
            orientation: img.height > img.width ? 'portrait' : 'landscape',
            fileName: file.name,
          });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: exportCanvasOptimalDataUrl(canvas),
          width: w,
          height: h,
          aspectRatio: w / h,
          orientation: h > w ? 'portrait' : 'landscape',
          fileName: file.name,
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
