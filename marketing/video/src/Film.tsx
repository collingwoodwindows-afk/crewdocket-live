import React from "react";
import { AbsoluteFill, Composition, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BG, INK, INK2, SKY, Mark, useGeist } from "./Composition";

// The homepage hero film: six beats, each a short line and the real app doing it.
// Two cuts share one timeline so the page's chapter bar works for both:
// "wide" (1920×1200, desktop) and "tall" (1080×1350, phones).
// Keep CH in step with data-chapters in site/index.html.
const FPS = 30;
export const CH = 4.5 * FPS;
const N = 6;
type Cut = "wide" | "tall";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const useSpring = (delay: number, damping = 200) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - delay, fps, config: { damping } });
};

// ─── Pieces ────────────────────────────────────────────────────────────────
const Window: React.FC<{ src: string; width: number; zoom?: [number, number]; origin?: string }> = ({ src, width, zoom = [1, 1.04], origin = "20% 20%" }) => {
  const f = useCurrentFrame();
  const z = interpolate(f, [0, CH], zoom, clamp);
  return (
    <div style={{ width, aspectRatio: "16 / 10", borderRadius: 20, overflow: "hidden", background: "#09090b", boxShadow: "0 0 0 1.5px rgba(255,255,255,.13), 0 80px 160px -50px #000, 0 40px 120px -40px rgba(59,130,246,.35)" }}>
      <Img src={staticFile(src)} style={{ width: "100%", display: "block", transform: `scale(${z})`, transformOrigin: origin }} />
    </div>
  );
};

// A phone with a real status bar: the island sits in the bar, never on the app.
// Children are positioned over the screenshot (percentages are of the screenshot).
const Phone: React.FC<{ src: string; width: number; scroll?: number; pin?: number; children?: React.ReactNode }> = ({ src, width, scroll = 0, pin = 0, children }) => {
  const pad = width * 0.028, sb = width * 0.118;
  const imgH = (width - pad * 2) * (2289 / 1170); // every phone shot is 1170×2289
  return (
    <div style={{ position: "relative", width, borderRadius: width * 0.155, padding: pad, background: "linear-gradient(145deg,#4a4a52,#141417 30%,#0d0d0f 60%,#3a3a42)", boxShadow: "0 0 0 1.5px #000, 0 90px 160px -60px #000, 0 40px 120px -40px rgba(59,130,246,.3)" }}>
      <div style={{ position: "relative", borderRadius: width * 0.13, overflow: "hidden", background: "#09090b" }}>
        <div style={{ position: "relative", height: sb, display: "flex", alignItems: "center", justifyContent: "space-between", padding: `0 ${width * 0.085}px`, color: "#fff", fontFamily: "-apple-system, 'SF Pro Text', Geist, sans-serif", fontWeight: 600, fontSize: width * 0.04 }}>
          <span>9:41</span>
          <div style={{ position: "absolute", top: width * 0.024, left: "50%", width: width * 0.3, height: width * 0.083, transform: "translateX(-50%)", borderRadius: 99, background: "#000" }} />
          <svg viewBox="0 0 80 14" width={width * 0.2} height={width * 0.035} fill="#fff">
            <rect x="0" y="9" width="3.2" height="4.6" rx="1"/><rect x="5" y="6.4" width="3.2" height="7.2" rx="1"/><rect x="10" y="3.6" width="3.2" height="10" rx="1"/><rect x="15" y="0.8" width="3.2" height="12.8" rx="1"/>
            <path d="M34.5 13.4 31.3 10.1a4.6 4.6 0 0 1 6.4 0z"/>
            <path d="M28.6 7.6a8.4 8.4 0 0 1 11.8 0M25.7 4.6a12.6 12.6 0 0 1 17.6 0" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round"/>
            <rect x="50" y="1.4" width="25" height="11.4" rx="3.6" fill="none" stroke="#fff" strokeOpacity=".42" strokeWidth="1.1"/>
            <rect x="52.1" y="3.5" width="20.8" height="7.2" rx="2"/>
            <path d="M76.6 5.2a2 2 0 0 1 0 3.8z" opacity=".42"/>
          </svg>
        </div>
        <div style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "relative", transform: `translateY(${-scroll}px)` }}>
            <Img src={staticFile(src)} style={{ width: "100%", display: "block" }} />
            {children}
          </div>
          {pin > 0 && (
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: imgH * pin, overflow: "hidden", background: "#09090b", boxShadow: scroll > 1 ? "0 1px 0 rgba(255,255,255,.08)" : undefined }}>
              <Img src={staticFile(src)} style={{ width: "100%", display: "block" }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// A cut-out of the app that already has its own edge (quote accept, invoice): no extra frame.
const Cutout: React.FC<{ src: string; width: number; fade?: boolean; children?: React.ReactNode }> = ({ src, width, fade, children }) => (
  <div style={{ position: "relative", width, filter: "drop-shadow(0 50px 70px rgba(0,0,0,.75))" }}>
    <Img src={staticFile(src)} style={{ width: "100%", display: "block", ...(fade ? { WebkitMaskImage: "linear-gradient(#000 88%, transparent)", maskImage: "linear-gradient(#000 88%, transparent)" } : {}) }} />
    {children}
  </div>
);

// A cut-out on a transparent background (crew pay, forecast): one panel, proper padding.
const Panel: React.FC<{ src: string; width: number; pad?: number; minH?: number }> = ({ src, width, pad = 30, minH }) => (
  <div style={{ width, minHeight: minH, padding: pad, borderRadius: 30, background: "#111114", boxShadow: "0 0 0 1.5px rgba(255,255,255,.12), 0 60px 120px -40px #000, 0 40px 120px -50px rgba(59,130,246,.35)" }}>
    <Img src={staticFile(src)} style={{ width: "100%", display: "block" }} />
  </div>
);

// A crop of the 2880-wide dashboard: the money and the week, at a size you can read on a phone.
const DashCrop: React.FC<{ width: number }> = ({ width }) => {
  const x = 540, y = 170, w = 1300, h = 1080, s = width / w;
  return (
    <div style={{ width, height: h * s, borderRadius: 26, overflow: "hidden", background: "#09090b", boxShadow: "0 0 0 1.5px rgba(255,255,255,.12), 0 60px 120px -40px #000, 0 40px 120px -50px rgba(59,130,246,.35)" }}>
      <Img src={staticFile("dashboard.webp")} style={{ width: 2880 * s, maxWidth: "none", display: "block", marginLeft: -x * s, marginTop: -y * s }} />
    </div>
  );
};

// A phone alert, drawn like the site's.
const Alert: React.FC<{ title: string; text: string; width: number }> = ({ title, text, width }) => {
  const s = width / 520;
  return (
    <div style={{ width, display: "flex", gap: 18 * s, padding: `${20 * s}px ${22 * s}px`, borderRadius: 30 * s, background: "#26262e", boxShadow: "0 0 0 1.5px rgba(255,255,255,.14), 0 40px 90px -30px #000", fontFamily: "Geist, sans-serif", color: INK }}>
      <div style={{ flex: "none", width: 60 * s, height: 60 * s, borderRadius: 15 * s, background: "#0b0b0e", display: "grid", placeItems: "center", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.1)" }}><Mark size={40 * s} /></div>
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20 * s, color: INK2 }}><span>CrewDocket</span><span>now</span></div>
        <div style={{ marginTop: 4 * s, fontSize: 25 * s, fontWeight: 600, lineHeight: 1.25 }}>{title}</div>
        <div style={{ marginTop: 2 * s, fontSize: 23 * s, color: "#d8d9de" }}>{text}</div>
      </div>
    </div>
  );
};

const Tap: React.FC<{ at: number; x: number | string; y: number | string }> = ({ at, x, y }) => {
  const f = useCurrentFrame() - at;
  if (f < 0 || f > 22) return null;
  return <div style={{ position: "absolute", left: x, top: y, width: 76, height: 76, marginLeft: -38, marginTop: -38, zIndex: 5, borderRadius: 99, background: "#fff",
    opacity: interpolate(f, [0, 4, 12, 22], [0, 0.55, 0.4, 0]), transform: `scale(${interpolate(f, [0, 6, 22], [0.6, 1, 1.5])})` }} />;
};

// Enters from a direction with a spring; pieces in a beat are staggered by delay.
const In: React.FC<{ delay?: number; from?: "up" | "left" | "right"; dist?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ delay = 0, from = "up", dist = 120, style, children }) => {
  const p = useSpring(delay, 22);
  const o = interpolate(p, [0, 0.35], [0, 1], clamp);
  const d = interpolate(p, [0, 1], [dist, 0]);
  const t = from === "up" ? `translateY(${d}px)` : from === "left" ? `translateX(${-d}px)` : `translateX(${d}px)`;
  return <div style={{ position: "absolute", opacity: o, transform: t, ...style }}>{children}</div>;
};

// The texting phone: stays put with its status bar; the chat scrolls up under the
// pinned contact header until "Book Thu" is in view, then it's tapped.
const ThreadPhone: React.FC<{ width: number; dist: number }> = ({ width, dist }) => {
  const f = useCurrentFrame();
  const y = interpolate(f, [30, 78], [0, dist], { ...clamp, easing: (t) => 1 - Math.pow(1 - t, 3) });
  return <Phone src="thread-phone.webp" width={width} scroll={y} pin={0.088}><Tap at={92} x="33%" y="78.8%" /></Phone>;
};

// ─── Beats ─────────────────────────────────────────────────────────────────
type Beat = { kicker: string; head: [string, string]; wide: React.ReactNode; tall: React.ReactNode };
const beats: Beat[] = [
  {
    kicker: "Your day", head: ["The whole office,", "on one screen."],
    wide: <>
      <In from="right" dist={200} style={{ left: 820, top: 150 }}><Window src="dashboard.webp" width={1340} zoom={[1, 1.05]} origin="0% 25%" /></In>
      <In delay={26} style={{ left: 1430, top: 262 }}><Alert width={500} title="Quote #1006 accepted" text="Marguerite Han · $689.30" /></In>
    </>,
    tall: <>
      <In style={{ left: 60, top: 410 }}><DashCrop width={960} /></In>
      <In delay={26} style={{ left: 450, top: 505 }}><Alert width={600} title="Quote #1006 accepted" text="Marguerite Han · $689.30" /></In>
    </>,
  },
  {
    kicker: "Quotes", head: ["They say yes", "from the couch."],
    wide: <>
      <In from="up" style={{ left: 1300, top: 90 }}><Phone src="quote-phone.webp" width={460} /></In>
      <In delay={40} from="left" dist={160} style={{ left: 790, top: 250 }}><Cutout src="accept.webp" width={460}><Tap at={70} x="50%" y="34.4%" /></Cutout></In>
    </>,
    tall: <>
      <In style={{ left: 200, top: 396 }}><Phone src="quote-phone.webp" width={680} /></In>
      <In delay={40} style={{ left: 190, top: 836 }}><Cutout src="accept.webp" width={700}><Tap at={70} x="50%" y="34.4%" /></Cutout></In>
    </>,
  },
  {
    kicker: "Schedule", head: ["Rain Thursday?", "Move the day."],
    wide: <>
      <In from="right" dist={200} style={{ left: 820, top: 130 }}><Window src="calendar.webp" width={1340} zoom={[1, 1.05]} origin="0% 35%" /></In>
      <In delay={28} style={{ left: 720, top: 905 }}><Panel src="forecast.webp" width={860} pad={24} /></In>
    </>,
    tall: <>
      <In style={{ left: 200, top: 396 }}><Phone src="calendar-phone.webp" width={680} /></In>
      <In delay={28} style={{ left: 40, top: 982 }}><Panel src="forecast.webp" width={1000} pad={26} minH={420} /></In>
    </>,
  },
  {
    kicker: "Get paid", head: ["Tap Done.", "It’s invoiced."],
    wide: <>
      <In from="up" style={{ left: 1060, top: 110 }}><Cutout src="paid-top.webp" width={700} fade /></In>
      <In delay={34} from="left" style={{ left: 880, top: 930 }}><Alert width={540} title="E-transfer received" text="Invoice #1011 · $395.50 · Paid in full" /></In>
    </>,
    tall: <>
      <In style={{ left: 210, top: 395 }}><Cutout src="paid-top.webp" width={660} fade /></In>
      <In delay={34} style={{ left: 160, top: 1150 }}><Alert width={760} title="E-transfer received" text="Invoice #1011 · $395.50 · Paid in full" /></In>
    </>,
  },
  {
    kicker: "Your crew", head: ["Their pay adds", "itself up."],
    wide: <>
      <In from="up" style={{ left: 900, top: 230 }}><Panel src="crewpay.webp" width={920} pad={34} /></In>
      <In delay={34} from="right" style={{ left: 1240, top: 880 }}><Alert width={540} title="Marcus marked a job done" text="Eavestrough cleaning · Rosalie Mbeki" /></In>
    </>,
    tall: <>
      <In style={{ left: 60, top: 410 }}><Panel src="crewpay.webp" width={960} pad={34} /></In>
      <In delay={34} style={{ left: 110, top: 1050 }}><Alert width={860} title="Marcus marked a job done" text="Eavestrough cleaning · Rosalie Mbeki" /></In>
    </>,
  },
  {
    kicker: "Business texting · early access", head: ["Your cell", "stays yours."],
    wide: <>
      <In from="up" style={{ left: 1180, top: 56 }}><Phone src="thread-phone.webp" width={540}><Tap at={70} x="33%" y="78.8%" /></Phone></In>
    </>,
    tall: <>
      <In style={{ left: 160, top: 396 }}><ThreadPhone width={760} dist={335} /></In>
    </>,
  },
];

const Caption: React.FC<{ kicker: string; head: [string, string]; cut: Cut }> = ({ kicker, head, cut }) => {
  const k = useSpring(0), h1 = useSpring(4), h2 = useSpring(9);
  const wide = cut === "wide";
  const size = wide ? 84 : 84;
  const line = (p: number, t: string) => <div style={{ opacity: p, transform: `translateY(${interpolate(p, [0, 1], [36, 0])}px)` }}>{t}</div>;
  return (
    <div style={{ position: "absolute", fontFamily: "Geist, sans-serif", color: INK, ...(wide ? { left: 130, top: 0, bottom: 0, width: 680, whiteSpace: "nowrap", display: "flex", flexDirection: "column", justifyContent: "center" } : { left: 80, right: 80, top: 96 }) }}>
      <div style={{ fontSize: wide ? 30 : 32, fontWeight: 600, color: SKY, opacity: k }}>{kicker}</div>
      <div style={{ marginTop: wide ? 22 : 18, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.05em", fontWeight: 600 }}>{line(h1, head[0])}{line(h2, head[1])}</div>
    </div>
  );
};

// Each beat fades its own content in and out; the background never cuts.
const BeatScene: React.FC<{ b: Beat; cut: Cut }> = ({ b, cut }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 8, CH - 10, CH], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      {cut === "wide" ? b.wide : b.tall}
      <Caption kicker={b.kicker} head={b.head} cut={cut} />
    </AbsoluteFill>
  );
};

// Progress line along the bottom of the tall cut (the wide cut uses the page's chapter bar).
export const Film: React.FC<{ cut: Cut }> = ({ cut }) => {
  useGeist();
  const f = useCurrentFrame();
  const drift = interpolate(f, [0, N * CH], [0, 1]);
  return (
    <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `radial-gradient(55% 55% at ${cut === "wide" ? 68 + drift * 6 : 50}% ${cut === "wide" ? 58 : 66}%, rgba(59,130,246,.26), transparent 70%)` }} />
      {beats.map((b, i) => (
        <Sequence key={i} from={i * CH} durationInFrames={CH}><BeatScene b={b} cut={cut} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};

export const FilmCompositions: React.FC = () => (
  <>
    <Composition id="FilmWide" component={Film} durationInFrames={N * CH} fps={FPS} width={1920} height={1200} defaultProps={{ cut: "wide" as Cut }} />
    <Composition id="FilmTall" component={Film} durationInFrames={N * CH} fps={FPS} width={1080} height={1350} defaultProps={{ cut: "tall" as Cut }} />
  </>
);
