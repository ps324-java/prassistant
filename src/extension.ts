import * as vscode from 'vscode';
import { PrassistantWebviewProvider } from './webviewProvider';

export function activate(context: vscode.ExtensionContext) {
  console.log('Prassistant Extension is now active!');

  const provider = new PrassistantWebviewProvider(context.extensionUri);

  // Register the sidebar Webview View with retainContextWhenHidden to preserve state
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      PrassistantWebviewProvider.viewType,
      provider,
      {
        webviewOptions: {
          retainContextWhenHidden: true
        }
      }
    )
  );

  // Command: Clear Chat History
  context.subscriptions.push(
    vscode.commands.registerCommand('prassistant.clearHistory', () => {
      // Broadcast clear history message to the webview view
      vscode.commands.executeCommand('workbench.view.extension.prassistant-sidebar');
      
      vscode.window.showInformationMessage('Prassistant: Chat history cleared.');
      
      vscode.commands.executeCommand('prassistant.focusChat');
      
      // Post to webview
      const view = (provider as any)._view;
      if (view) {
        view.webview.postMessage({ command: 'clearChatHistory' });
      }
    })
  );

  // Command: Focus Chat Sidebar
  context.subscriptions.push(
    vscode.commands.registerCommand('prassistant.focusChat', () => {
      vscode.commands.executeCommand('workbench.view.extension.prassistant-sidebar');
    })
  );
}

export function deactivate() {}
