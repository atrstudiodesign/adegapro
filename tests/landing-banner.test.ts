import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { readBanner, canDisplayBanner, bannerImage } from '../src/components/landing/banner-config';

const image='https://exampleproject.supabase.co/storage/v1/object/public/landing-media/demo.webp';
test('preserves legacy banner unless new mode is activated and complete',()=>{
  for(const value of [null, {},{enabled:'true',imageUrl:image},{enabled:true,imageUrl:''},{enabled:true,imageUrl:image,title:' '}])
    expect(canDisplayBanner(readBanner(value))).toBe(false);
  expect(canDisplayBanner(readBanner({enabled:true,imageUrl:image,title:'Adega'}))).toBe(true);
});
test('accepts raster media URLs from landing-media, not arbitrary remote URLs',()=>{
  expect(bannerImage(image)).toBe(image);
  for(const value of ['https://example.test/image.png',image.replace('.webp','.svg'),image.replace('https:','http:'),image+'#unused'])
    expect(bannerImage(value)).toBe('');
});
test('normalizes public fields and keeps actions constrained',()=>{
  const config=readBanner({imageUrl:image,action:'other',title:'  '+ 'x'.repeat(120)});
  expect(config.action).toBe('demo');
  expect(config.title).toHaveLength(100);
  const landing=readFileSync('src/components/auth/SaasAccessScreen.tsx','utf8');
  expect(landing).toContain('canDisplayBanner(overlayBanner)?');
  const editor=readFileSync('src/components/admin/LandingPageControl.tsx','utf8');
  expect(editor).toContain('banner_overlay:banner');
  expect(editor).toContain('<LandingBanner banner={banner} preview');
});

test('preview never uses a real link or button',async()=>{
  const { createElement }=await import('react');
  const { renderToStaticMarkup }=await import('react-dom/server');
  const { LandingBanner }=await import('../src/components/landing/LandingBanner');
  const banner=readBanner({enabled:true,imageUrl:image,title:'Garrafeira & Mercearia',action:'whatsapp'});
  const preview=renderToStaticMarkup(createElement(LandingBanner,{banner,preview:true}));
  expect(preview).toContain('Garrafeira &amp; Mercearia');
  expect(preview).not.toContain('<a ');
  expect(preview).not.toContain('<button');
  const live=renderToStaticMarkup(createElement(LandingBanner,{banner}));
  expect(live).toContain('<h1');
  expect(live).toContain('rel="noopener noreferrer"');
});
