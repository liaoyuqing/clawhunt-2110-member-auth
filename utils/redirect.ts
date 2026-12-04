/**
 * 命中后的回跳目标解析与延时常量。
 * 只允许跳转到 app.json 注册的内部页面（白名单），其余一律回首页，
 * 避免 redirect 查询参数被构造为 open-redirect、协议跳转或目录穿越。
 */

export const REDIRECT_DELAY_MS = 2000;
export const HOME_PAGE = '/pages/home/index';

/** 与 app.json 的 pages 保持一致；新增页面必须同步这里，单测会比对两者。 */
export const ALLOWED_PAGES = ['/pages/home/index', '/pkg-member/auth/index'];

/** 目录穿越：`..` 或 `.` 作为独立路径段出现（含 `../`、`/./`、结尾 `/..`）。 */
const PATH_ESCAPE = /(^|\/)\.\.?(\/|$)/;
/** 控制字符（含 \0、换行、制表符），出现在路径里一律拒绝。 */
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

export function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    return value;
  }
}

function splitQuery(value: string): { path: string; query: string } {
  const index = value.indexOf('?');
  if (index < 0) return { path: value, query: '' };
  return { path: value.slice(0, index), query: value.slice(index) };
}

export function resolveRedirectTarget(redirect?: string | null): string {
  if (!redirect) return HOME_PAGE;
  const decoded = safeDecode(String(redirect)).trim();
  if (!decoded) return HOME_PAGE;
  if (decoded.indexOf('://') >= 0) return HOME_PAGE;   // http(s)、weixin:// 等外部协议
  if (decoded.indexOf('//') === 0) return HOME_PAGE;   // 协议相对地址
  if (decoded.indexOf('\\') >= 0) return HOME_PAGE;  // Windows 风格反斜杠
  if (PATH_ESCAPE.test(decoded)) return HOME_PAGE;     // ../ 、/./ 等目录穿越
  if (CONTROL_CHARS.test(decoded)) return HOME_PAGE;   // 控制字符
  const parts = splitQuery(decoded);
  // 路径部分必须全等于白名单之一；查询串原样保留，不参与匹配。
  if (ALLOWED_PAGES.indexOf(parts.path) < 0) return HOME_PAGE;
  return parts.path + parts.query;
}

export function redirectDelayText(delayMs: number = REDIRECT_DELAY_MS): string {
  return Math.round(delayMs / 1000) + ' 秒后自动返回';
}
