// The accounts on one Connections tab (yours, your workspace's, or shared with you) as the tiles the catalog uses: each
// account's mark, whose it is, what keeps it from working (a check this session counts too) and the way to reconnect it.
import type { ReactNode } from 'react';
import { useSlot } from '@/slots';
import { BrandIcon } from '@/ui/BrandIcon';
import { CONNECTION_MARK } from '@/ui/slots';
import { TILE_GRID, TileSkeletons } from '@/ui/Tile';
import { cn } from '@/ui/utils';
import { accountTileFacts, filterAccounts, reconnectOf } from './accountFacts';
import { sourceLine } from './accountWords';
import { AccountTile as Tile, NoAccounts } from './AccountTile';
import type { AccountCredential, ConnectedAccount } from './model';
import { lastConnectionProbe } from './probe';
import { noMatchLine, type AccountSource } from './views';

// Hosts read it from here too.
export { sourceLine };

/** An account's mark: its app's glyph, else its AI company's, as whoever draws marks has them. */
export function AccountMark({ credential, size = 'md' }: { credential: Pick<AccountCredential, 'credential_type' | 'metadata' | 'revoked_at'>; size?: 'md' | 'lg' }) {
    const { Icon, iconColor } = useSlot(CONNECTION_MARK).accountGlyph(credential);
    return (
        <span
            className={cn(
                'grid shrink-0 place-items-center bg-foreground/[0.05]',
                size === 'lg' ? 'h-12 w-12 rounded-2xl ring-1 ring-inset ring-foreground/[0.06]' : 'h-10 w-10 rounded-xl',
                credential.revoked_at && 'opacity-50'
            )}
        >
            <BrandIcon Icon={Icon} iconColor={iconColor} className={size === 'lg' ? 'h-6 w-6' : 'h-[22px] w-[22px]'} />
        </span>
    );
}

/** `trailing` and `badge` replace the tile's own Reconnect and add beside its name, for a reader who only looks. */
export function AccountTile({ account, onOpen, trailing, badge }: { account: ConnectedAccount; onOpen: () => void; trailing?: ReactNode; badge?: ReactNode }) {
    const { credential } = account;
    return (
        <Tile
            // A check run earlier this session counts too: the provider refusing it is as definitive as a revocation.
            account={accountTileFacts(account, lastConnectionProbe(credential.id))}
            mark={<AccountMark credential={credential} />}
            onOpen={onOpen}
            onReconnect={reconnectOf(account)}
            trailing={trailing}
            badge={badge}
        />
    );
}

export function ConnectedList({
    accounts,
    source,
    query,
    loaded,
    onOpen,
    onBrowse,
}: {
    /** This tab's accounts. */
    accounts: ConnectedAccount[];
    source: AccountSource;
    query: string;
    loaded: boolean;
    onOpen: (accountId: string) => void;
    onBrowse: () => void;
}) {
    if (!accounts.length) {
        if (!loaded) return <TileSkeletons count={6} />;
        return <NoAccounts source={source} onBrowse={onBrowse} />;
    }
    const shown = filterAccounts(accounts, query);
    if (!shown.length) return <p className="py-16 text-center text-[14px] text-muted-foreground">{noMatchLine(source, query)}</p>;
    return (
        <div className={TILE_GRID} data-testid="connected-accounts">
            {shown.map((account) => (
                <AccountTile key={account.credential.id} account={account} onOpen={() => onOpen(account.credential.id)} />
            ))}
        </div>
    );
}
