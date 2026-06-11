import React, { useState, useEffect, useRef } from 'react';
import { Settings, Trash2, ShieldAlert, Sparkles, Send, FileCode, X, HelpCircle, Terminal, RefreshCw, History, Bot } from 'lucide-react';
import MessageList from './components/MessageList';
import MessageInput from './components/MessageInput';
import SettingsPanel from './components/SettingsPanel';
import HistoryPanel from './components/HistoryPanel';

// Acquire VS Code API
// @ts-ignore
const vscode = acquireVsCodeApi();

export interface ToolStatus {
  toolName: string;
  args: Record<string, any>;
  status: 'running' | 'success' | 'error';
  output?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tools?: ToolStatus[];
  isError?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
}

function App() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<string[]>([]);
  const [workspaceFiles, setWorkspaceFiles] = useState<string[]>([]);
  const [activeFile, setActiveFile] = useState<{ fileName: string; filePath: string }>({ fileName: '', filePath: '' });
  const [includeActiveFile, setIncludeActiveFile] = useState(true);
  const [isResponding, setIsResponding] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [activeTools, setActiveTools] = useState<ToolStatus[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  
  // Refs to prevent stale closure bugs in window event listener
  const conversationsRef = useRef(conversations);
  const activeConversationIdRef = useRef(activeConversationId);
  const hasInitialized = useRef(false);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  // Auto-scroll to bottom
  const scrollToBottom = (force = false) => {
    const container = listRef.current;
    if (!container) return;

    // Check if the user is at the bottom (within a threshold of 60px)
    const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight <= 60;

    if (force || isAtBottom) {
      setTimeout(() => {
        container.scrollTop = container.scrollHeight;
      }, 0);
    }
  };

  useEffect(() => {
    scrollToBottom(true);
  }, [activeConversationId]);

  useEffect(() => {
    scrollToBottom(false);
  }, [conversations, activeTools]);

  // Request workspace files on load and load saved state
  useEffect(() => {
    vscode.postMessage({ command: 'getWorkspaceFiles' });

    // Load saved conversation state if it exists
    const savedState = vscode.getState();
    if (savedState && savedState.conversations && savedState.conversations.length > 0) {
      setConversations(savedState.conversations);
      setActiveConversationId(savedState.activeConversationId || savedState.conversations[0].id);
    } else {
      // Start with a default conversation
      const initialId = Date.now().toString();
      setConversations([
        {
          id: initialId,
          title: 'New Chat',
          messages: []
        }
      ]);
      setActiveConversationId(initialId);
    }

    // Handle messages sent from Extension Host
    const handleMessageEvent = (event: MessageEvent) => {
      const message = event.data;
      switch (message.command) {
        case 'activeFileChanged':
          setActiveFile({
            fileName: message.fileName,
            filePath: message.filePath
          });
          break;
        case 'workspaceFiles':
          setWorkspaceFiles(message.files || []);
          break;
        case 'agentResponseStart':
          setIsResponding(true);
          // Add a new assistant message placeholder
          updateActiveConversationMessages(prev => [
            ...prev,
            {
              id: Date.now().toString(),
              role: 'assistant',
              content: '',
              tools: []
            }
          ]);
          setActiveTools([]);
          break;
        case 'agentResponseChunk':
          updateActiveConversationMessages(prev => {
            if (prev.length === 0) {
              return prev;
            }
            const updated = [...prev];
            const lastMsg = updated[updated.length - 1];
            if (lastMsg.role === 'assistant') {
              lastMsg.content += message.text;
            }
            return updated;
          });
          break;
        case 'agentResponseEnd':
          setIsResponding(false);
          break;
        case 'toolStatus':
          handleToolStatusUpdate(message.toolName, message.args, message.status, message.output);
          break;
        case 'agentError':
          setIsResponding(false);
          updateActiveConversationMessages(prev => [
            ...prev,
            {
              id: Date.now().toString(),
              role: 'assistant',
              content: message.message,
              isError: true
            }
          ]);
          break;
        case 'clearChatHistory':
          updateActiveConversationMessages([]);
          setActiveTools([]);
          break;
      }
    };

    window.addEventListener('message', handleMessageEvent);
    return () => window.removeEventListener('message', handleMessageEvent);
  }, []);

  // Save state to VS Code whenever conversations or activeConversationId changes
  useEffect(() => {
    if (conversations.length > 0) {
      hasInitialized.current = true;
      vscode.setState({
        conversations,
        activeConversationId
      });
    }
  }, [conversations, activeConversationId]);

  const activeConversation = conversations.find(c => c.id === activeConversationId);
  const messages = activeConversation ? activeConversation.messages : [];

  const updateActiveConversationMessages = (
    update: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])
  ) => {
    setConversations(prevConvos => {
      const currentId = activeConversationIdRef.current;
      if (!currentId) {
        return prevConvos;
      }

      return prevConvos.map(convo => {
        if (convo.id === currentId) {
          const newMessages = typeof update === 'function' ? update(convo.messages) : update;
          // Auto-generate title from the first user message if title is currently default
          let title = convo.title;
          if (title === 'New Chat' || title === 'Untitled Chat') {
            const firstUserMsg = newMessages.find(m => m.role === 'user');
            if (firstUserMsg) {
              title = firstUserMsg.content.trim().substring(0, 30);
              if (firstUserMsg.content.trim().length > 30) {
                title += '...';
              }
            }
          }
          return {
            ...convo,
            title,
            messages: newMessages
          };
        }
        return convo;
      });
    });
  };

  const handleToolStatusUpdate = (
    toolName: string,
    args: Record<string, any>,
    status: 'running' | 'success' | 'error',
    output?: string
  ) => {
    const updatedTool: ToolStatus = { toolName, args, status, output };

    // Update active running tools list
    setActiveTools(prev => {
      const idx = prev.findIndex(t => t.toolName === toolName && JSON.stringify(t.args) === JSON.stringify(args));
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = updatedTool;
        return copy;
      }
      return [...prev, updatedTool];
    });

    // Also attach tool history to the last assistant message
    updateActiveConversationMessages(prev => {
      if (prev.length === 0) {
        return prev;
      }
      const updated = [...prev];
      const lastMsg = updated[updated.length - 1];
      if (lastMsg.role === 'assistant') {
        const tools = lastMsg.tools || [];
        const idx = tools.findIndex(t => t.toolName === toolName && JSON.stringify(t.args) === JSON.stringify(args));
        if (idx > -1) {
          tools[idx] = updatedTool;
        } else {
          tools.push(updatedTool);
        }
        lastMsg.tools = tools;
      }
      return updated;
    });
  };

  const handleSendMessage = (text: string) => {
    if (!text.trim() || isResponding) {
      return;
    }

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text
    };

    const updatedHistory = [...messages, userMsg].map(m => ({
      role: m.role,
      content: m.content
    }));

    updateActiveConversationMessages(prev => [...prev, userMsg]);
    setInput('');

    // Send to extension host
    vscode.postMessage({
      command: 'sendMessage',
      text,
      history: updatedHistory,
      includeActiveFile,
      attachedFiles
    });

    // Clear attached files for next message context
    setAttachedFiles([]);
  };

  const startNewConversation = () => {
    const newId = Date.now().toString();
    const newConvo: Conversation = {
      id: newId,
      title: 'New Chat',
      messages: []
    };
    setConversations(prev => [newConvo, ...prev]);
    setActiveConversationId(newId);
  };

  const selectConversation = (id: string) => {
    setActiveConversationId(id);
  };

  const deleteConversation = (idToDel: string) => {
    setConversations(prev => {
      const filtered = prev.filter(c => c.id !== idToDel);
      // If we deleted the active conversation, switch to another one
      if (activeConversationIdRef.current === idToDel) {
        if (filtered.length > 0) {
          setActiveConversationId(filtered[0].id);
        } else {
          // If no conversations left, create a fresh new one
          const freshId = Date.now().toString();
          const freshConvo: Conversation = {
            id: freshId,
            title: 'New Chat',
            messages: []
          };
          setActiveConversationId(freshId);
          return [freshConvo];
        }
      }
      return filtered;
    });
  };

  const clearActiveChat = () => {
    updateActiveConversationMessages([]);
    setActiveTools([]);
  };

  const handleShortcutClick = (promptText: string) => {
    handleSendMessage(promptText);
  };

  const removeAttachedFile = (file: string) => {
    setAttachedFiles(prev => prev.filter(f => f !== file));
  };

  return (
    <div className="chat-container">
      {/* Settings Drawer */}
      <SettingsPanel
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        vscode={vscode}
      />

      {/* History Drawer */}
      <HistoryPanel
        isOpen={showHistory}
        onClose={() => setShowHistory(false)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={selectConversation}
        onDeleteConversation={deleteConversation}
        onNewConversation={startNewConversation}
      />

      {/* Header */}
      <div className="chat-header">
        <div className="chat-title-area">
          <div className="prassistant-icon-glow">
            <Sparkles size={11} color="white" />
          </div>
          <span className="chat-title">PRASSISTANT</span>
        </div>
        <div className="header-actions">
          <button className="icon-btn" title="Chat History" onClick={() => setShowHistory(true)}>
            <History size={15} />
          </button>
          <button className="icon-btn" title="Clear Active Chat" onClick={clearActiveChat}>
            <Trash2 size={15} />
          </button>
          <button className="icon-btn" title="Connection Settings" onClick={() => setShowSettings(true)}>
            <Settings size={15} />
          </button>
        </div>
      </div>

      {/* Chat Body */}
      {messages.length === 0 ? (
        <div className="welcome-container">
          <div className="welcome-logo-container">
            <Bot size={28} className="welcome-bot-icon" />
          </div>
          <h3 className="welcome-title">Ask Prassistant</h3>
          <p className="welcome-text">
            I can generate, edit, search, and explain code within your workspace. I can also execute terminal commands.
          </p>
          <div className="welcome-shortcuts">
            <div
              className="shortcut-card"
              onClick={() => handleShortcutClick('List all files in my workspace and explain its layout')}
            >
              <div className="shortcut-icon"><FileCode size={16} /></div>
              <div className="shortcut-details">
                <h4>Explore Workspace</h4>
                <p>List files and explain structure</p>
              </div>
            </div>
            <div
              className="shortcut-card"
              onClick={() => handleShortcutClick('Review the open file and look for bugs or optimization improvements')}
            >
              <div className="shortcut-icon"><ShieldAlert size={16} /></div>
              <div className="shortcut-details">
                <h4>Find Bugs</h4>
                <p>Review the active editor file</p>
              </div>
            </div>
            <div
              className="shortcut-card"
              onClick={() => handleShortcutClick('Run tests inside the project and fix any failures')}
            >
              <div className="shortcut-icon"><Terminal size={16} /></div>
              <div className="shortcut-details">
                <h4>Run & Fix tests</h4>
                <p>Execute tests and resolve errors</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div ref={listRef} className="message-list">
          <MessageList
            messages={messages}
            vscode={vscode}
            isResponding={isResponding}
          />
          {isResponding && activeTools.some(t => t.status === 'running') && (
            <div className="tool-badge running">
              <span className="pulse-dot"></span>
              Executing tool: {activeTools.find(t => t.status === 'running')?.toolName}...
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Chat Footer Input */}
      <div className="input-area">
        {/* Attached files container */}
        <div className="context-bar">
          {includeActiveFile && activeFile.fileName && (
            <span className="context-pill active-file" title={activeFile.filePath}>
              <FileCode size={11} style={{ marginRight: '2px' }} />
              active: {activeFile.fileName}
            </span>
          )}
          {attachedFiles.map(file => (
            <span className="context-pill" key={file} title={file}>
              {path.basename(file)}
              <span className="pill-remove" onClick={() => removeAttachedFile(file)}>
                <X size={10} style={{ marginLeft: '4px' }} />
              </span>
            </span>
          ))}
        </div>

        <MessageInput
          input={input}
          setInput={setInput}
          onSubmit={handleSendMessage}
          workspaceFiles={workspaceFiles}
          attachedFiles={attachedFiles}
          setAttachedFiles={setAttachedFiles}
          isResponding={isResponding}
          includeActiveFile={includeActiveFile}
          setIncludeActiveFile={setIncludeActiveFile}
          activeFileExists={!!activeFile.fileName}
        />
      </div>
    </div>
  );
}

// Simple path helper since standard path isn't fully available in browser
const path = {
  basename: (filepath: string) => {
    return filepath.split(/[\\/]/).pop() || filepath;
  }
};

export default App;
