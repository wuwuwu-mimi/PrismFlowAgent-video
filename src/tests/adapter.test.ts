import assert from 'node:assert/strict';
import test from 'node:test';
import { BaseAdapter } from '../plugins/base/BaseAdapter.js';
import { FollowApiAdapter } from '../plugins/builtin/adapters/follow/FollowApiAdapter.js';
import type { UnifiedData } from '../types/index.js';

class FailingAdapter extends BaseAdapter {
  readonly name = 'Failing adapter';
  readonly category = 'test';

  async fetch(): Promise<never> {
    throw new Error('network unavailable');
  }

  transform(): UnifiedData[] {
    return [];
  }
}

test('BaseAdapter propagates fetch failures', async () => {
  await assert.rejects(
    new FailingAdapter().fetchAndTransform({}),
    /network unavailable/
  );
});

test('FollowApiAdapter rejects a missing frontend API URL', async () => {
  const adapter = new FollowApiAdapter('Folo test', 'news', { listId: 'list-1' });
  await assert.rejects(
    adapter.fetch({ apiUrl: '' }),
    /API 地址未配置/
  );
});
