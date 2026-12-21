type P = { size?: number }
const stroke = (size: number, d: React.ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)

export const Heart = ({ size = 24 }: P) => stroke(size, <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />)
export const Chat = ({ size = 24 }: P) => stroke(size, <path d="M4 5h16v11H9l-5 4z" />)
export const Check = ({ size = 24 }: P) => stroke(size, <path d="M5 12l4 4 10-10" />)
export const Moon = ({ size = 24 }: P) => stroke(size, <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16" /></>)
export const Sparkle = ({ size = 24 }: P) => stroke(size, <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" />)
export const Notes = ({ size = 24 }: P) => stroke(size, <><rect x="5" y="4" width="14" height="16" rx="3" /><path d="M9 9h6M9 13h6M9 17h3" /></>)
export const Gear = ({ size = 22 }: P) => stroke(size, <><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z" /></>)
export const Calendar = ({ size = 24 }: P) => stroke(size, <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /><path d="M12 17s-2.5-1.4-2.5-3a1.3 1.3 0 0 1 2.5-.6 1.3 1.3 0 0 1 2.5.6c0 1.6-2.5 3-2.5 3z" /></>)
export const Timer = ({ size = 24 }: P) => stroke(size, <><circle cx="12" cy="13" r="7.5" /><path d="M12 9v4l2.5 2M10 3h4" /></>)
export const Plus = ({ size = 20 }: P) => stroke(size, <path d="M12 5v14M5 12h14" />)
export const X = ({ size = 18 }: P) => stroke(size, <path d="M6 6l12 12M18 6L6 18" />)
export const Back = ({ size = 22 }: P) => stroke(size, <path d="M15 5l-7 7 7 7" />)
export const Tick = () => (
  <svg width="15" height="15" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7l3 3 7-7" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" /></svg>
)

/** Her mascot: a bunny holding a little strawberry. */
export const Bunny = ({ size = 44 }: P) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
    <ellipse cx="13" cy="10" rx="5" ry="10" fill="#fff" stroke="#F2A7BE" strokeWidth="2" />
    <ellipse cx="27" cy="10" rx="5" ry="10" fill="#fff" stroke="#F2A7BE" strokeWidth="2" />
    <ellipse cx="13" cy="10" rx="2" ry="6" fill="#FBC9D8" />
    <ellipse cx="27" cy="10" rx="2" ry="6" fill="#FBC9D8" />
    <circle cx="20" cy="25" r="13" fill="#fff" stroke="#F2A7BE" strokeWidth="2" />
    <circle cx="15" cy="24" r="1.8" fill="#4A2530" />
    <circle cx="25" cy="24" r="1.8" fill="#4A2530" />
    <circle cx="12" cy="29" r="2.4" fill="#FBC9D8" />
    <circle cx="28" cy="29" r="2.4" fill="#FBC9D8" />
    <path d="M18 28q2 2 4 0" stroke="#4A2530" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    <path d="M30 31c-2 0-3.5 1.5-3.5 3.5S28.5 39 30 39s3.5-2.5 3.5-4.5S32 31 30 31z" fill="#E63950" />
    <path d="M28.5 31.5l1.5-1.5 1.5 1.5" stroke="#4CAF7A" strokeWidth="1.6" fill="none" strokeLinecap="round" />
  </svg>
)

/** His mascot: a little cat with a rose cheek. */
export const Kitty = ({ size = 44 }: P) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
    <path d="M9 6l5 9H6zM31 6l-5 9h8z" fill="#fff" stroke="#F2A7BE" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="20" cy="24" r="13" fill="#fff" stroke="#F2A7BE" strokeWidth="2" />
    <circle cx="15" cy="23" r="1.8" fill="#4A2530" />
    <circle cx="25" cy="23" r="1.8" fill="#4A2530" />
    <path d="M18.5 27l1.5 1 1.5-1" stroke="#4A2530" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    <path d="M4 24h7M4 28h7M29 24h7M29 28h7" stroke="#F2A7BE" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="28" cy="13" r="3.5" fill="#E63950" />
  </svg>
)

export const Typing = () => <span className="typing" aria-label="typing"><i /><i /><i /></span>
