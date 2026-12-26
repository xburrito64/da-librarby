// "Clear voices" and "Night sound": what mpv does to the sound for each step of them. Measured with
// mpv itself (SPEC §9): how far voices stand out from the rest, and how far quiet and loud scenes are apart.
import { mpv } from "./mpv";

/** Off, a little, a lot. */
export type Strength = 0 | 1 | 2;

const LIMIT = "alimiter=limit=0.95:level=0";

/** Surround sound has the voices on a speaker of their own: that one up, the others down. */
const surround = (voice: number, rest: number, bass: number) =>
  `aformat=channel_layouts=5.1(side),pan=5.1(side)|FL=${rest}*FL|FR=${rest}*FR|FC=${voice}*FC|LFE=${bass}*LFE|SL=${rest}*SL|SR=${rest}*SR,${LIMIT}`;

/** Stereo: what sounds like a voice in the middle is lifted out, and speech made a little crisper. The less of
 *  the `rest` is kept beside the `middle`, the clearer the voices, but the flatter the music. It all comes out
 *  37 ms late, which is taken back so lips still fit. */
const stereo = (enhance: number, voice: number, rest: number, middle: number, crisp: number, bass: number) =>
  `aformat=channel_layouts=stereo,dialoguenhance=original=1:enhance=${enhance}:voice=${voice},asetpts=PTS-0.037/TB,` +
  `pan=stereo|FL=${rest}*FL+${middle}*FC|FR=${rest}*FR+${middle}*FC,equalizer=f=2600:t=q:w=0.9:g=${crisp},bass=g=${bass}:f=140,${LIMIT}`;

/** Loud scenes quieter, quiet scenes louder. It lets go slowly: quicker, and the background swells up in every
 *  pause between words. */
const night = (ratio: number, makeup: number) =>
  `acompressor=threshold=0.03:ratio=${ratio}:attack=30:release=2500:makeup=${makeup}:knee=6:link=maximum,alimiter=limit=0.7:level=0`;

const VOICES = {
  surround: { 1: surround(1.15, 0.65, 0.65), 2: surround(1.25, 0.38, 0.35) },
  stereo: { 1: stereo(1, 2, 0.5, 0.22, 1, -1), 2: stereo(3, 4, 0.3, 0.165, 1.5, -2) },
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
