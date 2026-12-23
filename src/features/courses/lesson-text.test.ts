import { describe, expect, it } from 'vitest';
import { arabicNumber, cleanArabic, readingOffset, sayArabicWord, speakable, speechText, spokenFromShown, tokenize, wordEnd } from './lesson-text';

describe('lesson text', () => {
  it('strips Markdown into readable text and keeps words intact', () => {
    expect(speakable('## Inertia\n\nObjects **resist** change.\n\n- a *push*\n- see [docs](https://x.y)\n\n| a | b |\n|---|---|\n| 1 | 2 |')).toBe(
      'Inertia\n\nObjects resist change.\n\n• a push\n• see docs\n\na b\n\n1 2',
    );
    expect(speakable('snake_case and 2*3 stay')).toBe('snake_case and 2*3 stay');
    expect(speakable('القصور **الذاتي**')).toBe('القصور الذاتي');
    expect(speakable('Hello ▼ world')).toBe('Hello world');
  });

  it('reads the shown section text so highlight offsets stay on those words', () => {
    const content = 'تخيل أنك ترغب في إعادة ترتيب **غرفتك**.\n\nتتقدم نحو الصندوق وتبدأ بالدفع.';
    const question = 'لماذا قاوم الصندوق؟';
    const spoken = spokenFromShown(content, question);
    const source = `${content}\n\n${question}`;
    expect(spoken).toBe('تخيل أنك ترغب في إعادة ترتيب غرفتك.\n\nتتقدم نحو الصندوق وتبدأ بالدفع.\n\nلماذا قاوم الصندوق؟');
    expect(readingOffset(spoken, spoken.indexOf('غرفتك'), source)).toBe(content.indexOf('**غرفتك**'));
    expect(readingOffset(spoken, spoken.indexOf('تتقدم'), source)).toBe(content.indexOf('تتقدم'));
    expect(readingOffset(spoken, spoken.indexOf('لماذا'), source)).toBe(source.indexOf('لماذا'));
  });

  it('tokenizes with offsets that rebuild the text', () => {
    const t = tokenize('a  bc\nd');
    expect(t.map((x) => x.text).join('')).toBe('a  bc\nd');
    expect(t.find((x) => x.text === 'bc')?.start).toBe(3);
  });

  it('covers the spoken word from a character offset', () => {
    expect(wordEnd('Hello there', 0)).toBe(5);
    expect(wordEnd('Hello there', 6)).toBe(11);
    expect(wordEnd('Hello there', 11)).toBe(11);
  });

  it('marks the current word when the offset is at that word’s start', () => {
    const tokens = tokenize('Hello there');
    const atStart = tokens.findLastIndex((tk) => !tk.space && tk.start <= 0);
    const atSecond = tokens.findLastIndex((tk) => !tk.space && tk.start <= 6);
    expect(tokens[atStart]?.text).toBe('Hello');
    expect(tokens[atSecond]?.text).toBe('there');
  });
});

describe('cleanArabic', () => {
  it('removes characters that make Arabic voices misread words, keeping tashkeel', () => {
    expect(cleanArabic('هل لاحظـــت أن جسمک یندفع\u200c للأمام 🚗؟')).toBe('هل لاحظت أن جسمك يندفع للأمام ؟');
    expect(cleanArabic('القَصُورُ الذَّاتِيُّ')).toBe('القَصُورُ الذَّاتِيُّ');
  });
});

describe('Arabic speech normalisation', () => {
  it('reads numbers as Modern Standard Arabic words', () => {
    expect(arabicNumber(0)).toBe('صفر');
    expect(arabicNumber(11)).toBe('أحد عشر');
    expect(arabicNumber(21)).toBe('واحد وعشرون');
    expect(arabicNumber(200)).toBe('مئتان');
    expect(arabicNumber(1687)).toBe('ألف وستمئة وسبعة وثمانون');
    expect(arabicNumber(2000)).toBe('ألفان');
    expect(arabicNumber(5000)).toBe('خمسة آلاف');
    expect(arabicNumber(15000)).toBe('خمسة عشر ألف');
    expect(arabicNumber(3_000_000)).toBe('ثلاثة ملايين');
  });

  it('expands digits (Western and Eastern), decimals, percent, acronyms and symbols inside words', () => {
    expect(sayArabicWord('٩٫٨')).toBe('تسعة فاصلة ثمانية');
    expect(sayArabicWord('3.05')).toBe('ثلاثة فاصلة صفر خمسة');
    expect(sayArabicWord('50%')).toBe('خمسون بالمئة');
    expect(sayArabicWord('1,000')).toBe('ألف');
    expect(sayArabicWord('و1687،')).toBe('وألف وستمئة وسبعة وثمانون،');
    expect(sayArabicWord('(AI)')).toBe('(إيه آي)');
    expect(sayArabicWord('=')).toBe('يساوي');
    expect(sayArabicWord('نيوتن')).toBe('نيوتن');
  });

  it('maps spoken offsets back to the shown words; English is untouched', () => {
    const shown = 'نشر نيوتن قوانينه عام 1687 في كتابه';
    const { spoken, toShown } = speechText(shown, 'ar');
    expect(spoken).toBe('نشر نيوتن قوانينه عام ألف وستمئة وسبعة وثمانون في كتابه');
    expect(toShown(spoken.indexOf('وثمانون'))).toBe(shown.indexOf('1687'));
    expect(toShown(spoken.indexOf('كتابه'))).toBe(shown.indexOf('كتابه'));
    expect(speechText('Newton in 1687 (AI)', 'en').spoken).toBe('Newton in 1687 (AI)');
  });
});

describe('readingOffset', () => {
  const source = 'تخيل أنك ترغب في إعادة ترتيب **غرفتك**.\n\nتتقدم نحو الصندوق وتبدأ بالدفع.\n\nلماذا قاوم الصندوق؟';
  const at = (spoken: string, word: string) => readingOffset(spoken, spoken.indexOf(word), source);

  it('follows voweled, reworded narration to the matching shown block', () => {
    const spoken = 'تَخَيَّلْ مَعِي أَنَّكَ تَرْغَبُ فِي تَرْتِيبِ غُرْفَتِكَ. ثُمَّ تَتَقَدَّمُ نَحْوَ الصُّنْدُوقِ. فَلِمَاذَا قَاوَمَ؟';
    expect(at(spoken, 'غُرْفَتِكَ')).toBe(source.indexOf('**غرفتك**'));
    expect(at(spoken, 'تَتَقَدَّمُ')).toBe(source.indexOf('تتقدم'));
    expect(at(spoken, 'قَاوَمَ')).toBe(source.indexOf('قاوم'));
  });

  it('holds the last match through words only said aloud, and short words never anchor', () => {
    const spoken = 'تخيل يا صديقي العزيز هذا المشهد الجميل في';
    expect(at(spoken, 'المشهد')).toBe(0);
    expect(at(spoken, 'في')).toBe(0);
  });
});

describe('readingOffset on a generated part (reworded, voweled narration)', () => {
  const content =
    'تخيل أنك ترغب في إعادة ترتيب غرفتك، وهناك **صندوق خشبي مليء بالكتب** موضوع على الأرضية.\n\n' +
    'تتقدم نحوه وتبدأ بالدفع بقوة صغيرة، فلا يتحرك الصندوق إطلاقاً! تزيد من قوة دفعك تدريجياً، وعضلاتك تتوتر، وفجأة... **ينزلق الصندوق ويبدأ بالحركة**.\n\n' +
    'المثير للدهشة هو أنك بمجرد أن جعلته يتحرك، تلاحظ أن الاستمرار في دفعه يتطلب جهداً أقل من الجهد الهائل الذي بذلته لبدء حركته في اللحظة الأولى.\n\n' +
    '*لماذا قاوم الصندوق في البداية؟ ولماذا أصبح الدفع أسهل فجأة بعد بدء الحركة؟*';
  const narration =
    'تَخَيَّلْ أَنَّكَ تُرِيدُ إِعَادَةَ تَرْتِيبِ غُرْفَتِكَ، وَأَمَامَكَ صُنْدُوقٌ خَشَبِيٌّ ثَقِيلٌ مَلِيءٌ بِالْكُتُبِ. ' +
    'حِينَ تَبْدَأُ بِدَفْعِهِ بِقُوَّةٍ بَسِيطَةٍ، لَا يَتَحَرَّكُ أَبَدًا. تَزِيدُ قُوَّتَكَ شَيْئًا فَشَيْئًا، وَفَجْأَةً، يَنْزَلِقُ الصُّنْدُوقُ. ' +
    'وَلَكِنْ لَاحِظْ هَذَا الْأَمْرَ الْعَجِيبَ: بِمُجَرَّدِ أَنْ يَبْدَأَ بِالْحَرَكَةِ، يُصْبِحُ اسْتِمْرَارُ دَفْعِهِ أَسْهَلَ بِكَثِيرٍ! ' +
    'تُرَى مَا هِيَ تِلْكَ الْقُوَّةُ الْخَفِيَّةُ الَّتِي كَانَتْ تُعَانِدُكَ فِي الْبِدَايَةِ، وَلِمَاذَا اسْتَسْلَمَتْ قَلِيلًا بَعْدَ أَنْ تَحَرَّك؟';
  const paragraphs = content.split('\n\n');
  const paragraphAt = (word: string) => {
    const off = readingOffset(narration, narration.indexOf(word), content);
    let end = 0;
    return paragraphs.findIndex((p) => (end += p.length + 2) > off);
  };

  it('highlights the paragraph each spoken sentence comes from', () => {
    expect(paragraphAt('خَشَبِيٌّ')).toBe(0);
    expect(paragraphAt('بِدَفْعِهِ')).toBe(1);
    expect(paragraphAt('يَنْزَلِقُ')).toBe(1);
    expect(paragraphAt('اسْتِمْرَارُ')).toBe(2);
    expect(paragraphAt('الْبِدَايَةِ')).toBe(3);
  });
});
