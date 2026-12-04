# clawhunt-2110-member-auth

会员空间平台 · 会员认证页（`pkg-member/auth`）。微信原生小程序 + TypeScript + TDesign。

## 页面状态

认证页按后端 `auth_status` 渲染 5 种状态：

| 视图 | 触发条件 | 关键交互 |
| --- | --- | --- |
| 初始 `initial` | `auth_status=unauthenticated` | 说明可用功能；先调用隐私授权，通过后按钮切换为 `open-type=getPhoneNumber` 完成手机号快速认证；拒绝授权给提示并保留「填写认证申请」 |
| 命中 `matched` | `auth_status=matched` | 「认证成功」+ 企业简称，倒计时 2 秒后 `redirectTo` 到 `redirect` 参数指定页；无参数回首页 |
| 未匹配 `miss` | `auth_status=not_matched` | 未匹配文案，引导填写申请 |
| 过期 `miss` | `auth_status=expired` | 会员资格已过期文案，引导续期申请 |
| 表单 `form` | 用户点「填写认证申请」 | 姓名/企业名称/职务/证明材料(≤3)/补充说明，逐项校验并在字段下方显示错误 |
| 审核中 `review` | `auth_status=reviewing` | 显示提交时间，可撤回申请 |
| 已驳回 `review` | `auth_status=rejected` | 显示提交时间与驳回原因，可修改后重新提交 |

## 目录

```
app.ts / app.json / app.wxss / sitemap.json / project.config.json
pkg-member/auth/          认证页（index.ts/wxml/wxss/json）
pages/home/               首页（认证成功后的默认跳转目标）
utils/auth-state.ts       6 种 auth_status → 5 种视图状态的纯函数
utils/validate-application.ts  申请表单校验
utils/image-compress.ts   上传前长边 ≤1600px 压缩参数计算
utils/redirect.ts         redirect 目标解析（拒绝外链、补前导斜杠）
services/auth-flow.ts     认证编排（隐私授权 → phone-verify → 命中 2s 跳转）
services/material-upload.ts  证明材料流水线（压缩 → 逐张上传 → 记录文件标识）
services/mock-api.ts      phone-verify / applications 接口桩
services/privacy.ts       ensurePrivacyAuthorized() 桩（隐私授权由其他工单提供）
tests/                    vitest 单测
docs/evidence/            模拟器截图证据
```

## 安装与运行

```bash
npm install
npm test          # vitest run
npm run typecheck # tsc --noEmit
```

用微信开发者工具导入本目录（appid `wxe31bc806057b0c24`，已开启 TypeScript 编译插件与 npm 构建），执行「工具 → 构建 npm」后即可预览。

## 演示与截图参数

页面 `onLoad` 支持开发期演示参数（仅用于本地取证，不参与生产逻辑）：

- `scenario`：`initial` / `matched` / `no_match` / `expired` / `form` / `reviewing` / `rejected`
- `hold=1`：命中态下不自动跳转（便于截图）
- `preset`：`filled`（预填表单）/ `errors`（触发字段错误）/ `long_name`（姓名超 20 字）
- `redirect`：命中后跳转目标，缺省回首页

## 接口桩与对接点

- `phone-verify`：`services/mock-api.ts:phoneVerify`，返回 `{ auth_status, company, membership_expired_at }`。
- `applications`：`submitApplication` / `withdrawApplication`。
- 材料上传：`services/mock-api.ts:uploadMaterial`，契约 `POST /api/v1/mini/member/materials`（multipart）→ `{ file_id }`；
  页面经 `services/material-upload.ts:prepareMaterials` 调用，只把 `file_id` 放进申请表单，本机临时路径不出页面。
- 隐私授权：`services/privacy.ts:ensurePrivacyAuthorized`，真实实现由隐私授权工单提供。

## 隐私授权：调用时机与实现方式

订单要求「在点击认证按钮前调用 `ensurePrivacyAuthorized()`」，因此认证按钮分成两段：

1. 初始态渲染的是普通 `<button bindtap="handlePreparePhoneAuth">`，点击后先 `await authFlow.requestPrivacy()`
   （内部调用 `services/privacy.ts:ensurePrivacyAuthorized()`）。
2. 只有返回 `true` 才把按钮换成原生 `<button open-type="getPhoneNumber">`，并显示「已同意隐私保护指引，请再点击一次」；
   返回 `false`（或接口抛错）时只提示 `PRIVACY_DENIED_TIP`，原生按钮不渲染，手机号授权不会发起。
3. `auth-flow.authorize(code)` 内部再校验一次隐私状态，未通过时直接返回且不调用 `phoneVerify`（防御性双保险）。

对接方式：把 `services/privacy.ts` 换成隐私授权工单导出的同名函数，签名保持 `() => Promise<boolean>`。

## 证明材料：压缩后再上传

`prepareMaterials(paths, deps, options)` 对每张图：读尺寸 → 长边 >1600px 时 `wx.compressImage` 缩放（quality 80）→
**用压缩后的临时路径**调用 `uploadMaterial` → 把返回的 `fileId` 写入 `MaterialItem.fileId`。
同一次最多收 `3 - 已有张数` 张，超出的跳过并提示；压缩、读尺寸或上传任一步失败，该张不入表单并提示「证明材料上传失败，请重新选择图片」。
提交时 `toApplicationPayload` 只带 `file_id` 与宽高，`submitApplication` 会校验材料必须已上传（缺 `file_id` 抛 `MATERIAL_NOT_UPLOADED`）。

## 证据

`docs/evidence/` 下为微信开发者工具模拟器（iPhone 6/7/8，375×812 逻辑分辨率）截图，由脚本驱动 `simulator_open_page` / `simulator_screenshot` 生成。
