/*
 * Cards Teaser
 * Row per teaser: cell 1 (optional) = image, cell 2 = heading + optional text + CTA link.
 * Option text-over-image: image fills the card, text and CTA overlay it.
 * Cards without an image render as a solid tile (e.g. "Download Report").
 */
import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '1200' }]));
  });
}

function isImageOnly(cell) {
  return !!cell.querySelector('picture, img') && !cell.textContent.trim();
}

export default function decorate(block) {
  const ul = document.createElement('ul');
  [...block.children].forEach((row) => {
    if (!row.textContent.trim() && !row.querySelector('picture, img')) return;
    const li = document.createElement('li');
    li.className = 'cards-teaser-card';
    const body = document.createElement('div');
    body.className = 'cards-teaser-card-body';
    let image = null;

    [...row.children].forEach((cell) => {
      if (!image && isImageOnly(cell)) {
        image = cell;
        image.className = 'cards-teaser-card-image';
      } else {
        body.append(...cell.childNodes);
      }
    });

    // last link in body is the CTA
    const links = body.querySelectorAll('a[href]');
    if (links.length) {
      const cta = links[links.length - 1];
      cta.classList.add('cards-teaser-card-cta');
      const wrapper = cta.closest('p');
      if (wrapper && wrapper.textContent.trim() === cta.textContent.trim()) {
        wrapper.classList.add('cards-teaser-card-cta-wrapper');
      }
      if (links.length === 1) li.classList.add('cards-teaser-card-linked');
    }

    if (image) li.append(image);
    else li.classList.add('cards-teaser-card-no-image');
    li.append(body);
    ul.append(li);
  });
  block.replaceChildren(ul);
  optimizeImages(block);
}
