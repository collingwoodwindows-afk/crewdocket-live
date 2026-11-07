import React, { useEffect, useState } from "react";
import { MoreCompositions } from "./More";
import {
  AbsoluteFill,
  Composition,
  Img,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// CrewDocket promo: real app screens, the site's own type, one cobalt accent.
export const BG = "#050506";
export const INK = "#F5F5F7";
export const INK2 = "#A3A6AE";
export const COBALT = "#3B82F6";
export const SKY = "#9CC7FF";

export const useGeist = () => {
  const [handle] = useState(() => delayRender("Loading Geist"));
  useEffect(() => {
    const font = new FontFace("Geist", `url(${staticFile("geist-v5-latin.woff2")}) format("woff2")`, { weight: "100 900" });
    font.load().then((f) => { document.fonts.add(f); continueRender(handle); }).catch(() => continueRender(handle));
  }, [handle]);
};

export const Mark: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} fill="none" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 7h22M5 16h14" stroke="#F4F4F6" />
    <path d="M5 25h8.5l3 3 9.5-9.5" stroke={COBALT} />
  </svg>
);

export const Glow: React.FC<{ y?: string }> = ({ y = "62%" }) => (
  <AbsoluteFill style={{ background: `radial-gradient(60% 40% at 50% ${y}, rgba(59,130,246,.30), transparent 72%)` }} />
);

// Text that rises in.
export const Rise: React.FC<{ delay?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay = 0, children, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 200 } });
  return (
    <div style={{ opacity: p, transform: `translateY(${interpolate(p, [0, 1], [40, 0])}px)`, ...style }}>{children}</div>
  );
};

export const Phone: React.FC<{ src: string; width: number }> = ({ src, width }) => (
  <div style={{ width, borderRadius: width * 0.15, padding: width * 0.03, background: "#1b1c20", boxShadow: "0 0 0 2px rgba(255,255,255,.12), 0 80px 160px -60px #000" }}>
    <Img src={staticFile(src)} style={{ display: "block", width: "100%", borderRadius: width * 0.12 }} />
  </div>
);

export const Card: React.FC<{ src: string; width: number; maxH?: number }> = ({ src, width, maxH }) => (
  <div style={{ width, borderRadius: 28, overflow: "hidden", background: "#0c0c0f", boxShadow: "0 0 0 2px rgba(255,255,255,.14), 0 70px 140px -50px #000", maxHeight: maxH, WebkitMaskImage: maxH ? "linear-gradient(#000 80%, transparent)" : undefined }}>
    <Img src={staticFile(src)} style={{ display: "block", width: "100%" }} />
  </div>
);

// A visual that slides up from below.
export const SlideUp: React.FC<{ delay?: number; children: React.ReactNode }> = ({ delay = 8, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 18, mass: 0.9 } });
  return <div style={{ transform: `translateY(${interpolate(p, [0, 1], [500, 0])}px)`, opacity: interpolate(p, [0, 0.3], [0, 1], { extrapolateRight: "clamp" }) }}>{children}</div>;
};

export const Scene: React.FC<{ kicker: string; head: React.ReactNode; children?: React.ReactNode }> = ({ kicker, head, children }) => (
  <AbsoluteFill style={{ background: BG, fontFamily: "Geist, sans-serif", color: INK }}>
    <Glow />
    <div style={{ position: "absolute", left: 90, right: 90, top: 210 }}>
      <Rise><div style={{ fontSize: 40, fontWeight: 600, color: SKY }}>{kicker}</div></Rise>
      <Rise delay={4}><div style={{ marginTop: 26, fontSize: 112, lineHeight: 1, letterSpacing: "-0.05em", fontWeight: 600 }}>{head}</div></Rise>
    </div>
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 200 }}>{children}</AbsoluteFill>
  </AbsoluteFill>
);

// Scene 1: the problem.
const Problem: React.FC = () => {
  const frame = useCurrentFrame();
  const strike = interpolate(frame, [38, 52], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: "Geist, sans-serif", color: INK, justifyContent: "center", padding: 90 }}>
      <Rise><div style={{ fontSize: 44, color: INK2, fontWeight: 500 }}>10:14 pm. Kitchen table.</div></Rise>
      <Rise delay={8}>
        <div style={{ marginTop: 30, fontSize: 124, lineHeight: 1.02, letterSpacing: "-0.05em", fontWeight: 600 }}>
          Still doing<br />
          <span style={{ position: "relative", display: "inline-block" }}>
            invoices.
            <span style={{ position: "absolute", left: 0, top: "54%", height: 10, borderRadius: 5, background: COBALT, width: `${strike}%` }} />
          </span>
        </div>
      </Rise>
      <Rise delay={56}><div style={{ marginTop: 50, fontSize: 64, fontWeight: 600, color: SKY }}>Not anymore.</div></Rise>
    </AbsoluteFill>
  );
};

// Final card.
export const EndCard: React.FC = () => (
  <AbsoluteFill style={{ background: BG, fontFamily: "Geist, sans-serif", color: INK, justifyContent: "center", alignItems: "center", textAlign: "center" }}>
    <Glow y="50%" />
    <Rise><Mark size={180} /></Rise>
    <Rise delay={6}><div style={{ marginTop: 60, fontSize: 120, lineHeight: 1, letterSpacing: "-0.05em", fontWeight: 600 }}>Get your<br />nights back.</div></Rise>
    <Rise delay={14}><div style={{ marginTop: 44, fontSize: 46, color: INK2 }}>Free for your whole crew.</div></Rise>
    <Rise delay={20}><div style={{ marginTop: 70, fontSize: 56, fontWeight: 600 }}>crewdocket.com</div></Rise>
  </AbsoluteFill>
);

const S = 30; // fps
export const Promo: React.FC = () => {
  useGeist();
  return (
    <AbsoluteFill style={{ background: BG }}>
      <Sequence durationInFrames={3 * S}><Problem /></Sequence>
      <Sequence from={3 * S} durationInFrames={3.5 * S}>
        <Scene kicker="Quotes" head={<>They say yes<br />from the couch.</>}><SlideUp><Card src="accept.webp" width={720} maxH={1000} /></SlideUp></Scene>
      </Sequence>
      <Sequence from={6.5 * S} durationInFrames={3.5 * S}>
        <Scene kicker="Tap Done" head={<>The invoice is<br />already built.</>}><SlideUp><Card src="paid-top.webp" width={780} /></SlideUp></Scene>
      </Sequence>
      <Sequence from={10 * S} durationInFrames={3.5 * S}>
        <Scene kicker="Your crew" head={<>Their pay adds<br />itself up.</>}><SlideUp><div style={{ padding: 24, background: "#0c0c0f", borderRadius: 32 }}><Card src="crewpay.webp" width={860} /></div></SlideUp></Scene>
      </Sequence>
      <Sequence from={13.5 * S} durationInFrames={3.5 * S}>
        <Scene kicker="Business texting" head={<>Your cell<br />stays yours.</>}><SlideUp><Phone src="thread-phone.webp" width={560} /></SlideUp></Scene>
      </Sequence>
      <Sequence from={17 * S} durationInFrames={4 * S}><EndCard /></Sequence>
    </AbsoluteFill>
  );
};

export const MyComposition = () => (
  <>
    <Composition id="Promo" component={Promo} durationInFrames={21 * S} fps={S} width={1080} height={1920} />
    <MoreCompositions />
  </>
);
