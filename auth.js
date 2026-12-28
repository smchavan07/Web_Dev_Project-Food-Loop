// Demo authentication: everything stays in this browser (no server)
const $ = (id) => document.getElementById(id);
const form = $('authForm');
const users = JSON.parse(localStorage.getItem('users')) || {}; // keyed by phone number
let signingUp = false;
let attempts = 0;

if (localStorage.getItem('theme') === 'dark') document.body.classList.add('dark');

const toHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

// PBKDF2: a deliberately slow, salted hash, so the PIN is never stored as plain text
async function hashPin(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return toHex(bits);
}

function setMode(signup) {
  signingUp = signup;
  form.reset();
  $('message').textContent = '';
  $('heading').textContent = $('submit').textContent = signup ? 'Create account' : 'Log in';
  $('switch').textContent = signup ? 'Already registered? Log in' : 'New here? Create an account';
  document.querySelectorAll('.signup-only').forEach((input) => {
    input.hidden = !signup;
    input.required = signup;
  });
}

function start(phone) {
  sessionStorage.setItem('user', JSON.stringify({ phone, name: users[phone].name }));
  location.replace('index.html');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const { name, phone, pin, confirm } = Object.fromEntries(new FormData(form));
  const show = (text) => ($('message').textContent = text);

  if (signingUp) {
    if (users[phone]) return show('This number is already registered. Please log in.');
    if (pin !== confirm) return show('The two PINs do not match.');
    if (!name.trim()) return show('Enter your name.');
    const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    users[phone] = { name: name.trim(), salt, hash: await hashPin(pin, salt) };
    localStorage.setItem('users', JSON.stringify(users));
    return start(phone);
  }

  const user = users[phone];
  if (user && (await hashPin(pin, user.salt)) === user.hash) return start(phone);

  // Same message for both mistakes, so it does not reveal who is registered
  show('Wrong phone number or PIN.');
  if (++attempts >= 5) {
    $('submit').disabled = true;
    show('Too many attempts. Wait 30 seconds.');
    setTimeout(() => {
      attempts = 0;
      $('submit').disabled = false;
      show('');
    }, 30000);
  }
});

$('switch').addEventListener('click', () => setMode(!signingUp));

// Arriving from the logout button always ends the session
if (location.search === '?logout') sessionStorage.removeItem('user');
if (sessionStorage.getItem('user')) location.replace('index.html');
setMode(false);