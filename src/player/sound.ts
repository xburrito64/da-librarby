// "Clear voices" and "Night sound": what mpv does to the sound for each step of them. Measured with
// mpv itself (SPEC §9): how far voices stand out from the rest, and how far quiet and loud scenes are apart.
import { mpv } from "./mpv";

/** Off, a little, a lot. */
export type Strength = 0 | 1 | 2;

const LIMIT = "alimiter=limit=0.95:level=0";

/** Where speech is easiest to understand (consonants), a little louder; the boom below it, less. Only in the middle
 *  channel, which has the voices, so music and effects don't get sharp. */
const crisper = (crisp: number) => `equalizer=f=3000:t=q:w=0.8:g=${crisp}:c=FC,equalizer=f=160:t=q:w=0.8:g=${-crisp / 2}:c=FC`;

/** Surround sound has the voices on a speaker of their own: that one up and crisper, the others down. */
const surround = (voice: number, rest: number, bass: number, crisp: number) =>
  `aformat=channel_layouts=5.1(side),${crisper(crisp)},pan=5.1(side)|FL=${rest}*FL|FR=${rest}*FR|FC=${voice}*FC|LFE=${bass}*LFE|SL=${rest}*SL|SR=${rest}*SR,${LIMIT}`;

/** Stereo: voices are nearly always in the middle, so that goes up and gets crisper, and the sides go down. Music in
 *  the middle comes along; picking the voices out of it (ffmpeg's dialoguenhance) made them clearer, but audibly
 *  worse: the owner heard it. */
const stereo = (middle: number, sides: number, crisp: number) =>
  `aformat=channel_layouts=stereo,pan=3.0|FL=0.5*FL-0.5*FR|FR=0.5*FR-0.5*FL|FC=0.5*FL+0.5*FR,${crisper(crisp)},` +
  `pan=stereo|FL=${sides}*FL+${middle}*FC|FR=${sides}*FR+${middle}*FC,${LIMIT}`;

/** Loud scenes quieter, quiet scenes louder. It lets go slowly: quicker, and the background swells up in every
 *  pause between words. */
const night = (ratio: number, makeup: number) =>
  `acompressor=threshold=0.03:ratio=${ratio}:attack=30:release=2500:makeup=${makeup}:knee=6:link=maximum,alimiter=limit=0.7:level=0`;

const VOICES = {
  surround: { 1: surround(1.4, 0.65, 0.65, 3), 2: surround(1.6, 0.4, 0.35, 5) },
  stereo: { 1: stereo(1.05, 0.65, 3), 2: stereo(1.15, 0.42, 5) },
};
const NIGHT = { 1: night(2, 2), 2: night(3, 2.6) };

/** The filters for a track with this many channels, as mpv's `af` takes them ("" = none). */
export function soundFilters(voices: Strength, nightly: Strength, channels: number) {
  const out: string[] = [];
  if (voices) out.push(`@voices:lavfi=[${VOICES[channels >= 6 ? "surround" : "stereo"][voices]}]`);
  if (nightly) out.push(`@night:lavfi=[${NIGHT[nightly]}]`);
  return out.join(",");
}

export function applySound(voices: Strength, nightly: Strength, channels = 2) {
  mpv.setProperty("af", soundFilters(voices, nightly, channels)).catch(() => {});
}
