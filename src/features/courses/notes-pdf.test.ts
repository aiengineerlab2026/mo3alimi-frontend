import { describe, expect, it, vi } from 'vitest';
import { downloadNotesPdf } from './LessonNotes';

const pdf = { addPage: vi.fn(), addImage: vi.fn(), save: vi.fn() };
const ctor = vi.fn(function jsPDF() {
  return pdf;
});
vi.mock('jspdf', () => ({ jsPDF: ctor }));
vi.mock('html-to-image', () => ({ toPng: vi.fn(async () => 'data:image/png;base64,') }));

/** A block of the off-screen copy with a measured size (jsdom does no layout). */
const block = (h: number) => {
  const el = document.createElement('section');
  Object.defineProperties(el, { offsetWidth: { value: 720 }, offsetHeight: { value: h } });
  return el;
};

describe('notes PDF', () => {
  it('is portrait A4, never splits a note across pages, fits a too-tall note on one page, and names the file', async () => {
    const root = document.createElement('div');
    // 720px wide → 186mm: 600px ≈ 155mm, so two of them cannot share a page; 5000px is taller than a page.
    root.append(block(100), block(600), block(600), block(5000));
    await downloadNotesPdf(root, 'Notes: board');
    expect(ctor).toHaveBeenCalledWith({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    expect(pdf.addImage).toHaveBeenCalledTimes(4);
    expect(pdf.addPage).toHaveBeenCalledTimes(2);
    const tall = pdf.addImage.mock.calls[3] as [string, string, number, number, number, number];
    expect(tall[5]).toBeCloseTo(297 - 24);
    expect(tall[4]).toBeLessThan(186);
    expect(pdf.save).toHaveBeenCalledWith('Notes  board.pdf');
  });
});
