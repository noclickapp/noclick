// A call held for a person's OK, drawn as one ask's row: its mark (what goes, what it costs, or a change), what it
// does as every place names it, its price and whose OK it waits on, the actions beside it, and what answering takes
// under it. The live card (PlatformCards' ApprovalAsk) reads and answers it on /v1; a page that shows the same ask
// with no account behind it (the landing's team at work) answers it in place, so both draw the one card.
import type { ReactNode } from 'react';
import { CreditCard, ShieldCheck, Trash2 } from 'lucide-react';
import { AskCard, AskMark, AskRow } from '@/ui/chat/primitives';
import { priceLabel } from '../approvals';
import { heldAskOf, type HeldNaming } from '../atWork/model';

export function HeldCallAsk({ naming, whose, actions, children }: { naming: HeldNaming; whose: 'your' | 'the owner’s'; actions: ReactNode; children?: ReactNode }) {
    const { price, impact } = naming;
    const Icon = impact ? Trash2 : price ? CreditCard : ShieldCheck;
    return (
        <AskCard testId="platform-approval">
            <AskRow
                lead={
                    <AskMark>
                        <Icon />
                    </AskMark>
                }
                title={heldAskOf(naming).title}
                detail={price ? `${priceLabel(price)} · waiting for ${whose} OK` : `Waiting for ${whose} OK`}
                action={actions}
            >
                {children}
            </AskRow>
        </AskCard>
    );
}
