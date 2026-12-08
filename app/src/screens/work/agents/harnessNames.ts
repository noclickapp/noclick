// A harness by name, on the SDK's harness names (sdk is NoClick's own agent): what draws one (`harness.tsx`) and what
// only says one share these words, and the second needs nothing but them.
import type { HarnessName } from 'noclick';

/** Every harness, in the order Work lists them, with what it is in a line. */
export const HARNESSES: { id: HarnessName; note: string }[] = [
    { id: 'claude_code', note: 'Anthropic’s coding agent' },
    { id: 'codex', note: 'OpenAI’s coding agent' },
    { id: 'opencode', note: 'Open source, any model' },
    { id: 'hermes', note: 'Nous Research’s agent, with skills it writes itself' },
    { id: 'openclaw', note: 'The open personal assistant' },
    { id: 'antigravity', note: 'Google’s coding agent, on Gemini' },
    { id: 'sdk', note: 'NoClick’s own agent, quickest to answer' },
];

const LABEL: Record<HarnessName, string> = { sdk: 'NoClick agent', claude_code: 'Claude Code', codex: 'Codex', opencode: 'OpenCode', hermes: 'Hermes', openclaw: 'OpenClaw', antigravity: 'Antigravity' };

/** "Claude Code", "NoClick agent". */
export const harnessLabel = (harness: HarnessName) => LABEL[harness] ?? harness;
/** As a sentence names it: "NoClick’s own agent" for sdk. */
export const harnessName = (harness: HarnessName) => (harness === 'sdk' ? 'NoClick’s own agent' : harnessLabel(harness));
