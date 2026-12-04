import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTHORIZE_DENIED_TIP,
  AUTHORIZE_FAILED_TIP,
  createAuthFlow,
  EMPTY_CODE_TIP,
  PRIVACY_DENIED_TIP,
} from '../services/auth-flow';
import { buildContext } from '../services/mock-api';
import type { AuthContext, AuthViewState } from '../utils/auth-state';

interface Harness {
  redirects: string[];
  tips: string[];
  states: AuthViewState[];
  events: string[];
  flow: ReturnType<typeof createAuthFlow>;
}

function createHarness(options?: {
  privacyGranted?: boolean;
  verify?: (code: string) => Promise<AuthContext>;
}): Harness {
  const redirects: string[] = [];
  const tips: string[] = [];
  const states: AuthViewState[] = [];
  const events: string[] = [];
  const verify = options && options.verify ? options.verify : async () => buildContext('matched');
  const flow = createAuthFlow(
    {
      ensurePrivacyAuthorized: () => {
        events.push('privacy');
        return Promise.resolve(!(options && options.privacyGranted === false));
      },
      phoneVerify: (code: string) => {
        events.push('verify');
        return verify(code);
      },
      redirectTo: (url: string) => redirects.push(url),
    },
    {
      onViewState: (state: AuthViewState) => states.push(state),
      onTip: (message: string) => tips.push(message),
    },
  );
  return { redirects, tips, states, events, flow };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('比对命中后 2 秒回跳', () => {
  it('1999ms 未跳转，2000ms 跳回 redirect 指定页', () => {
    const harness = createHarness();
    harness.flow.applyContext(buildContext('matched'), '/pages/home/index?tab=2');
    expect(harness.states).toEqual(['matched']);
    vi.advanceTimersByTime(1999);
    expect(harness.redirects).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(harness.redirects).toEqual(['/pages/home/index?tab=2']);
  });

  it('没有 redirect 参数时回首页', () => {
    const harness = createHarness();
    harness.flow.applyContext(buildContext('matched'));
    vi.advanceTimersByTime(2000);
    expect(harness.redirects).toEqual(['/pages/home/index']);
  });

  it('重复命中只保留最新一次定时器', () => {
    const harness = createHarness();
    harness.flow.applyContext(buildContext('matched'), '/pages/home/index?a=1');
    vi.advanceTimersByTime(1000);
    harness.flow.applyContext(buildContext('matched'), '/pages/home/index?a=2');
    vi.advanceTimersByTime(1000);
    expect(harness.redirects).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(harness.redirects).toEqual(['/pages/home/index?a=2']);
  });

  it('未命中不排定时器，也不跳转', () => {
    const harness = createHarness();
    harness.flow.applyContext(buildContext('no_match'));
    expect(harness.states).toEqual(['miss']);
    expect(harness.flow.hasPendingRedirect()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(harness.redirects).toEqual([]);
  });

  it('取消挂起后不再跳转', () => {
    const harness = createHarness();
    harness.flow.applyContext(buildContext('matched'));
    harness.flow.cancelPendingRedirect();
    vi.advanceTimersByTime(5000);
    expect(harness.redirects).toEqual([]);
  });
});

describe('隐私授权先于手机号授权', () => {
  it('调用顺序为 隐私授权 → 手机号比对，通过后才比对', async () => {
    const harness = createHarness({ verify: async () => buildContext('matched') });
    expect(await harness.flow.requestPrivacy()).toBe(true);
    const result = await harness.flow.authorize('phone-code-001');
    expect(harness.events).toEqual(['privacy', 'verify']);
    expect(harness.events.indexOf('privacy')).toBeLessThan(harness.events.indexOf('verify'));
    expect(result.privacyGranted).toBe(true);
    expect(harness.states).toEqual(['matched']);
    expect(harness.flow.pendingTarget()).toBe('/pages/home/index');
    vi.advanceTimersByTime(2000);
    expect(harness.redirects).toEqual(['/pages/home/index']);
  });

  it('隐私授权未通过时给出提示，且不进入手机号授权与比对', async () => {
    const verify = vi.fn(async () => buildContext('matched'));
    const harness = createHarness({ privacyGranted: false, verify });
    expect(await harness.flow.requestPrivacy()).toBe(false);
    expect(harness.tips).toEqual([PRIVACY_DENIED_TIP]);
    expect(harness.flow.isPrivacyGranted()).toBe(false);
    // 页面此时不会渲染 getPhoneNumber 按钮；即使误触发也必须在比对前被拦下。
    const result = await harness.flow.authorize('phone-code-002');
    expect(result.privacyGranted).toBe(false);
    expect(verify).not.toHaveBeenCalled();
    expect(harness.events).toEqual(['privacy']);
    expect(harness.states).toEqual([]);
  });

  it('未调用隐私授权就直接调用比对会被拦下', async () => {
    const verify = vi.fn(async () => buildContext('matched'));
    const harness = createHarness({ verify });
    const result = await harness.flow.authorize('phone-code-003');
    expect(result.privacyGranted).toBe(false);
    expect(verify).not.toHaveBeenCalled();
    expect(harness.tips).toEqual([PRIVACY_DENIED_TIP]);
  });

  it('隐私授权接口抛错按未授权处理', async () => {
    const tips: string[] = [];
    const flow = createAuthFlow(
      {
        ensurePrivacyAuthorized: () => Promise.reject(new Error('privacy api fail')),
        phoneVerify: async () => buildContext('matched'),
        redirectTo: () => undefined,
      },
      { onViewState: () => undefined, onTip: (message: string) => tips.push(message) },
    );
    expect(await flow.requestPrivacy()).toBe(false);
    expect(tips).toEqual([PRIVACY_DENIED_TIP]);
  });
});

describe('手机号授权链路', () => {
  it('没有 code 时提示重试', async () => {
    const harness = createHarness();
    await harness.flow.requestPrivacy();
    await harness.flow.authorize('');
    expect(harness.tips).toEqual([EMPTY_CODE_TIP]);
    expect(harness.states).toEqual([]);
  });

  it('用户取消授权：提示保留申请入口，不进入命中态', () => {
    const harness = createHarness();
    const tip = harness.flow.handleAuthorizeDenied('getPhoneNumber:fail user deny');
    expect(tip).toBe(AUTHORIZE_DENIED_TIP);
    expect(tip).toContain('填写认证申请');
    expect(harness.states).toEqual([]);
  });

  it('非取消类失败给出通用失败提示', () => {
    const harness = createHarness();
    expect(harness.flow.handleAuthorizeDenied('getPhoneNumber:fail no permission')).toBe(AUTHORIZE_FAILED_TIP);
  });

  it('过期手机号落到 miss 并提示填写申请', async () => {
    const harness = createHarness({ verify: async () => buildContext('expired') });
    await harness.flow.requestPrivacy();
    await harness.flow.authorize('phone-code-004');
    expect(harness.states).toEqual(['miss']);
    expect(harness.redirects).toEqual([]);
  });
});