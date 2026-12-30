import { useState } from 'react';

import { art } from './art';

// Coordinates follow the feather edges in the original 1402 × 1122 print.
// Keeping the same source for every layer preserves its engraved texture.
const swallow = `
 M 80 625 Q 172 577 356 553 Q 549 531 612 504 Q 660 485 698 457 L 753 426
 Q 764 410 774 403 Q 783 386 803 373 Q 816 355 834 344 Q 847 325 865 316
 Q 881 294 911 279 Q 926 256 969 241 Q 992 225 1016 223 Q 1030 213 1048 211
 Q 1066 196 1090 195 Q 1115 174 1130 178 Q 1151 153 1174 147 L 1177 154
 Q 1186 133 1224 106 L 1225 114 Q 1241 86 1270 64 L 1271 73 Q 1282 51 1311 33
 L 1312 47 L 1343 17 L 1344 31 Q 1357 8 1373 2
 Q 1354 132 1230 256 Q 1201 300 1150 320 L 1120 335 L 1114 342
 Q 1183 333 1228 362 Q 1255 360 1265 368 L 1238 385
 Q 1209 439 1178 475 Q 1100 552 1026 584
 Q 929 709 813 797 Q 641 939 328 1084 L 323 1084 Q 338 1058 368 1040
 Q 369 1025 408 981 Q 410 957 456 905 Q 454 876 503 828
 Q 501 802 550 757 Q 560 723 601 695 Q 600 677 649 639
 Q 651 622 676 606 Q 553 624 466 666 Q 353 716 239 780 Q 122 846 47 870
 Q 117 833 224 772 Q 379 691 431 634 Q 432 620 444 615 Q 442 599 452 594
 Q 434 592 435 581 L 366 572 Q 229 573 80 625 Z`;

function Sky() {
  return (
    <svg className="sky" viewBox="0 0 1402 1122" aria-hidden="true">
      <defs>
        <image id="engraving" href={art.flight} width="1402" height="1122" />
        <path d={swallow} id="outline" />
        <clipPath id="moon">
          <path d="M539 414 A396.5 396.5 0 1 1 935.5 810.5 C797 810 687 739 610 617 Q539 508 539 414Z" />
        </clipPath>
        <clipPath id="swallow">
          <use href="#outline" />
        </clipPath>
        <clipPath id="distant">
          <rect x="968" y="63" width="132" height="125" />
        </clipPath>
        <clipPath id="trailing">
          <path d="M1171 500 L1248 524 L1285 574 L1256 622 L1191 662 L1184 620 L1148 631 L1148 590 L1219 575 Z" />
        </clipPath>
      </defs>
      {/* Sky and ridgeline revealed as the swallows bank. */}
      <use href="#outline" fill="#0b0d0b" stroke="#0b0d0b" strokeWidth="6" strokeLinejoin="round" />
      <g clipPath="url(#moon)">
        <use
          href="#outline"
          fill="#a5ed7c"
          stroke="#a5ed7c"
          strokeWidth="10"
          strokeLinejoin="round"
        />
      </g>
      <g clipPath="url(#swallow)">
        <path
          fill="#0b170e"
          d="M325 848L430 868 480 878 574 866 694 893 792 903 792 1030 325 1090Z"
        />
      </g>
      <g clipPath="url(#distant)">
        <use href="#engraving" x="144" y="0" />
      </g>
      <g clipPath="url(#trailing)">
        <use href="#engraving" x="330" y="446" />
      </g>
      <g className="slipstream" fill="none" stroke="#f8eccb" strokeLinecap="round">
        <path d="M105 487 Q238 423 421 402" strokeWidth="2.1" />
        <path d="M156 485 Q284 438 395 427" strokeWidth="1.4" />
        <path d="M806 869 Q974 839 1069 763" strokeWidth="1.6" />
        <path d="M841 870 Q1010 828 1064 781" strokeWidth="1.1" />
      </g>
      <g className="distant">
        <use href="#engraving" clipPath="url(#distant)" />
      </g>
      <g className="trailing">
        <use href="#engraving" clipPath="url(#trailing)" />
      </g>
      <g className="glide">
        <use href="#engraving" clipPath="url(#swallow)" />
      </g>
    </svg>
  );
}

export function Flight() {
  const [paused, setPaused] = useState(false);
  return (
    <div className="flight" data-paused={paused}>
      <img alt="" src={art.flight} width="1402" height="1122" fetchPriority="high" />
      <Sky />
      <button
        type="button"
        className="motion"
        aria-label={paused ? 'Play illustration' : 'Pause illustration'}
        onClick={() => setPaused(!paused)}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
          <path d={paused ? 'M3 1 L14 8 L3 15Z' : 'M3 2H6V14H3Z M10 2H13V14H10Z'} />
        </svg>
      </button>
    </div>
  );
}
