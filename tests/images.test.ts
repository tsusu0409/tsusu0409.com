import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rewriteImageRefs } from '../src/scripts/optimize-images';
import rehypeLazyImages from '../src/lib/markdown/rehype-lazy-images.mjs';

test('rewriteImageRefs: 対象ディレクトリかつAVIFが存在するローカル参照だけを書き換える', () => {
  const avifSet = new Set([
    '/blogImages/2026/0414/IMG_9812.avif',
    '/blogImages/2026/0414/IMG_9857.avif',
    '/blogImages/2026/1231/01.avif',
    '/recipeImages/unagi-mazegohan.avif',
    '/recipeImages/tamagoyaki.avif',
  ]);

  const input = [
    'thumb: "/blogImages/2026/0414/IMG_9812.PNG"',
    'image: "/recipeImages/unagi-mazegohan.png"',
    '![写真](/blogImages/2026/0414/IMG_9857.JPG)',
    '![HEIC写真](/blogImages/2026/1231/01.HEIC)',
    '![HEIF写真](/recipeImages/tamagoyaki.heif)',
    '![未変換HEIC](/blogImages/2026/1231/not-converted.heic)',
    '![未変換](/blogImages/2026/0414/not-converted.jpg)',
    '![対象外](/images/v4/portrait.jpg)',
    '![外部](https://example.com/blogImages/2026/0414/IMG_9812.PNG)',
  ].join('\n');

  const expected = [
    'thumb: "/blogImages/2026/0414/IMG_9812.avif"',
    'image: "/recipeImages/unagi-mazegohan.avif"',
    '![写真](/blogImages/2026/0414/IMG_9857.avif)',
    '![HEIC写真](/blogImages/2026/1231/01.avif)',
    '![HEIF写真](/recipeImages/tamagoyaki.avif)',
    '![未変換HEIC](/blogImages/2026/1231/not-converted.heic)',
    '![未変換](/blogImages/2026/0414/not-converted.jpg)',
    '![対象外](/images/v4/portrait.jpg)',
    '![外部](https://example.com/blogImages/2026/0414/IMG_9812.PNG)',
  ].join('\n');

  assert.equal(rewriteImageRefs(input, avifSet), expected);
});

test('rehypeLazyImages: 未指定の img に loading="lazy" と decoding="async" を付与し既存属性は維持する', () => {
  const tree = {
    type: 'root',
    children: [
      {
        type: 'element',
        tagName: 'p',
        properties: {},
        children: [
          { type: 'element', tagName: 'img', properties: { src: '/blogImages/a.avif' }, children: [] },
          { type: 'element', tagName: 'img', properties: { src: '/blogImages/b.avif', loading: 'eager', decoding: 'sync' }, children: [] },
        ],
      },
    ],
  };

  rehypeLazyImages()(tree);

  const [first, second] = tree.children[0].children;
  assert.deepEqual(first.properties, { src: '/blogImages/a.avif', loading: 'lazy', decoding: 'async' });
  assert.deepEqual(second.properties, { src: '/blogImages/b.avif', loading: 'eager', decoding: 'sync' });
});
