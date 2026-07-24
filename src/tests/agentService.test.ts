import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentService } from '../services/agents/AgentService.js';

test('AgentService falls back to the active provider when the agent provider has no API key', async () => {
  let fallbackCalls = 0;
  const activeProvider = {
    name: 'Active provider',
    generateContent: async () => {
      fallbackCalls += 1;
      return { content: 'fallback response' };
    }
  };

  const agent = {
    id: 'default_summarizer',
    name: '基础摘要员',
    description: '',
    systemPrompt: 'Summarize the input.',
    providerId: 'default-gemini',
    model: 'gemini-3-flash-preview',
    temperature: 1,
    toolIds: [],
    skillIds: [],
    mcpServerIds: []
  };

  const store = {
    getAgent: async () => agent,
    get: async () => ({
      AI_PROVIDERS: [{
        id: 'default-gemini',
        type: 'GEMINI',
        enabled: true,
        apiKey: '',
        models: ['gemini-3-flash-preview']
      }],
      CLOSED_PLUGINS: []
    })
  };
  const skillService = {
    buildSkillsPrompt: async () => ''
  };
  const mcpService = {
    getTools: async () => []
  };

  const service = new AgentService(
    store as never,
    activeProvider as never,
    skillService as never,
    mcpService as never
  );

  const result = await service.runAgent(agent.id, 'test input', undefined, { silent: true });

  assert.equal(result.content, 'fallback response');
  assert.equal(fallbackCalls, 1);
});
