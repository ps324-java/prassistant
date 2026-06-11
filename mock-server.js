const http = require('http');

const PORT = 5000;

const server = http.createServer((req, res) => {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === 'POST' && (req.url === '/chat/completions' || req.url === '/chat/non-streamed')) {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      let payload;
      try {
        payload = JSON.parse(body);
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
        return;
      }

      const messages = payload.messages || [];
      const lastMsg = messages[messages.length - 1];
      const isToolResponse = lastMsg && lastMsg.role === 'user' && lastMsg.content.includes('<tool_response');
      const isStreaming = payload.stream === true && req.url === '/chat/completions';

      // Determine the response content based on user message keywords or tool responses
      let responseText = '';

      if (isToolResponse) {
        // Extract tool name if possible to formulate a nice acknowledgment
        const toolNameMatch = lastMsg.content.match(/<tool_response\s+name="([^"]+)"/);
        const toolName = toolNameMatch ? toolNameMatch[1] : 'tool';
        responseText = `I have received the response from the **${toolName}** tool execution. The task has been completed successfully!`;
      } else {
        const userMessage = lastMsg?.content || '';
        const lowerMsg = userMessage.toLowerCase();

        if (lowerMsg.includes('list file') || lowerMsg.includes('list files')) {
          responseText = `Certainly! I will list the files in your workspace root directory:\n\n<tool_call name="list_files"></tool_call>\n\nLet me know if you need to read or modify any of these files.`;
        } else if (lowerMsg.includes('execute') || lowerMsg.includes('run command') || lowerMsg.includes('shell')) {
          responseText = `I can execute shell commands directly. Let me run a simple echo command to demonstrate:\n\n<tool_call name="execute_command">\n  <arg name="command">echo "Hello from the Agent Executor!"</arg>\n</tool_call>\n\nCheck the output channel 'Prassistant Agent' to see the command running.`;
        } else if (lowerMsg.includes('create file') || lowerMsg.includes('write file') || lowerMsg.includes('write')) {
          responseText = `I will create a file in your workspace directly:\n\n<tool_call name="write_file">\n  <arg name="path">prassistant_test.txt</arg>\n  <arg name="content">Hello! This file was created by the Prassistant extension agent loop.\nTimestamp: ${new Date().toISOString()}</arg>\n</tool_call>`;
        } else {
          responseText = `Hello! I am your local Prassistant Assistant.\n\nHere are some agentic actions you can test:\n1. **List files**: Type "list files"\n2. **Run a shell command**: Type "run command"\n3. **Create a file**: Type "write file"\n\nSince this is a mock server, I am matching keywords in your prompt. You can also configure a real LLM API endpoint (like OpenAI or Ollama) in the VS Code Settings under "Prassistant Settings".`;
        }
      }

      if (isStreaming) {
        // SSE streaming
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        });

        // Split text into small chunks and stream them slowly to simulate a real LLM
        const words = responseText.split(/(\s+)/);
        let i = 0;
        function sendNextWord() {
          if (i < words.length) {
            const word = words[i++];
            const chunk = {
              choices: [
                {
                  delta: {
                    content: word
                  }
                }
              ]
            };
            res.write(`data: ${JSON.stringify(chunk)}\n\n`);
            setTimeout(sendNextWord, 20); // 20ms delay
          } else {
            res.write('data: [DONE]\n\n');
            res.end();
          }
        }
        sendNextWord();
      } else {
        // Non-streaming response conforming to user requested format
        const responseJson = {
          id: "chatcmpl-localbridge",
          object: "chat.completion",
          created: Math.floor(Date.now() / 1000),
          model: "my-remote-model",
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content: responseText
              },
              finish_reason: "stop"
            }
          ]
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(responseJson));
      }
    });
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  }
});

server.listen(PORT, () => {
  console.log(`Mock LLM Server running at http://localhost:${PORT}`);
  console.log(`- Streaming Endpoint: http://localhost:${PORT}/chat/completions`);
  console.log(`- Non-Streaming Endpoint: http://localhost:${PORT}/chat/non-streamed`);
});
