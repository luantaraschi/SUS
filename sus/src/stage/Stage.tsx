import { Particles } from "./Particles";
import { ShakeRoot } from "./ShakeRoot";

/**
 * The set. Mounted once in the root layout and never unmounted: screens come
 * and go in front of it while light, curtain and camera change.
 */
export function Stage({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden className="z-stage pointer-events-none fixed inset-0 overflow-hidden bg-ink">
        <div className="stage-set absolute inset-0">
          <picture>
            <source media="(max-aspect-ratio: 4/5)" srcSet="/art/stage/palco-retrato.webp" />
            <img
              src="/art/stage/palco-paisagem.webp"
              alt=""
              fetchPriority="high"
              className="h-full w-full object-cover"
            />
          </picture>
        </div>
        <div className="stage-light stage-light-warm" />
        <div className="stage-light stage-light-suspense" />
        <div className="stage-light stage-light-sus" />
        <div className="stage-light stage-light-party" />
      </div>

      <ShakeRoot>{children}</ShakeRoot>

      <div aria-hidden className="stage-blackout z-blackout fixed inset-0" />
      <div aria-hidden className="z-curtain pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="curtain-panel curtain-left"
          style={{ backgroundImage: "url(/art/stage/cortina-esquerda.webp)" }}
        />
        <div
          className="curtain-panel curtain-right"
          style={{ backgroundImage: "url(/art/stage/cortina-direita.webp)" }}
        />
      </div>
      <Particles />
    </>
  );
}
