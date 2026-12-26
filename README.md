# crowd[ctrl] - I blame...

## Put it online (recommended, free)
The game is only static files. Drag the `public` folder onto https://app.netlify.com/drop,
or publish it with GitHub Pages, Cloudflare Pages or a Render static site. Share the address.

## Or run it on your computer (same WiFi)
`node server.js`, or double-click `start-windows.bat` / `start-mac.command`.
Open the printed `192.168…` address, not localhost. Phones still need internet (see below).

## How rooms work
- No server of yours and no accounts or API keys. The host's phone runs the game.
- Messages travel through free public MQTT relays (listed in `public/config.js`), encrypted.
  Those relays are run by other people with no uptime promise. For an important event,
  test beforehand or put your own broker in `config.js`.
- The host must keep the game open on screen. If it goes away, the game pauses;
  reloading the same tab brings the room back.
- A 6-letter code is for party privacy, not for secrets. Don't write anything sensitive.

## Rules
- 2 to 150 players. Everyone adds up to 20 questions in the lobby (300 per room).
- Questions are shuffled and anonymous. Only vote totals are shown.
- 20, 30 or 60 seconds per vote; optionally wait for every vote.

## Credits
CtrlBleed and CtrlInk are modified versions of Anton and Archivo Black (SIL Open Font License,
see `public/fonts`). Also uses TweetNaCl, GSAP (its own standard licence) and qrcode-generator.
