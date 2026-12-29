import { EXAMPLE_ROUTE } from './route';

/** An example trip that drives itself along the real road. `example-trip.client.ts` moves it and brings the map. */

const MAP_CREDIT =
  '<p class="map-credit">Map: <a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p>';

export const EXAMPLE_TRIP = `
  <figure class="trip trip-map" aria-label="Example of a trip on Vahak, on the real map">
    <figcaption><span>Example trip</span><b id="trip-status" aria-live="off">Left Nagpur</b></figcaption>
    <svg id="trip-map" viewBox="200 270 790 410" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <image width="1010" height="900"/>
      <path class="road-edge" d="${EXAMPLE_ROUTE}"/>
      <path class="road" d="${EXAMPLE_ROUTE}"/>
      <path class="road-covered" id="trip-covered" d="${EXAMPLE_ROUTE}"/>
      <g id="trip-marker"><circle class="halo" r="17"/><circle class="dot" r="10"/></g>
    </svg>
    ${MAP_CREDIT}
  </figure>`;
