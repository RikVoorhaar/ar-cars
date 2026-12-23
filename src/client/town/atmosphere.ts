import * as THREE from 'three';
import type { Mood } from './mood.ts';
import { GRASS } from './scenery/colors.ts';

/** Colors by day, in the last light of the evening, and at night. */
const SKY = { day: 0xffffff, night: 0x7d92f2 };
const GROUND = { day: 0xd8ecc8, winter: 0xdce8f6, night: 0x46589c };
const SUN = { day: 0xfff4de, dusk: 0xffa15c, night: 0xa9bcff };
const BRIGHT = { sky: 1.9, sun: 2.1 };
const DIM = { sky: 0.92, sun: 0.5 };
/** The ground beyond the edge of the map, as lit. */
const FAR = {
  spring: 0x99e060,
  summer: GRASS,
  autumn: 0xc6ac62,
  winter: 0xeaf2fc,
  night: 0x3f58a0,
};

/** Sun and moon. Nothing else in town is a real light; what shines at night only looks like it. */
export class Atmosphere {
  readonly sun = new THREE.DirectionalLight(SUN.day, BRIGHT.sun);
  readonly sky = new THREE.HemisphereLight(SKY.day, GROUND.day, BRIGHT.sky);
  /** What to clear the screen with. */
  readonly far = new THREE.Color(GRASS);
  private readonly other = new THREE.Color();

  constructor(private readonly mood: Mood) {
    this.update();
  }

  update(): void {
    const { dark, share, weather } = this.mood;
    const { sun, sky, far, other } = this;
    const mix = (from: number, to: number) => from + (to - from) * dark;
    const gray = 1 - 0.22 * Math.max(weather.rain, weather.snow * 0.5) * (1 - dark);
    sky.color.set(SKY.day).lerp(other.set(SKY.night), dark);
    sky.groundColor
      .set(GROUND.day)
      .lerp(other.set(GROUND.winter), share.winter)
      .lerp(other.set(GROUND.night), dark);
    sky.intensity = mix(BRIGHT.sky, DIM.sky) * gray;
    // Snow would be blinding in the light of a summer day.
    const glare = 1 - 0.14 * share.winter;
    sun.color
      .set(SUN.day)
      .lerp(other.set(SUN.night), dark)
      .lerp(other.set(SUN.dusk), 2.4 * dark * (1 - dark));
    sun.intensity = mix(BRIGHT.sun, DIM.sun) * gray * gray * glare;

    far.setRGB(0, 0, 0);
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      other.set(FAR[season]);
      far.r += other.r * share[season];
      far.g += other.g * share[season];
      far.b += other.b * share[season];
    }
    far.multiply(other.setRGB(gray, gray, gray)).lerp(other.set(FAR.night), dark * 0.9);
  }
}
