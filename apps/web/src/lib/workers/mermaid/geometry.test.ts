import { describe, expect, it } from 'vitest';
import {
  parseTransform,
  pathPoints,
  pointsBox,
  polylineLength,
  polylinePointAt,
} from './geometry';
import { lockNetwork } from './lockdown';
import { installDomShim } from './shim';

const boxOf = (d: string) => pointsBox(pathPoints(d));

describe('path boxes', () => {
  it('follows absolute, relative, horizontal and vertical commands', () => {
    expect(boxOf('M10 10 H30 V40 h-5 v-10 L0 0 Z')).toEqual({
      x: 0,
      y: 0,
      width: 30,
      height: 40,
    });
    expect(boxOf('m10,10 l5,5 l5,-5')).toEqual({
      x: 10,
      y: 10,
      width: 10,
      height: 5,
    });
  });

  it('counts curve control points and the end point of an arc', () => {
    expect(boxOf('M0 0 C0 10 20 10 20 0')).toEqual({
      x: 0,
      y: 0,
      width: 20,
      height: 10,
    });
    expect(boxOf('M0 0 A5 5 0 0 1 10 0')).toEqual({
      x: 0,
      y: 0,
      width: 10,
      height: 0,
    });
  });

  it('measures and walks a path', () => {
    const points = pathPoints('M0 0 H10 V10');
    expect(polylineLength(points)).toBe(20);
    expect(polylinePointAt(points, 15)).toEqual({ x: 10, y: 5 });
    expect(polylinePointAt(points, 99)).toEqual({ x: 10, y: 10 });
  });
});

describe('transforms', () => {
  it('composes translate, scale and matrix', () => {
    expect(parseTransform('translate(10, 20) scale(2)')).toEqual([
      2, 0, 0, 2, 10, 20,
    ]);
    expect(parseTransform('matrix(1 0 0 1 5 6)')).toEqual([1, 0, 0, 1, 5, 6]);
    expect(parseTransform(undefined)).toEqual([1, 0, 0, 1, 0, 0]);
  });
});

describe('the worker DOM', () => {
  it('lays out a group as the union of its children, text measured by the fallback', () => {
    const scope = {} as Record<string, any>;
    installDomShim(scope);
    const g = scope.document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.innerHTML =
      '<rect x="0" y="0" width="10" height="10"/>' +
      '<g transform="translate(100,50)"><rect width="20" height="30"/></g>';
    scope.document.body.append(g);
    expect(g.getBBox()).toEqual({ x: 0, y: 0, width: 120, height: 80 });
    const text = scope.document.createElementNS(
      'http://www.w3.org/2000/svg',
      'text'
    );
    text.setAttribute('font-size', '10');
    text.textContent = 'abcd';
    expect(text.getComputedTextLength()).toBeCloseTo(24);
  });
});

describe('lockNetwork', () => {
  it('makes every network entry point throw, and keeps them locked', () => {
    const scope: Record<string, unknown> = {};
    lockNetwork(scope);
    for (const name of [
      'fetch',
      'XMLHttpRequest',
      'importScripts',
      'WebSocket',
      'EventSource',
    ]) {
      expect(() => (scope[name] as () => void)()).toThrow(/network/);
      expect(() => {
        scope[name] = () => undefined;
        ('use strict');
        Object.defineProperty(scope, name, { value: 1 });
      }).toThrow();
    }
  });
});
