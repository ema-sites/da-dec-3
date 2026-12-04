import { createOptimizedPicture } from '../../scripts/aem.js';

function classifyCell(cell) {
  const hasPicture = !!cell.querySelector('picture, img');
  const text = cell.textContent.trim();
  const links = cell.querySelectorAll('a[href]');
  if (hasPicture && !text) return 'image';
  if (links.length && [...links].every((a) => a.textContent.trim()) && text === [...links].map((a) => a.textContent.trim()).join('')) {
    return 'action';
  }
  return 'text';
}

export default function decorate(block) {
  [...block.children].forEach((row) => {
    row.classList.add('columns-download-row');
    const cells = [...row.children];
    if (!cells.length) {
      row.remove();
      return;
    }
    cells.forEach((cell) => {
      if (!cell.textContent.trim() && !cell.querySelector('picture, img')) {
        cell.remove();
        return;
      }
      const kind = classifyCell(cell);
      cell.classList.add(`columns-download-${kind}`);
      if (kind === 'action') {
        cell.querySelectorAll('a[href]').forEach((a) => {
          a.classList.add('button');
          if (/\.(pdf|zip|docx?|xlsx?|pptx?)(\?|$)/i.test(a.getAttribute('href'))) a.setAttribute('download', '');
        });
      }
    });
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '300' }]));
  });
}
