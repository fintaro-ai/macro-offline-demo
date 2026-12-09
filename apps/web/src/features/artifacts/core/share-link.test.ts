import { describe, expect, it } from 'vitest';
import {
  canMakePublicPage,
  documentUrl,
  isLinkableId,
  isPublicPageDocument,
  pageBase,
  publicPageRoute,
  publicPageUrl,
} from './share-link';

const ID = '0197c1a2-8f3b-7c10-9d4e-5a6b7c8d9e0f';

describe('pageBase', () => {
  it('drops the query and the fragment of the page', () => {
    expect(
      pageBase('https://demo.example/app/?demo-tools&demo-locale=de#/agents')
    ).toBe('https://demo.example/app/');
    expect(pageBase('https://demo.example/app/#/home')).toBe(
      'https://demo.example/app/'
    );
    expect(pageBase('https://demo.example/app/')).toBe(
      'https://demo.example/app/'
    );
  });

  it('keeps the file of a page opened from disk', () => {
    expect(pageBase('file:///opt/demo/index.html?demo-fast#/drive')).toBe(
      'file:///opt/demo/index.html'
    );
  });
});

describe('publicPageUrl', () => {
  it('is a hash route in the page itself', () => {
    expect(
      publicPageUrl('https://x.github.io/demo/index.html#/agents', ID)
    ).toBe(`https://x.github.io/demo/index.html#/shared/${ID}`);
  });

  it('works for a page opened from disk', () => {
    expect(publicPageUrl('file:///opt/demo/index.html', ID)).toBe(
      `file:///opt/demo/index.html#/shared/${ID}`
    );
  });

  it('carries nothing but the id: no query of the sharing page', () => {
    const url = publicPageUrl(
      'https://demo.example/app/?demo-tools&brand=acme&demo-locale=de#/agents',
      ID
    );
    expect(url).toBe(`https://demo.example/app/#/shared/${ID}`);
    expect(new URL(url ?? '').search).toBe('');
  });

  it('refuses an id that is not safe to write into a link', () => {
    expect(publicPageUrl('https://demo.example/app/', '')).toBeUndefined();
    expect(publicPageUrl('https://demo.example/app/', 'a/b')).toBeUndefined();
    expect(publicPageUrl('https://demo.example/app/', 'a#b')).toBeUndefined();
    expect(publicPageUrl('https://demo.example/app/', 'a?b=1')).toBeUndefined();
  });
});

describe('documentUrl', () => {
  it('opens the document in the app from the same page', () => {
    expect(documentUrl('https://demo.example/app/?demo-fast#/agents', ID)).toBe(
      `https://demo.example/app/#/code/${ID}`
    );
  });

  it('refuses a bad id', () => {
    expect(documentUrl('https://demo.example/app/', '../x')).toBeUndefined();
  });
});

describe('publicPageRoute', () => {
  it('is the path the route matches', () => {
    expect(publicPageRoute(ID)).toBe(`/shared/${ID}`);
  });
});

describe('isLinkableId', () => {
  it('accepts the ids the store issues', () => {
    expect(isLinkableId(ID)).toBe(true);
    expect(isLinkableId('artefakt-pipeline')).toBe(true);
  });

  it('rejects empty and path-like ids', () => {
    expect(isLinkableId('')).toBe(false);
    expect(isLinkableId(undefined)).toBe(false);
    expect(isLinkableId('a b')).toBe(false);
  });
});

describe('isPublicPageDocument', () => {
  it('is true for HTML pages only', () => {
    expect(isPublicPageDocument('html')).toBe(true);
    expect(isPublicPageDocument('HTM')).toBe(true);
    expect(isPublicPageDocument('md')).toBe(false);
    expect(isPublicPageDocument(undefined)).toBe(false);
    expect(isPublicPageDocument(null)).toBe(false);
  });
});

describe('canMakePublicPage', () => {
  it('belongs to owners and editors, as sharing does in the app', () => {
    expect(canMakePublicPage('owner')).toBe(true);
    expect(canMakePublicPage('edit')).toBe(true);
    expect(canMakePublicPage('comment')).toBe(false);
    expect(canMakePublicPage('view')).toBe(false);
    expect(canMakePublicPage(undefined)).toBe(false);
  });
});
