/** The drawn ground of the two map pages, each once lying and once upright. */
import { Bush, Palm } from '../parts/Plants.tsx';
const WIDE = 'M-20 150C60 120 110 160 235 112S370 170 470 128S620 150 560 226S400 290 330 272S150 250 -20 300';
const TALL = 'M-20 170C60 90 170 200 262 176S360 250 200 268S40 290 110 340S330 330 268 400S60 400 90 484S260 470 270 540S330 610 380 600';

const TOWN_WIDE = 'M-20 125H575Q605 125 605 160V225Q605 262 570 262H-20M225 -20V380M430 -20V380';
const TOWN_TALL = 'M97 90V660M263 90V660M-20 225H380M-20 445H380';

function House(props: { x: number; y: number; tone: string }) {
  return (
    <g transform={`translate(${props.x} ${props.y})`}>
      <ellipse class="shade" cx="6" cy="2" rx="34" ry="7" />
      <rect x="-22" y="-20" width="44" height="21" rx="2" fill={props.tone} />
      <rect class="door" x="-5" y="-14" width="10" height="15" />
      <path class="roof" d="M-30-18L-18-37H18L30-18Z" />
      <path class="roof-line" d="M-25-26H25" />
    </g>
  );
}

function Road(props: { d: string }) {
  return (
    <>
      <path class="soil" d={props.d} />
      <path class="tar" d={props.d} />
      <path class="mid" d={props.d} />
    </>
  );
}

function Town() {
  return (
    <>
      <svg class="land wide" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path class="low" d="M0 0H640V360H0Z" />
        <Road d={TOWN_WIDE} />
        <House x={62} y={200} tone="#fff1cf" />
        <House x={140} y={205} tone="#8fd0c6" />
        <House x={300} y={205} tone="#fff1cf" />
        <House x={505} y={205} tone="#8fd0c6" />
        <House x={330} y={330} tone="#fff1cf" />
        <Palm x={380} y={210} size={0.8} />
        <Bush x={180} y={330} />
        <Bush x={520} y={335} size={0.8} />
      </svg>
      <svg class="land tall" viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path class="low" d="M0 0H360V640H0Z" />
        <Road d={TOWN_TALL} />
        <House x={180} y={180} tone="#fff1cf" />
        <House x={180} y={330} tone="#8fd0c6" />
        <House x={180} y={520} tone="#fff1cf" />
        <Palm x={180} y={400} size={0.9} />
        <Bush x={180} y={590} />
        <Bush x={30} y={330} size={0.8} />
        <Bush x={330} y={560} size={0.8} />
      </svg>
    </>
  );
}

export function Land(props: { town?: boolean }) {
  return props.town ? <Town /> : <Village />;
}

function Village() {
  return (
    <>
      <svg class="land wide" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path class="far" d="M0 0H640V96C560 60 480 104 390 78S210 40 130 78S30 70 0 88Z" />
        <path class="low" d="M0 330C120 296 210 346 330 322S560 300 640 330V360H0Z" />
        <path class="field" d="M640 190C540 180 470 250 520 330L640 340Z" />
        <Road d={WIDE} />
        <House x={322} y={86} tone="#fff1cf" />
        <Palm x={282} y={92} size={0.8} />
        <Bush x={20} y={92} size={0.8} />
        <Bush x={470} y={92} size={0.7} />
        <Palm x={606} y={120} />
        <Bush x={575} y={108} size={0.8} />
        <Bush x={226} y={224} />
        <Palm x={196} y={222} size={0.9} />
        <Bush x={482} y={236} size={0.8} />
        <House x={440} y={228} tone="#8fd0c6" />
        <Bush x={620} y={330} />
        <Palm x={30} y={222} size={0.75} />
      </svg>
      <svg class="land tall" viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path class="far" d="M0 0H360V110C290 78 220 122 150 96S40 90 0 112Z" />
        <path class="low" d="M0 590C90 560 190 610 360 570V640H0Z" />
        <Road d={TALL} />
        <Palm x={30} y={250} size={0.9} />
        <House x={300} y={318} tone="#fff1cf" />
        <Bush x={340} y={352} size={0.8} />
        <Bush x={22} y={390} size={0.9} />
        <Palm x={330} y={476} size={0.9} />
        <Bush x={190} y={500} size={0.7} />
        <House x={50} y={580} tone="#8fd0c6" />
        <Bush x={120} y={592} size={0.8} />
      </svg>
    </>
  );
}
