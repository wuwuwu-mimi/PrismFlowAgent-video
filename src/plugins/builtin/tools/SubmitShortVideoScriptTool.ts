import { BaseTool } from '../../base/BaseTool.js';
import type { ShortVideoScriptDraft, ShortVideoScene } from '../../../types/shortVideo.js';

export class SubmitShortVideoScriptTool extends BaseTool {
  readonly id = 'submit_short_video_script';
  readonly name = 'submit_short_video_script';
  readonly description = 'Submit a complete structured short-video script. This tool must be called when generating a video script.';

  readonly parameters = {
    type: 'object',
    additionalProperties: false,
    properties: {
      title: { type: 'string', minLength: 1, description: 'Video title' },
      hook: { type: 'string', minLength: 1, description: 'Opening hook' },
      scenes: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', minLength: 1 },
            order: { type: 'integer', minimum: 1 },
            startSecond: { type: 'number', minimum: 0 },
            endSecond: { type: 'number', exclusiveMinimum: 0 },
            voiceover: { type: 'string', minLength: 1 },
            subtitle: { type: 'string', minLength: 1 },
            visualSuggestion: { type: 'string', minLength: 1 },
            sourceIds: {
              type: 'array',
              minItems: 1,
              uniqueItems: true,
              items: { type: 'string', minLength: 1 }
            }
          },
          required: [
            'id', 'order', 'startSecond', 'endSecond', 'voiceover',
            'subtitle', 'visualSuggestion', 'sourceIds'
          ]
        }
      },
      callToAction: { type: 'string', minLength: 1 },
      platformCaption: { type: 'string', minLength: 1 },
      tags: {
        type: 'array',
        uniqueItems: true,
        items: { type: 'string', minLength: 1 }
      },
      estimatedDurationSeconds: { type: 'number', exclusiveMinimum: 0 }
    },
    required: [
      'title', 'hook', 'scenes', 'callToAction', 'platformCaption',
      'tags', 'estimatedDurationSeconds'
    ]
  };

  async handler(args: unknown) {
    const script = this.validate(args);
    return {
      success: true,
      content: JSON.stringify(script),
      data: script
    };
  }

  private validate(args: unknown): ShortVideoScriptDraft {
    if (!isRecord(args)) throw new Error('Video script must be an object');

    const script = args as Partial<ShortVideoScriptDraft>;
    if (!isNonEmptyString(script.title)) throw new Error('Video title is required');
    if (!isNonEmptyString(script.hook)) throw new Error('Opening hook is required');
    if (!isNonEmptyString(script.callToAction)) throw new Error('Call to action is required');
    if (!isNonEmptyString(script.platformCaption)) throw new Error('Platform caption is required');
    if (!Array.isArray(script.tags) || !script.tags.every(isNonEmptyString)) {
      throw new Error('Tags must be an array of non-empty strings');
    }
    if (new Set(script.tags).size !== script.tags.length) {
      throw new Error('Tags must be unique');
    }
    if (!isPositiveFiniteNumber(script.estimatedDurationSeconds)) {
      throw new Error('Estimated duration must be a positive number');
    }
    if (!Array.isArray(script.scenes) || script.scenes.length === 0) {
      throw new Error('At least one scene is required');
    }

    const scenes = script.scenes.map((scene, index) => this.validateScene(scene, index));
    const sceneIds = new Set<string>();
    for (let index = 0; index < scenes.length; index += 1) {
      const scene = scenes[index];
      if (sceneIds.has(scene.id)) throw new Error(`Duplicate scene ID: ${scene.id}`);
      sceneIds.add(scene.id);
      if (scene.order !== index + 1) {
        throw new Error(`Scene order must be sequential: ${scene.id}`);
      }
      if (index > 0 && scene.startSecond < scenes[index - 1].endSecond) {
        throw new Error(`Scene overlaps the previous scene: ${scene.id}`);
      }
    }

    const lastScene = scenes[scenes.length - 1];
    if (script.estimatedDurationSeconds < lastScene.endSecond) {
      throw new Error('Estimated duration cannot be shorter than the final scene');
    }

    return {
      title: script.title,
      hook: script.hook,
      scenes,
      callToAction: script.callToAction,
      platformCaption: script.platformCaption,
      tags: script.tags,
      estimatedDurationSeconds: script.estimatedDurationSeconds
    };
  }

  private validateScene(value: unknown, index: number): ShortVideoScene {
    if (!isRecord(value)) throw new Error(`Scene ${index + 1} must be an object`);

    const scene = value as Partial<ShortVideoScene>;
    if (!isNonEmptyString(scene.id)) throw new Error(`Scene ${index + 1} requires an ID`);
    if (!Number.isInteger(scene.order) || (scene.order as number) < 1) {
      throw new Error(`Scene order is invalid: ${scene.id}`);
    }
    if (!isNonNegativeFiniteNumber(scene.startSecond) ||
        !isPositiveFiniteNumber(scene.endSecond) ||
        scene.startSecond >= scene.endSecond) {
      throw new Error(`Scene time range is invalid: ${scene.id}`);
    }
    if (!isNonEmptyString(scene.voiceover)) throw new Error(`Scene voiceover is required: ${scene.id}`);
    if (!isNonEmptyString(scene.subtitle)) throw new Error(`Scene subtitle is required: ${scene.id}`);
    if (!isNonEmptyString(scene.visualSuggestion)) {
      throw new Error(`Scene visual suggestion is required: ${scene.id}`);
    }
    if (!Array.isArray(scene.sourceIds) || scene.sourceIds.length === 0 ||
        !scene.sourceIds.every(isNonEmptyString)) {
      throw new Error(`Scene source IDs are required: ${scene.id}`);
    }
    if (new Set(scene.sourceIds).size !== scene.sourceIds.length) {
      throw new Error(`Scene source IDs must be unique: ${scene.id}`);
    }

    return {
      id: scene.id,
      order: scene.order as number,
      startSecond: scene.startSecond,
      endSecond: scene.endSecond,
      voiceover: scene.voiceover,
      subtitle: scene.subtitle,
      visualSuggestion: scene.visualSuggestion,
      sourceIds: scene.sourceIds
    };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
