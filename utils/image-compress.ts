/**
 * 上传前压缩：长边不超过 1600px，短边等比缩放，不做放大。
 * 计算与调用分离，单测直接断言交给 wx.compressImage 的参数。
 */

export const MAX_LONG_EDGE = 1600;
export const COMPRESS_QUALITY = 80;

export interface ImageSize {
  width: number;
  height: number;
}

export interface CompressPlan {
  needCompress: boolean;
  quality: number;
  compressedWidth: number;
  compressedHeight: number;
  longEdgeBefore: number;
  longEdgeAfter: number;
}

export interface CompressCallArgs {
  src: string;
  quality: number;
  compressedWidth: number;
  compressedHeight: number;
}

export function computeCompressPlan(size: ImageSize, maxLongEdge: number = MAX_LONG_EDGE): CompressPlan {
  const width = Math.max(0, Math.round(Number(size.width) || 0));
  const height = Math.max(0, Math.round(Number(size.height) || 0));
  const longEdge = Math.max(width, height);
  if (longEdge === 0) {
    return {
      needCompress: false,
      quality: COMPRESS_QUALITY,
      compressedWidth: 0,
      compressedHeight: 0,
      longEdgeBefore: 0,
      longEdgeAfter: 0,
    };
  }
  if (longEdge <= maxLongEdge) {
    return {
      needCompress: false,
      quality: COMPRESS_QUALITY,
      compressedWidth: width,
      compressedHeight: height,
      longEdgeBefore: longEdge,
      longEdgeAfter: longEdge,
    };
  }
  const scale = maxLongEdge / longEdge;
  const compressedWidth = Math.min(maxLongEdge, Math.max(1, Math.round(width * scale)));
  const compressedHeight = Math.min(maxLongEdge, Math.max(1, Math.round(height * scale)));
  return {
    needCompress: true,
    quality: COMPRESS_QUALITY,
    compressedWidth,
    compressedHeight,
    longEdgeBefore: longEdge,
    longEdgeAfter: Math.max(compressedWidth, compressedHeight),
  };
}

export interface CompressOutcome<T> {
  plan: CompressPlan;
  compressed: boolean;
  args: CompressCallArgs | null;
  result: T | null;
}

export async function compressBeforeUpload<T>(
  input: { src: string; width: number; height: number },
  compress: (args: CompressCallArgs) => Promise<T>,
  maxLongEdge: number = MAX_LONG_EDGE,
): Promise<CompressOutcome<T>> {
  const plan = computeCompressPlan({ width: input.width, height: input.height }, maxLongEdge);
  if (!plan.needCompress) {
    return { plan, compressed: false, args: null, result: null };
  }
  const args: CompressCallArgs = {
    src: input.src,
    quality: plan.quality,
    compressedWidth: plan.compressedWidth,
    compressedHeight: plan.compressedHeight,
  };
  const result = await compress(args);
  return { plan, compressed: true, args, result };
}
