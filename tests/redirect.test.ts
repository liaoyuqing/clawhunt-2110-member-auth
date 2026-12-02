import { describe, expect, it } from 'vitest';
import {
  HOME_PAGE,
  REDIRECT_DELAY_MS,
  redirectDelayText,
  resolveRedirectTarget,
  safeDecode,
} from '../utils/redirect';

describe('回跳目标解析', () => {
  it('没有 redirect 参数回首页', () => {
    expect(resolveRedirectTarget(undefined)).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('   ')).toBe(HOME_PAGE);
  });

  it('绝对页面路径原样返回并保留查询串', () => {
    expect(resolveRedirectTarget('/pkg-member/detail/index?id=7')).toBe('/pkg-member/detail/index?id=7');
  });

  it('缺少前导斜杠时补齐', () => {
    expect(resolveRedirectTarget('pkg-member/detail/index?id=7')).toBe('/pkg-member/detail/index?id=7');
  });

  it('URL 编码过的路径先解码', () => {
    expect(resolveRedirectTarget('%2Fpages%2Fhome%2Findex%3Ftab%3D2')).toBe('/pages/home/index?tab=2');
  });

  it('外部链接与协议相对地址一律回首页', () => {
    expect(resolveRedirectTarget('https://example.com/a')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('//example.com/a')).toBe(HOME_PAGE);
  });

  it('非法百分号编码不抛异常', () => {
    expect(safeDecode('%E0%A4%A')).toBe('%E0%A4%A');
    expect(resolveRedirectTarget('%E0%A4%A')).toBe('/%E0%A4%A');
  });
});

describe('2 秒延时常量', () => {
  it('延迟固定 2000 毫秒', () => {
    expect(REDIRECT_DELAY_MS).toBe(2000);
  });
  it('倒计时文案由常量推导', () => {
    expect(redirectDelayText()).toBe('2 秒后自动返回');
    expect(redirectDelayText(REDIRECT_DELAY_MS)).toBe('2 秒后自动返回');
  });
});
