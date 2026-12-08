// The node type an agent's harness is drawn as (`agent:claude-code`, …), for its mark: on its own, so a module that only
// names one loads no drawing.

export function agentMarkType(model: string): string {
    const kinds = ['claude-code', 'codex', 'opencode', 'openclaw', 'antigravity'];
    if (kinds.includes(model)) return `agent:${model}`;
    if (model.includes('hermes')) return 'agent:hermes';
    return 'agent';
}
