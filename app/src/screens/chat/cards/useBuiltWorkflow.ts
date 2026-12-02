// The automation a build through the platform API draws on its card: its graph read on /v1 with the page's client
// (Workflow.graph(): each step with its place and settings, never a secret, and the connections between them), and,
// while `follow` is on, read again on each of its `workflow` changes (every graph write tells one) as the builder adds
// to it.
import { useEffect, useState } from 'react';
import { useClient } from '@/sdk/client';
import { useWorkFrames } from '@/sdk/live';
import { Workflow, type WorkflowGraph as ApiGraph } from 'noclick';
import type { SavedGraph } from '@/lib/graphPreview';

/** An automation as a card draws it: its name, and its steps and connections as the workflow stores them. */
export interface WorkflowGraph {
    name: string;
    blob: SavedGraph;
}

/** The graph as the card draws it: its name, and its steps and connections as the workflow stores them. */
export function builtWorkflowOf(graph: ApiGraph): WorkflowGraph {
    const { nodes, edges } = graph.raw;
    return {
        name: graph.name || 'Untitled',
        blob: {
            nodes: Array.isArray(nodes) ? (nodes as SavedGraph['nodes']) : [],
            edges: Array.isArray(edges) ? (edges as SavedGraph['edges']) : [],
        },
    };
}

export function useBuiltWorkflow(workflowId: string | undefined, follow: boolean): { graph: WorkflowGraph | null; error: string | null } {
    const client = useClient();
    const [graph, setGraph] = useState<WorkflowGraph | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [moved, setMoved] = useState(0);
    useWorkFrames('platform:resource', (frame) => {
        if (follow && frame.kind === 'workflow' && frame.id === workflowId) setMoved((n) => n + 1);
    });
    useWorkFrames('reset', () => follow && setMoved((n) => n + 1));
    useEffect(() => {
        if (!workflowId) return;
        let cancelled = false;
        void (async () => {
            try {
                const drawn = builtWorkflowOf(await Workflow.fromId(workflowId, { client }).graph());
                if (cancelled) return;
                setGraph(drawn);
                setError(null);
            } catch (e) {
                if (!cancelled) setError(e instanceof Error ? e.message : 'Could not read the workflow');
            }
        })();
        return () => {
            cancelled = true;
        };
        // `follow` too: the build's end reads it once more.
    }, [client, workflowId, follow, moved]);
    return { graph, error };
}
