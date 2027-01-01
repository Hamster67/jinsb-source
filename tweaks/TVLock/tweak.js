// TVLock for jinsb - an old-TV turn-off animation when the device is locked.
//
// Port of TVLock (Wes / wrp1002), a Logos/SpringBoard tweak, to jinsb's JavaScript engine.
//
// Why it is not a line-for-line port (jinsb engine limits, see source_template/README.md and resident.js):
//   * A script cannot hand a block to SpringBoard, so the original's block-based UIView animations and its
//     dispatch_after(%orig) are replaced by the old begin/commit UIView animation API plus jinsb's after() timers.
//   * A script cannot call an arbitrary C function, so the original's _UICreateScreenUIImage() screenshot is
//     replaced by UIView's snapshotViewAfterScreenUpdates:.
//   * orig() must be called while the hook is still on the stack; it cannot be deferred. So instead of delaying
//     the real sleep, the hook swallows the lock, plays the animation on timers, and at the end re-sends the
//     very same lock call with a "let it through this time" flag, which makes the device actually sleep.
//
// The animation is OS-agnostic. The one OS-specific part is which SpringBoard method a lock press calls; this uses
// the iOS 16+ name that the original used (SBSleepWakeHardwareButtonInteraction / _performSleep). The start-up log
// says whether that hook took. To check names on a device: launch jinsb with `inject cmd`, then in Documents/rl_cmd.txt
//   js cls("SBSleepWakeHardwareButtonInteraction")._shortMethodDescription()

log("TVLock: starting on iOS", device.system, "(", device.model, ")");

// ---- the lock events we try to hook ----
// [class, selector, has-an-object-argument, pref-that-gates-it]
const LOCK_EVENTS = [
  { cls: "SBSleepWakeHardwareButtonInteraction", sel: "_performSleep",     arg: false, gate: null       }, // lock button
  { cls: "SBIdleTimerPolicyAggregator",          sel: "idleTimerDidExpire:", arg: true,  gate: "autolock" }, // auto-lock
];

// ---- runtime state ----
let win = null, glowView = null, clipView = null, overlay = null, snap = null;
let animating = false;
const passthrough = {};          // per-selector "let the next call through untouched"

// ---- small helpers ----
const UIScreen = cls("UIScreen");
function screenSize() {
  const b = UIScreen ? UIScreen.mainScreen().bounds() : [0, 0, device.width, device.height];
  return [b[2], b[3]];            // [width, height] in points
}
function anyWindow() {            // an existing UIWindow, for its windowScene and for the snapshot
  const app = cls("UIApplication").sharedApplication();
  let w = null;
  try { w = app.keyWindow(); } catch (e) {}
  if (w && w.p !== undefined) return w;
  try {
    const ws = app.windows(), n = Number(ws.count());
    if (n > 0) return ws.objectAtIndex_(n - 1);
  } catch (e) {}
  return null;
}
function num(key, fallback) { const v = pref(key); const n = Number(v); return Number.isFinite(n) ? n : fallback; }

// ---- build the overlay window once ----
function ensureWindow() {
  if (win) return true;
  const [W, H] = screenSize();
  const full = [0, 0, W, H];

  const UIWindow = cls("UIWindow"), UIView = cls("UIView"), UIColor = cls("UIColor");
  if (!UIWindow || !UIView || !UIColor) { log("TVLock: UIKit classes missing"); return false; }

  win = UIWindow.alloc().initWithFrame_(full);
  win.setWindowLevel_(100000000);              // well above everything
  win.setHidden_(true);
  win.setUserInteractionEnabled_(false);
  win.setBackgroundColor_(UIColor.blackColor());
  try { win.setAlpha_(1.0); } catch (e) {}
  try { win._setSecure_(true); } catch (e) {}  // keep it out of captures, if the method exists
  try { const base = anyWindow(); if (base) win.setWindowScene_(base.windowScene()); } catch (e) {}

  glowView = UIView.alloc().initWithFrame_(full);
  glowView.setBackgroundColor_(UIColor.clearColor());
  glowView.setAutoresizingMask_(18);           // flexible width + height
  try {
    const layer = glowView.layer();
    layer.setShadowColor_(UIColor.whiteColor().CGColor());
    layer.setShadowOffset_([0, 0]);
    layer.setShouldRasterize_(true);
    layer.setRasterizationScale_(device.scale || 1);
  } catch (e) {}
  win.addSubview_(glowView);

  clipView = UIView.alloc().initWithFrame_(full);
  clipView.setBackgroundColor_(UIColor.blackColor());
  clipView.setAutoresizingMask_(18);
  try { clipView.layer().setMasksToBounds_(true); } catch (e) {}
  glowView.addSubview_(clipView);

  overlay = UIView.alloc().initWithFrame_(full);
  overlay.setBackgroundColor_(UIColor.whiteColor());
  overlay.setAutoresizingMask_(18);
  overlay.setAlpha_(0.0);
  clipView.addSubview_(overlay);               // stays on top; the snapshot goes in below it

  return true;
}

function resetViews(W, H) {
  glowView.setFrame_([0, 0, W, H]);            // children follow via autoresizing
  try { clipView.layer().setCornerRadius_(0); } catch (e) {}
  overlay.setAlpha_(0.0);
  overlay.setBackgroundColor_(cls("UIColor").whiteColor());
}

function beginAnim(duration, smooth) {
  const UIView = cls("UIView");
  UIView.beginAnimations_context_(null, null);
  UIView.setAnimationDuration_(duration);
  UIView.setAnimationCurve_(smooth ? 2 : 0);   // 2 = EaseInOut, 0 = Linear
}
function commit() { cls("UIView").commitAnimations(); }

// ---- the animation ----
function playAnimation() {
  const [W, H] = screenSize();
  const glow   = !!pref("glow");
  const smooth = !!pref("smooth");
  const line   = Math.max(1, num("line", 4));
  const dot    = Math.max(1, num("dot", 3));
  const t1 = num("anim1", 0.15), tp = num("pause1", 0.05), t2 = num("anim2", 0.15), t3 = num("anim3", 0.40);

  // fresh snapshot of what is on screen right now
  if (snap) { try { snap.removeFromSuperview(); } catch (e) {} snap = null; }
  const base = anyWindow();
  if (base) {
    try {
      const s = base.snapshotViewAfterScreenUpdates_(false);
      if (s && s.p !== undefined) {
        s.setFrame_([0, 0, W, H]);
        s.setAutoresizingMask_(18);
        clipView.insertSubview_belowSubview_(s, overlay);
        snap = s;
      }
    } catch (e) { log("TVLock: snapshot failed:", String(e)); }
  }

  try {
    const layer = glowView.layer();
    layer.setShadowOpacity_(glow ? 1.0 : 0.0);
    layer.setShadowRadius_(glow ? 30.0 : 0.0);
  } catch (e) {}

  resetViews(W, H);
  win.setHidden_(false);

  // stage 1: squash to a bright horizontal line
  beginAnim(t1, smooth);
  glowView.setFrame_([0, H / 2 - line / 2, W, line]);
  overlay.setAlpha_(1.0);
  commit();

  // stage 2: the line collapses to a dot
  after(t1 + tp, () => {
    try {
      beginAnim(t2, smooth);
      glowView.setFrame_([W / 2 - dot / 2, H / 2 - dot / 2, dot, dot]);
      commit();
      try { clipView.layer().setCornerRadius_(dot / 2); } catch (e) {}
    } catch (e) { log("TVLock: stage2:", String(e)); }
  });

  // stage 3: the dot goes dark
  after(t1 + tp + t2, () => {
    try {
      beginAnim(t3, smooth);
      overlay.setBackgroundColor_(cls("UIColor").blackColor());
      commit();
    } catch (e) { log("TVLock: stage3:", String(e)); }
  });

  return t1 + tp + t2 + t3;      // total duration
}

function cleanup() {
  try { win.setHidden_(true); } catch (e) {}
  try { if (snap) { snap.removeFromSuperview(); snap = null; } } catch (e) {}
  const [W, H] = screenSize();
  try { resetViews(W, H); } catch (e) {}
}

// ---- hook handler ----
function onLock(ev, self, orig, extra) {
  // re-entry: this is us asking for the real sleep
  if (passthrough[ev.sel]) { passthrough[ev.sel] = false; orig(); return; }

  // gated off, or already running, or LPM: let iOS do its normal thing
  const gatedOff = ev.gate && !pref(ev.gate);
  const lpmOff = pref("lpm") && (() => { try { return cls("NSProcessInfo").processInfo().isLowPowerModeEnabled(); } catch (e) { return false; } })();
  if (gatedOff || lpmOff || animating) { orig(); return; }

  // set up and start the animation; if anything goes wrong, fall back to a normal lock
  try {
    if (!ensureWindow()) { orig(); return; }
    animating = true;
    const total = playAnimation();

    // when the animation is done, actually perform the lock, then tidy up
    let fired = false;
    const finish = () => {
      if (fired) return; fired = true;
      cleanup();
      animating = false;
      try {
        passthrough[ev.sel] = true;
        if (ev.arg) self.call(ev.sel, extra); else self.call(ev.sel);
      } catch (e) { log("TVLock: re-lock failed:", String(e)); passthrough[ev.sel] = false; }
    };
    after(total, finish);
    after(total + 2.0, finish);   // safety: never leave the device awake
  } catch (e) {
    log("TVLock: animation setup failed, locking normally:", String(e));
    animating = false;
    orig();
  }
}

// ---- install ----
let installed = 0;
for (const ev of LOCK_EVENTS) {
  if (!cls(ev.cls)) { log("TVLock:", ev.cls, "not found on this version - skipping", ev.sel); continue; }
  const ok = ev.arg
    ? hook(ev.cls, ev.sel, (self, orig, a) => onLock(ev, self, orig, a))
    : hook(ev.cls, ev.sel, (self, orig) => onLock(ev, self, orig));
  if (ok) { installed++; log("TVLock: hooked", ev.cls, ev.sel); }
}
if (!installed) log("TVLock: no lock event could be hooked on this iOS - the animation will not trigger. Use `inject cmd` to find the right method (see the comment at the top of tweak.js).");

onSwitch(on => { if (!on) { animating = false; cleanup(); } });
onPrefs(() => log("TVLock: settings changed"));
