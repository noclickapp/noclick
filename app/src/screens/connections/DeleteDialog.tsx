// The one confirmation for deleting a connected account: it asks what still uses it (the automations, and whatever else
// holds it: an agent, an app, an MCP server), names them, then deletes it. Where the account came from says how
// (`through`: its connection on the platform API, or a host's own way). What it says is deleteWords.ts's.
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DeleteConfirmPopup } from '@/ui/DeleteConfirmPopup';
import { credentialDeleteMessage, NOTHING_AFFECTED, type Affected, type DeletableAccount, type DeletesThrough } from './deleteWords';

// Hosts read these from here too.
export { credentialDeleteMessage, type Affected, type DeletesThrough };

/** Open while `account` is set. `removing` says it as removing it (its access ends everywhere), where a page's button
 *  says Remove; `onDeleted` runs once it's gone. */
export function ConnectionDeleteDialog({
    account,
    through,
    onClose,
    onDeleted,
    removing,
}: {
    account: DeletableAccount | null;
    through: DeletesThrough;
    onClose: () => void;
    onDeleted?: () => void;
    removing?: boolean;
}) {
    const [affected, setAffected] = useState<Affected>(NOTHING_AFFECTED);
    const throughRef = useRef(through);
    throughRef.current = through;

    // While the dialog is open: what still holds the account, without deleting anything.
    useEffect(() => {
        setAffected(NOTHING_AFFECTED);
        if (!account) return;
        let cancelled = false;
        throughRef.current
            .preview()
            .then((found) => {
                if (!cancelled) setAffected(found);
            })
            .catch(() => {
                // Non-fatal: the dialog shows the generic warning instead.
            });
        return () => {
            cancelled = true;
        };
    }, [account]);

    const confirm = useCallback(async () => {
        if (!account) return;
        try {
            await throughRef.current.remove();
            toast.success('Credential deleted');
            onDeleted?.();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete credential');
        } finally {
            onClose();
        }
    }, [account, onClose, onDeleted]);

    return (
        <DeleteConfirmPopup
            itemType="Credential"
            itemName={account?.name}
            title={removing && account ? `Remove ${account.name}?` : undefined}
            confirmLabel={removing ? 'Remove' : undefined}
            isOpen={!!account}
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
            onConfirmDelete={confirm}
            customMessage={account ? credentialDeleteMessage(account.name, affected.workflows, affected.holders) : undefined}
        />
    );
}
