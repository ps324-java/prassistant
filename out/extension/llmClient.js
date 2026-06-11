"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LLMClient = void 0;
const axios_1 = __importDefault(require("axios"));
const vscode = __importStar(require("vscode"));
class LLMClient {
    /**
     * Sends the messages list to the LLM (streaming or non-streaming based on configurations)
     */
    async chat(messages, onChunk, onComplete, onError) {
        const config = vscode.workspace.getConfiguration('prassistant');
        const stream = config.get('stream', true);
        const model = config.get('model', 'gpt-4o');
        const apiKey = config.get('apiKey', '');
        // Choose appropriate URL
        const url = stream
            ? config.get('apiUrlStreaming', 'http://localhost:5000/v1/chat/completions')
            : config.get('apiUrlNonStreaming', 'http://localhost:5000/v1/chat/non-streamed');
        const headers = {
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
                const response = await axios_1.default.post(url, payload, {
                    headers,
                    responseType: 'stream',
                    timeout: 60000,
                });
                const streamData = response.data;
                let buffer = '';
                let fullResponseText = '';
                streamData.on('data', (chunk) => {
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
                            }
                            catch (e) {
                                // If it fails to parse JSON, it might be raw text, steam it as-is
                                fullResponseText += dataStr;
                                onChunk(dataStr);
                            }
                        }
                        else {
                            // Raw non-SSE stream chunks
                            try {
                                const parsed = JSON.parse(cleanLine);
                                const text = parsed.choices?.[0]?.delta?.content || parsed.content || '';
                                if (text) {
                                    fullResponseText += text;
                                    onChunk(text);
                                }
                            }
                            catch {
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
                        }
                        else {
                            fullResponseText += cleanLine;
                            onChunk(cleanLine);
                        }
                    }
                    onComplete(fullResponseText);
                });
                streamData.on('error', (err) => {
                    onError(err);
                });
            }
            else {
                // Non-streaming execution
                const response = await axios_1.default.post(url, payload, {
                    headers,
                    timeout: 60000,
                });
                const responseData = response.data;
                let content = '';
                if (typeof responseData === 'string') {
                    content = responseData;
                }
                else if (responseData.choices?.[0]?.message?.content) {
                    content = responseData.choices[0].message.content;
                }
                else if (responseData.content) {
                    content = responseData.content;
                }
                else {
                    content = JSON.stringify(responseData);
                }
                onChunk(content);
                onComplete(content);
            }
        }
        catch (error) {
            onError(error);
        }
    }
}
exports.LLMClient = LLMClient;
//# sourceMappingURL=llmClient.js.map