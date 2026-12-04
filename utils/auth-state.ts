/**
 * 认证页状态归约：把接口返回的 auth_status 收敛成页面可渲染的 5 种视图状态。
 * 纯函数，不依赖 wx，可被单测与页面共用同一套判定。
 */

export type AuthStatus =
  | 'unauthenticated'
  | 'matched'
  | 'not_matched'
  | 'expired'
  | 'reviewing'
  | 'rejected';

export type AuthViewState = 'initial' | 'matched' | 'miss' | 'form' | 'review';

/** 全量视图状态：4 种由 auth_status 自动收敛，form 由用户点击「填写认证申请」进入。 */
export const AUTH_VIEW_STATES: readonly AuthViewState[] = ['initial', 'matched', 'miss', 'form', 'review'];

export type MissReason = 'no_match' | 'expired';

export interface CompanyBrief {
  id: string;
  short_name: string;
}

export interface AuthContext {
  auth_status: AuthStatus;
  company: CompanyBrief | null;
  reject_reason: string | null;
  submitted_at: string | null;
  membership_expired_at: string | null;
}

export interface MissCopy {
  title: string;
  description: string;
  actionText: string;
}

export const INITIAL_FEATURES = ['发布资源', '我想对接', '报名会员活动'] as const;

export const INITIAL_COPY = {
  title: '会员认证',
  subtitle: '完成企业会员认证后，可以使用以下功能：',
  primaryText: '手机号快速认证',
  secondaryText: '填写认证申请',
  deniedTip: '已取消手机号授权，你可以继续填写认证申请',
} as const;

export const MISS_COPY: Record<MissReason, MissCopy> = {
  no_match: {
    title: '未匹配到会员企业',
    description: '该手机号暂未关联到在册会员企业，填写认证申请后由运营审核开通。',
    actionText: '填写认证申请',
  },
  expired: {
    title: '会员资格已过期',
    description: '所属企业的会员资格已到期，可填写认证申请续期，或联系企业管理员处理。',
    actionText: '填写认证申请',
  },
};

export const STATUS_TAG: Record<AuthStatus, { text: string; theme: string }> = {
  unauthenticated: { text: '未认证', theme: 'default' },
  matched: { text: '已认证', theme: 'success' },
  not_matched: { text: '未匹配', theme: 'warning' },
  expired: { text: '已过期', theme: 'warning' },
  reviewing: { text: '审核中', theme: 'primary' },
  rejected: { text: '已驳回', theme: 'danger' },
};

export function resolveViewState(context: AuthContext): AuthViewState {
  switch (context.auth_status) {
    case 'matched':
      return 'matched';
    case 'not_matched':
    case 'expired':
      return 'miss';
    case 'reviewing':
    case 'rejected':
      return 'review';
    case 'unauthenticated':
    default:
      return 'initial';
  }
}

export function resolveMissReason(context: AuthContext): MissReason {
  return context.auth_status === 'expired' ? 'expired' : 'no_match';
}

export function missCopyFor(context: AuthContext): MissCopy {
  return MISS_COPY[resolveMissReason(context)];
}

export function companyShortName(context: AuthContext): string {
  const name = context.company && context.company.short_name ? context.company.short_name : '';
  return name.trim();
}

export function matchedCountdownText(delayMs: number): string {
  const seconds = Math.max(1, Math.round(delayMs / 1000));
  return seconds + ' 秒后自动返回';
}

function pad(value: number): string {
  return value < 10 ? '0' + value : String(value);
}

/** 统一按 UTC+8 展示提交时间，不依赖运行设备时区。 */
export function formatSubmittedAt(iso: string | null): string {
  if (!iso) return '--';
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return '--';
  const shifted = new Date(time + 8 * 60 * 60 * 1000);
  const date = shifted.getUTCFullYear() + '-' + pad(shifted.getUTCMonth() + 1) + '-' + pad(shifted.getUTCDate());
  const clock = pad(shifted.getUTCHours()) + ':' + pad(shifted.getUTCMinutes());
  return date + ' ' + clock;
}

export function reviewStateText(context: AuthContext): { title: string; hint: string } {
  if (context.auth_status === 'rejected') {
    return { title: '认证申请已驳回', hint: '可按驳回原因修改后重新提交' };
  }
  return { title: '认证申请审核中', hint: '审核期间可撤回申请' };
}
