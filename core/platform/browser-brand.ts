export type BrowserBrand = 'edge' | 'chrome';

export interface BrowserBrandEnvironment {
  buildTarget?: string | undefined;
  userAgent?: string | undefined;
}

export function resolveBrowserBrand(env: BrowserBrandEnvironment = {}): BrowserBrand {
  const target = env.buildTarget?.trim().toLowerCase();
  if (target === 'chrome') return 'chrome';
  if (target === 'edge') return 'edge';
  const ua = env.userAgent ?? '';
  if (/\bEdg\//i.test(ua)) return 'edge';
  if (/\bChrome\//i.test(ua)) return 'chrome';
  return 'edge';
}

export function currentBrowserBrand(): BrowserBrand {
  const metaEnv = (import.meta as ImportMeta & { env?: { BROWSER?: string } }).env;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : undefined;
  return resolveBrowserBrand({
    buildTarget: metaEnv?.BROWSER,
    userAgent: ua,
  });
}

export function browserScheme(brand: BrowserBrand = currentBrowserBrand()): 'edge' | 'chrome' {
  return brand === 'chrome' ? 'chrome' : 'edge';
}

export function browserDisplayName(brand: BrowserBrand = currentBrowserBrand()): 'Edge' | 'Chrome' {
  return brand === 'chrome' ? 'Chrome' : 'Edge';
}

export function browserExtensionsUrl(brand: BrowserBrand = currentBrowserBrand()): string {
  return `${browserScheme(brand)}://extensions`;
}

export function browserExtensionDetailsUrl(
  extensionId: string,
  brand: BrowserBrand = currentBrowserBrand(),
): string {
  return `${browserExtensionsUrl(brand)}/?id=${extensionId}`;
}

export function browserShortcutsUrl(brand: BrowserBrand = currentBrowserBrand()): string {
  return `${browserExtensionsUrl(brand)}/shortcuts`;
}

export function browserPdfPlaceholderUrl(brand: BrowserBrand = currentBrowserBrand()): string {
  return brand === 'chrome' ? 'chrome://pdf-viewer' : 'edge://pdf';
}

export interface BrowserBrandCopy {
  extensionBadgePrefix: string;
  openExtensionManagement: string;
  openExtensionDetailsStep: string;
  manualOpenExtensionsDetail: string;
  manualOpenExtensionsNotice: string;
  manualOpenShortcuts: string;
  enableFileUrlInDetails: string;
  enableFileUrlInManagementDetails: string;
  enableFileUrlShort: string;
  fileUrlBlockedNotice: string;
  fileUrlDefaultBlockedDetail: string;
  hiddenPdfSourceTitle: string;
  allowInBrowserPromptStep: string;
  nativeReaderNoSelectionImagePrefix: string;
  restrictedPagePopupContext: string;
  restrictedPageReadinessNote: string;
  shortcutMissingReadinessDetail: string;
  shortcutUnknownReadinessDetail: string;
  shortcutConflictHelp: string;
  shortcutUnknownHelp: string;
  openSettingsFromMenuError: string;
  openSettingsFromMenuTitle: string;
  browserPdfLabel: string;
  pdfSelectionNotPassedError: string;
  cannotAutoOpenBrowserSidebarError: string;
  cannotOpenExtensionSidePanelError: string;
  sidePanelApiUnavailableTitle: string;
  defaultRetainSessionOnly: string;
  completedRetainSessionOnly: string;
  localRetainFailedSessionSafe: string;
  retainPdfToggleAria: string;
  retainWebToggleAria: string;
  sidePanelPdfEmptyDescription: string;
  webCaptureRetryButtonTitle: string;
  webCaptureRetryStepHint: string;
  webCaptureFirstUseHint: string;
  webCaptureDeniedRetryError: string;
  waitingBrowserConfirmation: string;
  browserWillAskOnceStart: string;
  browserWillAskOnceRestore: string;
  updateBrowserForDefaultPdfError: string;
  overlayCapturePermissionMissing: string;
  webRegionCapturePermissionMissing: string;
  webRegionCaptureEmptyError: string;
  userFacingWebCapturePermissionRequired: string;
}

const EDGE_COPY: BrowserBrandCopy = {
  extensionBadgePrefix: 'Microsoft Edge 扩展 · v',
  openExtensionManagement: '打开 Edge 扩展管理页',
  openExtensionDetailsStep: '打开 Edge 扩展管理页并进入 Pi Translator 详情。',
  manualOpenExtensionsDetail: '请手动打开 edge://extensions 并进入 Pi Translator 详情。',
  manualOpenExtensionsNotice: '请手动打开 edge://extensions，并进入 Pi Translator 详情。',
  manualOpenShortcuts: '请手动打开 edge://extensions/shortcuts 设置快捷键。',
  enableFileUrlInDetails: '请先在 Edge 扩展详情中开启“允许访问文件 URL”。',
  enableFileUrlInManagementDetails: '请先在 Edge 扩展管理页的 Pi Translator 详情中开启“允许访问文件 URL”。',
  enableFileUrlShort: '请在 Edge 扩展详情中开启“允许访问文件 URL”。',
  fileUrlBlockedNotice: 'Edge 尚未允许 Pi Translator 读取本地 PDF。请在扩展详情中开启“允许访问文件 URL”，再返回重试。',
  fileUrlDefaultBlockedDetail: 'Edge 默认不允许扩展读取 file:// 文件，这不是 API 或 PDF 损坏。',
  hiddenPdfSourceTitle: 'Edge 没有提供原 PDF 地址',
  allowInBrowserPromptStep: '点击“重新检测”，并在 Edge 的权限提示中选择允许。',
  nativeReaderNoSelectionImagePrefix: 'Edge 原生阅读器未提供选区图像；本次只传递选中文字。复杂公式可用 Pi 打开后截图识别',
  restrictedPagePopupContext: '当前页面受 Edge 限制，请切换到普通网页、Overleaf 或 PDF。',
  restrictedPageReadinessNote: '当前页面受 Edge 限制，请在普通网页、Overleaf 或 PDF 中使用。',
  shortcutMissingReadinessDetail: 'Edge 没有为翻译命令分配按键，右键菜单仍可使用。',
  shortcutUnknownReadinessDetail: '可在 Edge 快捷键页面确认翻译命令是否已分配按键。',
  shortcutConflictHelp: 'Edge 未能分配建议快捷键，可能与系统或其他扩展冲突；请手动设置后再使用。',
  shortcutUnknownHelp: '暂时无法读取快捷键状态，可打开 Edge 快捷键页面检查。',
  openSettingsFromMenuError: '无法打开完整设置，请从 Edge 扩展菜单进入 Pi Translator 设置。',
  openSettingsFromMenuTitle: '请从 Edge 扩展菜单打开 Pi Translator 设置',
  browserPdfLabel: 'Edge PDF',
  pdfSelectionNotPassedError: 'Edge 没有把 PDF 选区文字传递给扩展，请重新选择文字后再试，或使用 Pi PDF 阅读器。',
  cannotAutoOpenBrowserSidebarError: '当前 Edge 版本无法自动打开浏览器侧栏。',
  cannotOpenExtensionSidePanelError: '当前 Edge 版本无法打开扩展侧边栏，翻译请求尚未发送。',
  sidePanelApiUnavailableTitle: '当前 Edge 版本未提供侧边栏接口',
  defaultRetainSessionOnly: '默认只保留在当前 Edge 会话',
  completedRetainSessionOnly: '已完成译文默认只保留在当前 Edge 会话中。',
  localRetainFailedSessionSafe: '本机保留暂时失败；当前 Edge 会话中的进度仍然安全。',
  retainPdfToggleAria: '关闭 Edge 后仍在本机保留这份 PDF 的全文译文',
  retainWebToggleAria: '关闭 Edge 后仍在本机保留当前网页译文',
  sidePanelPdfEmptyDescription: '在 Edge 中选中文字并右键翻译，或用 Pi 阅读器使用划词、笔记和原文对照。',
  webCaptureRetryButtonTitle: '点击后在 Edge 提示中选择允许，并恢复刚才的框选区域',
  webCaptureRetryStepHint: '还差一步：点击“允许截图并重试”，然后在 Edge 权限提示中选择允许',
  webCaptureFirstUseHint: '首次使用时，Edge 会询问是否允许 Pi Translator 截取网页框内画面',
  webCaptureDeniedRetryError: '未获得网页截图权限。请再次点击并在 Edge 提示中选择允许；也可从工具栏面板进行一次性框选。',
  waitingBrowserConfirmation: '等待 Edge 确认…',
  browserWillAskOnceStart: 'Edge 将询问一次，允许后自动进入框选',
  browserWillAskOnceRestore: 'Edge 将询问一次，授权后自动恢复框选',
  updateBrowserForDefaultPdfError: '请更新 Edge 后再开启默认 PDF 阅读器。',
  overlayCapturePermissionMissing: 'Edge 还没有获得网页截图权限。完成一次授权后，Pi Translator 会自动恢复刚才的框选区域。',
  webRegionCapturePermissionMissing: '当前网页尚未获得截图权限。请从 Pi Translator 浏览器侧栏重新点击“框选网页”，并在 Edge 提示中选择允许。',
  webRegionCaptureEmptyError: 'Edge 没有返回当前网页截图，请保持该标签页在前台后重新框选。',
  userFacingWebCapturePermissionRequired: '网页框选尚未获得截图权限，请从浏览器侧栏重新点击“框选网页”，并在 Edge 提示中选择允许。',
};

const CHROME_COPY: BrowserBrandCopy = {
  extensionBadgePrefix: 'Chrome 扩展 · v',
  openExtensionManagement: '打开 Chrome 扩展管理页',
  openExtensionDetailsStep: '打开 Chrome 扩展管理页并进入 Pi Translator 详情。',
  manualOpenExtensionsDetail: '请手动打开 chrome://extensions 并进入 Pi Translator 详情。',
  manualOpenExtensionsNotice: '请手动打开 chrome://extensions，并进入 Pi Translator 详情。',
  manualOpenShortcuts: '请手动打开 chrome://extensions/shortcuts 设置快捷键。',
  enableFileUrlInDetails: '请先在 Chrome 扩展详情中开启“允许访问文件网址”。',
  enableFileUrlInManagementDetails: '请先在 Chrome 扩展管理页的 Pi Translator 详情中开启“允许访问文件网址”。',
  enableFileUrlShort: '请在 Chrome 扩展详情中开启“允许访问文件网址”。',
  fileUrlBlockedNotice: 'Chrome 尚未允许 Pi Translator 读取本地 PDF。请在扩展详情中开启“允许访问文件网址”，再返回重试。',
  fileUrlDefaultBlockedDetail: 'Chrome 默认不允许扩展读取 file:// 文件，这不是 API 或 PDF 损坏。',
  hiddenPdfSourceTitle: 'Chrome 没有提供原 PDF 地址',
  allowInBrowserPromptStep: '点击“重新检测”，并在 Chrome 的权限提示中选择允许。',
  nativeReaderNoSelectionImagePrefix: 'Chrome 原生阅读器未提供选区图像；本次只传递选中文字。复杂公式可用 Pi 打开后截图识别',
  restrictedPagePopupContext: '当前页面受 Chrome 限制，请切换到普通网页、Overleaf 或 PDF。',
  restrictedPageReadinessNote: '当前页面受 Chrome 限制，请在普通网页、Overleaf 或 PDF 中使用。',
  shortcutMissingReadinessDetail: 'Chrome 没有为翻译命令分配按键，右键菜单仍可使用。',
  shortcutUnknownReadinessDetail: '可在 Chrome 快捷键页面确认翻译命令是否已分配按键。',
  shortcutConflictHelp: 'Chrome 未能分配建议快捷键，可能与系统或其他扩展冲突；请手动设置后再使用。',
  shortcutUnknownHelp: '暂时无法读取快捷键状态，可打开 Chrome 快捷键页面检查。',
  openSettingsFromMenuError: '无法打开完整设置，请从 Chrome 扩展菜单进入 Pi Translator 设置。',
  openSettingsFromMenuTitle: '请从 Chrome 扩展菜单打开 Pi Translator 设置',
  browserPdfLabel: 'Chrome PDF',
  pdfSelectionNotPassedError: 'Chrome 没有把 PDF 选区文字传递给扩展，请重新选择文字后再试，或使用 Pi PDF 阅读器。',
  cannotAutoOpenBrowserSidebarError: '当前 Chrome 版本无法自动打开浏览器侧栏。',
  cannotOpenExtensionSidePanelError: '当前 Chrome 版本无法打开扩展侧边栏，翻译请求尚未发送。',
  sidePanelApiUnavailableTitle: '当前 Chrome 版本未提供侧边栏接口',
  defaultRetainSessionOnly: '默认只保留在当前 Chrome 会话',
  completedRetainSessionOnly: '已完成译文默认只保留在当前 Chrome 会话中。',
  localRetainFailedSessionSafe: '本机保留暂时失败；当前 Chrome 会话中的进度仍然安全。',
  retainPdfToggleAria: '关闭 Chrome 后仍在本机保留这份 PDF 的全文译文',
  retainWebToggleAria: '关闭 Chrome 后仍在本机保留当前网页译文',
  sidePanelPdfEmptyDescription: '在 Chrome 中选中文字并右键翻译，或用 Pi 阅读器使用划词、笔记和原文对照。',
  webCaptureRetryButtonTitle: '点击后在 Chrome 提示中选择允许，并恢复刚才的框选区域',
  webCaptureRetryStepHint: '还差一步：点击“允许截图并重试”，然后在 Chrome 权限提示中选择允许',
  webCaptureFirstUseHint: '首次使用时，Chrome 会询问是否允许 Pi Translator 截取网页框内画面',
  webCaptureDeniedRetryError: '未获得网页截图权限。请再次点击并在 Chrome 提示中选择允许；也可从工具栏面板进行一次性框选。',
  waitingBrowserConfirmation: '等待 Chrome 确认…',
  browserWillAskOnceStart: 'Chrome 将询问一次，允许后自动进入框选',
  browserWillAskOnceRestore: 'Chrome 将询问一次，授权后自动恢复框选',
  updateBrowserForDefaultPdfError: '请更新 Chrome 后再开启默认 PDF 阅读器。',
  overlayCapturePermissionMissing: 'Chrome 还没有获得网页截图权限。完成一次授权后，Pi Translator 会自动恢复刚才的框选区域。',
  webRegionCapturePermissionMissing: '当前网页尚未获得截图权限。请从 Pi Translator 浏览器侧栏重新点击“框选网页”，并在 Chrome 提示中选择允许。',
  webRegionCaptureEmptyError: 'Chrome 没有返回当前网页截图，请保持该标签页在前台后重新框选。',
  userFacingWebCapturePermissionRequired: '网页框选尚未获得截图权限，请从浏览器侧栏重新点击“框选网页”，并在 Chrome 提示中选择允许。',
};

export function browserBrandCopy(brand: BrowserBrand = currentBrowserBrand()): BrowserBrandCopy {
  return brand === 'chrome' ? CHROME_COPY : EDGE_COPY;
}
