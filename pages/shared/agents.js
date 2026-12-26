// AI coding agents as PhoneBox lists them: what they are called, their colour and mark, and what each state means.

const AGENTS = {      // name, colour, drawing
  claude: ['Claude Code', '#d97757', 'burst'],
  codex: ['Codex', 'rgb(var(--ink))', 'target'],
  cursor: ['Cursor', '#67e8f9', 'code'],
  grok: ['Grok', 'rgb(var(--ink))', 'bolt'],
  opencode: ['OpenCode', '#5eead4', 'terminal'],
  opencodego: ['OpenCode', '#5eead4', 'terminal'],
  antigravity: ['Antigravity', '#38bdf8', 'spark'],
  copilot: ['Copilot', '#bf5af2', 'code'],
  zai: ['Z.ai', '#4ade80', 'spark'],
  kimi: ['Kimi', '#f0abfc', 'moon'],
  kiro: ['Kiro', '#a78bfa', 'spark'],
  minimax: ['MiniMax', '#f472b6', 'spark'],
  vibe: ['Vibe', '#ff9f0a', 'terminal'],
  cline: ['Cline', '#7dd3fc', 'terminal'],
};
const agentLook = (id) => AGENTS[String(id || '').split('@')[0]] || [null, 'var(--indigo)', 'terminal'];
const agentName = (tool) => agentLook(tool)[0] || String(tool || '');
const isWorking = (status) => status === 'busy' || status === 'shell';
const sessionName = (session) => session.title || session.name || session.project || 'Session';

/** What there is to know about a session, as rows. Empty ones are left out where they are shown. */
const sessionFacts = (session) => [
  ['Project', session.project],
  ['Agent', agentName(session.tool)],
  ['Model', session.model],
  ['Last step', session.lastTool || session.activity],
  ['Tokens', session.totalTokens ? Number(session.totalTokens).toLocaleString('en-US') : ''],
  ['Context', session.contextPercent ? Math.round(session.contextPercent) + '% full' : ''],
];
