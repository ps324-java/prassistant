import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, CornerDownLeft, FilePlus, ChevronDown, ChevronRight, CheckCircle, AlertTriangle, Loader, Terminal } from 'lucide-react';
import { ChatMessage, ToolStatus } from '../App';

interface MessageListProps {
  messages: ChatMessage[];
  vscode: any;
  isResponding: boolean;
}

const stripToolCalls = (text: string) => {
  if (!text) return '';
  return text.replace(/<tool_call[\s\S]*?<\/tool_call>/gi, '').replace(/\n{3,}/g, '\n\n').trim();
};

const MessageList: React.FC<MessageListProps> = ({ messages, vscode, isResponding }) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {messages.map((msg) => (
        <div key={msg.id} className={`message-wrapper ${msg.role}`}>
          <div className={`message-header ${msg.role === 'assistant' ? 'assistant-header' : ''}`}>
            {msg.role === 'user' ? 'You' : 'Prassistant'}
          </div>
          <div className="message-bubble" style={{ borderLeft: msg.isError ? '3px solid #ef4444' : undefined }}>
            <div className="markdown-content">
              {msg.role === 'assistant' && msg.content === '' ? (
                <div className="thinking-indicator">
                  <span className="thinking-dot"></span>
                  <span className="thinking-dot"></span>
                  <span className="thinking-dot"></span>
                </div>
              ) : (
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    code({ node, inline, className, children, ...props }) {
                      const match = /language-(\w+)/.exec(className || '');
                      const codeVal = String(children).replace(/\n$/, '');
                      return !inline && match ? (
                        <CodeBlock
                          language={match[1]}
                          value={codeVal}
                          vscode={vscode}
                        />
                      ) : (
                        <code className={className} {...props}>
                          {children}
                        </code>
                      );
                    }
                  }}
                >
                  {msg.role === 'assistant' ? stripToolCalls(msg.content) : msg.content}
                </ReactMarkdown>
              )}
            </div>

            {/* Render tools run in this turn */}
            {msg.tools && msg.tools.length > 0 && (
              <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {msg.tools.map((tool, index) => (
                  <ToolExecutionBadge key={index} tool={tool} />
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

// CODE BLOCK SUB-COMPONENT WITH IDE INTERACTIONS
interface CodeBlockProps {
  language: string;
  value: string;
  vscode: any;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ language, value, vscode }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleInsert = () => {
    vscode.postMessage({ command: 'insertAtCursor', text: value });
  };

  const handleNewFile = () => {
    vscode.postMessage({ command: 'createNewFile', text: value });
  };

  return (
    <div className="code-block-wrapper">
      <div className="code-block-header">
        <span>{language}</span>
        <div className="code-block-actions">
          <button className="code-btn" onClick={handleInsert} title="Insert at cursor">
            <CornerDownLeft size={12} />
            <span>Insert</span>
          </button>
          <button className="code-btn" onClick={handleNewFile} title="Open in new document">
            <FilePlus size={12} />
            <span>New File</span>
          </button>
          <button className="code-btn" onClick={handleCopy} title="Copy to clipboard">
            <Copy size={12} />
            <span>{copied ? 'Copied!' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <pre>
        <code>{value}</code>
      </pre>
    </div>
  );
};

// TOOL LOG DETAILS DISPLAY WITH ACCORDION
interface ToolBadgeProps {
  tool: ToolStatus;
}

const ToolExecutionBadge: React.FC<ToolBadgeProps> = ({ tool }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const getStatusColor = () => {
    if (tool.status === 'running') {
      return 'running';
    }
    if (tool.status === 'success') {
      return 'success';
    }
    return 'error';
  };

  const getStatusIcon = () => {
    if (tool.status === 'running') {
      return <span className="pulse-dot"></span>;
    }
    if (tool.status === 'success') {
      return <CheckCircle size={12} />;
    }
    return <AlertTriangle size={12} />;
  };

  const formatArgs = () => {
    if (!tool.args || Object.keys(tool.args).length === 0) {
      return '';
    }
    return Object.entries(tool.args)
      .map(([k, v]) => `${k}: "${v.length > 30 ? v.substring(0, 30) + '...' : v}"`)
      .join(', ');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div
        className={`tool-badge ${getStatusColor()}`}
        style={{ cursor: tool.output ? 'pointer' : 'default', userSelect: 'none' }}
        onClick={() => tool.output && setIsExpanded(!isExpanded)}
      >
        {getStatusIcon()}
        <span>
          {tool.toolName} ({formatArgs()})
        </span>
        {tool.output && (
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
            {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </span>
        )}
      </div>
      {isExpanded && tool.output && (
        <pre
          style={{
            margin: '2px 0 6px 0',
            padding: '8px',
            background: 'rgba(0,0,0,0.2)',
            border: '1px solid rgba(255,255,255,0.05)',
            borderTop: 'none',
            borderRadius: '0 0 6px 6px',
            fontSize: '11px',
            maxHeight: '120px',
            overflowY: 'auto',
            whiteSpace: 'pre-wrap',
            fontFamily: 'monospace',
            color: 'var(--vscode-descriptionForeground, #999)'
          }}
        >
          {tool.output}
        </pre>
      )}
    </div>
  );
};

export default MessageList;
