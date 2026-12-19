import { pageMetadata, structuredPageData } from './pageMetadata.mjs';
export function applyPageSeo() {
 const metadata = pageMetadata(window.location.pathname);
 document.title = metadata.title;
 const meta = (selector: string, attributes: Record<string,string>, content: string) => {
  let node = document.querySelector<HTMLMetaElement>(selector);
  if (!node) {node=document.createElement('meta');Object.entries(attributes).forEach(([k,v])=>node!.setAttribute(k,v));document.head.appendChild(node);}
  node.content=content;
 };
 meta('meta[name="description"]',{name:'description'},metadata.description);
 meta('meta[name="robots"]',{name:'robots'},metadata.robots);
 meta('meta[property="og:title"]',{property:'og:title'},metadata.title);
 meta('meta[property="og:description"]',{property:'og:description'},metadata.description);
 let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
 if (metadata.canonical) {
  if (!canonical) {canonical=document.createElement('link');canonical.rel='canonical';document.head.appendChild(canonical);}
  canonical.href=metadata.canonical;
  meta('meta[property="og:url"]',{property:'og:url'},metadata.canonical);
 } else {canonical?.remove();document.querySelector('meta[property="og:url"]')?.remove();}
 const schema = structuredPageData(window.location.pathname);
 let schemaNode = document.querySelector<HTMLScriptElement>('#adega-page-schema');
 if (!schema) schemaNode?.remove();
 else {
  if (!schemaNode) {
   schemaNode = document.createElement('script');
   schemaNode.id = 'adega-page-schema';
   schemaNode.type = 'application/ld+json';
   document.head.appendChild(schemaNode);
  }
  schemaNode.textContent = JSON.stringify(schema);
 }
}
