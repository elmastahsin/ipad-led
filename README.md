# iPad LED

An old iPad as an LED-style desk display: clock, weather, exchange rates, gold, crypto, the latest earthquake, a focus timer and the rest of the year. With a Mac it also shows the song playing on YouTube and whether Claude Code is working, done or waiting for you.

![The display with Claude Code waiting and a song playing](docs/screenshot.webp)

**[Open it](https://elmastahsin.github.io/ipad-led/)** in Safari and choose Share → Add to Home Screen. It was made for an iPad mini 3 on iOS 12. The texts are in Turkish and the place is Ankara.

![The live scene: a robot at a desk on a roof terrace in Ankara](docs/scene.webp)

Tap either robot to send a pigeon across the terrace, or tap the cat under the white robot for a flight. The white courier reacts to the same events as the orange robot. It does not track a second agent. At night, music turns the windows into animated color bars.

There are two views, the boxes above and a live scene. In the scene the sun, the moon and the weather follow the real ones, and the robot types while Claude Code works, asks when it has a question, holds up a sign when it needs approval, dances to your music in five ways, and in between waters the plant, pets the cat or looks at the stars.

The city is your day. It starts low every morning, and each job Claude Code finishes adds a floor, set down by a crane, with fireworks for every tenth. The balloon flies as high as gold stands that day. At night every song has northern lights in its own colours.

- **Tap the clock** to choose the view, the boxes and their order, and to connect a Mac.
- **Tap** a module for its other view, for example another kind of gold, or to start the focus timer.
- **Swipe sideways** to show one module alone, and again to go back.
- **Swipe up or down** for the next boxes. They also change by themselves. Gold and crypto share a box and take turns.

## Make it yours

Fork the repo, turn on GitHub Pages for `main`, and change:

- the place: `lat`, `lon` and `city` in the `manifest.json` of `modules/weather` and `modules/scene`, and `lat` and `lon` in `modules/earthquake/manifest.json`
- the modules there are: the `MODULES` list in `index.html`

A module is a folder with a `manifest.json` and a `module.js`, in the format of the [DevPixel community modules](https://github.com/iltekin/devpixel-community-modules). It draws on 64×16 pixels with `setPixel`, `drawText`, `textWidth`, `fill` and `clear`, and asks for data with `httpGet`. Read a module before you add it: it runs apart from the page and can't see your code or your songs, but it can contact any address.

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
- Every unmuted YouTube video counts as a song. The hook sends a state, what kind of answer it waits for, the time and how many jobs were finished that day, never prompts, paths or project names.
- The page asks open-meteo.com, genelpara.com, seismicportal.eu and coingecko.com for data. They see the iPad's IP address.
- Pages of the same GitHub account share browser storage, so publish only pages you trust there.

The earthquake module is not an early warning.

## Credits

The idea and the module format come from [DevPixel](https://devpixel.app), a real LED display made by [Sezer İltekin](https://iltekin.com). If you want real LEDs on your desk, get one. This project is not affiliated with it. `modules/tr-gold-price` is by [iltekin](https://github.com/iltekin), under the [MIT license](modules/LICENSE). The LED font is derived from [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), under the [SIL Open Font License 1.1](https://openfontlicense.org).
