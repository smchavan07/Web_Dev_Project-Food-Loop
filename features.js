// Extra DOM features. Loads after app.js and reuses its data and helpers.

// ---------- 1. Card flip, countdown ring and drag source ----------
const flipped = new Set(); // remembered, because render() rebuilds the cards

function ring(f) {
  const box = make('div', '', 'ring');
  box.dataset.deadline = f.deadline;
  box.dataset.total = Math.max(f.deadline - (f.created || f.deadline - 6 * 3600000), 1);
  // pathLength="100" lets the dash offset be written as a percentage (fixed markup, no user text)
  box.innerHTML = '<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18"/><circle class="bar" cx="22" cy="22" r="18" pathLength="100"/></svg><small></small>';
  return box;
}

function setFlip(card, on) {
  card.classList.toggle('flipped', on);
  card.querySelector('.front').inert = on; // the hidden face cannot be clicked or tabbed to
  card.querySelector('.back').inert = !on;
}

function decorateCards() {
  document.querySelectorAll('#list article').forEach((card) => {
    const id = card.querySelector('[data-action=reserve]').dataset.id;
    const f = listings.find((item) => item.id === id);
    card.querySelector('.badge').replaceWith(ring(f)); // the ring replaces the text badge
    const front = make('div', '', 'face front');
    front.append(...card.childNodes,
      actionButton('🧺 Add', 'add', id), actionButton('Details', 'flip', id), actionButton('Share', 'share', id));
    const back = make('div', '', 'face back');
    back.append(
      make('h3', f.title),
      make('p', `⚠️ Contains: ${f.allergens || 'not stated by provider'}`),
      make('p', `👤 ${providerOf(f)}`),
      make('p', ratingText(providerOf(f))),
      make('p', f.location ? '📍 Pickup point is on the map' : '📍 No map point added'),
      actionButton('Back', 'flip', id));
    card.append(front, back);
    card.dataset.id = id;
    card.draggable = true;
    setFlip(card, flipped.has(id));
  });
  document.querySelectorAll('#reservations li').forEach((row, i) => {
    const booking = sortedBookings()[i];
    if (booking && !booking.done) row.append(actionButton('🎫 Ticket', 'ticket', booking.id));
  });
  drawRings();
}

const sortedBookings = () => [...reservations].sort((a, b) => !!a.done - !!b.done || a.pickup - b.pickup);

function drawRings() {
  document.querySelectorAll('.ring').forEach((box) => {
    const left = Math.max(box.dataset.deadline - Date.now(), 0);
    const percent = Math.min((left / box.dataset.total) * 100, 100);
    const seconds = Math.floor(left / 1000);
    box.querySelector('.bar').style.strokeDashoffset = 100 - percent;
    box.classList.toggle('low', percent < 25 || seconds < 3600);
    box.querySelector('small').textContent = seconds >= 3600
      ? `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`
      : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  });
}

// requestAnimationFrame pauses by itself in hidden tabs; redraw once per second
let lastSecond = 0;
(function tick() {
  const second = Math.floor(Date.now() / 1000);
  if (second !== lastSecond) {
    lastSecond = second;
    drawRings();
  }
  requestAnimationFrame(tick);
})();

// ---------- 2. Drag-and-drop basket ----------
const basket = new Map(); // food id -> servings

function addToBasket(id) {
  const f = listings.find((item) => item.id === id);
  if (!f) return;
  const count = basket.get(id) || 0;
  if (count >= f.quantity) return toast('No more servings left');
  basket.set(id, count + 1);
  drawBasket();
}

function drawBasket() {
  const rows = [];
  basket.forEach((count, id) => {
    const f = listings.find((item) => item.id === id && !item.removed && item.quantity > 0 && item.deadline > Date.now());
    if (!f) return basket.delete(id); // sold out or expired meanwhile
    basket.set(id, Math.min(count, f.quantity));
    const row = make('li');
    row.append(make('span', `${f.title} × ${basket.get(id)}`), actionButton('Remove', 'drop', id));
    rows.push(row);
  });
  fill('basket', rows, 'Drag a food card here, or press 🧺 Add.');
  $('checkout').disabled = !rows.length;
}

const zone = $('basketZone');
$('list').addEventListener('dragstart', (e) => {
  const card = e.target.closest('article');
  if (card) e.dataTransfer.setData('text/plain', card.dataset.id);
});
zone.addEventListener('dragover', (e) => {
  e.preventDefault(); // required, otherwise the drop event never fires
  zone.classList.add('over');
});
zone.addEventListener('dragleave', () => zone.classList.remove('over'));
zone.addEventListener('drop', (e) => {
  e.preventDefault();
  zone.classList.remove('over');
  addToBasket(e.dataTransfer.getData('text/plain'));
});

// Reserves everything in the basket, using the first free pickup slot of each item
$('checkout').addEventListener('click', () => {
  drawBasket();
  let done = 0;
  basket.forEach((count, id) => {
    const food = listings.find((f) => f.id === id);
    const slot = pickupSlots(food).find((s) => s.taken < SLOT_LIMIT);
    if (!slot) return;
    food.quantity -= count;
    food.reserved = (food.reserved || 0) + count;
    reservations.push({ id: crypto.randomUUID(), foodId: id, title: food.title,
      provider: providerOf(food), name: currentUser.name, count, pickup: slot.time });
    announce(`${count} × ${food.title} rescued`);
    basket.delete(id);
    done++;
  });
  if (done) confetti();
  toast(done ? `${done} item(s) reserved. Check the schedule.` : 'No free pickup slots');
  commit();
});

// ---------- 3. QR pickup ticket ----------
function showTicket(r) {
  const code = r.id.slice(0, 4).toUpperCase();
  $('ticketText').textContent = `${r.title} × ${r.count} · Pickup code ${code}`;
  const canvas = $('qr');
  canvas.hidden = typeof qrcode === 'undefined'; // library failed to load: the code still shows
  if (!canvas.hidden) {
    const qr = qrcode(0, 'M');
    qr.addData(`FOODLOOP:${r.id}:${code}`);
    qr.make();
    const cells = qr.getModuleCount();
    const size = 6;
    canvas.width = canvas.height = (cells + 8) * size; // 4-cell quiet zone
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = '#000';
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        if (qr.isDark(row, col)) pen.fillRect((col + 4) * size, (row + 4) * size, size, size);
      }
    }
  }
  $('ticket').showModal();
}

// ---------- 4. Share a listing ----------
async function share(f) {
  const where = f.location ? ` https://www.google.com/maps?q=${f.location.lat},${f.location.lng}` : '';
  const text = `${f.title} from ${providerOf(f)}, collect before ${new Date(f.deadline).toLocaleString()}.${where}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Food Loop', text });
    else {
      await navigator.clipboard.writeText(text);
      toast('Copied. Paste it to a friend.');
    }
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Copy this message:', text);
  }
}

// One delegated listener for the new buttons
document.querySelector('main').addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === 'flip') {
    flipped.has(id) ? flipped.delete(id) : flipped.add(id);
    setFlip(button.closest('article'), flipped.has(id));
  } else if (action === 'add') addToBasket(id);
  else if (action === 'drop') {
    basket.delete(id);
    drawBasket();
  } else if (action === 'share') share(listings.find((f) => f.id === id));
  else if (action === 'ticket') showTicket(reservations.find((r) => r.id === id));
});

// ---------- 5. Activity feed ----------
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function drawFeed() {
  fill('feed', load('activity').map(({ text, time }) => {
    const minutes = Math.round((time - Date.now()) / 60000);
    const when = minutes > -60 ? relative.format(minutes, 'minute') : relative.format(Math.round(minutes / 60), 'hour');
    const row = make('li');
    row.append(make('span', text), make('small', when));
    return row;
  }), 'No activity yet.');
}

document.addEventListener('activity', (e) => {
  const log = [{ text: e.detail, time: Date.now() }, ...load('activity')].slice(0, 8);
  localStorage.setItem('activity', JSON.stringify(log));
  drawFeed();
});

// ---------- 6. Live sync between tabs ----------
// "storage" fires in every OTHER tab of this site when localStorage changes
window.addEventListener('storage', (e) => {
  if (!['listings', 'reservations', 'requests', 'activity', null].includes(e.key)) return;
  listings = load('listings');
  reservations = load('reservations');
  requests = load('requests');
  render();
});

// ---------- 7. Voice search ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

function applyVoice(phrase) {
  const said = phrase.toLowerCase();
  activeCategory = categories.find((c) => said.includes(c.toLowerCase().replace(/s$/, ''))) || '';
  $('search').value = said
    .replace(/\b(show|find|search|me|for|the|some|food|items?|cooked|bakery|fruits?)\b|[.?!]/g, '')
    .replace(/\s+/g, ' ').trim();
  render();
}

if (Recognition) {
  const listener = new Recognition();
  listener.lang = 'en-IN';
  listener.onresult = (e) => applyVoice(e.results[0][0].transcript);
  listener.onerror = () => toast('Could not hear you. Allow the microphone and try again.');
  $('voice').addEventListener('click', () => {
    try {
      listener.start();
      toast('Listening... say "show me bakery food"');
    } catch { /* already listening */ }
  });
} else $('voice').hidden = true;

// ---------- 8. Command palette (Ctrl+K) ----------
const go = (page) => () => (location.hash = `#/${page}`);
const focusField = (selector) => () => {
  location.hash = '#/food';
  setTimeout(() => document.querySelector(selector).focus(), 50);
};
const commands = [
  ['List surplus food', focusField('#foodForm [name=title]')],
  ['Search food', focusField('#search')],
  ['Open the map', go('location')],
  ['Open charts and ratings', go('stats')],
  ['Switch dark or light mode', () => $('theme').click()],
  ['Turn sound on or off', () => $('sound').click()],
  ['Start the guided tour', () => startTour()],
  ['Log out', () => $('logout').click()],
];
let chosen = 0;
const matches = () => commands.filter(([name]) => name.toLowerCase().includes($('commandInput').value.toLowerCase()));

function drawCommands() {
  $('commandList').replaceChildren(...matches().map(([name, run], i) => {
    const row = make('li');
    const button = make('button', name, i === chosen ? 'chip active' : 'chip');
    button.type = 'button';
    button.addEventListener('click', () => runCommand(run));
    row.append(button);
    return row;
  }));
}

function runCommand(run) {
  $('palette').close();
  run();
}

function openPalette() {
  if (document.querySelector('dialog[open]')) return;
  chosen = 0;
  $('commandInput').value = '';
  drawCommands();
  $('palette').showModal();
}

$('commands').addEventListener('click', openPalette);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
  }
});
$('commandInput').addEventListener('input', () => {
  chosen = 0;
  drawCommands();
});
$('commandInput').addEventListener('keydown', (e) => {
  const found = matches();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    chosen = (chosen + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % (found.length || 1);
    drawCommands();
  } else if (e.key === 'Enter' && found[chosen]) {
    e.preventDefault();
    runCommand(found[chosen][1]);
  }
});

// ---------- 9. Guided tour ----------
const steps = [
  ['#foodForm', 'List your surplus food here.'],
  ['#search', 'Search by name, or use the mic.'],
  ['#basketZone', 'Drag food cards here to reserve several at once.'],
  ['.tabs', 'Switch between food, map and charts.'],
];
let step = 0;

function placeTip() {
  const tip = $('tour');
  if (tip.hidden) return;
  const box = document.querySelector(steps[step][0]).getBoundingClientRect();
  const below = box.bottom + 10;
  tip.style.top = `${below + tip.offsetHeight < innerHeight ? below : Math.max(box.top - tip.offsetHeight - 10, 10)}px`;
}

function showStep() {
  document.querySelector('.spotlight')?.classList.remove('spotlight');
  if (step >= steps.length) return endTour();
  const target = document.querySelector(steps[step][0]);
  target.classList.add('spotlight');
  target.scrollIntoView({ block: 'center' });
  $('tourText').textContent = `${step + 1}/${steps.length}: ${steps[step][1]}`;
  $('tour').hidden = false;
  placeTip();
}

function startTour() {
  location.hash = '#/food';
  step = 0;
  setTimeout(showStep, 50);
}

function endTour() {
  document.querySelector('.spotlight')?.classList.remove('spotlight');
  $('tour').hidden = true;
  localStorage.setItem('toured', '1');
}

$('next').addEventListener('click', () => {
  step++;
  showStep();
});
$('skip').addEventListener('click', endTour);
window.addEventListener('scroll', placeTip);
window.addEventListener('resize', placeTip);
window.addEventListener('hashchange', () => !$('tour').hidden && location.hash !== '#/food' && endTour());

// ---------- 10. Scroll reveal ----------
const revealer = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('seen');
  revealer.unobserve(entry.target);
}));
document.querySelectorAll('main section').forEach((section) => {
  section.classList.add('reveal');
  revealer.observe(section);
});

// ---------- Start ----------
document.addEventListener('rendered', () => {
  decorateCards();
  drawBasket();
  drawFeed();
});
render();
if (!localStorage.getItem('toured')) startTour();