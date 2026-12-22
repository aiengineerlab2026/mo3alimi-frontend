import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from './Markdown';

const md = '# Title\n\nFirst paragraph here.\n\n- one\n- two\n\nLast paragraph.';

describe('Markdown reading highlight', () => {
  it('keeps the formatting and marks only the block being read', () => {
    const { container, rerender } = render(<Markdown reading={0}>{md}</Markdown>);
    expect(container.querySelector('h1')?.getAttribute('aria-current')).toBe('true');
    rerender(<Markdown reading={0.99}>{md}</Markdown>);
    expect(container.querySelector('h1')?.getAttribute('aria-current')).toBeNull();
    expect(container.querySelectorAll('[aria-current]')).toHaveLength(1);
    expect(container.querySelector('[aria-current]')?.textContent).toBe('Last paragraph.');
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });

  it('marks nothing when not reading', () => {
    const { container } = render(<Markdown>{md}</Markdown>);
    expect(container.querySelectorAll('[aria-current]')).toHaveLength(0);
  });
});
