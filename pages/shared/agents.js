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

// ---- where a session works. PhoneBox knows the last folder only, the helper adds the repository and its branch.

let checkouts = {};
if (CONFIG.branches) onPush('checkouts', (found) => { checkouts = found || {}; });
const checkoutOf = (session) => checkouts[session.pid] || {};
const projectOf = (session) => checkoutOf(session).repo || session.project;
/** While PhoneBox keeps the titles of OpenCode's sessions to itself, it calls them by the last six characters of their id. */
const isIdOnly = ({ id, name }) => id !== name && String(id).slice(-6) === name;
const sessionName = (session) => session.title || (session.name !== session.project && !isIdOnly(session) && session.name) || projectOf(session) || say('Session');

/** The branch, when it tells something: "main" does only where another session works on the same project. */
function branchOf(session, all) {
  const { repo, branch } = checkoutOf(session);
  const plain = ['main', 'master', 'trunk'].includes(branch) && !all.some((other) => other !== session && checkoutOf(other).repo === repo);
  return plain ? '' : branch;
}

/** What there is to know about a session, as rows. Empty ones are left out where they are shown. */
const sessionFacts = (session) => [
  [say('Project'), projectOf(session)],
  [say('Branch'), checkoutOf(session).branch],
  [say('Folder'), (checkoutOf(session).folder || '').replace(/^.*(?=.{43}$)/, '…')],      // its end says more than its start
  [say('Agent'), agentName(session.tool)],
  [say('Session'), !session.title && isIdOnly(session) ? session.name : ''],      // tells two in one project apart
  [say('Model'), session.model],
  [say('Last step'), session.lastTool || session.activity],
  [say('Tokens'), session.totalTokens ? Number(session.totalTokens).toLocaleString('en-US') : ''],
  [say('Context'), session.contextPercent ? say('{}% full', Math.round(session.contextPercent)) : ''],
];
