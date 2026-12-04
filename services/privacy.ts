/**
 * 隐私授权桩：真实实现由「隐私授权」工单提供，本页在点击认证按钮前调用本函数。
 * 对接方式：把本文件替换为隐私工单导出的 ensurePrivacyAuthorized()，签名保持 Promise<boolean>。
 */

export function ensurePrivacyAuthorized(): Promise<boolean> {
  return Promise.resolve(true);
}
