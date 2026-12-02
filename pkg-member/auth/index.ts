import {
  INITIAL_COPY,
  INITIAL_FEATURES,
  STATUS_TAG,
  companyShortName,
  formatSubmittedAt,
  matchedCountdownText,
  missCopyFor,
  resolveViewState,
  reviewStateText,
} from '../../utils/auth-state';
import type { AuthContext, AuthViewState } from '../../utils/auth-state';
import {
  MATERIAL_MAX_COUNT,
  createEmptyForm,
  validateApplication,
  validateField,
} from '../../utils/validate-application';
import type { ApplicationForm, FieldErrors, FieldKey, MaterialItem } from '../../utils/validate-application';
import { compressBeforeUpload } from '../../utils/image-compress';
import type { CompressCallArgs } from '../../utils/image-compress';
import { REDIRECT_DELAY_MS } from '../../utils/redirect';
import { createAuthFlow } from '../../services/auth-flow';
import { ensurePrivacyAuthorized } from '../../services/privacy';
import {
  buildContext,
  isDemoScenario,
  phoneOutcomeFor,
  phoneVerify,
  submitApplication,
  withdrawApplication,
} from '../../services/mock-api';
import type { DemoScenario } from '../../services/mock-api';

interface GetPhoneNumberEvent {
  detail: { errMsg?: string; code?: string };
}

interface ValueEvent {
  detail: { value?: string };
  currentTarget: { dataset: Record<string, string | undefined> };
}

interface DatasetEvent {
  currentTarget: { dataset: Record<string, string | undefined> };
}

const TEXT_FIELDS: FieldKey[] = ['name', 'companyName', 'title', 'remark'];

let authFlow: ReturnType<typeof createAuthFlow> | null = null;
let currentRedirect = '';

function seedMaterials(count: number): MaterialItem[] {
  return Array.from({ length: count }, (_, index) => ({
    id: 'seed_' + (index + 1),
    name: '证明材料' + (index + 1) + '.png',
    path: '/assets/material-' + ((index % 4) + 1) + '.png',
    size: 18240,
    width: 1600,
    height: 1200,
  }));
}

function chooseMediaImages(count: number): Promise<string[]> {
  return new Promise((resolve, reject) => {
    wx.chooseMedia({
      count,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['original'],
      success: (res) => resolve(res.tempFiles.map((file) => file.tempFilePath)),
      fail: reject,
    });
  });
}

function getImageSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    wx.getImageInfo({
      src,
      success: (res) => resolve({ width: res.width, height: res.height }),
      fail: reject,
    });
  });
}

function compressImage(args: CompressCallArgs): Promise<string> {
  return new Promise((resolve, reject) => {
    wx.compressImage({
      src: args.src,
      quality: args.quality,
      compressedWidth: args.compressedWidth,
      compressedHeight: args.compressedHeight,
      success: (res) => resolve(res.tempFilePath),
      fail: reject,
    });
  });
}

Page({
  data: {
    scenario: 'initial' as DemoScenario,
    viewState: 'initial' as AuthViewState,
    stateLabel: '初始态',
    initialCopy: INITIAL_COPY,
    initialFeatures: INITIAL_FEATURES as unknown as string[],
    statusTag: STATUS_TAG.unauthenticated,
    companyName: '',
    missTitle: '',
    missDescription: '',
    missActionText: '填写认证申请',
    countdownText: matchedCountdownText(REDIRECT_DELAY_MS),
    form: createEmptyForm(),
    errors: {} as FieldErrors,
    authorizing: false,
    submitting: false,
    deniedTip: '',
    submittedAtText: '--',
    rejectReason: '',
    reviewTitle: '',
    reviewHint: '',
    reapplyReason: '',
    materialMax: MATERIAL_MAX_COUNT,
    applicationId: '',
  },

  onLoad(query: Record<string, string | undefined>) {
    // 开发期演示参数也支持用 &s= 前缀串联传递（部分 IDE 版本对 query 分隔符处理不一致）。
    const rawQuery = { ...(query || {}) } as Record<string, string | undefined>;
    const extra = rawQuery.s || '';
    if (extra) {
      for (const pair of extra.split('&')) {
        const idx = pair.indexOf('=');
        if (idx > 0) rawQuery[pair.slice(0, idx)] = pair.slice(idx + 1);
      }
    }
    // 部分 IDE 版本会把 query 中的 & 截断，这里同时支持「单参数组合名」，方便脚本取证。
    let scenarioRaw = rawQuery.scenario || 'initial';
    let presetFromScenario = '';
    let holdFromScenario = false;
    if (scenarioRaw === 'matched_hold') {
      scenarioRaw = 'matched';
      holdFromScenario = true;
    } else if (scenarioRaw === 'form_filled') {
      scenarioRaw = 'form';
      presetFromScenario = 'filled';
    } else if (scenarioRaw === 'form_errors') {
      scenarioRaw = 'form';
      presetFromScenario = 'errors';
    } else if (scenarioRaw === 'form_long') {
      scenarioRaw = 'form';
      presetFromScenario = 'long_name';
    }
    const scenario: DemoScenario = isDemoScenario(scenarioRaw) ? scenarioRaw : 'initial';
    currentRedirect = rawQuery.redirect || '';
    const hold = rawQuery.hold === '1' || holdFromScenario;
    const preset = rawQuery.preset || presetFromScenario;
    const companyParam = rawQuery.company || '';

    const context = buildContext(scenario, companyParam);
    const form = createEmptyForm();
    let viewState = resolveViewState(context);

    if (scenario === 'form') viewState = 'form';
    if (preset === 'errors') {
      form.materials = seedMaterials(4);
    } else if (preset === 'long_name') {
      form.name = '张'.repeat(21);
      form.companyName = '示例智联科技有限公司';
      form.title = '商务总监';
      form.materials = seedMaterials(1);
    } else if (preset === 'filled') {
      form.name = '张明远';
      form.companyName = '示例智联科技有限公司';
      form.title = '商务总监';
      form.materials = seedMaterials(2);
      form.remark = '希望对接产业资源与会员活动';
    } else if (preset === 'reapply') {
      form.name = '张明远';
      form.companyName = '示例智联科技有限公司';
      form.title = '商务总监';
      form.materials = seedMaterials(1);
    }

    const errors =
      preset === 'errors' || preset === 'long_name' ? validateApplication(form).errors : ({} as FieldErrors);

    authFlow = createAuthFlow(
      {
        ensurePrivacyAuthorized,
        phoneVerify: (code: string) => phoneVerify(code, phoneOutcomeFor(scenario), companyParam),
        redirectTo: (url: string) => {
          wx.redirectTo({
            url,
            fail: () => {
              wx.reLaunch({ url });
            },
          });
        },
      },
      {
        onViewState: (state: AuthViewState, next: AuthContext) => this.applyContextView(state, next),
        onTip: (message: string) => {
          this.setData({ deniedTip: message });
          wx.showToast({ title: message, icon: 'none', duration: 2500 });
        },
      },
    );

    this.setData({ scenario, form, errors });
    this.applyContextView(viewState, context);

    if (viewState === 'matched' && !hold) {
      authFlow.applyContext(context, currentRedirect);
    }
  },

  onUnload() {
    if (authFlow) authFlow.cancelPendingRedirect();
  },

  applyContextView(state: AuthViewState, context: AuthContext) {
    const missCopy = missCopyFor(context);
    const review = reviewStateText(context);
    this.setData({
      viewState: state,
      stateLabel: this.stateLabelFor(state, context),
      statusTag: STATUS_TAG[context.auth_status],
      companyName: companyShortName(context),
      missTitle: missCopy.title,
      missDescription: missCopy.description,
      missActionText: missCopy.actionText,
      submittedAtText: formatSubmittedAt(context.submitted_at),
      rejectReason: context.reject_reason || '',
      reviewTitle: review.title,
      reviewHint: review.hint,
      countdownText: matchedCountdownText(REDIRECT_DELAY_MS),
    });
  },

  stateLabelFor(state: AuthViewState, context: AuthContext): string {
    if (state === 'matched') return '比对命中';
    if (state === 'form') return '申请表单';
    if (state === 'miss') return context.auth_status === 'expired' ? '会员已过期' : '未匹配';
    if (state === 'review') return context.auth_status === 'rejected' ? '已驳回' : '审核中';
    return '初始态';
  },

  handleGetPhoneNumber(event: GetPhoneNumberEvent) {
    const detail = event.detail || {};
    const code = detail.code || '';
    if (!code) {
      if (authFlow) authFlow.handleAuthorizeDenied(detail.errMsg);
      return;
    }
    void this.runAuthorize(code);
  },

  async runAuthorize(code: string) {
    if (!authFlow) return;
    this.setData({ authorizing: true, deniedTip: '' });
    try {
      await authFlow.authorize(code, currentRedirect);
    } finally {
      this.setData({ authorizing: false });
    }
  },

  handleFillForm() {
    this.setData({ viewState: 'form', stateLabel: '申请表单', deniedTip: '' });
  },

  handleFieldInput(event: ValueEvent) {
    const field = (event.currentTarget.dataset.field || '') as FieldKey;
    if (TEXT_FIELDS.indexOf(field) < 0) return;
    const value = event.detail && event.detail.value !== undefined ? String(event.detail.value) : '';
    this.setData({ ['form.' + field]: value });
  },

  handleFieldBlur(event: ValueEvent) {
    const field = (event.currentTarget.dataset.field || '') as FieldKey;
    if (TEXT_FIELDS.indexOf(field) < 0) return;
    const message = validateField(this.data.form, field);
    this.setData({ ['errors.' + field]: message || '' });
  },

  async handleAddMaterial() {
    const materials = this.data.form.materials;
    if (materials.length >= MATERIAL_MAX_COUNT) {
      this.setData({ 'errors.materials': '证明材料最多 ' + MATERIAL_MAX_COUNT + ' 张，请先删除后再添加' });
      wx.showToast({ title: '最多上传 ' + MATERIAL_MAX_COUNT + ' 张', icon: 'none' });
      return;
    }
    let paths: string[] = [];
    try {
      paths = await chooseMediaImages(MATERIAL_MAX_COUNT - materials.length);
    } catch (error) {
      return;
    }
    const added: MaterialItem[] = [];
    for (let index = 0; index < paths.length; index += 1) {
      try {
        const size = await getImageSize(paths[index]);
        const outcome = await compressBeforeUpload(
          { src: paths[index], width: size.width, height: size.height },
          compressImage,
        );
        const finalPath = outcome.compressed && outcome.result ? outcome.result : paths[index];
        added.push({
          id: 'm_' + Date.now() + '_' + index,
          name: '证明材料' + (materials.length + index + 1),
          path: finalPath,
          size: 0,
          width: outcome.plan.compressedWidth,
          height: outcome.plan.compressedHeight,
        });
        console.log(
          '[auth] material compress ' +
            JSON.stringify({
              from: { width: size.width, height: size.height },
              to: { width: outcome.plan.compressedWidth, height: outcome.plan.compressedHeight },
              quality: outcome.plan.quality,
              compressed: outcome.compressed,
            }),
        );
      } catch (error) {
        continue;
      }
    }
    if (added.length === 0) return;
    const next = materials.concat(added).slice(0, MATERIAL_MAX_COUNT);
    this.setData({ 'form.materials': next, 'errors.materials': '' });
  },

  handleRemoveMaterial(event: DatasetEvent) {
    const index = Number(event.currentTarget.dataset.index);
    const materials = this.data.form.materials.slice();
    if (Number.isNaN(index) || index < 0 || index >= materials.length) return;
    materials.splice(index, 1);
    this.setData({ 'form.materials': materials, 'errors.materials': '' });
  },

  async handleSubmit() {
    const result = validateApplication(this.data.form);
    if (!result.valid) {
      this.setData({ errors: result.errors });
      wx.showToast({ title: result.firstErrorMessage, icon: 'none', duration: 2500 });
      if (result.firstErrorField) {
        wx.pageScrollTo({ selector: '#field-' + result.firstErrorField, duration: 200 });
      }
      return;
    }
    this.setData({ submitting: true });
    try {
      const application = await submitApplication(this.data.form);
      const context: AuthContext = {
        auth_status: 'reviewing',
        company: null,
        reject_reason: null,
        submitted_at: application.submitted_at,
        membership_expired_at: null,
      };
      this.setData({ applicationId: application.id });
      this.applyContextView('review', context);
      wx.showToast({ title: '已提交，等待审核', icon: 'success' });
    } finally {
      this.setData({ submitting: false });
    }
  },

  handleWithdraw() {
    wx.showModal({
      title: '撤回认证申请',
      content: '撤回后可重新填写并提交认证申请，确定撤回吗？',
      confirmText: '撤回',
      success: (res) => {
        if (!res.confirm) return;
        void this.runWithdraw();
      },
    });
  },

  async runWithdraw() {
    try {
      await withdrawApplication(this.data.applicationId || 'app_demo_pending');
      const context: AuthContext = {
        auth_status: 'unauthenticated',
        company: null,
        reject_reason: null,
        submitted_at: null,
        membership_expired_at: null,
      };
      this.setData({ applicationId: '' });
      this.applyContextView('initial', context);
      wx.showToast({ title: '已撤回', icon: 'success' });
    } catch (error) {
      wx.showToast({ title: '撤回失败，请稍后重试', icon: 'none' });
    }
  },

  handleReapply() {
    this.setData({ viewState: 'form', stateLabel: '申请表单', reapplyReason: this.data.rejectReason });
  },

  handleBackToInitial() {
    this.setData({ reapplyReason: '' });
    this.applyContextView('initial', {
      auth_status: 'unauthenticated',
      company: null,
      reject_reason: null,
      submitted_at: null,
      membership_expired_at: null,
    });
  },
});