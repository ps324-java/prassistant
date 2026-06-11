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
exports.AgentExecutor = exports.parseToolCalls = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs/promises"));
const child_process_1 = require("child_process");
/**
 * Parses XML-like tool call tags from the LLM text.
 * Syntax:
 * <tool_call name="tool_name">
 *   <arg name="param1">val1</arg>
 * </tool_call>
 */
function parseToolCalls(text) {
    const toolCalls = [];
    const toolCallRegex = /<tool_call\s+name="([^"]+)"\s*>([\s\S]*?)<\/tool_call>/g;
    let match;
    while ((match = toolCallRegex.exec(text)) !== null) {
        const name = match[1];
        const body = match[2];
        const raw = match[0];
        const args = {};
        const argRegex = /<arg\s+name="([^"]+)"\s*>([\s\S]*?)<\/arg>/g;
        let argMatch;
        while ((argMatch = argRegex.exec(body)) !== null) {
            const argName = argMatch[1];
            let argVal = argMatch[2].trim();
            // Unwrap CDATA if present
            if (argVal.startsWith('<![CDATA[') && argVal.endsWith(']]>')) {
                argVal = argVal.substring(9, argVal.length - 3);
            }
            args[argName] = argVal;
        }
        toolCalls.push({ name, args, raw });
    }
    return toolCalls;
}
exports.parseToolCalls = parseToolCalls;
class AgentExecutor {
    constructor(workspaceRoot) {
        this.workspaceRoot = workspaceRoot;
        this.outputChannel = vscode.window.createOutputChannel('Prassistant Agent');
    }
    /**
     * Main entrypoint to execute a parsed tool call.
     */
    async execute(tool) {
        try {
            this.outputChannel.appendLine(`[Tool Call] Executing: ${tool.name}`);
            switch (tool.name) {
                case 'list_files':
                    return await this.listFiles();
                case 'read_file':
                    return await this.readFile(tool.args['path']);
                case 'write_file':
                    return await this.writeFile(tool.args['path'], tool.args['content']);
                case 'patch_file':
                    return await this.patchFile(tool.args['path'], tool.args['search'], tool.args['replace']);
                case 'grep_search':
                    return await this.grepSearch(tool.args['query']);
                case 'execute_command':
                    return await this.executeCommand(tool.args['command']);
                default:
                    return `Error: Unknown tool "${tool.name}"`;
            }
        }
        catch (err) {
            this.outputChannel.appendLine(`[Tool Error] ${err.message || err}`);
            return `Error executing tool "${tool.name}": ${err.message || err}`;
        }
    }
    /**
     * Safely resolves a path and throws if it tries to escape the workspace bounds.
     */
    resolveSafePath(filePath) {
        if (!filePath) {
            throw new Error('Path argument is missing.');
        }
        const resolved = path.resolve(this.workspaceRoot, filePath);
        const relative = path.relative(this.workspaceRoot, resolved);
        if (relative.startsWith('..') || path.isAbsolute(relative)) {
            throw new Error(`Permission denied: Path "${filePath}" escapes the workspace boundary.`);
        }
        return resolved;
    }
    /**
     * Tool: list_files
     */
    async listFiles() {
        const files = [];
        const scan = async (dir) => {
            const entries = await fs.readdir(dir, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                const relPath = path.relative(this.workspaceRoot, fullPath);
                // Filter patterns
                if (entry.name === 'node_modules' ||
                    entry.name === '.git' ||
                    entry.name === 'out' ||
                    entry.name === '.vscode-test' ||
                    entry.name === 'dist' ||
                    entry.name === 'build') {
                    continue;
                }
                if (entry.isDirectory()) {
                    await scan(fullPath);
                }
                else {
                    files.push(relPath);
                }
            }
        };
        await scan(this.workspaceRoot);
        if (files.length === 0) {
            return 'Workspace is empty.';
        }
        return files.join('\n');
    }
    /**
     * Tool: read_file
     */
    async readFile(relPath) {
        const target = this.resolveSafePath(relPath);
        const content = await fs.readFile(target, 'utf-8');
        return content;
    }
    /**
     * Tool: write_file (writes file directly)
     */
    async writeFile(relPath, content) {
        const target = this.resolveSafePath(relPath);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, content, 'utf-8');
        return `Success: File "${relPath}" written successfully.`;
    }
    /**
     * Tool: patch_file (applies patch directly)
     */
    async patchFile(relPath, search, replace) {
        const target = this.resolveSafePath(relPath);
        const content = await fs.readFile(target, 'utf-8');
        if (!content.includes(search)) {
            return `Error: Could not locate the exact search block in "${relPath}". Ensure search string matches indentation and newlines exactly.`;
        }
        const newContent = content.replace(search, replace);
        await fs.writeFile(target, newContent, 'utf-8');
        return `Success: File "${relPath}" patched successfully.`;
    }
    /**
     * Tool: grep_search
     */
    async grepSearch(query) {
        const results = [];
        const scan = async (dir) => {
            const entries = await fs.readdir(dir, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                const relPath = path.relative(this.workspaceRoot, fullPath);
                if (entry.name === 'node_modules' ||
                    entry.name === '.git' ||
                    entry.name === 'out' ||
                    entry.name === 'dist' ||
                    entry.name === 'build') {
                    continue;
                }
                if (entry.isDirectory()) {
                    await scan(fullPath);
                }
                else {
                    const content = await fs.readFile(fullPath, 'utf-8');
                    const lines = content.split('\n');
                    lines.forEach((line, index) => {
                        if (line.includes(query)) {
                            results.push(`${relPath}:${index + 1}: ${line.trim()}`);
                        }
                    });
                }
            }
        };
        await scan(this.workspaceRoot);
        if (results.length === 0) {
            return `No matches found for "${query}".`;
        }
        return results.slice(0, 50).join('\n'); // limit to top 50 matches
    }
    async executeCommand(command) {
        const approval = await vscode.window.showWarningMessage(`Prassistant wants to run a shell command:\n\n${command}\n\nDo you want to allow this?`, { modal: true }, 'Allow', 'Deny');
        if (approval !== 'Allow') {
            this.outputChannel.appendLine(`[Shell Command] Execution denied by user: ${command}`);
            return 'Error: Shell command execution denied by user.';
        }
        this.outputChannel.show(true);
        this.outputChannel.appendLine(`[Shell Command] Executing: ${command}`);
        return new Promise((resolve) => {
            (0, child_process_1.exec)(command, { cwd: this.workspaceRoot }, (error, stdout, stderr) => {
                let result = '';
                if (stdout) {
                    result += `[STDOUT]\n${stdout}\n`;
                    this.outputChannel.append(stdout);
                }
                if (stderr) {
                    result += `[STDERR]\n${stderr}\n`;
                    this.outputChannel.append(stderr);
                }
                if (error) {
                    result += `[EXIT CODE] ${error.code}\n`;
                    this.outputChannel.appendLine(`[Command Error] Exit code: ${error.code}`);
                }
                resolve(result || 'Command finished with empty output.');
            });
        });
    }
}
exports.AgentExecutor = AgentExecutor;
//# sourceMappingURL=agentExecutor.js.map