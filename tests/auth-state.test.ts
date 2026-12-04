import { describe, expect, it } from 'vitest';
import {
  AUTH_VIEW_STATES,
  companyShortName,
  formatSubmittedAt,
  INITIAL_FEATURES,
  matchedCountdownText,
  missCopyFor,
  resolveMissReason,
  resolveViewState,
  reviewStateText,
  type AuthContext,
} from '../utils/auth-state';
import { buildContext } from '../services/mock-api';

function context(overrides: Partial<AuthContext>): AuthContext {
  return {
    auth_status: 'unauthenticated',
    company: null,
    reject_reason: null,
    submitted_at: null,
    membership_expired_at: null,
    ...overrides,
  };
}

describe('6 种 auth_status 收敛到 5 种视图状态', () => {
  it('unauthenticated → initial', () => {
    expect(resolveViewState(context({ auth_status: 'unauthenticated' }))).toBe('initial');
  });
  it('matched → matched', () => {
    expect(resolveViewState(context({ auth_status: 'matched' }))).toBe('matched');
  });
  it('not_matched 与 expired 都落到 miss', () => {
    expect(resolveViewState(context({ auth_status: 'not_matched' }))).toBe('miss');
    expect(resolveViewState(context({ auth_status: 'expired' }))).toBe('miss');
  });
  it('reviewing 与 rejected 都落到 review', () => {
    expect(resolveViewState(context({ auth_status: 'reviewing' }))).toBe('review');
    expect(resolveViewState(context({ auth_status: 'rejected' }))).toBe('review');
  });
  it('6 种 auth_status 自动收敛到 4 种视图状态，表单态由用户动作进入', () => {
    const states = [
      'unauthenticated',
      'matched',
      'not_matched',
      'expired',
      'reviewing',
      'rejected',
    ].map((status) => resolveViewState(context({ auth_status: status as AuthContext['auth_status'] })));
    expect(new Set(states).size).toBe(4);
    expect(states).not.toContain('form');
    expect(AUTH_VIEW_STATES.length).toBe(5);
    expect(AUTH_VIEW_STATES).toContain('form');
  });
});

describe('未命中与过期的差异化文案', () => {
  it('reason 由 auth_status 推导', () => {
    expect(resolveMissReason(context({ auth_status: 'not_matched' }))).toBe('no_match');
    expect(resolveMissReason(context({ auth_status: 'expired' }))).toBe('expired');
  });
  it('两段文案标题与说明不同，按钮都引导填写申请', () => {
    const noMatch = missCopyFor(context({ auth_status: 'not_matched' }));
    const expired = missCopyFor(context({ auth_status: 'expired' }));
    expect(noMatch.title).toBe('未匹配到会员企业');
    expect(expired.title).toBe('会员资格已过期');
    expect(noMatch.description).not.toBe(expired.description);
    expect(noMatch.actionText).toBe('填写认证申请');
    expect(expired.actionText).toBe('填写认证申请');
  });
});

describe('命中态与审核态文案', () => {
  it('命中态倒计时 2 秒', () => {
    expect(matchedCountdownText(2000)).toBe('2 秒后自动返回');
  });
  it('企业简称取接口值并去空格', () => {
    expect(companyShortName(buildContext('matched'))).toBe('示例智联科技');
    expect(companyShortName(context({ auth_status: 'matched' }))).toBe('');
  });
  it('审核中与已驳回的标题不同', () => {
    expect(reviewStateText(context({ auth_status: 'reviewing' })).title).toBe('认证申请审核中');
    const rejected = reviewStateText(context({ auth_status: 'rejected' }));
    expect(rejected.title).toBe('认证申请已驳回');
    expect(rejected.hint).toContain('重新提交');
  });
  it('初始态三个功能点', () => {
    expect(INITIAL_FEATURES.length).toBe(3);
    expect(INITIAL_FEATURES.join('/')).toBe('发布资源/我想对接/报名会员活动');
  });
});

describe('提交时间格式化', () => {
  it('带 +08:00 的时间按 UTC+8 展示', () => {
    expect(formatSubmittedAt('2026-11-28T10:24:31+08:00')).toBe('2026-11-28 10:24');
  });
  it('UTC 零点八分折算到当地时间', () => {
    expect(formatSubmittedAt('2026-11-28T02:24:31Z')).toBe('2026-11-28 10:24');
  });
  it('空值与非法值显示 --', () => {
    expect(formatSubmittedAt(null)).toBe('--');
    expect(formatSubmittedAt('not-a-date')).toBe('--');
  });
});
