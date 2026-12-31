import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Markdown, ReadingLine } from './Markdown';

const md = '# Title\n\nFirst paragraph here.\n\n- one\n- two\n\nLast paragraph.';

describe('Markdown reading highlight', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  });

  const mockScroll = () => {
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, writable: true, value: scroll });
    return scroll;
  };

  it('keeps the formatting and marks only the block being read', () => {
    const { container, rerender } = render(<Markdown readingAt={0}>{md}</Markdown>);
    expect(container.querySelector('h1')?.getAttribute('aria-current')).toBe('true');
    rerender(<Markdown readingAt={md.indexOf('Last')}>{md}</Markdown>);
    expect(container.querySelector('h1')?.getAttribute('aria-current')).toBeNull();
    expect(container.querySelectorAll('[aria-current]')).toHaveLength(1);
    expect(container.querySelector('[aria-current]')?.textContent).toBe('Last paragraph.');
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });

  it('marks nothing when not reading', () => {
    const { container } = render(<Markdown>{md}</Markdown>);
    expect(container.querySelectorAll('[aria-current]')).toHaveLength(0);
  });

  it('scrolls the highlighted block into view when reading moves', () => {
    const scroll = mockScroll();
    const { rerender } = render(<Markdown readingAt={0}>{md}</Markdown>);
    expect(scroll).toHaveBeenCalled();
    scroll.mockClear();
    rerender(<Markdown readingAt={md.indexOf('Last')}>{md}</Markdown>);
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest', inline: 'nearest' }));
  });

  it('scrolls a highlighted question line into view', () => {
    const scroll = mockScroll();
    const { rerender } = render(
      <ReadingLine active={false} className="font-medium">
        Why did the box resist?
      </ReadingLine>,
    );
    expect(scroll).not.toHaveBeenCalled();
    rerender(
      <ReadingLine active className="font-medium">
        Why did the box resist?
      </ReadingLine>,
    );
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }));
  });
});


describe('Markdown model-text tidying', () => {
  it('drops a bold marker that spans blocks and keeps single line breaks', () => {
    const q = '**Match each tray:\n\n1. Tray X\n2. Tray Y\n\nA. Equal groups\nB. Unequal groups**\n\nKeep **this** bold.';
    const { container } = render(<Markdown>{q}</Markdown>);
    expect(container.textContent).not.toContain('**');
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelectorAll('br')).toHaveLength(1);
    expect(container.querySelector('strong')?.textContent).toBe('this');
  });
});
