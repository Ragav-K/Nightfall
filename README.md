# Nightfall — The Hidden Truth

**[Play Nightfall](https://play-nightfall.onrender.com)** · [Controls](#controls) · [Run locally](#run-locally) · [Development guide](DEVELOPMENT.md)

A browser-based social deduction game for **4–12 players**. Explore five locations at night, compare evidence at dawn and vote on whom to trust. Friends can play together on phones and computers. Bots can fill empty seats.

![A detective exploring the hospital reception with other survivors and touch controls](docs/hospital.jpg)

## Choose a location

The host can open **Select location** in the lobby, choose a map and press **Select map** before starting. All five support 4–12 players, including bots.

| Map | Tasks | Key location | Shortcuts |
| --- | ---: | --- | --- |
| Abandoned Hospital | 6 | Security | Dispatch ↔ Pump room, plus two other routes |
| Demolished School | 5 | Staff room | Canteen ↔ Workshop, Science lab ↔ Equipment store |
| Haunted Mansion | 5 | Study | Conservatory ↔ Tunnels, Library ↔ Chapel |
| Underground Research Facility | 7 | Control room | Freight lift ↔ Server room, Airlock ↔ Observation |
| Abandoned Prison | 6 | Guard room | Cell blocks ↔ Transport, Infirmary ↔ Weights room |

## Start a match

- **Practice** — Select **Play** to open a lobby with five bots, then **Start match**.
- **Host** — Select **Create Room** and share **Copy invite** or the six-character code. For 11 or 12 players, raise the default limit of 10 under **Match rules**.
- **Join** — Open the invitation or choose **Join Room**, enter the code, pick a unique name and select **Ready up**. The host starts once everyone is ready.

Choose one of 12 survivors under **Character**. Clothing and equipment are cosmetic. Keep your assigned role secret.

## How to win

**Survivors** win by voting out every Mafia member. Check CCTV, search for clues, protect allies and compare stories. Completing every task on the map recharges flashlights.

- **South wing** — Enter Imaging from Security to recover the CT scan. Follow the teal stripes through Recovery to Dispatch and check the log by the Triage entrance.
- **Basement** — Follow the yellow stripes from the Boiler room through Laundry to restart the drainage pumps. The maintenance shaft in the Pump room leads back to Dispatch and works in both directions.

**Mafia** win when their side equals or outnumbers the other living players. Isolate targets, use hiding spots and deflect suspicion during discussion. A tied vote or a winning skip spares everyone.

## Playing with bots

Bots look for keys, use shortcuts and choose when to sprint, hide or check a locker. They pause to operate doors and equipment. During meetings they can share a sighting, question an accusation or skip a vote when the evidence is weak. Mafia bots prefer isolated targets.

Sprinting within six metres can make a bot turn to look behind it. Walls and shut doors block the sound. A bot has to see you before it can identify you. Tall furniture blocks sight, and crouching can put you below the top of a counter.

Try asking **“Who saw Elena?”** or **“Milo, who did you see?”** in meeting chat. Use the names in your lobby. Bots can answer these questions from their own sightings that night. They may stay quiet if they missed the encounter or already answered.

Watch who is nearby before using **Strike**. A witness within 10 metres with a clear view of both players can see the attack and report it at the meeting. Hiding, leaving cover and searching a hiding place play private animations.

Picking up a key, reading a clue and checking CCTV each have a distinct motion. Nearby players can see the gesture. Your inventory and notes stay private. Walking away releases your character's hands while keeping the result of an accepted action.

## Graphics on phones

Nightfall adjusts 3D resolution as frame times change. Text and touch controls stay at screen resolution. If play still feels choppy, select **Low** in Settings. Shadows from walls and furniture are calculated when you first load a map and reused on later visits.

## Controls

| Action | Keyboard and mouse | Phone |
| --- | --- | --- |
| Move and sprint | WASD, hold Shift to sprint | Left stick, push to the edge to sprint |
| Look around | Drag the mouse or click to lock | Right stick |
| Crouch | Hold Ctrl or toggle Z | Button above left stick |
| Swap camera shoulder | V | Button above right stick |
| Interact or hide | E or C | Tap the nearby prompt |
| Flashlight and role ability | F and Q | Tap the flashlight or role action |
| Map and notes | M | Tap the minimap |
| Chat, players and settings | Enter, Tab and Esc | Tap the corresponding icons |

Use a WebGL 2 browser. Both phone orientations work. Landscape leaves more room for the two transparent sticks. If you disconnect, reopen the same tab within 60 seconds to reclaim your seat.

## Run locally

Install Node.js 22.13 or newer and npm. From a terminal, run

```sh
git clone https://github.com/Ragav-K/Nightfall.git
cd Nightfall
npm ci
npm run dev
```

Open [localhost on port 5173](http://127.0.0.1:5173). Restart the server after editing server or shared code. For phone testing on the same Wi-Fi, follow the [LAN instructions](DEVELOPMENT.md#playing-with-friends).

## Production and deployment

```sh
npm run build
npm start
```

One Node process serves the Vite build and the Socket.IO multiplayer server. The server reads `HOST` and `PORT`. Check `/health` for a successful JSON response.

[Deploy to Render](https://dashboard.render.com/blueprint/new?repo=https://github.com/Ragav-K/Nightfall) using [render.yaml](render.yaml). Keep one instance because rooms live in memory. Restarting the server ends active matches. Guest statistics use SQLite in `.nightfall/`. [Render's free tier](https://render.com/docs/free) can sleep when idle and clear local files on restart.

## Development

The React and Three.js client lives in [src](src/). The [server](server/) handles roles, actions, movement and votes. The client and server share [map definitions and movement rules](shared/).

Run `npm test` for rules, networking, character animation and collision tests. Run `npm run build` before the browser tests.

| Command | Coverage |
| --- | --- |
| `npm run test:browser` | Four browser clients, role privacy, reconnection, voting and rematch |
| `npm run test:mobile` | Touch input, phone layouts and orientation changes |
| `npm run test:interactions` | Task, door, locker, strike and collapse animations in Chrome |
| `npm run test:controls` | A 12-seat room, movement, hiding and evidence |
| `npm run test:locations` | Select, load and walk through all five maps after building |
| `npm run test:locations -- --mobile` | Check the five maps with a touch viewport and verify the 3D pixel budget |
| `npm run test:appearance` | Character close-ups and movement previews |

See [DEVELOPMENT.md](DEVELOPMENT.md) for browser setup, map authoring and planned features.
