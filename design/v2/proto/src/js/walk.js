/* A simulated walk along the sample route: about ten times walking pace so the fog is worth watching.
   Stats show the time a real walk of that length would take. */
const WALK_SPEED = 17;            // map metres per real second
const FOOT_SPEED = 1.35;          // metres per second, for the time shown

const Walk = {
  state: 'idle', d: 0, last: 0, path: null, detour: 0, timer: 0, run: null, holding: false, pendingFix: false,
  active() { return this.state === 'finding' || this.state === 'recording'; },
  loop() {
    const r = DATA.data.route;
    return [HERO_START].concat(r.slice(19), r.slice(0, 19), [HERO_START]);
  },
  start() {
    if (this.state !== 'idle') return;
    if (ST.location === 'denied') { Screens.turnLocationOn(); return; }
    if (ST.paused) {                                           // say why, and offer the way back
      Sound.play('card.open');
      Dialog.open({ title: t('privacy.pause'), body: t('walkbar.notCounting'), buttons: [
        { label: t('auto.sheet.resume'), kind: 'go', run: () => { ST.paused = false; save(); this.start(); } },
        { label: t('common.cancel'), kind: 'paper' }] });
      return;
    }
    clearTimeout(Screens.pendingWardrobe);                     // a tap on the explorer just before must not open over the walk
    MapView.letGo(); MapView.route = null;
    Sheets.closeAll(true); Hud.fan(null);
    if (MapView.atlas) MapView.leaveAtlas();
    haptic('tap'); Sound.play('ui.tap');
    this.state = 'finding'; this.holding = this.pendingFix = false;
    MapView.follow = true; MapView.glide(MapView.hero.x, MapView.hero.y);
    MapView.pet.override = 'sniff'; MapView.pet.until = now() + 1700;
    MapView.hero.state = 'idle'; MapView.hero.since = now();
    Hud.update(); Hud.ribbon(null);
    this.timer = setTimeout(() => this.fix(), 1700);
  },
  /** the finger left the button before the hold was full */
  release() {
    this.holding = false;
    if (this.pendingFix) { this.pendingFix = false; this.fix(); }
  },
  cancel() {
    clearTimeout(this.timer); this.holding = this.pendingFix = false;
    this.state = 'idle'; haptic('tap'); Sound.play('card.close');
    MapView.pet.override = null;
    Hud.update();
  },
  fix() {
    if (this.state !== 'finding') return;
    if (this.holding) { this.pendingFix = true; return; }      // never start recording under a finger that is cancelling
    const loop = makePath(this.loop());
    // the very first walk starts by strolling back to the hidden thing just up the street
    const first = !storyFound('clock') && !ST.walks.length && ST.pathD === 0;
    const pts = first ? [HERO_START, [1111, 1019], [1116, 1014], [1111, 1019], HERO_START] : null;
    this.detour = pts ? makePath(pts).total : 0;
    this.path = pts ? makePath(pts.concat(this.loop().slice(1))) : loop;
    this.loopTotal = loop.total;
    this.d = first ? 0 : ST.pathD % loop.total;
    const pos = this.path.at(this.d);
    const a = areaIndex(pos.x, pos.y);
    this.op = { t: 'walk', p: [[Math.round(pos.x), Math.round(pos.y)]] };
    ST.ops.push(this.op);
    this.run = {
      dist: 0, newD: 0, hidden: 0, hiddenPts: [], spots: 0, stories: [], area: a, before: EXPLORED.pct(a), level: levelFor(ST.newTotal).level,
      questBefore: ST.quest.done, questDone: false, partings: 0, sinceParting: 0, lastParting: 0, lastNew: 0,
      streets: new Set(), behind: [], lastStamp: -99, lastPrint: 0, printN: 0, demoTold: false, start: [pos.x, pos.y], pts: [[pos.x, pos.y]]
    };
    const s0 = streetAt(pos.x, pos.y); if (s0) this.run.streets.add(s0);
    this.state = 'recording';
    this.last = 0;
    MapView.pet.override = null;
    haptic('done'); Sound.play('walk.start');
    Hud.update();
    Hud.ribbon(t('walkbar.safePocket'), { ms: 2600 });
    if (!ST.walkCount) setTimeout(() => { if (this.state === 'recording') Hud.ribbon(t('walk.tip.safety'), { ms: 3500 }); }, 6200);
  },
  tick(ts) {
    if (this.state !== 'recording') { this.last = ts; return; }
    if (!this.last) this.last = ts;
    const dt = Math.min(.1, (ts - this.last) / 1000);
    this.last = ts;
    if (ST.paused || dt <= 0) return;
    const step = WALK_SPEED * dt, run = this.run, ex = EXPLORED;
    this.d += step;
    if (this.d > this.path.total) { this.path = makePath(this.loop()); this.d = 0; this.detour = 0; }
    ST.pathD = Math.max(.01, this.d - this.detour);
    const q = this.path.at(this.d), h_ = MapView.hero;
    h_.x = q.x; h_.y = q.y; h_.state = 'walk'; h_.since = now();
    if (Math.abs(q.dx) > Math.abs(q.dy) * 1.1) h_.view = q.dx > 0 ? 'right' : 'left';
    else h_.view = q.dy > 0 ? 'down' : 'up';
    ST.hero = [Math.round(q.x), Math.round(q.y)];
    // the pet trots a few steps behind
    const pet = MapView.pet, b = this.path.at(Math.max(0, this.d - 17));
    const near = this.d < 17;
    pet.x = near ? q.x - 16 : b.x - 4; pet.y = near ? q.y + 3 : b.y + 3; pet.anim = 'walk';
    pet.view = Math.abs(b.dx) > Math.abs(b.dy) * 1.1 ? (b.dx > 0 ? 'right' : 'left') : (b.dy > 0 ? 'down' : 'up');

    run.dist += step;
    const fresh = !ex.walkedAt(q.x, q.y);
    const limited = freeLeft() <= 0 && !ST.owned.includes('app');
    if (fresh && !limited) {
      run.newD += step; ST.newTotal += step; run.sinceParting += step; run.lastNew = ts;
      this.questProgress(step);
    }
    if (limited && !run.demoTold) { run.demoTold = true; Hud.ribbon(t('ribbon.demoSaved'), { ms: 5000 }); }
    if (fresh && limited) {                                    // saved under the clouds: it appears on unlock
      run.hidden += step;
      const last = run.hiddenPts[run.hiddenPts.length - 1];
      if (!last || Math.hypot(last[0] - q.x, last[1] - q.y) >= 10) run.hiddenPts.push([Math.round(q.x), Math.round(q.y)]);
    }
    // ground counts as walked only once it is well behind, so this walk's own feet do not hide its new streets
    if (!limited) run.behind.push([this.d, q.x, q.y]);
    while (run.behind.length && run.behind[0][0] < this.d - 30) { const [, bx, by] = run.behind.shift(); ex.markWalked(bx, by); }
    if (this.d - run.lastStamp >= 4 && !limited) {
      run.lastStamp = this.d;
      ex.stamp(q.x, q.y, true);
      const last = this.op.p[this.op.p.length - 1];
      if (Math.hypot(last[0] - q.x, last[1] - q.y) >= 10) { this.op.p.push([Math.round(q.x), Math.round(q.y)]); save(); }
    }
    if (run.sinceParting >= 24 && ts - run.lastParting > 1300) {
      if (ts - run.lastNew > 8000) run.partings = 0;
      if (run.partings < 5 || run.partings % 4 === 0) Sound.play('fog.puff', { step: run.partings });   // no one note on repeat
      if (run.partings < 5) haptic('puff');
      MapView.addMist(q.x, q.y);
      run.partings++; run.sinceParting = 0; run.lastParting = ts;
    }
    const street = streetAt(q.x, q.y, 28);
    if (street && !run.streets.has(street)) { run.streets.add(street); if (fresh) haptic('street'); }
    // boot and paw prints, every 8 m
    if (this.d - run.lastPrint >= 8) {
      run.lastPrint = this.d; run.printN++;
      const paw = run.printN % 2 === 0;
      MapView.prints.push({ x: paw ? pet.x : q.x + (run.printN % 4 < 2 ? 2 : -2), y: paw ? pet.y : q.y, paw, a: 1 });
      if (MapView.prints.length > 90) MapView.prints.shift();
      MapView.prints.forEach((p, i) => { p.a = clamp((i + 20) / MapView.prints.length, .25, 1); });
      run.pts.push([q.x, q.y]);
    }
    if (!limited) this.discover(q);
    if (MapView.follow && !MapView.dragging && !MapView.tween) {
      MapView.cam.x = Math.round(q.x); MapView.cam.y = Math.round(q.y) + (MapView.cardOpen ? 110 / MapView.s : 0);
      MapView.clampCam(); MapView.moved(); MapView.restAt = 0;
    }
    MapView.dirty = true;
    Hud.stats();
  },
  discover(q) {
    const run = this.run;
    for (const s of STORIES) {
      const d = Math.hypot(s.x - q.x, s.y - q.y);
      const st = ST.stories[s.id] || {};
      if (d <= REVEAL && !st.found) {
        ST.stories[s.id] = Object.assign(st, { found: Date.now(), visited: d <= 30 });
        run.stories.push(s.id);
        this.bigFind(s);
        save();
      } else if (d <= 30 && st.found && !st.visited) { st.visited = true; save(); }
    }
    for (const c of cafes()) {
      if (ST.cafes[c.id] || Math.hypot(c.x - q.x, c.y - q.y) > REVEAL) continue;
      ST.cafes[c.id] = { seen: true, stamped: null };
      run.spots++;
      const quest = ST.quest;
      if (quest.type === 'food' && !quest.completed) {
        quest.done++; Sound.play('quest.step'); haptic('tick');
        if (quest.done >= quest.goal) { quest.completed = true; run.questDone = true; }
      }
      MapView.addFx('fx.sparkle', c.x, c.y - 22, 600);
      save();
    }
  },
  bigFind(s) {
    haptic('found'); Sound.play('story.found');
    MapView.addFx('fx.sparkle', s.x, s.y - (s.id === 'clock' ? 52 : 18), 800);
    MapView.pet.override = 'happy'; MapView.pet.until = now() + 900;
    setTimeout(() => Sound.play('pet.voice', { species: ST.pet.sp }), 250);
    Hud.ribbon(t('story.nearby'), { sticky: true, key: 'story', onTap: () => { Hud.ribbon(null); Screens.story(s.id); }, icon: 'marker.story' });
    MapView.labelKey = '';
  },
  questProgress(step) {
    const q = ST.quest;
    if (q.completed || q.type !== 'newStreets') return;
    const before = Math.floor(q.done / q.goal * 4);
    q.done = Math.min(q.goal, q.done + step);
    const after = Math.floor(q.done / q.goal * 4);
    if (after > before && after < 4) { setTimeout(() => { Sound.play('quest.step'); haptic('tick'); }, 1500); }
    if (q.done >= q.goal) { q.completed = true; this.run.questDone = true; }
  },
  /** stop recording and build the recap */
  finish() {
    if (this.state !== 'recording') return;
    this.state = 'idle';
    if (MapView.atlas) MapView.leaveAtlas();                  // the recap always lands on the walking map
    const run = this.run, h_ = MapView.hero;
    run.behind.forEach(([, bx, by]) => EXPLORED.markWalked(bx, by));
    h_.state = 'idle'; h_.since = now(); h_.view = 'down';
    MapView.pet.anim = 'idle'; MapView.pet.view = 'down'; MapView.pet.x = h_.x - 16; MapView.pet.y = h_.y + 3;
    Sound.play('walk.stop'); haptic('trail');
    Hud.ribbon(null);
    const min = run.dist / FOOT_SPEED / 60;
    const short = run.dist < 100 && min < 3;
    const res = {
      short, newD: run.newD, hidden: run.hidden, dist: run.dist, min, area: run.area, before: run.before, after: EXPLORED.pct(run.area),
      stories: run.stories, spots: run.spots, questDone: run.questDone,
      levelUp: levelFor(ST.newTotal).level > run.level ? levelFor(ST.newTotal).level : 0,
      path: run.pts.concat([[h_.x, h_.y]]), fire: null
    };
    if (!short) {
      const walk = { id: Date.now(), date: Date.now(), dist: run.dist, newD: run.newD, min, found: run.stories.slice(), path: this.op.p };
      if (run.hidden >= 10 && run.hiddenPts.length) {
        walk.hidden = run.hidden; walk.route = res.path.map(p => [Math.round(p[0]), Math.round(p[1])]);
        ST.hiddenOps.push({ t: 'walk', p: run.hiddenPts });
      }
      ST.walks.unshift(walk);
      const [sx, sy] = run.start;
      const near = ST.fires.find(f => Math.hypot(f.x - sx, f.y - sy) < 60 || Math.hypot(f.x - h_.x, f.y - h_.y) < 20);
      if (near) near.visits++;
      else if (ST.walkCount >= 3 && ST.fires.length < 5) {
        const fire = { id: 'f' + Date.now(), x: Math.round(sx) + 14, y: Math.round(sy) + 2, place: placeName(sx, sy), name: null, visits: 3, private: false, fresh: true };
        ST.fires.push(fire); res.fire = fire.id;
      }
      ST.walkCount++;
    }
    save();
    Hud.update();
    Screens.recap(res);
  },
  /** a finished walk for the prototype jumps, when there is none yet */
  sample() {
    const path = DATA.data.route.slice(19, 34);
    const a = areaIndex(path[0][0], path[0][1]);
    const before = EXPLORED.pct(a);
    const op = { t: 'walk', p: [HERO_START].concat(path).map(p => p.slice()) };
    ST.ops.push(op); EXPLORED.line(op.p);
    for (const id of ['fire', 'samkee']) if (!storyFound(id)) ST.stories[id] = Object.assign(ST.stories[id] || {}, { found: Date.now(), visited: true });
    const dist_ = makePath(op.p).total;
    ST.walks.unshift({ id: Date.now(), date: Date.now(), dist: dist_, newD: dist_ * .8, min: dist_ / FOOT_SPEED / 60, found: ['fire', 'samkee'], path: op.p });
    ST.newTotal += dist_ * .8; ST.walkCount++;
    if (ST.quest.type === 'newStreets') ST.quest.done = Math.min(ST.quest.goal, ST.quest.done + dist_ * .8);
    const questDone = ST.quest.done >= ST.quest.goal && !ST.quest.completed;
    if (questDone) ST.quest.completed = true;
    save();
    return { newD: dist_ * .8, hidden: 0, dist: dist_, min: dist_ / FOOT_SPEED / 60, area: a, before, after: EXPLORED.pct(a), stories: ['fire', 'samkee'], spots: 2, questDone, levelUp: levelFor(ST.newTotal).level, path: op.p, fire: null };
  }
};
