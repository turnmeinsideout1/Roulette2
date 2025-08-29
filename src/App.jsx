import React, { useEffect, useRef, useState } from "react";

/**
 * Infection Control Roulette — Simini
 * Two-screen layout, realistic wheel/ball, audio (Cloudinary), stickers, Save CTA,
 * and a global canvas reset to remove any subtle rectangle.
 */

const BEFORE_BG_URL = "https://res.cloudinary.com/dtwxmyjye/image/upload/v1755887703/Before-Spin-Screen-Cloud_bb02ka.png";
const AFTER_BG_URL  = "https://res.cloudinary.com/dtwxmyjye/image/upload/v1755887686/After-Spin-Screen-Cloud_a0dvl4.png";

const LOGO_URL = "https://res.cloudinary.com/dtwxmyjye/image/upload/v1755872655/Simini-Crest---more-white-space_qobina.png";
const LOSE_URL = "https://res.cloudinary.com/dtwxmyjye/image/upload/v1755873896/I-Lost-Sticker_ucx1gy.png";
const WIN_URL  = "https://res.cloudinary.com/dtwxmyjye/image/upload/v1755873953/I-Won-Sticker2_jxh4tk.png";

const SPIN_AUDIO_URL   = "https://res.cloudinary.com/dtwxmyjye/video/upload/v1755878147/Spin-clip_hnjxao.wav";
const SETTLE_AUDIO_URL = "https://res.cloudinary.com/dtwxmyjye/video/upload/v1755878081/Settle-clip_i7bhg8.wav";

const AMERICAN_ORDER = [
  "0", 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1,
  "00", 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2,
];
const RED_SET = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const WHEEL = AMERICAN_ORDER.map((label) => {
  if (label === "0" || label === "00") return { label: String(label), color: "green" };
  const color = RED_SET.has(Number(label)) ? "red" : "black";
  return { label: String(label), color };
});
const TOTAL_POCKETS = WHEEL.length; // 38
const RED_PROB = 0.42;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

function useRouletteAudio() {
  const webAudioOk = useRef(false);
  const ctxRef = useRef(null);
  const spinBufRef = useRef(null);
  const settleBufRef = useRef(null);
  const spinGainRef = useRef(null);
  const spinNodeRef = useRef(null);
  const htmlSpinRef = useRef(null);
  const htmlSettleRef = useRef(null);
  const htmlReady = useRef(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) throw new Error("WebAudio not supported");
        const ctx = new Ctx(); ctxRef.current = ctx;
        const [abSpin, abSettle] = await Promise.all([
          fetch(SPIN_AUDIO_URL, { mode: "cors" }).then((r) => r.arrayBuffer()),
          fetch(SETTLE_AUDIO_URL, { mode: "cors" }).then((r) => r.arrayBuffer()),
        ]);
        const [bufSpin, bufSettle] = await Promise.all([
          ctx.decodeAudioData(abSpin),
          ctx.decodeAudioData(abSettle),
        ]);
        if (!alive) return;
        spinBufRef.current = bufSpin; settleBufRef.current = bufSettle;
        const gain = ctx.createGain(); gain.gain.value = 1; gain.connect(ctx.destination);
        spinGainRef.current = gain; webAudioOk.current = true; setReady(true);
      } catch (e) {
        try {
          const spin = new Audio(SPIN_AUDIO_URL); spin.preload = "auto"; spin.loop = true;
          const settle = new Audio(SETTLE_AUDIO_URL); settle.preload = "auto"; settle.loop = false;
          await Promise.all([
            new Promise((res, rej) => { spin.addEventListener("canplaythrough", res, { once: true }); spin.addEventListener("error", rej, { once: true }); }),
            new Promise((res, rej) => { settle.addEventListener("canplaythrough", res, { once: true }); settle.addEventListener("error", rej, { once: true }); }),
          ]);
          if (!alive) return;
          htmlSpinRef.current = spin; htmlSettleRef.current = settle; htmlReady.current = true; setReady(true);
        } catch (ee) { setError(ee?.message || "Audio load failed"); setReady(false); }
      }
    })();
    return () => { alive = false; };
  }, []);

  const resumeIfNeeded = async () => {
    if (webAudioOk.current && ctxRef.current?.state === "suspended") {
      try { await ctxRef.current.resume(); } catch {}
    }
  };
  const startSpin = async () => {
    await resumeIfNeeded();
    if (webAudioOk.current) {
      const ctx = ctxRef.current; if (!spinBufRef.current || !spinGainRef.current) return;
      if (spinNodeRef.current) { try { spinNodeRef.current.stop(); } catch {} spinNodeRef.current.disconnect(); spinNodeRef.current = null; }
      const node = ctx.createBufferSource(); node.buffer = spinBufRef.current; node.loop = true; node.connect(spinGainRef.current); node.start();
      spinNodeRef.current = node; return;
    }
    if (htmlReady.current && htmlSpinRef.current) { try { htmlSpinRef.current.currentTime = 0; await htmlSpinRef.current.play(); } catch {} }
  };
  const stopSpin = (fadeMs = 350) => {
    if (webAudioOk.current) {
      const ctx = ctxRef.current, gain = spinGainRef.current, node = spinNodeRef.current; if (!ctx || !gain || !node) return;
      const now = ctx.currentTime, t = Math.max(0.05, fadeMs / 1000);
      try { gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(0.0001, now + t); node.stop(now + t + 0.05); } catch {}
      spinNodeRef.current = null; setTimeout(() => { try { gain.gain.setValueAtTime(1, ctx.currentTime); } catch {} }, (t + 0.06) * 1000);
      return;
    }
    const a = htmlSpinRef.current; if (!a) return;
    try {
      if (a.volume > 0.05) {
        const step = 0.05;
        const iv = setInterval(() => { a.volume = Math.max(0, a.volume - step); if (a.volume <= 0.05) { clearInterval(iv); a.pause(); a.volume = 1; } }, Math.max(16, fadeMs/(1/step)));
      } else { a.pause(); a.volume = 1; }
    } catch {}
  };
  const playSettle = async () => {
    await resumeIfNeeded();
    if (webAudioOk.current) {
      const ctx = ctxRef.current; if (!settleBufRef.current) return;
      const node = ctx.createBufferSource(); node.buffer = settleBufRef.current; node.connect(ctx.destination);
      try { node.start(); } catch {}
      return;
    }
    if (htmlReady.current && htmlSettleRef.current) { try { htmlSettleRef.current.currentTime = 0; void htmlSettleRef.current.play(); } catch {} }
  };

  return { startSpin, stopSpin, playSettle, ready, error };
}

export default function InfectionControlRoulette() {
  const canvasRef = useRef(null);
  const [spinning, setSpinning] = useState(false);
  const [uiScreen, setUiScreen] = useState("before");
  const uiRef = useRef(uiScreen);
  useEffect(() => { uiRef.current = uiScreen; }, [uiScreen]);

  const logoRef = useRef(null);
  const winRef  = useRef(null);
  const loseRef = useRef(null);
  useEffect(() => {
    const L = new Image(); L.src = LOGO_URL; logoRef.current = L;
    const W = new Image(); W.src = WIN_URL;  winRef.current = W;
    const X = new Image(); X.src = LOSE_URL; loseRef.current = X;
  }, []);

  const { startSpin, stopSpin, playSettle, ready, error } = useRouletteAudio();

  const animRef = useRef({
    start: 0, phase: "idle",
    tTrack: 2400, tDrop: 900, tSlow: 1600,
    wheelAngle: 0, ballAngle: 0, wheelVel: 1.0, ballVel: -18,
    ballR: 0, trackR: 0, numberBandOuter: 0, pocketR: 0,
    targetIndex: 0, targetIndexFinal: 0, targetWheelFinal: 0,
    outcomeColor: null, showSticker: false, glowUntil: null,
    slowStartAngle: 0, slowTurns: 1.0, slowTargetAngle: 0, baseTurns: 7,
    stickerScale: 1, stickerGrowAt: null, stickerGrowDur: 1000, stickerTargetScale: 1,
  });

  const [showSaveCTA, setShowSaveCTA] = useState(false);
  const saveShownRef = useRef(false);
  const stageRef = useRef(null);
  const [savePos, setSavePos] = useState({ left: 0, top: 0 });

  useEffect(() => {
    const calc = () => {
      const el = stageRef.current; if (!el) return;
      const w = el.clientWidth, h = el.clientHeight;
      const useBg = uiRef.current === "before" ? !!BEFORE_BG_URL : !!AFTER_BG_URL;
      const cx = useBg ? w * 0.33 : w / 2; const cy = h / 2; const R = Math.min(w, h) * 0.42;
      const top = Math.min(h - 20, cy + R * 0.98 + 16);
      setSavePos({ left: cx, top });
    };
    calc(); window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, [uiScreen]);

  const chooseTargetIndex = () => {
    const wantRed = Math.random() < RED_PROB;
    const colorWanted = wantRed ? "red" : "black";
    const candidates = [];
    for (let i = 0; i < TOTAL_POCKETS; i++) {
      const c = WHEEL[i].color; const asBlack = c === "black" || c === "green";
      if ((colorWanted === "red" && c === "red") || (colorWanted === "black" && asBlack)) candidates.push(i);
    }
    const idx = candidates[Math.floor(Math.random() * candidates.length)];
    return { index: idx, color: colorWanted };
  };

  const draw = (ctx) => {
    const A = animRef.current;
    const { width, height } = ctx.canvas;
    const useBg = uiRef.current === "before" ? !!BEFORE_BG_URL : !!AFTER_BG_URL;
    const cx = useBg ? width * 0.33 : width / 2; const cy = height / 2; const R = Math.min(width, height) * 0.42;
    ctx.clearRect(0, 0, width, height);

    // no themed title when using background
    if (!useBg) {
      const felt = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.6);
      felt.addColorStop(0, "#0e7a45"); felt.addColorStop(1, "#055332");
      ctx.fillStyle = felt; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#f4f6f9";
      ctx.font = `${Math.max(18, Math.floor(width * 0.022))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center"; ctx.fillText("Infection Control Roulette", width/2, Math.max(40, height*0.06));
      if (logoRef.current && logoRef.current.complete) {
        const L = Math.min(width, height) * 0.2;
        ctx.save(); ctx.globalAlpha = 0.95; ctx.drawImage(logoRef.current, Math.max(16, width*0.03), Math.max(16, height*0.03), L, L); ctx.restore();
      }
    }

    // geometry
    const woodOuter = R;
    const tanOuter = R * 0.975; const tanInner = R * 0.90;
    const brassOuter = R * 0.88; const brassInner = R * 0.78;
    const numberBandOuter = brassInner * 0.98; const numberBandInner = numberBandOuter * 0.86;
    const pocketOuter = numberBandInner * 1.0; const pocketInner = pocketOuter * 0.72;
    if (!animRef.current.trackR) {
      animRef.current.trackR = (tanOuter + tanInner) / 2;
      animRef.current.numberBandOuter = numberBandOuter;
      animRef.current.pocketR = (pocketOuter + pocketInner) / 2;
      animRef.current.ballR = animRef.current.trackR;
    }

    // wheel
    ctx.save(); ctx.translate(cx, cy);
    const woodGrad = ctx.createRadialGradient(0, 0, woodOuter*0.2, 0, 0, woodOuter);
    woodGrad.addColorStop(0, "#6b3a18"); woodGrad.addColorStop(0.6, "#4f2c13"); woodGrad.addColorStop(1, "#3b210d");
    ctx.beginPath(); ctx.arc(0,0,woodOuter,0,TAU); ctx.fillStyle = woodGrad; ctx.fill();
    const tanGrad = ctx.createLinearGradient(-tanOuter,0,tanOuter,0);
    tanGrad.addColorStop(0,"#e2c694"); tanGrad.addColorStop(0.5,"#f3dfba"); tanGrad.addColorStop(1,"#e2c694");
    ctx.beginPath(); ctx.arc(0,0,tanOuter,0,TAU); ctx.arc(0,0,tanInner,0,TAU,true); ctx.closePath(); ctx.fillStyle = tanGrad; ctx.fill();
    const bumpers = 16;
    for (let i=0;i<bumpers;i++){ const a=(i/bumpers)*TAU+Math.PI/2; const rx=Math.cos(a)*((tanOuter+tanInner)/2); const ry=Math.sin(a)*((tanOuter+tanInner)/2);
      ctx.save(); ctx.translate(rx,ry); ctx.rotate(a); const w=(tanOuter-tanInner)*0.55,h=w*0.6;
      const grad = ctx.createLinearGradient(-w/2,0,w/2,0); grad.addColorStop(0,"#cba35a"); grad.addColorStop(0.5,"#f2d48a"); grad.addColorStop(1,"#cba35a");
      ctx.fillStyle=grad; ctx.strokeStyle="#8c6b34"; ctx.lineWidth=1; ctx.beginPath(); ctx.rect(-w/2,-h/2,w,h); ctx.fill(); ctx.stroke(); ctx.restore(); }
    const brassGrad = ctx.createLinearGradient(-brassOuter,0,brassOuter,0);
    brassGrad.addColorStop(0,"#b48a3c"); brassGrad.addColorStop(0.5,"#f2d48a"); brassGrad.addColorStop(1,"#b48a3c");
    ctx.beginPath(); ctx.arc(0,0,brassOuter,0,TAU); ctx.arc(0,0,brassInner,0,TAU,true); ctx.closePath(); ctx.fillStyle = brassGrad; ctx.fill();

    // rotate pockets
    ctx.rotate(animRef.current.wheelAngle);
    const slice = TAU / TOTAL_POCKETS;
    for (let i=0;i<TOTAL_POCKETS;i++){ const start=i*slice,end=start+slice,mid=(start+end)/2;
      let bandColor="#1c7f36"; if (WHEEL[i].color==="red") bandColor="#b2131e"; else if (WHEEL[i].color==="black") bandColor="#0e0f14";
      ctx.beginPath(); ctx.arc(0,0,numberBandOuter,start,end); ctx.arc(0,0,numberBandInner,end,start,true); ctx.closePath(); ctx.fillStyle=bandColor; ctx.fill();
      ctx.strokeStyle="#e8d08a"; ctx.lineWidth=Math.max(1, numberBandOuter*0.005);
      ctx.beginPath(); ctx.moveTo(Math.cos(start)*numberBandInner, Math.sin(start)*numberBandInner); ctx.lineTo(Math.cos(start)*numberBandOuter, Math.sin(start)*numberBandOuter); ctx.stroke();
      ctx.save(); ctx.rotate(mid); ctx.translate((numberBandInner+numberBandOuter)/2,0); ctx.rotate(Math.PI/2);
      ctx.fillStyle="#f7f7f7"; const fontPx=Math.max(12, Math.floor(slice*numberBandOuter*0.55));
      ctx.font=`${fontPx}px Inter, system-ui, sans-serif`; ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillText(WHEEL[i].label,0,0); ctx.restore();
    }
    for (let i=0;i<TOTAL_POCKETS;i++){ const start=i*slice,end=start+slice;
      let cTop,cEdge; if (WHEEL[i].color==="red"){ cTop="#da1e28"; cEdge="#8a0f16"; } else if (WHEEL[i].color==="black"){ cTop="#111217"; cEdge="#2b2f36"; } else { cTop="#1c7f36"; cEdge="#0e4f21"; }
      const g=ctx.createRadialGradient(0,0,pocketInner,0,0,pocketOuter); g.addColorStop(0,cEdge); g.addColorStop(1,cTop);
      ctx.beginPath(); ctx.arc(0,0,pocketOuter,start,end); ctx.arc(0,0,pocketInner,end,start,true); ctx.closePath(); ctx.fillStyle=g; ctx.fill();
      ctx.strokeStyle="#e8d08a"; ctx.lineWidth=Math.max(1, pocketOuter*0.006);
      ctx.beginPath(); ctx.moveTo(Math.cos(start)*pocketOuter, Math.sin(start)*pocketOuter); ctx.lineTo(Math.cos(start)*pocketInner, Math.sin(start)*pocketInner); ctx.stroke();
    }
    const bowlOuter=pocketInner*0.98,bowlInner=bowlOuter*0.45;
    const bowlGrad=ctx.createRadialGradient(0,0,bowlInner,0,0,bowlOuter); bowlGrad.addColorStop(0,"#0a0c10"); bowlGrad.addColorStop(1,"#1b2430");
    ctx.beginPath(); ctx.arc(0,0,bowlOuter,0,TAU); ctx.fillStyle=bowlGrad; ctx.fill();
    const disc1=bowlInner*1.15,disc2=disc1*0.7,disc3=disc2*0.65,coneH=disc3*2.2;
    const brass=(r1)=>{ const g=ctx.createLinearGradient(-r1,0,r1,0); g.addColorStop(0,"#b48a3c"); g.addColorStop(0.5,"#f2d48a"); g.addColorStop(1,"#b48a3c"); return g; };
    ctx.beginPath(); ctx.arc(0,0,disc1,0,TAU); ctx.fillStyle=brass(disc1); ctx.fill();
    ctx.beginPath(); ctx.arc(0,0,disc2,0,TAU); ctx.fillStyle=brass(disc2); ctx.fill();
    ctx.beginPath(); ctx.arc(0,0,disc3,0,TAU); ctx.fillStyle=brass(disc3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0,-coneH); ctx.lineTo(disc3*0.45,0); ctx.lineTo(-disc3*0.45,0); ctx.closePath();
    const coneGrad=ctx.createLinearGradient(-disc3,-coneH,disc3,0); coneGrad.addColorStop(0,"#c79a49"); coneGrad.addColorStop(0.5,"#fff1be"); coneGrad.addColorStop(1,"#c79a49"); ctx.fillStyle=coneGrad; ctx.fill();
    ctx.restore();

    // pointer
    const pointerY = cy - brassOuter - 10;
    ctx.beginPath(); ctx.moveTo(cx, pointerY); ctx.lineTo(cx-10, pointerY+18); ctx.lineTo(cx+10, pointerY+18); ctx.closePath();
    ctx.fillStyle="#f3e6b3"; ctx.strokeStyle="#b48a3c"; ctx.lineWidth=2; ctx.fill(); ctx.stroke();

    // ball
    const bx = cx + Math.cos(animRef.current.ballAngle) * animRef.current.ballR;
    const by = cy + Math.sin(animRef.current.ballAngle) * animRef.current.ballR;
    const ballRadius = Math.max(4, Math.min(width, height) * 0.009 * 1.15);
    const ballGrad = ctx.createRadialGradient(bx - ballRadius/3, by - ballRadius/3, 1, bx, by, ballRadius);
    ballGrad.addColorStop(0, "#ffffff"); ballGrad.addColorStop(1, "#cfd5de");
    ctx.beginPath(); ctx.arc(bx, by, ballRadius, 0, TAU); ctx.fillStyle = ballGrad; ctx.fill();

    // glow
    if (animRef.current.glowUntil && performance.now() < animRef.current.glowUntil) {
      const idx = animRef.current.targetIndexFinal;
      const center = (idx + 0.5) * (TAU / TOTAL_POCKETS) + animRef.current.wheelAngle;
      const alpha = clamp((animRef.current.glowUntil - performance.now()) / 1000, 0, 1) * 0.8;
      const glowR = animRef.current.numberBandOuter * 0.98;
      const gx = cx + Math.cos(center) * glowR; const gy = cy + Math.sin(center) * glowR;
      ctx.save(); ctx.globalAlpha = alpha;
      const grad = ctx.createRadialGradient(gx, gy, glowR*0.05, gx, gy, glowR*0.25);
      grad.addColorStop(0, "rgba(255,248,224,1)"); grad.addColorStop(1, "rgba(255,248,224,0)");
      ctx.fillStyle = grad;
      const sliceGlow = TAU / TOTAL_POCKETS;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR*1.02, center - sliceGlow*0.45, center + sliceGlow*0.45);
      ctx.arc(cx, cy, glowR*0.82, center + sliceGlow*0.45, center - sliceGlow*0.45, true);
      ctx.closePath(); ctx.fill(); ctx.restore();
    }

    // sticker
    if (animRef.current.showSticker) {
      const img = animRef.current.outcomeColor === "red" ? loseRef.current : winRef.current;
      if (img && img.complete) {
        const baseSize = Math.min(width, height) * 0.35;
        const targetSize = woodOuter * 2 * 0.98;
        A.stickerTargetScale = Math.max(1, targetSize / baseSize);
        const scaled = baseSize * (A.stickerScale || 1);
        ctx.drawImage(img, cx - scaled / 2, cy - scaled / 2, scaled, scaled);
      }
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); let raf;
    const fit = () => { const dpr = window.devicePixelRatio || 1; const w = canvas.clientWidth*dpr, h = canvas.clientHeight*dpr; if (canvas.width !== w || canvas.height !== h){ canvas.width=w; canvas.height=h; } };
    const update = (now) => {
      const A = animRef.current;
      if (A.phase === "track" || A.phase === "drop" || A.phase === "slow") {
        const elapsed = now - A.start;
        const total = A.tTrack + A.tDrop + A.tSlow;
        const wEase = easeOutCubic(clamp(elapsed / total, 0, 1));
        A.wheelAngle += (A.wheelVel * (1 - wEase)) * (1/60);

        if (A.phase === "track") {
          const t = clamp(elapsed / A.tTrack, 0, 1);
          A.ballAngle += (A.ballVel * (1 - t * 0.25)) * (1/60);
          A.ballR = A.trackR;
          if (t >= 1) { A.phase = "drop"; A.start = now; }
        } else if (A.phase === "drop") {
          const t = clamp(elapsed / A.tDrop, 0, 1); const e = easeOutCubic(t);
          A.wheelAngle += (A.targetWheelFinal - A.wheelAngle) * 0.16;
          A.ballAngle += (A.ballVel * (1 - t)) * (1/60);
          A.ballR = A.trackR + (A.pocketR - A.trackR) * e;
          if (t >= 1) {
            A.phase = "slow"; A.start = now; A.slowStartAngle = A.ballAngle; A.slowTurns = 0.6 + Math.random() * 0.9;
            A.slowTargetAngle = A.slowStartAngle - TAU * A.slowTurns;
            const sliceLocal = TAU / TOTAL_POCKETS;
            const pocketCenterLocal = (A.targetIndexFinal + 0.5) * sliceLocal;
            const currentW = A.wheelAngle; const ballFinal = A.slowTargetAngle;
            const mod = (x) => ((x % TAU) + TAU) % TAU;
            const deltaForward = mod(ballFinal - (currentW + pocketCenterLocal));
            A.targetWheelFinal = currentW + deltaForward + TAU * A.baseTurns;
            playSettle();
          }
        } else if (A.phase === "slow") {
          const t = clamp(elapsed / A.tSlow, 0, 1); const e = easeOutCubic(t);
          A.ballAngle = A.slowStartAngle + (A.slowTargetAngle - A.slowStartAngle) * e;
          A.wheelAngle += (A.targetWheelFinal - A.wheelAngle) * 0.12;
          A.ballR = A.pocketR;
          if (t >= 1) {
            A.phase = "settled";
            A.wheelAngle = A.targetWheelFinal;
            A.ballAngle = A.wheelAngle + (A.targetIndexFinal + 0.5) * (TAU / TOTAL_POCKETS);
            A.ballR = A.pocketR;
            A.glowUntil = performance.now() + 1000;
            setTimeout(() => { animRef.current.showSticker = true; setUiScreen("after"); }, 500);
            A.stickerScale = 1; A.stickerGrowAt = performance.now() + 2000; A.stickerGrowDur = 1000;
          }
        }
      }
      if (A.stickerGrowAt) {
        const dt = now - A.stickerGrowAt;
        if (dt >= 0) {
          const e = easeOutCubic(clamp(dt / (A.stickerGrowDur || 1000), 0, 1));
          const target = Math.max(1, A.stickerTargetScale || 3);
          A.stickerScale = 1 + (target - 1) * e;
          if (e >= 1) { A.stickerGrowAt = null; if (!saveShownRef.current) { saveShownRef.current = true; setShowSaveCTA(true); } }
        }
      }
    };
    const loop = (ts) => { fit(); update(ts); draw(ctx); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const spin = async () => {
    if (spinning) return; if (!ready) { alert("Loading audio… please try again in a second."); return; }
    setUiScreen("before"); setShowSaveCTA(false); saveShownRef.current = false; setSpinning(true);
    const A = animRef.current; A.showSticker = false;
    const pick = chooseTargetIndex(); A.outcomeColor = pick.color; A.targetIndex = pick.index;
    const bounce = Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : 0; A.targetIndexFinal = (A.targetIndex + bounce + TOTAL_POCKETS) % TOTAL_POCKETS;
    const currentWheel = A.wheelAngle; A.baseTurns = 6 + Math.floor(Math.random() * 3);
    A.targetWheelFinal = currentWheel + TAU * (A.baseTurns + 2);
    A.phase = "track"; A.start = performance.now(); A.wheelVel = 1.0; A.ballVel = -18;
    await startSpin();
    setTimeout(() => stopSpin(), A.tTrack + A.tDrop - 200);
    setTimeout(() => setSpinning(false), A.tTrack + A.tDrop + A.tSlow + 700);
  };

  const playAgain = () => {
    const A = animRef.current; A.phase = "idle"; A.showSticker = false; A.glowUntil = null; setUiScreen("before");
    setShowSaveCTA(false); saveShownRef.current = false;
  };

  useEffect(() => {
    console.assert(TOTAL_POCKETS === 38, "Expected 38 pockets");
    console.assert(WHEEL.some((p) => p.color === "green"), "0/00 should be green");
  }, []);

  const bgUrl = uiScreen === "after" ? AFTER_BG_URL : BEFORE_BG_URL;

  return (
    <div
      className="w-screen h-screen text-white flex flex-col items-stretch"
      style={{
        backgroundImage: bgUrl ? `url(${bgUrl})` : undefined,
        backgroundSize: bgUrl ? "cover" : undefined,
        backgroundPosition: bgUrl ? "center" : undefined,
        backgroundRepeat: "no-repeat",
        backgroundColor: bgUrl ? undefined : "#0a0d14",
      }}
    >
      {/* global safeguard: transparent canvas */}
      <style>{`canvas{box-shadow:none!important;border:0!important;background:transparent!important;}`}</style>
      <div className={`flex-1 flex items-center ${bgUrl ? "justify-start pl-[min(6vw,60px)]" : "justify-center"}`}>
        <div className="w-[min(92vw,1000px)] h-[min(72vh,1000px)] relative" ref={stageRef}>
          <canvas ref={canvasRef} className="w-full h-full bg-transparent" />
          {uiScreen === "after" && showSaveCTA && (
            <div className="pointer-events-none absolute" style={{ left: `${savePos.left}px`, top: `${savePos.top}px`, transform: "translate(-50%, 0)" }}>
              <button
                onClick={() => window.open("https://www.gosimini.com", "_blank", "noopener")}
                className="pointer-events-auto px-10 py-5 rounded-full text-3xl font-extrabold shadow-xl"
                style={{ background: "#1aa06d" }}
              >
                Save on Simini
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="pointer-events-none">
        {uiScreen === "before" ? (
          <button
            onClick={spin}
            disabled={spinning || !ready}
            className="pointer-events-auto fixed right-8 bottom-8 px-10 py-5 rounded-full text-3xl font-extrabold shadow-xl disabled:opacity-60"
            style={{ background: "#1aa06d" }}
          >
            {spinning ? "Spinning…" : ready ? "SPIN" : "Loading…"}
          </button>
        ) : (
          <button
            onClick={playAgain}
            className="pointer-events-auto fixed right-8 bottom-8 px-10 py-5 rounded-full text-3xl font-extrabold shadow-xl"
            style={{ background: "#1aa06d" }}
          >
            Play Again
          </button>
        )}
      </div>

      {error ? (
        <div className="absolute left-4 bottom-4 text-red-300 text-sm bg-black/40 px-2 py-1 rounded">Audio error: {String(error)}</div>
      ) : null}
    </div>
  );
}
