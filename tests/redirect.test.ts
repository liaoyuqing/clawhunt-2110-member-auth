import { describe, expect, it } from 'vitest';
import appJson from '../app.json';
import {
  ALLOWED_PAGES,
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

  it('白名单页面原样返回并保留查询串', () => {
    expect(resolveRedirectTarget('/pages/home/index')).toBe('/pages/home/index');
    expect(resolveRedirectTarget('/pages/home/index?tab=2')).toBe('/pages/home/index?tab=2');
    expect(resolveRedirectTarget('/pkg-member/auth/index?from=home&step=2')).toBe('/pkg-member/auth/index?from=home&step=2');
  });

  it('未注册的内部路径一律回首页', () => {
    expect(resolveRedirectTarget('/pkg-member/detail/index?id=7')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('/pages/home/index2')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('pages/home/index?tab=2')).toBe(HOME_PAGE);
  });

  it('拒绝目录穿越、反斜杠与控制字符', () => {
    expect(resolveRedirectTarget('/pages/../pages/home/index')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('/pages/./home/index')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('/pkg-member/auth/index/..')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('/pages\\home\\index')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('/pages/home/index\u0007?tab=2')).toBe(HOME_PAGE);
  });

  it('外部链接、协议相对地址与伪协议一律回首页', () => {
    expect(resolveRedirectTarget('https://example.com/a')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('//example.com/a')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('javascript:alert(1)')).toBe(HOME_PAGE);
    expect(resolveRedirectTarget('weixin://dl/business')).toBe(HOME_PAGE);
  });

  it('URL 编码过的路径先解码再校验', () => {
    expect(resolveRedirectTarget('%2Fpages%2Fhome%2Findex%3Ftab%3D2')).toBe('/pages/home/index?tab=2');
    expect(resolveRedirectTarget('%2Fpages%2F..%2Fpages%2Fhome%2Findex')).toBe(HOME_PAGE);
  });

  it('非法百分号编码不抛异常且回首页', () => {
    expect(safeDecode('%E0%A4%A')).toBe('%E0%A4%A');
    expect(resolveRedirectTarget('%E0%A4%A')).toBe(HOME_PAGE);
  });
});

describe('白名单与注册页面的一致性', () => {
  it('ALLOWED_PAGES 与 app.json 的 pages 完全一致', () => {
    const declared = appJson.pages.map((page: string) => '/' + page).sort();
    expect([...ALLOWED_PAGES].sort()).toEqual(declared);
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
