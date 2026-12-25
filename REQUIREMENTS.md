# AR Cars: MVP requirements

A web app showing an isometric toy town. Print a coloring page, color the vehicle,
scan it, and it drives into town. Made for a 3-year-old on an iPad or iPhone.

## Principles
- No reading needed: big tap targets, pictures instead of text, nothing a child can break.
- Every touch does something fun.

## Print
- A4 landscape, black and white, one big side view per page (front of the vehicle points right).
- Four corner ArUco markers. Marker IDs encode the vehicle type, so photocopies work.
- Vehicles: car, van, pickup, bus, fire truck, police car, ambulance, monster truck,
  race car, ice cream truck.

## Scan
- One big button opens the camera. Capture is automatic once all four markers are visible,
  sharp and steady. No confirmation.
- Detection, flattening and white balancing (using the paper's white) happen on the device.
  Only the flattened drawing is uploaded.
- Every scan adds a new car. About 25 drive at once; the oldest park in the garage.

## Town
- Isometric camera with a fixed angle; drag to pan, pinch to zoom. It follows new cars for a moment.
- Vehicles are 3D. The drawing is on both sides (mirrored on the far side); roof, hood, front
  and back take colors sampled from the drawing. Wheels spin.
- Tap a car: it honks and hops. People wave; buildings, trees and animals react.
- Emergency vehicles have a siren sound.
- Three starter cars, replaced as real drawings arrive.

## Parents
- Hold-to-open menu: delete cars, garage, mute.
- **Update now:** loads the newest version of the app, and tells whether there is one.
- **Playtime:** per day and by hour of the day, for this week and the ones before. It counts from a touch
  until a minute after the last one, or until the app closes. All devices count together and no moment
  counts twice. Time in the parent menu does not count. Without a connection it is sent later.
- A visible printer button opens the coloring pages; tapping one opens the share sheet to print.

## Sync and hosting
- One shared town stored on the server. Added and removed cars appear live on all devices;
  each device simulates its own traffic.
- Docker Compose, bound to localhost, exposed over private HTTPS (the camera needs HTTPS).
- Full screen through Add to Home Screen.
- Drawings, debug photos and the database live in `data/`, which is never committed.

## Not in the MVP
Public access, multiple towns, offline use, day and night, special vehicle animations.

## Build order
1. **Scan test:** car page, scanning, the car driving on a simple road.
2. **Full town:** CC0 low-poly buildings, traffic, people, things to tap, sounds, starter cars.
3. **All vehicles:** the other nine pages and models.
4. **Parent menu.**

## Stack
TypeScript, Three.js, Svelte 5 + Vite, js-aruco2, Bun + SQLite + WebSockets.

## Added after the MVP
- **More vehicles:** a second race car, a yellow city bus, and six rail vehicles: steam engine,
  carriage, freight wagon, red train, metro and tram.
- **Boats:** sailboat, tugboat, ferry, submarine, pirate ship and container ship. A scanned one
  appears in the port and sets sail. Ten fit; the port's own boats make room for scanned ones.
  Boats at sea roam to random places and steer around each other, well away from the quay, so that the
  moored ones are easy to tap.
- **Scanned trains** run on the railway that suits them, never on the road. A red train,
  metro or tram is one drawing used for both halves.
- **Wagons:** after a carriage or freight wagon is scanned or drawn, a menu with pictures asks which
  train it goes in: any scanned steam engine, red train, metro or tram, up to five wagons each, or the
  rail yard. A parked engine comes back when it is chosen. Without a choice the wagon goes behind the
  newest steam engine with room. In a red train, metro or tram the wagons go between the two halves.
- **Trains menu:** the blue button shows all trains. Wagons move by dragging, or by tapping one and
  then its new place: to another train, another spot in it, or the rail yard. The trains are stored on
  the server, so all devices show the same ones. When there are too many vehicles, an engine that
  pulls a new wagon is not parked.
- **Bigger city:** harbor, modern quarter, zoo and rail yard, and four lines: steam railway,
  red city train, raised metro with a tunnel, and light rail with level crossings.
- **Faces:** every vehicle has eyes. A tap also makes it go faster for a few seconds.
- **Rail yard and port:** tapping a train or a boat at rest sends it off, and the next one that comes
  along takes a rest. So about as many stay on their way as before.
- **Halloween neighborhood:** across the tracks in the south, always in the dusk. It has a station
  and a circuit of its own with a skeleton train and a pumpkin train, and a street loop with witches
  on broomsticks and a car made of bones, which drive by the same rules as cars. Skeletons, zombies,
  ghosts and black cats live between ordinary houses, graveyards, dead trees and a haunted house,
  and children walk there as everywhere. Friendly spooky: every tap ends in a laugh. Its streets are
  not connected to the city, so scanned cars do not get there.
- **Racing area:** in the north, behind the red city train. A bridge connects its circuit to the street
  along the harbor, so scanned cars drive there by themselves, do some laps and come back. The steam
  railway runs around it, side by side with the loop of a bullet train, so every train on that line
  races along once per round; signals guard the two places where it crosses the red train. Everything
  goes 2.5 times as fast there. Five race cars and the bullet train never leave; their tricks and
  sounds are those of a race, and so are those of the audience, the pits, the podium and the start.
- **Construction site:** in the north, east of the racing area. The street to it crosses the railway and
  the red train on a level crossing with barriers and traffic lights; cars wait for both lines. Two dump
  trucks, a garbage truck and a concrete mixer drive there and never leave; scanned cars come and go.
  A digger fills a truck that empties itself, and there are a bulldozer, steamrollers, two cranes,
  workers with shovels, and pipes that play notes. Dump truck, garbage truck and excavator can be
  printed and scanned.
- **Zoo in two halves:** the railways run between them, and two footbridges connect them; visitors
  walk around both. Over 40 kinds of animals, each with a reaction of its own. The keeper's bell
  feeds both halves.
- **Following:** tapping a train makes the view follow it until a one-finger drag.
- **Butterflies:** they hide at random places and come back elsewhere. Ten make a collection.
  Then all cars, trains and boats go twice as fast for 10 s and leave trails of confetti, to a jingle that lasts as long.
- **Train washes:** nine of them: three in the rail yard and at least one along every line, so all
  trains, scanned ones too, get washed on their way with brushes, water, foam and lots of bubbles.
- **Church:** beside the Ferris wheel and about as tall. Every tap rings the next note of Frère
  Jacques. Notes that are tapped too early wait for their turn, so hammering plays it in rhythm.
- **Day, night and seasons, a farm and a drawing tool:** see
  [docs/seasons-and-drawing.md](docs/seasons-and-drawing.md). The animals to find now depend on the season.
  One vehicle button replaces the camera and printer buttons. Tractor, tractor with trailer and combine
  harvester can be printed, scanned and drawn.
- **Orthodox church:** in the modern quarter, with onion domes. It plays Kalinka the same way, and Ded
  Moroz stands there in winter with his granddaughter Snegurochka, who dances when tapped, and a snowy owl.
- Page numbers of printed pages never change, so old printouts keep working.
- **To find in the grass:** twelve kinds of mushrooms in autumn, which go boing, boing when tapped, eight
  kinds of flowers in spring, which chime like little bells, and eight in summer, which sound like
  wooden bars and let a bee out. They grow in random free spots, others on every visit, and pop up
  somewhere else after a tap. The golden mushroom and the rainbow ones are rare.
- **Figure skating:** the people on the frozen pond wear skates. Every tap shows another jump or spin,
  a triple axel first; now and then they do one by themselves.
- **Snowmen:** in winter, tapping the snow builds a snowman instead of growing flowers: eight taps, from
  the first ball to the hat, that sound like a scale. Then it dances. At most eight stand in the town.
- **Presents:** Santa drops them from his sleigh, Sinterklaas leaves them behind his horse, and with Ded
  Moroz and Snegurochka they jump out of the sack. Tapped, they open with confetti and one of five
  happy sounds, in turn.
