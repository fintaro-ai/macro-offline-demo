/**
 * Kulisse's backdrop: a soft landscape drawn as inline SVG (no raster, no
 * filter): a pale sky, one low sun in the kit's accent and three ridges
 * that grow darker toward the front. Colours come from the root's
 * `--ku-ls-*` variables, so light and dark share one drawing. It sits behind
 * the see-through frame and never takes a pointer.
 */
export function Landscape() {
  return (
    <svg
      class="ku-landscape"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="ku-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" class="ku-ls-sky-top" />
          <stop offset="1" class="ku-ls-sky-low" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#ku-sky)" />
      <circle class="ku-ls-sun" cx="1130" cy="430" r="92" />
      <circle class="ku-ls-halo" cx="1130" cy="430" r="150" />
      <path
        class="ku-ls-far"
        d="M0 560 C140 500 260 520 380 548 C520 580 620 470 780 480 C940 490 1040 560 1200 540 C1340 522 1480 470 1600 520 V900 H0 Z"
      />
      <path
        class="ku-ls-mid"
        d="M0 640 C160 600 300 650 460 628 C620 606 720 540 900 566 C1060 590 1180 660 1340 640 C1460 626 1540 600 1600 612 V900 H0 Z"
      />
      <path
        class="ku-ls-near"
        d="M0 740 C180 700 340 760 520 742 C700 724 820 676 1000 700 C1180 724 1300 770 1460 752 C1530 744 1580 730 1600 726 V900 H0 Z"
      />
    </svg>
  );
}
