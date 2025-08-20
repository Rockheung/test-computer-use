import Anthropic from '@anthropic-ai/sdk';
import { Message, Tool, ToolUseBlock, ContentBlock } from '@anthropic-ai/sdk/resources';

export interface ClaudeConfig {
  apiKey: string;
  model: string;
  computerToolVersion: string;
}

export interface ComputerTool {
  type: 'computer_20250124';
  name: 'computer';
  display_width_px: number;
  display_height_px: number;
  display_number?: number;
}

export class ClaudeClient {
  private client: Anthropic;
  private model: string;
  private computerToolVersion: string;

  constructor(config: ClaudeConfig) {
    this.client = new Anthropic({
      apiKey: config.apiKey,
    });
    this.model = config.model;
    this.computerToolVersion = config.computerToolVersion;
  }

  async sendMessage(
    messages: any[],
    tools: ComputerTool[],
    temperature: number = 0.2
  ): Promise<Message> {
    const response = await this.client.beta.messages.create({
      model: this.model,
      messages,
      tools: tools as any,
      temperature,
      max_tokens: 4096,
      betas: ['computer-use-2025-01-24'],
    });

    return response;
  }

  extractToolUses(response: Message): ToolUseBlock[] {
    const toolUses: ToolUseBlock[] = [];
    
    for (const content of response.content) {
      if (content.type === 'tool_use') {
        toolUses.push(content);
      }
    }
    
    return toolUses;
  }

  formatToolResult(toolUseId: string, result: any, screenshot?: Buffer) {
    const content: any[] = [];
    
    if (result) {
      content.push({
        type: 'text',
        text: JSON.stringify(result),
      });
    }
    
    if (screenshot) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: 'image/png',
          data: screenshot.toString('base64'),
        },
      });
    }
    
    return {
      role: 'user',
      content: [
        {
          type: 'tool_result',
          tool_use_id: toolUseId,
          content,
        },
      ],
    };
  }
}

export function createClaudeClient(apiKey: string, model?: string, computerToolVersion?: string): ClaudeClient {
  return new ClaudeClient({
    apiKey,
    model: model || 'claude-3-5-sonnet-20250124',
    computerToolVersion: computerToolVersion || 'computer_20250124',
  });
}