import React from "react";
import { AbsoluteFill, Composition, Sequence, interpolate, useCurrentFrame } from "remotion";
import { BG, INK, INK2, SKY, COBALT, Card, Mark, Rise, SlideUp, useGeist } from "./Composition";

// A personal outreach video: their business name up front, the product, a direct ask.
// Render one per prospect with --props='{"business":"Marchmont Window Cleaning","town":"Orillia"}'
type Props = { business: string; town: string };
const FPS = 30;

const Frame: React.FC<{ children: React.ReactNode; center?: boolean }> = ({ children, center }) => (
  <AbsoluteFill style={{ background: BG, fontFamily: "Geist, sans-serif", color: INK, padding: 90, justifyContent: center ? "center" : "flex-start" }}>
    <AbsoluteFill style={{ background: "radial-gradient(60% 45% at 50% 70%, rgba(59,130,246,.26), transparent 72%)" }} />
    <div style={{ position: "relative" }}>{children}</div>
  </AbsoluteFill>
);

const Typed: React.FC<{ text: string; start?: number }> = ({ text, start = 0 }) => {
  const frame = useCurrentFrame();
  const n = Math.floor(interpolate(frame - start, [0, 22], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return <>{text.slice(0, n)}<span style={{ opacity: n < text.length ? 1 : 0, color: COBALT }}>|</span></>;
};

export const Personal: React.FC<Props> = ({ business, town }) => {
  useGeist();
  return (
    <AbsoluteFill style={{ background: BG }}>
      <Sequence durationInFrames={3.2 * FPS}>
        <Frame center>
          <Rise><div style={{ fontSize: 44, color: INK2 }}>Hey,</div></Rise>
          <div style={{ marginTop: 18, fontSize: 104, lineHeight: 1.02, letterSpacing: "-0.05em", fontWeight: 600 }}><Typed text={business} start={6} /></div>
          <Rise delay={30}><div style={{ marginTop: 34, fontSize: 40, color: INK2 }}>From one window cleaner to another{town ? ` up in ${town}` : ""}.</div></Rise>
        </Frame>
      </Sequence>
      <Sequence from={3.2 * FPS} durationInFrames={3 * FPS}>
        <Frame>
          <Rise><div style={{ fontSize: 34, fontWeight: 600, color: SKY, marginTop: 60 }}>I built this</div></Rise>
          <Rise delay={4}><div style={{ marginTop: 20, fontSize: 92, lineHeight: 1, letterSpacing: "-0.05em", fontWeight: 600 }}>so I’d stop doing<br />invoices at 10pm.</div></Rise>
          <div style={{ marginTop: 60, display: "flex", justifyContent: "center" }}><SlideUp delay={10}><Card src="paid-top.webp" width={720} /></SlideUp></div>
        </Frame>
      </Sequence>
      <Sequence from={6.2 * FPS} durationInFrames={2.6 * FPS}>
        <Frame>
          <Rise><div style={{ fontSize: 34, fontWeight: 600, color: SKY, marginTop: 60 }}>Quotes, invoices, crew pay</div></Rise>
          <Rise delay={4}><div style={{ marginTop: 20, fontSize: 92, lineHeight: 1, letterSpacing: "-0.05em", fontWeight: 600 }}>All from<br />your phone.</div></Rise>
          <div style={{ marginTop: 70, display: "flex", justifyContent: "center" }}><SlideUp delay={8}><div style={{ padding: 20, background: "#0c0c0f", borderRadius: 30 }}><Card src="crewpay.webp" width={800} /></div></SlideUp></div>
        </Frame>
      </Sequence>
      <Sequence from={8.8 * FPS} durationInFrames={3.7 * FPS}>
        <Frame center>
          <Rise><Mark size={120} /></Rise>
          <Rise delay={6}><div style={{ marginTop: 50, fontSize: 84, lineHeight: 1.04, letterSpacing: "-0.05em", fontWeight: 600 }}>Want me to set<br />{business} up?</div></Rise>
          <Rise delay={14}><div style={{ marginTop: 34, fontSize: 40, color: INK2 }}>Free this winter. I’ll move your customer list over myself.</div></Rise>
          <Rise delay={20}><div style={{ marginTop: 50, fontSize: 46, fontWeight: 600 }}>Sam · crewdocket.com</div></Rise>
        </Frame>
      </Sequence>
    </AbsoluteFill>
  );
};

export const PersonalComposition: React.FC = () => (
  <Composition id="Personal" component={Personal} durationInFrames={12.5 * FPS} fps={FPS} width={1080} height={1350}
    defaultProps={{ business: "Marchmont Window Cleaning", town: "Orillia" }} />
);
