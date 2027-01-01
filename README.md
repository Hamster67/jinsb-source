# TVLock — a jinsb source

A hostable [jinsb](https://github.com/) tweak source that offers **TVLock**: an old-TV turn-off animation when you
lock the device. Port of [TVLock](https://github.com/wrp1002) by Wes (wrp1002) to jinsb's JavaScript tweak engine.

Add it in the app's **Sources** tab by its address — no rebuild of jinsb needed.

## Layout

```
source.json              name / description / icon of the source
icon.png                 the source icon
tweaks/TVLock/           the tweak: package.json, tweak.js, icon.png
tools/make_source.py     builds the hostable repo
docs/                    the built output GitHub Pages serves (repo.json, packages/, icons/)
.github/workflows/       rebuilds docs/ and deploys Pages on every push
```

`tweaks/TVLock/` is the source you edit. `docs/` is generated — run a build after changing the tweak.

## Build

    ./build.sh            # or:  powershell -File build.ps1
    # -> writes docs/repo.json, docs/packages/, docs/icons/

## Host it (GitHub Pages)

1. Create a GitHub repo and push this folder.
2. **Settings -> Pages**. Either:
   - **GitHub Actions** (recommended): the included workflow builds `docs/` and deploys it. Or
   - **Deploy from a branch**: branch `main`, folder `/docs`.
3. Your source address is the Pages base URL, e.g. `https://<you>.github.io/<repo>/`.
   (jinsb appends `repo.json` itself; a direct `.../repo.json` URL also works.)

Any static host works — the `docs/` folder just needs to be served as-is over HTTPS.

## Add it in jinsb

App -> **Sources** -> add the address above -> install **TVLock** -> turn it on.
Settings: glow, smooth easing, off in Low Power Mode, also on auto-lock, line/dot size, and the four durations.

## Updating

Edit `tweaks/TVLock/tweak.js` (bump `version` in `package.json`), run the build, commit and push. Pages redeploys and
the app picks up the new version.

## iOS note

The animation is OS-agnostic; only the lock method it hooks is version-specific
(`SBSleepWakeHardwareButtonInteraction -_performSleep`, iOS 16+). The app log says whether the hook took. See
`tweaks/TVLock/README.md` for how to confirm the method name on your build (`inject cmd`) and adjust it.

## Licence

TVLock's tweak logic is by Wes (wrp1002). This port keeps the original's terms.
