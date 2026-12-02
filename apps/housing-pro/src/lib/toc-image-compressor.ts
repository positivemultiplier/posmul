/**
 * 모바일 카메라 고해상도 목차 사진 -> OCR 최적화 JPEG 자동 압축 유틸
 * - 폰 사진 1장(4~10MB)을 긴 변 1,400px / JPEG 0.78 (~200KB)로 압축
 * - Vercel 4.5MB 요청 제한 초과(413) 및 모바일 업로드 지연을 근본 방지
 */

export interface CompressedScanImage {
  previewUrl: string;
  base64: string;
  mimeType: string;
  sizeKb: number;
}

const MAX_LONG_EDGE_PX = 1440;
const JPEG_QUALITY = 0.8;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("이미지 파일을 읽지 못했습니다."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("이미지를 디코딩하지 못했습니다."));
    img.src = src;
  });
}

function extractBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

/**
 * 목차 사진을 OCR 가독성이 유지되는 선에서 초경량 JPEG로 리사이즈·압축
 */
export async function compressTocScanImage(file: File): Promise<CompressedScanImage> {
  const originalDataUrl = await readFileAsDataUrl(file);

  // 브라우저 캔버스 미지원 환경이면 원본 폴백
  if (typeof document === "undefined") {
    const base64 = extractBase64(originalDataUrl);
    return {
      previewUrl: originalDataUrl,
      base64,
      mimeType: file.type || "image/jpeg",
      sizeKb: Math.round((base64.length * 0.75) / 1024),
    };
  }

  try {
    const img = await loadImageElement(originalDataUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) throw new Error("이미지 크기 확인 불가");

    const scale = Math.min(1, MAX_LONG_EDGE_PX / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D 컨텍스트 생성 실패");

    // 흰 배경 채우기(PNG 투명/어두운 여백 OCR 인식률 향상)
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(img, 0, 0, dstW, dstH);

    // 1차 압축 (0.80) 후 여전히 650KB 초과 시 0.65로 2차 압축
    let compressedUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    let base64 = extractBase64(compressedUrl);
    if (base64.length > 900_000) {
      compressedUrl = canvas.toDataURL("image/jpeg", 0.65);
      base64 = extractBase64(compressedUrl);
    }

    return {
      previewUrl: compressedUrl,
      base64,
      mimeType: "image/jpeg",
      sizeKb: Math.max(1, Math.round((base64.length * 0.75) / 1024)),
    };
  } catch {
    const base64 = extractBase64(originalDataUrl);
    return {
      previewUrl: originalDataUrl,
      base64,
      mimeType: file.type || "image/jpeg",
      sizeKb: Math.max(1, Math.round((base64.length * 0.75) / 1024)),
    };
  }
}
