/* Exercise animations for 90 Day Transform.
 * Draws a shaded, jointed figure with gym equipment in SVG and animates each
 * exercise with simple forward kinematics. No images, no network.
 *
 * Usage: ExerciseAnim.mount(containerElement, "curl")
 * Keys: chestPress, latPulldown, chestRow, shoulderPress, curl, pushdown,
 *       cableRow, lateralRaise, walk, mobility, rest
 */
(function () {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const DEG = Math.PI / 180;
  const GROUND = 150;      // floor line (y)
  const FOOT_Y = 146;      // ankle height when standing on the floor

  // Body proportions (px in a 260 x 160 viewBox)
  const B = { L: 40, NECK: 4, HEAD: 8.5, U: 24, F: 21, T: 31, S: 31 };

  const C = {
    skin: "#e3b18c", skinFar: "#bf8a65",
    shirt: "#4cbf95", shirtFar: "#36997a",
    shorts: "#2a3a48", shortsFar: "#1c2731",
    shoe: "#eef2f4", shoeFar: "#aab6bd",
    hair: "#2b221d",
    frame: "#7d8b96", frameDark: "#5f6c76", metal: "#b4bfc7",
    pad: "#2e353b", padEdge: "#4d5760", cable: "#59656e",
    plate: "#3a434a", plateEdge: "#78858f", floor: "#b9c3ca"
  };

  let uid = 0;

  /* ---------- helpers ---------- */

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  // A limb segment: starts at (0,0), points down +y, rounded ends, tapered.
  function capsule(len, w0, w1) {
    const a = w0 / 2, b = w1 / 2;
    return `M${-a} 0L${-b} ${len}A${b} ${b} 0 0 0 ${b} ${len}L${a} 0A${a} ${a} 0 0 0 ${-a} 0Z`;
  }

  // Waistband / shorts top: a band that starts just below the hip and runs len along the body.
  function band(len, w) {
    const a = w / 2, r = 3;
    return `M${-a} -5L${-a} ${len - r}Q${-a} ${len} ${-a + r} ${len}L${a - r} ${len}Q${a} ${len} ${a} ${len - r}L${a} -5Z`;
  }

  // Front torso, pointing up from the hips: narrower at the waist, rounded shoulders.
  function torsoFront(len) {
    const h = 12.5, s = 15.5, top = -len;
    return `M${-h} 2L${-s} ${top + 7}Q${-s} ${top} ${-s + 7} ${top}L${s - 7} ${top}Q${s} ${top} ${s} ${top + 7}L${h} 2Q0 5 ${-h} 2Z`;
  }

  // End point of a segment of length len, rotated by phi degrees (0 = straight down).
  function step(p, len, phi) {
    return [p[0] - len * Math.sin(phi * DEG), p[1] + len * Math.cos(phi * DEG)];
  }

  function setT(node, t) {
    if (node.nodes) node.nodes.forEach((n) => n.setAttribute("transform", t));
    else node.setAttribute("transform", t);
  }

  function place(node, p, phi) {
    setT(node, `translate(${p[0].toFixed(2)} ${p[1].toFixed(2)}) rotate(${phi.toFixed(2)})`);
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = f < 0 ? 0 : 255, p = Math.abs(f);
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  // Shading across the width of a limb, so it reads as rounded.
  function gradient(defs, id, color) {
    const g = el("linearGradient", { id, x1: "0", y1: "0", x2: "1", y2: "0" }, defs);
    el("stop", { offset: "0", "stop-color": shade(color, -0.28) }, g);
    el("stop", { offset: "0.38", "stop-color": shade(color, 0.14) }, g);
    el("stop", { offset: "1", "stop-color": shade(color, -0.32) }, g);
  }

  const mix = (a, b, s) => a + (b - a) * s;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // 0 -> 1 -> 0 over one cycle, with short holds at each end.
  function cycle(t) {
    const tri = t < 0.5 ? t * 2 : 2 - t * 2;
    const x = clamp((tri - 0.08) / 0.84, 0, 1);
    return x * x * (3 - 2 * x);
  }

  /* ---------- muscular figure ----------
   * Each body segment has a muscular silhouette plus muscle shapes, in local
   * coordinates (the segment points down +y from its joint; +x is the front of the
   * body when the limb hangs). A dark outline layer is drawn behind all segments of
   * a side so limbs merge into one smooth body without seams at the joints.
   * Muscles listed in the exercise's "targets" are highlighted in green. */

  const TONE = {
    near: { body: "#474d53", hl: "#8c959d", dk: "#25292d" },
    far: { body: "#7a838b", hl: "#a9b1b8", dk: "#535b62" },
    hot: { body: "#3fb04e", hl: "#93ef94", dk: "#1f6e2a" },
    hotFar: { body: "#6cc777", hl: "#aef2b2", dk: "#3f8f4a" },
    edge: "#16191c", edgeFar: "#4a5258"
  };

  function volume(defs, id, t) {
    // Radial shading: light from the upper front, so every muscle reads as rounded.
    const g = el("radialGradient", { id, cx: "0.62", cy: "0.3", r: "0.85", fx: "0.6", fy: "0.25" }, defs);
    el("stop", { offset: "0", "stop-color": t.hl }, g);
    el("stop", { offset: "0.55", "stop-color": t.body }, g);
    el("stop", { offset: "1", "stop-color": t.dk }, g);
  }

  function figureDefs(defs, id) {
    volume(defs, `${id}-bN`, TONE.near); volume(defs, `${id}-bF`, TONE.far);
    volume(defs, `${id}-mN`, { body: "#545b62", hl: "#9aa3ab", dk: "#2c3135" });
    volume(defs, `${id}-mF`, { body: "#858e96", hl: "#b7bec4", dk: "#5e666d" });
    volume(defs, `${id}-hN`, TONE.hot); volume(defs, `${id}-hF`, TONE.hotFar);
  }

  // Returns a segment that can be positioned with place(): an outline copy in the
  // side's outline layer, and the shaded body + muscles in its content layer.
  function segmentMaker(id, targets, layers, bulk) {
    // bulk widens every segment sideways (across the limb) for a heavier, more muscular build.
    return function (near, base, muscles, lines, own) {
      const sc = `scale(${own || bulk || 1} 1)`;
      const L = near ? layers.near : layers.far;
      const og = el("g", {}, L.outline);
      el("path", { d: base, fill: near ? TONE.edge : TONE.edgeFar, stroke: near ? TONE.edge : TONE.edgeFar, "stroke-width": 1.8, "stroke-linejoin": "round", transform: sc }, og);
      const o = og;
      const g0 = el("g", {}, L.content);
      const g = el("g", { transform: sc }, g0);
      el("path", { d: base, fill: `url(#${id}-${near ? "bN" : "bF"})`, stroke: "rgba(0,0,0,0.35)", "stroke-width": 0.5 }, g);
      (muscles || []).forEach(([name, d]) => {
        const hot = targets.indexOf(name) >= 0;
        el("path", {
          d, fill: `url(#${id}-${hot ? (near ? "hN" : "hF") : (near ? "mN" : "mF")})`,
          stroke: "rgba(0,0,0,0.45)", "stroke-width": 0.45, "stroke-linejoin": "round"
        }, g);
      });
      if (lines) el("path", { d: lines, fill: "none", stroke: near ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0.35)", "stroke-width": 0.45, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
      return { nodes: [o, g0] };
    };
  }

  /* Side view shapes */
  const SV = {
    upperArm: "M-4.8 -1C-6.4 4 -6.4 11 -4.6 17C-3.8 20.5 -3.4 23 -3.1 25L3.1 25C3.5 22 5.8 17.5 5.6 12.5C5.4 7 4.6 2 3.6 -1Q0 -3.5 -4.8 -1Z",
    upperArmM: [
      ["triceps", "M-1.2 6C-4.8 6.5 -6.6 11 -5.6 16.5C-4.8 20.5 -3.6 22.5 -2.2 23C-1.2 18 -0.6 11 -1.2 6Z"],
      ["biceps", "M1.2 9C4.6 9.5 6 14 5.2 18C4.6 21 3 23 1.6 23.5C0.6 19 0.4 13 1.2 9Z"],
      ["delts", "M-5.4 -2C-6.8 3 -5.2 9 -2.2 12.2C0.6 10 4.4 6 5 0.5C4.6 -4.6 -3.6 -5.6 -5.4 -2Z"]
    ],
    forearm: "M-3.4 -1C-5 3 -5 8 -3.6 13C-3 16 -2.6 19 -2.4 21.5L2.4 21.5C2.6 18 3.4 13 4.2 8C4.8 4 4.2 1 3.2 -1Q0 -2.6 -3.4 -1Z",
    forearmM: [["forearm", "M-3.6 0C-4.8 4.5 -4 9 -2 12.5C0.5 10 3.6 7 3.8 2.5C2 -1 -2 -1.4 -3.6 0Z"]],
    hand: "M-3.2 -0.6C-3.8 2 -3.6 5.2 -2.2 7C-0.6 8.2 2 8 3.2 6.4C4.2 4.6 3.8 1.6 3 -0.6Q0 -2 -3.2 -0.6Z",
    handM: [["thumb", "M2.2 -0.6C4.8 0.2 5.2 3.2 3.6 4.6C2.6 3.4 2 1.4 2.2 -0.6Z"]],
    handL: "M-2.8 2.8Q0.2 3.6 3.2 2.6M-2.9 4.7Q0.2 5.5 3.4 4.5M-2.4 6.5Q0.2 7.2 2.8 6.3",
    upperArmL: "M-2.8 11.4Q-0.4 13 1.4 11M1 9.6Q1 16 1.4 22.6M-1.2 6.4Q-1 15 -1.8 22.4M-2.6 -3.4Q-2.4 3 -2.4 9M2.2 -4Q2.6 2 2 8.6M2.4 13Q3.6 17 3 21",
    forearmL: "M-1.8 2Q-0.6 9 -1 16M1.6 2.6Q1.8 8 1 14M-2.2 14Q0 17 1.4 15.6",
    thigh: "M-7.4 -3C-9 4 -8.4 12 -6.6 19C-5.6 24 -5 28 -4.6 32L4.4 32C4.8 28.5 6.4 25 7.4 20C8.6 13 8.4 6 7 -2Q0 -6 -7.4 -3Z",
    thighM: [
      ["hamstrings", "M-1 3C-6.2 5 -8.4 12 -7 19.5C-6.2 24 -5.2 27.5 -3.6 30C-1.6 25 -0.6 17 -1 3Z"],
      ["quads", "M0.8 0C6 2 8.6 9 7.6 17C6.8 23 5.2 27.5 3 30.5C1 29 0 24 -0.4 18C-0.6 11 -0.2 5 0.8 0Z"],
      ["quads", "M1.5 21.5C4.6 22.6 5.2 27 3.4 30.2C1.6 29.2 0.6 25.4 1.5 21.5Z"],
      ["glutes", "M-8 -6C-11.4 -1 -10.6 6 -7 9.6C-3.4 10.6 -0.6 7.6 0 3C-1 -3.6 -4.8 -6.8 -8 -6Z"],
      ["kneecap", "M3.8 28.2C5.6 28.4 6.2 30.8 5.6 32.4C4.8 33.8 2.8 33.8 2.4 32.2C2 30.4 2.4 28.4 3.8 28.2Z"]
    ],
    thighL: "M1 2Q0.4 14 1.6 22M-1 4Q-0.8 16 -2.2 28M3.4 18Q4.6 22 3.8 27M5 6Q6.4 12 5.6 18M-4 8Q-5.4 14 -4.6 22",
    shin: "M-4.6 0C-7.2 4 -7 10 -5.4 15C-4 19 -3 24 -2.6 31L2.4 31C2.6 25 3.2 18 3.8 12C4.4 7 4.6 3 4 0Q0 -2 -4.6 0Z",
    shinM: [
      ["calves", "M-1 1C-6 2.6 -7.4 8 -6 13.6C-5 17 -3.6 19 -2 20C-1 14 -0.4 7 -1 1Z"],
      ["calves", "M1.4 2C3.6 3.5 3.8 10 3 16C2.2 13 1.2 7 1.4 2Z"],
      ["ankle", "M-0.6 28.4C0.8 28.4 1.4 29.8 1 30.8C0.4 31.8 -1.2 31.6 -1.5 30.4C-1.7 29.4 -1.4 28.4 -0.6 28.4Z"]
    ],
    shinL: "M-1 2Q-0.6 10 -2.2 19.4M2.6 3Q2.2 14 1.6 28M-3.8 8Q-2.8 13 -3.4 17.6M-4.6 4Q-6 9 -5.4 14",
    foot: "M-3.6 -2.4C-5 1 -4 4.2 -1 4.2L12 4.2C14.4 4.2 14.8 2.4 13.6 1C11 -0.2 7 -0.8 3.6 -2.6C1 -4 -2.4 -4 -3.6 -2.4Z",
    footL: "M9.4 1V4M11.2 0.9V4M12.9 1.3V3.9M0.4 3.4Q4.4 2.2 8.4 3.2M-2.4 -1.6Q-3.6 1 -2.6 3",
    torso: "M-7 3C-8.4 -4 -8.2 -10 -7.6 -16C-9.8 -22 -10.4 -31 -8 -38C-6 -43 -2 -45.5 2 -45C6.6 -44 10.6 -38 10.8 -31C10.8 -26 9 -22.5 8 -19C8.6 -12 8.6 -4 6.8 3Q0 6 -7 3Z",
    torsoM: [
      ["lats", "M-1.4 -39C-7 -38 -10.4 -32 -9.6 -24C-9 -19 -7.6 -16.4 -5.4 -15C-3 -20 -1.4 -30 -1.4 -39Z"],
      ["traps", "M-7 -40.6C-4.4 -45 0 -47.4 3 -46C1 -43 -2 -40.4 -5 -38.6C-6.2 -38.6 -7 -39.4 -7 -40.6Z"],
      ["lowerBack", "M-7.2 -14C-8.4 -8 -8 -2 -6.4 2.6C-5 -2 -4.6 -8 -5.2 -14Z"],
      ["obliques", "M-0.6 -21C3.6 -22 4.6 -14 4.4 -7C4.2 -2 3 1.4 1 3C-2 -2 -2.6 -12 -0.6 -21Z"],
      ["abs", "M4.6 -23.4C7.6 -22 8.8 -16 8.6 -10C8.4 -4 7.4 0 5.6 2.6C4 -4 3.6 -14 4.6 -23.4Z"],
      ["chest", "M1 -42.5C7 -42 11 -37 10.8 -30.5C10.4 -26.4 7.6 -24.6 4.2 -25C1.4 -27 0 -32 0.2 -37C0.3 -39.5 0.6 -41.4 1 -42.5Z"],
      ["serratus", "M1 -24.8L4.4 -26.2L4.6 -23.8ZM0.8 -21.6L4.4 -22.8L4.5 -20.4ZM1.2 -18.4L4.4 -19.4L4.3 -17.2Z"]
    ],
    torsoL: "M4.6 -17.2L8.6 -16.6M4.4 -11L8.6 -10.6M4.6 -5L8 -4.6M2 -38Q6 -33.4 9.8 -30.4M1.6 -34Q5 -30 8.8 -28M1.2 -42.2Q5 -42 8.6 -40.2M-6.6 -36Q-8.4 -26 -7.6 -16M-4 -36Q-6.4 -30 -6.6 -22",
    neck: "M-4.4 1C-4.8 4 -4.4 7 -3.6 9.5L3.6 9.5C4.2 6.5 4.4 3 4 1Q0 -0.6 -4.4 1Z",
    head: "M-8.4 -1C-8.8 -7.6 -4.4 -9.6 0 -9.6C5 -9.6 8.6 -6.4 8.6 -1.4C8.6 1.6 9.6 3.4 9.2 5.2C8.6 7.6 5.6 9.2 2.4 9.4C-1.6 9.6 -4.6 8 -6.6 5.6C-8 3.8 -8.4 1.6 -8.4 -1Z"
  };

  function buildSide(g, defs, id, targets) {
    figureDefs(defs, id);
    const layers = {
      far: { outline: el("g", {}, g), content: el("g", {}, g) },
      near: { outline: el("g", {}, g), content: el("g", {}, g) }
    };
    const seg = segmentMaker(id, targets, layers, 1);
    const p = {};
    p.fU = seg(false, SV.upperArm, SV.upperArmM, SV.upperArmL, 1.1);
    p.fF = seg(false, SV.forearm, SV.forearmM, SV.forearmL);
    p.fH = seg(false, SV.hand, SV.handM, SV.handL);
    p.fT = seg(false, SV.thigh, SV.thighM, SV.thighL);
    p.fS = seg(false, SV.shin, SV.shinM, SV.shinL);
    p.fFt = seg(false, SV.foot, null, SV.footL);
    p.neck = seg(true, SV.neck, [["traps", "M-4.4 1C-5 4 -4.6 7 -3.6 9.5L-1.4 9.5C-2 6 -2.6 3 -4.4 1Z"]], "M3.2 1Q1.2 5 -0.6 9.2");
    p.head = seg(true, SV.head, [["ear", "M-2.6 -1.6C-0.8 -1.8 0 0.6 -0.4 2.4C-0.8 3.8 -2.4 4 -3 2.6C-3.4 1 -3.4 -1.4 -2.6 -1.6Z"]], "M2.4 8.6Q6 7.6 8.6 4.6M6.4 -1.8Q7.6 -2.4 8.6 -1.4");
    p.torso = seg(true, SV.torso, SV.torsoM, SV.torsoL);
    p.nT = seg(true, SV.thigh, SV.thighM, SV.thighL);
    p.nS = seg(true, SV.shin, SV.shinM, SV.shinL);
    p.nFt = seg(true, SV.foot, null, SV.footL);
    p.nU = seg(true, SV.upperArm, SV.upperArmM, SV.upperArmL, 1.1);
    p.nF = seg(true, SV.forearm, SV.forearmM, SV.forearmL);
    p.nH = seg(true, SV.hand, SV.handM, SV.handL);
    return p;
  }

  function legPoints(hip, L) {
    const knee = step(hip, B.T, -L.h);
    let shinPhi;
    if (L.solve) {
      // Seated: bend the knee so the foot lands on the floor.
      const c = clamp((FOOT_Y - knee[1]) / B.S, -1, 1);
      shinPhi = -Math.acos(c) / DEG;
    } else {
      shinPhi = -(L.h - L.k);
    }
    const ankle = step(knee, B.S, shinPhi);
    return { knee, ankle, shinPhi };
  }

  function renderSide(p, P) {
    let hip = P.hip.slice();
    const lean = P.lean || 0;
    const far = [-2.6, 0];

    if (P.ground) {
      // Standing: lift or lower the whole body so the lowest foot touches the floor.
      const a = legPoints(hip, P.legN).ankle[1], b = legPoints(hip, P.legF).ankle[1];
      hip[1] += FOOT_Y - Math.max(a, b);
    }

    const leg = (T, S, Ft, o, L) => {
      const h0 = [hip[0] + o[0], hip[1] + o[1]];
      const pts = legPoints(h0, L);
      place(T, h0, -L.h);
      place(S, pts.knee, pts.shinPhi);
      place(Ft, pts.ankle, L.foot != null ? L.foot : pts.shinPhi * 0.45);
      return pts;
    };

    const sh = step(hip, B.L, 180 + lean);
    const arm = (U, F, H, o, A) => {
      const s0 = [sh[0] + o[0], sh[1] + o[1]];
      const u = A.u != null ? A.u : 1;
      // Foreshorten the upper arm when it points toward or away from the viewer.
      setT(U, `translate(${s0[0].toFixed(2)} ${s0[1].toFixed(2)}) rotate(${(-A.a).toFixed(2)}) scale(1 ${u.toFixed(3)})`);
      const elbow = step(s0, B.U * u, -A.a);
      const w = -(A.a + A.e);
      place(F, elbow, w);
      const wrist = step(elbow, B.F, w);
      place(H, wrist, w);
      return { hand: step(wrist, 3.6, w), w, elbow, shoulder: s0 };
    };

    const lf = leg(p.fT, p.fS, p.fFt, far, P.legF);
    place(p.torso, hip, lean);
    place(p.neck, sh, 180 + lean * 0.6);
    const hc = step(sh, B.NECK + B.HEAD + 0.5, 180 + lean * 0.6 + (P.head || 0) * 0.3);
    place(p.head, hc, lean * 0.6 + (P.head || 0));
    const ln = leg(p.nT, p.nS, p.nFt, [0, 0], P.legN);
    const af = arm(p.fU, p.fF, p.fH, far, P.armF);
    const an = arm(p.nU, p.nF, p.nH, [0, 0], P.armN);
    return { hip, sh, head: hc, near: an, far: af, ankleN: ln.ankle, ankleF: lf.ankle };
  }

  /* Front view shapes */
  const mirror = (d) => d.replace(/(-?\d*\.?\d+)(\s+|,)(-?\d*\.?\d+)/g, (m, x, sp, y) => `${-parseFloat(x)}${sp}${y}`);
  const FV = {
    torso: "M-10.6 2C-9.8 -4 -9 -9 -9.4 -14C-11.8 -22 -15.4 -29 -17.4 -33C-17 -36.6 -13 -38.4 -8 -39L8 -39C13 -38.4 17 -36.6 17.4 -33C15.4 -29 11.8 -22 9.4 -14C9 -9 9.8 -4 10.6 2Q0 5 -10.6 2Z",
    pec: "M-0.6 -35C-6 -36.2 -12.6 -35.4 -15 -31.6C-15.4 -27.6 -12 -23.4 -6.8 -23C-3.4 -23 -1.2 -24.4 -0.6 -26.4Z",
    trap: "M-3.6 -38.4C-7.4 -39.4 -11.6 -38.8 -14 -36.6C-10 -41.4 -6 -43.6 -3.2 -44Z",
    oblique: "M-10.2 -21C-8.6 -15 -8.4 -8 -9.6 -1C-8.4 0.6 -7.4 1 -6.8 0.4C-7.2 -7 -7.2 -15 -7.8 -21.6Z",
    abs: [[-6, -21.4, 5.2, 5.4], [-6, -15.2, 5.2, 5.4], [-5.8, -9, 5, 5.4], [-5.2, -2.8, 4.4, 5.4]],
    upperArm: "M-5.4 -2C-7 4 -6.4 12 -4.4 18C-3.6 21 -3.2 23 -3 25L3 25C3.2 23 3.6 21 4.4 18C6.4 12 7 4 5.4 -2Q0 -5 -5.4 -2Z",
    delt: "M-6.2 -1C-7.4 5 -5.6 10 -2 13.4Q0 12.4 2 13.4C5.6 10 7.4 5 6.2 -1C4.4 -6.2 -4.4 -6.2 -6.2 -1Z",
    biceps: "M-3.2 10.6C-5.2 14 -4.8 19.6 -2.4 23.4L2.4 23.4C4.8 19.6 5.2 14 3.2 10.6Q0 9.2 -3.2 10.6Z",
    thigh: "M-7.4 -2C-9 6 -8.6 14 -6.6 21C-5.6 25 -5 28.4 -4.6 32L4.6 32C5 28.4 5.6 25 6.6 21C8.6 14 9 6 7.4 -2Q0 -6 -7.4 -2Z",
    quadOut: "M-6.6 1C-8.6 9 -7.4 18 -4.4 26L-0.8 24C-1.6 16 -2.6 7 -6.6 1Z",
    quadMid: "M-2 0C-2.6 8 -1.6 16 0 23C1.6 16 2.6 8 2 0Q0 -1 -2 0Z",
    shin: "M-5 0C-6.8 5 -6.2 12 -4.6 18C-3.6 23 -3 27 -2.8 31L2.8 31C3 27 3.6 23 4.6 18C6.2 12 6.8 5 5 0Q0 -2 -5 0Z",
    calf: "M-5 2C-7 6 -6.4 12 -4.2 16L-2.6 13C-3 8 -3.6 4 -5 2Z",
    head: "M-7.6 -2C-7.8 -9 -4.4 -10.6 0 -10.6C4.4 -10.6 7.8 -9 7.6 -2C7.4 3.6 4.4 8.6 0 9.2C-4.4 8.6 -7.4 3.6 -7.6 -2Z",
    torsoL: "M0 -35V-24M-2 -38.6Q-8 -40.2 -15 -37.4M2 -38.6Q8 -40.2 15 -37.4M-2 -31Q-8 -30 -13.6 -30.4M2 -31Q8 -30 13.6 -30.4M0 -22V1",
    serratus: "M-13.8 -24.6L-10.4 -23.8L-13.2 -22ZM-13.2 -21.2L-10 -20.4L-12.8 -18.6ZM13.8 -24.6L10.4 -23.8L13.2 -22ZM13.2 -21.2L10 -20.4L12.8 -18.6Z",
    upperArmL: "M-4 11.4Q0 9 4 11.4M0 13V22M-2.4 -3.4Q-2.8 4 -1.6 11M2.4 -3.4Q2.8 4 1.6 11",
    thighL: "M-2 0Q-2.6 12 -1 23M2 0Q2.6 12 1 23M-4.6 8Q-5.6 15 -4.4 22M4.6 8Q5.6 15 4.4 22",
    knee: "M0 28.2C2.2 28.2 3 30.6 2.6 32.4C2.2 34 -2.2 34 -2.6 32.4C-3 30.6 -2.2 28.2 0 28.2Z",
    vmo: "M1.4 19.6C4.4 20.4 5.2 24.8 3.6 28.2C1.8 27 1 23.4 1.4 19.6Z",
    shinL: "M0 3Q-0.4 15 0 29M-3.4 6Q-4.4 11 -3.6 15M3.4 6Q4.4 11 3.6 15",
    footL: "M-3.6 2.4V4.4M-1.2 2.8V4.6M1.2 2.8V4.6M3.6 2.4V4.4",
    neckL: "M-3.6 1L-1 9.8M3.6 1L1 9.8",
    headL: "M-5.6 4.6Q0 10.2 5.6 4.6M-4.8 -1.8Q-3 -2.8 -1.2 -1.8M1.2 -1.8Q3 -2.8 4.8 -1.8M0 0.6V3.4",
    neck: "M-5 1C-5.6 4 -5.2 7 -4.4 10L4.4 10C5.2 7 5.6 4 5 1Q0 -0.6 -5 1Z"
  };
  const rrect = ([x, y, w, h]) => `M${x + 1.6} ${y}h${w - 3.2}q1.6 0 1.6 1.6v${h - 3.2}q0 1.6 -1.6 1.6h${-(w - 3.2)}q-1.6 0 -1.6 -1.6v${-(h - 3.2)}q0 -1.6 1.6 -1.6Z`;
  const rrectM = ([x, y, w, h]) => rrect([-x - w, y, w, h]);

  function buildFront(g, defs, id, targets) {
    figureDefs(defs, id);
    const layers = { near: { outline: el("g", {}, g), content: el("g", {}, g) } };
    layers.far = layers.near;
    const seg = segmentMaker(id, targets, layers, 1);
    const p = {};
    p.legs = [0, 1].map(() => ({
      T: seg(true, FV.thigh, [["quads", FV.quadOut], ["quads", mirror(FV.quadOut)], ["quads", FV.quadMid], ["quads", FV.vmo], ["quads", mirror(FV.vmo)], ["kneecap", FV.knee]], FV.thighL),
      S: seg(true, FV.shin, [["calves", FV.calf], ["calves", mirror(FV.calf)]], FV.shinL),
      Ft: seg(true, "M-5 -2.6C-6 0.6 -5.4 3.8 -2.6 4.4L2.6 4.4C5.4 3.8 6 0.6 5 -2.6Q0 -4.6 -5 -2.6Z", null, FV.footL)
    }));
    const absD = FV.abs.map(rrect).join("") + FV.abs.map(rrectM).join("");
    p.torso = seg(true, FV.torso, [
      ["traps", FV.trap], ["traps", mirror(FV.trap)],
      ["obliques", FV.oblique], ["obliques", mirror(FV.oblique)],
      ["abs", absD],
      ["serratus", FV.serratus],
      ["chest", FV.pec], ["chest", mirror(FV.pec)]
    ], FV.torsoL);
    p.neck = seg(true, FV.neck, null, FV.neckL);
    p.head = seg(true, FV.head, [["ear", "M-7.4 -2.4C-9.6 -2.6 -10 1.6 -8.4 3.2C-7.8 3.6 -7.2 3.2 -7.2 2.4Z"], ["ear", "M7.4 -2.4C9.6 -2.6 10 1.6 8.4 3.2C7.8 3.6 7.2 3.2 7.2 2.4Z"]], FV.headL);
    p.arms = [0, 1].map(() => ({
      U: seg(true, FV.upperArm, [["biceps", FV.biceps], ["delts", FV.delt]], FV.upperArmL, 1.06),
      F: seg(true, SV.forearm, SV.forearmM, SV.forearmL),
      H: seg(true, SV.hand, SV.handM, SV.handL)
    }));
    return p;
  }

  function renderFront(p, P) {
    const cx = P.cx;
    const hipY = FOOT_Y - B.T - B.S + 0.5;
    const hip = [cx, hipY];
    [-1, 1].forEach((side, i) => {
      const L = p.legs[i];
      const h0 = [cx + side * 6.6, hipY];
      const ang = -side * 3;
      place(L.T, h0, ang);
      const knee = step(h0, B.T, ang);
      place(L.S, knee, -side * 1);
      const ankle = step(knee, B.S, -side * 1);
      place(L.Ft, [ankle[0] + side * 1.2, ankle[1] + 0.6], 0);
    });
    place(p.torso, hip, 0);
    const shY = hipY - B.L + 4;
    place(p.neck, [cx, shY - 1], 180);
    place(p.head, [cx, shY - B.NECK - B.HEAD - 3], 0);
    const hands = [-1, 1].map((side, i) => {
      const A = p.arms[i];
      const s0 = [cx + side * 15.4, shY + 1.5];
      const a = side * P.abd;            // abduction away from the body
      const w = side * (P.abd + P.bend);
      place(A.U, s0, -a);
      const elbow = step(s0, B.U, -a);
      place(A.F, elbow, -w);
      const wrist = step(elbow, B.F, -w);
      place(A.H, wrist, -w);
      return { hand: step(wrist, 3.6, -w), w: -w };
    });
    return { hip, hands };
  }

  /* ---------- equipment pieces that move ---------- */

  const parts = {
    cable(g) {
      const l = el("line", { stroke: C.cable, "stroke-width": 1.3 }, g);
      return (a, b) => { l.setAttribute("x1", a[0]); l.setAttribute("y1", a[1]); l.setAttribute("x2", b[0].toFixed(2)); l.setAttribute("y2", b[1].toFixed(2)); };
    },
    lever(g, width) {
      const l = el("line", { stroke: C.frame, "stroke-width": width || 5, "stroke-linecap": "round" }, g);
      return (a, b) => { l.setAttribute("x1", a[0]); l.setAttribute("y1", a[1]); l.setAttribute("x2", b[0].toFixed(2)); l.setAttribute("y2", b[1].toFixed(2)); };
    },
    grip(g) {
      const r = el("rect", { x: -2.6, y: -8, width: 5.2, height: 16, rx: 2.6, fill: "#111a20" }, g);
      return (p, rot) => place(r, p, rot || 0);
    },
    dumbbell(g) {
      const d = el("g", {}, g);
      el("circle", { r: 7, fill: C.plate, stroke: C.plateEdge, "stroke-width": 1.2 }, d);
      el("circle", { r: 2.6, fill: C.metal }, d);
      return (p) => d.setAttribute("transform", `translate(${p[0].toFixed(2)} ${p[1].toFixed(2)})`);
    },
    bar(g) {
      const d = el("g", {}, g);
      el("line", { x1: -19, y1: 0, x2: 19, y2: 0, stroke: C.metal, "stroke-width": 3, "stroke-linecap": "round" }, d);
      el("path", { d: "M-19 0L-22 4M19 0L22 4", stroke: C.metal, "stroke-width": 3, "stroke-linecap": "round", fill: "none" }, d);
      el("line", { x1: -16, y1: 0, x2: -9, y2: 0, stroke: "#111a20", "stroke-width": 4.4, "stroke-linecap": "round" }, d);
      el("line", { x1: 9, y1: 0, x2: 16, y2: 0, stroke: "#111a20", "stroke-width": 4.4, "stroke-linecap": "round" }, d);
      return (p) => d.setAttribute("transform", `translate(${p[0].toFixed(2)} ${(p[1] - 1).toFixed(2)})`);
    },
    rope(g) {
      const d = el("g", {}, g);
      el("path", { d: "M0 0L-4 12M0 0L4 12", stroke: "#1b252c", "stroke-width": 3.2, "stroke-linecap": "round", fill: "none" }, d);
      el("circle", { cx: -4, cy: 13, r: 2.6, fill: "#111a20" }, d);
      el("circle", { cx: 4, cy: 13, r: 2.6, fill: "#111a20" }, d);
      return (p) => d.setAttribute("transform", `translate(${p[0].toFixed(2)} ${(p[1] - 3).toFixed(2)})`);
    },
    vhandle(g) {
      const d = el("path", { d: "M0 -7L5 0L0 7", stroke: "#111a20", "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" }, g);
      return (p) => d.setAttribute("transform", `translate(${(p[0] + 2).toFixed(2)} ${p[1].toFixed(2)})`);
    },
    bottle(g) {
      const d = el("g", {}, g);
      el("rect", { x: -3.4, y: -15, width: 6.8, height: 17, rx: 2.4, fill: "#6ec6ff", opacity: 0.9 }, d);
      el("rect", { x: -1.8, y: -18.5, width: 3.6, height: 4, rx: 1, fill: "#e6edf2" }, d);
      el("rect", { x: -3.4, y: -9, width: 6.8, height: 4, fill: "#ffffff", opacity: 0.35 }, d);
      return (p, rot) => place(d, [p[0], p[1] + 3], rot);
    }
  };

  /* ---------- static equipment drawings ---------- */

  const r = (x, y, w, h, rx, fill, extra) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra || ""}/>`;
  const pad = (x, y, w, h) => r(x, y, w, h, Math.min(w, h) / 2, C.pad, `stroke="${C.padEdge}" stroke-width="1.2"`);
  const pulley = (x, y) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${C.metal}"/><circle cx="${x}" cy="${y}" r="2" fill="${C.frameDark}"/>`;
  const stack = (x, y, w, n) => {
    let s = r(x, y, w, n * 5 + 2, 1.5, C.frameDark);
    for (let i = 0; i < n; i++) s += r(x + 1.5, y + 1.5 + i * 5, w - 3, 3.6, 1, i < 3 ? "#c3ccd2" : "#a3afb8");
    return s;
  };
  const base = (x1, x2) => r(x1, GROUND - 4, x2 - x1, 5, 2, C.frameDark);
  const seat = (x, y, w) => r(x + w / 2 - 4, y + 6, 8, GROUND - y - 8, 2, C.metal) + pad(x, y, w, 8);

  /* ---------- the exercises ---------- */

  const seatedLegs = { h: 86, solve: true };
  const standLegs = { h: 2, k: 4 };

  const SPECS = {
    chestPress: {
      view: "side", period: 3.4, label: "Chest press machine", targets: ["chest", "triceps", "delts"], works: "Chest · Triceps · Front shoulders",
      tips: ["Back flat against the pad", "Handles at mid-chest height", "Push out smoothly, don’t snap the elbows straight"],
      back: () => base(50, 190) + r(60, 16, 8, 132, 2, C.frame) + r(60, 16, 76, 8, 3, C.frame) +
        stack(40, 40, 16, 16) + seat(70, 113, 46) + pad(72, 52, 11, 64) + r(76, 112, 4, 6, 1, C.metal) +
        pulley(128, 22),
      items: (gb, gf) => { const lev = parts.lever(gb), lev2 = parts.lever(gb), gF = parts.grip(gb), gN = parts.grip(gf);
        return (k) => { lev2([128, 22], k.far.hand); gF(k.far.hand); lev([128, 22], k.near.hand); gN(k.near.hand); }; },
      pose: (s) => {
        const A = { a: mix(-48, 86, s), e: mix(138, 4, s), u: mix(0.66, 1, s) };
        return { hip: [92, 114], lean: -5, armN: A, armF: A, legN: seatedLegs, legF: seatedLegs };
      }
    },

    latPulldown: {
      view: "side", period: 3.6, label: "Lat pulldown", targets: ["lats", "biceps", "traps"], works: "Lats · Biceps · Upper back",
      tips: ["Chest up, lean back slightly", "Pull the bar to your upper chest", "Drive the elbows down to your sides"],
      back: () => base(44, 200) + r(54, 2, 8, 146, 2, C.frame) + r(54, 2, 56, 7, 3, C.frame) +
        stack(64, 70, 15, 14) + pulley(104, 12) + seat(80, 113, 42) + r(127, 104, 4, 44, 1, C.metal),
      front: () => pad(115, 98, 22, 9),
      items: (gb, gf) => { const c = parts.cable(gb), b = parts.bar(gf);
        return (k) => { c([104, 17], k.near.hand); b(k.near.hand); }; },
      pose: (s) => {
        const A = { a: mix(170, 12, s), e: mix(4, 116, s), u: mix(1, 0.86, s) };
        return { hip: [100, 114], lean: mix(-4, -18, s), armN: A, armF: A, legN: seatedLegs, legF: seatedLegs };
      }
    },

    chestRow: {
      view: "side", period: 3.4, label: "Chest-supported row", targets: ["lats", "traps", "biceps", "delts"], works: "Upper back · Lats · Biceps",
      tips: ["Keep your chest on the pad", "Squeeze your shoulder blades together", "Elbows stay close to your body"],
      back: () => base(44, 200) + seat(64, 113, 44) +
        `<line x1="113" y1="98" x2="117" y2="147" stroke="${C.frame}" stroke-width="5"/>` +
        `<g transform="translate(88 114) rotate(28)">${pad(9.5, -42, 9, 32)}</g>` +
        r(166, 96, 8, 52, 2, C.frame) + pulley(170, 124),
      items: (gb, gf) => { const lv = parts.lever(gb), lv2 = parts.lever(gb), g1 = parts.grip(gb), g2 = parts.grip(gf);
        return (k) => { lv2([170, 124], k.far.hand); g1(k.far.hand); lv([170, 124], k.near.hand); g2(k.near.hand); }; },
      pose: (s) => {
        const A = { a: mix(56, -36, s), e: mix(4, 96, s), u: mix(1, 0.9, s) };
        return { hip: [88, 114], lean: 28, head: -6, armN: A, armF: A, legN: { h: 80, solve: true }, legF: { h: 80, solve: true } };
      }
    },

    shoulderPress: {
      view: "side", period: 3.6, label: "Seated shoulder press", targets: ["delts", "triceps", "traps"], works: "Shoulders · Triceps",
      tips: ["Back against the pad", "Start with the weights at ear height", "Press up without arching your back"],
      back: () => base(56, 150) + seat(70, 113, 46) + pad(71, 32, 11, 84) + r(76, 112, 4, 6, 1, C.metal),
      items: (gb, gf) => { const d1 = parts.dumbbell(gb), d2 = parts.dumbbell(gf);
        return (k) => { d1(k.far.hand); d2(k.near.hand); }; },
      pose: (s) => {
        const A = { a: mix(16, 172, s), e: mix(158, 4, s), u: mix(0.56, 1, s) };
        return { hip: [92, 114], lean: -6, armN: A, armF: A, legN: seatedLegs, legF: seatedLegs };
      }
    },

    curl: {
      view: "side", period: 3.2, label: "Biceps curl", targets: ["biceps", "forearm"], works: "Biceps · Forearms",
      tips: ["Elbows pinned to your sides", "No swinging – lift with control", "Lower slowly, about 3 seconds"],
      back: () => "",
      items: (gb, gf) => { const d1 = parts.dumbbell(gb), d2 = parts.dumbbell(gf);
        return (k) => { d1(k.far.hand); d2(k.near.hand); }; },
      pose: (s) => {
        const A = { a: mix(4, 14, s), e: mix(8, 136, s) };
        return { hip: [118, 86], lean: 0, ground: true, armN: A, armF: A, legN: standLegs, legF: { h: -3, k: 2 } };
      }
    },

    pushdown: {
      view: "side", period: 3.0, label: "Triceps pushdown", targets: ["triceps"], works: "Triceps",
      tips: ["Elbows fixed at your sides", "Push down until your arms are straight", "Slight forward lean, core tight"],
      back: () => base(150, 214) + r(182, 2, 10, 146, 2, C.frame) + stack(194, 60, 14, 16) +
        r(140, 2, 52, 7, 3, C.frame) + pulley(146, 12),
      items: (gb, gf) => { const c = parts.cable(gb), rp = parts.rope(gf);
        return (k) => { c([146, 17], k.near.hand); rp(k.near.hand); }; },
      pose: (s) => {
        const A = { a: 8, e: mix(96, 4, s) };
        return { hip: [104, 86], lean: 12, ground: true, armN: A, armF: A, legN: { h: 14, k: 18 }, legF: { h: 0, k: 10 } };
      }
    },

    cableRow: {
      view: "side", period: 3.6, label: "Seated cable row", targets: ["lats", "traps", "biceps"], works: "Lats · Upper back · Biceps",
      tips: ["Sit tall with soft knees", "Pull the handle to your belly button", "Don’t rock your back to move the weight"],
      back: () => base(30, 220) + r(34, 126, 68, 7, 3.5, C.pad, `stroke="${C.padEdge}" stroke-width="1.2"`) +
        r(40, 133, 5, 14, 1, C.metal) + r(90, 133, 5, 14, 1, C.metal) +
        r(134, 112, 6, 36, 2, C.frame) + r(200, 92, 10, 56, 2, C.frame) + pulley(197, 124),
      items: (gb, gf) => { const c = parts.cable(gb), v = parts.vhandle(gf);
        return (k) => { c([192, 124], k.near.hand); v(k.near.hand); }; },
      pose: (s) => {
        const A = { a: mix(88, -26, s), e: mix(0, 110, s), u: mix(1, 0.9, s) };
        const legs = { h: 95, k: 30, foot: -76 };
        return { hip: [70, 126], lean: mix(18, -4, s), armN: A, armF: A, legN: legs, legF: legs };
      }
    },

    lateralRaise: {
      view: "front", period: 3.4, label: "Lateral raise", targets: ["delts"], works: "Side shoulders",
      tips: ["Slight bend in the elbows", "Raise only to shoulder height", "Light weight, slow on the way down"],
      back: () => "",
      items: (gb, gf) => { const d1 = parts.dumbbell(gf), d2 = parts.dumbbell(gf);
        return (k) => { d1(k.hands[0].hand); d2(k.hands[1].hand); }; },
      pose: (s) => ({ cx: 130, abd: mix(10, 84, s), bend: 14 })
    },

    mobility: {
      view: "front", period: 4.4, label: "Overhead arm reach", targets: ["delts", "traps"], works: "Shoulders · Upper back",
      tips: ["Move slowly and smoothly", "Breathe out as your arms rise", "Only go as far as feels comfortable"],
      back: () => r(78, GROUND - 1, 104, 4, 2, "#3f6f5e"),
      pose: (s) => ({ cx: 130, abd: mix(8, 152, s), bend: mix(6, 2, s) })
    },

    walk: {
      view: "side", period: 1.15, label: "Easy walking", targets: ["quads", "hamstrings", "glutes", "calves"], works: "Legs · Heart and lungs",
      tips: ["Stand tall, shoulders relaxed", "Comfortable pace – you can still talk", "Stop if anything hurts"],
      continuous: true,
      back: () => "",
      floor: true,
      pose: (s, t) => {
        const ph = 2 * Math.PI * t;
        const leg = (p) => ({
          h: 24 * Math.sin(p),
          k: 6 + 52 * Math.pow(Math.max(0, Math.sin(p + 1.25)), 1.6),
          foot: 10 * Math.sin(p) - 4
        });
        const arm = (p) => ({ a: -20 * Math.sin(p), e: 24 + 10 * Math.max(0, -Math.sin(p)) });
        return { hip: [120, 86], lean: 5, ground: true, legN: leg(ph), legF: leg(ph + Math.PI), armN: arm(ph + Math.PI), armF: arm(ph) };
      }
    },

    rest: {
      view: "side", period: 4.6, label: "Rest and hydrate", targets: [], works: "Recovery",
      tips: ["Drink water through the day", "Muscles grow while you rest", "Light walking is fine if you feel good"],
      back: () => base(70, 130) + seat(74, 113, 50),
      items: (gb, gf) => { const b = parts.bottle(gf);
        return (k, s) => b(k.near.hand, mix(4, -64, s)); },
      pose: (s) => ({
        hip: [98, 114], lean: mix(2, -6, s), head: mix(0, -12, s),
        armN: { a: mix(22, 50, s), e: mix(62, 140, s) },
        armF: { a: 32, e: 44 },
        legN: seatedLegs, legF: seatedLegs
      })
    }
  };

  /* ---------- mounting and the animation loop ---------- */

  const live = [];
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let running = false;

  function mount(container, key, fixed, opts) {
    opts = opts || {};
    const spec = SPECS[key];
    if (!spec || !container) return null;
    const id = "ex" + (++uid);
    const svg = el("svg", { viewBox: "0 0 260 160", role: "img", "aria-label": spec.label + " demonstration" });
    const defs = el("defs", {}, svg);
    const sh = el("radialGradient", { id: id + "-shadow" }, defs);
    el("stop", { offset: "0", "stop-color": "#000", "stop-opacity": "0.35" }, sh);
    el("stop", { offset: "1", "stop-color": "#000", "stop-opacity": "0" }, sh);

    // floor
    let floorLine = null;
    if (spec.floor) {
      floorLine = el("line", { x1: -200, y1: GROUND + 1, x2: 460, y2: GROUND + 1, stroke: C.floor, "stroke-width": 2.4, "stroke-dasharray": "16 10" }, svg);
    } else {
      el("line", { x1: -200, y1: GROUND + 1, x2: 460, y2: GROUND + 1, stroke: C.floor, "stroke-width": 2 }, svg);
    }
    const shadow = el("ellipse", { cx: 120, cy: GROUND + 1, rx: 46, ry: 4, fill: `url(#${id}-shadow)` }, svg);

    const gBack = el("g", {}, svg);
    gBack.innerHTML = spec.back ? spec.back() : "";
    const gItemsBack = el("g", {}, svg);
    const gFig = el("g", {}, svg);
    const gFront = el("g", {}, svg);
    if (spec.front) gFront.innerHTML = spec.front();
    const gItemsFront = el("g", {}, svg);

    const fig = spec.view === "front" ? buildFront(gFig, defs, id, spec.targets || []) : buildSide(gFig, defs, id, spec.targets || []);
    const update = spec.items ? spec.items(gItemsBack, gItemsFront) : null;

    container.innerHTML = "";
    container.appendChild(svg);
    if (!fixed && (spec.works || spec.tips)) {
      const info = document.createElement("div");
      info.className = "form-tips";
      if (spec.works) {
        const w = document.createElement("p");
        w.className = "works";
        const b = document.createElement("strong");
        b.textContent = "Works: ";
        w.append(b, document.createTextNode(spec.works));
        info.appendChild(w);
      }
      if (spec.tips) {
        const ul = document.createElement("ul");
        spec.tips.forEach((t) => { const li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
        info.appendChild(ul);
      }
      container.appendChild(info);
    }

    const inst = {
      svg, spec, visible: true,
      draw(s, t) {
        const P = spec.pose(s, t);
        const k = spec.view === "front" ? renderFront(fig, P) : renderSide(fig, P);
        shadow.setAttribute("cx", (spec.view === "front" ? P.cx : k.hip[0] + 10).toFixed(1));
        if (update) update(k, s, t);
        if (floorLine) floorLine.setAttribute("stroke-dashoffset", (t * 52).toFixed(2));
      }
    };

    // Close-up mode (full-screen viewer): frame the body itself in a tall picture.
    if (opts.closeUp) fitView(inst, [gFig, gItemsFront], 0.8, 4);
    else fitView(inst, [gBack, gItemsBack, gFig, gFront, gItemsFront]);
    if (fixed) { inst.draw(fixed.s, fixed.t || 0); return inst; }
    inst.draw(reduced ? 0.55 : 0, 0.3);
    if (reduced) return inst;

    if ("IntersectionObserver" in window) {
      inst.visible = false;
      const io = new IntersectionObserver((entries) => entries.forEach((e) => { inst.visible = e.isIntersecting; }));
      io.observe(svg);
      inst.io = io;
    }
    live.push(inst);
    if (!running) { running = true; requestAnimationFrame(loop); }
    return inst;
  }

  // Zoom the picture so the figure and its equipment fill the frame. Samples the
  // whole movement so nothing moves out of view.
  function fitView(inst, groups, ratio, pad) {
    ratio = ratio || 260 / 160; pad = pad == null ? 6 : pad;
    try {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity;
      const samples = inst.spec.continuous ? [[0, 0], [0, 0.25], [0, 0.5], [0, 0.75]] : [[0, 0], [0.5, 0.5], [1, 0]];
      samples.forEach(([s, t]) => {
        inst.draw(s, t);
        groups.forEach((g) => {
          const b = g.getBBox();
          if (!b.width && !b.height) return;
          x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width);
        });
      });
      if (!isFinite(x0)) return;
      const bottom = GROUND + 6;
      let h = Math.max(bottom - (y0 - pad), (x1 - x0 + pad * 2.5) / ratio);
      h = Math.min(h, 170);
      const w = h * ratio, cx = (x0 + x1) / 2;
      inst.svg.setAttribute("viewBox", `${(cx - w / 2).toFixed(1)} ${(bottom - h).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    } catch (e) { /* keep the default view */ }
  }

  function loop(now) {
    for (let i = live.length - 1; i >= 0; i--) {
      const inst = live[i];
      if (!inst.svg.isConnected) { if (inst.io) inst.io.disconnect(); live.splice(i, 1); continue; }
      if (!inst.visible) continue;
      const t = ((now / 1000) / inst.spec.period) % 1;
      inst.draw(inst.spec.continuous ? 0 : cycle(t), t);
    }
    if (live.length) requestAnimationFrame(loop); else running = false;
  }

  window.ExerciseAnim = { mount, keys: Object.keys(SPECS) };
})();
