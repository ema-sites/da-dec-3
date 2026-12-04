/*
 * Cards Icon
 * Row per card: icon/image cell + text cell (short label, optional link).
 * Cells may be omitted or merged; a cell with only a picture becomes the icon.
 */
import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '400' }]));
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
    li.className = 'cards-icon-card';
    [...row.children].forEach((cell) => {
      if (isImageOnly(cell)) {
        cell.className = 'cards-icon-card-image';
      } else {
        // a picture mixed into the text cell is hoisted out as the icon
        const pic = cell.querySelector('picture');
        if (pic && !li.querySelector('.cards-icon-card-image')) {
          const iconCell = document.createElement('div');
          iconCell.className = 'cards-icon-card-image';
          iconCell.append(pic);
          li.append(iconCell);
        }
        cell.className = 'cards-icon-card-body';
      }
      li.append(cell);
    });
    // single link in body: make the whole card clickable
    const links = li.querySelectorAll('.cards-icon-card-body a[href]');
    if (links.length === 1) li.classList.add('cards-icon-card-linked');
    ul.append(li);
  });
  block.replaceChildren(ul);
  optimizeImages(block);
}
