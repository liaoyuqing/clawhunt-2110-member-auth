# clawhunt-2110-member-auth

会员空间平台 · 会员认证页（`pkg-member/auth`）。微信原生小程序 + TypeScript + TDesign。

## 页面状态

认证页按后端 `auth_status` 渲染 5 种状态：

| 视图 | 触发条件 | 关键交互 |
| --- | --- | --- |
| 初始 `initial` | `auth_status=unauthenticated` | 说明可用功能；`open-type=getPhoneNumber` 手机号快速认证；拒绝授权给提示并保留「填写认证申请」 |
| 命中 `matched` | `auth_status=authenticated` | 「认证成功」+ 企业简称，倒计时 2 秒后 `redirectTo` 到 `redirect` 参数指定页；无参数回首页 |
| 未匹配 `miss` | `auth_status=no_match` | 未匹配文案，引导填写申请 |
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

- `phone-verify`：`services/mock-api.ts:phoneVerify`，返回 `{ matched, company, auth_status }`。
- `applications`：`submitApplication` / `withdrawApplication`。
- 隐私授权：`services/privacy.ts:ensurePrivacyAuthorized`，真实实现由隐私授权工单提供。

## 证据

`docs/evidence/` 下为微信开发者工具模拟器（iPhone 6/7/8，375×812 逻辑分辨率）截图，由脚本驱动 `simulator_open_page` / `simulator_screenshot` 生成。
