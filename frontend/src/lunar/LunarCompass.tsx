// Original LUNAR viewport bearings; generated SVG indicators, no borrowed artwork.
import { useFrame } from "@react-three/fiber";
import type { Vec3 } from "../lib/geo";
import { skyLabel } from "../scene/skyProjection";

export function LunarCompass({ sun, earth }: { sun: Vec3; earth: Vec3 }) {
  useFrame(({ camera, size }) => {
    const solar = skyLabel(sun, camera, size.width, size.height);
    const terrestrial = skyLabel(earth, camera, size.width, size.height);
    if (solar && terrestrial &&
        Math.abs(solar.left - terrestrial.left) < 70 &&
        Math.abs(solar.top - terrestrial.top) < 20) {
      terrestrial.top += terrestrial.top <= solar.top ? -20 : 20;
    }
    for (const [name, point] of [["sun", solar], ["earth", terrestrial]] as const) {
      const el = document.getElementById("lunar-bearing-" + name);
      if (!el) continue;
      el.dataset.show = String(!!point);
      if (!point) continue;
      el.style.flexDirection = point.arrowRight ? "row-reverse" : "row";
      el.style.left = point.left + "px";
      el.style.top = point.top + "px";
      el.style.setProperty("--bearing", point.angle + "rad");
    }
  });
  return null;
}
