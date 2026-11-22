import type { Track } from "../types";

type SampleRow = readonly [
  title: string,
  artist: string,
  mix: string,
  genre: string,
  label: string,
  bpm: string,
  key: string,
  comments: string,
  durationSeconds: number,
  isNew: boolean,
];

/**
 * Fictional artists/labels. A few fields are intentionally blank (and two
 * tracks are flagged new) so blank-first overwrite rules and the auto-scan
 * highlight can be exercised without a real library.
 */
const ROWS: readonly SampleRow[] = [
  ["Glasshouse Sunrise", "Lumen Arc", "Original Mix", "Organic House", "", "122", "8A", "", 412, true],
  ["Slow Tide Rising", "Sable & Fern", "Extended Mix", "Organic House", "Hollow Tide Records", "", "", "", 438, true],
  ["Warm Static", "Oku", "Original Mix", "Deep House", "Meridian Sound", "120", "5A", "Great opener, long intro", 395, false],
  ["Night Bus to Kyoto", "Tidal Mirror", "Club Mix", "Melodic House & Techno", "Parallel Grid", "124", "8A", "", 447, false],
  ["Copper Wire", "Nova Kessler", "Original Mix", "Tech House", "", "126", "9A", "", 371, false],
  ["Salt Flats", "Halden", "Dub Mix", "Deep House", "Northern Lanterns", "121", "6A", "Check the low end on big rigs", 402, false],
  ["Fireflies in Reverse", "Mara Voss", "Extended Mix", "Organic House", "Kiln & Kora", "123", "4A", "", 456, false],
  ["Hypnotic Drift", "Quiet Harbor", "Original Mix", "Melodic House & Techno", "Meridian Sound", "122", "8A", "", 429, false],
  ["Low Orbit", "Dusk Protocol", "Original Mix", "Deep Tech", "Parallel Grid", "125", "11B", "", 384, false],
  ["Velvet Frequency", "Ines Calder", "Club Mix", "Deep House", "", "119", "3B", "", 408, false],
  ["Where the Roads Bend", "Rue Marlow", "Original Mix", "Organic House", "Hollow Tide Records", "118", "5A", "Vocal sample clears at 2:10", 421, false],
  ["Amber Lines", "The Amber Wire", "Extended Mix", "Progressive House", "Northern Lanterns", "124", "9A", "", 482, false],
  ["Concrete Garden", "Lumen Arc", "Original Mix", "Tech House", "Kiln & Kora", "127", "6A", "", 366, false],
  ["Marrow", "Oku", "Dub Mix", "Deep Tech", "", "", "11B", "", 393, false],
  ["Paper Lanterns", "Sable & Fern", "Original Mix", "Organic House", "Meridian Sound", "121", "8A", "", 417, false],
  ["Undertow", "Halden", "Club Mix", "Melodic House & Techno", "Parallel Grid", "123", "4A", "Peak-time closer", 451, false],
  ["Kora Sunset", "Mara Voss", "Original Mix", "Afro House", "Kiln & Kora", "122", "3B", "", 434, false],
  ["Neon Pavement", "Nova Kessler", "Extended Mix", "Tech House", "Hollow Tide Records", "128", "9A", "", 389, false],
  ["Soft Machine", "Tidal Mirror", "Original Mix", "Deep House", "", "120", "", "", 405, false],
  ["Ghost in the Subway", "Dusk Protocol", "Dub Mix", "Deep Tech", "Parallel Grid", "124", "6A", "", 376, false],
  ["Moonlit Overpass", "Quiet Harbor", "Original Mix", "Melodic House & Techno", "Northern Lanterns", "125", "8A", "", 463, false],
  ["Basement Bloom", "Ines Calder", "Original Mix", "Minimal / Deep Tech", "Meridian Sound", "126", "5A", "", 358, false],
  ["Hours Before Dawn", "Rue Marlow", "Extended Mix", "Organic House", "Kiln & Kora", "119", "4A", "Afterhours favorite", 472, false],
  ["Tangerine Static", "The Amber Wire", "Club Mix", "Progressive House", "", "123", "11B", "", 440, false],
];

export const SAMPLE_TRACKS: readonly Track[] = ROWS.map(
  ([title, artist, mix, genre, label, bpm, key, comments, duration, isNew], index) => ({
    id: `sample-${String(index + 1).padStart(2, "0")}`,
    fileName: `${artist} - ${title} (${mix}).mp3`,
    title,
    artist,
    mix,
    genre,
    label,
    bpm,
    key,
    comments,
    releaseDate: "",
    duration,
    overrideComments: false,
    isNew,
  }),
);
