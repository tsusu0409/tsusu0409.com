import { test } from 'node:test';
import assert from 'node:assert/strict';
import rehypeExternalLinks from '../src/lib/markdown/rehype-external-links.mjs';

test('rehypeExternalLinks: 外部リンクだけ別タブで開き、自サイト・相対リンクはそのままにする', () => {
  const tree = {
    type: 'root',
    children: [
      {
        type: 'element',
        tagName: 'p',
        properties: {},
        children: [
          { type: 'element', tagName: 'a', properties: { href: 'https://example.com/page' }, children: [] },
          { type: 'element', tagName: 'a', properties: { href: 'http://sub.example.com' }, children: [] },
          { type: 'element', tagName: 'a', properties: { href: 'https://tsusu0409.com/blog/2025-05-11/' }, children: [] },
          { type: 'element', tagName: 'a', properties: { href: 'https://www.tsusu0409.com/recipes/' }, children: [] },
          { type: 'element', tagName: 'a', properties: { href: '/blog/2025-05-11/' }, children: [] },
          { type: 'element', tagName: 'a', properties: { href: '#section-1' }, children: [] },
          { type: 'element', tagName: 'a', properties: { href: 'mailto:test@example.com' }, children: [] },
          { type: 'element', tagName: 'a', properties: { href: 'https://example.com/custom', rel: 'nofollow' }, children: [] },
          { type: 'element', tagName: 'a', properties: { href: 'https://example.com/self', target: '_self' }, children: [] },
        ],
      },
    ],
  };

  rehypeExternalLinks()(tree);

  const links = tree.children[0].children;
  // 外部リンク
  assert.deepEqual(links[0].properties, {
    href: 'https://example.com/page',
    target: '_blank',
    rel: ['noopener', 'noreferrer'],
  });
  assert.deepEqual(links[1].properties, {
    href: 'http://sub.example.com',
    target: '_blank',
    rel: ['noopener', 'noreferrer'],
  });
  // tsusu0409.com（www 含む）はそのまま
  assert.deepEqual(links[2].properties, { href: 'https://tsusu0409.com/blog/2025-05-11/' });
  assert.deepEqual(links[3].properties, { href: 'https://www.tsusu0409.com/recipes/' });
  // 相対パス・アンカー・mailto はそのまま
  assert.deepEqual(links[4].properties, { href: '/blog/2025-05-11/' });
  assert.deepEqual(links[5].properties, { href: '#section-1' });
  assert.deepEqual(links[6].properties, { href: 'mailto:test@example.com' });
  // 既存 rel は維持しつつマージ
  assert.deepEqual(links[7].properties, {
    href: 'https://example.com/custom',
    target: '_blank',
    rel: ['nofollow', 'noopener', 'noreferrer'],
  });
  // 明示的な target 指定は上書きしない
  assert.deepEqual(links[8].properties, {
    href: 'https://example.com/self',
    target: '_self',
  });
});
