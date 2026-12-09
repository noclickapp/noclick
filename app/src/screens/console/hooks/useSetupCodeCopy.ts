// A prompt for a coding agent that carries a one-time code: a setup code (POST /v1/cli/setup_codes) for the signed-in
// account, or a start code a NoClick page makes for a visitor who hasn't signed up (StartCode.create). Each copy makes
// a fresh code inside the click, since a code works once and the last one may be spent, so a prompt is only ever made
// to be pasted. The console's Quickstart and New dialogs copy one, and so do the chat's card and the setup page that
// set NoClick up in a coding agent on someone's own computer.
import { useState } from 'react';
import type { SetupCode } from '@/sdk/owner';

/**
 * Put `text` on the clipboard. A promise is handed to the clipboard inside the
 * click, because Safari refuses a write that starts after an await.
 */
export async function copyToClipboard(text: string | Promise<string>): Promise<void> {
    if (typeof text === 'string') return navigator.clipboard.writeText(text);
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })]);
}

/** Copy the prompt `promptFor` writes around a code `mint` makes, both inside the click. A code the clipboard refused
 *  leaves its prompt to copy by hand (`copy-failed`); no code says why (`error`). `again` copies the same prompt once
 *  more, its code unchanged. */
export function useSetupCodeCopy<Made extends { code: string }>(mint: () => Promise<Made>, promptFor: (code: string) => string) {
    const [setup, setSetup] = useState<Made | null>(null);
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [state, setState] = useState<'idle' | 'copied' | 'copy-failed'>('idle');
    const copy = async () => {
        setCreating(true);
        setError(null);
        let made: Made | null = null;
        const minting = mint().then((code) => (made = code));
        try {
            await copyToClipboard(minting.then((code) => promptFor(code.code)));
            setSetup(made);
            setState('copied');
        } catch (err) {
            // No code: say why. A code but no clipboard: the prompt shows it, to copy by hand.
            if (made) {
                setSetup(made);
                setState('copy-failed');
            } else {
                setError(err);
                setState('idle');
            }
        } finally {
            setCreating(false);
        }
    };
    const prompt = setup ? promptFor(setup.code) : null;
    const again = async () => {
        if (!prompt) return;
        try {
            await copyToClipboard(prompt);
            setState('copied');
        } catch {
            setState('copy-failed');
        }
    };
    return { state, setup, prompt, creating, error, copy, again };
}

export type SetupCodeCopier<Made extends { code: string } = SetupCode> = ReturnType<typeof useSetupCodeCopy<Made>>;
