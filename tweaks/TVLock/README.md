# TVLock (jinsb port)

Old-TV turn-off animation when the device is locked. Port of [TVLock](https://github.com/wrp1002) by
Wes (wrp1002) to jinsb's JavaScript tweak engine.

It ships in the built-in source: `source/tweaks/TVLock/`. `build.sh` inlines everything under `source/tweaks/`
into `jinsb/default_source.json`, so after a build it appears in the app's tweak list under **Lock Screen**.

## How it differs from the original

The jinsb engine runs JavaScript inside SpringBoard and cannot pass blocks to it, cannot call arbitrary C
functions, and cannot defer a hook's `orig()`. So:

- block-based `UIView animateWithDuration:` -> the old `UIView beginAnimations/commitAnimations` API chained with
  jinsb `after()` timers;
- `_UICreateScreenUIImage()` -> `-[UIView snapshotViewAfterScreenUpdates:]`;
- `dispatch_after(%orig)` -> the hook swallows the lock, plays the animation, then re-sends the same lock call
  with a pass-through flag so the device actually sleeps at the end.

## Settings

Glow, Smooth (ease in/out), Off in Low Power Mode, Also on auto-lock, line thickness, dot size, and the four
animation durations.

## OS note

The animation is OS-agnostic. The only OS-specific piece is which SpringBoard method a lock press calls. This uses
the iOS 16+ names the original used:

- lock button: `SBSleepWakeHardwareButtonInteraction -_performSleep`
- auto-lock: `SBIdleTimerPolicyAggregator -idleTimerDidExpire:` (off by default)

The start-up log says whether each hook took. If a name differs on your build, find it with the console
(`inject cmd`, then write into `Documents/rl_cmd.txt`):

    js cls("SBSleepWakeHardwareButtonInteraction")._shortMethodDescription()

and edit `LOCK_EVENTS` at the top of `tweak.js`.

## Not handled

Landscape (the original had an option for it). The animation plays in the current portrait frame.
