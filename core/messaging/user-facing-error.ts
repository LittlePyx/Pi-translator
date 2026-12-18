import type { TranslationErrorCode } from './errors';
import { localizeErrorMessage, t } from '../i18n/ui-language';
import { browserBrandCopy } from '../platform/browser-brand';

export type SettingsFocus =
  | 'api'
  | 'api-model'
  | 'api-permission'
  | 'vision'
  | 'vision-model'
  | 'vision-permission'
  | 'vision-ocr'
  | 'glossary'
  | 'pages'
  | 'storage'
  | 'support';
export type TranslationProviderRole = 'text' | 'vision';

export interface TranslationErrorRecovery {
  showRetry: boolean;
  settingsFocus?: SettingsFocus;
  settingsLabel?: string;
  autoResumeAfterSettings?: boolean;
}

const ERROR_MESSAGES: Record<TranslationErrorCode, string> = {
  EMPTY_SELECTION: '请先选中需要翻译的文本。',
  SELECTION_TOO_LONG: '选中的文本过长，请缩小选择范围。',
  NO_API_KEY: '请先填写 API Key；如果此前仅保存到浏览器会话，关闭浏览器后需要重新填写。',
  API_PERMISSION_REQUIRED: '尚未授权访问当前 API 域名，请打开扩展设置并重新保存或测试连接。',
  API_ENDPOINT_INVALID: '接口地址或兼容路径不可用，请检查 API Base URL。',
  AUTH_FAILED: 'API Key 无效，或当前账号没有访问权限。请检查 Key 和它所属的服务商。',
  PAYMENT_REQUIRED: 'API 账户余额或额度不足，请在服务商后台检查用量。',
  MODEL_NOT_FOUND: '当前模型不存在，或 API Key 没有使用该模型的权限。',
  RATE_LIMITED: 'API 请求过于频繁，请稍后再试。',
  REQUEST_TIMEOUT: 'API 响应超时，请检查接口地址和网络后重试。',
  NETWORK_ERROR: '无法连接所配置的 API，请检查接口地址、网络、代理或权限。',
  PROVIDER_ERROR: 'API 拒绝了本次请求，请查看接口详情，并检查模型或请求参数兼容性。',
  EMPTY_RESPONSE: 'API 返回了空结果，请重试。',
  LOCAL_TRANSLATION_INCOMPLETE: '浏览器未译完所有段落，请分段重试。',
  INVALID_RESPONSE: 'API 返回格式异常，请重试或切换模型。',
  LATEX_VALIDATION_FAILED: '模型没有完整保留 LaTeX 结构，结果已被拦截。',
  VISION_NOT_CONFIGURED: '当前未配置支持视觉的多模态模型（或默认文字模型不支持图片输入），无法识别截图、扫描页或复杂公式。请在「设置 → 公式与图像增强」配置视觉模型；普通文字翻译仍可使用；扫描页“识别本页”需要官方 Qwen / 阿里云百炼。',
  VISION_MODEL_UNSUPPORTED: '当前视觉模型不支持图片输入，请在设置中选择支持图像理解的模型。',
  OCR_NOT_SUPPORTED: '当前接口不能生成可靠的扫描 PDF 文字层；仍可使用框选翻译。坐标 OCR 目前支持官方 Qwen / 阿里云百炼接口。',
  OCR_INVALID_RESPONSE: 'OCR 没有返回可靠的文字坐标，未生成文字层；请调整识别区域或继续使用框选翻译。',
  IMAGE_REGION_INVALID: '框选图片无法处理，请缩小框选范围或重新框选更清晰的区域。',
  DOCUMENT_TERMS_READ_FAILED: '暂时无法读取本文术语，未发送正文修复；本段请对照原文核对。重试本段会重新发送图像。',
  WEB_CAPTURE_PERMISSION_REQUIRED: '网页框选尚未获得截图权限，请从浏览器侧栏重新点击“框选网页”，并在 Edge 提示中选择允许。',
  UNSUPPORTED_PAGE: '当前页面禁止扩展注入，请在普通网页或 Overleaf 项目页使用。',
  REQUEST_ABORTED: '翻译请求已取消。',
  UNKNOWN_ERROR: '翻译发生未知错误，请重试；若仍失败，请打开设置测试连接。',
};

function untranslatedErrorMessage(
  code: TranslationErrorCode,
  fallback?: string,
): string {
  if(code==='UNKNOWN_ERROR'&&fallback==='暂时无法读取本文术语，未发送正文修复；本段请对照原文核对。重试本段会重新发送图像。')return fallback;
  if(code==='LATEX_VALIDATION_FAILED'&&fallback&&fallback.length<=1500&&/^正文修复未通过语义单元校验（PDF_SENTENCE_[1-9]\d?(?:_(?:HEAD|IF|THEN))?）：/u.test(fallback))return fallback;
  if (code === 'LATEX_VALIDATION_FAILED' && fallback && (
    fallback === '正文修复未通过公式对应校验：文字片段缺失或重复。' ||
    fallback === '正文修复未通过公式对应校验：文字片段新增了数学内容。' ||
    fallback === '正文修复未通过公式对应校验：模型返回了待核对提示。' ||
    fallback === '正文修复未通过公式对应校验：公式或脚注离开了所属句子。' ||
    fallback === '正文修复未通过公式对应校验：出现未绑定的变量。' ||
    fallback === '正文修复未通过完整性校验：文字片段可能错位或漏译。' ||
    fallback === '正文修复未通过公式对应校验。'
  )) return fallback;
  if (code === 'INVALID_RESPONSE' && fallback?.includes('output token limit was reached')) {
    return '模型达到输出长度上限，本次结果不完整，未计为可靠译文。已完成的其他段落会保留。';
  }
  if (code === 'INVALID_RESPONSE' && fallback?.includes('blocked by a content filter')) {
    return '接口的内容过滤中断了本次输出，未取得完整译文。已完成的其他段落会保留。';
  }
  const base = (code === 'WEB_CAPTURE_PERMISSION_REQUIRED'
    ? browserBrandCopy().userFacingWebCapturePermissionRequired
    : ERROR_MESSAGES[code]) ?? fallback ?? ERROR_MESSAGES.UNKNOWN_ERROR;
  if (
    fallback &&
    (code === 'PROVIDER_ERROR' ||
      code === 'INVALID_RESPONSE' ||
      code === 'AUTH_FAILED' ||
      code === 'PAYMENT_REQUIRED' ||
      code === 'MODEL_NOT_FOUND' ||
      code === 'RATE_LIMITED') &&
    fallback !== base
  ) {
    return `${base}\n接口详情：${fallback}`;
  }
  return base;
}

/**
 * Manual corrections use REQUEST_ABORTED for optimistic-concurrency failures as
 * well as ordinary cancellation. Preserve the background's actionable Chinese
 * explanation, but never surface an arbitrary/internal English abort message.
 */
function untranslatedCorrectionErrorMessage(
  code: TranslationErrorCode,
  fallback?: string,
): string {
  if (code !== 'REQUEST_ABORTED') return untranslatedErrorMessage(code, fallback);
  const detail = fallback?.trim();
  return detail && /[\u3400-\u9fff]/u.test(detail)
    ? detail
    : '当前译文已更新，请重新打开修正。';
}

function untranslatedConnectionErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  if (/extension context invalidated/i.test(message)) {
    return '扩展刚刚更新或重新加载，请刷新当前网页后重试。';
  }
  if (/receiving end does not exist|could not establish connection/i.test(message)) {
    return '当前页面的翻译组件尚未就绪，请刷新网页后重试。';
  }
  if (/message port closed|back\/forward cache/i.test(message)) {
    return '扩展后台已重启，请重新触发翻译。';
  }
  return '无法连接扩展后台，请刷新网页；若仍失败，请在扩展管理页重新加载 Pi Translator。';
}

function untranslatedErrorRecovery(
  code: TranslationErrorCode,
  retryable: boolean,
  role: TranslationProviderRole = 'text',
): TranslationErrorRecovery {
  const providerSettings: { settingsFocus: SettingsFocus; settingsLabel: string } =
    role === 'vision'
      ? { settingsFocus: 'vision', settingsLabel: '检查图像 API' }
      : { settingsFocus: 'api', settingsLabel: '检查 API 配置' };
  if (code === 'NO_API_KEY') {
    return {
      showRetry: false,
      settingsFocus: providerSettings.settingsFocus,
      settingsLabel: role === 'vision' ? '配置图像 API' : '配置 API',
      autoResumeAfterSettings: true,
    };
  }
  if (code === 'API_PERMISSION_REQUIRED') {
    return {
      showRetry: false,
      settingsFocus: role === 'vision' ? 'vision-permission' : 'api-permission',
      settingsLabel: '重新授权 API',
      autoResumeAfterSettings: true,
    };
  }
  if (code === 'API_ENDPOINT_INVALID') {
    return {
      showRetry: false,
      settingsFocus: providerSettings.settingsFocus,
      settingsLabel: role === 'vision' ? '检查图像接口' : '检查接口地址',
      autoResumeAfterSettings: true,
    };
  }
  if (code === 'MODEL_NOT_FOUND') {
    return {
      showRetry: false,
      settingsFocus: role === 'vision' ? 'vision-model' : 'api-model',
      settingsLabel: '检查模型',
      autoResumeAfterSettings: true,
    };
  }
  if (code === 'AUTH_FAILED') {
    return { showRetry: false, ...providerSettings, autoResumeAfterSettings: true };
  }
  if (code === 'PAYMENT_REQUIRED') {
    return { showRetry: true, ...providerSettings };
  }
  if (code === 'VISION_NOT_CONFIGURED') {
    return {
      showRetry: false,
      settingsFocus: 'vision',
      settingsLabel: '设置公式与图像增强',
      autoResumeAfterSettings: true,
    };
  }
  if (code === 'OCR_NOT_SUPPORTED') {
    return {
      showRetry: false,
      settingsFocus: 'vision-ocr',
      settingsLabel: '配置 Qwen OCR',
      autoResumeAfterSettings: true,
    };
  }
  if (code === 'VISION_MODEL_UNSUPPORTED') {
    return {
      showRetry: false,
      settingsFocus: 'vision-model',
      settingsLabel: '检查视觉模型',
      autoResumeAfterSettings: true,
    };
  }
  if (['PROVIDER_ERROR', 'INVALID_RESPONSE', 'EMPTY_RESPONSE'].includes(code)) {
    return {
      // Provider-level automatic retryability and a user explicitly trying
      // again are different decisions. A fresh request can recover from a
      // malformed/empty generation even when the provider retry loop stopped.
      showRetry: true,
      ...providerSettings,
    };
  }
  if (['REQUEST_TIMEOUT', 'NETWORK_ERROR'].includes(code)) {
    return { showRetry: true, ...providerSettings };
  }
  if ([
    'RATE_LIMITED',
    'LATEX_VALIDATION_FAILED',
    'OCR_INVALID_RESPONSE',
  ].includes(code)) {
    return { showRetry: true };
  }
  if (code === 'IMAGE_REGION_INVALID') {
    return { showRetry: false };
  }
  if (code === 'REQUEST_ABORTED') {
    // An explicit cancellation is not retryable. A session restored after the
    // background was interrupted uses the same error code with retryable=true,
    // so keep the recovery action available in that distinct case.
    return { showRetry: retryable };
  }
  if (
    ['EMPTY_SELECTION', 'WEB_CAPTURE_PERMISSION_REQUIRED', 'UNSUPPORTED_PAGE'].includes(code)
  ) {
    return { showRetry: false };
  }
  if (code === 'UNKNOWN_ERROR') {
    return { showRetry: true, settingsFocus: 'support', settingsLabel: '查看诊断' };
  }
  return { showRetry: retryable };
}


export function translationErrorMessage(code: TranslationErrorCode, fallback?: string): string {
  return localizeErrorMessage(untranslatedErrorMessage(code, fallback));
}

export function translationCorrectionErrorMessage(code: TranslationErrorCode, fallback?: string): string {
  return localizeErrorMessage(untranslatedCorrectionErrorMessage(code, fallback));
}

export function runtimeConnectionErrorMessage(error: unknown): string {
  return localizeErrorMessage(untranslatedConnectionErrorMessage(error));
}

export function translationErrorRecovery(
  code: TranslationErrorCode, retryable: boolean, role: TranslationProviderRole = 'text',
): TranslationErrorRecovery {
  const result = untranslatedErrorRecovery(code, retryable, role);
  return result.settingsLabel ? { ...result, settingsLabel: t(result.settingsLabel) } : result;
}
