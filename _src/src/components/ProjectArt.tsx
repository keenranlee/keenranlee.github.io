import { BrandMark } from '@/components/BrandMark';

export function ProjectArt({ type }: { type: string }) {
  if (type === 'pmss') {
    return (
      <div className="proj-art proj-art--pmss" aria-hidden="true">
        <div className="art-grid" />
        <div className="pmss-orbit pmss-orbit--one" />
        <div className="pmss-orbit pmss-orbit--two" />
        <div className="pmss-orbit pmss-orbit--three" />
        <div className="pmss-ball">
          <span className="pmss-ball__shine" />
        </div>
        <div className="pmss-trail" />
        <span className="pmss-formula serif">F = ma</span>
        <span className="pmss-coord mono">x 128.04 / y 42.70</span>
        <div className="pmss-hud mono">
          <span>v 3.48 m/s</span>
          <span>g 9.81</span>
          <span>● LIVE</span>
        </div>
        <span className="art-label mono">01 / PHYSICS LAB</span>
      </div>
    );
  }

  if (type === 'turing') {
    return (
      <div className="proj-art proj-art--turing" aria-hidden="true">
        <div className="turing-grid" />
        <div className="turing-trace turing-trace--a" />
        <div className="turing-trace turing-trace--b" />
        <div className="turing-trace turing-trace--c" />
        <div className="turing-node turing-node--1">AND</div>
        <div className="turing-node turing-node--2">OR</div>
        <div className="turing-node turing-node--3">XOR</div>
        <div className="turing-gate turing-gate--1" />
        <div className="turing-gate turing-gate--2" />
        <div className="turing-gate turing-gate--3" />
        <span className="turing-caption mono">CLOCK / 8Hz</span>
        <span className="art-label mono">02 / LOGIC</span>
      </div>
    );
  }

  return (
    <div className="proj-art proj-art--space" aria-hidden="true">
      <div className="space-glow space-glow--one" />
      <div className="space-glow space-glow--two" />
      <div className="space-window">
        <div className="space-window__bar">
          <span />
          <span />
          <span />
          <em className="mono">keenran.top</em>
        </div>
        <div className="space-window__body">
          <BrandMark className="space-window__mark" />
          <div className="space-window__lines">
            <span />
            <span />
            <span />
          </div>
          <div className="space-window__orb" />
        </div>
      </div>
      <span className="space-cursor mono">↖ you are here</span>
      <span className="art-label mono">03 / THIS SITE</span>
    </div>
  );
}
