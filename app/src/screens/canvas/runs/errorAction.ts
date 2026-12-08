/** A fix as the API names it for a failed step: its kind, its label, and its address where it's a link. */
export interface ErrorAction {
    type: string;
    label: string;
    url?: string;
}
