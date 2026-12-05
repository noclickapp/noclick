// @vitest-environment happy-dom
// A channel's working line rises its step in and shines it. Both classes set the animation shorthand, so the later
// one won: the step rose in and its shine stood still mid-word (2026-12-05).
import { afterEach, expect, it } from 'vitest';
import { WORK_MOTION_CSS } from './AgentRing';

afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
});

it('a step that rises in keeps shining', () => {
    const style = document.createElement('style');
    style.textContent = WORK_MOTION_CSS;
    document.head.append(style);
    const step = document.createElement('span');
    step.className = 'work-step-in work-shine';
    document.body.append(step);

    const animation = getComputedStyle(step).animation;
    expect(animation).toMatch(/\bwork-step-in\b/);
    expect(animation).toMatch(/\bwork-shine 2\.2s steps\(30\) infinite\b/);
});
