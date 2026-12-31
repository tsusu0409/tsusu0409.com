// ブログ・レシピ用の画像を長辺 1280px 上限の AVIF に一括変換し、Markdown 内の参照パスも更新する。
// 個人アイコン・ポートレート・OGP 等（public/images/）は対象外。
// usage: npm run images:optimize
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import heicDecode from 'heic-decode';
import sharp from 'sharp';

const TARGET_IMAGE_DIRS = ['public/blogImages', 'public/recipeImages'];
const TARGET_CONTENT_DIRS = ['src/content/blog', 'src/content/recipes'];
const CONVERTIBLE_EXT = /\.(jpe?g|png|hei[cf])$/i;
const HEIC_EXT = /\.hei[cf]$/i;
const MAX_EDGE = 1280;
const AVIF_OPTIONS = { quality: 55, effort: 6 } as const;
const CONCURRENCY = 4;

/** public/ 以下のファイルパスを公開 URL パス（/blogImages/...）に変換する */
export function toPublicUrlPath(filePath: string): string {
  const rel = path.relative('public', filePath).split(path.sep).join('/');
  return `/${rel}`;
}

/**
 * Markdown 内の /blogImages/...・/recipeImages/... 参照のうち、
 * 対応する .avif ファイルが存在する旧拡張子（.jpg / .jpeg / .png / .heic / .heif）を .avif に書き換える。
 */
export function rewriteImageRefs(markdown: string, avifUrlPaths: ReadonlySet<string>): string {
  return markdown.replace(
    /(?<![a-zA-Z0-9._-])(\/(?:blogImages|recipeImages)\/[^\s"'()<>]+?)\.(?:jpe?g|png|hei[cf])\b/gi,
    (match, stem: string) => {
      const avifPath = `${stem}.avif`;
      return avifUrlPaths.has(avifPath) ? avifPath : match;
    },
  );
}

async function walkFiles(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
  const results: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(full)));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

async function createSharpInstance(srcPath: string): Promise<sharp.Sharp> {
  if (HEIC_EXT.test(srcPath)) {
    const buffer = await fs.readFile(srcPath);
    const { width, height, data } = await heicDecode({ buffer });
    return sharp(data, { raw: { width, height, channels: 4 } });
  }
  return sharp(srcPath).rotate();
}

async function convertToAvif(srcPath: string): Promise<{ beforeBytes: number; afterBytes: number; dstPath: string }> {
  const dstPath = srcPath.replace(CONVERTIBLE_EXT, '.avif');
  const tmpPath = `${dstPath}.tmp`;
  const beforeStat = await fs.stat(srcPath);

  try {
    const image = await createSharpInstance(srcPath);
    await image
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .avif(AVIF_OPTIONS)
      .toFile(tmpPath);
    await fs.rename(tmpPath, dstPath);
  } catch (err) {
    await fs.rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }

  const afterStat = await fs.stat(dstPath);
  await fs.unlink(srcPath);
  return { beforeBytes: beforeStat.size, afterBytes: afterStat.size, dstPath };
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

async function main() {
  const allFiles = (await Promise.all(TARGET_IMAGE_DIRS.map(walkFiles))).flat();
  const targets = allFiles.filter((f) => CONVERTIBLE_EXT.test(f));

  let totalBefore = 0;
  let totalAfter = 0;
  let converted = 0;

  if (targets.length === 0) {
    console.log('変換対象の JPEG / PNG / HEIC 画像はありません。');
  } else {
    console.log(`🔄 ${targets.length}件の画像を AVIF（長辺最大 ${MAX_EDGE}px, quality=${AVIF_OPTIONS.quality}）に変換します...`);
    let cursor = 0;
    const worker = async () => {
      while (cursor < targets.length) {
        const src = targets[cursor++];
        const { beforeBytes, afterBytes, dstPath } = await convertToAvif(src);
        totalBefore += beforeBytes;
        totalAfter += afterBytes;
        converted++;
        const ratio = ((1 - afterBytes / beforeBytes) * 100).toFixed(1);
        console.log(`  ✓ ${dstPath} (${formatBytes(beforeBytes)} → ${formatBytes(afterBytes)}, -${ratio}%)`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, targets.length) }, worker));
    const totalRatio = totalBefore > 0 ? ((1 - totalAfter / totalBefore) * 100).toFixed(1) : '0.0';
    console.log(`✅ 画像変換完了: ${converted}件 (${formatBytes(totalBefore)} → ${formatBytes(totalAfter)}, -${totalRatio}%)`);
  }

  // 変換後に存在する全 AVIF パスを集め、Markdown 内の参照を更新する
  const updatedFiles = (await Promise.all(TARGET_IMAGE_DIRS.map(walkFiles))).flat();
  const avifUrlPaths = new Set(
    updatedFiles.filter((f) => f.endsWith('.avif')).map(toPublicUrlPath),
  );

  const mdFiles = (await Promise.all(TARGET_CONTENT_DIRS.map(walkFiles)))
    .flat()
    .filter((f) => f.endsWith('.md'));

  let updatedMdCount = 0;
  for (const mdPath of mdFiles) {
    const before = await fs.readFile(mdPath, 'utf8');
    const after = rewriteImageRefs(before, avifUrlPaths);
    if (after !== before) {
      await fs.writeFile(mdPath, after, 'utf8');
      updatedMdCount++;
    }
  }
  console.log(`✅ Markdown 参照更新: ${updatedMdCount}件`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
