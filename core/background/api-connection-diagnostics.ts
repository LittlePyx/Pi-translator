import {
  recordLocalDiagnosticError,
  type DiagnosticOperation,
} from '../diagnostics/event-log';
import type {
  ApiDiagnosticResponse,
  ConnectionTestResponse,
  ModelListResponse,
  RuntimeResponse,
  VisionCapabilityTestResponse,
} from '../messaging/messages';
import { apiOriginPattern } from '../settings/api-access';
import { getApiKey } from '../settings/repository';
import { TranslationError } from '../messaging/errors';
import {
  CONNECTION_SAMPLE_SOURCE,
  type OpenAiCompatibleTranslator,
} from '../translation/openai-compatible-translator';

export interface ApiConnectionDiagnosticsDependencies {
  translator: Pick<
    OpenAiCompatibleTranslator,
    'testConnection' | 'testVisionCapability' | 'listModels' | 'translate'
  >;
  errorResponse: <T = never>(error: unknown) => RuntimeResponse<T>;
  hasOriginPermission?: (originPattern: string) => Promise<boolean>;
  resolveApiKey?: (profileId?: string, expectedBaseUrl?: string) => Promise<string | undefined>;
  recordDiagnosticError?: (operation: DiagnosticOperation, error: unknown) => Promise<void>;
}

export function createApiConnectionDiagnosticsService(
  deps: ApiConnectionDiagnosticsDependencies,
) {
  const resolveKey = deps.resolveApiKey ?? getApiKey;
  const checkPermission =
    deps.hasOriginPermission ??
    ((originPattern: string) => browser.permissions.contains({ origins: [originPattern] }));
  const recordError = deps.recordDiagnosticError ?? recordLocalDiagnosticError;

  async function testConnection(
    apiKeyOverride: string | undefined,
    apiBaseUrl: string,
    model: string,
    profileId?: string,
  ): Promise<ConnectionTestResponse> {
    const apiKey = apiKeyOverride?.trim() || (await resolveKey(profileId, apiBaseUrl));
    if (!apiKey) {
      return deps.errorResponse<{
        connected: true;
        sampleSource: string;
        sampleTranslation: string;
      }>(new TranslationError('NO_API_KEY', 'Configure an API Key first.'));
    }
    const controller = new AbortController();
    try {
      const sampleTranslation = await deps.translator.testConnection(
        { model },
        { apiKey, apiBaseUrl },
        controller.signal,
      );
      return {
        ok: true,
        data: {
          connected: true,
          sampleSource: CONNECTION_SAMPLE_SOURCE,
          sampleTranslation,
        },
      };
    } catch (error) {
      await recordError('test-connection', error);
      return deps.errorResponse<{
        connected: true;
        sampleSource: string;
        sampleTranslation: string;
      }>(error);
    }
  }

  async function testVisionCapability(
    apiKeyOverride: string | undefined,
    apiBaseUrl: string,
    model: string,
    profileId?: string,
  ): Promise<VisionCapabilityTestResponse> {
    const apiKey = apiKeyOverride?.trim() || (await resolveKey(profileId, apiBaseUrl));
    if (!apiKey) {
      return deps.errorResponse(
        new TranslationError('NO_API_KEY', 'Configure an API Key first.'),
      );
    }
    const originPattern = apiOriginPattern(apiBaseUrl);
    if (!(await checkPermission(originPattern))) {
      return deps.errorResponse(
        new TranslationError(
          'API_PERMISSION_REQUIRED',
          `Permission for ${originPattern} is required.`,
        ),
      );
    }

    const controller = new AbortController();
    try {
      const startedAt = performance.now();
      await deps.translator.testVisionCapability(
        { model },
        { apiKey, apiBaseUrl },
        controller.signal,
      );
      return {
        ok: true,
        data: {
          supported: true,
          latencyMs: Math.round(performance.now() - startedAt),
        },
      };
    } catch (error) {
      await recordError('test-vision-capability', error);
      return deps.errorResponse(error);
    }
  }

  async function listModels(
    apiKeyOverride: string | undefined,
    apiBaseUrl: string,
    profileId?: string,
  ): Promise<ModelListResponse> {
    const apiKey = apiKeyOverride?.trim() || (await resolveKey(profileId, apiBaseUrl));
    if (!apiKey) {
      return deps.errorResponse<{ models: string[] }>(
        new TranslationError('NO_API_KEY', 'Configure an API Key first.'),
      );
    }
    try {
      const models = await deps.translator.listModels(
        { apiKey, apiBaseUrl },
        new AbortController().signal,
      );
      return { ok: true, data: { models } };
    } catch (error) {
      await recordError('list-models', error);
      return deps.errorResponse(error);
    }
  }

  async function diagnoseApi(
    apiKeyOverride: string | undefined,
    apiBaseUrl: string,
    model: string,
    profileId?: string,
  ): Promise<ApiDiagnosticResponse> {
    const originPattern = apiOriginPattern(apiBaseUrl);
    const permissionGranted = await checkPermission(originPattern);
    const apiKey = apiKeyOverride?.trim() || (await resolveKey(profileId, apiBaseUrl));
    if (!apiKey) {
      return deps.errorResponse(new TranslationError('NO_API_KEY', 'Configure an API Key first.'));
    }
    if (!permissionGranted) {
      return deps.errorResponse(
        new TranslationError(
          'API_PERMISSION_REQUIRED',
          `Permission for ${originPattern} is required.`,
        ),
      );
    }

    const notes: string[] = [];
    const controller = new AbortController();
    try {
      const startedAt = performance.now();
      const models = await deps.translator.listModels(
        { apiKey, apiBaseUrl },
        controller.signal,
      );
      const configuredModelAvailable = models.length === 0 || models.includes(model);
      if (!models.length) notes.push('接口未返回模型列表，可继续使用手动模型名称。');
      if (!configuredModelAvailable) notes.push('当前模型不在接口返回的模型列表中。');

      const diagnosticResult = await deps.translator.translate(
        {
          text: 'Hello.',
          placeholderTokens: [],
          segments: [{ id: 'S1', text: 'Hello.' }],
        },
        {
          model,
          sourceLanguage: 'en',
          targetLanguage: 'zh-CN',
          style: 'general',
        },
        { apiKey, apiBaseUrl },
        controller.signal,
      );
      const structuredOutput = diagnosticResult.structuredResponse !== false;
      const sentenceAlignment =
        diagnosticResult.alignedSegments?.some(
          (segment) => segment.id === 'S1' && Boolean(segment.translatedText.trim()),
        ) ?? false;
      if (!structuredOutput) {
        notes.push('接口返回了纯文本，完整翻译可用，但高级结构化功能会自动降级。');
      }
      if (!sentenceAlignment) {
        notes.push('接口未返回逐句结果，扩展会保留完整译文。');
      }

      return {
        ok: true,
        data: {
          origin: new URL(apiBaseUrl).origin,
          permissionGranted,
          authenticated: true,
          modelCount: models.length,
          configuredModelAvailable,
          chatCompletion: Boolean(diagnosticResult.translatedText.trim()),
          structuredOutput,
          sentenceAlignment,
          latencyMs: Math.round(performance.now() - startedAt),
          notes,
        },
      };
    } catch (error) {
      await recordError('api-diagnosis', error);
      return deps.errorResponse(error);
    }
  }

  return {
    testConnection,
    testVisionCapability,
    listModels,
    diagnoseApi,
  };
}
