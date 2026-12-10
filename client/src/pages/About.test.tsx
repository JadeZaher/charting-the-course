import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Router } from 'wouter';
import { ABOUT_TERMS } from '../lib/public-documents';

(globalThis as { React?: typeof React }).React = React;

import { ThemeProvider } from '../components/ThemeProvider';
import About from './About';

test('About renders valid <dl> child structure (no wrapper div around <dt>)', () => {
  const previousWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  try {
    const html = renderToStaticMarkup(
      createElement(ThemeProvider, null, createElement(Router, { ssrPath: '/about' }, createElement(About))),
    );
    const dlMatch = html.match(/<dl\b[^>]*>([\s\S]*?)<\/dl>/);
    assert.ok(dlMatch, 'Expected <dl> element in rendered About page');

    const dlInner = dlMatch[1];
    const dtMatches = dlInner.match(/<dt\b/g) ?? [];
    const ddMatches = dlInner.match(/<dd\b/g) ?? [];
    assert.equal(dtMatches.length, ABOUT_TERMS.length);
    assert.equal(ddMatches.length, ABOUT_TERMS.length);

    // Every <dt> and <dd> must be a direct child of an item <div> inside <dl>, never nested inside another wrapper.
    assert.doesNotMatch(
      dlInner,
      /<div\b[^>]*>\s*<div\b[^>]*>\s*<dt\b/,
      'Found nested wrapper <div> between item group and <dt>',
    );

    for (const item of ABOUT_TERMS) {
      assert.ok(dlInner.includes(item.term), `Missing term ${item.term}`);
      assert.ok(dlInner.includes(item.def), `Missing definition for ${item.term}`);
    }

    const hiddenIndices = dlInner.match(/<dt\b[^>]*>[\s\S]*?aria-hidden="true"[\s\S]*?<\/dt>/g) ?? [];
    assert.equal(hiddenIndices.length, ABOUT_TERMS.length);
  } finally {
    if (previousWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = previousWindow;
    }
  }
});
