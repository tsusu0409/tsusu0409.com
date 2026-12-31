// Markdown 本文の外部リンク（tsusu0409.com 以外の http/https リンク）に
// target="_blank" と rel="noopener noreferrer" を自動付与する。
// 相対リンク・ページ内アンカー・tsusu0409.com 宛てリンクはそのまま遷移させる。
const INTERNAL_HOSTS = new Set(['tsusu0409.com', 'www.tsusu0409.com']);

export function isExternalHttpUrl(href) {
  if (typeof href !== 'string') return false;
  if (!/^https?:\/\//i.test(href)) return false;
  try {
    const url = new URL(href);
    return !INTERNAL_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export default function rehypeExternalLinks() {
  return (tree) => {
    const walk = (node) => {
      if (node.type === 'element' && node.tagName === 'a') {
        const href = node.properties?.href;
        if (isExternalHttpUrl(href)) {
          node.properties ??= {};
          node.properties.target ??= '_blank';
          if (node.properties.target === '_blank') {
            const existingRel = Array.isArray(node.properties.rel)
              ? node.properties.rel
              : typeof node.properties.rel === 'string'
                ? node.properties.rel.split(/\s+/).filter(Boolean)
                : [];
            node.properties.rel = [...new Set([...existingRel, 'noopener', 'noreferrer'])];
          }
        }
      }
      if (Array.isArray(node.children)) {
        for (const child of node.children) walk(child);
      }
    };
    walk(tree);
  };
}
