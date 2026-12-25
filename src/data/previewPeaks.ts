import type { GeoCoords, RawPeak } from "../types.ts";

// Real GPS coordinates: elevated viewpoint above Bled overlooking the Julian Alps & Karawanks
export const PREVIEW_ORIGIN: GeoCoords = {
  lat: 46.3702,
  lng: 14.1011,
  altitude: 615,
  accuracy: 10,
};

// Fallback real peaks in Slovenia used only if OpenStreetMap Overpass is unreachable during preview
export const PREVIEW_FALLBACK_PEAKS: RawPeak[] = [
  { id: "sl-triglav", name: "Triglav", lat: 46.3783, lng: 13.8364, ele: 2864, kind: "peak" },
  { id: "sl-rjavina", name: "Rjavina", lat: 46.3822, lng: 13.8903, ele: 2532, kind: "peak" },
  { id: "sl-debela-pec", name: "Debela peč", lat: 46.3879, lng: 13.9436, ele: 2014, kind: "peak" },
  { id: "sl-veliki-draski", name: "Veliki Draški vrh", lat: 46.3607, lng: 13.8806, ele: 2243, kind: "peak" },
  { id: "sl-tosc", name: "Tosc", lat: 46.3578, lng: 13.8686, ele: 2275, kind: "peak" },
  { id: "sl-krma", name: "Vodnikov dom na Velem polju", lat: 46.3612, lng: 13.8548, ele: 1817, kind: "hut" },
  { id: "sl-visec", name: "Viševnik", lat: 46.3586, lng: 13.9039, ele: 2050, kind: "peak" },
  { id: "sl-mreza", name: "Mrežce", lat: 46.3765, lng: 13.9302, ele: 1965, kind: "peak" },
  { id: "sl-crna-prst", name: "Črna prst", lat: 46.2314, lng: 13.9369, ele: 1844, kind: "peak" },
  { id: "sl-vogel", name: "Vogel", lat: 46.2367, lng: 13.8167, ele: 1922, kind: "peak" },
  { id: "sl-ratitovec", name: "Altemaver (Ratitovec)", lat: 46.2352, lng: 14.0847, ele: 1678, kind: "peak" },
  { id: "sl-stol", name: "Stol", lat: 46.4337, lng: 14.1731, ele: 2236, kind: "peak" },
  { id: "sl-begunjscica", name: "Veliki vrh (Begunjščica)", lat: 46.4228, lng: 14.2345, ele: 2060, kind: "peak" },
  { id: "sl-vrta", name: "Vrtača", lat: 46.4397, lng: 14.2128, ele: 2181, kind: "peak" },
  { id: "sl-kepca", name: "Kepa", lat: 46.5067, lng: 13.9522, ele: 2143, kind: "peak" },
  { id: "sl-golica", name: "Golica", lat: 46.4892, lng: 14.0531, ele: 1835, kind: "peak" },
  { id: "sl-storzic", name: "Storžič", lat: 46.3504, lng: 14.4046, ele: 2132, kind: "peak" },
  { id: "sl-grintovec", name: "Grintovec", lat: 46.3569, lng: 14.5359, ele: 2558, kind: "peak" },
  { id: "sl-krvavec", name: "Krvavec", lat: 46.2981, lng: 14.5378, ele: 1853, kind: "peak" },
  { id: "sl-jalovec", name: "Jalovec", lat: 46.4216, lng: 13.6806, ele: 2645, kind: "peak" },
  { id: "sl-mangart", name: "Mangart", lat: 46.4395, lng: 13.6548, ele: 2679, kind: "peak" },
  { id: "sl-ojstrica-bled", name: "Ojstrica", lat: 46.3566, lng: 14.0793, ele: 611, kind: "viewpoint" },
];
