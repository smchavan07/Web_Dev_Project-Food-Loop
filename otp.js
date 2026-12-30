// DEMO one-time password: the code is shown on screen instead of being sent by SMS.

// Uses $, users, start() and setMode() from auth.js

const OTP_LIFETIME = 60000; // code is only valid for 60 secs
const otpForm = $('otpForm');
let otp = null; // { code, phone, expires, tries }
let ticker; // current code details and the countdown timer

const otpMessage = (text) => ($('otpMessage').textContent = text); // shows an OTP error

// Stops the timer, discards the code and resets the button
function endOtp(text) {
  clearInterval(ticker);
  otp = null;
  $('codeStep').hidden = true;
  $('sms').textContent = '';
  $('send').disabled = false; // Generates the code 
  $('send').textContent = 'Send OTP';
  otpMessage(text);
}

$('send').addEventListener('click', () => {
  const phone = otpForm.elements.phone;
  if (!phone.reportValidity()) return; // stops if the phone number is invalid


  // A cryptographically random 6-digit code
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0'); // secure random number reduced to 0 to 999999 and .padStart(6, '0') keeps the leadig zeros, so it is always 6 digits
  otp = { code, phone: phone.value, expires: Date.now() + OTP_LIFETIME, tries: 0 }; // remembers the code in memory only

  // Show the code bos, disable send, clear and focus the input
  $('sms').textContent = `📩 Demo SMS: your Food Loop OTP is ${code}`; // shows the demo sms on the screen
  $('codeStep').hidden = false;
  $('send').disabled = true;
  otpMessage('');
  otpForm.elements.code.value = '';
  otpForm.elements.code.focus();

  // Countdown every second; expires the code at zero
  clearInterval(ticker);
  const tick = () => {
    const seconds = Math.ceil((otp.expires - Date.now()) / 1000);
    if (seconds <= 0) return endOtp('OTP expired. Send a new one.');
    $('send').textContent = `Resend in ${seconds}s`;
  };
  tick();
  ticker = setInterval(tick, 1000);
});

// Changing the number cancels the code sent to the old one
otpForm.elements.phone.addEventListener('input', () => otp && endOtp(''));


// Sends the code if none exists, checks expiry
otpForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!otp) return $('send').click(); // Enter pressed before a code was sent
  if (Date.now() > otp.expires) return endOtp('OTP expired. Send a new one.');
  if (otpForm.elements.code.value !== otp.code) {
    if (++otp.tries >= 3) return endOtp('3 wrong attempts. Send a new OTP.');
    return otpMessage(`Wrong OTP. ${3 - otp.tries} attempt(s) left.`);
  }
  // ++otp.tries >= 3: three wrong attempts destroy the code


  const { phone } = otp;
  endOtp('');
  if (users[phone]) return start(phone); // existing user is logged in

  // New number: go to sign-up with the phone already filled in
  showOtp(false);
  setMode(true);
  $('authForm').elements.phone.value = phone;
  $('message').textContent = 'Number verified. Now create your account.';
});

// Swaps between PIN form and OTP form
function showOtp(on) {
  endOtp('');
  otpForm.reset();
  setMode(false);
  $('authForm').hidden = $('switch').hidden = on;
  otpForm.hidden = !on;
  $('heading').textContent = on ? 'Log in with OTP' : 'Log in';
  $('method').textContent = on ? 'Use PIN instead' : 'Log in with OTP';
}

$('method').addEventListener('click', () => showOtp(otpForm.hidden)); // toggles the login method
$('switch').addEventListener('click', () => ($('method').hidden = $('switch').textContent.startsWith('Already'))); // hides the OTP button while signing up 
