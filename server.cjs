"use strict";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};

// network/geometry.cjs
var require_geometry = __commonJS({
  "network/geometry.cjs"(exports2, module2) {
    "use strict";
    var V = { add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }), sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), mul: (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s }), dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, cross: (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }) };
    V.length = (a) => Math.hypot(a.x, a.y, a.z);
    V.unit = (a) => V.mul(a, 1 / (V.length(a) || 1));
    var up = { x: 0, y: 1, z: 0 };
    function sphere(o, d, c, r) {
      const q = V.sub(o, c), b = V.dot(q, d), cc = V.dot(q, q) - r * r;
      if (cc <= 0) return 0;
      const h = b * b - cc;
      if (h < 0) return Infinity;
      const t = -b - Math.sqrt(h);
      return t >= 0 ? t : Infinity;
    }
    function capsule(o, d, a, b, r) {
      const ba = V.sub(b, a), oa = V.sub(o, a), bb = V.dot(ba, ba);
      if (bb < 1e-9) return sphere(o, d, a, r);
      const bd = V.dot(ba, d), bo = V.dot(ba, oa), A = bb - bd * bd, B = bb * V.dot(d, oa) - bo * bd, C = bb * V.dot(oa, oa) - bo * bo - r * r * bb, h = B * B - A * C;
      const axis = V.add(a, V.mul(ba, Math.max(0, Math.min(1, bo / bb))));
      if (V.length(V.sub(o, axis)) <= r) return 0;
      let t = Infinity;
      if (h >= 0 && Math.abs(A) > 1e-9) {
        const n = (-B - Math.sqrt(h)) / A, y = bo + n * bd;
        if (n >= 0 && y > 0 && y < bb) t = n;
      }
      return Math.min(t, sphere(o, d, a, r), sphere(o, d, b, r));
    }
    function geometry(data) {
      const index = /* @__PURE__ */ new Map(), navIndex = /* @__PURE__ */ new Map(), boundaries = /* @__PURE__ */ new Map(), edgeIndex = /* @__PURE__ */ new Map();
      function addIndex(map, item, a, b, c = a, r = 0) {
        for (let x = Math.floor((Math.min(a.x, b.x, c.x) - r) / 16); x <= Math.floor((Math.max(a.x, b.x, c.x) + r) / 16); x++) for (let z = Math.floor((Math.min(a.z, b.z, c.z) - r) / 16); z <= Math.floor((Math.max(a.z, b.z, c.z) + r) / 16); z++) {
          const k = x + "," + z;
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(item);
        }
      }
      const point = (t, i) => ({ x: t[i], y: t[i + 1], z: t[i + 2] });
      function triangles(values, target) {
        const all = [];
        for (let i = 0; i < values.length; i += 9) {
          const t = { a: point(values, i), b: point(values, i + 3), c: point(values, i + 6) };
          const pad = 1e-5 + 4e-6 * Math.max(Math.abs(t.b.x - t.a.x), Math.abs(t.c.x - t.a.x), Math.abs(t.b.z - t.a.z), Math.abs(t.c.z - t.a.z));
          t.left = Math.min(t.a.x, t.b.x, t.c.x) - pad;
          t.right = Math.max(t.a.x, t.b.x, t.c.x) + pad;
          t.near = Math.min(t.a.z, t.b.z, t.c.z) - pad;
          t.far = Math.max(t.a.z, t.b.z, t.c.z) + pad;
          t.n = V.unit(V.cross(V.sub(t.b, t.a), V.sub(t.c, t.a)));
          all.push(t);
          addIndex(target, t, t.a, t.b, t.c);
        }
        return all;
      }
      triangles(data.walls || [], index);
      const nav = triangles(data.nav, navIndex);
      const key = (p) => [p.x, p.y, p.z].map((v) => Math.round(v * 1e4)).join(",");
      for (const t of nav) for (const [a, b] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) {
        const k = [key(a), key(b)].sort().join("|");
        if (boundaries.has(k)) boundaries.delete(k);
        else boundaries.set(k, { a, b });
      }
      for (const edge of boundaries.values()) addIndex(edgeIndex, edge, edge.a, edge.b);
      for (const s of data.spheres || []) addIndex(index, { sphere: s }, s.center, s.center, s.center, s.radius);
      for (const s of data.capsules || []) addIndex(index, { capsule: s }, s.a, s.b, s.a, s.radius);
      const empty = [], scratch = [];
      let stamp = 0;
      function candidates(map, a, b, r = 0) {
        const x0 = Math.floor((Math.min(a.x, b.x) - r) / 16), x1 = Math.floor((Math.max(a.x, b.x) + r) / 16);
        const z0 = Math.floor((Math.min(a.z, b.z) - r) / 16), z1 = Math.floor((Math.max(a.z, b.z) + r) / 16);
        if (x0 === x1 && z0 === z1) return map.get(x0 + "," + z0) || empty;
        stamp++;
        scratch.length = 0;
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          for (const t of map.get(x + "," + z) || empty) if (t.stamp !== stamp) {
            t.stamp = stamp;
            scratch.push(t);
          }
        }
        return scratch;
      }
      function sample(x, z, y) {
        let best = null, delta = Infinity;
        for (const t of navIndex.get(Math.floor(x / 16) + "," + Math.floor(z / 16)) || []) {
          const { a, b, c } = t, den = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
          if (Math.abs(den) < 1e-9) continue;
          const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / den, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / den, w = 1 - u - v;
          if (Math.min(u, v, w) < -1e-5) continue;
          const h = u * a.y + v * b.y + w * c.y;
          if (Math.abs(h - y) < delta) {
            delta = Math.abs(h - y);
            best = { height: h, normal: t.n.y < 0 ? V.mul(t.n, -1) : t.n };
          }
        }
        return best;
      }
      function inside(p, t) {
        const a = V.sub(t.b, t.a), b = V.sub(t.c, t.a), v = V.sub(p, t.a), aa = V.dot(a, a), ab = V.dot(a, b), bb = V.dot(b, b), va = V.dot(v, a), vb = V.dot(v, b), den = aa * bb - ab * ab;
        if (den < 1e-12) return false;
        const u = (bb * va - ab * vb) / den, w = (aa * vb - ab * va) / den;
        return u >= -1e-6 && w >= -1e-6 && u + w <= 1.000001;
      }
      function cast(o, d, range, r = 0) {
        let distance = range, normal = null;
        const end = V.add(o, V.mul(d, range));
        const left = Math.min(o.x, end.x) - r, right = Math.max(o.x, end.x) + r, near = Math.min(o.z, end.z) - r, far = Math.max(o.z, end.z) + r;
        for (const t of candidates(index, o, end, r)) {
          if (t.a && (left > t.right || right < t.left || near > t.far || far < t.near)) continue;
          let hit = Infinity, n = up;
          if (t.sphere) {
            hit = sphere(o, d, t.sphere.center, t.sphere.radius + r);
            n = V.unit(V.sub(V.add(o, V.mul(d, hit)), t.sphere.center));
          } else if (t.capsule) {
            const s = t.capsule;
            hit = capsule(o, d, s.a, s.b, s.radius + r);
            const p = V.add(o, V.mul(d, hit)), ba = V.sub(s.b, s.a);
            n = V.unit(V.sub(p, V.add(s.a, V.mul(ba, Math.max(0, Math.min(1, V.dot(V.sub(p, s.a), ba) / V.dot(ba, ba)))))));
          } else {
            n = t.n;
            const denom = V.dot(n, d), height = V.dot(n, V.sub(o, t.a));
            if (r > 0 && Math.abs(height) <= r && inside(V.sub(o, V.mul(n, height)), t)) hit = 0;
            if (Math.abs(denom) > 1e-9) for (const side of r > 0 ? [-r, r] : [0]) {
              const at = (side - height) / denom;
              if (at >= 0 && inside(V.sub(V.add(o, V.mul(d, at)), V.mul(n, side)), t)) hit = Math.min(hit, at);
            }
            if (r > 0) hit = Math.min(hit, capsule(o, d, t.a, t.b, r), capsule(o, d, t.b, t.c, r), capsule(o, d, t.c, t.a, r));
          }
          if (hit >= 0 && hit < distance) {
            distance = hit;
            normal = V.dot(n, d) > 0 ? V.mul(n, -1) : n;
          }
        }
        return { distance, normal };
      }
      function navHit(p, dx, dz) {
        let fraction = 1, edge = null;
        const end = { x: p.x + dx, y: p.y, z: p.z + dz };
        for (const e of candidates(edgeIndex, p, end)) {
          const ex = e.b.x - e.a.x, ez = e.b.z - e.a.z, den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-10) continue;
          const ax = e.a.x - p.x, az = e.a.z - p.z, t = (ax * ez - az * ex) / den, u = (ax * dz - az * dx) / den;
          if (t >= 0 && t <= fraction && u >= 0 && u <= 1 && Math.abs(e.a.y + (e.b.y - e.a.y) * u - p.y) < 0.85) {
            fraction = t;
            edge = e;
          }
        }
        return { fraction, edge };
      }
      function move(p, dx, dz, slide = true) {
        const hit = navHit(p, dx, dz), len = Math.hypot(dx, dz);
        let f = hit.edge ? Math.max(0, hit.fraction - 0.04 / (len || 1)) : 1;
        let x = p.x + dx * f, z = p.z + dz * f, h = sample(x, z, p.y);
        if (!h || Math.abs(h.height - p.y) > 0.8) {
          let lo = 0, hi = f;
          for (let i = 0; i < 12; i++) {
            const m = (lo + hi) / 2, q = sample(p.x + dx * m, p.z + dz * m, p.y);
            if (q && Math.abs(q.height - p.y) <= 0.8) lo = m;
            else hi = m;
          }
          f = Math.max(0, lo - 0.04 / (len || 1));
          x = p.x + dx * f;
          z = p.z + dz * f;
          h = sample(x, z, p.y);
        }
        const result = { x, y: h ? h.height : p.y, z };
        if (hit.edge && slide) {
          const tangent = V.unit({ x: hit.edge.b.x - hit.edge.a.x, y: 0, z: hit.edge.b.z - hit.edge.a.z }), dot = (dx * tangent.x + dz * tangent.z) * (1 - f);
          return move(result, tangent.x * dot, tangent.z * dot, false);
        }
        return result;
      }
      const lastSupport = /* @__PURE__ */ new WeakMap();
      function support(p, yaw) {
        const prev = lastSupport.get(p);
        if (prev && prev.x === p.x && prev.y === p.y && prev.z === p.z && prev.yaw === yaw) return prev.normal;
        const cos = Math.cos(yaw), sin = Math.sin(yaw);
        const points = [], normals = [];
        for (const x of [-1.05, 1.05]) for (const z of [-1.55, 1.55]) {
          const pos = { x: p.x + x * cos + z * sin, y: p.y + 2, z: p.z - x * sin + z * cos }, hit = cast(pos, { x: 0, y: -1, z: 0 }, 4.5);
          let y = pos.y - hit.distance, n = hit.normal;
          if (!n) {
            const f = sample(pos.x, pos.z, p.y);
            if (f) {
              y = f.height;
              n = f.normal;
            }
          }
          if (n && n.y >= 0.65 && Math.abs(y - p.y) <= 1.4) {
            points.push({ ...pos, y });
            normals.push(n);
          }
        }
        let sum = { x: 0, y: 0, z: 0 };
        if (points.length >= 3) for (let a = 0; a < points.length - 2; a++) for (let b = a + 1; b < points.length - 1; b++) for (let c = b + 1; c < points.length; c++) {
          let n = V.cross(V.sub(points[b], points[a]), V.sub(points[c], points[a]));
          if (n.y < 0) n = V.mul(n, -1);
          sum = V.add(sum, n);
        }
        if (V.length(sum) < 1e-5 || V.unit(sum).y < 0.65) sum = normals.reduce(V.add, { x: 0, y: 0, z: 0 });
        const normal = V.length(sum) > 1e-5 ? V.unit(sum) : up;
        lastSupport.set(p, { x: p.x, y: p.y, z: p.z, yaw, normal });
        return normal;
      }
      return { floor: (x, z, y) => sample(x, z, y)?.height ?? null, sample, cast, wallDistance: (o, d, r) => cast(o, d, r).distance, move, support };
    }
    module2.exports = { geometry, V, sphere, capsule };
  }
});

// network/iron.cjs
var require_iron = __commonJS({
  "network/iron.cjs"(exports2, module2) {
    "use strict";
    var titles = ["", "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u0440\u0443\u0431\u0435\u0436", "\u0416\u0435\u043B\u0435\u0437\u043D\u044B\u0439 \u0433\u0438\u0433\u0430\u043D\u0442", "\u041A\u0440\u0430\u0441\u043D\u0430\u044F \u0437\u043E\u043D\u0430", "\u041D\u043E\u0447\u043D\u0430\u044F \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u044F", "\u042D\u0432\u0430\u043A\u0443\u0430\u0446\u0438\u044F"];
    var dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    var center = { x: 0, y: 0, z: 0 };
    var sizes = [null, [4, 3], [4, 3], [6, 6], [4, 6], [4, 4]];
    function setup(r, ctx) {
      const [base, exit] = ctx.bases;
      r.iron = {
        base,
        exit,
        station: 100,
        wave: 1,
        progress: 0,
        scan: 0,
        radius: 64,
        phase: 1,
        control: [0, 0],
        nextPulse: 0,
        beacons: [base, exit]
      };
      r.countdown = 4;
    }
    function size(r, side) {
      if (!r.iron) return 10;
      return sizes[r.operation][side] + (r.operation === 1 && side ? r.iron.wave - 1 : 0);
    }
    function equip(r, b, n) {
      if (!n && b.team === 1 && r.operation === 2)
        Object.assign(b, { id: "warden25", name: "\u0413\u0420\u041E\u041C \u2022 \u041C\u041A-V", hull: "Titan", gun: "Smoky", boss: true, scale: 1.54, botDamage: 1.18 });
      if (n === 1 && !b.team && r.operation === 5)
        Object.assign(b, { id: "medic25", name: "\u0420\u0435\u043C\u043E\u043D\u0442\u043D\u044B\u0439 \u0442\u044F\u0433\u0430\u0447", hull: "Titan", gun: "Smoky", medic: true });
    }
    function spawn(p) {
      if (p.boss || p.medic) {
        p.hp = p.maxHP = p.boss ? 2200 : 2100;
        p.maxSpeed = p.boss ? 5.2 : 4.3;
        p.mass = p.boss ? 5.7 : 3.6;
        p.shield = p.maxShield = p.medic ? 300 : 0;
      }
    }
    function finish(r, win) {
      r.finished = true;
      r.projectiles.length = 0;
      r.scores = win ? [1, 0] : [0, 1];
    }
    function goal(r, b, players, seen, goal2) {
      const i = r.iron, ally = !b.team, hero = players.find((p) => !p.bot);
      if (!i) return goal2;
      switch (r.operation) {
        case 1:
          return ally && seen && dist(seen, i.base) < 19 ? seen : i.base;
        case 2: {
          const boss = r.players.get("warden25");
          if (!boss) return goal2;
          if (b.boss) return seen && dist(seen, b) < 13 ? b : seen || i.base;
          return ally ? boss : dist(boss, b) > 12 ? boss : seen || i.base;
        }
        case 3:
          return dist(b, center) > i.radius * 0.77 ? center : seen && dist(seen, center) < i.radius ? seen : center;
        case 4:
          return ally ? seen || i.beacons[i.scan] || i.exit : seen || i.beacons[i.scan] || i.exit;
        case 5: {
          const truck = r.players.get("medic25");
          if (!truck) return goal2;
          if (b.medic) return hero?.hp > 0 && dist(hero, b) <= 18 ? i.exit : b;
          if (ally) return seen || i.exit;
          if (seen && dist(truck, b) < 16) return b;
          return { x: truck.x + (b.botIndex % 2 ? 9 : -9), y: truck.y, z: truck.z + (b.botIndex % 3 ? 9 : -9) };
        }
      }
      return goal2;
    }
    function advance(r, ctx, dt) {
      const i = r.iron, all = [...r.players.values()], live = all.filter((p) => p.hp > 0), hero = all.find((p) => !p.bot);
      if (!hero) return;
      const foes = live.filter((p) => p.team === 1);
      switch (r.operation) {
        case 1: {
          const breach = foes.filter((p) => dist(p, i.base) < 7).length;
          i.station = Math.max(0, i.station - breach * dt * 1.65);
          if (i.station <= 0) return finish(r, false);
          if (!foes.length && all.some((p) => p.team)) {
            if (i.wave >= 3) return finish(r, true);
            i.wave++;
            for (const p of all) if (p.team) {
              p.respawn = 0;
              ctx.sim.spawn(p, r);
            }
          }
          break;
        }
        case 2: {
          const b = r.players.get("warden25");
          if (!b) break;
          if (b.hp <= 0) return finish(r, true);
          i.phase = b.hp > b.maxHP * 0.6 ? 1 : b.hp > b.maxHP * 0.25 ? 2 : 3;
          b.maxSpeed = 4 + i.phase;
          b.botDamage = 1 + i.phase * 0.17;
          if (i.phase > 1 && r.elapsed >= i.nextPulse) {
            i.nextPulse = r.elapsed + (i.phase === 2 ? 10 : 6);
            for (const t of live) if (!t.team && dist(b, t) < 12 && ctx.sim.visiblePoint(b, { ...t, y: t.y + 1 })) {
              const d = Math.max(0.1, dist(t, b));
              ctx.sim.damage(r, t, b, 35, { x: (t.x - b.x) / d, y: 0, z: (t.z - b.z) / d });
              t.slowUntil = r.elapsed + 1.4;
            }
          }
          break;
        }
        case 3: {
          i.radius = Math.max(10, 64 - r.elapsed * 0.41);
          const count = [0, 0];
          for (const p of live) {
            const d = dist(p, center);
            if (d <= i.radius) {
              count[p.team]++;
              continue;
            }
            p.lastHit = r.elapsed;
            p.hp = Math.max(0, p.hp - dt * Math.min(24, 5 + (d - i.radius) * 0.8));
            if (!p.hp) {
              p.deaths++;
              p.fire = false;
              p.respawn = 3;
              p.speed = 0;
            }
          }
          if (count[0] !== count[1]) i.control[Number(count[1] > count[0])] += dt;
          if (Math.max(...i.control) >= 55 || r.elapsed >= 179.9) return finish(r, i.control[0] > i.control[1]);
          break;
        }
        case 4:
          if (hero.hp > 0 && dist(hero, i.beacons[i.scan]) < 6) i.progress += dt;
          else i.progress = Math.max(0, i.progress - dt * 0.6);
          if (i.progress >= 4) {
            i.scan++;
            i.progress = 0;
            if (i.scan === 2) return finish(r, true);
          }
          break;
        case 5: {
          const truck = r.players.get("medic25");
          if (!truck) break;
          if (truck.hp <= 0) return finish(r, false);
          if (dist(truck, i.exit) < 6 && hero.hp > 0 && dist(hero, truck) <= 18) return finish(r, true);
          if (hero.hp > 0 && dist(hero, truck) < 9) {
            hero.hp = Math.min(hero.maxHP, hero.hp + dt * 6);
            truck.hp = Math.min(truck.maxHP, truck.hp + dt * 7);
          }
          break;
        }
      }
      if (r.elapsed >= 179.9) finish(r, false);
    }
    function packet(r, p) {
      const i = r.iron, operation = r.operation;
      if (!i) return {};
      let waypoint = i.base, task = "", report = "", radius = 0;
      const pct = (t) => t ? Math.ceil(t.hp * 100 / t.maxHP) : 0;
      if (operation === 1) {
        task = "\u0417\u0430\u0449\u0438\u0442\u0438\u0442\u0435 \u0441\u0442\u0430\u043D\u0446\u0438\u044E";
        report = "\u0412\u043E\u043B\u043D\u0430 " + i.wave + "/3 \xB7 " + Math.ceil(i.station) + "%";
      }
      if (operation === 2) {
        const b = r.players.get("warden25");
        waypoint = b || i.exit;
        report = "\u0424\u0430\u0437\u0430 " + i.phase + " \xB7 " + pct(b) + "%";
        task = i.phase > 1 && b && dist(b, p) < 12 ? "\u041E\u0442\u043E\u0439\u0434\u0438\u0442\u0435 \u043E\u0442 \u0431\u043E\u0441\u0441\u0430" : "\u0423\u043D\u0438\u0447\u0442\u043E\u0436\u044C\u0442\u0435 \u0413\u0440\u043E\u043C";
      }
      if (operation === 3) {
        waypoint = center;
        radius = i.radius;
        task = "\u0412 \u043A\u0440\u0443\u0433 \u2022 R " + Math.ceil(radius) + " \u043C";
        report = i.control.map(Math.floor).join(" : ") + " / 55";
      }
      if (operation === 4) {
        task = "\u041C\u0430\u044F\u043A " + Math.min(2, i.scan + 1) + "/2";
        waypoint = i.beacons[i.scan] || i.exit;
        report = "\u0412\u0437\u043B\u043E\u043C " + Math.floor(i.progress * 25) + "%";
      }
      if (operation === 5) {
        const t = r.players.get("medic25");
        waypoint = t || i.base;
        task = t && dist(t, p) <= 18 ? "\u041F\u0440\u0438\u043A\u0440\u044B\u0432\u0430\u0439\u0442\u0435 \u0442\u044F\u0433\u0430\u0447" : "\u041A \u0442\u044F\u0433\u0430\u0447\u0443 \u2022 \u0434\u043E 18 \u043C";
        report = pct(t) + "% \xB7 " + Math.ceil(dist(waypoint, i.exit)) + " \u043C \u0434\u043E \u0432\u044B\u0445\u043E\u0434\u0430";
      }
      return { operation, title: titles[operation], waypoint: { x: waypoint.x, y: waypoint.y, z: waypoint.z }, task, report, radius };
    }
    module2.exports = { setup, size, equip, spawn, finish, goal, advance, packet };
  }
});

// network/titans.cjs
var require_titans = __commonJS({
  "network/titans.cjs"(exports2, module2) {
    "use strict";
    var ATLAS = 8;
    var TEAM_SIZE = 6;
    var WALKER = 1;
    var HEAVY = 2;
    var valid = (rig) => rig === WALKER || rig === HEAVY;
    function equipBot(bot, team) {
      const walkers = team.filter((p) => p.rig === WALKER).length;
      bot.rig = 2 * walkers <= team.length ? WALKER : HEAVY;
      bot.name = (bot.rig === WALKER ? "\u0428\u0430\u0433\u043E\u0445\u043E\u0434 " : "\u0422\u044F\u0436\u0451\u043B\u044B\u0439 ") + bot.botIndex;
    }
    function spawn(p) {
      if (p.rig === HEAVY) {
        p.hp = p.maxHP = Math.round(p.maxHP * 1.55);
        p.maxSpeed *= 0.8;
        p.mass *= 1.45;
      } else {
        p.maxSpeed *= 1.12;
        p.mass *= 0.85;
      }
      p.repair = 0;
      p.repairSupply = p.maxHP * 0.25;
    }
    function drones(room, dt) {
      for (const p of room.players.values()) {
        p.repair = 0;
        if (p.hp <= 0 || p.hp >= p.maxHP || p.disconnectedUntil || p.falling || p.flight || p.jump || p.flipped || p.carrier || p.empUntil > room.elapsed || room.elapsed - p.lastHit < 5 || p.repairSupply <= 0) continue;
        const amount = Math.min(p.maxHP * 0.02 * dt, p.maxHP - p.hp, p.repairSupply);
        p.hp = Math.min(p.maxHP, p.hp + amount);
        p.repairSupply -= amount;
        p.repair = 1;
      }
    }
    module2.exports = { ATLAS, TEAM_SIZE, WALKER, HEAVY, valid, equipBot, spawn, drones };
  }
});

// network/combat-modules.cjs
var require_combat_modules = __commonJS({
  "network/combat-modules.cjs"(exports2, module2) {
    var cooldown = [18, 24, 30, 35, 28, 22, 28, 25, 16, 20, 30, 32, 35, 24, 28, 0, 0];
    var duration = [15, 7, 4, 1, 1, 6, 8, 8, 25, 10, 4, 7, 15, 6, 25, 0, 0];
    var active = (p, id, now) => (p.moduleEnds?.[id] || 0) > now;
    var power = (p, id) => 1 + 0.1 * ((p.moduleLevels?.[id] || 1) - 1);
    var damageScale = (p, now) => active(p, 7, now) ? 1 + 0.3 * power(p, 7) : 1;
    var reduction = (p, now) => (p.moduleSlots?.[5] === 16 ? 1 - 0.05 * power(p, 16) : 1) * (active(p, 6, now) ? 1 - 0.4 * power(p, 6) : 1) * (active(p, 11, now) ? 0.65 : 1);
    var reload = (p, now) => (p.moduleSlots?.[4] === 15 ? 1 - 0.05 * power(p, 15) : 1) * (active(p, 13, now) ? 0.5 : 1);
    function createModules(map, damage) {
      let serial = 0;
      const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
      const clear = (a, b) => {
        const o = { x: a.x, y: a.y + 1, z: a.z }, v = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, d = Math.hypot(v.x, v.y, v.z);
        return d < 0.01 || map.cast(o, { x: v.x / d, y: v.y / d, z: v.z / d }, d).distance >= d - 0.1;
      };
      function activate(room, p, slot) {
        if (!room.started || room.finished || p.hp <= 0 || !Number.isInteger(slot) || slot < 0 || slot > 3 || !p.moduleSlots) return false;
        const id = p.moduleSlots[slot], now = room.elapsed, k = power(p, id);
        p.moduleReady ??= Array(17).fill(0);
        p.moduleEnds ??= Array(17).fill(0);
        if (!Number.isInteger(id) || id < 0 || id >= 15 || p.moduleReady[id] > now) return false;
        if ([0, 8, 12, 14].includes(id)) {
          room.devices ??= [];
          if (room.devices.length >= 64 || room.devices.filter((d) => d.owner === p.id).length >= 8) return false;
          const position = map.move(p, -Math.sin(p.yaw) * 3, -Math.cos(p.yaw) * 3);
          room.devices.push({ id: String(++serial), kind: id, owner: p.id, ...position, expires: now + duration[id] * k, next: 0, power: k });
        } else if (id === 3) p.hp = Math.min(p.maxHP, p.hp + p.maxHP * 0.35 * k);
        else if (id === 4) p.shield = Math.min(p.maxShield, p.shield + p.maxShield * 0.6 * k);
        else if (id === 10) {
          for (const target of room.players.values()) if (target !== p && (!room.teamBattle && room.solo === void 0 || target.team !== p.team) && target.hp > 0 && distance(p, target) < 18 && clear(p, target)) target.empUntil = now + 4 * k;
        }
        if (id === 13) p.cooldown = 0;
        p.moduleReady[id] = now + cooldown[id] / k;
        p.moduleEnds[id] = now + duration[id] * k;
        return true;
      }
      function tick(room, dt) {
        const now = room.elapsed;
        room.devices ??= [];
        for (let i = room.devices.length - 1; i >= 0; i--) {
          const device = room.devices[i], owner = room.players.get(device.owner);
          if (!owner || device.expires <= now) {
            room.devices.splice(i, 1);
            continue;
          }
          let target = null, best = device.kind === 12 ? 30 : device.kind === 0 ? 100 : 4;
          for (const p of room.players.values()) {
            if (p === owner || (room.teamBattle || room.solo !== void 0) && p.team === owner.team || p.hp <= 0 || active(p, 1, now)) continue;
            const d = distance(device, p);
            if (d < best && clear(device, p)) {
              best = d;
              target = p;
            }
          }
          if (!target) continue;
          if (device.kind === 0 && best > 3.5) {
            const dx = target.x - device.x, dz = target.z - device.z;
            Object.assign(device, map.move(device, dx / best * 11 * dt, dz / best * 11 * dt));
            continue;
          }
          if (device.kind === 12) {
            if (now < device.next) continue;
            device.next = now + 1;
            damage(room, target, owner, 18 * device.power, { x: target.x - device.x, y: 0, z: target.z - device.z });
            room.shots.push({ id: owner.id, gun: "Smoky", a: { x: device.x, y: device.y + 1, z: device.z }, b: { x: target.x, y: target.y + 1, z: target.z }, impact: true, device: true });
            continue;
          }
          for (const p of room.players.values()) if (p !== owner && (!room.teamBattle && room.solo === void 0 || p.team !== owner.team) && p.hp > 0 && distance(device, p) < 7 && clear(device, p)) {
            if (device.kind === 14) p.slowUntil = now + 5 * device.power;
            else damage(room, p, owner, 100 * device.power * (1 - 0.7 * distance(device, p) / 7), { x: p.x - device.x, y: 0, z: p.z - device.z });
          }
          room.shots.push({ id: owner.id, gun: "Smoky", a: device, b: device, impact: true, impactOnly: true });
          room.devices.splice(i, 1);
        }
      }
      return { activate, tick };
    }
    module2.exports = { createModules, active, power, damageScale, reduction, reload };
  }
});

// network/equipment-series.cjs
var require_equipment_series = __commonJS({
  "network/equipment-series.cjs"(exports2, module2) {
    "use strict";
    var hulls2 = ["H01", "H02", "H03", "H04", "H05", "H06"];
    var guns2 = ["T01", "T02", "T03", "T04", "T05", "T06"];
    var weaponBase = (id) => ({ T01: "Smoky", T02: "Twins", T03: "Railgun", T04: "Firebird", T05: "M65 Vulcan", T06: "Twins" })[id] || id;
    module2.exports = { hulls: hulls2, guns: guns2, weaponBase };
  }
});

// network/mobility.cjs
var require_mobility = __commonJS({
  "network/mobility.cjs"(exports2, module2) {
    "use strict";
    var { V } = require_geometry();
    var { active } = require_combat_modules();
    var { weaponBase } = require_equipment_series();
    var { ATLAS } = require_titans();
    var skills = ["jump", "shield", "emp", "drone"];
    var cooldowns = [7, 16, 18, 22];
    var rad = Math.PI / 180;
    var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    var approach = (from, to, delta) => from + clamp(to - from, -delta, delta);
    var alive = (r, p) => r.started && !r.finished && p.hp > 0 && !p.disconnectedUntil && !p.flight && !p.falling;
    function spawn(p) {
      p.skillReady ??= [0, 0, 0, 0];
      p.barrierUntil = p.pulseUntil = p.combatUntil = p.empSafe = 0;
      p.perch = null;
      p.roll = p.nose = p.throttle = p.tiltVelocity = 0;
      p.flipped = false;
      p.flipLock = 0;
    }
    function packet(r, p, viewer) {
      const remaining = (end) => Math.max(0, (end || 0) - r.elapsed);
      const effect = (end) => p.hp > 0 && !r.finished ? remaining(end) : 0;
      return {
        rig: p.rig,
        repair: r.finished ? 0 : p.repair,
        roll: p.roll,
        nose: p.nose,
        jet: !!(p.hp > 0 && p.jump?.jet),
        flipped: !!(p.hp > 0 && p.flipped),
        barrier: effect(p.barrierUntil),
        emp: effect(p.empUntil),
        pulse: effect(p.pulseUntil),
        combatDrone: effect(p.combatUntil),
        skillLocked: p === viewer ? !!(p.falling || p.flight) : void 0,
        skillCooldowns: p === viewer ? p.skillReady?.map(remaining) : void 0
      };
    }
    function recover(r, p) {
      p.flipped = false;
      p.roll = p.nose = p.tiltVelocity = 0;
      p.flipLock = r.elapsed + 2;
    }
    function launch(p, velocity, boost) {
      const forward = p.speed + Math.sign(p.drive) * boost;
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
      p.jump = { jet: true, velocity, vx: s * forward + c * p.driftSpeed, vz: c * forward - s * p.driftSpeed };
      p.perch = null;
    }
    function pulse(r, p, map) {
      p.pulseUntil = r.elapsed + 0.8;
      for (const t of r.players.values()) {
        if (t === p || t.team === p.team || !alive(r, t) || t.protectedUntil > r.elapsed || t.empSafe > r.elapsed) continue;
        const delta = V.sub(t, p), d = V.length(delta);
        if (d > 18 || map.cast({ x: p.x, y: p.y + 1, z: p.z }, V.unit(delta), d).distance < d - 0.01) continue;
        t.empUntil = Math.max(t.empUntil || 0, r.elapsed + 3);
        t.empSafe = t.empUntil + 3;
        t.barrierUntil = t.combatUntil = 0;
        t.charge = 0;
        t.charging = false;
      }
    }
    function use(r, p, ctx, skill) {
      const slot = skills.indexOf(skill);
      if (r.atlas !== ATLAS || slot < 0 || !alive(r, p) || r.players.get(p.id) !== p || p.empUntil > r.elapsed || p.skillReady[slot] > r.elapsed || p.flipped && slot !== 0) return false;
      switch (skill) {
        case "jump":
          if (p.jump) return false;
          if (p.flipped) recover(r, p);
          else launch(p, 16, 5);
          break;
        case "shield":
          p.barrierUntil = r.elapsed + 4;
          break;
        case "emp":
          pulse(r, p, ctx.map);
          break;
        case "drone":
          p.combatUntil = r.elapsed + 9;
          p.nextBurst = r.elapsed;
          break;
      }
      p.skillReady[slot] = r.elapsed + cooldowns[slot];
      return true;
    }
    function drones(r, trace, damage) {
      for (const p of r.players.values()) {
        if (!(p.combatUntil > r.elapsed) || p.nextBurst > r.elapsed || !alive(r, p) || p.empUntil > r.elapsed || p.flipped) continue;
        p.nextBurst = r.elapsed + 0.75;
        const a = { x: p.x, y: p.y + 3.5, z: p.z };
        let range = 26, target = null;
        for (const t2 of r.players.values()) {
          if (t2 === p || p.team === t2.team || !alive(r, t2) || active(t2, 1, r.elapsed) || t2.protectedUntil > r.elapsed) continue;
          const delta = V.sub({ x: t2.x, y: t2.y + 1, z: t2.z }, a), distance = V.length(delta);
          if (distance >= range || distance < 0.01) continue;
          const dir2 = V.unit(delta), hit = trace(r, a, dir2, distance, p);
          if (hit.victim === t2) {
            target = { t: t2, dir: dir2, b: hit.point };
            range = distance;
          }
        }
        if (!target) continue;
        const { t, dir, b } = target;
        damage(r, t, p, 14 * (p.botDamage || 1), dir, true);
        r.shots.push({ id: p.id, gun: "Smoky", a, b, impact: true, device: true, drone: true });
      }
    }
    function grip(sector, x) {
      const a = Math.abs(x);
      if (sector === 1) return 0.56 + 0.27 * clamp((a - 10) / 8, 0, 1);
      if (sector === 2) return 0.94 - 0.29 * clamp((a - 28) / 16, 0, 1);
      return sector === 3 ? 0.74 : 1;
    }
    function recoil(p, d) {
      const base = weaponBase(p.gun);
      const kick = (base === "Railgun" ? 5.8 : base === "Smoky" ? 3.4 : base === "Twins" ? 0.65 : 0.16) / Math.sqrt(p.mass);
      if (!p.jump && d.y < -0.34 && (base === "Smoky" || base === "Railgun")) launch(p, 6, 0);
      if (p.jump) {
        const j = p.jump;
        j.vx -= d.x * kick;
        j.vz -= d.z * kick;
        j.velocity = clamp(j.velocity - d.y * kick, -32, 19);
      } else {
        p.impact.x -= d.x * kick * 0.42;
        p.impact.z -= d.z * kick * 0.42;
      }
      p.nose += kick * 0.8;
    }
    function tip(r, p, dir, impulse) {
      if (!r.started || p.flipped || p.flight || p.falling || p.jump || p.flipLock > r.elapsed) return;
      const side = (dir.x * Math.cos(p.yaw) - dir.z * Math.sin(p.yaw)) * impulse;
      p.tiltVelocity = clamp(p.tiltVelocity - side * 21, -140, 140);
      if (Math.abs(side) < 4.9 || p.barrierUntil > r.elapsed || p.protectedUntil > r.elapsed) return;
      p.flipped = true;
      p.tipSign = -Math.sign(side);
      p.recovery = 0;
      p.speed = p.driftSpeed = p.throttle = p.turnSpeed = p.charge = 0;
      p.charging = false;
    }
    function suspension(r, p, dt, oldSpeed) {
      if (p.flipped) {
        if (p.recovery === 0 && Math.abs(p.roll) < 180) {
          p.roll = approach(p.roll, p.tipSign * 180, 480 * dt);
        } else {
          p.recovery += dt * (Math.max(Math.abs(p.drive), Math.abs(p.turn)) > 0.2 ? 1.4 : 0.28);
          p.roll = p.tipSign * 180 * (1 - clamp((p.recovery - 0.55) / 0.45, 0, 1));
          if (p.recovery >= 1) recover(r, p);
        }
        return;
      }
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw), n = p.normal;
      const bank = -Math.atan2(n.x * c - n.z * s, n.y) / rad;
      const lean = bank + clamp(p.turnSpeed * rad * p.speed * 0.74 / Math.sqrt(p.mass), -10, 10);
      p.tiltVelocity += (lean - p.roll) * 85 * dt;
      p.tiltVelocity *= Math.exp(-12 * dt);
      p.roll = clamp(p.roll + p.tiltVelocity * dt, -28, 28);
      const pitch = -Math.atan2(n.x * s + n.z * c, n.y) / rad + clamp((p.speed - oldSpeed) * 0.54 / dt, -6, 5);
      p.nose += (pitch - p.nose) * (1 - Math.exp(-8 * dt));
    }
    function collision(r, p, q, n, closing) {
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
      closing -= V.dot(n, q.impact) + q.driftSpeed * (Math.cos(q.yaw) * n.x - Math.sin(q.yaw) * n.z);
      if (closing <= 0) return;
      const impulse = 1.1 * closing * p.mass * q.mass / (p.mass + q.mass);
      p.speed -= (s * n.x + c * n.z) * impulse / p.mass;
      p.driftSpeed = clamp(p.driftSpeed - (c * n.x - s * n.z) * impulse / p.mass, -5, 5);
      const kick = impulse / q.mass;
      q.impact = V.add(q.impact, V.mul(n, kick));
      if (V.length(q.impact) > 7) q.impact = V.mul(V.unit(q.impact), 7);
      tip(r, q, n, kick);
      tip(r, p, n, -impulse / p.mass);
    }
    var baseY = 240;
    function bounds(map, x, z, y) {
      let floor = map.floor(x, z, y), ceiling = Infinity, blocked = false, perch = null;
      function check(t) {
        if (Math.abs(x - t[0]) > t[2] / 2 + 1.75 || Math.abs(z - t[1]) > t[3] / 2 + 1.75) return;
        const bottom = baseY + t[6], top = bottom + t[5];
        if (y >= top - 1e-3) {
          if (floor == null || top > floor) {
            floor = top;
            perch = t;
          }
        } else if (y + 2.2 <= bottom + 1e-3) ceiling = Math.min(ceiling, bottom - 2.2);
        else blocked = true;
      }
      for (const t of map.blocks || []) check(t);
      for (const t of map.roofs || []) check(t);
      if (floor != null && floor > y + 0.81) blocked = true;
      return { floor, ceiling, blocked, perch };
    }
    function move(map, p, dx, dz) {
      if (!p.perch) return map.move(p, dx, dz);
      for (const [x, z] of [[p.x + dx, p.z + dz], [p.x + dx, p.z], [p.x, p.z + dz]]) {
        const b = bounds(map, x, z, p.y);
        if (b.blocked) continue;
        if (b.floor == null || b.floor < p.y - 0.81) {
          launch(p, 0, 0);
          return { x, y: p.y, z };
        }
        p.perch = b.perch;
        return { x, y: b.floor, z };
      }
      return { x: p.x, y: p.y, z: p.z };
    }
    function air(r, p, map, dt) {
      const j = p.jump, gravity = r.sector === 3 ? 17 : 25;
      p.turnSpeed = approach(p.turnSpeed, 38 * p.turn, dt * 112);
      const heading = p.yaw + p.turnSpeed * rad * dt, s = Math.sin(heading), c = Math.cos(heading);
      p.yaw = Math.atan2(s, c);
      j.vx += p.impact.x + s * p.drive * dt * 2;
      j.vz += p.impact.z + c * p.drive * dt * 2;
      p.impact = { x: 0, y: 0, z: 0 };
      const limit = Math.min(1, 24 / (Math.hypot(j.vx, j.vz) || 1));
      j.vx *= limit;
      j.vz *= limit;
      const x = p.x + j.vx * dt, z = p.z + j.vz * dt;
      if (!bounds(map, x, p.z, p.y).blocked) p.x = x;
      else j.vx = 0;
      const b = bounds(map, p.x, z, p.y);
      if (!b.blocked) p.z = z;
      else j.vz = 0;
      const support = b.blocked ? bounds(map, p.x, p.z, p.y) : b;
      p.y += dt * (j.velocity - 0.5 * gravity * dt);
      j.velocity -= gravity * dt;
      if (p.y >= support.ceiling) {
        p.y = support.ceiling;
        j.velocity = Math.min(0, j.velocity);
      }
      p.speed = j.vx * s + j.vz * c;
      p.driftSpeed = clamp(j.vx * c - j.vz * s, -5, 5);
      p.roll *= Math.exp(-3 * dt);
      p.nose = clamp(j.velocity * 0.7, -14, 14);
      if (support.floor != null && p.y <= support.floor) {
        p.y = support.floor;
        p.perch = support.perch;
        p.jump = null;
        p.padReady = r.elapsed + 0.35;
      } else if (support.floor == null && p.y < baseY) {
        p.jump = null;
        p.falling = dt;
      }
    }
    module2.exports = { spawn, packet, use, drones, grip, recoil, tip, suspension, collision, move, air };
  }
});

// network/progression.cjs
var require_progression = __commonJS({
  "network/progression.cjs"(exports2, module2) {
    "use strict";
    var titles = [
      ["\u041A\u0443\u0440\u0441\u0430\u043D\u0442", "Cadet"],
      ["\u0420\u044F\u0434\u043E\u0432\u043E\u0439", "Private"],
      ["\u0415\u0444\u0440\u0435\u0439\u0442\u043E\u0440", "Corporal"],
      ["\u0421\u0435\u0440\u0436\u0430\u043D\u0442", "Sergeant"],
      ["\u0421\u0442\u0430\u0440\u0448\u0438\u043D\u0430", "Sergeant Major"],
      ["\u041F\u0440\u0430\u043F\u043E\u0440\u0449\u0438\u043A", "Ensign"],
      ["\u041B\u0435\u0439\u0442\u0435\u043D\u0430\u043D\u0442", "Lieutenant"],
      ["\u041A\u0430\u043F\u0438\u0442\u0430\u043D", "Captain"],
      ["\u041C\u0430\u0439\u043E\u0440", "Major"],
      ["\u041F\u043E\u0434\u043F\u043E\u043B\u043A\u043E\u0432\u043D\u0438\u043A", "Lt. Colonel"],
      ["\u041F\u043E\u043B\u043A\u043E\u0432\u043D\u0438\u043A", "Colonel"],
      ["\u041A\u043E\u043C\u0431\u0440\u0438\u0433", "Brigadier"],
      ["\u0413\u0435\u043D\u0435\u0440\u0430\u043B", "General"],
      ["\u041C\u0430\u0440\u0448\u0430\u043B", "Marshal"],
      ["\u041A\u043E\u043C\u0430\u043D\u0434\u043E\u0440", "Commander"],
      ["\u0410\u0432\u0430\u043D\u0433\u0430\u0440\u0434", "Vanguard"],
      ["\u0425\u0440\u0430\u043D\u0438\u0442\u0435\u043B\u044C", "Guardian"],
      ["\u0412\u0435\u0442\u0435\u0440\u0430\u043D", "Veteran"],
      ["\u0427\u0435\u043C\u043F\u0438\u043E\u043D", "Champion"],
      ["\u0421\u0442\u0430\u043B\u044C\u043D\u043E\u0439 \u0441\u0442\u0440\u0430\u0436", "Steel Warden"]
    ];
    function threshold(index) {
      return 100 * index + 25 * index * (index - 1) / 2;
    }
    function rank(xp = 0) {
      const total = Number.isSafeInteger(xp) && xp > 0 ? xp : 0;
      let index = 0;
      while (index + 1 < titles.length && total >= threshold(index + 1)) index++;
      const [ru, en] = titles[index];
      return { level: index + 1, ru, en, xp: total, start: threshold(index), next: index + 1 < titles.length ? threshold(index + 1) : 0 };
    }
    function award(room, p, amount, category) {
      if (!room.started || room.finished || room.closed || room.practice || room.solo === 7 || p.bot || !p.accountId) return;
      p[category] = (p[category] || 0) + amount;
      p.matchXP = (p.matchXP || 0) + amount;
    }
    function track(room, victim, attacker, lost) {
      if (!(lost > 0) || attacker === victim) return;
      const ledger = victim.contributions ??= /* @__PURE__ */ new Map();
      ledger.set(attacker.id, (ledger.get(attacker.id) || 0) + lost);
      if (victim.hp > 0) return;
      award(room, attacker, 10, "killXP");
      for (const [id, hp] of ledger) {
        const p = room.players.get(id);
        if (!p || p === attacker) continue;
        p.assists = (p.assists || 0) + 1;
        award(room, p, Math.min(7, Math.ceil(7 * hp / victim.maxHP)), "assistXP");
      }
      ledger.clear();
    }
    function settle(p, result) {
      const earned = result.matchXP || 0;
      result.startXP = p.xp || 0;
      p.xp = result.startXP + earned;
      result.xpAward = earned;
      p.assists = (p.assists || 0) + (result.assists || 0);
      p.captures = (p.captures || 0) + (result.captures || 0);
    }
    function packet(room, p) {
      if (!p?.accountId || p.bot) return;
      const awarded = p.xpAward || 0, earned = p.matchXP || 0;
      return {
        ...rank((p.startXP || 0) + (room.finished ? awarded : earned)),
        earned,
        awarded,
        captures: p.captures || 0,
        killXP: p.killXP || 0,
        assistXP: p.assistXP || 0,
        pointXP: p.pointXP || 0
      };
    }
    module2.exports = { rank, award, track, settle, packet };
  }
});

// network/developer.cjs
var require_developer = __commonJS({
  "network/developer.cjs"(exports2, module2) {
    "use strict";
    function permitted(account, room) {
      return !!account && !(account.bannedUntil > Date.now()) && !!room && !room.finished;
    }
    function destination(map, room, p, target) {
      if (!target || !["x", "y", "z"].every((k) => Number.isFinite(target[k]) && Math.abs(target[k]) <= 1e4)) return null;
      const floor = map.sample(target.x, target.z, target.y);
      if (!floor || Math.abs(floor.height - target.y) > 2 || floor.normal.y < 0.65) return null;
      const point = { x: target.x, y: floor.height, z: target.z };
      if ([...room.players.values()].some((q) => q !== p && q.hp > 0 && Math.abs(q.y - point.y) < 3 && Math.hypot(q.x - point.x, q.z - point.z) < 6)) return null;
      for (const x of [-1.6, 0, 1.6]) for (const z of [-2.3, 0, 2.3]) {
        const dx = x * Math.cos(p.yaw) + z * Math.sin(p.yaw), dz = -x * Math.sin(p.yaw) + z * Math.cos(p.yaw);
        const h = map.floor(point.x + dx, point.z + dz, point.y);
        if (h === null || Math.abs(h - point.y) > 0.8) return null;
        const length = Math.hypot(dx, dz);
        if (length && map.cast({ x: point.x, y: point.y + 1.1, z: point.z }, { x: dx / length, y: 0, z: dz / length }, length + 0.35, 0.25).distance < length + 0.35) return null;
        if (map.cast({ x: point.x + dx, y: point.y + 0.3, z: point.z + dz }, { x: 0, y: 1, z: 0 }, 2.2, 0.2).distance < 2.2) return null;
      }
      return point;
    }
    function command(account, room, p, m, map, now) {
      if (!permitted(account, room) || !room.started) return { ok: false, message: "\u0414\u043E\u0436\u0434\u0438\u0442\u0435\u0441\u044C \u043D\u0430\u0447\u0430\u043B\u0430 \u0431\u043E\u044F." };
      if (p.hp <= 0 || p.jump || now < (p.devNext || 0)) return { ok: false, message: "\u0414\u043E\u0436\u0434\u0438\u0442\u0435\u0441\u044C \u043F\u0440\u0438\u0437\u0435\u043C\u043B\u0435\u043D\u0438\u044F \u0438\u043B\u0438 \u043F\u0435\u0440\u0435\u0437\u0430\u0440\u044F\u0434\u043A\u0438 \u043A\u043E\u043C\u0430\u043D\u0434\u044B." };
      if (m.action === "jump") {
        p.jump = { ground: p.y, velocity: 8 };
        p.speed = p.turnSpeed = p.drive = p.turn = 0;
        p.fire = false;
      } else if (m.action === "teleport") {
        const next = destination(map, room, p, m.point);
        if (!next) return { ok: false, message: "\u0422\u043E\u0447\u043A\u0430 \u0437\u0430\u043D\u044F\u0442\u0430 \u0438\u043B\u0438 \u043D\u0430\u0445\u043E\u0434\u0438\u0442\u0441\u044F \u0432\u043D\u0435 \u043F\u0440\u043E\u0435\u0437\u0436\u0435\u0439 \u043F\u043E\u0432\u0435\u0440\u0445\u043D\u043E\u0441\u0442\u0438." };
        Object.assign(p, next, { speed: 0, turnSpeed: 0, drive: 0, turn: 0, fire: false, charge: 0, charging: false, impact: { x: 0, y: 0, z: 0 } });
        p.warp = (p.warp || 0) + 1;
      } else return { ok: false, message: "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043A\u043E\u043C\u0430\u043D\u0434\u0430." };
      p.devNext = now + 1500;
      return { ok: true, message: m.action === "jump" ? "\u041F\u0440\u044B\u0436\u043E\u043A" : "\u0422\u0435\u043B\u0435\u043F\u043E\u0440\u0442 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D" };
    }
    function step(p, map, dt) {
      const jump = p.jump;
      if (!jump) return false;
      jump.velocity -= 18 * dt;
      let dy = jump.velocity * dt;
      if (dy > 0) {
        for (const x of [-1.6, 0, 1.6]) for (const z of [-2.3, 0, 2.3]) {
          const hit = map.cast({ x: p.x + x, y: p.y + 2.2, z: p.z + z }, { x: 0, y: 1, z: 0 }, dy + 0.1, 0.08);
          if (hit.distance < dy + 0.1) {
            dy = Math.max(0, hit.distance - 0.1);
            jump.velocity = 0;
          }
        }
      }
      p.y += dy;
      p.speed = p.turnSpeed = 0;
      p.fire = false;
      if (p.y <= jump.ground) {
        p.y = jump.ground;
        p.jump = null;
      }
      return true;
    }
    module2.exports = { permitted, destination, command, step };
  }
});

// network/control-points.cjs
var require_control_points = __commonJS({
  "network/control-points.cjs"(exports2, module2) {
    "use strict";
    var { award } = require_progression();
    var radius = 8;
    var goal = 100;
    var { destination } = require_developer();
    var layouts = {
      AuroraBattle: [[-32, 1], [0, 0], [32, -1]],
      GlacierBattle: [[-32, -2], [0, 0], [32, 2]],
      SandboxBattle: [[-24, 10], [0, 0], [30, -8]],
      FoundryBattle: [[-30, 12], [0, 0], [30, 12]],
      PolarBattle: [[-32, 0], [0, 0], [32, 0]],
      RuinsBattle: [[-32, -3], [0, 0], [32, 3]],
      ForestBattle: [[-32, 3], [0, 0], [32, -3]],
      VolcanoBattle: [[-32, 0], [0, 0], [32, 0]],
      PortBattle: [[-32, -1], [0, 0], [32, 1]],
      HeliosBattle: [[-32, -2], [0, 0], [32, 2]],
      LockBattle: [[-32, 2], [0, 0], [32, -2]],
      PripyatBattle: [[-32, -1], [0, 0], [32, 1]],
      StationBattle: [[-32, -2], [0, 0], [32, 2]],
      BreakwaterBattle: [[-32, 2], [0, 0], [32, -2]],
      MesaBattle: [[-32, -1], [0, 0], [32, 1]],
      ChernobylBattle: [[-32, 1], [0, 0], [32, -1]],
      NeonBattle: [[-32, 3], [0, 0], [32, -3]],
      QuarryBattle: [[-24, -18], [0, 0], [24, 14]]
    };
    var sites = /* @__PURE__ */ new WeakMap();
    function captureSites(map, name) {
      if (!sites.has(map)) sites.set(map, /* @__PURE__ */ new Map());
      const cache = sites.get(map);
      if (cache.has(name)) return cache.get(name);
      const empty = { players: /* @__PURE__ */ new Map() }, tank = { yaw: 0 };
      const offsets = [];
      for (let x = -8; x <= 8; x += 2) for (let z = -8; z <= 8; z += 2) offsets.push({ x, z, d: x * x + z * z });
      offsets.sort((a, b) => a.d - b.d);
      const selected = (layouts[name] || layouts.SandboxBattle).map(([cx, cz]) => {
        for (const d of offsets) {
          const x = cx + d.x, z = cz + d.z, y = map.floor(x, z, 3);
          if (y === null) continue;
          const p = destination(map, empty, tank, { x, y, z });
          if (p) return p;
        }
      });
      cache.set(name, selected);
      return selected;
    }
    function install(room, data, sim) {
      const preferred = sim?.captureSites?.(room.map);
      room.points = [];
      for (const [x, z] of layouts[room.map] || layouts.SandboxBattle) {
        const distance = (p) => Math.hypot(p.x - x, p.z - z);
        const gap = (p) => Math.min(...room.points.map((q) => Math.hypot(p.x - q.p.x, p.z - q.p.z)));
        const candidates = data.spawns.filter((p) => gap(p) >= 2 * radius);
        const desired = preferred?.[room.points.length];
        const site = desired && gap(desired) >= 2 * radius ? desired : candidates.length ? candidates.sort((a, b) => distance(a) - distance(b))[0] : data.spawns.slice().sort((a, b) => gap(b) - gap(a))[0];
        room.points.push({ p: { x: site.x, y: site.y, z: site.z }, control: 0, owner: -1, lastOwner: -1, blue: 0, red: 0 });
      }
    }
    function advance(room, sim, dt) {
      if (!room.started || room.finished) return;
      const tanks = [...room.players.values()];
      for (const tank of tanks) tank.onObjective = false;
      for (const point of room.points) {
        const inside = tanks.filter((t) => t.hp > 0 && !t.disconnectedUntil && Math.hypot(t.x - point.p.x, t.y - point.p.y, t.z - point.p.z) < radius && sim.visiblePoint(t, point.p));
        point.blue = inside.filter((t) => t.team === 0).length;
        point.red = inside.length - point.blue;
        for (const t of inside) {
          if (t.moduleEnds) t.moduleEnds[1] = 0;
          if (point.owner !== t.team || point.blue && point.red) t.onObjective = true;
        }
        const advantage = Math.max(-2, Math.min(2, point.blue - point.red));
        const abandoned = !inside.length && point.owner === -1 && point.control !== 0;
        const before = point.vacant || 0;
        point.vacant = abandoned ? before + dt : 0;
        const decay = Math.min(dt, Math.max(0, point.vacant - 6)) / 12;
        const next = abandoned ? Math.sign(point.control) * Math.max(0, Math.abs(point.control) - decay) : point.control + advantage * dt / 8;
        point.control = Math.abs(next) < 1e-7 ? 0 : Math.abs(next) >= 1 - 1e-7 ? Math.sign(next) : next;
        if (point.owner === 0 && point.control <= 0 || point.owner === 1 && point.control >= 0) point.owner = -1;
        if (Math.abs(point.control) === 1) {
          point.owner = point.control > 0 ? 0 : 1;
          if (point.owner !== point.lastOwner) {
            for (const t of inside) if (t.team === point.owner) {
              t.captures = (t.captures || 0) + 1;
              award(room, t, point.lastOwner === -1 ? 5 : 10, "pointXP");
            }
            (room.captureLog ??= []).push({ at: Math.round(room.elapsed * 10) / 10, point: room.points.indexOf(point), owner: point.owner, blue: point.blue, red: point.red });
            if (room.captureLog.length > 24) room.captureLog.shift();
            point.lastOwner = point.owner;
          }
        }
        if (point.owner !== -1 && !(point.blue && point.red)) {
          room.scores[point.owner] = Math.min(goal, Math.round((room.scores[point.owner] + dt) * 1e6) / 1e6);
        }
      }
      if (room.scores.some((score) => score >= goal)) {
        room.early = true;
        room.finished = true;
        room.projectiles.length = 0;
      }
    }
    function finalize(room) {
      room.scores = room.scores.map(Math.floor);
      room.draw = room.scores[0] === room.scores[1];
    }
    module2.exports = { install, advance, finalize, captureSites };
  }
});

// network/solo.cjs
var require_solo = __commonJS({
  "network/solo.cjs"(exports2, module2) {
    "use strict";
    var points = require_control_points();
    var wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    function contractAt(now = Date.now()) {
      const day = Math.floor(now / 864e5);
      return { contract: day % 2 ? "armor" : "tempo", ends: (day + 1) * 864e5, bonus: 45 };
    }
    function install(room, sim, data, difficulty) {
      room.started = true;
      room.wave = 1;
      room.hold = 0;
      room.difficulty = difficulty;
      room.limit = room.solo === 8 ? 90 : room.solo === 9 ? 150 : 300;
      if (room.solo === 8 || room.solo === 9) room.contract = contractAt().contract;
      const human = [...room.players.values()].find((p) => !p.bot);
      human.team = 0;
      room.objective = { x: human.x, y: human.y, z: human.z };
      room.scores = [0, 0];
      if (room.solo === 6) points.install(room, data, sim);
      for (let i = 0; i < (room.solo === 5 || room.solo === 6 ? 5 : 3); i++) {
        const p = { id: "bot-" + i + "-" + room.id, bot: true, hull: ["Hunter", "Viking", "Titan"][i % 3], gun: ["Smoky", "Twins", "Railgun"][i % 3], kills: 0, deaths: 0, lastInput: 0, hp: 0, ws: { readyState: 3 }, moduleSlots: [], moduleLevels: [], botIndex: i };
        p.team = i < 3 ? 1 : 0;
        if (!sim.spawn(p, room)) throw Error("No free solo spawn");
        room.players.set(p.id, p);
        tune(p, difficulty);
      }
    }
    function tune(p, difficulty) {
      p.hp = p.maxHP = (140 + p.botIndex * 25) * [0.8, 1, 1.2][difficulty];
      p.shield = p.maxShield = 0;
      p.maxSpeed = 5.5;
      p.botDamage = [0.65, 0.85, 1][difficulty];
    }
    function steer(room, map, now, sim) {
      const human = [...room.players.values()].find((p) => !p.bot);
      if (!human) return;
      for (const bot of room.players.values()) if (bot.bot && bot.hp > 0) {
        const enemies = [...room.players.values()].filter((p) => p.team !== bot.team && p.hp > 0 && !(p.moduleEnds?.[1] > room.elapsed));
        const detected = enemies.sort((a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z))[0];
        if (detected) bot.lastEnemy = { x: detected.x, y: detected.y, z: detected.z, until: now + 3e3 };
        const target = detected || (bot.lastEnemy?.until > now ? bot.lastEnemy : null);
        if (!target) {
          bot.drive = bot.turn = 0;
          bot.fire = false;
          continue;
        }
        const dx = target.x - bot.x, dz = target.z - bot.z, d = Math.hypot(dx, dz) || 1;
        bot.lastInput = now;
        bot.desiredAim = Math.atan2(dx, dz);
        bot.pitch = Math.atan2(target.y + 1.1 - (sim ? sim.muzzleHeight(bot) : bot.y + 2.4), Math.max(1, d - 3));
        const visible = map.cast({ x: bot.x, y: bot.y + 1.2, z: bot.z }, { x: dx / d, y: (target.y - bot.y) / d, z: dz / d }, d).distance >= d - 3;
        bot.fire = enemies.length > 0 && target.hp > 0 && target.team !== bot.team && visible && d < 95 && Math.abs(wrap(bot.aim - bot.desiredAim)) < 0.15;
        const goal = room.solo === 6 ? room.points[bot.botIndex % 3].p : target;
        if (room.solo === 6 ? Math.hypot(goal.x - bot.x, goal.y - bot.y, goal.z - bot.z) < 6 && sim.visiblePoint(bot, goal) : visible && d < 24) {
          bot.drive = 0;
          bot.turn = 0;
          continue;
        }
        if (!bot.stuckSample || now - bot.stuckSample.time > 1400) {
          const old = bot.stuckSample;
          if (old && bot.drive > 0 && Math.hypot(old.x - bot.x, old.z - bot.z) < 0.75) bot.reverseUntil = now + 850;
          bot.stuckSample = { time: now, x: bot.x, z: bot.z };
        }
        if (bot.reverseUntil > now) {
          bot.drive = -1;
          bot.turn = bot.botIndex % 2 ? -1 : 1;
          continue;
        }
        const desired = Math.atan2(goal.x - bot.x, goal.z - bot.z);
        let best = -Infinity, heading = desired;
        for (const offset of [0, 0.55, -0.55, 1.1, -1.1, 1.8, -1.8, Math.PI]) {
          const angle = desired + offset, n = map.move(bot, Math.sin(angle) * 5, Math.cos(angle) * 5), travel = Math.hypot(n.x - bot.x, n.z - bot.z);
          const crowd = [...room.players.values()].filter((q) => q !== bot && q.hp > 0 && q.team === bot.team).reduce((cost, q) => cost + Math.max(0, 9 - Math.hypot(q.x - n.x, q.z - n.z)), 0);
          const score = -2 * crowd - Math.hypot(goal.x - n.x, goal.z - n.z) + (travel < 2 ? -20 : 0) + 0.1 * travel;
          if (score > best) {
            best = score;
            heading = angle;
          }
        }
        const error = wrap(heading - bot.yaw);
        bot.turn = Math.max(-1, Math.min(1, error * 2));
        bot.drive = Math.abs(error) < 1.1 ? 1 : 0;
      }
    }
    function finish(room, victory) {
      room.finished = true;
      room.victory = victory;
      room.projectiles.length = 0;
    }
    function advance(room, sim, dt) {
      if (room.solo === 5 || room.solo === 6) {
        if (room.solo === 6) {
          points.advance(room, sim, dt);
          if (room.finished) points.finalize(room);
        }
        if (room.finished || room.scores.some((s) => s >= (room.solo === 5 ? 10 : 100))) {
          room.draw = Math.floor(room.scores[0]) === Math.floor(room.scores[1]);
          finish(room, !room.draw && room.scores[0] > room.scores[1]);
        }
        return;
      }
      if (room.finished) return;
      const human = [...room.players.values()].find((p) => !p.bot);
      if (!human) return;
      if (human.hp <= 0) {
        finish(room, false);
        return;
      }
      const bots = [...room.players.values()].filter((p) => p.bot), alive = bots.filter((p) => p.hp > 0);
      if (room.solo === 2) {
        const near = (p) => Math.hypot(p.x - room.objective.x, p.z - room.objective.z) < 18;
        if (near(human) && !alive.some(near)) room.hold += dt;
        if (room.hold >= 90) {
          finish(room, true);
          return;
        }
      }
      if (!alive.length) {
        if (room.solo === 0 || room.solo === 8 || room.solo === 9 && room.wave >= 2 || room.solo === 1 && room.wave >= 3) {
          finish(room, true);
          return;
        }
        room.nextWave ??= room.elapsed + 5;
        if (room.elapsed >= room.nextWave) {
          for (const bot of bots) {
            if (!sim.spawn(bot, room)) {
              for (const other of bots) other.hp = 0;
              room.nextWave = room.elapsed + 1;
              return;
            }
            tune(bot, room.difficulty);
          }
          room.wave++;
          if (room.solo !== 9) {
            human.hp = Math.min(human.maxHP, human.hp + human.maxHP * 0.25);
            human.shield = human.maxShield;
          }
          room.nextWave = null;
        }
      }
    }
    module2.exports = { contractAt, install, steer, advance, tune };
  }
});

// network/supply-drops.cjs
var require_supply_drops = __commonJS({
  "network/supply-drops.cjs"(exports2, module2) {
    "use strict";
    var crypto = require("node:crypto");
    function droneTick(room, map) {
      const now = room.elapsed;
      for (const p of room.players.values()) {
        if (!p.droneUntil) continue;
        if (p.hp <= 0) {
          p.droneUntil = 0;
          continue;
        }
        while (p.nextPulse <= now + 1e-7 && p.nextPulse <= p.droneUntil + 1e-7) {
          p.shield = Math.min(p.maxShield, p.shield + 0.1 * p.maxShield);
          p.nextPulse += 2;
        }
        if (now >= p.droneUntil) p.droneUntil = 0;
      }
      room.nextDrone ??= 6;
      if (now < room.nextDrone || room.drops.length >= 6 || room.drops.some((d) => Math.hypot(d.x, d.z) < 5)) return;
      const floor = map.sample(0, 0, 0);
      if (!floor || map.cast({ x: 0, y: floor.height + 1, z: 0 }, { x: 0, y: 1, z: 0 }, 18, 0.6).distance < 18) return;
      room.drops.push({ id: crypto.randomUUID(), kind: 3, x: 0, y: floor.height, z: 0, land: now + 5, expires: now + 35, amount: 12 });
      room.nextDrone = now + 45;
    }
    var { destination } = require_developer();
    var supplyCache = /* @__PURE__ */ new WeakMap();
    function supplySites(data, map) {
      if (supplyCache.has(map)) return supplyCache.get(map);
      const sites = [], room = { players: /* @__PURE__ */ new Map() }, tank = { yaw: 0 };
      const starts = data.spawns || [];
      for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) {
        const x = i * 11, z = j * 11;
        if (starts.length) {
          const distance = Math.min(...starts.map((s) => Math.hypot(x - s.x, z - s.z)));
          if (distance < 7 || distance > 72) continue;
        }
        const floor = map.sample(x, z, 0);
        if (!floor) continue;
        const point = destination(map, room, tank, { x, y: floor.height, z });
        if (!point) continue;
        if (map.cast({ x, y: point.y + 1, z }, { x: 0, y: 1, z: 0 }, 18, 0.6).distance < 18) continue;
        sites.push(point);
      }
      supplyCache.set(map, sites);
      return sites;
    }
    function tick(room, data, map, reward) {
      if (!room.started || room.finished || room.practice || room.closed) return;
      room.drops ??= [];
      room.nextDrop ??= 10;
      room.dropSequence ??= 0;
      room.drops = room.drops.filter((d) => room.elapsed < d.expires);
      const droneMap = room.map === "HeliosBattle" || room.map === "LockBattle";
      if (droneMap) droneTick(room, map);
      if (!room.front && room.elapsed >= room.nextDrop && room.drops.length < 6) {
        room.nextDrop = room.elapsed + 12;
        const sites = supplySites(data, map);
        let chosen = null, count = 0;
        for (const point of sites) {
          const { x, z } = point;
          if (droneMap && Math.hypot(x, z) < 5) continue;
          if (room.drops.some((d) => Math.hypot(d.x - x, d.z - z) < 5)) continue;
          if (crypto.randomInt(++count) === 0) chosen = point;
        }
        if (chosen) {
          const { x, y, z } = chosen;
          const kind = room.dropSequence++ % 3;
          room.drops.push({ id: crypto.randomUUID(), kind, x, y, z, land: room.elapsed + 5, expires: room.elapsed + 65, module: crypto.randomInt(17), amount: kind === 0 ? 25 : kind === 2 ? 3 : 1 });
        }
      }
      for (const d of [...room.drops]) {
        if (room.elapsed < d.land) continue;
        for (const p of room.players.values()) {
          if (p.bot || p.disconnectedUntil || !p.accountId || p.hp <= 0 || p.ws?.readyState !== 1) continue;
          const dx = d.x - p.x, dz = d.z - p.z, dy = d.y - p.y, len = Math.hypot(dx, dz);
          if (len > 3 || Math.abs(dy) > 1.8) continue;
          if (len > 0.01 && map.cast({ x: p.x, y: p.y + 1, z: p.z }, { x: dx / len, y: dy / len, z: dz / len }, len).distance < len - 0.1) continue;
          if (d.kind === 1) {
            const slots = p.moduleSlots?.slice(0, 4);
            if (!slots?.length) continue;
            d.module = slots.reduce((best, id) => (p.moduleReady?.[id] || 0) > (p.moduleReady?.[best] || 0) ? id : best, slots[0]);
          }
          if (d.kind === 3) {
            if (!droneMap || p.droneUntil > room.elapsed || !(p.maxShield > 0)) continue;
            p.droneUntil = room.elapsed + d.amount;
            p.nextPulse = room.elapsed + 2;
          } else if (!reward?.(room, p, d)) continue;
          if (d.kind === 1) {
            p.moduleReady ??= Array(17).fill(0);
            p.moduleReady[d.module] = room.elapsed;
          }
          p.lastDrop = { id: d.id, kind: d.kind, module: d.module, amount: d.amount };
          room.drops.splice(room.drops.indexOf(d), 1);
          break;
        }
      }
    }
    function packet(room) {
      return (room.drops || []).map((d) => ({ id: d.id, kind: d.kind, module: d.module, amount: d.amount, x: d.x, y: d.y + Math.max(0, d.land - room.elapsed) * 3, z: d.z, falling: room.elapsed < d.land }));
    }
    module2.exports = { tick, packet, supplySites };
  }
});

// network/simulation.cjs
var require_simulation = __commonJS({
  "network/simulation.cjs"(exports2, module2) {
    "use strict";
    var iron = require_iron();
    var titans = require_titans();
    var mobility = require_mobility();
    var { V, capsule } = require_geometry();
    var { weaponBase } = require_equipment_series();
    var progression = require_progression();
    var points = require_control_points();
    var modules = require_combat_modules();
    var developer = require_developer();
    var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    var wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    var approach = (a, b, s) => a + clamp(b - a, -s, s);
    var rad = Math.PI / 180;
    var scenery = Array.from({ length: 12 }, (_, i) => [(i < 6 ? -1 : 1) * (i % 3 ? 43 : 48), -35 + i % 6 * 14, i % 3 ? 0.86 : 2.65]).concat([[-32, -12, 1.6], [32, 12, 1.6], [-16, 38, 2], [16, -38, 2], [-36, 12, 2.4], [36, -12, 2.4], [-16, -48, 4], [16, 48, 4], [42, 45, 4.7], [-42, -45, 4.7]]);
    function groundGrip(map, x) {
      const a = Math.abs(x);
      if (map === "StationBattle") return 0.72 + 0.28 * clamp((a - 2) / 3, 0, 1);
      if (map === "MesaBattle") return 1 - 0.34 * clamp((a - 34) / 9, 0, 1);
      if (map === "BreakwaterBattle") return 0.55 + 0.32 * clamp((a - 10) / 4, 0, 1);
      if (map === "PolarBattle" || map === "AuroraBattle" || map === "GlacierBattle") return 0.55 + 0.32 * clamp((a - 10) / 4, 0, 1);
      if (map === "PripyatBattle" || map === "ChernobylBattle") return 1 - 0.27 * clamp((a - 28) / 4, 0, 1);
      return 1;
    }
    function zone(room) {
      return room.map === "ChernobylBattle" || room.map === "PripyatBattle";
    }
    function breakPath(room, a, b, reach) {
      if (!zone(room) || room.warming || !a || !b) return;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      for (let i = 0; i < scenery.length; i++) {
        let interval = function(origin, d, min, max) {
          if (Math.abs(d) < 1e-8) return origin >= min && origin <= max;
          const u = (min - origin) / d, v = (max - origin) / d;
          lo = Math.max(lo, Math.min(u, v));
          hi = Math.min(hi, Math.max(u, v));
          return hi >= lo;
        };
        if (room.rubble & 1 << i) continue;
        const [x, z, h] = scenery[i];
        const rx = (i >= 20 ? 2.24 : i >= 18 ? 4 : i >= 16 ? 2.4 : i >= 12 ? 1.05 : i % 3 ? 0.41 : 1.3) + reach;
        const rz = (i >= 20 ? 1.98 : i >= 18 ? 0.9 : i >= 16 ? 0.32 : i >= 12 ? 2.2 : 1.3) + reach;
        let lo = 0, hi = 1;
        if (!interval(a.x, dx, x - rx, x + rx) || !interval(a.z, dz, z - rz, z + rz) || !interval(a.y, dy, -reach - 0.2, h + reach)) continue;
        if ((i === 18 || i === 19) && reach < 3) {
          const maxY = Math.max(a.y + dy * lo, a.y + dy * hi);
          const edge = Math.max(Math.abs(a.x + dx * lo - x), Math.abs(a.x + dx * hi - x));
          if (maxY < 3 - reach && edge < 3.38 - reach) continue;
        }
        room.rubble = (room.rubble || 0) | 1 << i;
      }
    }
    function nearHull(a, b) {
      const x = a.x - b.x, z = a.z - b.z;
      return x * x + z * z <= (a.scale || b.scale ? 51 : 31.401);
    }
    function contact(a, b) {
      if (!nearHull(a, b)) return null;
      if (Math.abs(a.y - b.y) > 2.1) return null;
      const ar = { x: Math.cos(a.yaw), y: 0, z: -Math.sin(a.yaw) }, af = { x: Math.sin(a.yaw), y: 0, z: Math.cos(a.yaw) }, br = { x: Math.cos(b.yaw), y: 0, z: -Math.sin(b.yaw) }, bf = { x: Math.sin(b.yaw), y: 0, z: Math.cos(b.yaw) }, d = V.sub(a, b);
      let depth = Infinity, result = null;
      for (const axis of [ar, af, br, bf]) {
        const overlap = 1.6 * ((a.scale || 1) * Math.abs(V.dot(ar, axis)) + (b.scale || 1) * Math.abs(V.dot(br, axis))) + 2.3 * ((a.scale || 1) * Math.abs(V.dot(af, axis)) + (b.scale || 1) * Math.abs(V.dot(bf, axis))) - Math.abs(V.dot(d, axis));
        if (overlap <= 0) return null;
        if (overlap < depth) {
          depth = overlap;
          result = V.mul(axis, V.dot(d, axis) >= 0 ? overlap : -overlap);
        }
      }
      return result;
    }
    function tankHit(o, d, p, r = 0) {
      if (p.scale) {
        const scaled = V.add(p, V.mul(V.sub(o, p), 1 / p.scale));
        return p.scale * tankHit(scaled, d, { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, r / p.scale);
      }
      const q = V.sub(o, { x: p.x, y: p.y + 1.1, z: p.z }), c = Math.cos(p.yaw), s = Math.sin(p.yaw), origin = [q.x * c - q.z * s, q.y, q.x * s + q.z * c], dir = [d.x * c - d.z * s, d.y, d.x * s + d.z * c], half = [1.6 + r, 1.1 + r, 2.3 + r];
      let lo = 0, hi = Infinity;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dir[i]) < 1e-9) {
          if (Math.abs(origin[i]) > half[i]) return Infinity;
          continue;
        }
        let a = (-half[i] - origin[i]) / dir[i], b = (half[i] - origin[i]) / dir[i];
        if (a > b) [a, b] = [b, a];
        lo = Math.max(lo, a);
        hi = Math.min(hi, b);
        if (lo > hi) return Infinity;
      }
      if (r === 0) return lo;
      const h = [1.6, 1.1, 2.3], point = (a) => ({ x: a[0], y: a[1], z: a[2] });
      let nearest = Infinity;
      if (Math.hypot(...origin.map((v, i) => Math.max(0, Math.abs(v) - h[i]))) <= r) return 0;
      for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
        if (Math.abs(dir[axis]) < 1e-9) continue;
        const t = (sign * (h[axis] + r) - origin[axis]) / dir[axis];
        if (t >= 0 && origin.every((v, i) => i === axis || Math.abs(v + dir[i] * t) <= h[i] + 1e-9)) nearest = Math.min(nearest, t);
      }
      for (let axis = 0; axis < 3; axis++) for (const u of [-1, 1]) for (const v of [-1, 1]) {
        const a = [0, 0, 0], b = [0, 0, 0];
        a[axis] = -h[axis];
        b[axis] = h[axis];
        a[(axis + 1) % 3] = b[(axis + 1) % 3] = u * h[(axis + 1) % 3];
        a[(axis + 2) % 3] = b[(axis + 2) % 3] = v * h[(axis + 2) % 3];
        nearest = Math.min(nearest, capsule(point(origin), point(dir), point(a), point(b), r));
      }
      return nearest;
    }
    function createSimulation(data, map, rules) {
      const hulls2 = new Map(rules.hulls.map((h) => [h.name, h])), weapons = new Map(rules.weapons.map((w) => [w.name, w])), layouts = new Map(rules.layouts.map((l) => [l.hull + "|" + l.gun, l]));
      let boltId = 0;
      const abilities = modules.createModules(map, damage);
      function spawn(p, room) {
        const live = [...room.players.values()].filter((o) => o !== p && o.hp > 0), choices = data.spawns.filter((s) => live.every((o) => Math.hypot(s.x - o.x, s.z - o.z) > 8));
        if (!choices.length) return false;
        const dist = (s) => Math.min(1e6, ...live.map((o) => Math.hypot(s.x - o.x, s.z - o.z)));
        const risk = (s) => live.filter((o) => (!room.teamBattle && room.solo === void 0 || o.team !== p.team) && Math.hypot(o.x - s.x, o.z - s.z) < 32 && visiblePoint(o, { ...s, y: s.y + 1 })).length;
        if (room.front) {
          const home = room.flags[p.team].home;
          const away = room.flags[1 - p.team].home;
          const score = (s) => {
            const own = Math.hypot(s.x - home.x, s.z - home.z);
            const enemy = Math.hypot(s.x - away.x, s.z - away.z);
            return own + risk(s) * 24 + (enemy < own ? 120 : 0) + (enemy < 10 ? 500 : 0);
          };
          choices.sort((a, b) => score(a) - score(b));
        } else choices.sort((a, b) => risk(a) - risk(b) || dist(b) - dist(a));
        if (p.medic && live.every((t) => Math.hypot(t.x - room.iron.base.x, t.z - room.iron.base.z) > 6))
          choices.unshift(room.iron.base);
        p.flight = null;
        p.falling = 0;
        p.padReady = 0;
        p.contact = null;
        p.jump = null;
        p.warp = (p.warp || 0) + 1;
        p.moduleEnds = Array(17).fill(0);
        p.empUntil = p.slowUntil = 0;
        p.lastEnemy = null;
        p.stuckSample = null;
        p.reverseUntil = 0;
        const h = hulls2.get(p.hull);
        p.contributions?.clear();
        Object.assign(p, choices[0], { carrier: false, engineUntil: 0, trackUntil: 0, jamUntil: 0, jamReady: 0, glance: 0, droneUntil: 0, yaw: 0, aim: 0, desiredAim: 0, pitch: 0, hp: h.hp * (1 + 0.08 * (p.hullLevel || 0)), maxHP: h.hp * (1 + 0.08 * (p.hullLevel || 0)), shield: h.shield, maxShield: h.shield, maxSpeed: h.speed * (1 + 0.02 * (p.hullLevel || 0)), mass: h.mass, speed: 0, driftSpeed: 0, turnSpeed: 0, drive: 0, turn: 0, fire: false, cooldown: 1, reloadDuration: 1, charge: 0, charging: false, respawn: 0, lastHit: -20, impact: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 }, barrel: 0 });
        if (room.operation) iron.spawn(p);
        if (room.atlas === titans.ATLAS) {
          titans.spawn(p);
          mobility.spawn(p);
        }
        if (room.atlas) p.yaw = p.aim = p.desiredAim = Math.atan2(-p.x, -p.z);
        return true;
      }
      function trace(room, o, d, range, owner, r = 0) {
        let distance = map.cast(o, d, range, r).distance, victim = null;
        for (const p of room.players.values()) {
          if (p === owner || p.hp <= 0) continue;
          const hit = tankHit(o, d, p, r);
          if (hit < distance) {
            distance = hit;
            victim = p;
          }
        }
        return { distance, victim, point: V.add(o, V.mul(d, distance)), impact: distance < range };
      }
      function damage(room, p, owner, amount, dir, drone = false) {
        const titan = room.atlas === titans.ATLAS;
        if (titan && p.barrierUntil > room.elapsed) return;
        if (room.warming || room.finished || p.hp <= 0 || modules.active(p, 2, room.elapsed) || (room.solo !== void 0 || room.teamBattle) && p.team === owner.team || p.protectedUntil > room.elapsed) return;
        const source = drone ? null : weaponBase(owner.gun);
        if (!drone && (zone(room) || room.front) && p.shield <= 0 && amount > 0) {
          const facing = dir.x * Math.sin(p.aim) + dir.z * Math.cos(p.aim);
          if (facing < -0.76 && source === "Railgun" && room.elapsed >= (p.jamReady || 0)) {
            p.jamUntil = room.elapsed + 1.6;
            p.jamReady = room.elapsed + 8;
          }
          const along = dir.x * Math.sin(p.yaw) + dir.z * Math.cos(p.yaw);
          if (Math.abs(along) < 0.16 && source === "Smoky") {
            amount *= 0.68;
            p.glance = (p.glance || 0) + 1;
          }
          if (along > 0.65) p.engineUntil = room.elapsed + 3;
          else if (Math.abs(along) < 0.65) p.trackUntil = room.elapsed + 2.4;
        }
        if (p.boss && dir.x * Math.sin(p.yaw) + dir.z * Math.cos(p.yaw) > 0.5) amount *= 1.65;
        amount *= modules.reduction(p, room.elapsed);
        p.lastHit = room.elapsed;
        p.incomingYaw = Math.atan2(-dir.x, -dir.z);
        const before = p.hp, absorbed = Math.min(p.shield, amount);
        p.shield -= absorbed;
        p.hp = Math.max(0, p.hp - amount + absorbed);
        progression.track(room, p, owner, before - p.hp);
        const strength = source === "Railgun" ? 2.5 : source === "Smoky" ? 1.4 : 0.15;
        if (titan && !drone) mobility.tip(room, p, dir, strength * 2.1 / p.mass);
        p.impact = V.add(p.impact, V.mul(V.unit({ x: dir.x, y: 0, z: dir.z }), strength / p.mass));
        if (V.length(p.impact) > 3) p.impact = V.mul(V.unit(p.impact), 3);
        if (p.hp === 0) {
          breakPath(room, p, p, p.boss ? 9 : 4.4);
          p.charge = 0;
          p.charging = false;
          p.deaths++;
          p.respawn = room.solo >= 5 ? 5 : 3;
          p.fire = false;
          p.speed = 0;
          owner.kills++;
          if (room.solo === 5 || room.teamBattle && room.mode !== "points" && room.mode !== "ctf") room.scores[owner.team]++;
        }
      }
      function rotate(v, angle) {
        return { x: v.x * Math.cos(angle) + v.z * Math.sin(angle), y: v.y, z: -v.x * Math.sin(angle) + v.z * Math.cos(angle) };
      }
      function muzzle(p) {
        const layout = layouts.get(p.hull + "|" + p.gun), pivot = V.add(p, rotate(V.mul(layout.pivot, p.scale || 1), p.yaw));
        let offset = rotate(V.mul(layout.muzzle, p.scale || 1), p.aim);
        const side = weaponBase(p.gun) === "Twins" ? p.barrel % 2 === 0 ? -1 : 1 : 0;
        if (side) offset = V.add(offset, rotate({ x: side * 0.22, y: 0, z: 0 }, p.aim));
        return { pivot, origin: V.add(pivot, offset), side };
      }
      function clearance(m) {
        const delta = V.sub(m.origin, m.pivot), length = V.length(delta), direction = V.unit(delta);
        const hit = map.cast(m.pivot, direction, length, m.side ? rules.projectileRadius : 0);
        return hit.distance < length ? V.add(m.pivot, V.mul(direction, hit.distance)) : null;
      }
      function fire(room, p) {
        p.shotsFired = (p.shotsFired || 0) + 1;
        if (p.moduleEnds) p.moduleEnds[1] = 0;
        const w = weapons.get(p.gun), d = { x: Math.sin(p.aim) * Math.cos(p.pitch), y: Math.sin(p.pitch), z: Math.cos(p.aim) * Math.cos(p.pitch) }, m = muzzle(p), block = clearance(m);
        if (m.side) p.barrel++;
        p.reloadDuration = p.cooldown = Math.max(0.1, w.reload * (p.boss ? 1.2 - 0.19 * room.iron.phase : 1) * modules.reload(p, room.elapsed) - (weaponBase(p.gun) === "Railgun" ? rules.railCharge : 0));
        p.charge = 0;
        p.charging = false;
        if (block) {
          room.shots.push({ id: p.id, gun: p.gun, side: m.side, a: m.pivot, b: block, impact: true });
          return;
        }
        if (room.atlas === titans.ATLAS) mobility.recoil(p, d);
        if (weaponBase(p.gun) === "Twins") {
          if (room.projectiles.length < 64) room.projectiles.push({ id: String(++boltId), owner: p, position: m.origin, direction: d, remaining: w.range, damage: w.damage * (1 + 0.06 * (p.gunLevel || 0)) * modules.damageScale(p, room.elapsed) * (p.botDamage || 1) });
          room.shots.push({ id: p.id, gun: p.gun, side: m.side, a: m.origin, b: m.origin, impact: false, launch: true });
          return;
        }
        const hit = trace(room, m.origin, d, w.range, p);
        if (weaponBase(p.gun) === "Firebird") {
          for (const target of room.players.values()) {
            if (target === p || target.hp <= 0) continue;
            const delta = V.sub({ x: target.x, y: target.y + 1.4, z: target.z }, m.origin), distance = V.length(delta), direction = V.unit(delta);
            if (distance > w.range || V.dot(direction, d) < Math.cos(12 * rad)) continue;
            if (trace(room, m.origin, direction, distance + 0.01, p).victim === target) damage(room, target, p, w.damage * (1 + 0.06 * (p.gunLevel || 0)) * modules.damageScale(p, room.elapsed) * (p.botDamage || 1) * (1 - 0.55 * clamp(distance / w.range, 0, 1)), direction);
          }
        } else if (hit.victim) damage(room, hit.victim, p, w.damage * (1 + 0.06 * (p.gunLevel || 0)) * modules.damageScale(p, room.elapsed) * (p.botDamage || 1), d);
        room.shots.push({ id: p.id, gun: p.gun, a: m.origin, b: hit.point, impact: hit.impact });
      }
      function visiblePoint(tank, point) {
        const from = { x: tank.x, y: tank.y + 1, z: tank.z }, delta = V.sub(point, tank), distance = V.length(delta);
        return distance < 0.01 || map.cast(from, V.unit(delta), distance).distance >= distance - 0.01;
      }
      function warmup(room, dt) {
        const all = [...room.players.values()], live = all.filter((p) => !p.disconnectedUntil);
        const ready = room.teamBattle ? !room.seats?.size && live.some((p) => p.team === 0) && live.some((p) => p.team === 1) : live.length >= 2;
        room.warming = true;
        if (!ready) {
          room.countdown = null;
          return;
        }
        room.countdown = (room.countdown ?? 10) - dt;
        if (room.countdown > 1e-7) return;
        room.countdown = 0;
        room.warming = false;
        room.started = true;
        room.elapsed = 0;
        room.projectiles.length = room.shots.length = 0;
        room.devices = [];
        if (room.scores) room.scores.fill(0);
        for (const p of all) p.hp = 0;
        for (const p of all) {
          Object.assign(p, { kills: 0, assists: 0, captures: 0, deaths: 0, matchXP: 0, activeSeconds: 0, moduleReady: [], protectedUntil: room.teamBattle ? 2 : 0 });
          if (spawn(p, room)) p.cooldown = 0;
          else p.respawn = 0.05;
        }
      }
      function push(p, dt, titan) {
        const speed = V.length(p.impact);
        if (speed <= 1e-3) return;
        const step = Math.min(dt, speed / 6), travel = step * (1 - 3 * step / speed);
        const dx = p.impact.x * travel, dz = p.impact.z * travel;
        Object.assign(p, titan ? mobility.move(map, p, dx, dz) : map.move(p, dx, dz));
        p.impact = V.mul(V.unit(p.impact), Math.max(0, speed - 6 * dt));
      }
      function drive(room, p, players, dt, titan) {
        const oldSpeed = p.speed, normal = titan && p.perch ? { x: 0, y: 1, z: 0 } : map.support(p, p.yaw);
        p.normal = V.unit(V.add(V.mul(p.normal, Math.exp(-8 * dt)), V.mul(normal, 1 - Math.exp(-8 * dt))));
        if (titan && p.flipped) {
          mobility.suspension(room, p, dt, oldSpeed);
          push(p, dt, titan);
          return;
        }
        const offsetX = 1.25 * Math.cos(p.yaw);
        const surfaceAt = titan ? mobility.grip : groundGrip, terrain = titan ? room.sector : room.atlas === 4 ? "PolarBattle" : room.map;
        const leftGrip = surfaceAt(terrain, p.x - offsetX), rightGrip = surfaceAt(terrain, p.x + offsetX);
        const surface = (leftGrip + rightGrip) * 0.5;
        const grip = clamp(p.normal.y, 0.65, 1) * surface, slope = Math.sin(p.yaw) * p.normal.x + Math.cos(p.yaw) * p.normal.z, slopeFactor = clamp(1 + slope * Math.sign(p.drive) * 0.65, 0.65, 1.12), turnLoad = 1 - 0.14 * clamp(Math.abs(p.turnSpeed) * Math.sqrt(p.mass) / rules.turnSlow, 0, 1) ** 2, target = p.drive * (p.carrier ? 1.2 : 1) * (p.wing === 2 ? 1.28 : 1) * (p.engineUntil > room.elapsed ? 0.68 : 1) * p.maxSpeed * turnLoad * (p.drive < 0 ? rules.reverse : 1) * slopeFactor * (modules.active(p, 5, room.elapsed) ? 1 + 0.4 * modules.power(p, 5) : 1) * (p.slowUntil > room.elapsed ? 0.4 : 1);
        const braking = p.drive !== 0 && Math.sign(p.drive) !== Math.sign(p.speed) && Math.abs(p.speed) > 0.1;
        const lateral = clamp(Math.abs(p.turnSpeed * p.speed) * rad / 9.81, 0, 1);
        const traction = grip * Math.sqrt(1 - 0.36 * lateral * lateral);
        if (titan) p.throttle = braking ? 0 : approach(p.throttle, Math.abs(p.drive), dt * 3.6 / Math.sqrt(p.mass));
        const rate = braking ? rules.braking : p.drive === 0 ? rules.coasting : rules.acceleration * (titan ? 0.35 + 0.65 * p.throttle : 1);
        const grade = clamp(slope * Math.sign(p.speed), -0.35, 0.35);
        const resistance = braking || p.drive === 0 ? 1 - grade * 0.8 : 1;
        p.speed = approach(p.speed, braking ? 0 : target, dt * rate * resistance * traction / Math.sqrt(p.mass));
        const steer = (p.trackUntil > room.elapsed ? 0.55 : 1) * (rules.turnSlow + (rules.turnFast - rules.turnSlow) * clamp(Math.abs(p.speed) / p.maxSpeed, 0, 1)) / Math.sqrt(p.mass);
        p.turnSpeed = approach(p.turnSpeed, p.turn * steer + (leftGrip - rightGrip) * p.speed * 3, dt * (p.turn === 0 ? rules.turnBraking : rules.turnAcceleration) * grip / Math.sqrt(p.mass));
        p.yaw = wrap(p.yaw + p.turnSpeed * rad * dt);
        push(p, dt, titan);
        if (titan && p.jump) return;
        const skid = clamp(-p.turnSpeed * rad * p.speed * ((titan ? 1.12 : 1) - surface) * 0.52, -2.8, 2.8);
        p.driftSpeed = skid + ((p.driftSpeed || 0) - skid) * Math.exp(-(3 + 6 * surface) * dt);
        const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
        const dx = (sin * p.speed + cos * p.driftSpeed) * dt, dz = (cos * p.speed - sin * p.driftSpeed) * dt;
        const next = titan ? mobility.move(map, p, dx, dz) : map.move(p, dx, dz);
        const hullPose = { ...next, scale: p.scale, yaw: p.yaw };
        const obstacle = players.find((o) => o !== p && o.hp > 0 && nearHull(hullPose, o) && Math.hypot(next.x - o.x, next.z - o.z) < Math.hypot(p.x - o.x, p.z - o.z) && contact(hullPose, o));
        if (obstacle) {
          if (room.front) {
            const n = V.unit({ x: obstacle.x - p.x, y: 0, z: obstacle.z - p.z });
            const closing = (sin * p.speed + cos * p.driftSpeed - Math.sin(obstacle.yaw) * obstacle.speed) * n.x + (cos * p.speed - sin * p.driftSpeed - Math.cos(obstacle.yaw) * obstacle.speed) * n.z;
            if (titan) mobility.collision(room, p, obstacle, n, closing);
            else {
              const push2 = Math.min(3.6, Math.max(0, closing) * p.mass / (p.mass + obstacle.mass));
              obstacle.impact = V.add(obstacle.impact, V.mul(n, push2));
              if (V.length(obstacle.impact) > 4) obstacle.impact = V.mul(V.unit(obstacle.impact), 4);
            }
          }
          if (!titan || !room.front) p.driftSpeed = p.speed = 0;
        } else {
          if (titan) {
            const loss = { x: (p.x + dx - next.x) / dt, y: 0, z: (p.z + dz - next.z) / dt };
            if (V.length(loss) > 0.01) {
              p.speed -= sin * loss.x + cos * loss.z;
              p.driftSpeed -= cos * loss.x - sin * loss.z;
              mobility.tip(room, p, V.unit(loss), -V.length(loss));
            }
          }
          if (Math.hypot(next.x - p.x, next.z - p.z) < 1e-4) p.driftSpeed = p.speed = 0;
          Object.assign(p, next);
        }
        if (titan) mobility.suspension(room, p, dt, oldSpeed);
      }
      function tick(room, dt, now) {
        if (room.finished) return;
        if (!room.started) {
          if (room.practice) room.started = true;
          else if (room.solo === void 0) {
            warmup(room, dt);
            if (room.started) return;
          } else return;
        }
        if (room.started) room.elapsed += dt;
        if (room.elapsed >= (room.limit || 180)) {
          if (room.operation) iron.finish(room, false);
          else room.finished = true;
          room.projectiles.length = 0;
          return;
        }
        const players = [...room.players.values()], titan = room.atlas === titans.ATLAS;
        for (const p of players) {
          if (p.hp <= 0) {
            if (p.boss || p.medic || room.operation === 1 && p.team) continue;
            if (room.solo !== void 0 && room.solo !== 5 && room.solo !== 6 && room.solo !== 7) continue;
            p.respawn -= dt;
            if (p.respawn <= 0 && spawn(p, room)) {
              if (room.solo >= 5 || room.teamBattle) {
                p.protectedUntil = room.elapsed + 2;
                if (p.bot && !room.front) require_solo().tune(p, room.difficulty);
              }
            }
            continue;
          }
          if (p.falling || p.flight) {
            p.cooldown -= dt;
            continue;
          }
          if (!(titan && p.jump?.jet) && developer.step(p, map, dt)) continue;
          if (now - p.lastInput > 500) {
            p.drive = p.turn = 0;
            p.fire = false;
          }
          if (!(p.jamUntil > room.elapsed)) p.aim = wrap(p.aim + clamp(wrap(p.desiredAim - p.aim), -rules.turretSpeed * rad * dt, rules.turretSpeed * rad * dt));
          if (titan && p.jump?.jet) mobility.air(room, p, map, dt);
          else drive(room, p, players, dt, titan);
          if (!(titan && p.empUntil > room.elapsed) && room.elapsed - p.lastHit > rules.shieldDelay) p.shield = Math.min(p.maxShield, p.shield + p.maxShield * rules.shieldRate * dt);
          p.cooldown -= dt;
          if (titan && (p.flipped || p.falling)) {
            p.charge = 0;
            p.charging = false;
            continue;
          }
          if (!p.fire || p.empUntil > room.elapsed) {
            p.charge = 0;
            p.charging = false;
          }
          if (p.fire && !(p.empUntil > room.elapsed) && p.cooldown <= 0 && Math.abs(wrap(p.desiredAim - p.aim)) <= 12 * rad) {
            if (weaponBase(p.gun) === "Railgun") {
              if (!p.charging) {
                p.charging = true;
                p.charge = 0;
              } else p.charge += dt;
              if (p.charge + 1e-8 < rules.railCharge) continue;
            }
            fire(room, p);
          }
        }
        if (zone(room) && !room.warming) {
          for (const p of players) if (p.hp > 0 && !p.jump) breakPath(room, p, p, 1.48);
          for (const s of room.shots) if (!s.launch) breakPath(room, s.a, s.b, 0.08);
        }
        abilities.tick(room, dt);
        if (titan) mobility.drones(room, trace, damage);
        for (let a = 0; a < players.length; a++) for (let b = a + 1; b < players.length; b++) {
          const p = players[a], q = players[b];
          if (p.hp <= 0 || q.hp <= 0 || p.jump || q.jump || p.falling || q.falling || p.flight || q.flight) continue;
          const delta = contact(p, q);
          if (!delta) continue;
          const step = V.mul(delta, Math.min(1, dt * 6)), weight = q.mass / (p.mass + q.mass);
          Object.assign(p, map.move(p, step.x * weight, step.z * weight));
          Object.assign(q, map.move(q, -step.x * (1 - weight), -step.z * (1 - weight)));
        }
        for (let i = room.projectiles.length - 1; i >= 0; i--) {
          const bolt = room.projectiles[i], distance = Math.min(bolt.remaining, rules.projectileSpeed * dt), hit = trace(room, bolt.position, bolt.direction, distance, bolt.owner, rules.projectileRadius);
          breakPath(room, bolt.position, hit.point, 0.22);
          if (hit.impact) {
            if (hit.victim) damage(room, hit.victim, bolt.owner, bolt.damage ?? weapons.get("Twins").damage, bolt.direction);
            room.shots.push({ id: bolt.owner.id, gun: "Twins", a: bolt.position, b: hit.point, impact: true, impactOnly: true });
            room.projectiles.splice(i, 1);
          } else {
            bolt.position = hit.point;
            bolt.remaining -= distance;
            if (bolt.remaining <= 0) room.projectiles.splice(i, 1);
          }
        }
      }
      function aura(p, now) {
        if (!p.livery || p.hp <= 0 || !p.moduleEnds) return;
        for (let i = 0; i < 15; i++) if (p.moduleEnds[i] > now && p.livery[i + 2] !== "0") return i + 1;
      }
      function packet(room, viewer) {
        const preview = viewer && viewer.hp > 0 && !viewer.bot ? muzzle(viewer) : null;
        return {
          rubble: room.rubble || 0,
          obstructed: !!(preview && clearance(preview)),
          nextSide: preview?.side || 0,
          flanks: room.training?.flanks,
          incomingYaw: viewer?.incomingYaw || 0,
          drill: !!room.drill,
          coverStage: room.training?.firingPosition ? 2 : room.training?.cover ? 1 : 0,
          warming: !!room.warming,
          countdown: Math.max(0, Math.ceil((room.countdown || 0) - 1e-7)),
          progress: progression.packet(room, viewer),
          trainingStep: room.training?.step ?? -1,
          reward: room.rewardResults?.get(viewer?.id),
          type: "state",
          protocol: 2,
          teamBattle: !!room.teamBattle,
          closed: !!room.closed,
          mercy: room.mercyAt ? Math.max(0, Math.ceil(room.mercyAt - room.elapsed)) : 0,
          drops: require_supply_drops().packet(room),
          lastDrop: viewer?.lastDrop,
          map: room.map,
          started: room.started,
          finished: room.finished,
          remaining: Math.max(0, (room.limit || 180) - room.elapsed),
          solo: room.solo !== void 0,
          contract: room.contract,
          victory: !!room.victory,
          award: viewer?.award || room.award || 0,
          wave: room.wave || 1,
          hold: room.hold || 0,
          objective: room.objective,
          points: room.points,
          scores: room.scores,
          draw: !!room.draw,
          // A device can remain visible while its owner is cloaked.
          devices: (room.devices || []).map((d) => ({
            id: d.id,
            kind: d.kind,
            owner: d.owner,
            x: d.x,
            y: d.y,
            z: d.z,
            finish: Number(room.players.get(d.owner)?.livery?.[d.kind + 2]) || void 0
          })),
          // No intermediate key/value arrays in the 20 Hz replication path.
          players: [...room.players.values()].filter((p) => !viewer || p === viewer || !modules.active(p, 1, room.elapsed) || modules.active(viewer, 9, room.elapsed)).map((p) => ({
            id: p.id,
            name: p.name,
            hull: p.hull,
            gun: p.gun,
            livery: p.livery,
            aura: aura(p, room.elapsed),
            team: p.team,
            x: p.x,
            y: p.y,
            z: p.z,
            yaw: p.yaw,
            aim: p.aim,
            pitch: p.pitch,
            hp: p.hp,
            maxHP: p.maxHP,
            shield: p.shield,
            maxShield: p.maxShield,
            maxSpeed: p.maxSpeed,
            speed: p.speed,
            kills: p.kills,
            assists: p.assists,
            captures: p.captures,
            deaths: p.deaths,
            respawn: p.respawn,
            charge: p.charge,
            warp: p.warp,
            ...room.atlas === titans.ATLAS ? mobility.packet(room, p, viewer) : {},
            bearing: p.incomingYaw || 0,
            engine: p.engineUntil > room.elapsed,
            track: p.trackUntil > room.elapsed,
            jammed: p.hp > 0 && p.jamUntil > room.elapsed,
            glance: p.glance || 0,
            droneSeconds: p.hp > 0 && p.droneUntil > room.elapsed ? p.droneUntil - room.elapsed : void 0,
            protection: p.hp > 0 ? Math.max(0, (p.protectedUntil || 0) - room.elapsed) : 0,
            reloadProgress: p === viewer ? clamp(1 - p.cooldown / (p.reloadDuration || 1), 0, 1) : void 0,
            moduleSlots: p === viewer ? p.moduleSlots : void 0,
            moduleCooldowns: p === viewer ? p.moduleSlots?.slice(0, 4).map((id) => Math.max(0, (p.moduleReady?.[id] || 0) - room.elapsed)) : void 0,
            moduleActive: p === viewer ? p.moduleSlots?.slice(0, 4).map((id) => Math.max(0, (p.moduleEnds?.[id] || 0) - room.elapsed)) : void 0
          })),
          shots: room.shots,
          projectiles: room.projectiles.map((b) => ({ id: b.id, position: b.position }))
        };
      }
      return { captureSites: (name) => points.captureSites(map, name), visiblePoint, spawn, tick, packet, trace, damage, hulls: hulls2, weapons, muzzleHeight: (p) => {
        const l = layouts.get(p.hull + "|" + p.gun);
        return p.y + (l.pivot.y + l.muzzle.y) * (p.scale || 1);
      }, activate(r, p, slot) {
        if (r.atlas === titans.ATLAS) {
          if (p.empUntil > r.elapsed || p.flipped || p.falling || p.flight) return false;
          if ((p.jump || p.perch) && [0, 8, 12, 14].includes(p.moduleSlots?.[slot])) return false;
        }
        return abilities.activate(r, p, slot);
      } };
    }
    module2.exports = { groundGrip, createSimulation, contact, tankHit, wrap, clamp };
  }
});

// network/rebirth.cjs
var require_rebirth = __commonJS({
  "network/rebirth.cjs"(exports2, module2) {
    "use strict";
    var { award } = require_progression();
    var { ATLAS } = require_titans();
    var RUGBY = 1;
    var SIEGE = 2;
    var JUGGERNAUT = 3;
    var dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    var pos = ({ x, y, z }) => ({ x, y, z });
    var grounded = (p) => p.hp > 0 && !p.disconnectedUntil && !p.jump && !p.falling && !p.flight && !p.flipped;
    var reveal = (p) => {
      if (p.moduleEnds) p.moduleEnds[1] = 0;
    };
    function setup(r, ctx) {
      const home = ctx.drops[0].p;
      if (r.sport === RUGBY) r.ball = { home, pos: home, bearer: "", reset: 0 };
      if (r.sport === SIEGE) r.siege = { zone: home, owner: -1, progress: 0, contested: false, held: [0, 0] };
      if (r.sport === JUGGERNAUT) r.champions = ["", ""];
    }
    function packet(r, p) {
      const out = { passTo: p?.carrier && !r.finished ? p.passTo || "" : "" };
      if (r.atlas === ATLAS) Object.assign(out, { sport: r.sport ?? 0, sector: r.sector ?? 0 });
      if (r.ball) out.ball = r.ball;
      if (r.siege) {
        const { zone, owner, progress: progress2, contested } = r.siege;
        Object.assign(out, { zone, owner, progress: progress2, contested, radius: 8 });
      }
      if (r.champions) out.champions = r.champions;
      return out;
    }
    function finish(r) {
      r.finished = true;
      r.early = true;
      r.projectiles.length = 0;
    }
    function marked(r, p) {
      return r.ball?.bearer === p.id || r.champions?.[p.team] === p.id || r.flags.some((f) => f.bearer === p.id);
    }
    var relays = /* @__PURE__ */ new WeakMap();
    function reset(f) {
      relays.delete(f);
      f.pos = f.home;
      f.bearer = "";
      f.reset = 0;
    }
    function destination(r, p) {
      return r.flags[r.ball ? 1 - p.team : p.team].home;
    }
    function carry(f, p) {
      f.bearer = p.id;
      f.reset = 0;
      f.pos = pos(p);
      p.carrier = p.onObjective = true;
      reveal(p);
    }
    function progress(f, point) {
      const relay = relays.get(f);
      if (!relay) return;
      const remaining = dist(point, relay.target);
      if (relay.best - remaining >= 5) relay.contributors.add(f.bearer);
      relay.best = Math.min(relay.best, remaining);
    }
    function target(r, p, ctx) {
      if (!r.front || r.operation || !r.started || r.finished || !p?.carrier || p.empUntil > r.elapsed || !grounded(p) || r.players.get(p.id) !== p) return;
      const f = r.ball || r.flags[1 - p.team];
      if (f.bearer !== p.id || !relays.has(f) || relays.get(f).ready > r.elapsed || !Number.isFinite(p.aim)) return;
      let best, range = 24;
      for (const q of r.players.values()) {
        if (q === p || q.team !== p.team || q.carrier || !grounded(q)) continue;
        const d = dist(p, q);
        if (d > range || Math.sin(p.aim) * (q.x - p.x) + Math.cos(p.aim) * (q.z - p.z) < d * Math.SQRT1_2) continue;
        if (!ctx.sim.visiblePoint(p, { x: q.x, y: q.y + 1.2, z: q.z })) continue;
        best = q;
        range = d;
      }
      return best;
    }
    function transfer(r, p, q) {
      const f = r.ball || r.flags[1 - p.team];
      progress(f, q);
      relays.get(f).ready = r.elapsed + 1;
      p.carrier = p.onObjective = false;
      p.passTo = q.passTo = "";
      carry(f, q);
    }
    function pass(r, p, ctx) {
      const q = target(r, p, ctx);
      if (!q) return false;
      transfer(r, p, q);
      return true;
    }
    function possession(r, ctx, dt, live, near) {
      const objects = r.ball ? [r.ball] : r.flags;
      for (const [i, f] of objects.entries()) {
        if (f.bearer) {
          const p = r.players.get(f.bearer);
          if (!p || p.hp <= 0 || p.disconnectedUntil || p.falling) {
            if (r.atlas && ctx.map.floor(f.pos.x, f.pos.z) == null) {
              reset(f);
              continue;
            }
            progress(f, f.pos);
            f.bearer = "";
            f.reset = r.atlas ? 5 : 8;
            continue;
          }
          carry(f, p);
          continue;
        }
        if (f.reset > 0) {
          f.reset -= dt;
          if (f.reset <= 1e-7 || !r.ball && live.some((t) => t.team === i && near(t, f.pos))) {
            reset(f);
            continue;
          }
        }
        const thief = live.find((t) => (r.ball || t.team !== i) && near(t, f.pos));
        if (!thief) continue;
        const goal2 = destination(r, thief);
        if (relays.get(f)?.target !== goal2) relays.set(f, { target: goal2, best: dist(f.pos, goal2), contributors: /* @__PURE__ */ new Set() });
        carry(f, thief);
        if (thief.relayAt == null || r.elapsed - thief.relayAt > 24) {
          thief.relayAt = r.elapsed;
          thief.protectedUntil = Math.max(thief.protectedUntil || 0, r.elapsed + 3);
          thief.shield = Math.min(thief.maxShield, thief.shield + (r.atlas ? 130 : 45));
        }
      }
      for (const f of objects) if (f.bearer) {
        const p = r.players.get(f.bearer), home = r.flags[p.team];
        if (!grounded(p)) continue;
        const goal2 = destination(r, p);
        if ((r.ball || !home.bearer && !home.reset) && near(p, goal2)) {
          p.carrier = false;
          r.scores[p.team]++;
          p.captures = (p.captures || 0) + 1;
          for (const id of relays.get(f)?.contributors || []) {
            const helper = r.players.get(id);
            if (helper && helper !== p && helper.team === p.team) {
              helper.assists = (helper.assists || 0) + 1;
              award(r, helper, 7, "assistXP");
            }
          }
          award(r, p, 25, "pointXP");
          reset(f);
          if (r.scores[p.team] >= 3) return finish(r);
          continue;
        }
        if (p.bot && r.atlas !== ATLAS) continue;
        const q = target(r, p, ctx);
        if (p.bot && q && dist(q, goal2) + 5 < dist(p, goal2)) transfer(r, p, q);
        else p.passTo = q?.id || "";
      }
    }
    function siege(r, dt, live) {
      const s = r.siege, inside = live.filter((p) => dist(p, s.zone) <= 8 && Math.abs(p.y - s.zone.y) < 2);
      for (const p of inside) {
        p.onObjective = true;
        reveal(p);
      }
      const balance = inside.reduce((n, p) => n + (p.team ? 1 : -1), 0);
      s.contested = inside.length > 0 && balance === 0;
      if (!balance) return;
      const team = Number(balance > 0);
      const side = team ? 1 : -1;
      if (s.progress !== side) {
        const next = s.progress + side * dt / 4;
        s.progress = Math.abs(next) < 1e-7 ? 0 : Math.abs(next) >= 1 - 1e-7 ? side : next;
        if (s.owner !== team && s.progress * side >= 0) s.owner = -1;
        if (s.progress === side && s.owner !== team) {
          s.owner = team;
          for (const p of inside) if (p.team === team) {
            p.captures = (p.captures || 0) + 1;
            award(r, p, 10, "pointXP");
          }
        }
        return;
      }
      s.held[team] += dt;
      r.scores[team] = Math.min(60, Math.floor(s.held[team] + 1e-7));
      if (r.scores[team] >= 60) finish(r);
    }
    function juggernaut(r, live) {
      for (const team of [0, 1]) {
        const leader = r.players.get(r.champions[team]);
        if (leader?.hp > 0) {
          reveal(leader);
          continue;
        }
        if (leader) r.scores[1 - team]++;
        r.champions[team] = "";
        const next = live.filter((p) => p.team === team).sort((a, b) => (a.turnsAsChampion || 0) - (b.turnsAsChampion || 0) || Number(a.bot || false) - Number(b.bot || false) || b.hp - a.hp)[0];
        if (!next) continue;
        next.turnsAsChampion = (next.turnsAsChampion || 0) + 1;
        r.champions[team] = next.id;
        next.hp *= 2;
        next.maxHP *= 2;
        reveal(next);
      }
      if (r.scores.some((n) => n >= 3)) finish(r);
    }
    function advance(r, ctx, dt, live, near) {
      for (const p of r.players.values()) {
        p.onObjective = p.carrier = false;
        p.passTo = "";
      }
      if (r.siege) return siege(r, dt, live);
      if (r.champions) return juggernaut(r, live);
      possession(r, ctx, dt, live, near);
    }
    function goal(r, bot, seen) {
      const team = bot.team, foe = r.flags[1 - team].home, own = r.flags[team].home;
      if (r.siege) {
        const { zone } = r.siege;
        const k = bot.botIndex % 6;
        return { x: zone.x + (team ? 1 : -1) * (k < 3 ? 0 : 4), y: zone.y, z: zone.z + (k % 3 - 1) * 4 };
      }
      if (r.champions) {
        const ally = r.players.get(r.champions[team]), enemy = r.players.get(r.champions[1 - team]);
        if (bot === ally && seen && dist(bot, seen) < 18) return bot;
        if (bot !== ally && ally && bot.botIndex % 3 === 0) return dist(bot, ally) > 9 ? ally : seen || bot;
        return enemy || seen || foe;
      }
      if (r.ball) {
        const runner = r.players.get(r.ball.bearer);
        if (bot === runner) return foe;
        if (runner?.team === team) {
          if (bot.botIndex % 3 === 0) return seen || foe;
          return { x: runner.x + (team ? -9 : 9), y: runner.y, z: runner.z + (bot.botIndex % 2 ? 5 : -5) };
        }
        if (bot.botIndex % 6 === 0 && dist(bot, own) > 12) return own;
        return r.ball.pos;
      }
      return foe;
    }
    module2.exports = { setup, packet, grounded, marked, pass, advance, goal };
  }
});

// network/atlas.cjs
var require_atlas = __commonJS({
  "network/atlas.cjs"(exports2, module2) {
    "use strict";
    var { geometry } = require_geometry();
    var { createSimulation } = require_simulation();
    var Y = 240;
    var names = ["", "\u041F\u0435\u0441\u0447\u0430\u043D\u044B\u0439 \u0440\u0443\u0431\u0435\u0436", "\u041F\u0440\u043E\u043C\u0437\u043E\u043D\u0430", "\u0426\u0438\u0442\u0430\u0434\u0435\u043B\u044C", "\u0410\u0440\u043A\u0442\u0438\u043A\u0430", "\u041C\u0435\u0433\u0430\u043F\u043E\u043B\u0438\u0441", "\u041F\u0440\u0438\u043F\u044F\u0442\u044C", "\u0412\u0443\u043B\u043A\u0430\u043D", "\u041B\u0438\u0442\u0435\u0439\u043D\u044B\u0439 \u0446\u0435\u0445"];
    var plans = [
      [],
      [[17, -12, 8, 4, 4], [37, 15, 4, 14, 6], [42, -18, 10, 3, 3], [55, 4, 5, 10, 6]],
      [[18, 11, 14, 3, 4], [39, -11, 12, 3, 5], [50, 18, 4, 15, 9], [56, -22, 4, 9, 8], [32, 31, 4, 6, 9]],
      [[16, -10, 6, 6, 9], [16, 10, 6, 6, 9], [34, 17, 4, 17, 7], [34, -17, 4, 17, 7], [54, 0, 6, 8, 14]],
      [[19, -16, 5, 6, 4], [36, 8, 5, 6, 5], [54, -8, 5, 6, 4], [42, 29, 10, 4, 6]],
      [[18, 10, 5, 6, 15], [30, -11, 6, 7, 19], [46, 11, 7, 8, 18], [53, -13, 7, 6, 16], [55, 31, 6, 8, 11]],
      [[21, -13, 15, 4, 9], [38, 12, 4, 12, 13], [44, -21, 4, 14, 9], [56, 10, 5, 13, 7], [32, 32, 9, 5, 4]],
      [[22, 14, 6, 4, 4], [39, -8, 6, 7, 7], [51, 21, 6, 7, 6], [56, -31, 5, 7, 9]],
      // Twin furnaces. The gantry, a roofed casting line and the broad central
      // transfer platform remain separate lanes even when every shutter opens.
      [[18, -11, 9, 4, 5], [36, -18, 6, 11, 12], [33, 20, 5, 8, 7], [54, 12, 7, 4, 4], [57, -16, 4, 8, 9]]
    ];
    var inside = (t, x, z, pad = 0) => Math.abs(t[0] - x) <= t[2] / 2 + pad && Math.abs(t[1] - z) <= t[3] / 2 + pad;
    var terrains = [
      { title: "\u041B\u0438\u0442\u0435\u0439\u043D\u044B\u0439 \u0446\u0435\u0445", lane: 28, width: 18, cover: plans[8] },
      { title: "\u0421\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0434\u043E\u043A", lane: 32, width: 22, cover: [[19, -16, 12, 4, 5], [38, 13, 4, 18, 8], [47, -20, 12, 4, 5], [56, 23, 4, 10, 6], [34, -36, 4, 7, 5]] },
      { title: "\u042F\u043D\u0442\u0430\u0440\u043D\u044B\u0439 \u043A\u0430\u0440\u044C\u0435\u0440", lane: 26, width: 16, cover: [[14, -11, 6, 5, 8], [28, -16, 8, 5, 4], [35, 23, 6, 12, 10], [47, 10, 11, 4, 4], [53, -16, 6, 14, 8], [19, 40, 11, 5, 5]] },
      { title: "\u041D\u0443\u043B\u0435\u0432\u0430\u044F \u043E\u0440\u0431\u0438\u0442\u0430", lane: 30, width: 20, cover: [[18, -15, 5, 7, 11], [29, 14, 5, 8, 10], [40, 31, 12, 5, 6], [42, -16, 6, 5, 14], [53, 14, 6, 5, 14], [58, -33, 5, 12, 6]] }
    ];
    function layout(n, sector = 0) {
      if (!Number.isInteger(n) || !names[n]) throw Error("unknown_atlas");
      const terrain = n === 8 ? terrains[sector] : null;
      if (n === 8 && !terrain) throw Error("unknown_sector");
      const lane = terrain?.lane ?? [0, 24, 28, 26, 30, 22, 24, 28, 28][n], width = terrain?.width ?? [0, 14, 12, 18, 20, 12, 16, 14, 18][n];
      const tiles = [
        [0, 0, 16, width, 0, 1, -1, -1],
        [0, -lane, 16, 14, 0, 1, -1, -1],
        [0, -lane, 26, 14, 5, 1, 7, -1],
        [0, lane, 16, 12, 3, 1, 5, 0]
      ];
      for (const s of [-1, 1]) {
        tiles.push(
          [36 * s, 0, 56, 96, 0, 1, -1, -1],
          [18 * s, lane, 20, 12, 4, 6, 0, -1],
          [27 * s, 0, 2, 8, 2, 3, 0, s < 0 ? 1 : 2],
          [16 * s, 12, 6, 5, 6, 0, 0, -1],
          [49 * s, -41, 6, 6, 7, 0, 0, -1],
          [10 * s, lane - 6, 3, 3, 2, 4, 0, s < 0 ? 3 : 4]
        );
        if (n === 8) tiles.push([34 * s, -8, 3, 8, 2, 4, 0, s < 0 ? 5 : 6]);
        for (const z of [-lane - 7, -lane + 7]) tiles.push([9 * s, z, 5, 2, 8, 7, 0, -1]);
        for (const [x, z, w, d, h] of terrain?.cover ?? plans[n]) {
          const px = Math.abs(z - 12) < d / 2 + 3 && x - w / 2 < 22 ? Math.ceil(23 + w / 2) : x;
          tiles.push([px * s, z, w, d, 1, h, 0, -1]);
        }
      }
      return { lane, width, tiles };
    }
    function arena(r, rules, routes, faces) {
      const { lane, width, tiles } = layout(r.atlas, r.sector);
      const state = r.field = { broken: 0, strike: 0, rockX: 0, rockZ: 0, eta: 12, hitX: 0, hitZ: 0, tiles: tiles.flat() };
      const foundry = r.atlas === 8, processed = foundry ? /* @__PURE__ */ new WeakSet() : null;
      if (foundry) {
        state.cracked = 0;
        state.title = terrains[r.sector || 0].title;
      }
      const solid = (t) => t[7] < 0 || !(state.broken & 1 << t[7]);
      const blocks = tiles.filter((t) => [1, 2, 8].includes(t[4]));
      const pads = tiles.filter((t) => t[4] === 6 || t[4] === 7);
      const bases = [-1, 1].map((s) => ({ x: 46 * s, y: Y, z: 0 }));
      const data = { spawns: [], nav: [], walls: [] };
      function floor(x, z) {
        if (Math.abs(x) > 64 || Math.abs(z) > 48) return null;
        if (Math.abs(z - lane) <= 6 && Math.abs(x) <= 28) {
          if (Math.abs(x) < 8 && state.broken & 1) return null;
          return Y + Math.min(6, (28 - Math.abs(x)) * 0.3);
        }
        if (Math.abs(x) < 8 && Math.abs(z) > width / 2 && Math.abs(z + lane) > 7) return null;
        return Y;
      }
      const free = (x, z) => !blocks.some((t) => solid(t) && inside(t, x, z, 1.75));
      for (const s of [-1, 1]) for (const x of [36, 47, 59]) for (const z of [-36, -24, -12, 0, 12, 24, 36]) {
        if (free(x * s, z)) data.spawns.push({ x: x * s, y: Y, z });
      }
      let mesh;
      const map = {
        floor,
        sample(x, z) {
          const height = floor(x, z);
          return height == null ? null : { height, normal: map.support({ x, z }) };
        },
        cast: (...args) => mesh.cast(...args),
        wallDistance: (...args) => mesh.wallDistance(...args),
        support(p) {
          const a = Math.abs(p.x);
          if (Math.abs(p.z - lane) <= 6 && a > 8 && a < 28) return { x: Math.sign(p.x) * 0.28735, y: 0.95783, z: 0 };
          return { x: 0, y: 1, z: 0 };
        },
        move(p, dx, dz, slide = true) {
          if (p.flight || p.falling) return { x: p.x, y: p.y, z: p.z };
          for (const [x, z] of slide ? [[p.x + dx, p.z + dz], [p.x + dx, p.z], [p.x, p.z + dz]] : [[p.x + dx, p.z + dz]]) {
            const y = floor(x, z);
            if (!free(x, z)) continue;
            if (y == null) {
              if (p.hp > 0 && !p.bot && r.started) return { x, y: p.y, z };
              continue;
            }
            if (Math.abs(y - p.y) < 0.81) return { x, y, z };
          }
          return { x: p.x, y: p.y, z: p.z };
        }
      };
      const ctx = { bases, data, map, walls: [], sim: createSimulation(data, map, rules) };
      function rebuild() {
        const walls = [];
        for (const t of tiles) {
          const [x, z, w, d, k, h, y] = t;
          if (!solid(t) || k === 6 || k === 7) continue;
          if (k === 4) {
            const a = x - w / 2, b = x + w / 2, l = z - d / 2, u = z + d / 2, ya = floor(a, z), yb = floor(b, z);
            walls.push(a, ya, l, a, ya, u, b, yb, u, a, ya, l, b, yb, u, b, yb, l);
          } else faces(walls, { p: { x, y: Y + y + h / 2, z }, size: { x: w, y: h, z: d } });
        }
        mesh = geometry({ walls, nav: [] });
        map.blocks = blocks.filter(solid);
        map.roofs = tiles.filter((t) => t[4] === 5 && solid(t));
        const path2 = routes(map, map.blocks.map(([x, z, w, d]) => ({ p: { x, z }, size: { x: w, z: d } })));
        ctx.path = path2;
        ctx.patrols = bases.map(path2.patrol);
        ctx.drops = [{ p: { x: 0, y: Y, z: 0 } }, { p: { x: 0, y: Y, z: -lane } }];
        if (!(state.broken & 1)) ctx.drops.push({ p: { x: 0, y: Y + 6, z: lane } });
      }
      rebuild();
      function eliminate(p) {
        p.hp = 0;
        p.deaths++;
        p.respawn = 3;
        p.speed = 0;
        p.fire = false;
        p.charge = 0;
        p.charging = false;
        p.falling = p.flight = null;
      }
      ctx.step = (dt) => {
        let changed = false;
        for (const hit of r.shots) {
          if (!hit.impact || hit.drone || processed?.has(hit)) continue;
          if (processed) processed.add(hit);
          const b = hit.b;
          for (const t of tiles) if (t[7] >= 0 && solid(t) && inside(t, b.x, b.z, 0.55) && b.y >= Y + t[6] - 0.55 && b.y <= Y + t[6] + t[5] + 0.55) {
            const bit = 1 << t[7], mask = bit & 25 ? 25 : bit;
            if (foundry && !(state.cracked & mask)) {
              state.cracked |= mask;
              break;
            }
            state.broken |= mask;
            changed = true;
            if (foundry) break;
          }
        }
        if (changed) rebuild();
        if (r.atlas === 7) {
          state.eta -= dt;
          if (state.eta <= 0) {
            state.strike++;
            state.hitX = state.rockX;
            state.hitZ = state.rockZ;
            for (const t of r.players.values()) if (t.hp > 0 && Math.hypot(t.x - state.hitX, t.z - state.hitZ) < 6) {
              t.hp -= 85;
              if (t.hp <= 0) eliminate(t);
            }
            state.eta = 12;
            state.rockX = [0, 34, -36, 0][state.strike % 4];
            state.rockZ = state.strike % 4 === 3 ? -lane : 0;
          }
        }
        for (const p of r.players.values()) {
          if (p.hp <= 0 || p.jump || p.perch) continue;
          if (p.flight) {
            const f = p.flight, t = Math.min(1, (r.elapsed - f.start) / 1.4);
            p.x = f.from * (1 - 2 * t);
            p.y = Y + 24 * t * (1 - t);
            p.z = 12;
            if (t === 1) {
              p.flight = null;
              p.padReady = r.elapsed + 3;
            }
            continue;
          }
          if (p.falling || floor(p.x, p.z) == null) {
            p.falling = (p.falling || 0) + dt;
            p.y -= 28 * p.falling * dt;
            p.speed = 0;
            p.fire = false;
            if (p.falling > 0.88) eliminate(p);
            continue;
          }
          if (p.padReady > r.elapsed || Math.abs(p.speed) < 2) continue;
          for (const t of pads) if (inside(t, p.x, p.z)) {
            if (t[4] === 6 && p.x * p.speed * Math.sin(p.yaw) < 0) {
              p.flight = { from: p.x, start: r.elapsed };
              p.impact = { x: 0, y: 0, z: 0 };
            } else if (t[4] === 7) {
              p.x = -p.x;
              p.z = -37;
              p.warp++;
              p.padReady = r.elapsed + 5;
            }
          }
        }
      };
      return ctx;
    }
    module2.exports = { names, layout, arena };
  }
});

// network/cup.cjs
var require_cup = __commonJS({
  "network/cup.cjs"(exports2, module2) {
    "use strict";
    var { geometry } = require_geometry();
    var { createSimulation, wrap } = require_simulation();
    var rebirth = require_rebirth();
    var mobility = require_mobility();
    var iron = require_iron();
    var atlas = require_atlas();
    var titans = require_titans();
    var sectors = {
      AuroraBattle: { title: "\u0420\u0430\u0434\u0430\u0440 \xAB\u0410\u0432\u0440\u043E\u0440\u0430\xBB", base: [36, 0], cover: [[17, -6, 5, 3], [46, 7, 4, 3], [17, 33, 5, 3]], grid: true },
      GlacierBattle: { title: "\u041B\u0435\u0434\u043E\u0432\u0430\u044F \u043F\u0435\u0440\u0435\u043F\u0440\u0430\u0432\u0430", base: [36, 0], cover: [[20, 5, 5, 3], [43, -7, 4, 3], [19, 29, 5, 4]], grid: true },
      StationBattle: { title: "\u0421\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u0441\u0442\u0430\u043D\u0446\u0438\u044F", base: [36, 0], cover: [[21, 6, 4, 3], [38, -6, 3, 3], [17, 31, 6, 3]], grid: true },
      BreakwaterBattle: { title: "\u041B\u0435\u0434\u043E\u0432\u044B\u0439 \u043F\u043E\u0440\u0442", base: [36, 0], cover: [[18, -5, 4, 3], [38, 9, 3, 4], [30, -33, 6, 3]], grid: true },
      MesaBattle: { title: "\u041C\u0435\u0434\u043D\u044B\u0439 \u043A\u0430\u043D\u044C\u043E\u043D", base: [36, 0], cover: [[21, -6, 4, 3], [43, 6, 4, 3], [20, -27, 4, 3]], grid: true },
      ChernobylBattle: { title: "\u042D\u043D\u0435\u0440\u0433\u043E\u043A\u043E\u043B\u044C\u0446\u043E", base: [24, 0], cover: [[16, 8, 2, 6], [8, 28, 5, 2], [28, 4, 6, 2], [16, 16, 2, 5]] },
      PripyatBattle: { title: "\u041F\u044F\u0442\u044B\u0439 \u043A\u0432\u0430\u0440\u0442\u0430\u043B", base: [0, 12], cover: [[6, 9, 2, 5], [20, 0, 2, 6], [12, 28, 6, 2], [28, 5, 6, 2]] },
      PolarBattle: { title: "\u041B\u0435\u0434\u043E\u0432\u044B\u0439 \u0440\u0430\u0437\u043B\u043E\u043C", base: [4, 12], cover: [[8, 4, 2, 7], [4, 16, 6, 2], [14, 16, 2, 6], [24, 1, 7, 2]] },
      NeonBattle: { title: "\u041A\u0432\u0430\u0440\u0442\u0430\u043B 07", cover: [[12, 0, 2, 9], [0, 18, 8, 2], [27, 29, 6, 2]] },
      QuarryBattle: { title: "\u0411\u0430\u0440\u0445\u0430\u043D", cover: [[24, 6, 2, 8], [12, 28, 7, 2], [6, 39, 2, 5]] },
      HeliosBattle: { title: "\u041B\u0443\u043D\u0430 \xB7 \u0421\u0435\u043B\u0435\u043D\u0430", cover: [[22, 0, 2, 7], [6, 18, 5, 2], [12, 28, 2, 6]] }
    };
    var dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    var pos = (p) => ({ x: p.x, y: p.y, z: p.z });
    function faces(list, { p, size }) {
      const v = Array.from({ length: 8 }, (_, i) => ["x", "y", "z"].map((axis, k) => p[axis] + (i & 1 << k ? 0.5 : -0.5) * size[axis]));
      for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]])
        list.push(...v[a], ...v[b], ...v[c], ...v[a], ...v[c], ...v[d]);
    }
    function across(a, b, wall) {
      let start = 0, end = 1;
      for (const k of ["x", "z"]) {
        const d = b[k] - a[k], r = wall.size[k] * 0.5 + 1.85, t = wall.p[k] - a[k];
        if (Math.abs(d) < 1e-7) {
          if (Math.abs(t) > r) return false;
          continue;
        }
        const x = (t - r) / d, y = (t + r) / d;
        start = Math.max(start, Math.min(x, y));
        end = Math.min(end, Math.max(x, y));
      }
      return end >= start;
    }
    function arena(name, data, rules) {
      const base = geometry(data), walls = [], triangles = data.walls.slice();
      for (const [x, z, w, d] of sectors[name].cover) for (const sign of [-1, 1]) {
        const y = base.floor(x * sign, z * sign, 0);
        if (y == null) continue;
        const item = { p: { x: x * sign, y: y + 1.5, z: z * sign }, size: { x: w, y: 3, z: d } };
        if (data.spawns.some((p) => across(p, p, item))) continue;
        walls.push(item);
        faces(triangles, item);
      }
      const map = geometry({ ...data, walls: triangles }), move = map.move;
      map.move = (p, x, z, slide = true) => {
        const q = move(p, x, z, slide);
        if (!walls.some((w) => across(p, q, w))) return q;
        if (slide) for (const [a, b] of [[x, 0], [0, z]]) {
          const next = move(p, a, b, false);
          if (dist(next, p) > 1e-3 && !walls.some((w) => across(p, next, w))) return next;
        }
        return pos(p);
      };
      const [bx, bz] = sectors[name].base || (name === "NeonBattle" ? [-9, 12] : name === "QuarryBattle" ? [0, 18] : [18, 3]);
      const bases = [-1, 1].map((sign) => ({ x: sign * bx, z: sign * bz, y: map.floor(sign * bx, sign * bz, 0) ?? 0 }));
      if (name === "QuarryBattle" || sectors[name].grid) {
        const spawns = [];
        for (let x = sectors[name].grid ? 20 : 32; x <= 64; x += 12) for (let z = -48; z <= 48; z += 12) {
          const pair = [-1, 1].map((side) => ({ x: x * side, z: z * side, y: map.floor(x * side, z * side, 0) }));
          if (pair.every((p) => p.y != null && !walls.some((w) => across(p, p, w)) && [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => map.floor(p.x + a, p.z + b, p.y) != null))) spawns.push(...pair);
        }
        if (sectors[name].grid && spawns.length < 24) throw Error("Insufficient CTF starts for " + name);
        if (spawns.length >= 24) data = { ...data, spawns };
      }
      const path2 = routes(map, walls);
      const drops = path2.neutral(bases);
      return { data, map, walls, bases, patrols: bases.map(path2.patrol), sim: createSimulation(data, map, rules), path: path2, drops };
    }
    function routes(map, walls) {
      const nodes = [], lookup = /* @__PURE__ */ new Map(), cache = /* @__PURE__ */ new Map(), grid = [];
      for (let x = -60; x <= 60; x += 4) for (let z = -56; z <= 56; z += 4) {
        const y = map.floor(x, z, 0), p = { x, y, z, edges: [], i: nodes.length };
        if (y == null || walls.some((w) => across(p, p, w))) continue;
        nodes.push(p);
        grid[(x + 60) / 4 * 29 + (z + 56) / 4] = p;
        lookup.set(x + "," + z, p);
      }
      function reaches(a, b) {
        const n = Math.ceil(dist(a, b) / 1.8) || 1;
        let q = a;
        for (let i = 0; i < n; i++) q = map.move(q, (b.x - a.x) / n, (b.z - a.z) / n, false);
        return dist(q, b) < 0.25 && Math.abs(q.y - b.y) < 0.7;
      }
      for (const a of nodes) for (const [x, z] of [[4, 0], [0, 4], [4, 4], [4, -4]]) {
        const b = lookup.get(a.x + x + "," + (a.z + z));
        if (b && reaches(a, b) && reaches(b, a)) {
          a.edges.push(b);
          b.edges.push(a);
        }
      }
      function closest(p) {
        let at = null, min = Infinity;
        const col = Math.round((p.x + 60) / 4), row = Math.round((p.z + 56) / 4);
        for (let x = Math.max(0, col - 2); x <= Math.min(30, col + 2); x++)
          for (let z = Math.max(0, row - 2); z <= Math.min(28, row + 2); z++) {
            const n = grid[x * 29 + z];
            if (!n || !n.edges.length) continue;
            const d = (p.x - n.x) ** 2 + (p.z - n.z) ** 2 + (p.y - n.y) ** 2;
            if (d < min) {
              min = d;
              at = n;
            }
          }
        if (min < 100) return at;
        at = null;
        min = Infinity;
        for (const n of nodes) {
          const d = (p.x - n.x) ** 2 + (p.z - n.z) ** 2 + (p.y - n.y) ** 2;
          if (n.edges.length && d < min) {
            min = d;
            at = n;
          }
        }
        return at;
      }
      const navigate = (a, b) => {
        const src = closest(a), dest = closest(b);
        if (!src || !dest) return null;
        let next = cache.get(dest.i);
        if (!next) {
          next = [];
          next[dest.i] = dest;
          const queue = [dest];
          for (let j = 0; j < queue.length; j++) for (const n of queue[j].edges) if (!next[n.i]) {
            next[n.i] = queue[j];
            queue.push(n);
          }
          if (cache.size >= 48) cache.clear();
          cache.set(dest.i, next);
        }
        let goal = next[src.i];
        if (!goal) return null;
        if (dist(a, b) < 11 && reaches(a, b)) return b;
        for (let j = 0; j < 2 && goal !== dest && reaches(a, next[goal.i]); j++) goal = next[goal.i];
        return goal;
      };
      navigate.patrol = (base) => {
        const home = closest(base);
        if (!home) return [];
        const lanes = nodes.filter((n) => n.edges.length >= 2 && dist(base, n) >= 7 && dist(base, n) <= 14 && navigate(base, n));
        if (!lanes.length) return [];
        const side = (n) => n.z * base.x - n.x * base.z;
        lanes.sort((a, b) => side(a) - side(b));
        return [lanes[0], home, lanes[lanes.length - 1], home].map(pos);
      };
      navigate.neutral = (bases) => {
        const fields = bases.map((base) => {
          const costs = nodes.map(() => Infinity), start = closest(base);
          if (!start) return costs;
          costs[start.i] = dist(base, start);
          const queue = [start];
          for (let i = 0; i < queue.length; i++) {
            const at = queue[i];
            for (const n of at.edges) {
              const cost = costs[at.i] + dist(at, n);
              if (cost + 1e-3 < costs[n.i]) {
                costs[n.i] = cost;
                queue.push(n);
              }
            }
          }
          return costs;
        });
        const candidates = [];
        for (const n of nodes) {
          const a = fields[0][n.i], b = fields[1][n.i];
          if (!Number.isFinite(a + b) || Math.min(a, b) < 12 || Math.max(a, b) > 52 || Math.abs(a - b) > 4) continue;
          if (!bases.every((base) => dist(base, n) > 10)) continue;
          candidates.push({ p: pos(n), costs: [a, b], score: Math.abs(a - b) * 5 + Math.abs(a + b - 48) });
        }
        const picks = [];
        for (const q of candidates.sort((a, b) => a.score - b.score)) {
          if (picks.every((other) => dist(q.p, other.p) >= 10)) picks.push(q);
          if (picks.length === 4) break;
        }
        return picks;
      };
      return navigate;
    }
    function setup(r, ctx) {
      if (r.operation) iron.setup(r, ctx);
      r.flags = ctx.bases.map((home) => ({ home, pos: home, bearer: "", reset: 0 }));
      if (r.sport) rebirth.setup(r, ctx);
      r.walls = ctx.walls;
      r.nextDrop = 15;
      r.roundSeason = season();
      r.week = week();
      r.dropNo = 0;
    }
    function sideSize(r, team) {
      return r.atlas === titans.ATLAS ? titans.TEAM_SIZE : iron.size(r, team);
    }
    function capacity(r) {
      return sideSize(r, 0) + sideSize(r, 1);
    }
    function fill(r, sim) {
      if (r.finished) return;
      for (let team = 0; team < 2; team++) {
        const group = [...r.players.values()].filter((p) => p.team === team);
        for (let n = group.length; n < sideSize(r, team); n++) {
          const k = ++r.serial;
          const bot = { id: "cpu" + k, name: "\u0411\u043E\u0442 " + k, bot: true, team, hull: ["Hunter", "Viking", "Titan"][k % 3], gun: ["Smoky", "Twins", "Railgun"][k % 3], kills: 0, deaths: 0, captures: 0, assists: 0, lastInput: 0, hp: 0, ws: { readyState: 3 }, moduleSlots: [], moduleLevels: [], botIndex: k, botDamage: 0.34 };
          if (r.operation) iron.equip(r, bot, n);
          if (r.atlas === titans.ATLAS) titans.equipBot(bot, group);
          if (!sim.spawn(bot, r)) break;
          r.players.set(bot.id, bot);
          group.push(bot);
        }
      }
    }
    function join(r, p, ctx) {
      if (!r.flags) setup(r, ctx);
      const all = [...r.players.values()], humans = all.filter((t) => !t.bot);
      p.team = humans.filter((t) => !t.team).length <= humans.length / 2 ? 0 : 1;
      const side = all.filter((t) => t.team === p.team);
      const bot = side.filter((t) => t.bot).sort((a, b) => Number(rebirth.marked(r, a)) - Number(rebirth.marked(r, b)))[0];
      if (side.length >= sideSize(r, p.team) && !bot) return false;
      if (r.atlas === titans.ATLAS) {
        p.rig = r.reservedRig?.get(p.accountId);
        if (!titans.valid(p.rig)) return false;
      }
      if (bot) r.players.delete(bot.id);
      if (!ctx.sim.spawn(p, r)) {
        if (bot) r.players.set(bot.id, bot);
        return false;
      }
      p.protectedUntil = r.elapsed + 2;
      return true;
    }
    function remember(bot, seen, now) {
      if (seen) bot.contact = { point: pos(seen), expires: now + 2 };
      if (bot.contact?.expires <= now) bot.contact = null;
      return bot.contact?.point;
    }
    function escorts(r, players) {
      const tasks = /* @__PURE__ */ new Map();
      for (const flag of r.flags) {
        const runner = r.players.get(flag.bearer);
        if (!runner || runner.hp <= 0) continue;
        const home = r.flags[runner.team].home;
        const length = dist(runner, home);
        if (length < 9) continue;
        const dx = (home.x - runner.x) / length, dz = (home.z - runner.z) / length;
        const guards = players.filter((t) => t.bot && t !== runner && t.team === runner.team && t.hp > t.maxHP * 0.36).sort((a, b) => dist(a, runner) - dist(b, runner)).slice(0, 2);
        guards.forEach((t, i) => {
          const offset = i === 0 ? 6 : -6;
          tasks.set(t, { x: runner.x + dx * 5 - offset * dz, z: runner.z + dz * 5 + offset * dx, runner });
        });
      }
      return tasks;
    }
    function patrolGoal(bot, posts, home, seen, now) {
      if (seen && dist(home, seen) < 18) return dist(bot, seen) < 10 ? bot : seen;
      if (!posts?.length) return home;
      const k = (bot.post || 0) % posts.length;
      if (dist(bot, posts[k]) <= 2) {
        if (bot.holdUntil == null) bot.holdUntil = now + 2.5;
        if (now >= bot.holdUntil) {
          bot.post = (k + 1) % posts.length;
          bot.holdUntil = null;
        }
      }
      return posts[bot.post || 0];
    }
    function tactics(r, p, seen, ctx) {
      if (!r.started || r.elapsed < 9 || r.finished || p.empUntil > r.elapsed) return;
      const next = r.botTactics ??= [0, 0];
      if (next[p.team] > r.elapsed) return;
      let action;
      if (p.flipped) action = "jump";
      else if (seen) {
        const range = dist(p, seen);
        if (range < 17 && (seen.barrierUntil > r.elapsed || seen.combatUntil > r.elapsed)) action = "emp";
        else if (p.protectedUntil <= r.elapsed && (p.carrier || p.hp < p.maxHP * 0.52)) action = "shield";
        else if (range < 24 && p.botIndex % 3 === 1) action = "drone";
      }
      if (action && mobility.use(r, p, ctx, action)) next[p.team] = r.elapsed + 5;
    }
    function steer(r, ctx, now) {
      const players = [...r.players.values()];
      if (!players.some((p) => p.bot && p.hp > 0 && !(p.nextThink > r.elapsed))) return;
      const guards = escorts(r, players);
      for (const bot of players) {
        if (!bot.bot || bot.hp <= 0) continue;
        bot.lastInput = now;
        if ((bot.nextThink || 0) > r.elapsed) continue;
        bot.nextThink = r.elapsed + 0.19;
        const own = r.flags[bot.team], foe = r.flags[1 - bot.team];
        const enemies = [];
        for (const t of players) {
          if (t.team === bot.team || t.hp <= 0 || t.moduleEnds?.[1] > r.elapsed) continue;
          const d = (bot.x - t.x) ** 2 + (bot.z - t.z) ** 2;
          if (r.operation === 4 && d >= 841) continue;
          let idx = enemies.length;
          while (idx > 0 && enemies[idx - 1].d > d) idx--;
          if (idx >= 4) continue;
          enemies.splice(idx, 0, { t, d });
          if (enemies.length > 4) enemies.pop();
        }
        let seen = null, best = Infinity;
        for (const { t, d } of enemies) {
          const score = Math.sqrt(d) + (t.shield ? 6 : 0) + 9 * t.hp / (t.maxHP || t.hp) - (t.carrier || t.medic || t.boss || r.champions?.[t.team] === t.id ? 14 : 0);
          if (score < best && ctx.sim.visiblePoint(bot, { ...t, y: t.y + 1.2 })) {
            seen = t;
            best = score;
          }
        }
        if (r.atlas === titans.ATLAS) tactics(r, bot, seen, ctx);
        const lastSeen = remember(bot, seen, r.elapsed);
        const carrying = (r.ball || foe).bearer === bot.id;
        const defend = bot.botIndex % 7 === 0;
        const rescue = !!(own.bearer || own.reset) && bot.botIndex % 3 === 0 || defend && !!own.bearer;
        const screen = !!foe.bearer && !carrying;
        const flank = ctx.data.spawns[bot.botIndex * 7 % ctx.data.spawns.length];
        let goal = carrying ? own.home : rescue ? own.pos : defend ? own.home : screen ? seen || lastSeen || flank : foe.pos;
        if (defend && !carrying && !rescue && !screen)
          goal = patrolGoal(bot, ctx.patrols?.[bot.team], own.home, seen, r.elapsed);
        const guard = guards.get(bot);
        if (guard && !rescue && !carrying) {
          const y = ctx.map.floor(guard.x, guard.z, guard.runner.y);
          if (y != null) goal = { x: guard.x, y, z: guard.z };
        }
        if (!guard && !carrying && !rescue && r.gold && dist(bot, r.gold.p) < 15) goal = r.gold.p;
        if (!carrying && !rescue && seen && bot.hp < bot.maxHP * 0.36 && bot.botIndex % 2) {
          const safe = ctx.data.spawns.filter((s) => dist(bot, s) < 30 && !ctx.sim.visiblePoint(seen, { ...s, y: s.y + 1 }));
          safe.sort((a, b) => dist(a, bot) - dist(b, bot));
          goal = safe[0] || goal;
        }
        if (!screen && !defend && !rescue && !carrying && goal === foe.pos && bot.botIndex % 3 === 1 && dist(bot, own.home) < 22) {
          const sign = bot.botIndex % 2 ? 1 : -1;
          const len = dist(own.home, foe.home) || 1;
          const z = sign * 20 * (foe.home.x - own.home.x) / len, x = -sign * 20 * (foe.home.z - own.home.z) / len;
          const y = ctx.map.floor(x, z, 0);
          if (y != null) goal = { x, y, z };
        }
        if (r.operation) goal = iron.goal(r, bot, players, seen, goal);
        if (!bot.boss && !bot.medic && !carrying && !rescue && r.operation !== 3) {
          const wounded = players.find((q) => q !== bot && q.team === bot.team && q.hp > 0 && q.hp < q.maxHP * 0.3 && dist(bot, q) < 13);
          if (wounded && bot.botIndex % 3 === 0 && seen) goal = { x: wounded.x * 0.68 + seen.x * 0.32, y: wounded.y, z: wounded.z * 0.68 + seen.z * 0.32 };
          if (bot.hp < bot.maxHP * 0.28 && seen && bot.botIndex % 2) goal = own.home;
        }
        if (r.atlas && screen && !guard && !carrying && (own.bearer || own.reset)) goal = own.pos;
        if (r.atlas && !r.sport && !(bot.padReady > r.elapsed)) {
          const sign = Math.sign(bot.x);
          const returnRoute = carrying && sign !== Math.sign(own.home.x) && Math.abs(bot.x) > 29;
          const raidRoute = !foe.bearer && !defend && !rescue && !guard && bot.botIndex % 4 === 2 && sign === Math.sign(own.home.x);
          if (returnRoute || raidRoute) goal = { x: sign * 49, y: own.home.y, z: -41 };
        }
        if (r.sport) goal = rebirth.goal(r, bot, seen);
        let step = ctx.path(bot, goal) || goal;
        if (carrying && dist(bot, goal) < 6) step = goal;
        let dx = step.x - bot.x, dz = step.z - bot.z;
        for (const t of players) if (t !== bot && t.hp > 0 && dist(t, bot) < 6) {
          const yieldWay = bot.medic ? 0.05 : t.medic || r.operation && !t.bot || (r.ball || foe).bearer === t.id ? 3 : 0.35;
          dx += (bot.x - t.x) * yieldWay;
          dz += (bot.z - t.z) * yieldWay;
        }
        const desired = Math.atan2(dx, dz), err = wrap(desired - bot.yaw);
        bot.turn = Math.max(-1, Math.min(1, err * 2));
        bot.drive = dist(bot, goal) > 2 && Math.abs(err) < 1.18 ? 1 : 0;
        if (!bot.sample || r.elapsed - bot.sample.time > 1.4) {
          if (bot.sample && bot.drive && dist(bot, bot.sample) < 0.65) bot.back = r.elapsed + 0.8;
          bot.sample = { ...pos(bot), time: r.elapsed };
        }
        if (bot.medic && goal !== bot && bot.back > r.elapsed && (bot.ramReady || 0) <= r.elapsed) {
          bot.ramReady = r.elapsed + 3;
          for (const other of players) {
            if (other === bot || other.hp <= 0 || !other.bot || dist(bot, other) > 6) continue;
            const d = Math.max(0.1, dist(bot, other));
            const x = (other.x - bot.x) / d, z = (other.z - bot.z) / d;
            if (x * Math.sin(desired) + z * Math.cos(desired) < 0.15) continue;
            other.impact = { x: x * 5, y: 0, z: z * 5 };
          }
        }
        if (bot.back > r.elapsed && !(bot.medic && goal === bot)) {
          bot.drive = -1;
          bot.turn = bot.botIndex % 2 ? 1 : -1;
        }
        if (bot.medic && goal === bot) {
          bot.drive = bot.turn = 0;
        }
        if (seen && bot.gun === "Railgun" && bot.cooldown > 0.5 && dist(bot, seen) < 28 && !carrying && !bot.medic) bot.drive = 0;
        bot.desiredAim = lastSeen ? Math.atan2(lastSeen.x - bot.x, lastSeen.z - bot.z) : desired;
        bot.pitch = seen ? Math.atan2(seen.y + 1.2 - ctx.sim.muzzleHeight(bot), Math.max(1, dist(seen, bot) - 3)) : 0;
        bot.fire = !bot.medic && !!seen && dist(bot, seen) < 85 && Math.abs(wrap(bot.aim - bot.desiredAim)) < 0.18;
      }
    }
    function advance(r, ctx, dt) {
      if (!r.started || r.finished) return;
      if (r.atlas) ctx.step(dt);
      if (r.operation) return iron.advance(r, ctx, dt);
      const live = [...r.players.values()].filter(rebirth.grounded);
      const near = (t, p) => dist(t, p) < 3.8 && Math.abs(t.y - p.y) < 2 && ctx.sim.visiblePoint(t, { ...p, y: p.y + 1.2 });
      rebirth.advance(r, ctx, dt, live, near);
      if (r.finished) return;
      if (r.atlas === titans.ATLAS) titans.drones(r, dt);
      if (r.atlas && r.gold && ctx.map.floor(r.gold.p.x, r.gold.p.z) == null) r.gold = null;
      if (r.elapsed >= r.nextDrop) {
        const spots = ctx.drops || [];
        if (spots.length) r.gold = { p: spots[r.dropNo % spots.length].p, high: 20, kind: 1 + r.dropNo % 3 };
        r.nextDrop += 40;
        r.dropNo++;
      }
      if (r.gold) {
        r.gold.high = Math.max(0, r.gold.high - 4 * dt);
        const pick = !r.gold.high && live.find((t) => near(t, r.gold.p));
        if (pick) {
          pick.wing = r.gold.kind;
          pick.wingUntil = r.elapsed + 14;
          r.gold = null;
        }
      }
      for (const p of r.players.values()) {
        if (p.hp <= 0 || p.wingUntil <= r.elapsed) {
          p.wing = 0;
          continue;
        }
        if (p.wing === 1) p.hp = Math.min(p.maxHP, p.hp + dt * 9);
        if (p.wing === 3) p.shield = Math.min(p.maxShield, p.shield + dt * 15);
      }
    }
    function packet(r, p) {
      if (r.atlas) return {
        title: atlas.names[r.atlas],
        atlas: r.atlas,
        night: r.night,
        ...r.field,
        ...rebirth.packet(r, p),
        flags: r.flags,
        walls: [],
        gold: r.gold || null,
        drone: p?.wing || 0,
        boost: p?.wing ? Math.max(0, p.wingUntil - r.elapsed) : 0,
        weather: 0.5 - 0.5 * Math.cos(r.elapsed * 0.107 + (r.atlas === 4 ? 2 : 0))
      };
      return {
        title: sectors[r.map].title,
        ...iron.packet(r, p),
        ...rebirth.packet(r, p),
        flags: r.flags,
        walls: r.walls,
        gold: r.gold || null,
        drone: p?.wing || 0,
        boost: p?.wing ? Math.max(0, p.wingUntil - r.elapsed) : 0,
        weather: 0.5 - 0.5 * Math.cos(r.elapsed * 0.093)
      };
    }
    function season(now = Date.now()) {
      return new Date(now).toISOString().slice(0, 7);
    }
    function week(now = Date.now()) {
      return new Date(now - (new Date(now).getUTCDay() + 6) % 7 * 864e5).toISOString().slice(0, 10);
    }
    function record(p, t, r) {
      const month = r.roundSeason || season(), round = r.week || week();
      if (!p.flagLeague || p.flagLeague.month !== month) p.flagLeague = { month, rating: 1e3, played: 0 };
      const league = p.flagLeague, won = r.scores[t.team] > r.scores[1 - t.team];
      league.played++;
      league.rating = Math.max(0, league.rating + (r.draw ? 0 : won ? 20 : -12));
      if (!p.flagCup || p.flagCup.round !== round) p.flagCup = { round, best: {} };
      const best = p.flagCup.best;
      best[r.map] = Math.max(best[r.map] || 0, (won ? 30 : r.draw ? 10 : 0) + 15 * (t.captures || 0) + Math.min(10, t.kills));
    }
    function board(players) {
      const month = season(), round = week();
      const rank = players.filter((p) => p.flagLeague?.month === month).map((p) => ({ name: p.name, value: p.flagLeague.rating })).sort((a, b) => b.value - a.value).slice(0, 5);
      const cup = players.filter((p) => p.flagCup?.round === round).map((p) => ({ name: p.name, value: Object.values(p.flagCup.best).reduce((a, b) => a + b, 0), maps: Object.keys(p.flagCup.best).length })).sort((a, b) => b.value - a.value).slice(0, 5);
      return { month, round, rank, cup };
    }
    module2.exports = { atlasArena: (r, rules) => atlas.arena(r, rules, routes, faces), capacity, patrolGoal, escorts, remember, sectors, arena, setup, fill, join, steer, advance, packet, record, board, week };
  }
});

// network/round.cjs
var require_round = __commonJS({
  "network/round.cjs"(exports2, module2) {
    "use strict";
    var { randomUUID: randomUUID2 } = require("node:crypto");
    var points = require_control_points();
    function canRepeat(room) {
      return room.finished && room.rewardSettled && !room.practice && room.solo === void 0 && room.players.size >= 2 && room.players.size === room.finalSize && [...room.players.values()].every((p) => !p.bot && !p.disconnectedUntil && p.ws.readyState === 1);
    }
    function vote(room, p, context) {
      if (!canRepeat(room)) return;
      p.repeat = true;
      if (![...room.players.values()].every((t) => t.repeat)) return;
      const next = {
        id: randomUUID2(),
        map: room.map,
        mode: room.mode,
        climate: room.climate,
        league: room.league,
        closed: room.closed,
        teamBattle: room.teamBattle,
        players: /* @__PURE__ */ new Map(),
        observers: room.observers,
        seats: /* @__PURE__ */ new Map(),
        reservations: /* @__PURE__ */ new Map(),
        elapsed: 0,
        scores: [0, 0],
        started: false,
        finished: false,
        shots: [],
        projectiles: []
      };
      for (const prev of room.players.values()) {
        const tank = {};
        for (const k of ["id", "accountId", "ws", "name", "avatar", "league", "hull", "gun", "livery", "hullLevel", "gunLevel", "team", "moduleSlots", "moduleLevels", "lastInput"]) tank[k] = prev[k];
        Object.assign(tank, { activeSeconds: 0, matchXP: 0, startXP: prev.ws.account?.xp || 0, kills: 0, assists: 0, deaths: 0, captures: 0, warp: prev.warp });
        if (!context.sim.spawn(tank, next)) return;
        next.players.set(tank.id, tank);
      }
      if (next.mode === "points") points.install(next, context.data, context.sim);
      for (const tank of room.players.values()) {
        const fresh = next.players.get(tank.id);
        for (const k of Object.keys(tank)) delete tank[k];
        next.players.set(fresh.id, Object.assign(tank, fresh));
      }
      for (const k of Object.keys(room)) delete room[k];
      Object.assign(room, next);
    }
    function finish(room) {
      if (room.finalSize !== void 0) return;
      room.finalSize = room.players.size;
      if (room.solo !== void 0) return;
      if (room.teamBattle) room.draw = room.scores[0] === room.scores[1];
      else {
        const best = Math.max(...[...room.players.values()].map((p) => p.kills));
        room.draw = [...room.players.values()].filter((p) => p.kills === best).length > 1;
      }
    }
    module2.exports = { vote, canRepeat, finish };
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/constants.js"(exports2, module2) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module2.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: Symbol("kIsForOnEventAttribute"),
      kListener: Symbol("kListener"),
      kStatusCode: Symbol("status-code"),
      kWebSocket: Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/buffer-util.js"(exports2, module2) {
    "use strict";
    var { websocketMask, websocketUnmask } = require("http");
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (data instanceof ArrayBuffer) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module2.exports = {
      concat,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (websocketMask) {
      module2.exports.mask = function(source, mask, output, offset, length) {
        if (length < 24) _mask(source, mask, output, offset, length);
        else websocketMask(source, mask, output, offset, length);
      };
      module2.exports.unmask = function(buffer, mask) {
        if (buffer.length < 24) _unmask(buffer, mask);
        else websocketUnmask(buffer, mask);
      };
    } else if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = require("bufferutil");
        module2.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module2.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/limiter.js"(exports2, module2) {
    "use strict";
    var kDone = Symbol("kDone");
    var kRun = Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module2.exports = Limiter;
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/permessage-deflate.js"(exports2, module2) {
    "use strict";
    var zlib = require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = Symbol("permessage-deflate");
    var kTotalLength = Symbol("total-length");
    var kCallback = Symbol("callback");
    var kBuffers = Symbol("buffers");
    var kError = Symbol("error");
    var zlibLimiter;
    var PerMessageDeflate = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        const params = response[0];
        if (this._options.clientNoContextTakeover === false && params.client_no_context_takeover) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                const num = +value;
                if (!Number.isInteger(num) || num < 8 || num > 15) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = num;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              const num = +value;
              if (!Number.isInteger(num) || num < 8 || num > 15) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = num;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          const err = this._inflate[kError];
          if (err) {
            this._inflate.close();
            this._inflate = null;
            callback(err);
            return;
          }
          const data2 = bufferUtil.concat(
            this._inflate[kBuffers],
            this._inflate[kTotalLength]
          );
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module2.exports = PerMessageDeflate;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this[kError] = new RangeError("Max payload size exceeded");
      this[kError].code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      this[kError][kStatusCode] = 1009;
      this.removeListener("data", inflateOnData);
      this.reset();
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      if (this[kError]) {
        this[kCallback](this[kError]);
        return;
      }
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/validation.js"(exports2, module2) {
    "use strict";
    var { isUtf8 } = require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module2.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module2.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = require("utf-8-validate");
        module2.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/receiver.js"(exports2, module2) {
    "use strict";
    var { Writable } = require("stream");
    var PerMessageDeflate = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._opcode === 8 && this._state == GET_INFO) return cb();
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        if (n === this._buffers[0].length) return this._buffers.shift();
        if (n < this._buffers[0].length) {
          const buf = this._buffers[0];
          this._buffers[0] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + n,
            buf.length - n
          );
          return new FastBuffer(buf.buffer, buf.byteOffset, n);
        }
        const dst = Buffer.allocUnsafe(n);
        do {
          const buf = this._buffers[0];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(this._buffers.shift(), offset);
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[0] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this._loop = false;
              return;
          }
        } while (this._loop);
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        const buf = this.consume(2);
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        this._mask = void 0;
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module2.exports = Receiver;
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/sender.js"(exports2, module2) {
    "use strict";
    var { Duplex } = require("stream");
    var { randomFillSync } = require("crypto");
    var {
      types: { isUint8Array }
    } = require("util");
    var PerMessageDeflate = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) {
          return dataLength ? [target, data] : [target];
        }
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (!dataLength) return [target];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module2.exports = Sender;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/event-target.js"(exports2, module2) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = Symbol("kCode");
    var kData = Symbol("kData");
    var kError = Symbol("kError");
    var kMessage = Symbol("kMessage");
    var kReason = Symbol("kReason");
    var kTarget = Symbol("kTarget");
    var kType = Symbol("kType");
    var kWasClean = Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module2.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/extension.js"(exports2, module2) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push(offers, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token, params);
      } else {
        if (paramName === void 0) {
          push(params, token, true);
        } else if (mustUnescape) {
          push(params, paramName, token.replace(/\\/g, ""));
        } else {
          push(params, paramName, token);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension) => {
        let configurations = extensions[extension];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module2.exports = { format, parse };
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/websocket.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events");
    var https = require("https");
    var http2 = require("http");
    var net = require("net");
    var querystring = require("querystring");
    var tls = require("tls");
    var { randomBytes: randomBytes2, createHash } = require("crypto");
    var { Duplex, Readable } = require("stream");
    var { URL: URL2 } = require("url");
    var PerMessageDeflate = require_permessage_deflate();
    var Receiver = require_receiver();
    var Sender = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            if (!options || options.protocols === void 0) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              if (options.protocols === void 0) {
                protocols = [];
              } else if (Array.isArray(options.protocols)) {
                protocols = options.protocols;
              } else {
                protocols = [options.protocols];
              }
            } else {
              protocols = [protocols];
            }
          }
          options = initAsClient(this, address, protocols, options);
        } else {
          this._isServer = true;
        }
        if (options.autoPong) {
          this._autoPong = true;
          this._autoPongComplete = () => autoPongComplete(this);
          this._pendingAutoPongs = 0;
          this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
        }
        this._closeTimeout = options.closeTimeout;
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate.extensionName]) {
          this._extensions[PerMessageDeflate.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        this._readyState = _WebSocket.CLOSING;
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket.prototype.addEventListener = addEventListener;
    WebSocket.prototype.removeEventListener = removeEventListener;
    module2.exports = WebSocket;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        protocols: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        parsedUrl = new URL2(parsedUrl);
        parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes2(16).toString("base64");
      const request = isSecure ? https.request : http2.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        const username = querystring.unescape(parsedUrl.username);
        const password = querystring.unescape(parsedUrl.password);
        opts.auth = `${username}:${password}`;
      }
      if (isIpcUrl) {
        const i = opts.path.indexOf(":");
        if (i === -1) {
          opts.socketPath = opts.path;
          opts.path = "";
        } else {
          opts.socketPath = opts.path.slice(0, i);
          opts.path = opts.path.slice(i + 1);
        }
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        req = websocket._req = request(opts);
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("response", (res) => {
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
      return opts;
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeCode = code;
      if (reason.length === 0) {
        websocket._closeMessage = EMPTY_BUFFER;
      } else {
        websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
        websocket._closeMessage.set(reason);
      }
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong && websocket.readyState === WebSocket.OPEN) {
        if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
          websocket.terminate();
        } else {
          websocket._pendingAutoPongs++;
          websocket.pong(data, !this._isServer, websocket._autoPongComplete);
        }
      }
      websocket.emit("ping", data);
    }
    function autoPongComplete(websocket) {
      websocket._pendingAutoPongs--;
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket.CLOSED) return;
      if (websocket.readyState === WebSocket.OPEN) {
        websocket._readyState = WebSocket.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk = this.read(this._readableState.length);
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket.CLOSING;
        this.destroy();
      }
    }
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/stream.js"(exports2, module2) {
    "use strict";
    var WebSocket = require_websocket();
    var { Duplex } = require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module2.exports = createWebSocketStream;
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/subprotocol.js"(exports2, module2) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module2.exports = { parse };
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/lib/websocket-server.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events");
    var http2 = require("http");
    var { Duplex } = require("stream");
    var { createHash } = require("crypto");
    var extension = require_extension();
    var PerMessageDeflate = require_permessage_deflate();
    var subprotocol = require_subprotocol();
    var WebSocket = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Number} [options.maxPendingAutoPongs=60] The maximum number of
       *     pending automatic pongs
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          maxPendingAutoPongs: 60,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http2.createServer((req, res) => {
            const body = http2.STATUS_CODES[426];
            res.writeHead(426, {
              "Content-Length": body.length,
              "Content-Type": "text/plain"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = +req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message);
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== 13 && version !== 8) {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate.extensionName]);
              extensions[PerMessageDeflate.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === 8 ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate.extensionName]) {
          const params = extensions[PerMessageDeflate.extensionName].params;
          const value = extension.format({
            [PerMessageDeflate.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module2.exports = WebSocketServer;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http2.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http2.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// ../../../../workspace/v36/src/network/node_modules/ws/index.js
var require_ws = __commonJS({
  "../../../../workspace/v36/src/network/node_modules/ws/index.js"(exports2, module2) {
    "use strict";
    var createWebSocketStream = require_stream();
    var extension = require_extension();
    var PerMessageDeflate = require_permessage_deflate();
    var Receiver = require_receiver();
    var Sender = require_sender();
    var subprotocol = require_subprotocol();
    var WebSocket = require_websocket();
    var WebSocketServer = require_websocket_server();
    WebSocket.createWebSocketStream = createWebSocketStream;
    WebSocket.extension = extension;
    WebSocket.PerMessageDeflate = PerMessageDeflate;
    WebSocket.Receiver = Receiver;
    WebSocket.Sender = Sender;
    WebSocket.Server = WebSocketServer;
    WebSocket.subprotocol = subprotocol;
    WebSocket.WebSocket = WebSocket;
    WebSocket.WebSocketServer = WebSocketServer;
    module2.exports = WebSocket;
  }
});

// network/matchmaking.cjs
var require_matchmaking = __commonJS({
  "network/matchmaking.cjs"(exports2, module2) {
    "use strict";
    var { randomUUID: randomUUID2, randomBytes: randomBytes2 } = require("node:crypto");
    var MAPS = ["SandboxBattle", "FoundryBattle", "QuarryBattle", "PolarBattle", "RuinsBattle", "ForestBattle", "VolcanoBattle", "PortBattle", "NeonBattle", "HeliosBattle", "LockBattle", "PripyatBattle", "ChernobylBattle", "StationBattle", "BreakwaterBattle", "MesaBattle", "AuroraBattle", "GlacierBattle"];
    var capacity = 4;
    var reserveMs = 45e3;
    var expandMs = 8e3;
    function league(p) {
      return Math.min(3, Math.floor((p?.rating || 0) / 100));
    }
    function participant(rooms, id) {
      for (const [name, room] of rooms) for (const player of room.players.values())
        if (id && player.accountId === id) return { name, room, player };
    }
    function canWatch(p, r, player) {
      return !!(p && !r.closed && !r.practice && r.solo === void 0 && !r.finished && player && !player.disconnectedUntil && p.friends?.includes(player.accountId) && player.ws.account?.friends?.includes(p.id));
    }
    function watchEntry(p, friend, rooms) {
      const game = friend && participant(rooms, friend.id);
      if (!game || !canWatch(p, game.room, game.player)) return null;
      const { room, player, name } = game;
      return { map: room.map, room: name, watch: friend.username, climate: room.climate || "day", hull: player.hull, gun: player.gun };
    }
    function advanceTeams(room) {
      if (!room.teamBattle || room.mode === "points" || !room.started || room.finished) return;
      const gap = Math.abs(room.scores[0] - room.scores[1]);
      if (gap < 10) {
        delete room.mercyAt;
        return;
      }
      room.mercyAt ??= room.elapsed + 30;
      if (room.elapsed + 1e-6 >= room.mercyAt) {
        room.finished = true;
        room.early = true;
        room.projectiles.length = 0;
      }
    }
    function counts(room) {
      const n = [0, 0];
      for (const p of room.players.values()) n[p.team]++;
      for (const s of room.seats.values()) n[s.team]++;
      return n;
    }
    function createLobby(db, clock = Date.now) {
      const groups = /* @__PURE__ */ new Map(), invitations = /* @__PURE__ */ new Map(), queue = /* @__PURE__ */ new Map(), seen = /* @__PURE__ */ new Map();
      const groupOf = (p) => groups.get(p.id);
      const squad = (p) => groupOf(p)?.members || [p];
      const idOf = (p) => groupOf(p)?.id;
      function cancel(p) {
        for (const m of squad(p)) queue.delete(m.id);
      }
      function leave(p) {
        const g = groupOf(p);
        cancel(p);
        if (!g) return;
        groups.delete(p.id);
        g.members = g.members.filter((q) => q !== p);
        if (g.members.length === 1) groups.delete(g.members[0].id);
        for (const [id, i] of invitations) if (i.group === g) invitations.delete(id);
      }
      function pending(rooms, p) {
        for (const [name, r] of rooms) if (!r.finished && r.seats?.has(p.id))
          return { room: name, map: r.map, climate: r.climate, closed: r.closed, mode: r.mode };
      }
      function busy(rooms, p) {
        return participant(rooms, p.id) || pending(rooms, p);
      }
      function createRoom(rooms, q, closed) {
        const r = {
          id: randomUUID2(),
          teamBattle: true,
          closed,
          mode: q.mode,
          map: q.map,
          climate: q.climate,
          league: q.league,
          players: /* @__PURE__ */ new Map(),
          seats: /* @__PURE__ */ new Map(),
          scores: [0, 0],
          elapsed: 0,
          started: false,
          finished: false,
          shots: [],
          projectiles: []
        };
        rooms.set("mm-" + randomBytes2(9).toString("hex"), r);
        return r;
      }
      function seat(room, q, side) {
        queue.delete(q.leader.id);
        q.members.forEach((p, index) => room.seats.set(p.id, { team: side == null ? index % 2 : side, until: clock() + reserveMs }));
      }
      function pump(rooms) {
        const now = clock();
        for (const [id, i] of invitations) if (i.until <= now) invitations.delete(id);
        for (const [id, q] of queue) if (q.members.some((m) => now - (seen.get(m.id) ?? -Infinity) > 3e4 || m.bannedUntil > now || busy(rooms, m))) queue.delete(id);
        const waiting = [...queue.values()].sort((a, b) => b.members.length - a.members.length || a.since - b.since);
        for (const q of waiting) {
          if (!queue.has(q.leader.id)) continue;
          const wider = now - q.since >= expandMs;
          const compatible = (r2) => r2.mode === q.mode && r2.map === q.map && r2.climate === q.climate && (r2.league === q.league || wider);
          let best = null;
          for (const r2 of rooms.values()) {
            if (!r2.teamBattle || r2.finished || r2.closed || r2.elapsed >= 140 || r2.mercyAt || !compatible(r2)) continue;
            const n = counts(r2), team = n[0] <= n[1] ? 0 : 1;
            if (n[team] + q.members.length > capacity || n[team] + q.members.length > n[1 - team] + 1) continue;
            if (!best || best.delta < Math.abs(n[0] - n[1])) best = { r: r2, team, delta: Math.abs(n[0] - n[1]) };
          }
          if (best) {
            seat(best.r, q, best.team);
            continue;
          }
          const candidates = waiting.filter((x) => x !== q && queue.has(x.leader.id) && compatible(x)).sort((a, b) => Math.abs(a.league - q.league) - Math.abs(b.league - q.league));
          if (q.members.length === 1 && !wider && waiting.some((group) => queue.has(group.leader.id) && group.members.length > 1 && compatible(group) && now - group.since < expandMs && group.since <= q.since)) continue;
          const pair = candidates.find((x) => x.members.length === q.members.length);
          const opposite = pair ? [pair] : wider ? candidates.filter((x) => x.members.length === 1).slice(0, q.members.length) : [];
          if (opposite.reduce((sum, x) => sum + x.members.length, 0) !== q.members.length) continue;
          const r = createRoom(rooms, q, false);
          seat(r, q, 0);
          for (const x of opposite) seat(r, x, 1);
        }
      }
      function handle(p, m, rooms) {
        const now = clock();
        seen.set(p.id, now);
        pump(rooms);
        const g = groupOf(p), leader = g?.members[0] || p;
        const friend = () => db.players.find((x) => x.username === String(m.username || "").toLowerCase() && x.username && p.friends?.includes(x.id) && x.friends?.includes(p.id));
        const requireLeader = () => {
          if (p !== leader) throw Error("\u0414\u043E\u0441\u0442\u0443\u043F\u043D\u043E \u0442\u043E\u043B\u044C\u043A\u043E \u043A\u043E\u043C\u0430\u043D\u0434\u0438\u0440\u0443 \u043E\u0442\u0440\u044F\u0434\u0430");
        };
        const idle = () => {
          if (queue.has(leader.id) || squad(p).some((x) => busy(rooms, x))) throw Error("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u0435 \u0431\u043E\u0439 \u0438\u043B\u0438 \u043F\u043E\u0438\u0441\u043A");
        };
        switch (m.action || "list") {
          case "list":
            break;
          case "watch": {
            if (busy(rooms, p) || queue.has(leader.id)) throw Error("\u0412\u044B \u0443\u0436\u0435 \u0432 \u0431\u043E\u044E \u0438\u043B\u0438 \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u0438");
            const entry = watchEntry(p, friend(), rooms);
            if (!entry) throw Error("\u042D\u0442\u043E\u0442 \u0431\u043E\u0439 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0434\u043B\u044F \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430");
            return { entry };
          }
          case "invite": {
            requireLeader();
            idle();
            const other = friend();
            if (!other || other.quietUntil > now || other.bannedUntil > now || groupOf(other) || busy(rooms, other) || queue.has(other.id)) throw Error("\u0414\u0440\u0443\u0433 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D");
            if (g?.members.length >= capacity) throw Error("\u0412 \u043E\u0442\u0440\u044F\u0434\u0435 \u0443\u0436\u0435 \u0447\u0435\u0442\u044B\u0440\u0435 \u0438\u0433\u0440\u043E\u043A\u0430");
            const group = g || { id: randomUUID2(), members: [p] };
            groups.set(p.id, group);
            invitations.set(other.id, { group, until: now + 12e4 });
            break;
          }
          case "decline":
            invitations.delete(p.id);
            break;
          case "accept": {
            const group = invitations.get(p.id)?.group, owner = group?.members[0];
            idle();
            if (g || !owner || groupOf(owner) !== group || group.members.length >= capacity || queue.has(owner.id) || !p.friends?.includes(owner.id) || !owner.friends?.includes(p.id) || group.members.some((x) => busy(rooms, x)))
              throw Error("\u041F\u0440\u0438\u0433\u043B\u0430\u0448\u0435\u043D\u0438\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E");
            group.members.push(p);
            groups.set(p.id, group);
            invitations.delete(p.id);
            break;
          }
          case "leave":
            leave(p);
            break;
          case "cancel":
            cancel(p);
            break;
          case "queue":
          case "private": {
            requireLeader();
            idle();
            const members = squad(p).slice();
            if (members.some((x) => now - (seen.get(x.id) ?? -Infinity) > 3e4 || x.bannedUntil > now)) throw Error("\u041D\u0435 \u0432\u0441\u0435 \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0438 \u0432 \u0430\u043D\u0433\u0430\u0440\u0435");
            if (!MAPS.includes(m.map) || !["day", "night", "winter"].includes(m.climate) || m.climate === "winter" && m.map !== "QuarryBattle") throw Error("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0443\u044E \u043A\u0430\u0440\u0442\u0443");
            if (m.mode !== void 0 && !["points", "kills"].includes(m.mode)) throw Error("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0440\u0435\u0436\u0438\u043C \u0431\u043E\u044F");
            const q2 = { members, leader: p, mode: m.mode || "kills", map: m.map, climate: m.climate, since: now, league: Math.max(...members.map(league)) };
            if (m.action === "private") {
              if (members.length < 2) throw Error("\u0414\u043B\u044F \u0437\u0430\u043A\u0440\u044B\u0442\u043E\u0433\u043E \u0431\u043E\u044F \u043D\u0443\u0436\u043D\u044B \u0445\u043E\u0442\u044F \u0431\u044B \u0434\u0432\u043E\u0435");
              seat(createRoom(rooms, q2, true), q2, null);
            } else {
              queue.set(p.id, q2);
              pump(rooms);
            }
            break;
          }
          default:
            throw Error("\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u043E\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435");
        }
        const party = squad(p), q = queue.get(party[0].id);
        return {
          members: party.map((x) => ({ name: x.name, online: now - (seen.get(x.id) ?? -Infinity) <= 3e4, league: league(x), self: x === p })),
          leader: party[0] === p,
          group: !!groupOf(p),
          invite: invitations.get(p.id)?.group.members[0].name,
          queued: q ? { mode: q.mode, map: q.map, climate: q.climate, seconds: Math.floor((now - q.since) / 1e3) } : null,
          entry: pending(rooms, p)
        };
      }
      return { handle, idOf, pump, leave, squadIds: (p) => squad(p).map((member) => member.id) };
    }
    module2.exports = { createLobby, advanceTeams, participant, league, canWatch, watchEntry, MAPS };
  }
});

// network/training.cjs
var require_training = __commonJS({
  "network/training.cjs"(exports2, module2) {
    "use strict";
    var angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    function checkpoint(room, p, step) {
      room.training = { step, x: p.x, z: p.z, aim: p.aim, shots: p.shotsFired || 0, modules: p.moduleActivations || 0 };
    }
    function install(room, p) {
      room.started = true;
      room.limit = 600;
      room.difficulty = 0;
      p.team = 0;
      checkpoint(room, p, 0);
    }
    function fork(p, map) {
      if (!map?.move) return;
      const leg = (start, angle2, n) => {
        const x = Math.sin(angle2), z = Math.cos(angle2);
        let at = start;
        for (let i = 0; i < n; i++) {
          const next = map.move(at, x, z, false);
          if (!next || Math.hypot(next.x - at.x - x, next.z - at.z - z) > 0.05) return;
          at = next;
        }
        return { x: at.x, y: at.y, z: at.z };
      };
      for (const n of [9, 6]) {
        for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
          const heading = p.yaw + turn * Math.PI / 4;
          const paths = [];
          for (const side of [-1, 1]) {
            const gate = leg(p, heading + side * Math.PI / 4, n);
            const ring = gate && leg(gate, heading, n);
            if (ring) paths.push({ gate, ring });
          }
          if (paths.length === 2) return paths;
        }
      }
    }
    function advance(room, p, map) {
      if (room.finished || !p || !room.training) return;
      const t = room.training;
      if (room.drill && t.step === 5) {
        const inside = (q) => Math.abs(p.y - q.y) < 2 && Math.hypot(p.x - q.x, p.z - q.z) <= 3;
        if (t.flanks.length === 2) {
          const chosen = t.flanks.find((path2) => inside(path2.gate));
          if (chosen) t.flanks = [chosen];
        } else if (inside(t.flanks[0].ring)) {
          room.drill = false;
          checkpoint(room, p, room.returnStep);
        }
        return;
      }
      if (t.step === 4 && !t.cover) {
        t.shots = p.shotsFired || 0;
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          if (map.wallDistance({ x: p.x, y: p.y + 1, z: p.z }, { x: Math.sin(a), y: 0, z: Math.cos(a) }, 5) < 5) {
            t.cover = { x: p.x, z: p.z };
            break;
          }
        }
        return;
      }
      if (t.step === 4 && (p.shotsFired || 0) > t.shots && !t.firingPosition) {
        t.shots = p.shotsFired;
        if (Math.hypot(p.x - t.cover.x, p.z - t.cover.z) >= 3) t.firingPosition = { x: p.x, z: p.z };
      }
      const done = t.step === 0 ? Math.hypot(p.x - t.x, p.z - t.z) >= 8 : t.step === 1 ? Math.abs(angle(p.aim - t.aim)) >= Math.PI / 4 : t.step === 2 ? (p.shotsFired || 0) > t.shots : t.step === 3 ? (p.moduleActivations || 0) > t.modules : t.step === 4 && t.firingPosition && Math.hypot(p.x - t.firingPosition.x, p.z - t.firingPosition.z) >= 8;
      if (!done) return;
      if (room.drill) {
        room.drill = false;
        checkpoint(room, p, room.returnStep);
        return;
      }
      checkpoint(room, p, t.step + 1);
      if (room.training.step === 4) {
        room.finished = true;
        room.victory = true;
        room.projectiles.length = 0;
      }
    }
    module2.exports = { install, advance };
    function repeat(room, p, step, map) {
      if (step === -1 && room.drill && !room.finished) {
        room.drill = false;
        checkpoint(room, p, room.returnStep);
        return;
      }
      if (room.finished || room.drill || !Number.isInteger(step) || step < 0 || step > 5) return;
      if (step === 5) {
        if (room.map !== "SandboxBattle" || room.training.step !== 3) return;
        const flanks = fork(p, map);
        if (!flanks) return;
        room.returnStep = 3;
        room.drill = true;
        checkpoint(room, p, 5);
        room.training.flanks = flanks;
        return;
      }
      if (step > room.training.step && step !== 4) return;
      room.returnStep = room.training.step;
      room.drill = true;
      checkpoint(room, p, step);
      if (step === 3) p.moduleReady = Array(17).fill(0);
    }
    module2.exports.repeat = repeat;
  }
});

// network/lobby.cjs
var require_lobby = __commonJS({
  "network/lobby.cjs"(exports2, module2) {
    "use strict";
    var crypto = require("node:crypto");
    var cup = require_cup();
    var titans = require_titans();
    var capacity = (r) => r.operation ? 1 : r.front ? cup.capacity(r) : CAPACITY;
    var CAPACITY = 8;
    var LEASE_MS = 12e4;
    var variant = (r) => r.atlas === titans.ATLAS ? { sport: r.sport ?? 0, sector: r.sector ?? 0 } : {};
    function validateVariant(m, atlas) {
      for (const key of ["sport", "sector"]) {
        const id = m[key];
        if (id !== void 0 && (!Number.isInteger(id) || id < 0 || id > (atlas === titans.ATLAS ? 3 : 0))) throw Error("unknown_" + key);
      }
    }
    function createLobby(rooms, maps, { clock = Date.now } = {}) {
      const invitations = /* @__PURE__ */ new Map();
      const humanPlayers = (room) => [...room.players.values()].filter((p) => !p.bot);
      const activeRoom = (id) => [...rooms.entries()].find(([, r]) => humanPlayers(r).some((p) => p.accountId === id));
      const reservation = (id) => [...rooms.entries()].find(([, r]) => r.reservations?.has(id));
      function unreserve(room, id) {
        room?.reservations?.delete(id);
        room?.reservedRig?.delete(id);
      }
      function cleanup() {
        const now = clock();
        for (const [name, room] of rooms) {
          for (const [id, expires] of room.reservations || []) if (expires <= now || room.finished) unreserve(room, id);
          if (!room.players.size && !room.reservations?.size && !room.seats?.size) rooms.delete(name);
        }
        for (const [id, i] of invitations) {
          const room = rooms.get(i.room);
          if (i.expires <= now || !room || !listed(room) || !room.reservations?.has(i.to)) invitations.delete(id);
        }
      }
      const listed = (r) => (r.front || !r.teamBattle) && !r.closed && r.solo === void 0 && !r.practice && !r.finished && (!r.started || r.elapsed < 150);
      function occupancy(room, except) {
        const humans = humanPlayers(room);
        return humans.length + [...room.reservations || []].filter(([id]) => id !== except && !humans.some((p) => p.accountId === id)).length;
      }
      function canJoin(room, id) {
        return occupancy(room, id) < capacity(room);
      }
      function release(id) {
        for (const room of rooms.values()) unreserve(room, id);
        for (const [key, i] of invitations) if (i.to === id) invitations.delete(key);
      }
      function reserve(name, p, rig) {
        const room = rooms.get(name);
        if (!room || !listed(room) || !canJoin(room, p.id)) throw Error("room_unavailable");
        const active = activeRoom(p.id);
        if (active) throw Error("already_in_battle");
        if (room.atlas === titans.ATLAS) {
          if (rig === void 0) rig = room.reservedRig?.get(p.id) ?? titans.WALKER;
          if (!titans.valid(rig)) throw Error("unknown_rig");
        }
        release(p.id);
        room.reservations ??= /* @__PURE__ */ new Map();
        const expires = clock() + LEASE_MS;
        room.reservations.set(p.id, expires);
        if (room.atlas === titans.ATLAS) {
          (room.reservedRig ??= /* @__PURE__ */ new Map()).set(p.id, rig);
          return { room: name, map: room.map, expires, rig, ...variant(room) };
        }
        return { room: name, map: room.map, expires };
      }
      function quick(p, map, front = false, operation = 0, atlas = 0, night = false, rig, sport = 0, sector = 0) {
        if (!maps.has(map)) throw Error("unknown_map");
        if (activeRoom(p.id)) throw Error("already_in_battle");
        const matches = (r) => (r.atlas || 0) === atlas && !!r.night === night && (r.operation || 0) === operation && (r.sport || 0) === sport && (r.sector || 0) === sector && !!r.front === front && r.map === map && listed(r);
        const own = reservation(p.id);
        if (own && matches(own[1])) return reserve(own[0], p, rig);
        const candidates = [...rooms].filter(([, r]) => !operation && matches(r) && canJoin(r, p.id));
        candidates.sort((a, b) => Number(a[1].started) - Number(b[1].started) || occupancy(b[1]) - occupancy(a[1]));
        if (candidates.length) return reserve(candidates[0][0], p, rig);
        if (rooms.size >= 64) throw Error("server_busy");
        const name = (front ? "cup-" : "sw-") + crypto.randomBytes(5).toString("hex");
        rooms.set(name, { ...front ? { atlas, night, ...variant({ atlas, sport, sector }), operation, front: true, teamBattle: true, mode: "ctf", serial: 0, scores: [0, 0], seats: /* @__PURE__ */ new Map() } : {}, id: crypto.randomUUID(), map, players: /* @__PURE__ */ new Map(), reservations: /* @__PURE__ */ new Map(), elapsed: 0, started: false, finished: false, shots: [], projectiles: [] });
        return reserve(name, p, rig);
      }
      const mutual = (p, q) => q && q.id !== p.id && !(q.bannedUntil > clock()) && (p.friends || []).includes(q.id) && (q.friends || []).includes(p.id);
      function snapshot(p, accounts, group) {
        const own = reservation(p.id);
        const assigned = [...rooms.values()].find((r) => r.closed && !r.finished && (r.seats?.get(p.id)?.until > clock() || humanPlayers(r).some((member) => member.accountId === p.id)));
        return {
          groupSize: group.length,
          online: [...rooms.values()].filter(listed).reduce((n, r) => n + humanPlayers(r).filter((m) => !m.disconnectedUntil).length, 0),
          privateMatch: assigned ? { map: assigned.map, mode: assigned.mode } : null,
          rooms: [...rooms].filter(([, r]) => !r.operation && listed(r)).slice(0, 64).map(([name, r]) => ({
            name,
            map: r.map,
            players: humanPlayers(r).filter((m) => !m.disconnectedUntil).length,
            ...variant(r),
            free: Math.max(0, capacity(r) - occupancy(r)),
            needed: group.filter((id) => !r.reservations?.has(id) && !humanPlayers(r).some((m) => m.accountId === id)).length,
            reserved: occupancy(r) - humanPlayers(r).length,
            capacity: capacity(r),
            front: !!r.front,
            atlas: r.atlas,
            night: r.night,
            available: Math.max(0, capacity(r) - occupancy(r, p.id)),
            started: !!r.started,
            remaining: Math.max(0, 180 - r.elapsed)
          })),
          invitations: [...invitations].filter(([, i]) => i.to === p.id && mutual(p, accounts.find((q) => q.id === i.from))).map(([id, i]) => ({ id, from: accounts.find((q) => q.id === i.from).name, room: i.room, map: rooms.get(i.room).map, ...variant(rooms.get(i.room)), expires: i.expires })),
          friends: accounts.filter((q) => mutual(p, q)).map((q) => ({ id: q.id, name: q.name, busy: !!activeRoom(q.id) })),
          reservation: own ? { ...variant(own[1]), ...own[1].reservedRig ? { rig: own[1].reservedRig.get(p.id) } : {}, ...own[1].atlas ? { atlas: own[1].atlas, night: own[1].night } : {}, ...own[1].operation ? { operation: own[1].operation } : {}, room: own[0], map: own[1].map, expires: own[1].reservations.get(p.id) } : null
        };
      }
      function handle(p, m, accounts, group = [p.id]) {
        cleanup();
        let joined;
        switch (m.action || "list") {
          case "list":
            break;
          case "atlas":
            if (!Number.isInteger(m.atlas) || m.atlas < 1 || m.atlas > titans.ATLAS) throw Error("unknown_atlas");
            if (m.atlas === titans.ATLAS && !titans.valid(m.rig)) throw Error("unknown_rig");
            validateVariant(m, m.atlas);
            joined = quick(p, "HeliosBattle", true, 0, m.atlas, m.night === true, m.rig, m.sport, m.sector);
            break;
          case "iron":
            if (!Number.isInteger(m.operation) || m.operation < 1 || m.operation > 5 || !Object.hasOwn(cup.sectors, m.map)) throw Error("unknown_operation");
            joined = quick(p, m.map, true, m.operation);
            break;
          case "cup":
            if (!Object.hasOwn(cup.sectors, m.map)) throw Error("unknown_map");
            joined = quick(p, m.map, true);
            break;
          case "quick":
            joined = quick(p, m.map);
            break;
          case "join": {
            const room = rooms.get(m.room);
            if (!room) throw Error("room_unavailable");
            validateVariant(m, room.atlas);
            if (m.sport !== void 0 && m.sport !== (room.sport ?? 0) || m.sector !== void 0 && m.sector !== (room.sector ?? 0))
              throw Error("room_unavailable");
            joined = reserve(m.room, p, m.rig);
            break;
          }
          case "leave":
            release(p.id);
            break;
          case "invite": {
            const friend = accounts.find((q) => q.id === m.friendId);
            if (!mutual(p, friend)) throw Error("friend_required");
            if (friend.quietUntil > clock() || activeRoom(friend.id)) throw Error("friend_busy");
            let own = activeRoom(p.id) || reservation(p.id);
            if (!own) {
              joined = quick(p, m.map);
              own = [joined.room, rooms.get(joined.room)];
            } else if (!activeRoom(p.id)) joined = reserve(own[0], p);
            const [name, room] = own;
            if (!listed(room) || !canJoin(room, friend.id)) throw Error("room_unavailable");
            if (invitations.size >= 2e3) throw Error("server_busy");
            const previous = reservation(friend.id);
            if (previous && previous[0] !== name) throw Error("friend_busy");
            const pending = [...invitations.values()].find((i) => i.to === friend.id && i.room === name);
            if (pending && pending.from !== p.id) throw Error("friend_busy");
            const heldByInvite = !previous || pending?.heldByInvite === true;
            const lease = heldByInvite ? reserve(name, friend) : { expires: room.reservations.get(friend.id) };
            for (const [id, i] of invitations) if (i.from === p.id && i.to === friend.id) invitations.delete(id);
            invitations.set(crypto.randomUUID(), { from: p.id, to: friend.id, room: name, heldByInvite, expires: lease.expires });
            break;
          }
          case "accept": {
            const invite = invitations.get(m.id);
            if (!invite || invite.to !== p.id || !mutual(p, accounts.find((q) => q.id === invite.from))) throw Error("invitation_expired");
            joined = reserve(invite.room, p);
            invitations.delete(m.id);
            break;
          }
          case "decline": {
            const invite = invitations.get(m.id);
            if (!invite || invite.to !== p.id) throw Error("invitation_expired");
            if (invite.heldByInvite) unreserve(rooms.get(invite.room), p.id);
            invitations.delete(m.id);
            break;
          }
          default:
            throw Error("unknown_action");
        }
        return { ...snapshot(p, accounts, group), joined, serverTime: clock() };
      }
      return { handle, cleanup, canJoin, consume(room, id) {
        unreserve(room, id);
        for (const [key, i] of invitations) if (i.to === id) invitations.delete(key);
      } };
    }
    module2.exports = { createLobby, CAPACITY, LEASE_MS };
  }
});

// network/arena.cjs
var require_arena = __commonJS({
  "network/arena.cjs"(exports2, module2) {
    "use strict";
    var cup = require_cup();
    var round = require_round();
    var points = require_control_points();
    var fs2 = require("node:fs");
    var path2 = require("node:path");
    var crypto = require("node:crypto");
    var { WebSocketServer, WebSocket } = require_ws();
    var { geometry } = require_geometry();
    var { createSimulation, clamp, wrap } = require_simulation();
    var { MAPS, advanceTeams, canWatch, participant, league } = require_matchmaking();
    function roster(room) {
      return { type: "roster", players: [...room.players.values()].map((p) => ({
        id: p.id,
        name: p.name || p.id,
        hull: p.hull,
        gun: p.gun,
        kills: p.kills,
        assists: p.assists || 0,
        captures: p.captures || 0,
        deaths: p.deaths,
        team: p.team,
        modules: p.moduleSlots || [],
        livery: p.livery,
        league: p.league || 0,
        away: !!p.disconnectedUntil,
        avatar: p.avatar
      })) };
    }
    var developer = require_developer();
    var solo = require_solo();
    var training = require_training();
    function allowedHost(host, port) {
      return typeof host === "string" && ["127.0.0.1:" + port, "localhost:" + port, "[::1]:" + port].includes(host.toLowerCase());
    }
    function attachArena2(server, options = {}) {
      const base = options.base || path2.join(__dirname, "../Builds"), rules = options.rules || JSON.parse(fs2.readFileSync(path2.join(base, "arena-rules.json"), "utf8"));
      const maps = /* @__PURE__ */ new Map();
      for (const name of MAPS) {
        let build = function() {
          if (ctx) return ctx;
          const data = options.maps?.[name] || JSON.parse(fs2.readFileSync(path2.join(base, "arena-" + name + ".json"), "utf8"));
          const map = geometry(data);
          return ctx = { data, map, sim: createSimulation(data, map, rules) };
        };
        let ctx;
        maps.set(name, options.lazyMaps ? {
          get data() {
            return build().data;
          },
          get map() {
            return build().map;
          },
          get sim() {
            return build().sim;
          }
        } : build());
      }
      const cupMaps = /* @__PURE__ */ new Map(), atlasMaps = /* @__PURE__ */ new WeakMap();
      function contextFor(r) {
        if (!r.front) return maps.get(r.map);
        if (r.atlas) {
          if (!atlasMaps.has(r)) atlasMaps.set(r, cup.atlasArena(r, rules));
          return atlasMaps.get(r);
        }
        if (!cupMaps.has(r.map)) cupMaps.set(r.map, cup.arena(r.map, maps.get(r.map).data, rules));
        return cupMaps.get(r.map);
      }
      const rooms = /* @__PURE__ */ new Map(), wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
      const lobby = require_lobby().createLobby(rooms, maps);
      const send = (ws, message) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (ws.bufferedAmount > 262144) {
          ws.terminate();
          return;
        }
        ws.send(JSON.stringify(message));
      };
      server.on("upgrade", (req, socket, head) => {
        const port = server.address()?.port;
        if (options.authenticate && !options.authenticate(req) || req.url !== "/arena" || !(options.publicOrigin ? req.headers.host === new URL(options.publicOrigin).host : allowedHost(req.headers.host, port)) || req.headers.origin && req.headers.origin !== (options.publicOrigin || "http://" + req.headers.host) || wss.clients.size >= 32) {
          socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
          return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          ws.account = options.authenticate?.(req);
          ws.authValid = () => !options.authenticate || !!options.authenticate(req);
          wss.emit("connection", ws);
        });
      });
      wss.on("connection", (ws) => {
        let observer = null;
        let player = null, room = null, lastToken = performance.now(), tokens = 60;
        ws.alive = true;
        ws.on("pong", () => {
          ws.alive = true;
        });
        const timeout = setTimeout(() => {
          if (!player && !observer) ws.terminate();
        }, 5e3);
        const reject = (reason) => {
          ws.close(1008, reason);
          setTimeout(() => {
            if (ws.readyState !== WebSocket.CLOSED) ws.terminate();
          }, 500).unref();
        };
        ws.on("message", (buffer, binary) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          if (!ws.authValid()) {
            reject("Session expired");
            return;
          }
          const now = performance.now();
          tokens = Math.min(60, tokens + (now - lastToken) * 0.04);
          lastToken = now;
          if (--tokens < 0) {
            reject("Rate limit");
            return;
          }
          let m;
          try {
            if (binary) throw Error();
            m = JSON.parse(buffer.toString());
            if (!m || Array.isArray(m) || typeof m !== "object") throw Error();
          } catch {
            reject("Invalid JSON object");
            return;
          }
          if (m.type === "ping" && (player || observer) && Number.isFinite(m.sent)) {
            send(ws, { type: "pong", sent: m.sent });
            return;
          }
          if (observer) {
            reject("Read only");
            return;
          }
          if (m.type === "join" && !player) {
            if (m.revision !== void 0 && m.revision !== 3) {
              reject("Client update required");
              return;
            }
            if (m.watch !== void 0) {
              const r = rooms.get(m.room), friend = r && [...r.players.values()].find((p) => p.ws.account?.username === m.watch);
              if (m.protocol !== 2 || !r || m.map !== r.map || !friend || participant(rooms, ws.account?.id) || !canWatch(ws.account, r, friend)) {
                reject("Spectator unavailable");
                return;
              }
              clearTimeout(timeout);
              observer = { ws, friend };
              (r.observers ??= /* @__PURE__ */ new Set()).add(observer);
              ws.once("close", () => r.observers.delete(observer));
              send(ws, { type: "welcome", revision: 3, canPaint: true, observer: true, id: friend.id, protocol: 2, room: m.room, map: r.map });
              send(ws, roster(r));
              return;
            }
            const sim = maps.get(m.map)?.sim;
            if (m.solo !== void 0 && (!Number.isInteger(m.solo) || ![0, 1, 2, 5, 6, 7, 8, 9].includes(m.solo) || !Number.isInteger(m.difficulty) || m.difficulty < 0 || m.difficulty > 2 || m.practice)) {
              reject("Invalid solo operation");
              return;
            }
            if (m.protocol !== 2 || typeof m.room !== "string" || !/^[-A-Za-z0-9_]{1,24}$/.test(m.room) || !sim || !sim.hulls.has(m.hull) || !sim.weapons.has(m.gun)) {
              reject("Invalid protocol, map or loadout");
              return;
            }
            if (ws.account && (!ws.account.inventory.includes(m.hull) || !ws.account.inventory.includes(m.gun))) {
              reject("Equipment is not owned");
              return;
            }
            const previous2 = ws.account && [...rooms.values()].flatMap((r) => [...r.players.values()].filter((p) => p.accountId === ws.account.id).map((p) => ({ r, p })))[0];
            if (previous2) {
              const { r, p } = previous2;
              if (r === rooms.get(m.room) && r.map === m.map && p.disconnectedUntil > now && p.ws.readyState !== WebSocket.OPEN) {
                room = r;
                player = p;
                player.ws = ws;
                player.disconnectedUntil = 0;
                player.lastInput = now;
                clearTimeout(timeout);
                send(ws, { type: "welcome", revision: 3, canPaint: true, protocol: 2, id: p.id, room: m.room, map: r.map, practice: !!r.practice, resumed: true, developer: r.atlas !== 8 && developer.permitted(ws.account, r) });
                return;
              }
              reject("Account already in battle");
              return;
            }
            let candidate = rooms.get(m.room);
            const seat = candidate?.seats?.get(ws.account?.id);
            if ((candidate?.front || m.room.startsWith("cup-")) && (!candidate?.front || !ws.account || !(candidate.reservations?.get(ws.account.id) > Date.now()))) {
              reject("Cup reservation required");
              return;
            }
            if ((candidate?.teamBattle && !candidate.front || m.room.startsWith("mm-")) && (!seat || seat.until <= Date.now() || m.solo !== void 0)) {
              reject("Reservation required");
              return;
            }
            if (candidate && (candidate.solo !== void 0 || m.solo !== void 0)) {
              reject("Private solo operation");
              return;
            }
            const practice = m.practice === true;
            if (practice && ws.account?.role !== "owner") {
              reject("Owner required for practice");
              return;
            }
            if (candidate && !!candidate.practice !== practice) {
              reject("Room type mismatch");
              return;
            }
            lobby.cleanup();
            candidate = rooms.get(m.room);
            if (candidate && (!lobby.canJoin(candidate, ws.account?.id) || candidate.finished || candidate.map !== m.map)) {
              send(ws, { type: "error", message: "Room full, finished or uses another map." });
              reject("Room unavailable");
              return;
            }
            room = candidate || { id: crypto.randomUUID(), practice, solo: m.solo, map: m.map, players: /* @__PURE__ */ new Map(), elapsed: 0, started: false, finished: false, shots: [], projectiles: [] };
            const level = (part) => Math.max(0, Math.min(3, ws.account?.upgrades?.find((u) => u.part === part)?.level || 0));
            player = { id: crypto.randomBytes(8).toString("hex"), accountId: ws.account?.id, activeSeconds: 0, hull: m.hull, gun: m.gun, hullLevel: level(m.hull), gunLevel: level(m.gun), ws, kills: 0, assists: 0, captures: 0, startXP: ws.account?.xp || 0, matchXP: 0, deaths: 0, lastInput: now, hp: 0, moduleSlots: ws.account?.modules?.slots.slice(), moduleLevels: ws.account?.modules?.levels.slice() };
            if (!(room.front ? cup.join(room, player, contextFor(room)) : sim.spawn(player, room))) {
              player = null;
              reject("No free spawn");
              return;
            }
            player.name = ws.account?.name;
            player.league = league(ws.account);
            player.avatar = ws.account?.avatar;
            if (seat) {
              player.team = seat.team;
              room.seats.delete(player.accountId);
              player.protectedUntil = room.elapsed + 2;
            }
            room.players.set(player.id, player);
            lobby.consume(room, ws.account?.id);
            if (room.front) cup.fill(room, contextFor(room).sim);
            if (room.mode === "points" && !room.points) points.install(room, maps.get(m.map).data, sim);
            if (room.solo === 7) training.install(room, player);
            else if (room.solo !== void 0) {
              try {
                solo.install(room, sim, maps.get(m.map).data, m.difficulty);
              } catch {
                room = null;
                player = null;
                reject("Solo map unavailable");
                return;
              }
            }
            rooms.set(m.room, room);
            clearTimeout(timeout);
            send(ws, { type: "welcome", revision: 3, canPaint: true, protocol: 2, id: player.id, room: m.room, map: m.map, practice: !!room.practice, developer: room.atlas !== 8 && developer.permitted(ws.account, room) });
            return;
          }
          if (m.type === "livery" && player) {
            if (typeof m.livery === "string" && /^[0-9]{19}$/.test(m.livery) && Object.keys(m).length === 2)
              player.livery = m.livery === "0000000000000000000" ? void 0 : m.livery;
            return;
          }
          if (m.type === "rematch" && player) {
            if (room.front) return;
            round.vote(room, player, maps.get(room.map));
            return;
          }
          if (m.type === "signal" && player) {
            if (room.teamBattle && room.started && !room.finished && room.points?.[m.point] && Number.isInteger(m.point) && now >= (player.nextSignal || 0) && ["defend", "attack", "help"].includes(m.kind)) {
              player.nextSignal = now + 3e3;
              for (const ally of room.players.values()) if (ally.team === player.team && !ally.disconnectedUntil)
                send(ally.ws, { type: "signal", point: m.point, kind: m.kind, name: player.name });
            }
            return;
          }
          if (m.type === "skill" && player) {
            if (room.atlas === 8) require_mobility().use(room, player, contextFor(room), m.skill);
            return;
          }
          if (m.type === "pass" && player) {
            if (room.atlas === 8) require_rebirth().pass(room, player, contextFor(room));
            return;
          }
          if (m.type === "developer" && player && room.atlas !== 8) {
            const result = developer.command(ws.account, room, player, m, maps.get(room.map).map, now);
            send(ws, { type: "developer-result", ...result });
            return;
          }
          if (m.type === "repeat-step" && player && room.solo === 7) {
            training.repeat(room, player, m.step, contextFor(room).map);
            return;
          }
          if (m.type === "module" && player && Number.isInteger(m.slot) && m.slot >= 0 && m.slot < 4) {
            const id = player.moduleSlots?.[m.slot];
            if (contextFor(room).sim.activate(room, player, m.slot)) player.moduleActivations = (player.moduleActivations || 0) + 1;
            else {
              const left = Math.ceil((player.moduleReady?.[id] || 0) - room.elapsed);
              const reason = room.finished ? "\u041C\u0430\u0442\u0447 \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D" : !room.started ? "\u0414\u043E\u0436\u0434\u0438\u0442\u0435\u0441\u044C \u0441\u0442\u0430\u0440\u0442\u0430" : player.hp <= 0 ? "\u0414\u043E\u0436\u0434\u0438\u0442\u0435\u0441\u044C \u0432\u043E\u0437\u0440\u043E\u0436\u0434\u0435\u043D\u0438\u044F" : room.atlas === 8 && player.empUntil > room.elapsed ? "\u041C\u043E\u0434\u0443\u043B\u0438 \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u042D\u041C\u0418" : room.atlas === 8 && player.flipped ? "\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043F\u043E\u0434\u043D\u0438\u043C\u0438\u0442\u0435 \u043C\u0430\u0448\u0438\u043D\u0443" : room.atlas === 8 && (player.falling || player.flight || (player.jump || player.perch) && [0, 8, 12, 14].includes(id)) ? "\u0414\u043B\u044F \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438 \u043D\u0443\u0436\u043D\u0430 \u0437\u0435\u043C\u043B\u044F" : left > 0 ? "\u041F\u0435\u0440\u0435\u0437\u0430\u0440\u044F\u0434\u043A\u0430 \xB7 " + left + " \u0441" : "\u041B\u0438\u043C\u0438\u0442 \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432";
              send(ws, { type: "notice", message: reason });
            }
            return;
          }
          if (m.type === "input" && player && [m.drive, m.turn, m.aim, m.pitch].every((v) => Number.isFinite(v) && Math.abs(v) < 1e4) && typeof m.fire === "boolean") {
            player.drive = clamp(m.drive, -1, 1);
            player.turn = clamp(m.turn, -1, 1);
            player.desiredAim = wrap(m.aim);
            player.pitch = clamp(m.pitch, -0.6, 0.6);
            player.fire = m.fire;
            player.lastInput = now;
            return;
          }
          reject("Invalid message");
        });
        ws.on("close", (code) => {
          clearTimeout(timeout);
          if (room && player && player.ws === ws) {
            player.drive = player.turn = player.speed = 0;
            player.fire = false;
            if (code !== 1e3 && code !== 1008 && ws.authValid()) player.disconnectedUntil = performance.now() + 3e4;
            else room.players.delete(player.id);
            if (!room.players.size && !room.seats?.size && !room.reservations?.size) {
              for (const o of room.observers || []) o.ws.close(1e3, "Match ended");
              for (const [name, r] of rooms) if (r === room) rooms.delete(name);
            }
          }
        });
        ws.on("error", () => {
        });
      });
      let previous = performance.now(), accumulator = 0, ticks = 0, maxTickMs = 0;
      const timer = setInterval(() => {
        const start = performance.now(), now = start;
        accumulator += Math.min(0.25, (now - previous) / 1e3);
        previous = now;
        lobby.cleanup();
        while (accumulator >= 0.05) {
          accumulator -= 0.05;
          ticks++;
          for (const room of rooms.values()) {
            for (const p of room.players.values()) {
              if (p.bot) continue;
              if (p.disconnectedUntil) {
                if (now >= p.disconnectedUntil || !p.ws.authValid()) room.players.delete(p.id);
                continue;
              }
              if (now - p.lastInput > 15e3 || !p.ws.authValid()) p.ws.terminate();
            }
            if (room.seats) {
              for (const [id, seat] of room.seats) if (seat.until <= Date.now()) room.seats.delete(id);
            }
            if (![...room.players.values()].some((p) => !p.bot)) {
              if (room.seats?.size || room.reservations?.size) continue;
              for (const o of room.observers || []) o.ws.close(1e3, "Match ended");
              for (const [name, r] of rooms) if (r === room) rooms.delete(name);
              continue;
            }
            const context = contextFor(room);
            if (room.front && !room.finished) {
              if (room.players.size < cup.capacity(room)) cup.fill(room, context.sim);
              cup.steer(room, context, now);
            }
            if (room.solo !== void 0 && room.solo !== 7 && !room.finished) solo.steer(room, context.map, now, context.sim);
            context.sim.tick(room, 0.05, now);
            if (room.mode === "points") {
              points.advance(room, context.sim, 0.05);
              if (room.finished && !room.rewardSettled) points.finalize(room);
            }
            if (room.front) cup.advance(room, context, 0.05);
            else advanceTeams(room);
            if (room.solo === 7) training.advance(room, [...room.players.values()].find((p) => !p.bot), context.map);
            else if (room.solo !== void 0) solo.advance(room, context.sim, 0.05);
            if (room.solo !== 7) require_supply_drops().tick(room, context.data, context.map, (...args) => {
              try {
                return options.collectDrop?.(...args);
              } catch {
                console.error("Drop deferred");
                return false;
              }
            });
            if (room.started && !room.finished) {
              for (const p of room.players.values()) if (!p.bot && !p.disconnectedUntil && p.hp > 0 && now - p.lastInput < 500 && (p.onObjective || Math.abs(p.drive) > 0.1 || Math.abs(p.turn) > 0.1 || p.fire)) p.activeSeconds += 0.05;
            }
            if (room.finished) {
              round.finish(room);
              if (!room.retryAt || now >= room.retryAt) {
                try {
                  options.settle?.(room);
                } catch {
                  room.retryAt = now + 3e3;
                  console.error("Settlement deferred");
                }
              }
            }
          }
        }
        for (const room of rooms.values()) {
          const table = room.lastRosterSize !== room.players.size || !room.nextRoster || room.nextRoster <= now;
          const board = table ? roster(room) : null;
          if (table) {
            room.nextRoster = now + 1e3;
            room.lastRosterSize = room.players.size;
          }
          for (const p of room.players.values()) {
            if (p.bot || p.disconnectedUntil) continue;
            const ready = !room.front || p.sentInput !== p.lastInput || !p.sentAt || now - p.sentAt >= 500;
            if (room.front && !room.observers?.size && !room.observers?.length && (!ready || p.ws.bufferedAmount >= 65536)) {
              if (room.shots.length) {
                const queue = p.pendingFx ??= [];
                for (const shot of room.shots) queue.push(shot);
                if (queue.length > 12) queue.splice(0, queue.length - 12);
              }
              if (board && p.ws.bufferedAmount < 65536) send(p.ws, board);
              continue;
            }
            const packet = contextFor(room).sim.packet(room, p);
            if (room.front) packet.cup = cup.packet(room, p);
            packet.tick = ticks;
            packet.match = room.id;
            packet.activeSeconds = Math.floor(p.activeSeconds || 0);
            packet.requiredSeconds = options.guestLeague && room.atlas === 8 ? 10 : room.practice || room.closed || room.solo === 7 ? 0 : room.solo === void 0 ? 60 : 30;
            if (room.finished) {
              if (options.onRoundEnd && !room.summarySent) {
                room.summarySent = true;
                options.onRoundEnd({ match: room.id, atlas: room.atlas, sport: room.sport || 0, sector: room.sector || 0, activeSeconds: Math.floor(p.activeSeconds || 0), won: room.scores?.[p.team] > room.scores?.[1 - p.team], draw: !!room.draw, xp: Math.max(0, Math.floor(p.matchXP || 0)), kills: p.kills || 0, captures: p.captures || 0 });
              }
              packet.captureLog = room.captureLog;
              packet.rematch = !room.front && round.canRepeat(room);
              packet.votes = [...room.players.values()].filter((t) => t.repeat).length;
              packet.voted = !!p.repeat;
            }
            if (!room.front || p.ws.bufferedAmount < 65536) {
              if (ready) {
                if (p.pendingFx?.length) {
                  send(p.ws, { ...packet, shots: p.pendingFx.concat(packet.shots) });
                  p.pendingFx.length = 0;
                } else send(p.ws, packet);
                if (room.front) {
                  p.sentInput = p.lastInput;
                  p.sentAt = now;
                }
              }
              if (board) send(p.ws, board);
            }
            for (const o of room.observers || []) if (o.friend === p) {
              if (!o.ws.authValid() || !canWatch(o.ws.account, room, p) && !room.finished) {
                o.ws.close(1e3, "Viewing ended");
                continue;
              }
              send(o.ws, packet);
              if (board) send(o.ws, board);
              if (room.finished) o.ws.close(1e3, "Match ended");
            }
          }
          for (const o of room.observers || []) if (!room.players.has(o.friend.id) || o.friend.disconnectedUntil) o.ws.close(1e3, "Friend left");
          room.shots.length = 0;
        }
        maxTickMs = Math.max(maxTickMs, performance.now() - start);
      }, 50);
      const heartbeat = setInterval(() => {
        for (const ws of wss.clients) {
          if (!ws.alive) {
            ws.terminate();
            continue;
          }
          ws.alive = false;
          ws.ping();
        }
      }, 1e4);
      server.on("close", () => {
        clearInterval(timer);
        clearInterval(heartbeat);
        for (const ws of wss.clients) ws.terminate();
        wss.close();
      });
      return { rooms, maps, rules, wss, lobby, stats: () => ({ ticks, maxTickMs, connections: wss.clients.size, rooms: rooms.size }) };
    }
    module2.exports = { attachArena: attachArena2, geometry, allowedHost };
  }
});

// network/league38.cjs
var require_league38 = __commonJS({
  "network/league38.cjs"(exports2, module2) {
    "use strict";
    var { ATLAS } = require_titans();
    var empty = () => [0, 0, 0, 0];
    var sum = (values) => values.reduce((a, b) => a + b, 0);
    var count = (n) => Number.isSafeInteger(n) && n >= 0 ? n : 0;
    var index = (n) => Number.isInteger(n) && n >= 0 && n < 4;
    var validName = (s) => typeof s === "string" && /^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9 -]{2,19}$/.test(s);
    function clanName(value) {
      const name = typeof value === "string" ? value.trim().replace(/ +/g, " ") : "";
      if (!validName(name)) throw Error("invalid_name");
      return name;
    }
    function pilot() {
      return { points: 0, played: 0, wins: 0, best: empty(), clan: "", contribution: empty(), history: [] };
    }
    function record(p, result) {
      const { match, atlas, sport = 0, sector = 0, activeSeconds, won, draw } = result;
      if (atlas !== ATLAS || !index(sport) || !index(sector) || !Number.isFinite(activeSeconds) || activeSeconds < 10 || typeof match !== "string" || !match || match.length > 64 || p.history.some((r) => r.match === match)) return;
      const points = (won ? 30 : draw ? 15 : 5) + 2 * Math.min(count(result.kills), 10) + 5 * Math.min(count(result.captures), 3);
      p.points += points;
      p.played++;
      if (won) p.wins++;
      p.best[sport] = Math.max(p.best[sport], points);
      if (p.clan) p.contribution[sport] = Math.max(p.contribution[sport], points);
      p.history.unshift({ match, sport, sector, points, won: !!won, draw: !!draw });
      p.history.length = Math.min(p.history.length, 12);
      return true;
    }
    function personal(p) {
      return { ...p, cup: sum(p.best), best: [...p.best], contribution: [...p.contribution], history: p.history.map((r) => ({ ...r })) };
    }
    function membership(p, body, clans) {
      if (body.action === "leave") {
        if (!p.clan) throw Error("no_clan");
        p.clan = "";
        p.contribution = empty();
        return;
      }
      if (body.action !== "join" && body.action !== "create") throw Error("unknown_action");
      if (p.clan) throw Error("already_member");
      const name = clanName(body.name);
      const existing = clans.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (body.action === "create" && existing) throw Error("name_taken");
      if (body.action === "join" && !existing) throw Error("missing_clan");
      p.clan = existing?.name || name;
    }
    function createLeague2(inBattle = () => false) {
      const players = /* @__PURE__ */ new Map(), settled = /* @__PURE__ */ new WeakSet();
      function register(account) {
        players.set(account.id, { ...pilot(), name: account.name });
      }
      function clubs() {
        const groups = /* @__PURE__ */ new Map();
        for (const p of players.values()) {
          if (!p.clan) continue;
          if (!groups.has(p.clan)) groups.set(p.clan, { name: p.clan, members: 0, points: 0 });
          const group = groups.get(p.clan);
          group.members++;
          group.points += sum(p.contribution);
        }
        return [...groups.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
      }
      function handle(account, body) {
        const p = players.get(account.id);
        if (!p) throw Error("login_required");
        if (body?.action !== "board") {
          if (inBattle(account.id)) throw Error("in_battle");
          membership(p, body || {}, clubs());
        }
        const pilots = [];
        for (const q of players.values()) {
          if (!q.played && q !== p && (!p.clan || p.clan !== q.clan)) continue;
          pilots.push({
            name: q.name,
            self: q === p,
            clan: q.clan,
            played: q.played,
            points: q.points,
            cup: sum(q.best),
            events: q.best.filter(Boolean).length,
            contribution: sum(q.contribution)
          });
        }
        return { me: personal(p), clans: clubs(), pilots };
      }
      function settle(room) {
        if (!room.finished || !room.started || !room.front || room.atlas !== ATLAS || room.practice || settled.has(room)) return;
        settled.add(room);
        for (const tank of room.players.values()) {
          const p = players.get(tank.accountId);
          if (!p || tank.bot || tank.disconnectedUntil || ![0, 1].includes(tank.team)) continue;
          const [a, b] = room.scores;
          record(p, {
            match: room.id,
            atlas: room.atlas,
            sport: room.sport,
            sector: room.sector,
            activeSeconds: tank.activeSeconds,
            won: tank.team === 0 ? a > b : b > a,
            draw: a === b,
            kills: tank.kills,
            captures: tank.captures
          });
        }
      }
      return { register, forget: (id) => players.delete(id), settle, handle };
    }
    function createSolo(storage) {
      const key = "warden.league.38";
      let p = pilot(), saved = !!storage;
      function read() {
        if (!saved) return;
        try {
          const raw = JSON.parse(storage.getItem(key));
          p = pilot();
          if (!raw) return;
          for (const k of ["played", "wins", "points"]) p[k] = count(raw[k]);
          if (validName(raw.clan)) p.clan = raw.clan;
          const scores = (values) => empty().map((_, i) => Math.min(count(values?.[i]), 65));
          p.best = scores(raw.best);
          if (p.clan) p.contribution = scores(raw.contribution);
          if (Array.isArray(raw.history)) p.history = raw.history.filter((r) => r && index(r.sport) && index(r.sector) && typeof r.match === "string" && count(r.points) > 0 && r.points <= 65).slice(0, 12);
        } catch (e) {
          if (e instanceof SyntaxError) p = pilot();
          else saved = false;
        }
      }
      function write() {
        if (saved) try {
          storage.setItem(key, JSON.stringify(p));
        } catch {
          saved = false;
        }
      }
      function handle(body) {
        read();
        if (body.action !== "board") {
          if (!["create", "leave"].includes(body.action)) throw Error("unknown_action");
          membership(p, body, []);
          write();
        }
        return { me: personal(p), saved };
      }
      function finish(result) {
        read();
        if (result && record(p, result)) write();
      }
      return { handle, finish };
    }
    module2.exports = { createLeague: createLeague2, createSolo };
  }
});

// network/modules.cjs
var require_modules = __commonJS({
  "network/modules.cjs"(exports2, module2) {
    "use strict";
    var count = 17;
    var groups = [[0, 7, 8, 10, 12, 13], [0, 7, 8, 10, 12, 13], [1, 2, 3, 4, 5, 6, 9, 11, 14], [1, 2, 3, 4, 5, 6, 9, 11, 14], [15], [16]];
    function initialize(p) {
      if (!p.modules) p.modules = { levels: Array(count).fill(1), blueprints: Array(count).fill(0), slots: [0, 7, 3, 5, 15, 16] };
      const m = p.modules;
      for (const key of ["levels", "blueprints"]) if (!Array.isArray(m[key])) m[key] = [];
      for (let i = 0; i < count; i++) {
        m.levels[i] = Number.isInteger(m.levels[i]) ? Math.max(1, Math.min(5, m.levels[i])) : 1;
        m.blueprints[i] = Number.isInteger(m.blueprints[i]) ? Math.max(0, m.blueprints[i]) : 0;
      }
      if (!Array.isArray(m.slots) || m.slots.length !== 6) m.slots = [0, 7, 3, 5, 15, 16];
    }
    function transact(p, category, item) {
      initialize(p);
      const m = p.modules;
      if (category === "module-equip") {
        const [slot, id] = String(item).split(":").map(Number);
        if (!Number.isInteger(slot) || !Number.isInteger(id) || !groups[slot]?.includes(id)) throw Error("\u041D\u0435\u0441\u043E\u0432\u043C\u0435\u0441\u0442\u0438\u043C\u044B\u0439 \u0441\u043B\u043E\u0442 \u043C\u043E\u0434\u0443\u043B\u044F");
        if (m.slots.some((value, index) => value === id && index !== slot)) throw Error("\u041C\u043E\u0434\u0443\u043B\u044C \u0443\u0436\u0435 \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D");
        m.slots[slot] = id;
      } else if (category === "module-upgrade") {
        const id = Number(item);
        if (!Number.isInteger(id) || id < 0 || id >= count) throw Error("\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u043C\u043E\u0434\u0443\u043B\u044C");
        const level = m.levels[id];
        if (level >= 5) throw Error("\u041C\u0430\u043A\u0441\u0438\u043C\u0430\u043B\u044C\u043D\u044B\u0439 \u0443\u0440\u043E\u0432\u0435\u043D\u044C");
        if (m.blueprints[id] < level * 10 || p.balance < level * 150) throw Error("\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u0447\u0435\u0440\u0442\u0435\u0436\u0435\u0439 \u0438\u043B\u0438 \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u043E\u0432");
        m.blueprints[id] -= level * 10;
        p.balance -= level * 150;
        m.levels[id]++;
      } else if (category === "module-blueprints") {
        const id = Number(item);
        if (!Number.isInteger(id) || id < 0 || id >= count) throw Error("\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u043C\u043E\u0434\u0443\u043B\u044C");
        if (p.balance < 100) throw Error("\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u043E\u0432");
        p.balance -= 100;
        m.blueprints[id] += 5;
      } else return false;
      p.revision++;
      return true;
    }
    module2.exports = { initialize, transact, groups };
  }
});

// network/cosmetics.cjs
var require_cosmetics = __commonJS({
  "network/cosmetics.cjs"(exports2, module2) {
    var rarity = (name) => ["Cryosteel", "Skin Frost"].includes(name) ? 1 : ["Amethyst", "Skin Prism"].includes(name) ? 2 : ["Aurum", "Skin Sovereign"].includes(name) ? 3 : 0;
    var weight = (name) => [12, 4, 2, 1][rarity(name)];
    function odds(paints) {
      const names = Object.keys(paints), total = names.reduce((sum, n) => sum + weight(n), 0);
      return names.map((name) => ({ name, rarity: rarity(name), chance: weight(name) / total }));
    }
    function pick(paints) {
      const names = Object.keys(paints);
      let roll = require("crypto").randomInt(names.reduce((sum, n) => sum + weight(n), 0));
      for (const name of names) {
        roll -= weight(name);
        if (roll < 0) return name;
      }
    }
    module2.exports = { rarity, weight, odds, pick };
  }
});

// network/economy.cjs
var require_economy = __commonJS({
  "network/economy.cjs"(exports2, module2) {
    "use strict";
    var series = require_equipment_series();
    var hulls2 = ["Wasp", "Hornet", "Hunter", "Viking", "Dictator", "Titan", "Mammoth", ...series.hulls];
    var guns2 = ["Smoky", "Twins", "Railgun", "Firebird", "M65 Vulcan", ...series.guns];
    var prices = { Wasp: 0, Smoky: 0, Hunter: 150, Firebird: 150, Twins: 200, Titan: 250, Hornet: 250, "M65 Vulcan": 250, Dictator: 300, Viking: 350, Railgun: 350, Mammoth: 450 };
    for (const id of [...series.hulls, ...series.guns]) prices[id] = 500;
    function initialize(p) {
      if (!p.containers || typeof p.containers !== "object" || Array.isArray(p.containers)) p.containers = {};
      if (!Number.isSafeInteger(p.containers.paint) || p.containers.paint < 0) p.containers.paint = 0;
      require_modules().initialize(p);
      if (!p.inventory) {
        p.inventory = ["Wasp", "Smoky"];
        p.upgrades = [];
        p.loadout = { hull: "Wasp", gun: "Smoky", paint: "" };
      }
      p.importPending = false;
      if (!Number.isSafeInteger(p.tankcoins) || p.tankcoins < 0) p.tankcoins = 0;
      if (!Number.isSafeInteger(p.premiumUntil)) p.premiumUntil = 0;
      if (!Array.isArray(p.cosmetics)) p.cosmetics = [];
    }
    function transact(p, m, paints) {
      initialize(p);
      if (m.revision !== p.revision) throw Error("\u041F\u0440\u043E\u0444\u0438\u043B\u044C \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F. \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435.");
      const category = m.category, item = m.item;
      if (require_modules().transact(p, category, item)) return;
      if (category === "container") {
        if (item !== "paint") throw Error("\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u043A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440");
        const names = Object.keys(paints);
        if (!names.length) throw Error("\u041A\u0430\u0442\u0430\u043B\u043E\u0433 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D");
        const free = p.containers.paint > 0;
        if (!free && p.balance < 150) throw Error("\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u043E\u0432");
        const reward = require_cosmetics().pick(paints), key = "paint:" + reward;
        const duplicate = p.inventory.includes(key);
        if (free) p.containers.paint--;
        else p.balance -= 150;
        if (duplicate) p.balance += 50;
        else p.inventory.push(key);
        p.lastContainer = { paint: reward, duplicate, compensation: duplicate ? 50 : 0, source: free ? "inventory" : "purchase" };
        p.revision++;
        return;
      }
      if (category === "premium" || category === "cosmetic") {
        const cost = category === "premium" && item === "7days" ? 100 : category === "cosmetic" && item === "gold-name" ? 50 : null;
        if (cost === null) throw Error("\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u0442\u043E\u0432\u0430\u0440");
        if (category === "cosmetic" && p.cosmetics.includes(item)) throw Error("\u0423\u0436\u0435 \u043F\u0440\u0438\u043E\u0431\u0440\u0435\u0442\u0435\u043D\u043E");
        if (p.tankcoins < cost) throw Error("\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u0442\u0430\u043D\u043A\u043E\u0438\u043D\u043E\u0432");
        p.tankcoins -= cost;
        if (category === "premium") p.premiumUntil = Math.max(Date.now(), p.premiumUntil) + 7 * 864e5;
        else p.cosmetics.push(item);
        p.revision++;
        return;
      }
      if (!["hull", "gun", "paint", "upgrade"].includes(category) || typeof item !== "string") throw Error("\u041D\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u043A\u043E\u043C\u043F\u043B\u0435\u043A\u0442\u0430\u0446\u0438\u044F");
      if (category === "upgrade") {
        if (!hulls2.includes(item) && !guns2.includes(item) || !p.inventory.includes(item)) throw Error("\u0422\u0435\u0445\u043D\u0438\u043A\u0430 \u043D\u0435 \u043F\u0440\u0438\u043E\u0431\u0440\u0435\u0442\u0435\u043D\u0430");
        let u = p.upgrades.find((u2) => u2.part === item), level = u?.level || 0;
        if (level >= 3) throw Error("\u041C\u0430\u043A\u0441\u0438\u043C\u0430\u043B\u044C\u043D\u044B\u0439 \u0443\u0440\u043E\u0432\u0435\u043D\u044C");
        const cost = 150 * (level + 1);
        if (p.balance < cost) throw Error("\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u043E\u0432");
        p.balance -= cost;
        if (u) u.level++;
        else p.upgrades.push({ part: item, level: 1 });
      } else {
        const valid = category === "hull" ? hulls2.includes(item) : category === "gun" ? guns2.includes(item) : item === "" || Object.hasOwn(paints, item);
        if (!valid) throw Error("\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u0434\u0435\u0442\u0430\u043B\u044C");
        const key = category === "paint" ? "paint:" + item : item;
        if (item !== "" && !p.inventory.includes(key)) {
          const price = category === "paint" ? paints[item] : prices[item];
          if (!Number.isInteger(price) || price < 0 || p.balance < price) throw Error("\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043A\u0440\u0438\u0441\u0442\u0430\u043B\u043B\u043E\u0432");
          p.balance -= price;
          p.inventory.push(key);
        }
        p.loadout[category] = item;
      }
      p.revision++;
    }
    module2.exports = { initialize, transact, hulls: hulls2, guns: guns2 };
  }
});

// scripts/steel-pages/profile.json
var require_profile = __commonJS({
  "scripts/steel-pages/profile.json"(exports2, module2) {
    module2.exports = { rank: { level: 1, ru: "\u041A\u0443\u0440\u0441\u0430\u043D\u0442", en: "Cadet", xp: 0, start: 0, next: 100 }, assists: 0, captures: 0, trainingCompleted: false, id: "e7acf334-5f52-4d4e-bdfb-8182d1692847", career: { battles: 0, wins: 0, kills: 0, deaths: 0 }, avatar: 1, beta: false, league: 0, rating: 0, name: "pilot1", role: "player", bannedUntil: 0, mutedUntil: 0, balance: 0, tankcoins: 0, premiumUntil: 0, cosmetics: [], containers: { paint: 0 }, availablePaints: [], paintOdds: [], revision: 0, inventory: ["Wasp", "Smoky", "Titan"], upgrades: [], loadout: { hull: "Titan", gun: "Smoky", paint: "" }, modules: { levels: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], blueprints: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], slots: [0, 7, 3, 5, 15, 16] }, lastSeen: "2026-12-22T04:43:04.776Z", online: false };
  }
});

// network/polar-server.cjs
var fs = require("node:fs");
var path = require("node:path");
var http = require("node:http");
var { randomUUID, randomBytes } = require("node:crypto");
var { networkInterfaces } = require("node:os");
var { attachArena } = require_arena();
var { createLeague } = require_league38();
var { guns, hulls } = require_economy();
var profile = require_profile();
var types = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".json": "application/json",
  ".ico": "image/x-icon"
};
function networks() {
  return Object.values(networkInterfaces()).flat().filter((x) => x.family === "IPv4" && !x.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)).map((x) => x.address);
}
function createPolar(root, origin) {
  root = fs.realpathSync(root);
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
  const maps = read("maps.json");
  maps.SandboxBattle = read("sandbox.json");
  const sessions = /* @__PURE__ */ new Map();
  const league = createLeague((id) => {
    for (const room of server.arena.rooms.values())
      if (!room.finished) {
        for (const p of room.players.values()) if (p.accountId === id) return true;
      }
    return false;
  });
  function expire() {
    const now = Date.now();
    for (const [key, s] of sessions) if (s.until <= now) {
      league.forget(s.player.id);
      sessions.delete(key);
    }
  }
  const base = new URL(origin);
  if (base.origin !== origin || !["http:", "https:"].includes(base.protocol)) throw Error("Expected an origin without a path");
  function authenticate(req) {
    const key = /(?:^|;\s*)sw36=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie || "")?.[1];
    const session = sessions.get(key);
    if (session && session.until > Date.now()) {
      session.until = Date.now() + 36e5;
      return session.player;
    }
  }
  function allocate(res) {
    expire();
    if (sessions.size >= 128) return;
    const token = randomBytes(24).toString("hex"), id = randomUUID(), name = "\u041F\u0438\u043B\u043E\u0442 " + id.slice(0, 5);
    const player = {
      ...structuredClone(profile),
      id,
      username: id,
      name,
      role: "player",
      trainingCompleted: true,
      online: true,
      inventory: [...hulls, ...guns],
      loadout: { hull: "Titan", gun: "T01", paint: "" }
    };
    sessions.set(token, { player, until: Date.now() + 36e5 });
    league.register(player);
    res.setHeader("Set-Cookie", "sw36=" + token + "; Path=/; HttpOnly; SameSite=Strict" + (base.protocol === "https:" ? "; Secure" : ""));
    return player;
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    const send = (status, o) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(o));
    };
    try {
      if (req.headers.host !== base.host || req.headers.origin && req.headers.origin !== origin) return send(403, { error: "origin" });
      let file = decodeURIComponent(req.url.split("?")[0]);
      if (file === "/") file = "/index.html";
      if (file === "/catalog/") file = "/catalog/index.html";
      let p = authenticate(req);
      if (file === "/guest.js" && req.method === "GET") {
        p = p || allocate(res);
        if (!p) return send(503, { error: "server_busy" });
        res.writeHead(200, { "Content-Type": types[".js"] });
        res.end("const guestPilot=" + JSON.stringify(p) + ";window.polarNetwork=true;");
        return;
      }
      if (/^\/(auth|player|operations)\//.test(file)) {
        if (!p) return send(401, { error: "login_required" });
        if (file === "/auth/me" || file === "/player/sync") return send(200, p);
        if (file === "/operations/today") return send(200, require_solo().contractAt());
        if (req.method !== "POST" || req.headers.origin !== origin) return send(403, { error: "origin" });
        let input = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          input += chunk;
          if (input.length > 2048) return send(413, { error: "size" });
        }
        const body = JSON.parse(input);
        if (file === "/player/league") {
          expire();
          try {
            return send(200, league.handle(p, body));
          } catch (e) {
            return send(400, { error: e.message });
          }
        }
        if (file === "/player/action") {
          const { category, item, revision } = body;
          if (revision !== p.revision || !(category === "hull" ? hulls : category === "gun" ? guns : []).includes(item))
            return send(400, { error: "\u0412 \u0433\u043E\u0441\u0442\u0435\u0432\u043E\u0439 \u0438\u0433\u0440\u0435 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0438 \u043F\u0443\u0448\u043A\u0438" });
          p.loadout[category] = item;
          p.revision++;
          return send(200, p);
        }
        if (file !== "/player/lobby") return send(404, { error: "unsupported" });
        if (!["list", "quick", "cup", "join", "leave", "atlas", "iron"].includes(body.action || "list")) return send(400, { error: "unknown_action" });
        try {
          return send(200, server.arena.lobby.handle(p, body, [p]));
        } catch (e) {
          return send(400, { error: e.message });
        }
      }
      if (!["GET", "HEAD"].includes(req.method)) return send(405, {});
      if (!file.startsWith("/") || file.includes("..") || /[\\:\x00-\x1f]/.test(file)) return send(400, {});
      if (file === "/lobby.js") file = "/lan-lobby.js";
      if (file === "/landing.js") file = "/lan-landing.js";
      const disk = await fs.promises.realpath(path.join(root, file));
      if (!disk.startsWith(root + path.sep)) return send(403, {});
      const stat = await fs.promises.stat(disk);
      if (!stat.isFile()) return send(404, {});
      res.setHeader("Content-Length", stat.size);
      res.setHeader("Content-Type", types[path.extname(disk)] || "application/octet-stream");
      res.setHeader("Cache-Control", "no-cache");
      if (req.method === "HEAD") return res.end();
      const stream = fs.createReadStream(disk);
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy());
      stream.pipe(res);
    } catch (e) {
      if (!res.headersSent) send(e.code === "ENOENT" ? 404 : 400, { error: "request" });
    }
  });
  server.requestTimeout = 1e4;
  server.headersTimeout = 8e3;
  server.arena = attachArena(server, { publicOrigin: origin, authenticate, maps, rules: maps.rules, lazyMaps: true, guestLeague: true, settle: league.settle });
  return server;
}
if (require.main === module) {
  const lan = process.argv.includes("--lan");
  const host = lan ? networks()[0] : "127.0.0.1";
  if (!host) throw Error("\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u0435\u0441\u044C \u043A \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E\u0439 \u0441\u0435\u0442\u0438 Wi-Fi.");
  const port = Number(process.env.PORT || 8090), origin = "http://" + host + ":" + port;
  const game = createPolar(path.join(__dirname, "site"), origin);
  game.listen(port, host, () => console.log("Steel Warden v38.1 \xB7 \u0412\u043E\u0437\u0440\u043E\u0436\u0434\u0435\u043D\u0438\u0435 / Rebirth   " + origin + "/    Ctrl+C"));
}
module.exports = { createPolar };
