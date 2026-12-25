const strokes = {
  back: "M20 12H3m7-7-7 7 7 7",
  book: "M3 4Q8 2 12 5Q16 2 21 4V20Q17 18 12 21Q7 18 3 20ZM12 5V21",
  pen: "M4 19Q6 8 12 6L22 2L19 12L14 13L17 14Q13 19 4 19ZM2 22L14 10",
  owner: "M12 2a4.5 4.5 0 1 0 .01 9A4.5 4.5 0 0 0 12 2ZM4 21C4 11 20 11 20 21Z",
  wind: "M2 9H13C19 9 18 1 13 3Q11 4 11 5M5 12H19C24 12 23 6 20 7M1 15H13C18 15 16 22 12 21Q10 20 10 19",
  branch: "M2 21Q5 12 18 5M7 14Q6 5 13 2Q13 10 7 14ZM11 10Q16 5 22 6Q18 11 11 10ZM5 16Q12 12 17 15Q12 19 5 16Z",
  全部: "M11 21Q16 15 11 10Q9 6 13 3M3 12Q6 1 14 3Q22 4 22 11M11 7Q6 6 4 16M16 5Q20 8 18 17M7 18Q7 10 11 10M2 21H21",
  故交: "M2 11L12 3L22 11M5 10V20H19V10M10 20V13H14V20M2 20H22",
  同行: "M2 10Q7 11 9 15Q10 10 16 8M8 6Q12 6 14 9Q17 4 22 4M4 20Q10 18 15 20",
  远游: "M1 18H23M2 15L9 5L16 15M13 10L16 6L22 15M5 21H14",
  独坐: "M18 15Q7 15 10 3A9 9 0 1 0 20 15ZM17 3V7M15 5H19",
  未寄: "M2 5H22V19H2ZM2 6L12 13L22 6M2 18L9 11M22 18L15 11",
  close: "M5 5L19 19M5 19L19 5",
  pin: "M5 10A7 7 0 1 1 19 10Q18 15 12 22Q6 15 5 10ZM9.5 10A2.5 2.5 0 1 0 14.5 10A2.5 2.5 0 1 0 9.5 10Z",
  copy: "M8 8H21V21H8ZM16 5V3H3V16H5",
  time: "M2 5H22V21H2ZM2 10H22M7 3V7M17 3V7",
  send: "M4 12H21M14 5L21 12L14 19",
  down: "M5 9L12 16L19 9",
};
export function Ink({ name }: { name: keyof typeof strokes }) {
  return (
    <svg
      className="w-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={strokes[name]} />
    </svg>
  );
}

export function Knot() {
  return (
    <svg className="w-knot" viewBox="0 0 40 44" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M20 1v10m0 15v12m0-27l8 8-8 8-8-8z" />
        <path d="M20 16q-16-15-16-6q0 5 16 6q16-15 16-6q0 5-16 6M16 20Q8 23 6 34m18-14q9 5 9 11" />
      </g>
      <circle cx="20" cy="19" r="4.4" fill="currentColor" />
    </svg>
  );
}
