/*
 * Cards Tile
 * Row per tile: cell 1 (optional) = background image, cell 2 = optional icon,
 * heading, sub-heading (bold paragraph), description and a "Read More" link.
 * Content is centred over the background; the last link is pinned to the bottom.
 */
import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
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
    li.className = 'cards-tile-card';
    const body = document.createElement('div');
    body.className = 'cards-tile-card-body';
    const cells = [...row.children];
    const textCells = cells.filter((c) => !isImageOnly(c));
    const imageCells = cells.filter((c) => isImageOnly(c));

    // background image only when there is a separate text cell
    if (imageCells.length && textCells.length) {
      const bg = imageCells[0];
      bg.className = 'cards-tile-card-background';
      li.append(bg);
      imageCells.slice(1).forEach((c) => body.append(...c.childNodes));
    } else {
      imageCells.forEach((c) => body.append(...c.childNodes));
    }
    textCells.forEach((c) => body.append(...c.childNodes));

    // leading picture inside the body is the icon
    const firstEl = body.firstElementChild;
    if (firstEl && firstEl.querySelector('picture, img') && !firstEl.textContent.trim()) {
      firstEl.classList.add('cards-tile-card-icon');
    }

    const links = body.querySelectorAll('a[href]');
    if (links.length) {
      const cta = links[links.length - 1];
      cta.classList.add('cards-tile-card-cta');
      const p = cta.closest('p');
      if (p && p.parentElement === body) p.classList.add('cards-tile-card-cta-wrapper');
    }

    li.append(body);
    ul.append(li);
  });
  block.replaceChildren(ul);
  optimizeImages(block);
}
