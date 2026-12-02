import { resolveViewState } from '../utils/auth-state';
import type { AuthContext, AuthViewState } from '../utils/auth-state';
import { REDIRECT_DELAY_MS, resolveRedirectTarget } from '../utils/redirect';

/**
 * 认证流程控制器：把「隐私授权 → 手机号比对 → 命中后 2 秒回跳」串成一条可测的纯流程。
 * 页面只负责注入 wx 能力（wx.redirectTo、setTimeout），判定逻辑全在这里。
 */

export const PRIVACY_DENIED_TIP = '未同意隐私保护指引，暂时无法使用手机号快速认证';
export const AUTHORIZE_DENIED_TIP = '已取消手机号授权，你可以继续填写认证申请';
export const AUTHORIZE_FAILED_TIP = '手机号授权失败，请重试或填写认证申请';
export const EMPTY_CODE_TIP = '未获取到手机号授权凭证，请重试';

export interface AuthFlowDeps {
  ensurePrivacyAuthorized: () => Promise<boolean>;
  phoneVerify: (code: string) => Promise<AuthContext>;
  redirectTo: (url: string) => void;
  scheduleRedirect?: (callback: () => void, delay: number) => unknown;
  clearScheduled?: (handle: unknown) => void;
}

export interface AuthFlowHandlers {
  onViewState: (state: AuthViewState, context: AuthContext) => void;
  onTip: (message: string) => void;
}

export interface AuthorizeResult {
  privacyGranted: boolean;
  context: AuthContext | null;
  redirectTarget: string | null;
}

function defaultSchedule(callback: () => void, delay: number): unknown {
  return setTimeout(callback, delay);
}

function defaultClear(handle: unknown): void {
  clearTimeout(handle as ReturnType<typeof setTimeout>);
}

export function createAuthFlow(deps: AuthFlowDeps, handlers: AuthFlowHandlers) {
  const schedule = deps.scheduleRedirect || defaultSchedule;
  const clear = deps.clearScheduled || defaultClear;
  let pending: unknown = null;
  let pendingTarget: string | null = null;

  function cancelPendingRedirect(): void {
    if (pending !== null) {
      clear(pending);
      pending = null;
      pendingTarget = null;
    }
  }

  function scheduleRedirect(redirect?: string | null): string {
    cancelPendingRedirect();
    const target = resolveRedirectTarget(redirect);
    pendingTarget = target;
    pending = schedule(() => {
      pending = null;
      deps.redirectTo(target);
    }, REDIRECT_DELAY_MS);
    return target;
  }

  function applyContext(context: AuthContext, redirect?: string | null): AuthorizeResult {
    const state: AuthViewState = resolveViewState(context);
    if (state === 'matched') {
      handlers.onViewState(state, context);
      const target = scheduleRedirect(redirect);
      return { privacyGranted: true, context, redirectTarget: target };
    }
    cancelPendingRedirect();
    handlers.onViewState(state, context);
    return { privacyGranted: true, context, redirectTarget: null };
  }

  async function authorize(code: string, redirect?: string | null): Promise<AuthorizeResult> {
    if (!code) {
      handlers.onTip(EMPTY_CODE_TIP);
      return { privacyGranted: false, context: null, redirectTarget: null };
    }
    const privacyGranted = await deps.ensurePrivacyAuthorized();
    if (!privacyGranted) {
      handlers.onTip(PRIVACY_DENIED_TIP);
      return { privacyGranted: false, context: null, redirectTarget: null };
    }
    const context = await deps.phoneVerify(code);
    const applied = applyContext(context, redirect);
    if (applied.redirectTarget === null && resolveViewState(context) === 'miss') {
      handlers.onTip('手机号未匹配到会员企业，请填写认证申请');
    }
    return applied;
  }

  function handleAuthorizeDenied(errMsg?: string): string {
    cancelPendingRedirect();
    const message = String(errMsg || '');
    const isDenied = message.indexOf('deny') >= 0 || message.indexOf('cancel') >= 0;
    const tip = isDenied ? AUTHORIZE_DENIED_TIP : AUTHORIZE_FAILED_TIP;
    handlers.onTip(tip);
    return tip;
  }

  return {
    authorize,
    applyContext,
    handleAuthorizeDenied,
    cancelPendingRedirect,
    scheduleRedirect,
    pendingTarget: () => pendingTarget,
    hasPendingRedirect: () => pending !== null,
  };
}
