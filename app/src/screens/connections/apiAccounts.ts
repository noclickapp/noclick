// An account the platform API lists, as this app keeps the list: the read's key in the client's cache, read again
// after a rename or delete here. What the account is and how it's acted on is connectionAccount.ts's.
import type { Connection } from 'noclick';
import { invalidateV1 } from '@/sdk/useV1';
import { accountFromConnection, connectionDeletes, renameConnection, verifyAsk, type AccountMaking } from './connectionAccount';
import type { DeletesThrough } from './deleteWords';
import type { ConnectedAccount } from './model';

/** The prefix of the page's read of them: a write to one reads them again. */
export const CONNECTIONS_READ = 'connections?page';

const readAgain = () => invalidateV1(CONNECTIONS_READ);

/** Renames it, then reads the list again. */
export function renameThrough(connection: Connection, name: string): Promise<void> {
    return renameConnection(connection, name, readAgain);
}

/** Deleting it: what loses it, read again as the dialog opens, and the delete itself, then the list read again. */
export function deletesThrough(connection: Connection): DeletesThrough {
    return connectionDeletes(connection, readAgain);
}

/** One account the API lists, as the page shows it: a rename or delete through it reads the list again. */
export function accountOf(connection: Connection, making: AccountMaking): ConnectedAccount {
    return accountFromConnection(connection, making, readAgain);
}

// Hosts read the check from here too.
export { verifyAsk };
