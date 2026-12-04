import { describe, expect, it, vi } from 'vitest';
import {
  COMPRESS_QUALITY,
  compressBeforeUpload,
  computeCompressPlan,
  MAX_LONG_EDGE,
  type CompressCallArgs,
} from '../utils/image-compress';

describe('computeCompressPlan 长边缩放', () => {
  it('长边阈值是 1600px', () => {
    expect(MAX_LONG_EDGE).toBe(1600);
    expect(COMPRESS_QUALITY).toBe(80);
  });

  it('4000x3000 横图压到 1600x1200', () => {
    const plan = computeCompressPlan({ width: 4000, height: 3000 });
    expect(plan.needCompress).toBe(true);
    expect(plan.compressedWidth).toBe(1600);
    expect(plan.compressedHeight).toBe(1200);
    expect(plan.longEdgeAfter).toBeLessThanOrEqual(1600);
    expect(plan.quality).toBe(80);
  });

  it('3000x4000 竖图压到 1200x1600', () => {
    const plan = computeCompressPlan({ width: 3000, height: 4000 });
    expect(plan.compressedWidth).toBe(1200);
    expect(plan.compressedHeight).toBe(1600);
    expect(plan.longEdgeAfter).toBe(1600);
  });

  it('刚好 1600 长边不压缩', () => {
    expect(computeCompressPlan({ width: 1600, height: 1000 }).needCompress).toBe(false);
    expect(computeCompressPlan({ width: 1200, height: 900 }).needCompress).toBe(false);
  });

  it('1601 长边压缩后不超过 1600', () => {
    const plan = computeCompressPlan({ width: 1601, height: 1000 });
    expect(plan.needCompress).toBe(true);
    expect(plan.compressedWidth).toBe(1600);
    expect(plan.compressedHeight).toBe(999);
  });

  it('极端长条图短边按比例缩到 1px 以上', () => {
    const plan = computeCompressPlan({ width: 1, height: 5000 });
    expect(plan.compressedWidth).toBeGreaterThanOrEqual(1);
    expect(plan.compressedHeight).toBe(1600);
  });

  it('无效尺寸不压缩也不放大', () => {
    const plan = computeCompressPlan({ width: 0, height: 0 });
    expect(plan.needCompress).toBe(false);
    expect(plan.compressedWidth).toBe(0);
    expect(plan.compressedHeight).toBe(0);
  });
});

describe('compressBeforeUpload 传给 wx.compressImage 的参数', () => {
  it('大图调用压缩并断言 quality / compressedWidth / compressedHeight', async () => {
    const calls: CompressCallArgs[] = [];
    const compress = vi.fn(async (args: CompressCallArgs) => {
      calls.push(args);
      return 'tmp://compressed.jpg';
    });
    const outcome = await compressBeforeUpload(
      { src: 'tmp://raw.jpg', width: 5000, height: 4000 },
      compress,
    );
    expect(compress).toHaveBeenCalledTimes(1);
    expect(calls[0]).toEqual({
      src: 'tmp://raw.jpg',
      quality: 80,
      compressedWidth: 1600,
      compressedHeight: 1280,
    });
    expect(outcome.compressed).toBe(true);
    expect(outcome.result).toBe('tmp://compressed.jpg');
    expect(outcome.plan.longEdgeAfter).toBeLessThanOrEqual(1600);
  });

  it('小图不调用压缩，原图直传', async () => {
    const compress = vi.fn(async () => 'tmp://never.jpg');
    const outcome = await compressBeforeUpload(
      { src: 'tmp://small.jpg', width: 1280, height: 960 },
      compress,
    );
    expect(compress).not.toHaveBeenCalled();
    expect(outcome.compressed).toBe(false);
    expect(outcome.args).toBeNull();
    expect(outcome.plan.compressedWidth).toBe(1280);
  });

  it('竖图压缩参数长边不超过 1600', async () => {
    const compress = vi.fn(async (args: CompressCallArgs) => args);
    const outcome = await compressBeforeUpload(
      { src: 'tmp://portrait.jpg', width: 3024, height: 4032 },
      compress,
    );
    const args = outcome.args as CompressCallArgs;
    expect(Math.max(args.compressedWidth, args.compressedHeight)).toBeLessThanOrEqual(1600);
    expect(args.compressedHeight).toBe(1600);
  });
});
