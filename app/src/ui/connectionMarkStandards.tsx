// What stands in the `connection.mark` slot (slots.ts) when no host fills it. Its naming rules are DOM-free
// (connectionNames.ts).
import { Plug } from 'lucide-react';
import { NodeMark, type MarkSize } from './primitives';
import type { Glyph } from './slots';

/** The mark the icon registry holds for the service's node type: a plain cube when it holds none. */
export function StandardCredentialMark({ nodeType, size = 'sm', className }: { credentialType: string; nodeType?: string | null; size?: MarkSize; className?: string }) {
    return <NodeMark type={nodeType ?? ''} size={size} className={className} />;
}

/** A plug in the ink around it, for any account. */
export const plainGlyph = (): Glyph => ({ Icon: Plug, iconColor: 'text-muted-foreground' });
