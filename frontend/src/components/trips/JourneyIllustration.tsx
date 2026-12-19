type Props = { origin: string; destination: string };

function Gate() {
  return <g>
    <path d="M9 77h76v8H9z" fill="#c77e73" />
    <path d="M15 31h64v47H15z" fill="#e4a091" />
    <path d="M26 78V55a21 21 0 0 1 42 0v23H57V55a10 10 0 0 0-20 0v23z" fill="#b86e65" />
    <path d="M37 78V55a10 10 0 0 1 20 0v23z" fill="#f8dcd2" />
    <path d="M12 27h70v6H12zM19 19h56v8H19zM26 14h42v5H26z" fill="#c77e73" />
    <path d="M34 14q13-13 26 0" fill="#da9081" />
    <path d="M17 40h13m34 0h13M17 47h12m36 0h12M20 34v42m54-42v42" stroke="#bb766c" strokeWidth="2" />
  </g>;
}

function Hand() {
  return <g fill="#cb7667" stroke="#ab5d55" strokeWidth="1.5" strokeLinejoin="round">
    <path d="M24 82h35v4H24zM32 67h19v15H32z" />
    <path d="M31 67 22 53l-7-16q-2-6 3-4l16 13 5-5 1-28q1-5 5-2l2 24 2-28q3-4 6 0l1 29 4-23q5-3 6 3l-1 31 13-5q10-4 14 1 3 4-4 7L67 63q-8 8-20 8z" />
    <path d="M34 47q11 11 28 7M45 39l1 9" fill="none" />
  </g>;
}

function Palace() {
  return <g>
    <path d="M4 80h100v6H4zM11 35l43-22 43 22v45H11z" fill="#d87868" />
    <path d="m11 35 43-22 43 22-43-15z" fill="#e99b82" />
    {[0, 1, 2, 3].map((row) => <g key={row}>
      <path d={`M10 ${40 + row * 12}h88v2H10z`} fill="#f2b49b" />
      {Array.from({ length: 7 }, (_, col) => <path key={col} d={`M${16 + col * 12} ${39 + row * 12}v-5q3-5 6 0v5z`} fill="#9f514e" />)}
    </g>)}
    <path d="M47 18v62m14-62v62" stroke="#e99b82" strokeWidth="3" />
  </g>;
}

function Temple() {
  return <g>
    <path d="M5 77h101v8H5z" fill="#b76555" />
    <path d="M13 48h86v30H13z" fill="#e9a45e" />
    <path d="M25 36h62v13H25zM35 28h42v9H35z" fill="#efb56b" />
    <path d="M40 28q0-14 16-19 16 5 16 19zM17 44q0-8 8-13 8 5 8 13zm61 0q0-8 8-13 8 5 8 13z" fill="#d98642" />
    <path d="M56 9V3m-31 28v-5m61 5v-5" stroke="#b96e3e" strokeWidth="2" />
    {Array.from({ length: 7 }, (_, col) => <path key={col} d={`M${19 + col * 11} 74v-12q4-6 8 0v12z`} fill="#b86c43" />)}
    <path d="M12 51h88m-86 25h85" stroke="#f6c581" strokeWidth="3" />
  </g>;
}

function Landmark({ city }: { city: string }) {
  if (city === 'Delhi') return <Gate />;
  if (city === 'Chandigarh') return <Hand />;
  if (city === 'Jaipur') return <Palace />;
  if (city === 'Amritsar') return <Temple />;
  return <g fill="#ce8d83"><path d="m5 78 27-42 17 23 15-31 39 50z" /><path d="m22 51 10-15 10 15zM52 48l12-20 14 20z" fill="#f3bdb0" /></g>;
}

export function JourneyIllustration({ origin, destination }: Props) {
  return <svg className="journey-illustration" viewBox="0 0 360 100" aria-hidden="true" focusable="false">
    <g fill="#eac0b7" opacity=".65"><path d="M8 28q7-8 15-4 5-12 16-3 9-3 15 7zM143 19q7-8 15-4 5-10 14-3 9-3 17 7zM277 24q7-8 15-4 5-11 15-3 10-3 17 7z" /></g>
    <path d="M0 78q27-19 51-6t52-2q28-14 51 1t55-3q22-13 48 0t52-2q26-10 51 6v19H0z" fill="#e8b2a7" />
    <g fill="#b57b78">{Array.from({ length: 18 }, (_, i) => <circle key={i} cx={i * 21} cy={78 - (i % 3) * 3} r={7 + i % 4} />)}</g>
    <g transform="translate(30 0)"><Landmark city={origin} /></g>
    <g transform="translate(207 0)"><Landmark city={destination} /></g>
    <path d="M0 85q90-5 180 0t180 0v15H0z" fill="#f0d1c7" />
    <path d="M0 89q95-5 180 0t180 0" stroke="#d99f94" strokeWidth="1.5" fill="none" />
  </svg>;
}
