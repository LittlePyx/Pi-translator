import { describe, expect, it, vi } from 'vitest';
import {
  createProfileSwitchCommands,
  formatProfileOptionLabel,
  summarizeSwitchableProfiles,
} from '../core/app/profile-switcher';

describe('profile-switcher', () => {
  const sampleSettings = {
    activeApiProfileId: 'p1',
    apiProfiles: [
      { id: 'p1', name: '极速查词', apiBaseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-flash' },
      { id: 'p2', name: '深度推理', apiBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen3.7-plus' },
    ],
  };

  it('summarizes switchable profiles and omits commands when only 1 profile exists', () => {
    const single = summarizeSwitchableProfiles({
      activeApiProfileId: 'p1',
      apiProfiles: [sampleSettings.apiProfiles[0]!],
    });
    expect(createProfileSwitchCommands('pdf', single, vi.fn())).toEqual([]);

    const multi = summarizeSwitchableProfiles(sampleSettings);
    expect(multi).toHaveLength(2);
    expect(multi[0]?.active).toBe(true);
    expect(multi[1]?.active).toBe(false);

    const onSelect = vi.fn();
    const commands = createProfileSwitchCommands('pdf', multi, onSelect);
    expect(commands).toHaveLength(2);
    expect(commands[0]?.badge).toBe('当前');
    expect(commands[1]?.hint).toBe('qwen3.7-plus');
    commands[1]?.run();
    expect(onSelect).toHaveBeenCalledWith('p2');
  });

  it('formats option labels concisely without duplicating model names', () => {
    expect(formatProfileOptionLabel({ name: '极速', model: 'deepseek-v4-flash' })).toBe('极速 · deepseek-v4-flash');
    expect(formatProfileOptionLabel({ name: 'qwen3.7-plus', model: 'qwen3.7-plus' })).toBe('qwen3.7-plus');
  });
});
