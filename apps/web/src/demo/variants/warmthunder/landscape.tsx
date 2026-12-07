/**
 * The wallpaper: a soft layered landscape drawn from a wallpaper's seven
 * colours. Inline SVG, nothing loaded.
 */
import { createUniqueId } from 'solid-js';
import { WALLPAPERS, type WtWallpaperId } from './catalog';

export function Landscape(props: { wallpaper: WtWallpaperId }) {
  const id = `wt-land-${createUniqueId()}`;
  const c = () => WALLPAPERS[props.wallpaper].colors;
  return (
    <svg
      viewBox="0 0 1600 1000"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}s`} x2="0" y2="1">
          <stop stop-color={c()[0]} />
          <stop offset=".62" stop-color={c()[1]} />
          <stop offset="1" stop-color={c()[5]} />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2=".8" y2="1">
          <stop stop-color={c()[3]} />
          <stop offset="1" stop-color={c()[4]} />
        </linearGradient>
        <linearGradient id={`${id}w`} x2="0" y2="1">
          <stop stop-color={c()[5]} />
          <stop offset="1" stop-color={c()[3]} />
        </linearGradient>
        <radialGradient id={`${id}h`}>
          <stop stop-color={c()[6]} stop-opacity=".85" />
          <stop offset="1" stop-color={c()[6]} stop-opacity="0" />
        </radialGradient>
      </defs>
      <path fill={`url(#${id}s)`} d="M0 0h1600v1000H0z" />
      <ellipse cx="1050" cy="300" rx="760" ry="360" fill={`url(#${id}h)`} />
      <path
        fill={c()[2]}
        opacity=".7"
        d="M-100 600 52 485 176 475 313 371 390 377 483 306 569 341 653 441 702 422 774 475 849 438 916 460 996 433 1072 487 1139 429 1209 388 1261 403 1352 344 1490 457 1710 486V1000H-100Z"
      />
      <path
        fill={c()[3]}
        opacity=".71"
        d="M-100 618 48 511 156 556 255 492 325 537 423 481 550 534 653 507 793 606 924 580 1044 522 1201 553 1314 486 1459 579 1680 517V1000H-100Z"
      />
      <path
        fill={`url(#${id}w)`}
        d="M0 649Q270 663 470 672T872 654Q1090 635 1321 603L1650 645V1000H0Z"
      />
      <path
        fill={`url(#${id}l)`}
        d="M-150 504C-21 522 36 519 123 588S253 636 350 669 410 682 522 732 546 788 748 842 938 922 1097 1000H-150Z"
      />
      <path
        fill={c()[4]}
        opacity=".59"
        d="M-100 715Q81 702 256 776T525 842 770 942L972 1010H-100Z"
      />
      <path
        fill={c()[6]}
        opacity=".15"
        d="M901 710q260-27 658 0v7q-350-19-658-7ZM1058 790q256-25 560-2v7q-279-20-560-5Z"
      />
      <ellipse
        cx="1170"
        cy="378"
        rx="530"
        ry="190"
        fill={`url(#${id}h)`}
        opacity=".42"
      />
    </svg>
  );
}
