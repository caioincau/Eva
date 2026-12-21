/**
 * The page's icon: Pen Pen, the original icon (img/icon.png, a smaller copy of desktop/icon/penpen.png).
 * The tab's icon keeps its clear background; the one a phone puts on its home screen stands on black, since
 * a phone fills a clear background with a colour of its own.
 */
import { at } from './site.js';

function linkTo(rel, href) {
  let link = document.querySelector(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.append(link);
  }
  link.type = 'image/png';
  link.href = href;
}

/** Sets the icons once the picture is in; a picture that does not come leaves the browser's own. */
export async function setIcon() {
  const img = new Image();
  img.src = at('/img/icon.png');
  await img.decode();
  const made = (n, background) => {
    const c = document.createElement('canvas');
    c.width = n;
    c.height = n;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    if (background) {
      g.fillStyle = background;
      g.fillRect(0, 0, n, n);
    }
    g.drawImage(img, 0, 0, n, n);
    return c.toDataURL('image/png');
  };
  linkTo('icon', made(64));
  linkTo('apple-touch-icon', made(180, '#000'));
}
