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

  if (type === 'starxss') {
    return (
      <div className="proj-art proj-art--starxss" aria-hidden="true">
        <div className="xss-scanlines" />
        <div className="xss-glow" />
        <div className="xss-window">
          <div className="xss-window__bar">
            <span />
            <span />
            <span />
            <em className="mono">browser / target</em>
          </div>
          <div className="xss-code mono">
            <span className="xss-comment">&lt;!-- input --&gt;</span>
            <span className="xss-tag">&lt;script&gt;</span>
            <span className="xss-string">alert('hello')</span>
            <span className="xss-tag">&lt;/script&gt;</span>
          </div>
          <div className="xss-alert mono">⚠ PAYLOAD EXECUTED</div>
        </div>
        <span className="xss-mark mono">XSS / 101</span>
        <span className="art-label mono">03 / SECURITY</span>
      </div>
    );
  }

  if (type === 'oi') {
    return (
      <div className="proj-art proj-art--oi" aria-hidden="true">
        <div className="oi-grid" />
        <span className="oi-bracket oi-bracket--left">&#123;</span>
        <span className="oi-bracket oi-bracket--right">&#125;</span>
        <div className="oi-code mono">
          <span>
            <em>while</em> (curious) &#123;
          </span>
          <span className="oi-code__indent">solve(problem);</span>
          <span className="oi-code__indent">learn(more);</span>
          <span>&#125;</span>
        </div>
        <div className="oi-binary mono">01001111 01001001</div>
        <span className="oi-badge mono">AC / 100</span>
        <span className="art-label mono">04 / ALGORITHMS</span>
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
          <span className="space-window__mark">K.</span>
          <div className="space-window__lines">
            <span />
            <span />
            <span />
          </div>
          <div className="space-window__orb" />
        </div>
      </div>
      <span className="space-cursor mono">↖ you are here</span>
      <span className="art-label mono">05 / THIS SITE</span>
    </div>
  );
}
