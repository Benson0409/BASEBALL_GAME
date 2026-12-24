// 換局啦啦隊：在進攻方休息區前的界外草地表演，隊形與運鏡都由時間決定。
export const CHEER_T = 7.4, SQUAD = 9, BEAT = 60 / 132;
const ease = u => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); };
// 兩種隊形：兩排交錯、V 字
const rows = i => (i < 5 ? [(i - 2) * 1.45, 0] : [(i - 6.5) * 1.45, 1.35]), vee = i => { const k = i - 4; return [k * 1.18, Math.abs(k) * 0.62 - 0.6]; };
export function cheerFrame(s, v, dt) {
  const side = s.side === 1 ? 1 : -1, c = Math.SQRT1_2, ox = 20.6 * side, oz = -16.4, fx = -side * c, fz = -c, rx = -fz, rz = fx; // f=面向球場，r=面向時的左手邊
  const e = [], m = ease((s.t - 3.4) / 0.9);
  for (let i = 0; i < SQUAD; i++) {
    const a = rows(i), b = vee(i), x = a[0] + (b[0] - a[0]) * m, z = a[1] + (b[1] - a[1]) * m, inn = 1 - ease((s.t - i * 0.05) / 0.7), px = x + inn * (i % 2 ? 3 : -3);
    e.push({ k: 'd' + s.side + i, s: s.side, pid: 'cheer' + i, role: 'd', x: ox + rx * px - fx * z, z: oz + rz * px - fz * z, r: Math.atan2(fx, fz), a: inn > 0.03 ? 'run' : 'dance', t: inn > 0.03 ? s.t : s.t - (s.t > 3.4 ? 0 : i * 0.03), row: i });
  }
  // 運鏡：先低角度橫移，再拉高看全隊
  const u = s.t / CHEER_T, cut = s.t < 2.6 ? 0 : 1, q = cut ? 0.5 - u : u * 2 - 0.35, dist = cut ? 9.4 - u : 6.6, h = cut ? 2.7 : 1.35, lat = q * (cut ? 5 : -5.5), V = v.cam.position;
  v.foc?.set(13, 26, 0.6, 0); v.setCam(V.clone().set(ox + fx * dist + rx * lat, h, oz + fz * dist + rz * lat), v.look.clone().set(ox + rx * lat * 0.25, 1.25, oz + rz * lat * 0.25), cut ? 42 : 44);
  return { b: { x: 0, y: -6, z: 0 }, hold: null, hand: 0, e, ph: 'show', tr: 0, col: '#fff', t: s.t, at: { x: ox + fx * 3, y: 3, z: oz + fz * 3 } };
}
