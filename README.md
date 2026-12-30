# iPad LED

Turns an old iPad into an LED-style desk display. It was made for an iPad mini 3 on iOS 12, and needs no app, no account and no server: it is one web page.

**[Open it](https://elmastahsin.github.io/ipad-led/)** in Safari and choose Share → Add to Home Screen. The texts are in Turkish and the place is Ankara; [both can be changed](#make-it-yours).

![The live scene: a robot at a desk on a roof terrace in Ankara](docs/scene.webp)

## Two views

**The live scene** is a roof terrace in Ankara.

- The sun, the moon and the weather follow the real ones. When it rains, the robot sits under an umbrella.
- The city is your day. It starts low every morning, and each answer Claude Code finishes adds a floor, with fireworks for every tenth.
- The robot types while Claude Code works, asks when it has a question and holds up a sign when it needs approval. It dances to your music, and in between it waters the plant, pets the cat or looks at the stars.
- The balloon flies as high as gold stands that day. At night every song has northern lights in its own colours.
- Tap a robot to send a pigeon across the terrace, or the cat for a flight.

**The boxes** show one thing each, and change with a different LED effect every time.

![The boxes with Claude Code waiting and a song playing](docs/screenshot.webp)

| Box | Shows |
| --- | --- |
| Weather | now, the day's high and low |
| Gold and crypto | gold in lira or dollars; BTC and ETH. They share a box and take turns |
| Currency | dollar and euro in lira |
| Focus timer | 25 minutes of work, 5 of rest |
| Year | the days that are left |
| Earthquake | only after one of magnitude 4 or more within about 550 km in the last 24 hours. It is not an early warning |
| Claude Code, music, meeting | only while there is news from a Mac |

## Use

- **Tap the clock** (in the scene, anywhere else than the robots and the cat) to choose the view, the boxes and their order, and to connect a Mac.
- **Tap a box** for its other view, for example another kind of gold, or to start the focus timer.
- **Swipe sideways** to show one box alone, and again to go back.
- **Swipe up or down** for the next boxes. They also change by themselves.

## Make it yours

Fork the repo, turn on GitHub Pages for `main`, and change:

- the place: `lat`, `lon` and `city` in `modules/weather/manifest.json`, and `lat` and `lon` in the `manifest.json` of `modules/scene` and `modules/earthquake`
- the texts: they are in each `module.js`
- the modules there are: the `MODULES` list in `index.html`

A module is a folder with a `manifest.json` and a `module.js`, in the format of the [DevPixel community modules](https://github.com/iltekin/devpixel-community-modules). It draws on 64×16 pixels with `setPixel`, `drawText`, `textWidth`, `fill` and `clear`, and asks for data with `httpGet`. If it has a function `quiet` that returns true, its box stays away. Read a module before you add it: it runs apart from the page and can't see your code or your songs, but it can contact any address.

`node check.mjs` runs all modules against sample data.

## Connect a Mac

**Music.** In Chrome or Brave open `chrome://extensions`, turn on Developer mode, choose Load unpacked and pick the `extension` folder. Its button shows a 20-character code. Tap the clock on the iPad, enter the code under "Mac bağlantısı", and add the page to the home screen once it says it is connected.

**Meetings.** In Google Calendar's settings, open your calendar and copy its secret address in iCal format. Paste it into the extension. Half an hour before a meeting a cable car sets out in the scene and arrives when it starts.

**Claude Code.** Copy the code in the extension, then run `node scripts/agent-status.mjs setup`. Add this hook to `~/.claude/settings.json` for `UserPromptSubmit`, `PermissionRequest`, `PostToolUse`, `PostToolUseFailure`, `Stop` and `StopFailure`, and for `PreToolUse` with the matcher `AskUserQuestion|ExitPlanMode`:

```json
{ "type": "command", "command": "node", "args": ["/Users/YOU/.config/ipad-led/agent-status.mjs"], "async": true }
```

For `Interrupt` and `SessionEnd` use `"timeout": 5` instead of `"async": true`.

## Privacy

- Songs and status travel through [ntfy.sh](https://ntfy.sh), encrypted with AES-GCM before they leave the Mac. The topics and the key come from your code. ntfy.sh sees your IP address and when messages are sent, not what they say.
- Whoever has the code can read your messages and send their own. It is stored in the browser on both devices, in `~/.config/ipad-led/code`, and for ten minutes in the page's address so that the home screen icon can take it along. Don't share that address.
- The calendar address stays in the browser on the Mac. Only the start times of the next 24 hours are sent, never titles or guests.
- Every unmuted YouTube video counts as a song. The message also says whether YouTube or YouTube Music plays it, for the logo. The hook sends a state, what kind of answer it waits for, the time and how many answers were finished that day, never prompts, paths or project names.
- The page asks open-meteo.com, genelpara.com, seismicportal.eu and coingecko.com for data. They see the iPad's IP address. When genelpara.com refuses because its daily limit is used up, prices worked out from coingecko.com stand in; gold is then marked with "~", because it differs a little from the price in Turkey.
- Pages of the same GitHub account share browser storage, so publish only pages you trust there.

## Credits

The idea and the module format come from [DevPixel](https://devpixel.app), a real LED display made by [Sezer İltekin](https://iltekin.com). If you want real LEDs on your desk, get one. This project is not affiliated with it. `modules/tr-gold-price` is by [iltekin](https://github.com/iltekin), with a second price source added here, under the [MIT license](modules/LICENSE). The LED font is derived from [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), under the [SIL Open Font License 1.1](https://openfontlicense.org).
