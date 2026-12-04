/**
 * 证明材料流水线：选图 → 读尺寸 → 压缩到长边 ≤1600px → 逐张上传 → 记录文件标识。
 * 只有上传成功并拿到 fileId 的图片才进入表单；上传失败会返回失败条数与提示文案。
 * 上传接口属「文件上传」工单，本单用 services/mock-api.ts:uploadMaterial 桩，对接点见 README。
 */

import { compressBeforeUpload } from '../utils/image-compress';
import type { CompressCallArgs, ImageSize } from '../utils/image-compress';
import { MATERIAL_MAX_COUNT } from '../utils/validate-application';
import type { MaterialItem } from '../utils/validate-application';

export const UPLOAD_FAILED_TIP = '证明材料上传失败，请重新选择图片';
export const OVER_LIMIT_SKIP_TIP = '证明材料最多 3 张，超出的图片已跳过';

export interface UploadedFile {
  fileId: string;
  url?: string;
}

export interface MaterialDeps {
  getImageSize: (src: string) => Promise<ImageSize>;
  compress: (args: CompressCallArgs) => Promise<string>;
  upload: (filePath: string) => Promise<UploadedFile>;
}

export interface PreparedMaterial extends MaterialItem {
  fileId: string;
}

export interface PrepareMaterialsResult {
  items: PreparedMaterial[];
  failedCount: number;
  skippedCount: number;
  notices: string[];
}

export interface PrepareOptions {
  /** 表单里已经有的张数，用于计算还能收几张。 */
  existingCount?: number;
  maxCount?: number;
  /** 展示序号起点，默认按已有张数续号。 */
  startIndex?: number;
}

export async function prepareMaterials(
  paths: string[],
  deps: MaterialDeps,
  options: PrepareOptions = {},
): Promise<PrepareMaterialsResult> {
  const maxCount = options.maxCount === undefined ? MATERIAL_MAX_COUNT : options.maxCount;
  const existingCount = Math.max(0, options.existingCount === undefined ? 0 : options.existingCount);
  const capacity = Math.max(0, Math.min(maxCount - existingCount, paths.length));
  const startIndex = options.startIndex === undefined ? existingCount : options.startIndex;
  const accepted = paths.slice(0, capacity);
  const items: PreparedMaterial[] = [];
  const notices: string[] = [];
  let failedCount = 0;

  if (paths.length > capacity) {
    notices.push(OVER_LIMIT_SKIP_TIP);
  }

  for (let index = 0; index < accepted.length; index += 1) {
    const src = accepted[index];
    try {
      const size = await deps.getImageSize(src);
      const outcome = await compressBeforeUpload({ src, width: size.width, height: size.height }, deps.compress);
      // 先压缩后上传：上传用的是压缩产物，未压缩的小图才回落到原路径。
      const uploadPath = outcome.compressed && outcome.result ? outcome.result : src;
      const uploaded = await deps.upload(uploadPath);
      items.push({
        id: 'm_' + Date.now() + '_' + (startIndex + index),
        name: '证明材料' + (startIndex + index + 1) + '.jpg',
        path: uploadPath,
        size: size.width * size.height,
        width: outcome.plan.compressedWidth,
        height: outcome.plan.compressedHeight,
        fileId: uploaded.fileId,
      });
    } catch (error) {
      failedCount += 1;
      if (notices.indexOf(UPLOAD_FAILED_TIP) < 0) notices.push(UPLOAD_FAILED_TIP);
    }
  }

  return { items, failedCount, skippedCount: paths.length - capacity, notices };
}