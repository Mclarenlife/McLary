import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {test} from 'node:test';
import {projects} from '../src/content.js';
import {photographs} from '../src/photography.js';

const origin = 'http://portfolio.test';
const read = url => readFile('build' + url, 'utf8');

test('every project has a cover and distinct URL, and static sites ship their own HTML', async () => {
  const shell = await read('/index.html');
  for (const project of projects) {
    assert.ok((await stat('build' + project.image)).size > 0, project.image);
    // IPRay is an independent server behind the production reverse proxy.
    if (project.id === 'ipray') {
      assert.equal(project.url, '/ipray/');
      continue;
    }
    const page = await read(project.url + 'index.html');
    assert.match(page, /<title>[^<]+<\/title>/i, project.url);
    assert.notEqual(page, shell, project.url + ' serves the portfolio instead of the project');
    for (const [, src] of page.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
      const url = new URL(src, origin + project.url);
      if (url.origin === origin) assert.ok((await stat('build' + decodeURIComponent(url.pathname))).size > 0, url.pathname);
    }
  }
  assert.equal(new Set(projects.map(project => project.url)).size, projects.length);
});

test('direct entries and bookmarks resolve without SPA fallback', async () => {
  const shell = await read('/index.html');
  for (const page of ['work', 'gallery', 'contact']) {
    assert.equal(await read('/' + page + '/index.html'), shell, page);
  }
  for (const [old, target] of Object.entries({projects: 'work', about: 'contact', playground: 'gallery', world: 'gallery'})) {
    assert.ok((await read('/' + old + '/index.html')).includes('0;url=/' + target + '/'), old);
  }
});

test('gallery has a local preview and an HTTPS original for each populated frame', async () => {
  for (const photo of photographs.filter(photo => !photo.empty)) {
    assert.equal(new URL(photo.image).protocol, 'https:', photo.title);
    assert.equal((await readFile('build' + photo.preview)).toString('ascii', 8, 12), 'WEBP', photo.title);
  }
});

test('Texite navigation, scripts and styles ship alongside each local document', async () => {
  const queue = new Set(['/texite/index.html']);
  const missing = [];
  for (const document of queue) {
    const html = await read(document);
    for (const tag of html.matchAll(/<(a|link|script|iframe)\b[^>]*>/gi)) {
      const href = tag[0].match(/\s(?:href|src)=["']([^"']+)["']/i)?.[1];
      if (!href || href.startsWith('#')) continue;
      const url = new URL(href, origin + document);
      if (url.origin !== origin || !url.pathname.startsWith('/texite/')) continue;
      const path = decodeURIComponent(url.pathname.replace(/\/$/, '/index.html'));
      if (!await stat('build' + path).catch(() => null)) missing.push(document + ' → ' + path);
      else if (path.endsWith('.html')) queue.add(path);
    }
  }
  assert.deepEqual(missing, []);
});
