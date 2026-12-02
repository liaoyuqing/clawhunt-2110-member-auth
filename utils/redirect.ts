/**
 * 命中后的回跳目标解析与延时常量。
 * 只接受小程序页面路径，外部链接与非法协议一律回首页。
 */

export const REDIRECT_DELAY_MS = 2000;
export const HOME_PAGE = '/pages/home/index';

export function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    return value;
  }
}

export function resolveRedirectTarget(redirect?: string | null): string {
  if (!redirect) return HOME_PAGE;
  const decoded = safeDecode(String(redirect)).trim();
  if (!decoded) return HOME_PAGE;
  if (decoded.indexOf('://') >= 0 || decoded.indexOf('//') === 0) return HOME_PAGE;
  if (decoded.charAt(0) !== '/') return '/' + decoded;
  return decoded;
}

export function redirectDelayText(delayMs: number = REDIRECT_DELAY_MS): string {
  return Math.round(delayMs / 1000) + ' 秒后自动返回';
}
