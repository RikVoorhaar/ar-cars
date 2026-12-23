# AR Cars

Color a car, a train or a boat on paper, scan it, and watch it drive around a toy town.

AR Cars is a small web app made for a 3-year-old with an iPad or iPhone. Every printed page has
markers in its corners, so the camera knows which vehicle it sees. The drawing becomes the paint
of a 3D vehicle with spinning wheels, and it shows up live on every device that has the town open.

## How to play

1. **Print** a coloring page (A4, landscape). Tap the blue printer button, tap a page and
   choose Print. Photocopies work too.
2. **Color** the vehicle. Keep the four corner markers clean and visible.
3. **Scan** it: tap the big camera button and hold the page in view. The picture is taken by itself.
4. **Tap** the car. Honk! People, animals, buildings, trains and more react too.
5. **Explore** the city: drag to move around, pinch to zoom. Tap a train and the view follows it
   until you drag. There are five railways, a rail yard, a sea port, a zoo with over 40 kinds of
   animals, a Halloween neighborhood where it is always evening, a racing circuit where cars and
   trains go 2.5 times as fast, and a construction site behind a level crossing.
6. **Find the butterflies** hiding around town. Ten make a full collection, and then all
   cars, trains and boats go twice as fast in a cloud of confetti. Stuck? Tap the
   butterfly counter for a hint.

Trains can be colored too. A steam engine picks up the carriages and wagons you scan. The red
train, the metro and the tram each drive on their own line. Boats show up in the port and set sail.

Everything that drives, sails or flies has eyes, and goes faster for a while after a tap. Tap a
train that rests in the rail yard, or a boat in the port, to send it off. The next one that comes
along takes a rest in its place.

Every scan adds a new car. When the town gets busy, the oldest cars park in the garage.

## Run it with Docker

You need Docker with Compose.

```sh
mkdir -p data
docker compose up -d --build
```

The app now runs on <http://127.0.0.1:3017>, reachable from this machine only.

Settings go in a `.env` file next to `docker-compose.yml`:

| Variable | Default | Meaning |
| --- | --- | --- |
| `APP_UID`, `APP_GID` | `1000` | Owner of the files in `data/`. Use the output of `id -u` and `id -g`. |
| `DEBUG_SCANS` | `0` | `1` stores the newest 200 camera photos in `data/debug-scans/`, to find out why a scan fails. |

## Open it on an iPad or iPhone

Browsers only allow camera access over HTTPS, so the device needs an `https://` address. There is
no login: anyone who can open the app can add and delete cars. Keep it on a private network.

[Tailscale Serve](https://tailscale.com/kb/1312/serve) does both. With Tailscale on the server and
on the device, and HTTPS certificates enabled for your tailnet:

```sh
tailscale serve --bg 3017
```

Then open `https://your-server.your-tailnet.ts.net` in Safari. Another HTTPS proxy works too, if it
supports WebSockets and passes on the original `Host` or sets `X-Forwarded-Host`.

For full screen, tap Share, then **Add to Home Screen**, and start the app from its icon.
If the top of the screen looks blurred, the icon is from an older version: remove it, reload the page in Safari and add it again.

## Your data

Everything is in `data/`, which git ignores: `ar-cars.sqlite` (the list of cars), `drawings/` and,
if enabled, `debug-scans/`. To make a backup, stop the app so that the database is complete on disk:

```sh
docker compose stop
tar -czf ar-cars-backup.tar.gz data
docker compose start
```

To restore, stop the app, put the `data/` folder back and start it again.

## Development

You need [Bun](https://bun.sh).

```sh
bun install
bun run dev:server   # API on http://127.0.0.1:3017
bun run dev          # client with hot reload; forwards /api to the server
```

| Command | What it does |
| --- | --- |
| `bun run build` | Build the client into `dist/` |
| `bun run start` | Serve the API and the built client |
| `bun run pages` | Generate the coloring pages again |
| `bun run check` | Check types |
| `bun run test` | Client and shared tests |
| `bun run test:server` | Server tests |

Outside Docker the server also reads `PORT` (default `3017`), `HOST` (default `127.0.0.1`) and
`DATA_DIR` (default `./data`).

## How it works

- **Town:** Three.js, with Svelte 5 for the buttons and menus, built by Vite.
- **Scanning:** js-aruco2 finds the markers on the device itself. The page is flattened and its
  colors are corrected there, and only the flattened drawing is uploaded (unless `DEBUG_SCANS` is on).
- **Vehicles:** one definition per vehicle produces both the printed outline and the 3D body, so the
  coloring lands in the right place.
- **Server:** Bun with SQLite, and WebSockets for live updates.

The code is in `src/client`, `src/server` and `src/shared`. See [REQUIREMENTS.md](REQUIREMENTS.md)
for what the first version should do.

## License

[MIT](LICENSE)
