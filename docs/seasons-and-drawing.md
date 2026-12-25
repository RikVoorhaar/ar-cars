# Day and night, seasons, a farm, and a drawing tool

Status: **built.** This is the plan as agreed beforehand.
Lines marked with (assumed) were not asked about; they are choices that can still be changed.

## 1. Main screen

- Top left: one **vehicle button**. It opens the choice of vehicles, with draw, print and scan.
  The big camera button at the bottom goes away, so the bottom of the screen stays free.
- Top middle: the counter of the animals found.
- Top right: a **time and season button**, and the parent menu.
- The time and season button shows the sun or the moon and the season. A child may open it.

## 2. Time

- **One clock for all devices**, kept by the server. A change on one device shows on all.
- **A toy day takes about 25 minutes**, with one season per toy day. The season changes at the end of
  the night. A whole year takes about 100 minutes.
- The clock **keeps running while nobody has the app open**.
- The panel has big pictures: sun and moon, and the four seasons. The town stays visible behind it.
- Picking one jumps there, and the clock continues from that point.
- Two switches in the **parent menu**: automatic day and night, and automatic seasons. Each works
  without the other.
- With only the seasons on automatic, they still change every 25 minutes. (assumed)
- Both switches are on at first, starting on a summer day. (assumed)
- Sunrise and sunset are not choices, but are seen in passing. About two thirds of a toy day is
  light. (assumed)
- A change fades in over a few seconds, also when picked by hand.

## 3. Night

- A cozy blue night: clearly dark, but every vehicle and drawing stays easy to see.
- Lights that go on, a few at a time: (assumed: not all at once)
  - street lamps along all streets, and windows of houses, towers, stations and the church;
  - headlights with a beam and tail lights on cars, trains and boats, scanned ones too;
  - the Ferris wheel and merry-go-round, the racing circuit, lighthouse, harbor and construction site;
  - stars, fireflies and fireworks as surprises.
- Fewer people on the street, some with a flashlight. Many animals sleep and wake up when tapped.
  Owls and bats come out. Trains and cars keep going.
- The Halloween neighborhood stays in its own dusk by day, and is about as dark as the rest at
  night. (assumed)

## 4. Seasons

| | Ground and trees | Weather | Extras |
|---|---|---|---|
| Spring | fresh green, blossom, many flowers | showers, umbrellas, a rainbow after; petals | lambs (assumed) |
| Summer | as the town is now | mostly sunny | ice cream, pools, sunflowers |
| Autumn | brown grass; red, orange and yellow trees | rain, wind, leaves that blow about | pumpkins, kites, mushrooms |
| Winter | snow on the ground, roofs, trees and hedges | falling snow | Christmas and Sinterklaas |

- Streets and tracks are clear of snow, so that the map stays readable.
- The pond freezes and people skate on it. The river gets ice along its edges. The sea and the port
  stay open, so boats keep sailing.
- The winter holidays are **mixed and there at the same time, every winter**: Sinterklaas with his white
  horse and a pakjesboot full of presents in the harbor (no helpers), Santa with a sleigh and reindeer
  in the sky, Ded Moroz with Snegurochka and a snowy owl near the Orthodox church, a lit tree on the square and lights along
  the streets.
- A new **Orthodox church** with onion domes stands in town all year. Each tap rings the next note of
  Kalinka, a folk song, like the other church does with Frère Jacques.
- All areas take part, **except for the Halloween neighborhood**, which has no seasons.
- People only get a few accessories: hats and scarves in winter, sun hats in summer, umbrellas in rain.
- **Scanned and drawn vehicles never change**, apart from their lights at night.
- Weather is the same on all devices. (assumed)

### Animals to collect
They replace the butterflies as the game, one family per season, each animal with a look of its own:

| Spring | Summer | Autumn | Winter |
|---|---|---|---|
| frogs | butterflies | beetles and ladybirds | garden birds |

- Any ten make a full collection, also across seasons. The counter shows each one as what it was.
- The celebration stays the same.

## 5. The farm

A new area, about as big as the construction site, with a road to the city so that scanned cars come
by. The small farm in the city stays. (assumed)

| | Spring | Summer | Autumn | Winter |
|---|---|---|---|---|
| Wheat | ploughed, sown, green | golden, then the combine cuts it | stubble, straw bales | snow |
| Corn, sunflowers | sown | tall, in flower | harvested | snow |
| Tulips | in full color | harvested, bare | planted | snow |
| Pumpkins, potatoes, carrots | planted | green | dug up and picked | snow |
| Cows | go outside, with calves | in the meadow | in the meadow | inside, seen through open doors |

- Machines: tractors with plough, seeder, sprayer and trailer; a combine that cuts row by row and
  empties into a trailer; a baler and a potato harvester; a tractor that clears snow and brings hay.
- Fields change row by row behind the machines while a season lasts. (assumed)
- Farmers work there, and everything reacts to a tap.
- **Three new vehicles** to print, scan and draw on: tractor, tractor with trailer, combine harvester.

## 6. Drawing tool

Something a child does together with a parent, drawing with a finger.

- **Way in:** vehicle button, choose a vehicle, then draw, print or scan.
- **Pen:** one thick size. It draws anywhere on the vehicle, across lines, but never outside it. The
  black lines stay visible on top.
- **Fill:** selected at the start. It gives the whole patch between the printed lines one color. It
  replaces pen strokes in that patch and leaves stickers alone.
- **Stickers:** stamped with one tap in a fixed size. Own drawings, no emoji: heart, star, smiley,
  rainbow, flower, sun, lightning, and cat, dog, dinosaur, butterfly, frog, giraffe. A tractor and a
  plane are in too, as in the first request.
- **Eraser:** back to white paper, also on a scanned drawing.
- **Undo:** many steps back.
- **Colors:** 12 that go well together, including black, white and a skin tone. (assumed)
- Two fingers zoom and move the page, for small screens. (assumed)
- An unfinished drawing is kept on that device, for each vehicle.
- **Go** first shows the vehicle in 3D for a moment, with a way back to the drawing. Then it drives
  into town like a scanned one.

### Editing
- Scanned and drawn vehicles can both be edited, **from the parent menu**.
- Saving changes that vehicle itself, on all devices, while it keeps driving.
- The version before it is kept, and can be put back from the parent menu.

## 7. How it will be built

- The scenery has its colors baked in. Each part gets a kind (grass, leaves, roof, water, and so on),
  and the season recolors these kinds on the graphics chip. So a season is not a second copy of the
  town, and a slow fade is cheap.
- Snow lies on whatever faces up. Things that belong to one season only are separate and hidden in the
  others.
- Night uses the method of the Halloween neighborhood, one dark layer with glows on top, not
  dozens of real lights.
- Time, season and weather all follow from the server's clock, so devices agree without much traffic.
- A drawing is saved in the same format as a flattened scan, so the town needs no second kind.
- Printed pages never change; the new vehicles get new page numbers.

## 8. Done when

- All tests pass, with new ones for the clock, the seasons, fields, collectibles, fill, undo and edits.
- Every area is looked at in screenshots in all four seasons, by day and by night.
- The town stays within its limits for phones. Speed on a real iPad can only be judged there.
