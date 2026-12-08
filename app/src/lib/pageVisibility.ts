// Whether the page is in front of its person, and when that changes: the document's visibility in a browser, or what a
// host sets in its place (a native app's foreground state). With neither, it counts as in front.

export interface VisibilitySource {
    hidden(): boolean;
    /** Calls `listener` each time it may have changed; returns the way to stop. */
    onChange(listener: () => void): () => void;
}

const fromDocument = (): VisibilitySource | null =>
    typeof document === 'undefined'
        ? null
        : {
              hidden: () => document.hidden,
              onChange: (listener) => {
                  document.addEventListener('visibilitychange', listener);
                  return () => document.removeEventListener('visibilitychange', listener);
              },
          };

let source: VisibilitySource | null | undefined;

/** Where visibility comes from instead of the document (null: the document again). */
export function setVisibilitySource(next: VisibilitySource | null): void {
    source = next ?? fromDocument();
}

const current = (): VisibilitySource | null => (source === undefined ? (source = fromDocument()) : source);

export const pageHidden = (): boolean => current()?.hidden() ?? false;

export function onVisibilityChange(listener: () => void): () => void {
    return current()?.onChange(listener) ?? (() => undefined);
}
