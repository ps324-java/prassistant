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
Object.defineProperty(exports, "__esModule", { value: true });
exports.deactivate = exports.activate = void 0;
const vscode = __importStar(require("vscode"));
const webviewProvider_1 = require("./webviewProvider");
function activate(context) {
    console.log('Prassistant Extension is now active!');
    const provider = new webviewProvider_1.PrassistantWebviewProvider(context.extensionUri);
    // Register the sidebar Webview View with retainContextWhenHidden to preserve state
    context.subscriptions.push(vscode.window.registerWebviewViewProvider(webviewProvider_1.PrassistantWebviewProvider.viewType, provider, {
        webviewOptions: {
            retainContextWhenHidden: true
        }
    }));
    // Command: Clear Chat History
    context.subscriptions.push(vscode.commands.registerCommand('prassistant.clearHistory', () => {
        // Broadcast clear history message to the webview view
        vscode.commands.executeCommand('workbench.view.extension.prassistant-sidebar');
        vscode.window.showInformationMessage('Prassistant: Chat history cleared.');
        vscode.commands.executeCommand('prassistant.focusChat');
        // Post to webview
        const view = provider._view;
        if (view) {
            view.webview.postMessage({ command: 'clearChatHistory' });
        }
    }));
    // Command: Focus Chat Sidebar
    context.subscriptions.push(vscode.commands.registerCommand('prassistant.focusChat', () => {
        vscode.commands.executeCommand('workbench.view.extension.prassistant-sidebar');
    }));
}
exports.activate = activate;
function deactivate() { }
exports.deactivate = deactivate;
//# sourceMappingURL=extension.js.map