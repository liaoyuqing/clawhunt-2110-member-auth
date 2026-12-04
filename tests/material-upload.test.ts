import { describe, expect, it, vi } from 'vitest';
import { OVER_LIMIT_SKIP_TIP, UPLOAD_FAILED_TIP, prepareMaterials } from '../services/material-upload';
import type { MaterialDeps } from '../services/material-upload';
import type { CompressCallArgs } from '../utils/image-compress';

function createDeps(overrides?: Partial<MaterialDeps>): MaterialDeps {
  return {
    getImageSize: async () => ({ width: 4000, height: 3000 }),
    compress: async () => '/tmp/compressed.jpg',
    upload: async (filePath: string) => ({ fileId: 'file_' + filePath.replace(/\W/g, '_') }),
    ...(overrides || {}),
  };
}

describe('证明材料压缩后上传', () => {
  it('4000×3000 原图先压到 1600×1200，再上传压缩产物', async () => {
    const upload = vi.fn(async (filePath: string) => ({ fileId: 'file_a', path: filePath }));
    const compress = vi.fn(async (args: CompressCallArgs) => '/tmp/a_small.jpg');
    const result = await prepareMaterials(['/tmp/a.jpg'], createDeps({ upload, compress }));
    expect(compress).toHaveBeenCalledTimes(1);
    expect(compress.mock.calls[0][0]).toMatchObject({ src: '/tmp/a.jpg', quality: 80 });
    expect(compress.mock.calls[0][0].compressedWidth).toBe(1600);
    expect(upload).toHaveBeenCalledTimes(1);
    // 上传用的是压缩后的路径，不是原图
    expect(upload.mock.calls[0][0]).toBe('/tmp/a_small.jpg');
    expect(result.items[0].path).toBe('/tmp/a_small.jpg');
    expect(result.items[0].fileId).toBe('file_a');
    expect(Math.max(result.items[0].width, result.items[0].height)).toBeLessThanOrEqual(1600);
  });

  it('1200×900 小图不压缩，直接上传原路径', async () => {
    const compress = vi.fn(async (args: CompressCallArgs) => '/tmp/never.jpg');
    const upload = vi.fn(async (filePath: string) => ({ fileId: 'file_b', path: filePath }));
    const result = await prepareMaterials(
      ['/tmp/b.jpg'],
      createDeps({ compress, upload, getImageSize: async () => ({ width: 1200, height: 900 }) }),
    );
    expect(compress).not.toHaveBeenCalled();
    expect(upload.mock.calls[0][0]).toBe('/tmp/b.jpg');
    expect(result.items[0].fileId).toBe('file_b');
  });

  it('一次选 5 张最多只上传 3 张，超出部分给出提示', async () => {
    const upload = vi.fn(async (filePath: string) => ({ fileId: 'file_x', path: filePath }));
    const result = await prepareMaterials(['/tmp/1.jpg', '/tmp/2.jpg', '/tmp/3.jpg', '/tmp/4.jpg', '/tmp/5.jpg'], createDeps({ upload }));
    expect(upload).toHaveBeenCalledTimes(3);
    expect(result.items).toHaveLength(3);
    expect(result.skippedCount).toBe(2);
    expect(result.notices).toContain(OVER_LIMIT_SKIP_TIP);
  });

  it('已有 2 张时只剩 1 个名额', async () => {
    const upload = vi.fn(async (filePath: string) => ({ fileId: 'file_y', path: filePath }));
    const result = await prepareMaterials(['/tmp/1.jpg', '/tmp/2.jpg'], createDeps({ upload }), { existingCount: 2 });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(result.items).toHaveLength(1);
    expect(result.skippedCount).toBe(1);
  });

  it('上传失败时该张不进入表单，并给出失败提示', async () => {
    const upload = vi.fn(async (filePath: string) => {
      void filePath;
      throw new Error('MATERIAL_UPLOAD_FAILED');
    });
    const result = await prepareMaterials(['/tmp/a.jpg'], createDeps({ upload }));
    expect(result.items).toHaveLength(0);
    expect(result.failedCount).toBe(1);
    expect(result.notices).toContain(UPLOAD_FAILED_TIP);
  });

  it('读尺寸失败同样不入表单', async () => {
    const upload = vi.fn(async (filePath: string) => ({ fileId: 'file_z', path: filePath }));
    const result = await prepareMaterials(
      ['/tmp/a.jpg'],
      createDeps({
        upload,
        getImageSize: async () => {
          throw new Error('getImageInfo:fail');
        },
      }),
    );
    expect(result.items).toHaveLength(0);
    expect(result.failedCount).toBe(1);
    expect(upload).not.toHaveBeenCalled();
  });
});
