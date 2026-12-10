import {renderMobilePage} from '../upstream/lan-mobile-pages.ts';
export function rendererSource() {
  const html = renderMobilePage({locale: 'en'});
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const names = ['stepKey', 'contentBlocks', 'visibleMessages', 'inlineMarkdown', 'tableCells', 'markdown', 'pretty',
    'activityIcon', 'activityChevron', 'reasoningSummary', 'renderBlock', 'renderMessage', 'esc'];
  const functions = names.map(name => {
    const line = script.split('\n').find(line => new RegExp(`^\\s*function ${name}\\(`).test(line));
    if (!line) throw Error(`Upstream renderer seam changed: ${name}`);
    return line.trim().replace('function inlineMarkdown(', 'function upstreamInlineMarkdown(');
  }).join('\n') + `\nfunction inlineMarkdown(text){let out='',last=0;const pattern=/\\[([^\\]]+)\\]\\(([^ )]+)\\)/g;for(const match of String(text).matchAll(pattern)){out+=upstreamInlineMarkdown(String(text).slice(last,match.index));const target=match[2];out+='<a href="#resource" data-resource="'+encodeURIComponent(target)+'">'+esc(match[1])+'</a>';last=match.index+match[0].length}return out+upstreamInlineMarkdown(String(text).slice(last))}\n`;
  return {functions, css: html.match(/<style>([\s\S]*?)<\/style>/)[1]};
}
