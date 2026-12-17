import React from "react";

// Original campus illustration. Repeated bays and columns scale with the viewBox.
export function Campus() {
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  return (
    <svg
      className="campus-art"
      viewBox="0 0 640 325"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x1="0" x2="0.85" y1="0" y2="1">
          <stop stopColor="#373073" />
          <stop offset="1" stopColor="#9689f4" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="#282358" />
          <stop offset="1" stopColor="#282358" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sun" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#ffdc99" />
          <stop offset="1" stopColor="#ff9c81" />
        </linearGradient>
        <path id="fir" d="M0 0Q-26 83-2 86V110H2V86Q26 83 0 0" />
        <g id="bay">
          <path fill="#aba3fb" d="M0 8H34V102H0z" />
          <path fill="#585199" d="M0 7h34v6H0zM5 30a12 12 0 0 1 24 0v65H5z" />
          <path fill="#332e6b" d="M6 38h22v48H6z" />
          <path fill="#7e72d1" d="M6 47h22v4H6zM16 38h2v48h-2z" />
          <path fill="#ffd198" d="M11 68h5v9h-5z" />
        </g>
        <g id="pillar">
          <path fill="#7466b4" d="M0 0h24v7h-3l1 79h4v8h-28v-8h4L3 7H0z" />
          <path fill="#ffe1b3" d="M0 0h17v5H0zM3 7h10v78H2zM-2 86h18v6H-2z" />
          <path stroke="#db9e96" strokeWidth="2" d="M7 8v77M0 89h18" />
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0h640v325H0z" />
      <circle cx="395" cy="170" r="141" fill="url(#sun)" />
      <g stroke="#c6befa" opacity=".54">
        <circle cx="395" cy="170" r="155" />
        <circle cx="395" cy="170" r="164" />
      </g>
      <g fill="#e1dcff" opacity=".8">
        <path d="M117 92h167q-6-12-29-11-18-37-54-7-28-9-42 12zM501 80h160V60q-16-16-46-4-26-5-40 15zM167 139h172q-12-12-42-9-24-21-46 0z" />
      </g>
      <g stroke="#fff1d2" strokeWidth="2">
        {[
          [210, 43],
          [150, 142],
          [582, 110],
          [530, 28],
          [266, 106],
        ].map(([x, y]) => (
          <path key={x} d={`M${x} ${y - 6}v12m-6-6h12`} />
        ))}
      </g>
      <path fill="#675eb7" d="M0 207q130-59 278-36t362-33v187H0" />
      <g transform="translate(158,183)">
        {range(15).map((i) => (
          <use key={i} href="#bay" x={i * 34} />
        ))}
        <path fill="#443d86" d="M-8 9L29-13H480L500 9z" />
        <path stroke="#ffd296" strokeWidth="4" d="M-8 8H490" />
      </g>
      <g transform="translate(403 0)">
        <path
          fill="#3c357d"
          d="M-60 168v-45q0-49 53-64v-7H7v7q53 15 53 64v45z"
        />
        <path fill="#cfadbf" d="M-60 119q3-45 54-60-30 20-30 60z" />
        {[-40, -22, 0, 22, 40].map((x) => (
          <path
            key={x}
            stroke="#9382d3"
            strokeWidth="2"
            d={`M0 59Q${x} 74 ${x} 122`}
          />
        ))}
        <path d="M0 54V24" stroke="#ffe0aa" strokeWidth="3" />
        <path fill="#ffb57d" d="M1 22l39 7L1 39zM-11 60v-7h22v7z" />
        <path fill="#aba2ef" d="M-65 117H65V160H-65z" />
        <path fill="#ffe2b6" d="M-69 116H69v5H-69z" />
        {range(8).map((i) => (
          <path
            key={i}
            fill="#514988"
            d={`M${i * 16 - 60} 156v-22a5 5 0 0 1 10 0v22z`}
          />
        ))}
        <path fill="#4a408c" d="M-114 177h228v112h-228z" />
        <path fill="#2a255e" d="M-24 280v-64a24 24 0 0 1 48 0v64z" />
        <path fill="#ffd39d" d="M-17 280v-40h15v40zM2 240h15v40H2z" />
        {[-110, -76, -42, 18, 52, 86].map((x) => (
          <use key={x} href="#pillar" x={x} y="187" />
        ))}
        <path fill="#aea0f3" d="M-130 178L0 122l130 56v9h-260z" />
        <path fill="#55468a" d="M-101 173L0 133l101 40z" />
        <path
          stroke="#ffdda2"
          strokeWidth="5"
          d="M-132 177L0 121l132 56M-130 184h260"
        />
        <circle cy="157" r="11" fill="#ffcf96" />
        {range(5).map((i) => (
          <path
            key={i}
            fill={i % 2 ? "#9586db" : "#cbbbf4"}
            d={`M${-120 - 7 * i} ${280 + i * 7}h${240 + 14 * i}v7H${-120 - 7 * i}z`}
          />
        ))}
      </g>
      {[125, 170, 215, 242, 557, 590, 624].map((x, i) => (
        <use
          href="#fir"
          key={x}
          fill={i % 2 ? "#3b347f" : "#29245c"}
          transform={`translate(${x},${142 + (i % 3) * 21}) scale(${1.7 - (i % 3) * 0.2})`}
        />
      ))}
      <path
        fill="#282358"
        d="M0 197Q94 182 124 240q51-14 66 25 72-20 114 60H0M640 220q-50-1-57 43-59 0-86 62h143"
      />
      <path fill="url(#fade)" d="M0 0h280v325H0z" />
    </svg>
  );
}

export function Crest({ format }) {
  const i = ["Negotiation", "Moot", "M&A"].indexOf(format);
  return (
    <div className={"crest art" + i}>
      <svg viewBox="0 0 360 128" aria-hidden="true" fill="none">
        <circle cx="194" cy="87" r="72" fill="white" opacity=".36" />
        {[0, 1, 2, 3, 4, 5].map((j) => (
          <path
            key={j}
            stroke="currentColor"
            opacity=".2"
            d={`M-12 ${42 + j * 10}Q73 ${8 + j * 10} 166 ${100 + j * 8}T380 ${12 + j * 12}`}
          />
        ))}
        <g fill="currentColor" opacity=".55">
          <path d="M95 41l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM273 84l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" />
          <circle cx="251" cy="33" r="3" />
          <circle cx="116" cy="95" r="3" />
        </g>
        {i === 1 ? (
          <g
            transform="translate(180 68) rotate(-35) scale(.92)"
            fill="currentColor"
          >
            <rect x="-8" y="-13" width="100" height="13" rx="6" />
            <path fill="#ffc47d" d="M19-14h7v15h-7zM77-14h6v15h-6z" />
            <rect x="-34" y="-40" width="49" height="71" rx="8" />
            <path stroke="#ffc47d" strokeWidth="6" d="M-36-26h53M-36 17h53" />
            <path stroke="white" opacity=".5" strokeWidth="4" d="M-28-19v29" />
          </g>
        ) : i === 2 ? (
          <g transform="translate(181 68) rotate(-9)" fill="currentColor">
            <rect
              x="-22"
              y="-54"
              width="44"
              height="23"
              rx="8"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
            />
            <rect x="-59" y="-39" width="118" height="82" rx="10" />
            <path d="M-59-7Q0 21 59-7" stroke="#ffcb8f" strokeWidth="4" />
            <rect x="-10" y="-3" width="20" height="19" rx="4" fill="#ffcb8f" />
          </g>
        ) : (
          <g transform="translate(180 65)" fill="currentColor">
            <path d="M-39 40H39V46H-39zM-26 38l7-7h38l7 7zM-4-34h8v67h-8z" />
            <path
              d="M-50-21Q0-45 50-21"
              fill="none"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {[-46, 46].map((x) => (
              <g key={x} transform={`translate(${x} 0)`}>
                <path
                  d="M-23 13L0-21 23 13"
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                />
                <path d="M-25 12a26 19 0 0 0 50 0z" />
                <path stroke="#ffce88" strokeWidth="5" d="M-26 11H26" />
              </g>
            ))}
            <circle
              cy="-34"
              r="9"
              fill="#ffbd6d"
              stroke="currentColor"
              strokeWidth="4"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
