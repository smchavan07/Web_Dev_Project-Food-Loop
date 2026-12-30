// Floating food background for the login page. Emoji where one exists; small hand-made SVG drawings for the rest.

const svg = (shapes) => `<svg viewBox="0 0 64 64" aria-hidden="true">${shapes}</svg>`; // wraps shapes in an SVG with a 64 * 64 coordinate system

// Repeats a shape at several [x, y] points (used for bumps, nuts and seeds)
const dots = (points, r, fill) =>
  points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');


// Hand-made SVG's: lychee, fig, barfi, laddoo, imarti, gujiya, bitter gourd, noodles
// <path>, <circle>, <g>, <text>: curves, circles, grouping and the noodle label

const drawings = {

  lychee: svg(`<path d="M32 16q2-10 14-10-2 10-14 10" fill="#3f8f3a"/>
    <circle cx="32" cy="38" r="22" fill="#d8374f"/>
    ${dots([[22,30],[33,25],[43,31],[26,40],[38,39],[47,43],[20,46],[32,50],[42,52]], 3, '#f2788a')}`),

  fig: svg(`<path d="M32 6q4 14 14 22 12 11 6 23-6 9-20 9t-20-9q-6-12 6-23 10-8 14-22" fill="#6b3a73"/>
    <path d="M32 18q-10 16-9 38M34 18q11 17 9 38" stroke="#a56bab" stroke-width="2" fill="none"/>
    <path d="M32 8V3" stroke="#3f8f3a" stroke-width="4"/>`),

  barfi: svg(`<path d="M8 26 32 14l24 12-24 12z" fill="#fff3d6"/>
    <path d="M8 26l24 12v14L8 40z" fill="#e9cf98"/><path d="M56 26 32 38v14l24-12z" fill="#d9b878"/>
    <path d="M17 26l15-7 15 7-15 7z" fill="#d8dde2"/>
    ${dots([[26,25],[36,23],[34,29]], 2.5, '#5c9e3a')}`),

  laddoo: svg(`<circle cx="32" cy="34" r="24" fill="#f4a300"/>
    ${dots([[20,26],[30,18],[43,23],[25,37],[39,34],[49,37],[19,45],[32,48],[44,47]], 3.5, '#ffc53d')}
    ${dots([[31,27],[41,41]], 3, '#5c9e3a')}`),

    // Imarti[0. 45,...].map(...): rotates one circle eight times to form a ring of petals
  imarti: svg(`<g fill="none" stroke="#e8590c" stroke-width="6">
    <circle cx="32" cy="32" r="11"/>
    ${[0,45,90,135,180,225,270,315].map((a) => `<circle cx="32" cy="14" r="8" transform="rotate(${a} 32 32)"/>`).join('')}
    </g>`),
    
  gujiya: svg(`<path d="M6 44q2-30 26-30t26 30z" fill="#e6a95c"/>
    <path d="M6 44q2-30 26-30t26 30" fill="none" stroke="#b9772f" stroke-width="6" stroke-dasharray="3 5" stroke-linecap="round"/>
    <path d="M18 38q14-14 28 0" fill="none" stroke="#f6cf8e" stroke-width="3"/>`),
    
  bittergourd: svg(`<g transform="rotate(40 32 32)">
    <path d="M32 3q15 13 13 33-2 19-13 25-11-6-13-25Q17 16 32 3" fill="#4f8f2f"/>
    <path d="M32 8v50M25 17q-4 18 2 36M39 17q4 18-2 36" stroke="#9acb62" stroke-width="3" stroke-dasharray="4 4" fill="none"/></g>`),

  noodles: svg(`<path d="M10 8l5 4 6-4 5 4 6-4 6 4 5-4 6 4 5-4v48l-5-4-6 4-5-4-6 4-6-4-5 4-6-4-5 4z" fill="#ffd21f"/>
    <path d="M17 38q15 18 30 0z" fill="#c92a2a"/>
    <path d="M20 36q4-8 8 0t8 0 8 0M22 31q4-7 8 0t8 0" fill="none" stroke="#e08700" stroke-width="2.5"/>
    <text x="32" y="23" text-anchor="middle" font-size="11" font-weight="700" fill="#c92a2a">Noodles</text>`),
};


// 18 times mixing emoji's and SVG's
const foods = [
  '🍊', drawings.laddoo, '🍌', drawings.lychee, '🍞', drawings.imarti, '🥬', '🥭',
  drawings.barfi, '🍅', drawings.noodles, drawings.fig, '🧅', drawings.gujiya, '🍰',
  drawings.bittergourd, '🧁', '🥐',
];


const layer = document.createElement('div'); // Creates the background layer
layer.className = 'food-bg';
layer.setAttribute('aria-hidden', 'true');
document.body.prepend(layer); // Inserts it as the first child of the body


// Random decimal in a range
const random = (min, max) => min + Math.random() * (max - min);

// One item per grid cell, so they spread out instead of piling up
function scatter() {
  const columns = window.innerWidth < 600 ? 4 : 8; // 4 * 9 on grid phones and 8 * 5 on wider screens
  const rows = window.innerWidth < 600 ? 9 : 5;
  const items = [];

  for (let i = 0; i < columns * rows; i++) {
    const item = document.createElement('span');
    item.innerHTML = foods[i % foods.length]; // one item per cell, repeating the list
    item.style.left = `${((i % columns) + random(0.05, 0.4)) * (100 / columns)}%`;
    item.style.top = `${(Math.floor(i / columns) + random(0.05, 0.4)) * (100 / rows)}%`;
    item.style.fontSize = `${random(34, 58)}px`;
    item.style.animationDuration = `${random(5, 10)}s`;  // Random size(34 to 58 px) ans speed upto (5 to 10s)
    item.style.animationDelay = `${-random(0, 10)}s`;
    items.push(item);
  }
  layer.replaceChildren(...items); // puts all the items on the page at once
}

scatter();
window.matchMedia('(max-width: 599px)').addEventListener('change', scatter); // rebuilds the grid when crossing 600px
