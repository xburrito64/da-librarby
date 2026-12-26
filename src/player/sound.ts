// "Clear voices" and "Night sound": what mpv does to the sound for each step of them. Measured with
// mpv itself (SPEC §9): how far voices stand out from the rest, and how far quiet and loud scenes are apart.
import { mpv } from "./mpv";

/** Off, a little, a lot. */
export type Strength = 0 | 1 | 2;

const LIMIT = "alimiter=limit=0.95:level=0";

/** Surround sound has the voices on a speaker of their own: that one up, the others down. */
const surround = (voice: number, rest: number, bass: number) =>
  `aformat=channel_layouts=5.1(side),pan=5.1(side)|FL=${rest}*FL|FR=${rest}*FR|FC=${voice}*FC|LFE=${bass}*LFE|SL=${rest}*SL|SR=${rest}*SR,${LIMIT}`;

/** Stereo: what sounds like a voice in the middle is lifted out, and speech made crisper. */
const stereo = (enhance: number, voice: number, rest: number, middle: number, crisp: number, bass: number) =>
  `aformat=channel_layouts=stereo,dialoguenhance=original=1:enhance=${enhance}:voice=${voice},` +
  `pan=stereo|FL=${rest}*FL+${middle}*FC|FR=${rest}*FR+${middle}*FC,equalizer=f=2600:t=q:w=0.9:g=${crisp},bass=g=${bass}:f=140,${LIMIT}`;

/** Loud scenes quieter, quiet scenes louder. */
const night = (from: number, ratio: number, attack: number, makeup: number, level: number, limit: number) =>
  `acompressor=threshold=${from}:ratio=${ratio}:attack=${attack}:release=300:makeup=${makeup}:knee=5,volume=${level}dB,alimiter=limit=${limit}:level=0`;

const VOICES = {
  surround: { 1: surround(1.25, 0.7, 0.7), 2: surround(1.5, 0.45, 0.4) },
  stereo: { 1: stereo(2, 3, 0.35, 0.45, 2.5, -2), 2: stereo(3, 4, 0.22, 0.4, 3, -4) },
};
const NIGHT = { 1: night(0.012, 2, 15, 3.2, -5, 0.6), 2: night(0.006, 3, 10, 5, -4.5, 0.45) };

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
