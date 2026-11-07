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

const Phone: React.FC<{ src: string; width: number; children?: React.ReactNode }> = ({ src, width, children }) => (
  <div style={{ position: "relative", width, borderRadius: width * 0.155, padding: width * 0.028, background: "linear-gradient(145deg,#4a4a52,#141417 30%,#0d0d0f 60%,#3a3a42)", boxShadow: "0 0 0 1.5px #000, 0 90px 160px -60px #000, 0 40px 120px -40px rgba(59,130,246,.3)" }}>
    <div style={{ position: "relative", borderRadius: width * 0.13, overflow: "hidden", background: "#09090b" }}>
      <Img src={staticFile(src)} style={{ width: "100%", display: "block" }} />
      <div style={{ position: "absolute", top: width * 0.03, left: "50%", width: width * 0.3, height: width * 0.088, transform: "translateX(-50%)", borderRadius: 99, background: "#000" }} />
      {children}
    </div>
  </div>
);

const CardImg: React.FC<{ src: string; width: number; fade?: boolean }> = ({ src, width, fade }) => (
  <div style={{ width, borderRadius: 24, overflow: "hidden", background: "#0c0c0f", boxShadow: "0 0 0 1.5px rgba(255,255,255,.14), 0 60px 120px -40px #000",
    WebkitMaskImage: fade ? "linear-gradient(#000 85%, transparent)" : undefined }}>
    <Img src={staticFile(src)} style={{ width: "100%", display: "block" }} />
  </div>
);

// A phone alert, drawn like the site's.
const Alert: React.FC<{ title: string; text: string; width: number }> = ({ title, text, width }) => {
  const s = width / 520;
  return (
    <div style={{ width, display: "flex", gap: 18 * s, padding: `${20 * s}px ${22 * s}px`, borderRadius: 30 * s, background: "rgba(38,38,46,.96)", boxShadow: "0 0 0 1.5px rgba(255,255,255,.14), 0 40px 90px -30px #000", fontFamily: "Geist, sans-serif", color: INK }}>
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
  return <div style={{ position: "absolute", left: x, top: y, width: 70, height: 70, marginLeft: -35, marginTop: -35, borderRadius: 99, background: "#fff",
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

// ─── Beats ─────────────────────────────────────────────────────────────────
type Beat = { kicker: string; head: [string, string]; wide: React.ReactNode; tall: React.ReactNode };
const beats: Beat[] = [
  {
    kicker: "Your day", head: ["The whole office,", "on one screen."],
    wide: <>
      <In from="right" dist={200} style={{ left: 820, top: 150 }}><Window src="dashboard.webp" width={1340} zoom={[1, 1.05]} origin="25% 25%" /></In>
      <In delay={26} style={{ left: 760, top: 840 }}><Alert width={520} title="Quote #1006 accepted" text="Marguerite Han · $689.30" /></In>
    </>,
    tall: <>
      <In style={{ left: 60, top: 470 }}><div style={{ width: 960, height: 600, borderRadius: 26, overflow: "hidden", boxShadow: "0 0 0 1.5px rgba(255,255,255,.13), 0 60px 120px -40px #000" }}><Img src={staticFile("dashboard.webp")} style={{ width: 2200, marginLeft: -372, marginTop: -150 }} /></div></In>
      <In delay={26} style={{ left: 110, top: 1010 }}><Alert width={860} title="Quote #1006 accepted" text="Marguerite Han · $689.30" /></In>
    </>,
  },
  {
    kicker: "Quotes", head: ["They say yes", "from the couch."],
    wide: <>
      <In from="up" style={{ left: 1290, top: 110 }}><Phone src="quote-phone.webp" width={470}><Tap at={52} x="50%" y="95.5%" /></Phone></In>
      <In delay={60} from="left" dist={160} style={{ left: 790, top: 330 }}><CardImg src="accept.webp" width={470} fade /></In>
    </>,
    tall: <>
      <In style={{ left: 300, top: 430 }}><Phone src="quote-phone.webp" width={480}><Tap at={52} x="50%" y="95.5%" /></Phone></In>
      <In delay={60} from="left" dist={160} style={{ left: 70, top: 760 }}><CardImg src="accept.webp" width={430} fade /></In>
    </>,
  },
  {
    kicker: "Schedule", head: ["Rain Thursday?", "Move the day."],
    wide: <>
      <In from="right" dist={200} style={{ left: 820, top: 150 }}><Window src="calendar.webp" width={1340} zoom={[1, 1.05]} origin="60% 40%" /></In>
      <In delay={28} style={{ left: 740, top: 880 }}><CardImg src="forecast.webp" width={900} /></In>
    </>,
    tall: <>
      <In style={{ left: 300, top: 430 }}><Phone src="calendar-phone.webp" width={480} /></In>
      <In delay={28} style={{ left: 40, top: 1050 }}><CardImg src="forecast.webp" width={1000} /></In>
    </>,
  },
  {
    kicker: "Get paid", head: ["Tap Done.", "It’s invoiced."],
    wide: <>
      <In from="up" style={{ left: 1020, top: 150 }}><CardImg src="paid-top.webp" width={720} /></In>
      <In delay={34} from="right" style={{ left: 1260, top: 860 }}><Alert width={540} title="E-transfer received" text="Invoice #1011 · $395.50 · Paid in full" /></In>
    </>,
    tall: <>
      <In style={{ left: 120, top: 440 }}><CardImg src="paid-top.webp" width={840} /></In>
      <In delay={34} style={{ left: 110, top: 1100 }}><Alert width={860} title="E-transfer received" text="Invoice #1011 · $395.50 · Paid in full" /></In>
    </>,
  },
  {
    kicker: "Your crew", head: ["Their pay adds", "itself up."],
    wide: <>
      <In from="up" style={{ left: 900, top: 230 }}><div style={{ padding: 24, background: "#0c0c0f", borderRadius: 36, boxShadow: "0 0 0 1.5px rgba(255,255,255,.13), 0 80px 160px -50px #000, 0 40px 120px -40px rgba(59,130,246,.35)" }}><CardImg src="crewpay.webp" width={860} /></div></In>
      <In delay={34} from="right" style={{ left: 1240, top: 860 }}><Alert width={540} title="Marcus marked a job done" text="Eavestrough cleaning · Rosalie Mbeki" /></In>
    </>,
    tall: <>
      <In style={{ left: 60, top: 470 }}><div style={{ padding: 20, background: "#0c0c0f", borderRadius: 34, boxShadow: "0 0 0 1.5px rgba(255,255,255,.13), 0 60px 120px -40px #000, 0 40px 120px -40px rgba(59,130,246,.35)" }}><CardImg src="crewpay.webp" width={920} /></div></In>
      <In delay={34} style={{ left: 110, top: 1060 }}><Alert width={860} title="Marcus marked a job done" text="Eavestrough cleaning · Rosalie Mbeki" /></In>
    </>,
  },
  {
    kicker: "Business texting · early access", head: ["Your cell", "stays yours."],
    wide: <>
      <In from="up" style={{ left: 1240, top: 110 }}><Phone src="thread-phone.webp" width={470} /></In>
      <In delay={34} from="left" dist={160} style={{ left: 790, top: 700 }}><Alert width={500} title="Wendy Latimer" text="“Can you do Thursday at 9?”" /></In>
    </>,
    tall: <>
      <In style={{ left: 300, top: 430 }}><Phone src="thread-phone.webp" width={480} /></In>
      <In delay={34} style={{ left: 110, top: 1080 }}><Alert width={860} title="Wendy Latimer" text="“Can you do Thursday at 9?”" /></In>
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
