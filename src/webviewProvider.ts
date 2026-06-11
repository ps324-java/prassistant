import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { getSystemPrompt } from './systemPrompt';
import { LLMClient, ChatMessage } from './llmClient';
import { AgentExecutor, parseToolCalls } from './agentExecutor';

export class PrassistantWebviewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'prassistant.chatView';
  private _view?: vscode.WebviewView;
  private llmClient: LLMClient;
  private agentExecutor: AgentExecutor;

  constructor(private readonly extensionUri: vscode.Uri) {
    this.llmClient = new LLMClient();
    this.agentExecutor = new AgentExecutor(vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '');
  }

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, 'out'),
        vscode.Uri.joinPath(this.extensionUri, 'media')
      ]
    };

    webviewView.webview.html = this.getHtmlForWebview(webviewView.webview);

    // Listen for incoming messages from webview
    webviewView.webview.onDidReceiveMessage(async (message) => {
      switch (message.command) {
        case 'sendMessage':
          await this.handleUserMessage(message.text, message.history, message.includeActiveFile, message.attachedFiles);
          break;
        case 'getWorkspaceFiles':
          await this.handleGetWorkspaceFiles();
          break;
        case 'insertAtCursor':
          this.insertAtCursor(message.text);
          break;
        case 'createNewFile':
          this.createNewFile(message.text);
          break;
        case 'openSettings':
          vscode.commands.executeCommand('workbench.action.openSettings', 'prassistant');
          break;
      }
    });

    // Notify webview of active editor changes
    vscode.window.onDidChangeActiveTextEditor(() => {
      this.sendActiveFileInfo();
    });

    // Send initial active editor info
    this.sendActiveFileInfo();
  }

  /**
   * Reads the compiled React webview index.html and translates relative links to VS Code URIs.
   */
  private getHtmlForWebview(webview: vscode.Webview): string {
    const htmlPath = path.join(this.extensionUri.fsPath, 'out', 'webview', 'index.html');
    if (!fs.existsSync(htmlPath)) {
      return `
        <!DOCTYPE html>
        <html>
        <body style="padding: 20px; color: red;">
          <h3>Webview asset build not found!</h3>
          <p>Please compile the extension using <code>npm run compile</code></p>
        </body>
        </html>
      `;
    }

    let html = fs.readFileSync(htmlPath, 'utf8');

    const replaceAsset = (rawTag: string, attr: string, relPath: string) => {
      const fileUri = vscode.Uri.file(path.join(this.extensionUri.fsPath, 'out', 'webview', relPath));
      const webviewUri = webview.asWebviewUri(fileUri);
      return `${attr}="${webviewUri}"`;
    };

    html = html.replace(/(src)="\.\/([^"]+)"/g, (match, attr, relPath) => replaceAsset(match, attr, relPath));
    html = html.replace(/(href)="\.\/([^"]+)"/g, (match, attr, relPath) => replaceAsset(match, attr, relPath));

    return html;
  }

  /**
   * Sends info about the currently active open editor tab to the webview UI.
   */
  private sendActiveFileInfo() {
    if (!this._view) {
      return;
    }
    const activeEditor = vscode.window.activeTextEditor;
    if (activeEditor) {
      const filePath = vscode.workspace.asRelativePath(activeEditor.document.uri);
      this._view.webview.postMessage({
        command: 'activeFileChanged',
        fileName: path.basename(filePath),
        filePath: filePath,
      });
    } else {
      this._view.webview.postMessage({
        command: 'activeFileChanged',
        fileName: '',
        filePath: '',
      });
    }
  }

  /**
   * Responds to user request for workspace files (pills selector autocomplete)
   */
  private async handleGetWorkspaceFiles() {
    if (!this._view) {
      return;
    }
    try {
      const files = await vscode.workspace.findFiles('**/*', '**/node_modules/**');
      const fileList = files.map(f => vscode.workspace.asRelativePath(f));
      this._view.webview.postMessage({
        command: 'workspaceFiles',
        files: fileList
      });
    } catch (err) {
      console.error(err);
    }
  }

  /**
   * Inserts text snippet directly at current active cursor
   */
  private insertAtCursor(text: string) {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      editor.edit(editBuilder => {
        editBuilder.insert(editor.selection.active, text);
      });
    } else {
      vscode.window.showInformationMessage('Please open a code editor file first.');
    }
  }

  /**
   * Creates a new unsaved document with the given content
   */
  private async createNewFile(text: string) {
    const doc = await vscode.workspace.openTextDocument({
      content: text,
      language: 'typescript'
    });
    await vscode.window.showTextDocument(doc);
  }

  /**
   * Core ReAct agent execution loop. Runs recursively if LLM calls workspace tools.
   */
  private async handleUserMessage(
    userText: string,
    history: ChatMessage[],
    includeActiveFile: boolean,
    attachedFiles: string[]
  ) {
    if (!this._view) {
      return;
    }

    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '';
    let activeFileContent = '';
    let activeFilePath = '';

    const activeEditor = vscode.window.activeTextEditor;
    if (activeEditor && includeActiveFile) {
      activeFilePath = vscode.workspace.asRelativePath(activeEditor.document.uri);
      activeFileContent = activeEditor.document.getText();
    }

    // 1. Compile prompt context
    let contextPrompt = '';
    
    // Inject active file context
    if (activeFilePath && activeFileContent) {
      contextPrompt += `--- FILE: ${activeFilePath} ---\n${activeFileContent}\n--- END OF FILE ---\n\n`;
    }

    // Inject manual file attachments
    for (const relPath of attachedFiles) {
      // Don't duplicate active file
      if (relPath === activeFilePath) {
        continue;
      }
      try {
        const fileUri = vscode.Uri.file(path.join(workspaceRoot, relPath));
        const document = await vscode.workspace.openTextDocument(fileUri);
        contextPrompt += `--- FILE: ${relPath} ---\n${document.getText()}\n--- END OF FILE ---\n\n`;
      } catch (e) {
        console.error(`Failed to read attached file ${relPath}:`, e);
      }
    }

    // 2. Build system instruction
    const systemPromptText = getSystemPrompt(workspaceRoot, activeFilePath);
    
    const formattedHistory: ChatMessage[] = [
      { role: 'system', content: systemPromptText },
      ...history
    ];

    // Append context + user text to the last user message in our payload
    const lastUserMsg = formattedHistory[formattedHistory.length - 1];
    if (lastUserMsg && lastUserMsg.role === 'user') {
      lastUserMsg.content = `${contextPrompt}${userText}`;
    }

    // Begin Agent Loop
    await this.runAgentLoop(formattedHistory);
  }

  private async runAgentLoop(messages: ChatMessage[]) {
    if (!this._view) {
      return;
    }

    let fullOutputText = '';
    this._view.webview.postMessage({ command: 'agentResponseStart' });

    const runChatPromise = () => new Promise<string>((resolve, reject) => {
      this.llmClient.chat(
        messages,
        (chunk) => {
          fullOutputText += chunk;
          this._view?.webview.postMessage({ command: 'agentResponseChunk', text: chunk });
        },
        (completeText) => {
          resolve(completeText);
        },
        (error) => {
          reject(error);
        }
      );
    });

    try {
      const responseText = await runChatPromise();
      this._view.webview.postMessage({ command: 'agentResponseEnd', fullText: responseText });

      // Parse XML tool calls
      const toolCalls = parseToolCalls(responseText);
      if (toolCalls.length > 0) {
        const nextMessages = [...messages, { role: 'assistant' as const, content: responseText }];

        for (const tool of toolCalls) {
          // Tell webview we're starting a tool
          this._view.webview.postMessage({
            command: 'toolStatus',
            toolName: tool.name,
            args: tool.args,
            status: 'running',
          });

          // Run tool
          const output = await this.agentExecutor.execute(tool);

          // Tell webview tool finished
          const status = output.startsWith('Error') ? 'error' : 'success';
          this._view.webview.postMessage({
            command: 'toolStatus',
            toolName: tool.name,
            args: tool.args,
            status: status,
            output: output
          });

          // Inject tool response
          const toolResponseText = `<tool_response name="${tool.name}" success="${status === 'success'}">\n${output}\n</tool_response>`;
          nextMessages.push({ role: 'user' as const, content: toolResponseText });
        }

        // Recurse agent loop with tool outputs
        await this.runAgentLoop(nextMessages);
      }
    } catch (err: any) {
      this._view.webview.postMessage({
        command: 'agentError',
        message: err.message || 'Error contacting LLM API'
      });
    }
  }
}
