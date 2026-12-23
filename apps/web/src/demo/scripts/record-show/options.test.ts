import { describe, expect, it } from 'vitest';
import { clipsUrl, readOptions, showUrl } from './options';

const NEEDED = ['--show=a-day', '--out=day.mp4'];

describe('readOptions', () => {
  it('films the whole show at 1080p unless told otherwise', () => {
    const options = readOptions(NEEDED);
    expect(options).toMatchObject({
      fps: 30,
      size: { width: 1280, height: 720 },
      scale: 1.5,
      acts: undefined,
      range: undefined,
      mode: 'film',
      tutorial: false,
    });
    expect(options.startDate).toBe(Date.UTC(2026, 11, 17, 8, 5));
  });

  it('reads acts, a range and extra parameters', () => {
    expect(readOptions([...NEEDED, '--acts=one,two']).acts).toEqual([
      'one',
      'two',
    ]);
    expect(readOptions([...NEEDED, '--to=12.5']).range).toEqual({
      from: 0,
      to: 12.5,
    });
    const { params } = readOptions([
      ...NEEDED,
      '--param=demo-fast',
      '--param=demo-theme=dark',
    ]);
    expect(params).toEqual([
      ['demo-fast', ''],
      ['demo-theme', 'dark'],
    ]);
  });

  it('fills a folder with a tutorial, or lists its lines', () => {
    const tutorial = ['--show=a-day', '--tutorial'];
    expect(
      readOptions([...tutorial, '--out=day', '--acts=one', '--resume'])
    ).toMatchObject({
      mode: 'film',
      tutorial: true,
      out: 'day',
      acts: ['one'],
      resume: true,
    });
    expect(
      readOptions([...tutorial, '--out=lines.json', '--script-only'])
    ).toMatchObject({ mode: 'script', tutorial: true });
  });

  it.each([
    [['--out=day.mp4'], /--show/],
    [[...NEEDED, '--fps=8'], /--fps/],
    [[...NEEDED, '--size=1281x720', '--scale=1'], /even size/],
    [[...NEEDED, '--start-date=soon'], /no date/],
    [[...NEEDED, '--from=2', '--acts=one'], /--from/],
    [[...NEEDED, '--tutorial'], /a folder/],
    [['--show=a-day', '--out=day'], /\.mp4/],
    [['--show=a-day', '--out=day', '--join'], /\.mp4/],
    [['--show=a-day', '--out=day', '--tutorial', '--to=2'], /--tutorial/],
  ])('refuses %j', (args, message) => {
    expect(() => readOptions(args)).toThrow(message);
  });
});

describe('showUrl', () => {
  it('opens the show as a film; an extra parameter wins', () => {
    const options = readOptions([
      ...NEEDED,
      '--url=http://localhost:4173/demo/',
      '--param=demo-theme=dark',
    ]);
    const url = new URL(showUrl(options));
    expect(url.pathname).toBe('/demo/');
    expect(url.searchParams.get('demo-tour')).toBe('a-day');
    expect(url.searchParams.has('demo-film')).toBe(true);
    expect(url.searchParams.getAll('demo-theme')).toEqual(['dark']);
  });
});

describe('clipsUrl', () => {
  it('opens the show’s tutorial as a film', () => {
    const { searchParams } = new URL(clipsUrl(readOptions(NEEDED)));
    expect(searchParams.get('demo-tour')).toBe('a-day');
    expect(searchParams.get('demo-tour-mode')).toBe('lernen');
    expect(searchParams.has('demo-film')).toBe(true);
  });
});
