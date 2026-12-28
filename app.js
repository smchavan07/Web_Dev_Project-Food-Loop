// ---------- Data ----------
const load = (key) => JSON.parse(localStorage.getItem(key)) || [];
let listings = load('listings');
let reservations = load('reservations');
let requests = load('requests');

// Older saves used the misspelled key "categoy"
listings.forEach((f) => (f.category = f.category || f.categoy || 'Cooked'));

const save = () => {
  localStorage.setItem('listings', JSON.stringify(listings));
  localStorage.setItem('reservations', JSON.stringify(reservations));
  localStorage.setItem('requests', JSON.stringify(requests));
};

const $ = (id) => document.getElementById(id);
const categories = ['Cooked', 'Bakery', 'Fruits'];
const icons = { Cooked: '🍛', Bakery: '🥐', Fruits: '🍎' };

let pickedPoint = null; // location chosen for the next listing
let userPoint = null;   // where the user is, for "Nearest to me"
let activeCategory = '';

// Creates one element with text (textContent is safe against HTML injection)
function make(tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

// A button that the delegated listeners can identify
function actionButton(text, action, id, className = '') {
  const button = make('button', text, className);
  button.type = 'button';
  Object.assign(button.dataset, { action, id });
  return button;
}

// datetime-local inputs need local time written as YYYY-MM-DDTHH:mm
const toLocalInput = (ms) =>
  new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

const providerOf = (item) => item.provider || 'Anonymous';

// Average stars a provider has received from collected reservations
function ratingOf(name) {
  const rated = reservations.filter((r) => providerOf(r) === name && r.rating);
  return { count: rated.length, average: rated.length ? sum(rated, 'rating') / rated.length : 0 };
}

const ratingText = (name) => {
  const { average, count } = ratingOf(name);
  return count ? `⭐ ${average.toFixed(1)} (${count})` : 'New provider';
};

// Tells features.js that something happened
const announce = (text) => document.dispatchEvent(new CustomEvent('activity', { detail: text }));

// Animates a number from its current value to the new one
function countUp(element, target) {
  const from = Number(element.textContent) || 0;
  element.dataset.target = target;
  const start = performance.now();
  const frame = (now) => {
    if (Number(element.dataset.target) !== target) return; // a newer value took over
    const t = Math.min((now - start) / 800, 1);
    element.textContent = Math.round(from + (target - from) * (1 - (1 - t) ** 3)); // ease out
    if (t < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ---------- Sounds (Web Audio API) ----------
let audio;
let muted = localStorage.getItem('muted') === '1';

function play(...notes) {
  if (muted) return;
  audio = audio || new AudioContext();
  audio.resume();
  notes.forEach((frequency, i) => {
    const start = audio.currentTime + i * 0.1;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.2, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.15);
  });
}

const showSound = () => ($('sound').textContent = muted ? '🔇 Sound off' : '🔊 Sound on');

document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.id === 'sound') {
    muted = !muted;
    localStorage.setItem('muted', muted ? '1' : '0');
    showSound();
  }
  if (button.dataset.action === 'delete') play(330, 220);
  else play(660);
}, true);
showSound();

// ---------- Logged-in user ----------
const currentUser = JSON.parse(sessionStorage.getItem('user')) || { name: '' };
$('welcome').textContent = `Hello, ${currentUser.name} 👋`;
$('foodForm').elements.provider.defaultValue = currentUser.name; // survives form.reset()

// ---------- Dark mode ----------
function setTheme(dark) {
  document.body.classList.toggle('dark', dark);
  $('theme').textContent = dark ? '☀️ Light' : '🌙 Dark';
  localStorage.setItem('theme', dark ? 'dark' : 'light');
}
$('theme').addEventListener('click', () => setTheme(!document.body.classList.contains('dark')));
setTheme(localStorage.getItem('theme') === 'dark');

// ---------- Toast (with optional Undo) and confetti ----------
let toastTimer;
function toast(message, undo) {
  $('toast').textContent = message;
  if (undo) {
    const button = make('button', 'Undo');
    button.addEventListener('click', () => {
      undo();
      toast('Restored');
    });
    $('toast').append(button);
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').textContent = ''), undo ? 6000 : 3000);
}

function confetti() {
  for (let i = 0; i < 24; i++) {
    const piece = make('span', ['🎉', '💚', '🍎', '🥐'][i % 4], 'confetti');
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.animationDelay = `${Math.random() * 0.4}s`;
    piece.addEventListener('animationend', () => piece.remove());
    document.body.append(piece);
  }
}

// ---------- Map ----------
const map = L.map('map').setView([19.9975, 73.7898], 12); // Nashik
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap contributors',
  maxZoom: 19,
}).addTo(map);

const markers = L.layerGroup().addTo(map);
let pickMarker;
const nearby = L.layerGroup().addTo(map); // you + search radius
let accuracyCircle;
let watchId = null;

const showPicked = (text) =>
  document.querySelectorAll('.picked').forEach((p) => (p.textContent = text));

function setPickup(latlng) {
  pickedPoint = L.latLng(latlng);
  if (!pickMarker) {
    pickMarker = L.marker(pickedPoint, { draggable: true }).addTo(map);
    pickMarker.on('dragend', () => {
      clearAccuracy();
      setPickup(pickMarker.getLatLng());
    });
  }
  pickMarker.setLatLng(pickedPoint);
  showPicked(`✅ Pickup point: ${pickedPoint.lat.toFixed(5)}, ${pickedPoint.lng.toFixed(5)}`);
}

function stopWatching() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
}

function clearAccuracy() {
  if (accuracyCircle) accuracyCircle.remove();
  stopWatching();
}

map.on('click', (e) => {
  clearAccuracy();
  setPickup(e.latlng);
});

// Listens for up to 15 seconds and keeps the most accurate reading
$('locate').addEventListener('click', () => {
  clearAccuracy();
  let best = Infinity;
  toast('Finding your location...');
  const id = navigator.geolocation.watchPosition(
    ({ coords }) => {
      if (coords.accuracy >= best) return;
      best = coords.accuracy;
      const here = [coords.latitude, coords.longitude];
      userPoint = L.latLng(here);
      if (accuracyCircle) accuracyCircle.remove();
      accuracyCircle = L.circle(here, { radius: best, color: '#4cc9ff' }).addTo(map);
      setPickup(here);
      map.fitBounds(accuracyCircle.getBounds(), { maxZoom: 18 });
      toast(`Accurate to about ${Math.round(best)} metres`);
      if (best <= 20) stopWatching();
    },
    () => {
      if (best === Infinity) toast('Could not get your location. Allow location access.');
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  watchId = id;
  setTimeout(() => watchId === id && stopWatching(), 15000);
});

$('toMap').addEventListener('click', () => (location.hash = '#/location'));
$('backToForm').addEventListener('click', () => (location.hash = '#/food'));

// ---------- Pages (hash routing) ----------
function showPage() {
  const name = location.hash.replace('#/', '');
  const page = ['food', 'location', 'stats'].includes(name) ? name : 'food';
  document.querySelectorAll('.page').forEach((el) => el.classList.toggle('active', el.id === `page-${page}`));
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('active', a.dataset.page === page));
  // Leaflet cannot measure a hidden box, so it must re-measure once visible
  if (page === 'location') map.invalidateSize();
}
window.addEventListener('hashchange', showPage);

// ---------- Charts ----------
const statusChart = new Chart($('statusChart'), {
  type: 'pie',
  data: {
    labels: ['Available', 'Reserved', 'Expired'],
    datasets: [{ data: [0, 0, 0], backgroundColor: ['#2e9e5b', '#f2a93b', '#d9534f'] }],
  },
});

const categoryChart = new Chart($('categoryChart'), {
  type: 'bar',
  data: {
    labels: categories,
    datasets: [{ label: 'Servings available', data: [0, 0, 0], backgroundColor: '#4a90d9' }],
  },
  options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
});

const sum = (items, key) => items.reduce((total, item) => total + (item[key] || 0), 0);

const wasteChart = new Chart($('wasteChart'), {
  type: 'bar',
  data: {
    labels: categories,
    datasets: [
      { label: 'Rescued', data: [0, 0, 0], backgroundColor: '#2e9e5b' },
      { label: 'Wasted', data: [0, 0, 0], backgroundColor: '#d9534f' },
    ],
  },
  options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
});

function updateAnalytics() {
  const expired = listings.filter((f) => f.deadline <= Date.now());
  const rescued = categories.map((c) => sum(listings.filter((f) => f.category === c), 'reserved'));
  const wasted = categories.map((c) => sum(expired.filter((f) => f.category === c), 'quantity'));
  const total = (list) => list.reduce((a, b) => a + b, 0);
  const saved = total(rescued);
  const lost = total(wasted);

  $('rescueRate').textContent = saved + lost ? `${Math.round((saved / (saved + lost)) * 100)}%` : '–';
  $('rescuedKg').textContent = `${(saved * 0.4).toFixed(1)} kg`;
  $('wastedKg').textContent = `${(lost * 0.4).toFixed(1)} kg`;
  $('insight').textContent = lost
    ? `💡 ${categories[wasted.indexOf(Math.max(...wasted))]} food is wasted the most. List it earlier or allow more collection time.`
    : '💡 Nothing has expired unclaimed so far.';
  wasteChart.data.datasets[0].data = rescued;
  wasteChart.data.datasets[1].data = wasted;
  wasteChart.update();
}

function renderProviders() {
  const names = [...new Set([...listings, ...reservations].map(providerOf))];
  names.sort((a, b) => ratingOf(b).average - ratingOf(a).average);
  fill('providers', names.map((name, i) => {
    const row = make('li');
    row.append(make('span', `${['🥇', '🥈', '🥉'][i] || '•'} ${name}`), make('span', ratingText(name)));
    return row;
  }), 'No providers yet.');
}

function updateStats() {
  updateAnalytics();
  const active = listings.filter((f) => f.deadline > Date.now());
  const expired = listings.filter((f) => f.deadline <= Date.now());
  const saved = sum(listings, 'reserved');

  statusChart.data.datasets[0].data = [sum(active, 'quantity'), saved, sum(expired, 'quantity')];
  categoryChart.data.datasets[0].data = categories.map((c) => sum(active.filter((f) => f.category === c), 'quantity'));
  statusChart.update();
  categoryChart.update();

  countUp($('statShared'), sum(listings, 'quantity') + saved);
  countUp($('statSaved'), saved);
  const [level, next] =
    saved >= 50 ? ['🌳 Food Hero', 'Top level reached!'] :
    saved >= 10 ? ['🌿 Helper', `${50 - saved} more to Food Hero`] :
    ['🌱 Seedling', `${10 - saved} more to Helper`];
  $('statLevel').textContent = level;
  $('statNext').textContent = next;
}

// ---------- Display ----------
const distance = (f) => (userPoint && f.location ? userPoint.distanceTo(f.location) : Infinity);
const sorters = {
  urgent: (a, b) => a.deadline - b.deadline,
  most: (a, b) => b.quantity - a.quantity,
  near: (a, b) => distance(a) - distance(b),
};

// Asks for the user's position once, then runs the callback
function withLocation(done) {
  if (userPoint) return done();
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      userPoint = L.latLng(coords.latitude, coords.longitude);
      done();
    },
    () => {
      $('radius').value = '';
      render();
      toast('Allow location access to search by distance');
    });
}

function popup(f) {
  const box = make('div');
  const reserve = make('button', 'Reserve');
  reserve.type = 'button';
  reserve.addEventListener('click', () => openReserve(f));
  const link = make('a', 'Directions ↗');
  link.href = `https://www.google.com/maps/dir/?api=1&destination=${f.location.lat},${f.location.lng}`;
  link.target = '_blank';
  link.rel = 'noopener';
  box.append(make('b', `${f.title} (${f.quantity})`), make('p', `${providerOf(f)} · ${ratingText(providerOf(f))}`), reserve, link);
  return box;
}

function foodCard(f) {
  const minutes = Math.ceil((f.deadline - Date.now()) / 60000);
  const left = minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
  const card = make('article');
  card.append(
    make('div', icons[f.category], `picture ${f.category}`),
    make('span', `⏳ ${left} left`, minutes <= 60 ? 'badge urgent' : 'badge'),
    make('h3', f.title),
    make('p', `👤 ${providerOf(f)} · ${ratingText(providerOf(f))}`),
    make('p', `${f.category}: ${f.quantity} servings`),
    make('p', `Collect before ${new Date(f.deadline).toLocaleString()}`));
  if (distance(f) < Infinity) card.append(make('p', `📏 ${(distance(f) / 1000).toFixed(1)} km away`));
  card.append(actionButton('Reserve', 'reserve', f.id));
  if (f.location) card.append(actionButton('Map', 'map', f.id));
  card.append(actionButton('Delete', 'delete', f.id));
  return card;
}

function requestRow(r) {
  const row = make('li');
  row.append(make('span', `🙋 ${r.need} for ${r.people} people`), actionButton('Fulfilled ✔', 'fulfil', r.id));
  return row;
}

function reservationRow(r) {
  const row = make('li');
  row.append(make('span', `${r.title} × ${r.count} for ${r.name}, pickup ${new Date(r.pickup).toLocaleString()}`));
  if (!r.done) {
    const late = r.pickup < Date.now();
    row.append(make('span', late ? '⚠️ Overdue' : '🕒 Upcoming', late ? 'badge urgent' : 'badge'));
  }
  const controls = make('div');
  if (r.done) {
    for (let star = 1; star <= 5; star++) {
      const button = actionButton(star <= (r.rating || 0) ? '★' : '☆', 'rate', r.id, 'star');
      button.dataset.star = star;
      button.ariaLabel = `Rate ${star} of 5`;
      controls.append(button);
    }
  } else {
    controls.append(actionButton('Add to calendar', 'calendar', r.id), actionButton('Collected', 'collect', r.id), actionButton('Cancel', 'cancel', r.id));
  }
  row.append(controls);
  return row;
}

// Fills a list, or shows a friendly message when it is empty
function fill(id, nodes, emptyText, emptyTag = 'li') {
  $(id).replaceChildren(...(nodes.length ? nodes : [make(emptyTag, emptyText)]));
}

function renderChips() {
  $('chips').replaceChildren(...['', ...categories].map((c) => {
    const chip = actionButton(c ? `${icons[c]} ${c}` : 'All', 'chip', c, 'chip');
    chip.classList.toggle('active', c === activeCategory);
    return chip;
  }));
}

function render() {
  const query = $('search').value.toLowerCase();
  const radius = Number($('radius').value);
  const visible = listings
    .filter((f) =>
      f.title.toLowerCase().includes(query) &&
      (!activeCategory || f.category === activeCategory) &&
      f.quantity > 0 && f.deadline > Date.now() && !f.removed &&
      (!radius || !userPoint || distance(f) <= radius * 1000))
    .sort(sorters[$('sort').value]);

  renderChips();
  renderProviders();
  fill('list', visible.map(foodCard), 'No food listed right now. Add some surplus food above! 🌱', 'p');
  fill('requests', requests.map(requestRow), 'No open requests.');
  fill('reservations', [...reservations].sort((a, b) => !!a.done - !!b.done || a.pickup - b.pickup).map(reservationRow), 'Nothing reserved yet.');

  markers.clearLayers();
  visible.filter((f) => f.location).forEach((f) => {
    L.marker(f.location).bindPopup(popup(f)).addTo(markers);
  });

  nearby.clearLayers();
  if (userPoint) {
    L.circleMarker(userPoint, { radius: 8, color: '#ff4fa3', fillOpacity: 1 }).bindTooltip('You').addTo(nearby);
    if (radius) L.circle(userPoint, { radius: radius * 1000, color: '#ff4fa3', fillOpacity: 0.05 }).addTo(nearby);
  }

  updateStats();
  document.dispatchEvent(new CustomEvent('rendered'));
}

const commit = () => {
  save();
  render();
};

// ---------- Events ----------
$('foodForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const deadline = new Date(data.deadline).getTime();
  if (deadline <= Date.now()) return toast('Choose a collection time in the future');
  listings.push({
    ...data,
    id: crypto.randomUUID(),
    quantity: Number(data.quantity),
    reserved: 0,
    created: Date.now(),
    deadline,
    location: pickedPoint && { lat: pickedPoint.lat, lng: pickedPoint.lng },
  });
  e.target.reset();
  pickedPoint = null;
  if (pickMarker) pickMarker.remove();
  pickMarker = null;
  clearAccuracy();
  showPicked('No pickup point set (optional).');
  announce(`${data.title} listed by ${data.provider}`);
  toast('Food listed. Thank you! 💚');
  confetti();
  commit();
});

$('requestForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  requests.push({ ...data, id: crypto.randomUUID() });
  e.target.reset();
  announce(`Request: ${data.need} for ${data.people}`);
  toast('Request posted');
  commit();
});

// One delegated listener handles every generated button
document.querySelector('main').addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]');
  if (!button) return;
  const { action, id, star } = button.dataset;
  const food = listings.find((f) => f.id === id);
  const booking = reservations.find((r) => r.id === id);

  if (action === 'chip') {
    activeCategory = id;
    render();
  } else if (action === 'reserve' && food) {
    openReserve(food);
  } else if (action === 'map' && food) {
    location.hash = '#/location';
    // wait for the page to become visible before moving the map
    setTimeout(() => map.setView(food.location, 17), 50);
  } else if (action === 'delete' && food) {
    const backup = [structuredClone(listings), reservations.slice()];
    food.removed = true; // hidden, but still counted in the history
    if (food.deadline > Date.now()) food.quantity = 0;
    reservations = reservations.filter((r) => r.foodId !== id || r.done);
    commit();
    toast(`${food.title} deleted `, () => {
      [listings, reservations] = backup;
      commit();
    });
  } else if (action === 'fulfil') {
    requests = requests.filter((r) => r.id !== id);
    confetti();
    commit();
  } else if (action === 'calendar' && booking) {
    downloadEvent(booking);
  } else if (action === 'collect' && booking) {
    booking.done = true;
    announce(`${booking.title} collected`);
    confetti();
    toast('Collected! Rate the food ⭐');
    commit();
  } else if (action === 'cancel' && booking) {
    const source = listings.find((f) => f.id === booking.foodId);
    if (source) {
      source.quantity += booking.count;
      source.reserved -= booking.count;
    }
    reservations = reservations.filter((r) => r.id !== id);
    toast('Reservation cancelled');
    commit();
  } else if (action === 'rate' && booking) {
    booking.rating = Number(star);
    commit();
  }
});

// ---------- Reservation pop-up (collection scheduling) ----------
let reservingId;
const SLOT_LIMIT = 3; // collectors per half hour, per listing
const HALF_HOUR = 30 * 60000;

// Half-hour slots from now to the deadline (at most one day's worth)
function pickupSlots(food) {
  const times = [];
  let time = Math.ceil(Date.now() / HALF_HOUR) * HALF_HOUR;
  for (; time <= food.deadline && times.length < 48; time += HALF_HOUR) times.push(time);
  if (!times.length) times.push(food.deadline);
  return times.map((t) => ({
    time: t,
    taken: reservations.filter((r) => r.foodId === food.id && r.pickup === t).length,
  }));
}

// Builds a standard .ics calendar file in the browser and downloads it
function downloadEvent(r) {
  const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const title = r.title.replace(/[\\;,]/g, '\\$&');
  const text = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FoodLoop//EN', 'BEGIN:VEVENT',
    `UID:${r.id}`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(r.pickup)}`,
    `DTEND:${stamp(r.pickup + HALF_HOUR)}`, `SUMMARY:Collect ${title}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const link = make('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  link.download = 'pickup.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Reminds once when a pickup is less than 30 minutes away
const reminded = new Set();
function remind() {
  const next = reservations.find((r) => !r.done && !reminded.has(r.id) &&
    r.pickup > Date.now() && r.pickup - Date.now() <= HALF_HOUR);
  if (!next) return;
  reminded.add(next.id);
  toast(`⏰ Collect ${next.title} soon`);
}

function openReserve(food) {
  reservingId = food.id;
  const form = $('reserveForm');
  form.reset();
  form.elements.name.value = currentUser.name;
  $('reserveTitle').textContent = `Reserve ${food.title}`;
  form.elements.count.max = food.quantity;
  const slots = pickupSlots(food);
  form.elements.pickup.replaceChildren(...slots.map(({ time, taken }) => {
    const full = taken >= SLOT_LIMIT;
    const when = new Date(time).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const option = make('option', `${when} ${full ? '(full)' : `(${SLOT_LIMIT - taken} places)`}`);
    option.value = time;
    option.disabled = full;
    return option;
  }));
  if (slots.every((s) => s.taken >= SLOT_LIMIT)) return toast('All pickup slots are full');
  $('reserveDialog').showModal();
}

$('reserveForm').addEventListener('submit', (e) => {
  if (e.submitter && e.submitter.value === 'cancel') return; // dialog closes itself
  const data = Object.fromEntries(new FormData(e.target));
  const food = listings.find((f) => f.id === reservingId);
  const count = Number(data.count);
  if (!food || food.deadline <= Date.now() || count > food.quantity) return toast('That food is no longer available');

  food.quantity -= count;
  food.reserved = (food.reserved || 0) + count;
  reservations.push({
    id: crypto.randomUUID(),
    foodId: food.id,
    title: food.title,
    provider: providerOf(food),
    name: data.name,
    count,
    pickup: Number(data.pickup),
  });
  announce(`${count} × ${food.title} rescued`);
  play(523, 659, 784);
  confetti();
  toast(`${count} serving(s) reserved ✅`);
  commit();
});

$('search').addEventListener('input', render);
$('sort').addEventListener('change', () => {
  if ($('sort').value === 'near') withLocation(render);
  render();
});
$('radius').addEventListener('change', () => {
  if ($('radius').value) withLocation(render);
  render();
});

setInterval(() => {
  render();
  remind();
}, 30000); // update countdowns and hide expired food
render();
showPage();
remind();