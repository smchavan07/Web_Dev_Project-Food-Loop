// Demo authentication: everything stays in this browser (no server)

const $ = (id) => document.getElementById(id); // Short name for getElementByID

const form = $('authForm'); // Keeps a reference to the login form 

const users = JSON.parse(localStorage.getItem('users')) || {}; // Loads regsitered users, keyed by a phone or an empty object

let signingUp = false; // Current mode and count of failed logins 
let attempts = 0;

if (localStorage.getItem('theme') === 'dark') document.body.classList.add('dark'); // Keeps the dark mode on the login page

const toHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join(''); // Turns raw bytes into two-digit-per-byte hex string

// PBKDF2: a deliberately slow, salted hash, so the PIN is never stored as plain text

// Asynchronous because Web Crypto returns promises 
async function hashPin(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return toHex(bits);
}
// crypto.subtle.importKey() : wraps the PIN bytes as PBKDF2 key material
// crypto.subtle.deriveBits() : runs SHA-256 100,000 times with the salt and returns 256 bits
// return toHex(bits) : returns the hash as a text


function setMode(signup) { // Switches between login and signup
  signingUp = signup;
  form.reset(); // Clears old input and errors
  $('message').textContent = '';
  $('heading').textContent = $('submit').textContent = signup ? 'Create account' : 'Log in';
  $('switch').textContent = signup ? 'Already registered? Log in' : 'New here? Create an account';
  document.querySelectorAll('.signup-only').forEach((input) => {
    input.hidden = !signup;
    input.required = signup;
  });
}
// querySelectorAll('.signup-only') : shows and requires name and confirm PIN only in sign-up

// Saves the session in sessionStorage and opens index.html
function start(phone) {
  sessionStorage.setItem('user', JSON.stringify({ phone, name: users[phone].name }));
  location.replace('index.html'); // redirects without leaving a Black-button entry
}

form.addEventListener('submit', async (e) => { // Handles login/ signup
  e.preventDefault();  // Stops the normal page reload
  const { name, phone, pin, confirm } = Object.fromEntries(new FormData(form));
  const show = (text) => ($('message').textContent = text);

  // Object.fromEntries(): Reads all fields into an object
  // const show(): Helper that writes a message

  if (signingUp) { // Rejects a duplicate number, mismatched PINs, blank name
    if (users[phone]) return show('This number is already registered. Please log in.');
    if (pin !== confirm) return show('The two PINs do not match.');
    if (!name.trim()) return show('Enter your name.');
    const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
    users[phone] = { name: name.trim(), salt, hash: await hashPin(pin, salt) };
    localStorage.setItem('users', JSON.stringify(users)); // Saves and Login in
    return start(phone);
  }
  // crypto.getRandomValues(): Creates a random 16-byte salt
  // user[phone] = {name, salt, hash}: Stores the account without the plain PIN

  const user = users[phone];
  if (user && (await hashPin(pin, user.salt)) === user.hash) return start(phone);

  // Same message for both errors and it hides who is registered
  show('Wrong phone number or PIN.');

  if (++attempts >= 5) { // Disables the button for 30 secs using setTimeout
    $('submit').disabled = true;
    show('Too many attempts. Wait 30 seconds.');
    setTimeout(() => {
      attempts = 0;
      $('submit').disabled = false;
      show('');
    }, 30000);
  }
});

// Toggles the mode
$('switch').addEventListener('click', () => setMode(!signingUp));

// Arriving from the logout button always ends the session

if (location.search === '?logout') sessionStorage.removeItem('user'); // clears the session after the logout

if (sessionStorage.getItem('user')) location.replace('index.html');
setMode(false); // starts in login mode
