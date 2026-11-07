import React from "react";
import { AbsoluteFill, Composition, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { PersonalComposition } from "./Personal";
import { HeroComposition } from "./Hero";
import { FilmCompositions } from "./Film";
import { BG, INK, INK2, SKY, Card, EndCard, Phone, Rise, Scene, SlideUp, useGeist } from "./Composition";

const FPS = 30;

// ─── Site loop (16:9, silent, loops cleanly) ───────────────────────────────
// Four beats. Each fades in and out so the last frame meets the first.
const Beat: React.FC<{ kicker: string; head: React.ReactNode; sub: string; children: React.ReactNode; len: number }> = ({ kicker, head, sub, children, len }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fade = interpolate(frame, [0, 10, len - 10, len], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const p = spring({ frame, fps, config: { damping: 200 } });
  const v = spring({ frame: frame - 6, fps, config: { damping: 22 } });
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: "Geist, sans-serif", color: INK, opacity: fade }}>
      <AbsoluteFill style={{ background: "radial-gradient(42% 60% at 72% 55%, rgba(59,130,246,.30), transparent 72%)" }} />
      <div style={{ position: "absolute", left: 150, top: 0, bottom: 0, width: 760, display: "flex", flexDirection: "column", justifyContent: "center", transform: `translateY(${interpolate(p, [0, 1], [24, 0])}px)` }}>
        <div style={{ fontSize: 30, fontWeight: 600, color: SKY }}>{kicker}</div>
        <div style={{ marginTop: 22, fontSize: 92, lineHeight: 1, letterSpacing: "-0.05em", fontWeight: 600 }}>{head}</div>
        <div style={{ marginTop: 30, fontSize: 34, lineHeight: 1.45, color: INK2, maxWidth: 680 }}>{sub}</div>
      </div>
      <div style={{ position: "absolute", right: 150, top: 0, bottom: 0, width: 760, display: "flex", alignItems: "center", justifyContent: "center", transform: `translateY(${interpolate(v, [0, 1], [80, 0])}px)`, opacity: v }}>{children}</div>
    </AbsoluteFill>
  );
};

const BEAT = 4 * FPS;
export const SiteLoop: React.FC = () => {
  useGeist();
  const beats = [
    { kicker: "Quotes", head: <>They say yes<br />from the couch.</>, sub: "Send a link. They pick a package and accept. No app, no account.", el: <Card src="accept.webp" width={520} maxH={760} /> },
    { kicker: "Tap Done", head: <>The invoice is<br />already built.</>, sub: "Same lines and price they accepted, tax included. One tap sends it.", el: <Card src="paid-top.webp" width={560} /> },
    { kicker: "Your crew", head: <>Their pay adds<br />itself up.</>, sub: "Share of the job, hourly or flat. Cash they collected comes off.", el: <div style={{ padding: 20, background: "#0c0c0f", borderRadius: 30 }}><Card src="crewpay.webp" width={640} /></div> },
    { kicker: "Business texting", head: <>Your cell<br />stays yours.</>, sub: "“Can you do Thursday at 9?” books in one tap.", el: <Phone src="thread-phone.webp" width={400} /> },
  ];
  return (
    <AbsoluteFill style={{ background: BG }}>
      {beats.map((b, i) => (
        <Sequence key={i} from={i * BEAT} durationInFrames={BEAT}>
          <Beat kicker={b.kicker} head={b.head} sub={b.sub} len={BEAT}>{b.el}</Beat>
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

// ─── Short single-topic verticals (~10s) ───────────────────────────────────
const Hook: React.FC<{ line1: string; line2: string }> = ({ line1, line2 }) => (
  <AbsoluteFill style={{ background: BG, fontFamily: "Geist, sans-serif", color: INK, justifyContent: "center", padding: 90 }}>
    <Rise><div style={{ fontSize: 46, color: INK2, fontWeight: 500 }}>{line1}</div></Rise>
    <Rise delay={8}><div style={{ marginTop: 28, fontSize: 120, lineHeight: 1.02, letterSpacing: "-0.05em", fontWeight: 600 }}>{line2}</div></Rise>
  </AbsoluteFill>
);

const Short: React.FC<{ hook1: string; hook2: string; kicker: string; head: React.ReactNode; visual: React.ReactNode }> = ({ hook1, hook2, kicker, head, visual }) => {
  useGeist();
  return (
    <AbsoluteFill style={{ background: BG }}>
      <Sequence durationInFrames={2.5 * FPS}><Hook line1={hook1} line2={hook2} /></Sequence>
      <Sequence from={2.5 * FPS} durationInFrames={4.5 * FPS}><Scene kicker={kicker} head={head}><SlideUp>{visual}</SlideUp></Scene></Sequence>
      <Sequence from={7 * FPS} durationInFrames={3.5 * FPS}><EndCard /></Sequence>
    </AbsoluteFill>
  );
};

export const ShortOweMyGuy: React.FC = () => (
  <Short hook1="Payday. Again." hook2="“What do I owe my guy?”" kicker="CrewDocket" head={<>His pay adds<br />itself up.</>}
    visual={<div style={{ padding: 24, background: "#0c0c0f", borderRadius: 32 }}><Card src="crewpay.webp" width={860} /></div>} />
);
export const ShortRainDay: React.FC = () => (
  <Short hook1="Forecast says rain." hook2="Fifteen texts to move everyone?" kicker="CrewDocket" head={<>Move the<br />whole day.</>}
    visual={<div style={{ marginBottom: 380 }}><Card src="forecast.webp" width={1000} /></div>} />
);
export const ShortCellStaysYours: React.FC = () => (
  <Short hook1="9:30 pm. Your phone buzzes." hook2="A customer. On your personal cell." kicker="Business texting" head={<>Your cell<br />stays yours.</>}
    visual={<Phone src="thread-phone.webp" width={560} />} />
);

export const MoreCompositions: React.FC = () => (
  <>
    <Composition id="SiteLoop" component={SiteLoop} durationInFrames={4 * BEAT} fps={FPS} width={1920} height={1080} />
    <Composition id="ShortOweMyGuy" component={ShortOweMyGuy} durationInFrames={10.5 * FPS} fps={FPS} width={1080} height={1920} />
    <Composition id="ShortRainDay" component={ShortRainDay} durationInFrames={10.5 * FPS} fps={FPS} width={1080} height={1920} />
    <PersonalComposition />
    <HeroComposition />
    <FilmCompositions />
    <Composition id="ShortCellStaysYours" component={ShortCellStaysYours} durationInFrames={10.5 * FPS} fps={FPS} width={1080} height={1920} />
  </>
);

