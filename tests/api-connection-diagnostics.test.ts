import { describe, expect, it, vi } from 'vitest';
import { createApiConnectionDiagnosticsService } from '../core/background/api-connection-diagnostics';
import { parsePdfDocumentMarkdownTable } from '../core/pdf/layout-preview-and-table';
import { TranslationError } from '../core/messaging/errors';

describe('extracted API connection diagnostics and PDF table parser modules', () => {
  it('returns NO_API_KEY without calling the provider when no key is available', async () => {
    const testConnectionSpy = vi.fn();
    const service = createApiConnectionDiagnosticsService({
      translator: {
        testConnection: testConnectionSpy,
        testVisionCapability: vi.fn(),
        listModels: vi.fn(),
        translate: vi.fn(),
      },
      resolveApiKey: async () => undefined,
      hasOriginPermission: async () => true,
      recordDiagnosticError: async () => {},
      errorResponse: (error) => ({
        ok: false as const,
        error: {
          code: error instanceof TranslationError ? error.code : 'UNKNOWN_ERROR',
          message: error instanceof Error ? error.message : String(error),
          retryable: false,
        },
      }),
    });

    const result = await service.testConnection(undefined, 'https://api.example.com/v1', 'm1');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('NO_API_KEY');
    expect(testConnectionSpy).not.toHaveBeenCalled();
  });

  it('reports fallback notes when an API returns unstructured plain text without model catalog', async () => {
    const service = createApiConnectionDiagnosticsService({
      translator: {
        testConnection: vi.fn(),
        testVisionCapability: vi.fn(),
        listModels: async () => [],
        translate: async () => ({
          translatedText: '你好。',
          warnings: [],
          structuredResponse: false,
        }),
      },
      resolveApiKey: async () => 'sk-test',
      hasOriginPermission: async () => true,
      recordDiagnosticError: async () => {},
      errorResponse: () => ({
        ok: false as const,
        error: { code: 'UNKNOWN_ERROR', message: 'failed', retryable: false },
      }),
    });

    const report = await service.diagnoseApi(undefined, 'https://api.example.com/v1', 'custom-m');
    expect(report.ok).toBe(true);
    if (report.ok) {
      expect(report.data.chatCompletion).toBe(true);
      expect(report.data.structuredOutput).toBe(false);
      expect(report.data.sentenceAlignment).toBe(false);
      expect(report.data.notes.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('parses markdown tables with captions and trailing notes for PDF translation rendering', () => {
    const parsed = parsePdfDocumentMarkdownTable(
      '表 1：实验对比\n| 方法 | PSNR |\n| --- | :---: |\n| 基线 | 28.4 |\n| 本文 | 31.2 |\n注：数值越高越好。',
    );
    expect(parsed).toEqual({
      caption: '表 1：实验对比',
      headers: ['方法', 'PSNR'],
      rows: [
        ['基线', '28.4'],
        ['本文', '31.2'],
      ],
      trailing: '注：数值越高越好。',
    });
  });
});
