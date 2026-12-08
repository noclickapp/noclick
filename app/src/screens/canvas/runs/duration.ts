// How long a run or a step took, as the run log and a run's results say it.

/** A duration in ms as `850ms`, `4.2s` or `3m 12s`; `--` for none. */
export const formatDuration = (duration?: number): string => {
    if (!duration) return '--';

    if (duration < 1000) {
        return `${duration}ms`;
    } else if (duration < 60000) {
        return `${(duration / 1000).toFixed(1)}s`;
    } else {
        const minutes = Math.floor(duration / 60000);
        const seconds = Math.floor((duration % 60000) / 1000);
        return `${minutes}m ${seconds}s`;
    }
};
