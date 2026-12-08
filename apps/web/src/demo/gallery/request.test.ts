import { afterEach, describe, expect, it } from 'vitest';
import {
  applyGalleryBootParam,
  galleryAllowed,
  galleryLinked,
} from './request';

afterEach(() => {
  history.replaceState(null, '', '/');
});

describe('?demo-gallery', () => {
  it('puts the page on the gallery route and keeps the parameter', () => {
    history.replaceState(null, '', '/app/?demo-gallery#/home');
    applyGalleryBootParam();
    expect(location.search).toBe('?demo-gallery');
    expect(location.hash).toBe('#/demo-gallery');
    expect(galleryLinked()).toBe(true);
  });

  it('leaves a page without it alone', () => {
    history.replaceState(null, '', '/app/?demo-ui=warmthunder#/home');
    applyGalleryBootParam();
    expect(location.hash).toBe('#/home');
    expect(galleryLinked()).toBe(false);
  });

  it('opens in demo builds for the link or with the tools, never otherwise', () => {
    expect(galleryAllowed({ demoMode: true, tools: false, linked: true })).toBe(
      true
    );
    expect(galleryAllowed({ demoMode: true, tools: true, linked: false })).toBe(
      true
    );
    expect(
      galleryAllowed({ demoMode: true, tools: false, linked: false })
    ).toBe(false);
    expect(galleryAllowed({ demoMode: false, tools: true, linked: true })).toBe(
      false
    );
  });
});
