import axios from 'axios';
import * as vscode from 'vscode';
import { IncomingMessage } from 'http';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export class LLMClient {
  /**
   * Sends the messages list to the LLM (streaming or non-streaming based on configurations)
   */
  async chat(
    messages: ChatMessage[],
    onChunk: (chunk: string) => void,
    onComplete: (fullText: string) => void,
    onError: (err: any) => void
  ): Promise<void> {
    const config = vscode.workspace.getConfiguration('prassistant');
    const stream = config.get<boolean>('stream', true);
    const model = config.get<string>('model', 'gpt-4o');
    const apiKey = config.get<string>('apiKey', '');
    
    // Choose appropriate URL
    const url = stream 
      ? config.get<string>('apiUrlStreaming', 'http://localhost:5000/v1/chat/completions')
      : config.get<string>('apiUrlNonStreaming', 'http://localhost:5000/v1/chat/non-streamed');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers['Authorization'] = `Bearer ${apiKey}`;
    }

    const payload = {
      model,
      messages,
      stream,
    };

    try {
      if (stream) {
        const response = await axios.post<IncomingMessage>(url, payload, {
          headers,
          responseType: 'stream',
          timeout: 60000,
        });

        const streamData = response.data;
        let buffer = '';
        let fullResponseText = '';

        streamData.on('data', (chunk: Buffer) => {
          buffer += chunk.toString('utf-8');
          const lines = buffer.split('\n');
          buffer = lines.pop() || ''; // Keep the last incomplete line in buffer

          for (const line of lines) {
            const cleanLine = line.trim();
            if (!cleanLine) {
              continue;
            }

            // Handle OpenAI-style SSE data
            if (cleanLine.startsWith('data: ')) {
              const dataStr = cleanLine.substring(6);
              if (dataStr === '[DONE]') {
                continue;
              }

              try {
                const parsed = JSON.parse(dataStr);
                const text = parsed.choices?.[0]?.delta?.content || parsed.content || '';
                if (text) {
                  fullResponseText += text;
                  onChunk(text);
                }
              } catch (e) {
                // If it fails to parse JSON, it might be raw text, steam it as-is
                fullResponseText += dataStr;
                onChunk(dataStr);
              }
            } else {
              // Raw non-SSE stream chunks
              try {
                const parsed = JSON.parse(cleanLine);
                const text = parsed.choices?.[0]?.delta?.content || parsed.content || '';
                if (text) {
                  fullResponseText += text;
                  onChunk(text);
                }
              } catch {
                fullResponseText += cleanLine;
                onChunk(cleanLine);
              }
            }
          }
        });

        streamData.on('end', () => {
          // Process any remaining text in the buffer
          if (buffer) {
            const cleanLine = buffer.trim();
            if (cleanLine.startsWith('data: ')) {
              const dataStr = cleanLine.substring(6);
              if (dataStr !== '[DONE]') {
                fullResponseText += dataStr;
                onChunk(dataStr);
              }
            } else {
              fullResponseText += cleanLine;
              onChunk(cleanLine);
            }
          }
          onComplete(fullResponseText);
        });

        streamData.on('error', (err) => {
          onError(err);
        });

      } else {
        // Non-streaming execution
        const response = await axios.post(url, payload, {
          headers,
          timeout: 60000,
        });

        const responseData = response.data;
        let content = '';

        if (typeof responseData === 'string') {
          content = responseData;
        } else if (responseData.choices?.[0]?.message?.content) {
          content = responseData.choices[0].message.content;
        } else if (responseData.content) {
          content = responseData.content;
        } else {
          content = JSON.stringify(responseData);
        }

        onChunk(content);
        onComplete(content);
      }
    } catch (error: any) {
      onError(error);
    }
  }
}
