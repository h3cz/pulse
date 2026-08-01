import { useEffect, useRef, useState, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { Helmet } from "react-helmet-async";
import { Brain, Moon, Pause, PictureInPicture2, Play, Upload } from "lucide-react";
import { toast } from "sonner";

import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAudioEngine } from "@/hooks/useAudioEngine";
import { PROGRAMS } from "@/lib/pulse/programs";
import { FOCUS_STATES, HZ_MAX, HZ_MIN, STATES, type StateKey } from "@/lib/pulse/states";
import { THEMES, type PulseTheme } from "@/lib/pulse/theme";

const GLYPH: Record<string, string> = { deep: "◆", light: "◇", calm: "○" };

/** Per-state desktop ambient art; states without a dedicated piece use the indigo fallback. */
const DEFAULT_ART = "ambient-indigo.jpg";
const AMBIENT_ART: Partial<Record<StateKey, string>> = {
  deep: "ambient-blue.jpg",
  light: "ambient-lavender.jpg",
  calm: "ambient-teal.jpg",
};
const ALL_ART = [...new Set([DEFAULT_ART, ...Object.values(AMBIENT_ART)])];
const TIMERS = [0, 25, 50] as const;

function fmt(ms: number): string {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function Pulse() {
  const eng = useAudioEngine();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [mode, setMode] = useState<"focus" | "sleep">("focus");
  const [lastFocus, setLastFocus] = useState<StateKey>("deep");
  const [advanced, setAdvanced] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const sleep = mode === "sleep";
  const pipSupported = typeof window !== "undefined" && "documentPictureInPicture" in window;

  const theme = THEMES[eng.current];
  const activeArt = AMBIENT_ART[eng.current] ?? DEFAULT_ART;

  // The focus chip highlight follows the effective frequency, so dragging the Advanced
  // frequency slider auto-selects the matching state button on top.
  const effHz = eng.manualHz ?? STATES[eng.current].hz;
  const nearestFocus = FOCUS_STATES.reduce(
    (best, k) => (Math.abs(STATES[k].hz - effHz) < Math.abs(STATES[best].hz - effHz) ? k : best),
    FOCUS_STATES[0],
  );

  // spacebar = play/pause (the hint promised it; now it's true). Skips form
  // controls and slider thumbs so keyboard interaction there stays native.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // e.repeat guard: a held key would otherwise machine-gun togglePlay
      // (graph churn + one beacon row per repeat)
      if (e.repeat || e.code !== "Space") return;
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (
        t &&
        (/INPUT|BUTTON|TEXTAREA|SELECT/.test(t.tagName) ||
          t.isContentEditable ||
          t.closest('[role="slider"], [role="radio"], [role="switch"]'))
      )
        return;
      e.preventDefault();
      eng.togglePlay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [eng]);

  // Make /pulse installable as a standalone desktop app — scope the manifest to this
  // route only so the rest of hecz.dev never offers an "install" prompt.
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "/pulse.webmanifest";
    document.head.appendChild(link);
    return () => link.remove();
  }, []);

  const chooseMode = (m: "focus" | "sleep") => {
    if (m === mode) return;
    setMode(m);
    if (m === "sleep") {
      if (eng.current !== "sleep") setLastFocus(eng.current);
      eng.setCurrent("sleep");
    } else {
      eng.setCurrent(lastFocus);
    }
  };

  const onPick = (f?: File | null) => {
    if (f) void eng.loadFile(f);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    onPick(e.dataTransfer.files?.[0]);
  };

  // Pop the controls into an always-on-top OS window that floats over other apps/tabs
  // (Document Picture-in-Picture). Audio keeps playing from this tab. Chrome/Edge/Brave.
  const openPip = async () => {
    const dpip = (window as unknown as { documentPictureInPicture?: { requestWindow: (o: { width: number; height: number }) => Promise<Window> } }).documentPictureInPicture;
    if (!dpip || pipWindow) return;
    let w: Window;
    try {
      w = await dpip.requestWindow({ width: 340, height: 140 });
    } catch {
      toast.error("Couldn't open the mini-player here — try Chrome, Edge, or Brave.");
      return;
    }
    w.document.title = "Pulse";
    const fonts = w.document.createElement("link");
    fonts.rel = "stylesheet";
    fonts.href =
      "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap";
    w.document.head.appendChild(fonts);
    const style = w.document.createElement("style");
    style.textContent =
      "*{box-sizing:border-box;margin:0}body{height:100vh;background:#0A0A12;color:#F2F2F2;font-family:'JetBrains Mono',monospace;display:flex;align-items:center;gap:14px;padding:0 16px;overflow:hidden}@keyframes mp-breathe{0%,100%{transform:scale(.9)}50%{transform:scale(1.06)}}button{font-family:inherit}";
    w.document.head.appendChild(style);
    w.addEventListener("pagehide", () => setPipWindow(null));
    setPipWindow(w);
  };

  const cssVars = {
    "--ac": theme.ac,
    "--ac-hi": theme.acHi,
    "--ac-deep": theme.acDeep,
    "--ac-core": theme.acCore,
    "--soft": theme.soft,
    "--line": theme.line,
    "--glow": theme.glow,
  } as React.CSSProperties;

  return (
    <>
      <Helmet>
        <title>pulse — flow that goes where you go | Hecz</title>
        <meta
          name="description"
          content="A focus & calm tool tuned for open-ear and bone-conduction headphones. Modulated ambient audio over a synth pad or your own music. Runs in the browser."
        />
        <link rel="canonical" href="https://hecz.dev/pulse" />
      </Helmet>

      <style>{`
        @keyframes pulse-breathe {0%,100%{transform:scale(.86);filter:saturate(.9)}50%{transform:scale(1.04);filter:saturate(1.15)}}
        @keyframes pulse-ring {0%,100%{transform:scale(.7);opacity:.5}50%{transform:scale(1.18);opacity:0}}
        @keyframes pulse-eq {0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}
        @keyframes pulse-drift {0%,100%{transform:translate(-50%,0) scale(1)}50%{transform:translate(-50%,-18px) scale(1.06)}}
        .pulse-orb{animation:pulse-breathe var(--breath,8s) ease-in-out infinite}
        .pulse-ring{animation:pulse-ring var(--breath,8s) ease-in-out infinite;border-color:var(--line)}
        .pulse-backdrop{animation:pulse-drift 14s ease-in-out infinite}
        .pulse-paused .pulse-orb{animation-play-state:paused;filter:saturate(.35) brightness(.65)}
        .pulse-paused .pulse-ring{animation-play-state:paused;opacity:.12}
        @media (prefers-reduced-motion: reduce){
          .pulse-orb,.pulse-ring,.pulse-eq-bar,.pulse-backdrop{animation:none!important}
          .pulse-playing .pulse-orb{filter:saturate(1.1);box-shadow:0 0 70px 10px var(--glow)}
        }
      `}</style>

      <div
        style={{ ...cssVars, backgroundColor: theme.bg }}
        className={`dark relative min-h-screen w-full overflow-hidden flex flex-col items-center text-[#F2F2F2] px-5 pt-8 pb-16 transition-colors duration-700 ${
          eng.playing ? "pulse-playing" : "pulse-paused"
        }`}
      >
        {/* generated ambient art — desktop only, crossfades per state, sits under the hue washes */}
        {ALL_ART.map((file) => (
          <img
            key={file}
            src={`${import.meta.env.BASE_URL}images/${file}`}
            alt=""
            aria-hidden
            className={`pointer-events-none absolute inset-0 hidden lg:block h-full w-full object-cover transition-opacity duration-700 ${
              file === activeArt ? "opacity-40" : "opacity-0"
            }`}
          />
        ))}
        {/* ambient backdrop washes, tinted by the active state hue */}
        <div
          aria-hidden
          className="pulse-backdrop pointer-events-none absolute left-1/2 top-[-220px] h-[560px] w-[860px] rounded-full blur-[120px] transition-opacity duration-700"
          style={{ background: `radial-gradient(closest-side, ${theme.glow}, transparent)`, opacity: eng.playing ? 0.55 : 0.3 }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-[-260px] right-[-160px] h-[520px] w-[520px] rounded-full blur-[140px] opacity-20"
          style={{ background: `radial-gradient(closest-side, ${theme.acDeep}, transparent)` }}
        />

        <div className="relative w-full max-w-[560px] lg:max-w-[1120px] flex flex-col">
          {/* top bar */}
          <div className="w-full flex items-center justify-between mb-10 lg:mb-14">
            <a
              href="https://hecz.dev"
              className="font-mono text-[11px] tracking-[0.08em] text-[#9a93a6]/70 transition-colors hover:text-[#F2F2F2]"
            >
              ← hecz.dev
            </a>
            <span className="font-mono text-[10px] tracking-[0.3em] text-[#9a93a6]/50 uppercase">
              open-ear audio engine
            </span>
          </div>

          <div className="flex flex-col items-center lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:items-center">
          <div className="flex flex-col items-center lg:items-start w-full">
          {/* hero */}
          <header className="text-center lg:text-left mb-10 lg:mb-8">
            <h1 className="font-mono font-bold tracking-[0.5em] text-[15px] text-[var(--ac)] pl-[0.5em] lg:pl-0 transition-colors duration-700">
              PULSE
            </h1>
            <p className="font-display font-semibold uppercase text-[clamp(34px,7vw,58px)] leading-[0.95] tracking-wide text-[#F2F2F2] mt-3">
              flow that goes where you go
            </p>
            <p className="font-mono text-[11px] tracking-[0.06em] text-[#9a93a6] mt-4 max-w-[380px] mx-auto lg:mx-0 leading-relaxed">
              modulated ambient audio, tuned for open-ear &amp; bone-conduction headphones
            </p>
          </header>

          {/* centerpiece: breathing orb with the play control inside */}
          <div
            className="relative grid place-items-center mb-4 size-[264px] lg:size-[320px] lg:self-center"
            style={{ ["--breath" as string]: `${STATES[eng.current].breath}s` }}
          >
            <div className="pulse-ring absolute inset-0 rounded-full border" />
            <div
              className="pulse-ring absolute inset-0 rounded-full border"
              style={{ animationDelay: "-2.6s" }}
            />
            <div
              className="pulse-ring absolute inset-0 rounded-full border"
              style={{ animationDelay: "-5.2s" }}
            />
            <div
              className="pulse-orb rounded-full transition-shadow duration-700 size-[188px] lg:size-[232px]"
              style={{
                background: `radial-gradient(circle at 38% 32%, ${theme.acHi}, ${theme.acDeep} 42%, ${theme.acCore} 100%)`,
                boxShadow: `0 0 64px 6px ${theme.glow}, inset 0 0 44px rgba(0,0,0,.35)`,
              }}
            />
            <button
              onClick={eng.togglePlay}
              aria-label={eng.playing ? "Pause" : "Play"}
              aria-pressed={eng.playing}
              className="absolute grid h-[76px] w-[76px] place-items-center rounded-full text-[#0A0A12] transition-transform hover:scale-105 active:scale-95"
              style={{
                background: `linear-gradient(145deg, ${theme.acHi}, ${theme.acDeep})`,
                boxShadow: `0 12px 34px -8px ${theme.glow}`,
              }}
            >
              {eng.playing ? (
                <Pause size={26} fill="currentColor" />
              ) : (
                <Play size={26} fill="currentColor" className="translate-x-[2px]" />
              )}
            </button>
          </div>

          {/* live readout */}
          <div
            className="font-mono text-[11px] tracking-[0.22em] uppercase text-center lg:text-left w-full text-[var(--ac)] mb-10 transition-colors duration-700"
            aria-live="polite"
          >
            {STATES[eng.current].label} · {eng.manualHz ?? STATES[eng.current].hz} Hz ·{" "}
            {STATES[eng.current].band}
            {eng.playing ? " · playing" : ""}
          </div>

          {/* mode: focus vs sleep */}
          <div className="flex gap-2 w-full mb-4">
            <ModeBtn active={!sleep} onClick={() => chooseMode("focus")}>
              <Brain size={14} /> Focus
            </ModeBtn>
            <ModeBtn active={sleep} onClick={() => chooseMode("sleep")}>
              <Moon size={14} /> Sleep
            </ModeBtn>
          </div>

          {/* state picker (focus) or sleep readout */}
          {sleep ? (
            <div
              className="w-full mb-6 rounded-2xl border py-5 text-center transition-colors duration-700"
              style={{ borderColor: theme.line, background: theme.soft }}
            >
              <div className="font-display text-[16px] font-medium">Sleep</div>
              <div className="font-mono text-[11px] text-[#9a93a6] mt-1">
                {eng.manualHz ?? STATES.sleep.hz} Hz · delta · wind down
              </div>
            </div>
          ) : (
            <ToggleGroup
              type="single"
              value={nearestFocus}
              onValueChange={(v) => v && eng.setCurrent(v as StateKey)}
              className="grid grid-cols-3 gap-2.5 w-full mb-6"
            >
              {FOCUS_STATES.map((key) => (
                <ToggleGroupItem
                  key={key}
                  value={key}
                  className="h-auto flex-col gap-1 rounded-2xl border bg-white/[0.03] py-4 px-2.5 transition-colors duration-500 hover:bg-white/[0.06] data-[state=on]:border-[var(--ac)] data-[state=on]:bg-[var(--soft)]"
                  style={{ borderColor: key === nearestFocus ? undefined : "rgba(255,255,255,0.08)" }}
                >
                  <span className="text-[22px] leading-none">{GLYPH[key]}</span>
                  <span className="font-display text-[15px] font-medium">{STATES[key].label}</span>
                  <span className="font-mono text-[10px] text-[#9a93a6]">
                    {STATES[key].hz} Hz · {STATES[key].band}
                  </span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
          </div>

          <div className="flex flex-col items-center w-full">
          {/* controls */}
          <div
            className="w-full rounded-[22px] border bg-white/[0.03] backdrop-blur-sm p-5 flex flex-col gap-5 transition-colors duration-700"
            style={{ borderColor: "rgba(255,255,255,0.08)" }}
          >
            {/* bone */}
            <div className="flex items-center justify-between gap-3.5 rounded-[14px] border border-[#7e9477]/25 bg-[#7e9477]/[0.08] p-3.5">
              <div className="flex flex-col gap-1">
                <div className="font-display font-semibold text-[15px] flex items-center gap-2">
                  🦴 Bone Conduction Mode
                </div>
                <div className="font-mono text-[12px] leading-relaxed text-[#9a93a6] max-w-[280px]">
                  {eng.boneOn
                    ? "ON · bass trimmed, mids boosted for open-ear"
                    : "OFF · full-range, made for over/in-ear"}
                </div>
              </div>
              <Switch checked={eng.boneOn} onCheckedChange={eng.setBone} aria-label="Bone conduction mode" />
            </div>

            {/* binaural — sealed headphones only, mutually exclusive with bone */}
            <div className="flex items-center justify-between gap-3.5 rounded-[14px] border border-white/10 bg-white/[0.04] p-3.5">
              <div className="flex flex-col gap-1">
                <div className="font-display font-semibold text-[15px] flex items-center gap-2">
                  🎧 Binaural Mode
                </div>
                <div className="font-mono text-[12px] leading-relaxed text-[#9a93a6] max-w-[280px]">
                  {eng.binauralOn
                    ? "ON · L/R carrier split at the target Hz — sealed in/over-ear"
                    : "OFF · AM pulse, works on any headphones"}
                </div>
              </div>
              <Switch checked={eng.binauralOn} onCheckedChange={eng.setBinaural} aria-label="Binaural mode" />
            </div>

            {/* source */}
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a93a6] mb-2.5">
                Sound Source
              </div>
              <div className="flex gap-2">
                <SourceBtn active={eng.source === "synth"} onClick={eng.chooseSynth}>
                  ◈ Synth pad
                </SourceBtn>
                <SourceBtn
                  active={eng.source === "track"}
                  onClick={() => (eng.trackStatus === "loaded" ? undefined : fileRef.current?.click())}
                >
                  ♪ Your track
                </SourceBtn>
              </div>

              {eng.source === "track" && (
                <div className="mt-2.5">
                  {eng.trackStatus === "decoding" ? (
                    <div
                      className="h-[52px] rounded-[14px] animate-pulse grid place-items-center font-mono text-[12px] text-[#9a93a6]"
                      style={{ background: theme.soft }}
                    >
                      decoding {eng.trackName}…
                    </div>
                  ) : eng.trackStatus === "loaded" ? (
                    <div
                      className="flex items-center gap-3 rounded-[14px] border bg-white/[0.03] px-4 py-3 transition-colors duration-500"
                      style={{ borderColor: theme.line }}
                    >
                      <div className="flex items-end gap-[3px] h-5">
                        {[0, 1, 2, 3].map((i) => (
                          <span
                            key={i}
                            className="pulse-eq-bar w-[3px] rounded-full origin-bottom transition-colors duration-700"
                            style={{
                              height: "100%",
                              backgroundColor: theme.acHi,
                              animation: eng.playing
                                ? `pulse-eq ${0.6 + i * 0.18}s ease-in-out infinite`
                                : "none",
                              opacity: eng.playing ? 1 : 0.4,
                            }}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-[12px] truncate text-[#F2F2F2]/85">{eng.trackName}</span>
                      <button
                        onClick={() => fileRef.current?.click()}
                        className="ml-auto font-mono text-[11px] text-[#9a93a6] hover:text-[#F2F2F2]"
                      >
                        change
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => fileRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={onDrop}
                      className={`w-full rounded-[14px] border border-dashed px-4 py-5 grid place-items-center gap-1.5 transition-colors ${
                        dragOver ? "bg-[var(--soft)]" : ""
                      }`}
                      style={{ borderColor: dragOver ? theme.ac : "rgba(255,255,255,0.16)" }}
                    >
                      <Upload size={18} className="text-[#9a93a6]" />
                      <span className="font-mono text-[12px] text-[#9a93a6]">
                        drop a track or click to choose
                      </span>
                    </button>
                  )}
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="audio/*"
                hidden
                onChange={(e) => onPick(e.target.files?.[0])}
              />
            </div>

            {/* neural effect */}
            <CtlSlider
              label="Neural Effect"
              value={eng.depth}
              onChange={eng.setDepth}
              min={10}
              max={100}
            />
            {/* volume */}
            <CtlSlider label="Volume" value={eng.vol} onChange={eng.setVol} min={0} max={100} />

            {/* session */}
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a93a6] mb-2.5">
                Session
              </div>
              <div className="flex gap-2">
                {TIMERS.map((m) => (
                  <button
                    key={m}
                    onClick={() => eng.setTimer(m)}
                    className={`flex-1 rounded-xl border px-3 py-2.5 font-mono text-[12px] transition-colors duration-500 ${
                      eng.timer === m
                        ? "border-[var(--ac)] text-[var(--ac)] bg-[var(--soft)]"
                        : "border-white/10 text-[#9a93a6] hover:text-[#F2F2F2]"
                    }`}
                  >
                    {m === 0 ? "∞ Open" : `${m} min`}
                  </button>
                ))}
              </div>

              {/* arcs: sessions with a beginning, middle, and end */}
              <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a93a6] mt-4 mb-2.5">
                Arcs
              </div>
              <div className="flex gap-2">
                {PROGRAMS.map((p) => (
                  <button
                    key={p.key}
                    onClick={() => eng.setProgramByKey(eng.program?.key === p.key ? null : p.key)}
                    title={p.desc}
                    aria-pressed={eng.program?.key === p.key}
                    className={`flex-1 rounded-xl border px-2 py-2.5 font-mono text-[11px] transition-colors duration-500 ${
                      eng.program?.key === p.key
                        ? "border-[var(--ac)] text-[var(--ac)] bg-[var(--soft)]"
                        : "border-white/10 text-[#9a93a6] hover:text-[#F2F2F2]"
                    }`}
                  >
                    {p.label} · {p.minutes}m
                  </button>
                ))}
              </div>

              <div className="text-center font-mono text-[13px] text-[#9a93a6] mt-2.5 min-h-4 tracking-[0.1em]" aria-live="polite">
                {eng.sessionDone
                  ? "session complete · nice work"
                  : eng.remaining != null
                    ? `${eng.program ? `${eng.program.label} · ` : ""}${fmt(eng.remaining)} remaining`
                    : ""}
              </div>
            </div>

            {/* advanced: manual Hz */}
            <div className="border-t border-white/10 pt-3">
              <button
                onClick={() => setAdvanced((a) => !a)}
                className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a93a6] hover:text-[#F2F2F2]"
                aria-expanded={advanced}
              >
                {advanced ? "▾" : "▸"} advanced
              </button>
              {advanced && (
                <div className="mt-3">
                  <div className="flex justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a93a6] mb-2.5">
                    <span>Frequency</span>
                    <span className="text-[var(--ac)] transition-colors duration-700">
                      {(eng.manualHz ?? STATES[eng.current].hz).toFixed(1)} Hz
                      {eng.manualHz == null ? " · auto" : ""}
                    </span>
                  </div>
                  <Slider
                    value={[eng.manualHz ?? STATES[eng.current].hz]}
                    onValueChange={(v) => eng.setManualHz(v[0])}
                    min={HZ_MIN}
                    max={HZ_MAX}
                    step={0.5}
                    aria-label="Manual frequency in Hz"
                    className="py-2"
                  />
                  {eng.manualHz != null && (
                    <button
                      onClick={() => eng.setManualHz(null)}
                      className="mt-2 font-mono text-[11px] text-[#9a93a6] hover:text-[#F2F2F2]"
                    >
                      reset to {STATES[eng.current].label} default
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {pipSupported && (
            <button
              onClick={() => (pipWindow ? pipWindow.close() : void openPip())}
              className="mt-5 flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a93a6] transition-colors hover:text-[#F2F2F2] hover:border-[var(--line)]"
            >
              <PictureInPicture2 size={13} />
              {pipWindow ? "close mini-player" : "pop out mini-player"}
            </button>
          )}

          <div className="text-center font-mono text-[10px] tracking-[0.12em] text-[#9a93a6]/60 mt-4">
            space to play · settings save automatically
          </div>
          </div>
          </div>

          <footer className="mt-12 lg:mt-16 text-center lg:text-left text-[12px] leading-relaxed text-[#9a93a6] max-w-[420px] self-center lg:self-start">
            A focus &amp; calm <b className="text-[#7e9477] font-semibold">tool</b> — not a medical
            device. Put on your headphones, flip Bone Conduction Mode on, and hear how the engine
            re-tunes itself for an open-ear fit.
          </footer>
        </div>
      </div>

      {pipWindow &&
        createPortal(
          <MiniPlayer
            playing={eng.playing}
            onToggle={eng.togglePlay}
            label={sleep ? "Sleep · delta" : STATES[eng.current].label}
            theme={theme}
          />,
          pipWindow.document.body,
        )}
    </>
  );
}

function SourceBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex-1 rounded-xl border px-3 py-2.5 font-mono text-[12px] transition-colors duration-500 ${
        active
          ? "border-[var(--ac)] text-[var(--ac)] bg-[var(--soft)]"
          : "border-white/10 text-[#9a93a6] hover:text-[#F2F2F2]"
      }`}
    >
      {children}
    </button>
  );
}

function ModeBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex-1 flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 font-mono text-[12px] uppercase tracking-[0.08em] transition-colors duration-500 ${
        active
          ? "border-[var(--ac)] text-[var(--ac)] bg-[var(--soft)]"
          : "border-white/10 text-[#9a93a6] hover:text-[#F2F2F2]"
      }`}
    >
      {children}
    </button>
  );
}

function CtlSlider({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
}) {
  return (
    <div>
      <div className="flex justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[#9a93a6] mb-2.5">
        <span>{label}</span>
        <span className="text-[var(--ac)] transition-colors duration-700">{value}%</span>
      </div>
      <Slider
        value={[value]}
        onValueChange={(v) => onChange(v[0])}
        min={min}
        max={max}
        step={1}
        aria-label={label}
        className="py-2"
      />
    </div>
  );
}

/** Compact controls rendered (via portal) inside the Document-PiP floating window. */
function MiniPlayer({
  playing,
  onToggle,
  label,
  theme,
}: {
  playing: boolean;
  onToggle: () => void;
  label: string;
  theme: PulseTheme;
}) {
  return (
    <>
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: "50%",
          flex: "none",
          background: `radial-gradient(circle at 38% 32%, ${theme.acHi}, ${theme.acDeep} 60%, ${theme.acCore})`,
          boxShadow: `0 0 22px ${theme.glow}`,
          animation: playing ? "mp-breathe 6s ease-in-out infinite" : "none",
          filter: playing ? "none" : "saturate(.4) brightness(.7)",
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 11, letterSpacing: ".2em", color: theme.ac }}>PULSE</span>
        <span
          style={{
            fontSize: 12,
            color: "#9a93a6",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {label}
        </span>
      </div>
      <button
        onClick={onToggle}
        aria-label={playing ? "Pause" : "Play"}
        style={{
          flex: "none",
          width: 44,
          height: 44,
          borderRadius: "50%",
          border: "none",
          cursor: "pointer",
          color: "#0A0A12",
          background: `linear-gradient(145deg, ${theme.acHi}, ${theme.acDeep})`,
          fontSize: 15,
          display: "grid",
          placeItems: "center",
        }}
      >
        {playing ? "❚❚" : "▶"}
      </button>
    </>
  );
}
