import React from 'react';
import { X, Plus, MessageSquare, Trash2 } from 'lucide-react';
import { Conversation } from '../App';

interface HistoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onNewConversation: () => void;
}

const HistoryPanel: React.FC<HistoryPanelProps> = ({
  isOpen,
  onClose,
  conversations,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  onNewConversation,
}) => {
  return (
    <div className={`settings-drawer ${isOpen ? 'open' : ''}`} style={{ zIndex: 110 }}>
      {/* Header */}
      <div className="chat-header" style={{ padding: '0 0 12px 0', background: 'transparent' }}>
        <div className="chat-title-area">
          <MessageSquare size={16} className="shortcut-icon" />
          <span style={{ fontWeight: 600, fontSize: '13px' }}>Chat History</span>
        </div>
        <button className="icon-btn" onClick={onClose} title="Close History">
          <X size={16} />
        </button>
      </div>

      {/* New Conversation Button */}
      <button
        className="btn-primary"
        onClick={() => {
          onNewConversation();
          onClose();
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          padding: '8px 12px',
          width: '100%',
          fontWeight: 600,
          background: 'var(--prassistant-gradient)',
          color: 'white',
          border: 'none',
          borderRadius: '6px',
          cursor: 'pointer',
          boxShadow: '0 4px 12px rgba(171, 121, 252, 0.2)'
        }}
      >
        <Plus size={16} />
        <span>New Chat</span>
      </button>

      {/* List of Conversations */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, overflowY: 'auto', marginTop: '10px' }}>
        {conversations.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px', color: 'var(--vscode-descriptionForeground)', fontSize: '12px' }}>
            No chat history yet. Start a new conversation!
          </div>
        ) : (
          conversations.map((convo) => {
            const isActive = convo.id === activeConversationId;
            return (
              <div
                key={convo.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  background: isActive ? 'rgba(171, 121, 252, 0.12)' : 'rgba(255,255,255,0.02)',
                  border: `1px solid ${isActive ? 'rgba(171, 121, 252, 0.3)' : 'rgba(255,255,255,0.04)'}`,
                  cursor: 'pointer',
                  transition: 'background 0.2s ease, border-color 0.2s ease',
                  userSelect: 'none'
                }}
                onClick={() => {
                  onSelectConversation(convo.id);
                  onClose();
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
                  <MessageSquare size={13} style={{ opacity: 0.6, color: isActive ? 'var(--prassistant-purple)' : 'currentColor', flexShrink: 0 }} />
                  <span
                    style={{
                      fontSize: '12px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      color: isActive ? 'var(--vscode-foreground)' : 'var(--vscode-sideBar-foreground)',
                      fontWeight: isActive ? 600 : 400
                    }}
                  >
                    {convo.title || 'Untitled Chat'}
                  </span>
                </div>
                <button
                  className="icon-btn"
                  title="Delete Conversation"
                  style={{ padding: '4px', opacity: 0.6 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteConversation(convo.id);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default HistoryPanel;
