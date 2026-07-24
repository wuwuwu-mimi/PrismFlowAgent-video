import assert from 'node:assert/strict';
import test from 'node:test';
import { SubmitShortVideoScriptTool } from '../plugins/builtin/tools/SubmitShortVideoScriptTool.js';
import { VideoService } from '../services/VideoService.js';
import { toShortVideoSources } from '../types/shortVideo.js';
import type { UnifiedData } from '../types/index.js';

function source(overrides: Partial<UnifiedData> = {}): UnifiedData {
  return {
    id: 'source-1',
    title: 'Example source',
    url: 'https://example.com/source-1',
    description: 'Fallback description',
    published_date: '2026-07-21T00:00:00.000Z',
    source: 'Example',
    category: 'tech',
    ...overrides
  };
}

function validDraft(sourceId = 'source-1') {
  return {
    title: 'Example video',
    hook: 'Here is the key update',
    scenes: [{
      id: 'scene-1',
      order: 1,
      startSecond: 0,
      endSecond: 8,
      voiceover: 'The latest update is here.',
      subtitle: 'The latest update is here.',
      visualSuggestion: 'Show the source headline and a related screenshot.',
      sourceIds: [sourceId]
    }],
    callToAction: 'Follow for more updates.',
    platformCaption: 'A concise summary of the latest update.',
    tags: ['tech'],
    estimatedDurationSeconds: 8
  };
}

test('toShortVideoSources uses AI summary and optional content', () => {
  const result = toShortVideoSources([source({
    metadata: { ai_summary: 'AI summary', content_html: '<p>Full content</p>' }
  })]);
  assert.equal(result[0].summary, 'AI summary');
  assert.equal(result[0].content, '<p>Full content</p>');

  const fallback = toShortVideoSources([source({ metadata: {} })]);
  assert.equal(fallback[0].summary, 'Fallback description');
  assert.equal(fallback[0].content, undefined);

  const readme = toShortVideoSources([source({
    metadata: { full_content: '# Project README' }
  })]);
  assert.equal(readme[0].content, '# Project README');
});

test('submit tool accepts a valid draft', async () => {
  const result = await new SubmitShortVideoScriptTool().handler(validDraft());
  assert.equal(result.success, true);
  assert.deepEqual(result.data, validDraft());
});

test('submit tool rejects invalid scene timing and missing source IDs', async () => {
  const tool = new SubmitShortVideoScriptTool();
  await assert.rejects(tool.handler({ ...validDraft(), title: '' }), /title/i);
  await assert.rejects(tool.handler({
    ...validDraft(),
    scenes: [{ ...validDraft().scenes[0], startSecond: 9 }]
  }), /time range|duration/i);
  await assert.rejects(tool.handler({
    ...validDraft(),
    scenes: [{ ...validDraft().scenes[0], sourceIds: [] }]
  }), /source/i);
});

test('submit tool rejects overlapping scenes', async () => {
  const draft = validDraft();
  await assert.rejects(new SubmitShortVideoScriptTool().handler({
    ...draft,
    estimatedDurationSeconds: 15,
    scenes: [
      draft.scenes[0],
      { ...draft.scenes[0], id: 'scene-2', order: 2, startSecond: 7, endSecond: 15 }
    ]
  }), /overlaps/i);
});

test('VideoService attaches sources and rejects unknown scene references', async () => {
  let agentInput = '';
  const agent = {
    runAgent: async (_agentId: string, input: string) => {
      agentInput = input;
      return { data: { success: true, data: validDraft() }, content: '' };
    }
  };
  const service = new VideoService(agent as never);
  const result = await service.generateScript([source()]);
  assert.equal(result.sources[0].id, 'source-1');
  assert.equal(result.scenes[0].sourceIds[0], 'source-1');
  assert.match(agentInput, /简体中文/);
  assert.match(agentInput, /严格区分总 Star 与今日新增 Star/);

  const invalidAgent = {
    runAgent: async () => ({ data: { success: true, data: validDraft('missing') }, content: '' })
  };
  await assert.rejects(new VideoService(invalidAgent as never).generateScript([source()]), /unknown source/i);
});
