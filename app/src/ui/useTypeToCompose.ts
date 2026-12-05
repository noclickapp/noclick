// Typing goes to the message box, as in Slack: with a channel or a thread open, a printable key pressed while nothing
// that takes text has focus moves the caret to the end of the box, and the character lands there. Keys a control uses
// itself (a menu, a list, a dialog, a field, Space on a button) and shortcuts (⌘, Ctrl, Alt) are left alone.
import { useEffect, type RefObject } from 'react';
import { isTextEntryTarget } from '@/lib/keyboard';

// What takes its own keys: never a key of the box's.
const OWNS_KEYS =
    'aside, [role="dialog"], [role="alertdialog"], [role="menu"], [role="menubar"], [role="listbox"], [role="combobox"], [role="grid"], [role="tree"], [role="tablist"], [role="slider"], [data-radix-popper-content-wrapper]';
const PRESSABLE = 'button, a, summary, [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="radio"]';

// A key one box already took (a thread's, over the channel's beside it).
const taken = new WeakSet<Event>();

/**
 * Route typing to ``textareaRef``. ``scope``: only keys pressed with focus inside it; ``fromPage`` also takes those
 * pressed with nothing focused (the page itself), which only one box on the screen should.
 */
export function useTypeToCompose(
    textareaRef: RefObject<HTMLTextAreaElement | null>,
    { scope, fromPage = false, enabled = true }: { scope: RefObject<HTMLElement | null>; fromPage?: boolean; enabled?: boolean }
) {
    useEffect(() => {
        if (!enabled) return;
        const onKey = (e: KeyboardEvent) => {
            if (taken.has(e) || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
            // One printable character: a letter, a digit, punctuation, a space (not Enter, Tab, arrows or F-keys).
            if (!e.key || [...e.key].length !== 1) return;
            const box = textareaRef.current;
            if (!box || box.disabled || box.readOnly || document.activeElement === box) return;
            const target = e.target instanceof HTMLElement ? e.target : null;
            const onPage = !target || target === document.body || target === document.documentElement;
            if (onPage ? !fromPage : !scope.current?.contains(target)) return;
            if (target && !onPage) {
                if (isTextEntryTarget(target)) return;
                // A control inside the box's own area that takes keys (the area itself may be a panel).
                const owner = target.closest(OWNS_KEYS);
                if (owner && owner !== scope.current && scope.current?.contains(owner)) return;
                if (e.key === ' ' && target.closest(PRESSABLE)) return;
            }
            // A modal open anywhere keeps its keys, wherever focus has wandered.
            if (document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"]')) return;
            taken.add(e);
            // Moved during keydown, focus takes the character this key types: nothing is prevented.
            box.focus({ preventScroll: true });
            const end = box.value.length;
            box.setSelectionRange(end, end);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [textareaRef, scope, fromPage, enabled]);
}

/** Put the caret in ``textareaRef``'s box as it opens, as Slack does, where a pointer is precise (never on a phone,
 *  where it would raise the keyboard) and focus isn't in another field. */
export function focusOnOpen(textareaRef: RefObject<HTMLTextAreaElement | null>): void {
    if (typeof window === 'undefined' || !window.matchMedia?.('(pointer: fine)').matches) return;
    const active = document.activeElement;
    if (active && active !== document.body && isTextEntryTarget(active) && active !== textareaRef.current) return;
    const box = textareaRef.current;
    if (!box || box.disabled) return;
    box.focus({ preventScroll: true });
    const end = box.value.length;
    box.setSelectionRange(end, end);
}
