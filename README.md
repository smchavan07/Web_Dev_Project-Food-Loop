# Web_Dev_Project-Food-Loop
Food Loop: A surplus Food Distribution. Building a platform connecting authorized food providers with organizations or individuals who can collect surplus food.

# Food Loop 🍲
A surplus food redistribution web app. Providers list extra food, and collectors find and reserve it before it goes to waste.
Built with HTML, CSS and vanilla JavaScript. It has no backend and no build step.

## Features

(1) Core Features:
- List, search, filter, sort and reserve food
- Automatic expiry with live countdown rings
- Food requests
- Collection scheduling with half-hour slots and calendar (`.ics`) download
- Provider ratings

(2) Discovery and Analytics 
- Map with pickup points, radius filter and directions
- Charts for food status and category
- Food waste analytics (estimated at 0.4 kg per serving)

(3) Experiences
- Phone and PIN login, plus a simulated OTP login
- Drag-and-drop food basket and QR pickup ticket
- Voice search, command palette (Ctrl+K) and guided tour
- Sharing, activity feed, live sync between browser tabs and dark mode

(4)  Concepts used 

- Structure and style, Semantic HTML, CSS Grid and Flexbox 
- Logic, JavaScript and DOM APIs
- Storage  (`localStorage`, `sessionStorage` )
- Maps ( [Leaflet](https://leafletjs.com/) with OpenStreetMap)
- Charts ([Chart.js](https://www.chartjs.org/))
- QR code ([qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator))

// Structure of my project

(1) index.html     Main app 

(2) login.html     Login and sign-up

(3) style.css      Styles for both pages

(4) app.js         Data, map, charts, reservations, ratings

(5) features.js    Basket, QR, voice, tour, sync and other extras

(6) auth.js        Sign-up and PIN login

(7) otp.js         Simulated OTP login

(8) floating.js    Animated food background


// How to run it locally ?
1. Clone or download this repository.
2. Open the folder in VS Code.
3. Right-click `index.html` and choose **Open with Live Server**.
4. Select **New here? Create an account**.
5. An internet connection is needed for the libraries, fonts and map tiles.

// Limitations of my project:  This is a student demonstration project.
- Login is not secure. All checks run in the browser and can be bypassed. Do not use a real PIN.
- OTP is simulated. The code appears on screen and no SMS is sent.
- Data is local. Listings are not shared between different devices or browsers.
- The QR ticket is not verified by the app.
- Voice search depends on browser support and microphone permission.

// Future scope
- Backend and shared database
- Real authentication with SMS OTP
- Provider and collector roles
- Food photos and nearby-food notifications

