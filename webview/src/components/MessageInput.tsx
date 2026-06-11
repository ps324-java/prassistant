import React, { useState, useRef, useEffect } from 'react';
import { Send, FilePlus, ChevronUp, FileCode } from 'lucide-react';

interface MessageInputProps {
  input: string;
  setInput: (val: string) => void;
  onSubmit: (text: string) => void;
  workspaceFiles: string[];
  attachedFiles: string[];
  setAttachedFiles: React.Dispatch<React.SetStateAction<string[]>>;
  isResponding: boolean;
  includeActiveFile: boolean;
  setIncludeActiveFile: (val: boolean) => void;
  activeFileExists: boolean;
}

const MessageInput: React.FC<MessageInputProps> = ({
  input,
  setInput,
  onSubmit,
  workspaceFiles,
  attachedFiles,
  setAttachedFiles,
  isResponding,
  includeActiveFile,
  setIncludeActiveFile,
  activeFileExists
}) => {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionQuery, setSuggestionQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const suggestionListRef = useRef<HTMLDivElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [input]);

  // Handle autocomplete matching
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setInput(value);

    // Detect @ symbol for file attachment autocomplete
    const words = value.split(/\s/);
    const lastWord = words[words.length - 1];

    if (lastWord.startsWith('@')) {
      const query = lastWord.substring(1).toLowerCase();
      setSuggestionQuery(query);

      // Filter files
      const filtered = workspaceFiles.filter(
        file => file.toLowerCase().includes(query) && !attachedFiles.includes(file)
      ).slice(0, 8); // show max 8

      setSuggestions(filtered);
      setShowSuggestions(filtered.length > 0);
      setSelectedIndex(0);
    } else {
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (file: string) => {
    const words = input.split(/\s/);
    words.pop(); // Remove the "@query" word
    const baseText = words.join(' ');
    const newText = baseText ? `${baseText} ` : '';

    setInput(newText);
    setAttachedFiles(prev => [...prev, file]);
    setShowSuggestions(false);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showSuggestions) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % suggestions.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + suggestions.length) % suggestions.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        selectSuggestion(suggestions[selectedIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowSuggestions(false);
      }
      return;
    }

    // Standard message submit
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSubmit = () => {
    if (input.trim() && !isResponding) {
      onSubmit(input);
    }
  };

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {/* Autocomplete Popup */}
      {showSuggestions && (
        <div
          ref={suggestionListRef}
          style={{
            position: 'absolute',
            bottom: '100%',
            left: 0,
            right: 0,
            background: 'var(--vscode-dropdown-background, #252526)',
            border: '1px solid var(--vscode-dropdown-border, rgba(255,255,255,0.1))',
            borderRadius: '6px',
            marginBottom: '4px',
            maxHeight: '180px',
            overflowY: 'auto',
            zIndex: 1000,
            boxShadow: '0 -4px 15px rgba(0,0,0,0.2)'
          }}
        >
          <div style={{ padding: '6px 10px', fontSize: '10px', color: 'var(--vscode-descriptionForeground)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            ATTACH FILE CONTEXT
          </div>
          {suggestions.map((file, index) => (
            <div
              key={file}
              onClick={() => selectSuggestion(file)}
              style={{
                padding: '6px 12px',
                cursor: 'pointer',
                fontSize: '12px',
                color: index === selectedIndex ? 'var(--vscode-quickInputList-focusForeground, #fff)' : 'var(--vscode-foreground)',
                background: index === selectedIndex ? 'var(--vscode-quickInputList-focusBackground, rgba(171, 121, 252, 0.2))' : 'transparent',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <FileCode size={13} style={{ opacity: 0.7 }} />
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {file}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Input container */}
      <div className="input-container">
        <textarea
          ref={textareaRef}
          className="chat-input"
          placeholder="Ask a question or type @ to attach files..."
          rows={1}
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={isResponding}
        />
        <div className="input-controls">
          {activeFileExists && (
            <button
              className={`icon-btn ${includeActiveFile ? 'active' : ''}`}
              title="Toggle active editor file context"
              style={{
                color: includeActiveFile ? 'var(--prassistant-purple)' : 'var(--vscode-icon-foreground)',
                opacity: includeActiveFile ? 1 : 0.5
              }}
              onClick={() => setIncludeActiveFile(!includeActiveFile)}
            >
              <FileCode size={16} />
            </button>
          )}
          <button
            className="icon-btn"
            title="Send Message"
            style={{
              color: input.trim() && !isResponding ? 'var(--prassistant-purple)' : 'var(--vscode-icon-foreground)',
              opacity: input.trim() && !isResponding ? 1 : 0.4
            }}
            onClick={handleSubmit}
            disabled={!input.trim() || isResponding}
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default MessageInput;
