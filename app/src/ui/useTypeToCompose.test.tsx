// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, expect, it } from 'vitest';
import { useTypeToCompose } from './useTypeToCompose';

afterEach(() => {
    cleanup();
    document.body.replaceChildren();
});

/** A channel pane: messages with a link and a menu, then the box; a thread beside it with its own box. */
function Pane({ thread = false }: { thread?: boolean }) {
    const pane = useRef<HTMLElement>(null);
    const box = useRef<HTMLTextAreaElement>(null);
    const side = useRef<HTMLDivElement>(null);
    const reply = useRef<HTMLTextAreaElement>(null);
    useTypeToCompose(box, { scope: pane, fromPage: true });
    useTypeToCompose(reply, { scope: side, enabled: thread });
    return (
        <>
            <section ref={pane}>
                <p tabIndex={-1}>A message</p>
                <button type="button">React</button>
                <div role="menu">
                    <button type="button" role="menuitem">Pin</button>
                </div>
                <input aria-label="Search" />
                <textarea aria-label="Message" ref={box} defaultValue="draft" />
            </section>
            {thread && (
                <aside>
                    <div ref={side}>
                        <p tabIndex={-1}>A reply</p>
                        <textarea aria-label="Reply" ref={reply} />
                    </div>
                </aside>
            )}
        </>
    );
}

const press = (on: Element, key: string, init: KeyboardEventInit = {}) =>
    on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
const box = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]')!;

it('moves a printable key pressed on the page or a message into the box, at the end of what it holds', () => {
    render(<Pane />);
    press(document.body, 'h');
    expect(document.activeElement).toBe(box());
    expect(box().selectionStart).toBe('draft'.length);

    box().blur();
    const message = document.querySelector<HTMLElement>('p')!;
    message.focus();
    press(message, 'H', { shiftKey: true });
    expect(document.activeElement).toBe(box());
});

it('leaves shortcuts, keys that type nothing, fields and controls that take keys alone', () => {
    render(<Pane />);
    const message = document.querySelector<HTMLElement>('p')!;
    for (const [key, init] of [['k', { metaKey: true }], ['c', { ctrlKey: true }], ['Enter', {}], ['ArrowDown', {}], ['Tab', {}]] as const) {
        message.focus();
        press(message, key, init);
        expect(document.activeElement).toBe(message);
    }
    const search = document.querySelector<HTMLInputElement>('input')!;
    search.focus();
    press(search, 'a');
    expect(document.activeElement).toBe(search);

    const item = document.querySelector<HTMLElement>('[role="menuitem"]')!;
    item.focus();
    press(item, 'p');
    expect(document.activeElement).toBe(item);

    // Space presses a focused button; any other key goes to the box.
    const react = document.querySelector<HTMLButtonElement>('button')!;
    react.focus();
    press(react, ' ');
    expect(document.activeElement).toBe(react);
    press(react, 'x');
    expect(document.activeElement).toBe(box());
});

it('keeps keys from a modal open anywhere', () => {
    render(<Pane />);
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
    press(document.body, 'h');
    expect(document.activeElement).not.toBe(box());
});

it("sends a key pressed inside an open thread to the thread's own box, and one on the page to the channel's", () => {
    render(<Pane thread />);
    const reply = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Reply"]')!;
    const inThread = document.querySelectorAll<HTMLElement>('p')[1];
    inThread.focus();
    press(inThread, 'o');
    expect(document.activeElement).toBe(reply);

    reply.blur();
    press(document.body, 'o');
    expect(document.activeElement).toBe(box());
});
