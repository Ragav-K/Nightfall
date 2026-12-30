# Nightfall — The Hidden Truth

Version 0.1.0 is a desktop and phone browser game for private sessions of 4–12 players. Abandoned Hospital is the first playable map. Bots can fill vacancies. The original workspace was empty.

## Run locally

Use Node.js 22.13 or later with npm. Development was tested with Node 22.17. The server uses Node's bundled SQLite module, which prints an experimental warning on Node 22. The browser needs WebGL 2 and either a touchscreen or a keyboard and mouse.

From the project folder in PowerShell, run these commands on a fresh checkout.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Development uses Vite middleware, Express and Socket.IO on one port. Server and shared code changes require a server restart. For the built client, run the following instead.

```powershell
npm.cmd run build
npm.cmd start
```

Use Ctrl+C to stop the server. To change ports, set `$env:PORT='5180'` before starting. Reload the browser after rebuilding. No CDN, external database, cloud account or API key is required.

### Playing with friends

1. **Play** creates a practice lobby with five bots. Choose **Start match** when ready.
2. **Create Room** opens a private lobby for friends. Pick a character and name before joining or use the pencil beside your name in the lobby.
3. Share the six-character code or **Copy invite**. Friends must connect to the same running server. Each player needs a unique name. A tab refresh preserves the session. Use independent profiles or separate devices to simulate distinct guests.
4. **Match rules** controls the player limit (default 10), Mafia count, night, discussion and vote durations, special roles, self-protection and role disclosure. The host can remove players or add bots. The host starts after all other connected players are ready.
5. To play on a trusted LAN, start the built server with the following environment. This exposes the game to other devices on that network. Use the host PC's LAN address in the browser before copying invites, for example `http://192.168.1.20:5173`. A loopback invite only works on the host PC. If clipboard access is unavailable, the lobby displays the link for manual copying.

```powershell
$env:HOST='0.0.0.0'
$env:PORT='5173'
npm.cmd start
```

The default address is loopback. No public deployment, matchmaking service, external tunnel or firewall change is included. For internet play, a deployment needs HTTPS, same-origin Socket.IO upgrades and a persistent writable directory for SQLite. The current server is designed for one process.

## Render deployment

[Create the Render Blueprint](https://dashboard.render.com/blueprint/new?repo=https://github.com/Ragav-K/Nightfall) from the public [Nightfall repository](https://github.com/Ragav-K/Nightfall). The included `render.yaml` configures one free Node web service. It serves the client and Socket.IO on the same port. Check `/health` and open the service URL to create a room. Share this HTTPS link with phone players. Free services can sleep after 15 minutes of inactivity and use temporary storage. Restarts end active rooms and can erase SQLite history. See [Render free services](https://render.com/docs/free).

## Controls

On phones, drag the transparent left stick to move. Push to its edge to sprint. Use the right stick to look around. The buttons above the sticks toggle crouching and switch camera shoulders. Tap the flashlight, role action and interaction prompts directly. The minimap opens the field guide. Portrait and landscape are supported. Bots choose unused characters first. Human players can choose the same survivor.

| Input | Action |
| --- | --- |
| WASD | Move relative to camera |
| Mouse | Drag to turn or click the world to lock the pointer. Escape releases the pointer. Arrow keys also turn the camera. |
| Hold Shift | Sprint while stamina lasts |
| Hold Ctrl or press Z | Crouch while held or toggle crouch |
| V | Switch camera shoulders |
| E | Interact with the nearest indicated object or inspect a hiding spot as Mafia |
| C | Hide in or leave a nearby locker, bed, desk or cupboard |
| F | Switch the flashlight on or off |
| Q | Use the role action. Doctors and Bodyguards choose a target from the roster. |
| M | Floor plan, objectives, evidence and private notes |
| Tab | Player list and local mute controls |
| Enter | Chat or send a message |
| Esc | Close the current panel or open settings. The server keeps running. |

Open **Character** to preview any of the twelve survivors. Drag the model or focus it and press the left and right arrow keys to turn it. Click the footprint button to cycle through idle, walking, running and crouching. Use the magnifier for a close-up or full body view. The flashlight and reset buttons let you check the equipment and restore the front view. In **Settings**, enable **Reduce menu motion and sprint zoom** to keep the field of view steady while running.

## Match rules

After a seven-second private reveal, explore the hospital at night. The flashlight drains while switched on. Reset CCTV, restore oxygen, analyse a blood sample, restore backup power, recover the CT scan and restart the drainage pumps. Finishing all six recharges the living players' lights. The brass key in Security opens the records vault and morgue. Three pairs of service hatches link distant rooms. Read the admission ledger at the reception desk, compare documents and check the security feeds. CCTV shows recent sightings.

The hospital spans 42 × 74 metres. The south wing occupies z = 27 to 37 and the basement extension occupies z = −37 to −27. Keep the scanner and boiler footprints in `shared/hospital.ts` aligned with their meshes in `src/world/hospital.ts`.

Nearby chat reaches eight metres. Mafia have a private channel. Mafia attacks, Detective checks and Journalist sightings require a visible target within three metres. Doctors prevent attacks and Bodyguards can intercept them at the cost of their own lives. A Hacker can review camera records remotely. A Traitor knows Mafia teammates and counts for parity. Ability uses reset each night. Hidden players are concealed from other clients until they leave or a Mafia inspection succeeds.

At dawn, the group meets at reception for discussion and private voting. Each living player can submit one vote. A tie or a winning skip vote spares everyone. When all Mafia are eliminated, Survivors win. Mafia win when their living side reaches parity. A surviving Traitor alone cannot keep the Mafia in play. Ghosts can move as spectators but cannot chat, interact, use a role action or vote. Results reveal roles and individual statistics. The host can rematch or return everyone to the lobby.

## Project structure

| Path | Responsibility |
| --- | --- |
| `shared/types.ts` | Typed actions, public players, per-recipient snapshots, role and settings contracts |
| `shared/maps.ts`, `shared/hospital.ts` | Map catalog, geometry, spawn points, meeting point, collision sweeps, sight lines, sound emitters, hiding and task definitions |
| `shared/movement.ts` | Shared speed limits, acceleration, braking, wall sliding and steering around other players |
| `server/index.ts`, `server/transport.ts` | Express, same-origin sockets, sessions, input limits, room isolation and per-client updates |
| `server/bots.ts`, `server/social.ts` | Night decisions, observation memory, statements and ballots |
| `src/world/actions.ts`, `src/world/playback.ts` | Interaction poses, timing, reach and concealment |
| `server/room.ts`, `server/rules.ts`, `server/navigation.ts` | Phase clock, role dealing, validation, abilities, collisions, investigations, voting, victory and bot navigation |
| `server/history.ts` | SQLite guest profiles, host rules, match history and per-player statistics in `.nightfall/history.sqlite` |
| `src/main.tsx`, `src/client.ts` | Session and guest IDs, React screens, user preferences, lazy 3D loading, error and connection status |
| `src/Menu.tsx`, `src/Lobby.tsx` | Main menu, character options, invitation links, roster, match rules and location browser |
| `src/world/` | Direct Three.js rendering, procedural character rig, controller, camera collision, instanced furniture, floor levels, shader lighting, signs and reflections |
| `src/match/` | HUD, floor plan, chat, private notes, discussion, voting and results |
| `src/audio.ts` | Gesture-activated Web Audio effects, distance and stereo panning, environmental emitters, footsteps, heartbeat, doors and phase cues |
| `public/` | Local original menu artwork, location previews, survivor portraits, print texture and icon |
| `tests/` | Game rules, live sockets, navigation and browser checks |

The game uses React, TypeScript, Vite, Framer Motion and CSS. A direct Three.js render loop owns the WebGL resources and instanced geometry. The server filters hidden and occluded positions, secret roles, ballots, messages and notes per recipient. It validates ability range, role, cooldown, map access and phase. Disconnected seats are reserved for 60 seconds. The first connected human takes over an absent host's controls. Explicitly leaving forfeits a living seat. Active rooms are held in memory and disappear on restart.

Guest identifiers and preferences use browser storage. Session tokens are tab-scoped. There are no passwords or cross-device account recovery. The SQLite history contains display names, IDs, match settings, role and performance records. Bot participation is recorded separately from human accounts. Keep the database directory private.

### Character movement and collision

The server simulates directional input at 15 Hz in steps no longer than 1/60 second. The local client predicts movement immediately. When a snapshot arrives, `src/world/motion.ts` replays recent unacknowledged input and eases the player back toward the server position. It smooths other players' movement using their positions and velocities. Both paths check collisions during corrections.

The server sends short-lived visual cues after accepting actions. Hiding and exiting are private. Witnesses are selected at the instant of a strike. A collapse uses the last visible pose, so a hidden or spectating player's position never supplies animation coordinates. The visual step toward a fixture uses a collision sweep and leaves the server position unchanged. Run `npm run build` and `npm run test:interactions` to capture the six actions.

The shared solver sweeps a disc of radius 0.45 m along the movement path. It stops the part of the motion directed into a surface and keeps the part parallel to it. Rounded corners allow diagonal movement past obstacles. The hospital includes wall trim, door frames, closed doors, stair rails and furniture in its collision geometry. Bot routes also account for body clearance and door state. Players steer gently around each other so one player cannot easily block a doorway.

`src/world/survivor.ts` assembles the same twelve characters for the match and `Preview.tsx`. Touch devices and Low quality use a lower-resolution face mesh and fewer cylinder and sphere segments during matches. Distant survivors skip eye and jacket details. The character preview retains full detail. The custom geometry for faces, hair, garments, gloves and boots lives in `faces.ts`, `clothing.ts` and `gear.ts`. Each shape is generated once per scene and shared among players through instancing. The backpack and accessories in `wardrobe.ts` are independent of the player's role.

`gait.ts` uses distance travelled to coordinate heel strike, toe push-off, arm swing, hip rotation and weight transfer. The foot stays planted through the support phase on level ground at steady forward speed. The feet adapt to stair height, strides shorten beside walls and the flashlight retracts in tight spaces. Each foot casts a separate contact shadow. Footstep audio triggers on the animation's contact frame. The following settings match the server, client and character preview.

| Movement | Speed (m/s) | Full stride (m) | Steps per minute |
| --- | ---: | ---: | ---: |
| Crouch | 1.18 | 1.18 | 120 |
| Brisk walk | 2.04 | 1.70 | 144 |
| Sprint | 5.10 | 3.14 | 195 |

`camera.ts` checks the view against obstacles at camera height, including signs and doorways. It draws the camera in when blocked and eases it back out when clear. Nearby characters fade when they obscure the view.

## Adding a location

1. Create a `GameMap` definition under `shared/`. Use metres, centered X/Z coordinates and north along negative Z. Give every interaction a stable ID. Include twelve valid spawns, collision rectangles, room labels, meeting point, interactive bounds, restricted doors, key dependencies, passages, lights, audio sources, tasks and a thumbnail.
2. Supply the environment drawing, floor elevation and moving door functions in `src/world/`. Register them under the environment ID in `World.tsx`. The current hospital has instanced models and a stair-connected lower level. Expansion locations need their own geometry and artwork.
3. Add appropriate effects for new audio source types and any environmental task effects. Common tasks, doors, clues, access checks, CCTV, hiding and phase logic already use shared definitions.
4. Extend the traversal and browser tests. Check positive dimensions, every spawn, both sides of passages, access before and after collecting keys, sight lines, audio and server synchronization.
5. Register the finished definition in `MapManager` and remove its preview-only entry. Only entries in the playable registry are accepted by the server.

## Verification

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run test:appearance
npm.cmd run test:mobile
npm.cmd run test:browser
npm.cmd run test:controls
```

Browser checks use Playwright and a built `dist/`. They start temporary loopback servers with in-memory databases. They detect installed Chrome or Edge on Windows, respect `CHROME_BIN`, or use Playwright Chromium. Run `npx.cmd playwright install chromium` if needed. Screenshots are written to `.test-output/`. The optional `node tests/practice.mjs` captures a practice walkthrough against an already running server. Set `BASE_URL` to override its default port of 5173.

- The 35 automated tests cover all 4–12 role pack sizes, isolated rooms, unauthorized map selection, role privacy, movement, reachability, hiding, detective checks, attacks, both protection roles, votes, ties, both win conditions, bot play, host migration, reconnects and timeouts. Collision checks include the camera on both shoulders, local and remote movement around corners, and rendered geometry in 720 sampled poses across five wall clearances. Gait tests check foot placement, arm timing, weight transfer and the airborne part of a run.
- The phone test checks simultaneous touch movement and camera input, release, crouch and the map at 390×844, 844×390 and 667×320 in Chromium. Check physical devices separately. Regenerate the twelve in-game thumbnails with `node --import tsx tests/portraits.mjs`.
- The appearance check renders all twelve close-ups and captures each movement from the side. Use these images to review modelling and posture after changing the rig.
- The multiplayer browser scenario uses four separate Chrome contexts. It joins by link and code, verifies replicated settings and movement, checks private role messages, reloads one player, sends proximity and meeting chat, votes through a survivor victory and rematches.
- The full-room scenario uses one browser and eleven bots. It checks both crouch controls, switches camera shoulders, sprints into a locker, hides and exits, walks up against the reception desk, reads the ledger and checks the field guide and roster.

## Remaining work

- The four additional locations use floor plans in `shared/locations.ts` and rendering in `src/world/interior.ts`. Each room occupies a 12 m square. `landmarks()` in `shared/locations.ts` supplies placements for both collision bounds and the instanced models in `src/world/landmarks.ts`. Keep the fixture list in room order. Test connectivity with `npm test` and run `npm run build` followed by `npm run test:locations` to verify lobby selection and movement.
- The game has environmental and interface effects. The generated instrumental score could not be downloaded and is absent. Voice chat is deferred.
- Bespoke concealment poses and stronger bot strategy remain future work. Bots use simple movement, target selection and canned discussions.
- Verify performance with twelve human clients on different devices, long sessions, high latency and packet loss. Moderation, persistent authentication and further abuse testing remain future deployment work.

