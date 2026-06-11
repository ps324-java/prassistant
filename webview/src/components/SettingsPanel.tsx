import React from 'react';
import { X, ExternalLink, HelpCircle, Server, ToggleLeft } from 'lucide-react';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  vscode: any;
}

const SettingsPanel: React.FC<SettingsPanelProps> = ({ isOpen, onClose, vscode }) => {
  const handleOpenSettings = () => {
    vscode.postMessage({ command: 'openSettings' });
  };

  return (
    <div className={`settings-drawer ${isOpen ? 'open' : ''}`}>
      <div className="chat-header" style={{ padding: '0 0 12px 0', background: 'transparent' }}>
        <div className="chat-title-area">
          <Server size={16} className="shortcut-icon" />
          <span style={{ fontWeight: 600, fontSize: '13px' }}>Connection Settings</span>
        </div>
        <button className="icon-btn" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1 }}>
        <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <p style={{ margin: '0 0 8px 0', fontWeight: 600, fontSize: '11px', color: 'var(--vscode-descriptionForeground)' }}>API ARCHITECTURE</p>
          <span style={{ fontSize: '12px', lineHeight: '1.4', display: 'block' }}>
            This Prassistant is configured to run requests through your custom local endpoints. It uses standard HTTP headers and JSON bodies.
          </span>
        </div>

        <div className="settings-section">
          <span className="settings-label">Streaming URL</span>
          <div className="settings-input" style={{ fontSize: '11px', fontFamily: 'monospace', opacity: 0.8 }}>
            http://localhost:5000/v1/v1/chat/completions
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-label">Non-Streaming URL</span>
          <div className="settings-input" style={{ fontSize: '11px', fontFamily: 'monospace', opacity: 0.8 }}>
            http://localhost:5000/v1/v1/chat/non-streamed
          </div>
        </div>

        <div className="settings-section">
          <span className="settings-label">Integration Mode</span>
          <span style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ToggleLeft size={16} color="var(--prassistant-purple)" />
            Auto-switch based on streaming toggle
          </span>
        </div>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            className="btn-primary"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '8px',
              fontSize: '12px'
            }}
            onClick={handleOpenSettings}
          >
            Configure in VS Code Settings
            <ExternalLink size={13} />
          </button>
          <span style={{ fontSize: '10px', textAlign: 'center', color: 'var(--vscode-descriptionForeground)' }}>
            Modify endpoints, API keys, systems prompts, or model parameters.
          </span>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel;
