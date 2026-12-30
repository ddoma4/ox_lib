/**
 * SVG markup as an image URL. Inside an <img> scripts in the SVG never run.
 * As a file it needs its namespace, which markup written for a page often leaves out.
 */
export function svgUrl(markup: string): string {
  const svg = /<svg[^>]*\sxmlns=/.test(markup) ? markup : markup.replace(/<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
