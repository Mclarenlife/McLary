import assert from "node:assert/strict";
import { GalleryMotion } from "../src/gallery-motion.js";
const list = Object.create(GalleryMotion.prototype);
Object.assign(list, {
  current: 340,
  target: 340,
  contentHeight: 2400,
  start: 310,
  minimum: -110,
  height: 900,
  filterFlight: { value: 0 },
  stage: { setAttribute() {} },
  renderFrame() {},
  filtering: false,
});
let departed = 0;
let timeline = list.leaveForRoute(() => departed++).pause();
assert.equal(
  list.filterFlight.value,
  340,
  "Departure begins at current scroll position",
);
timeline.totalTime(0.8, false);
assert(list.filterFlight.value > 340);
assert.equal(departed, 0);
timeline.totalTime(timeline.duration(), false);
assert.equal(departed, 1);
assert(list.filterFlight.value > list.contentHeight);
list.prepareRouteEntry();
assert(
  list.current < -(list.height - list.start),
  "Incoming list starts below viewport before it is visible",
);
timeline = list.enterForRoute().pause();
timeline.totalTime(0.5, false);
assert(list.filterFlight.value < 0);
assert(list.filtering);
timeline.totalTime(timeline.duration(), false);
assert.equal(list.filterFlight.value, 0);
assert.equal(list.current, 0);
assert(!list.filtering);
// While the gallery return is settling, rapid category changes queue only the last one.
Object.assign(list, {ready: true, enabled: true, media: {matches: false}});
list.prepareRouteEntry();
timeline = list.enterForRoute().pause();
let selected = "All";
list.switchCards(() => { selected = "Tools"; });
list.switchCards(() => { selected = "Docs"; });
timeline.totalTime(timeline.duration(), false);
assert.equal(selected, "All");
assert(list.filtering);
const queued = list.filterTimeline.pause();
queued.totalTime(queued.duration(), false);
assert.equal(selected, "Docs");
assert(!list.filtering);
assert.equal(list.pendingCards, null);
// Cancelling an ordinary list exit must never start a stale orbital flight.
let flights = 0;
list.current = 1100;
timeline = list.leaveForRoute(() => flights++).pause();
assert.equal(timeline.duration(),1.25,'No hidden ascent phase delays Gallery');
timeline.totalTime(.5,false);
list.cancelFilter();
assert(!list.filtering);
assert.equal(flights,0);
console.log('Route list: paper exit from current position, entry from below, cancellation, no ascent delay.');
