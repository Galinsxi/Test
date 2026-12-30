# Tetra 0.11.1 — four-light scale instrument (Electron test bench)

Four glowing lights under four fingers of the right hand; the left thumb moves
the lights up and down the scale. This zip is the **desktop test bench**: the
real app (`www/`) running inside a landscape phone frame, driven from the
keyboard. The same `www/` folder becomes the Android app in the next step
(Capacitor, same batch-file workflow as the other apps).

## Start (desktop test bench)
1. `install.bat` — once (downloads Electron, ~100 MB).
2. `run.bat` — opens the phone simulator.
3. `doctor.bat` — if anything misbehaves, send a screenshot of it.
4. `preview-web.bat` — same simulator in Chrome/Edge, no install.

## Android APK
Needs only Node.js and Android Studio (opened once so it downloads the SDK).
Java is fetched automatically into the project's `.jdk` folder if you don't have 17–23.
1. `build.bat` — makes `tetra-0.11.0-debug.apk` in this folder (first time 3–5 min).
2. `install-on-phone.bat` — phone on USB with USB debugging on: builds if needed,
   installs and opens Tetra. Or just copy the .apk to the phone and open it.
3. `doctor.bat` — shows every Java found (USABLE / TOO OLD / TOO NEW), SDK, licences, phone.
Also: `stop-gradle.bat` (stuck build), `open-android-studio.bat`, `clean.bat`.
App id `com.glenn.tetra`. Landscape only, immersive full screen, screen stays on,
Android Back closes an open screen and then leaves the app, sound pauses in the background.
This is a *debug* APK (not for the Play Store).

## Keys (play screen)
| Left hand | | Right hand | |
|---|---|---|---|
| F or Space | ▲ shift up | J | light 1 (index) |
| D | ▼ shift down | K | light 2 (middle) |
| | | L | light 3 (ring) |
| | | ' \ ↵ | lights 5, 6, 7 (only when you pick 5–7 per page) |
| W / S (hold) | bend up / down | ; (Ñ on Spanish keyboards) | light 4 (pinky) |
| Z / X | octave − / + | | |
| G | arpeggiator on/off | | |
| H | cycle mode: Harmony → Mono → Piano | | |
| 2 3 4 5 6 | notes at a time (Harmony mode) | | |

Q = scale editor · Tab = settings · Esc = silence / back · F12 = dev tools.
Mouse on a light = one finger: drag up/down to bend, sideways for tone.

## How it plays
- Default: C major from C4. The lights show no note names, only colours (the
  root is amber). ▲ / ▼ move one **page** at a time. A page is always brand-new notes —
  the last note of one page is never the first of the next. They **stop at the ends**:
  the button greys out at the top / bottom, there is no wrap-around and no jump.
- Settings → Play: notes per page (3 to 7 lights; each ▲ shows that many new notes; the last page may have fewer, unused lights stay dark), *Tap to move* or *Hold to move*
  (lights jump up only while the thumb is down), range 1–4 octaves.
- The first touch triggers the note; keep the finger down and drag to bend —
  even after a short, plucky note has faded (sustain 0), like a guitar string.
- **Swipe to travel (0.3.0):** press an end light and drag to the opposite end light,
  then lift. The note you pressed keeps sounding unchanged while you drag, and on
  release the lights move one page (right = down a page, left = up a page). The far
  light you ended on is then the note right next to the one you started on (start on
  Sol and swipe right: you land on Fa's page and the far-right light is Fa), so you
  can keep travelling the scale with one finger. The target light glows with an arrow
  while the swipe is armed. Switch off in Settings → Play → *Swipe across to change page*.
- **Transport, recording and takes (0.11.0):** the top bar now has **Play** (loops the current bar; the bar playhead only moves while it runs, key P), **Rec** (key R), **OVR** and **KEEP**. With Rec on and Play stopped, your first hit (a note, a bass note or any drum pad button) starts the loop and the bar is recorded from its beginning; every note you play, drum hits and repeater hits included, is stored and loops back. Plain Rec replaces what was in the bar. **OVR** records on top of the take that already has the same sound. **KEEP** saves each recording as its own take, so a new one never deletes the old ones; **hold KEEP** to browse the takes in the bar, mute or delete them. Takes remember the sound they were recorded with and are saved on the phone. The drum pad **lock** button (the padlock, only shown on drum sounds): off = sliding changes the pad's base pitch; on = the base pitch is locked and a fast flick bends it temporarily (the faster, the more, up to 2 octaves) and it springs back when you lift. New drums: **Kick Punch**, **Hat Raw**, **Open Raw**, **Clap**, **Snare Short** (trap-style, with Drive, Tune and more in the cog). Not heard on a device.
- **Dramatic pitch slide (0.10.1):** sliding on a held drum button now changes the pitch much faster (16% of the pad height = one octave, three octaves either way) and the drum sounds really follow it: kick and snare move a full octave per 12 steps, and the hat's metallic tone and its filters move too, so it goes from deep clangs to piercing ticks. The ▲ ▼ scale arrows use the same tuning.
- **Top bar, bars and pitch slide (0.10.0):** a new bar on top of the play screen has a live mini spectrum, the **bar builder** and the **global BPM**. Bar builder: the current bar (with a playhead), the previous bar, a left arrow to go back and a right arrow to go forward; on the last bar the right button is a **+** that asks for a Full, 1/2, 1/4 or 1/8 bar. The current bar sets how long "one bar" is for the drum loops (hits per bar), so a 1/2 bar plays every loop twice as fast. BPM: − / + (hold to repeat) and a tap-for-slider popup; the drum loops, the arpeggiator (its own tempo slider is gone) and the Zhoorm stutter all follow it. On the drum pad, **holding a button and sliding up or down changes that button's pitch** (see 0.11.0 for the current range), it stays where you leave it, shows on the button, and Settings -> Drum pad can reset it. Settings also reset the bars.
- **Editable drum pad (0.9.6):** Settings -> Drum pad has a **Template** (Generic 1·2·4·8·16·32·64·128, Mixed 1·8·12·16·24·32·48·64, or Custom) and one slider per button (1-128 hits per bar). Moving a slider switches to Custom; your choice is saved. The Mixed template uses 48, not 58: I took 58 for a typo, and you can set button 7 to 58 with its slider.
- **Zhoorm under the effects (0.9.5):** Zhoorm now works on the notes only; the delay and reverb sit on top of it, so the echoes and tails stay natural instead of being shifted or chopped. Turning it on/off and the stutter edges are also softer.
- **Cleaner Zhoorm (0.9.4):** the half-time effect (and the Trip shimmer) used a two-tap delay line that wobbled in level and smeared the pitch, which you heard as tapping while playing. It is now a small AudioWorklet pitch shifter that jumps its read point to the spot where the waveform matches best, so held notes come out at the exact octave (131 Hz for C4) with no added level wobble. If the worklet cannot load it falls back to the old shifter.
- **Octave knob per instrument (0.9.3):** every melody, bass and sub instrument now has a stepped **Octave** knob (Pitch panel in its cog editor; −4 to +2, default 0, one notch per octave). It moves everything that instrument plays, in tune. Drums don't have it.
- **Lower octaves (0.9.2):** the Octave setting (and the Z key) now goes down to **−4** (it was −2), so the lows reach two octaves lower. Nothing sounds below 16 Hz, and phone speakers barely reproduce anything under about 40 Hz, so the very lowest settings are for headphones or a bass rig.
- **Zhoorm + Trip (0.9.1):** the **Zhoorm** button under the mode button (key **B**) cycles three states with each tap: *Normal* (off) -> *On* -> *Mix* (half the effect blended with your normal sound). The effect is **Half-time** (an octave-down, half-speed feel) or a tempo-synced **Stutter** 1/8, 1/16 or 1/32 (tempo = the drum tempo in Settings -> Mode); choose the style and depth in Settings -> Effects. **Trip** (Effects) turns the delay into drifting ghosts: wobbling echo time, a sweeping filter, an octave-up shimmer fed back into the repeats and a lot of reverb. Never heard on a real device.
- **808 bass + instrument editor (0.8.0):** the 808 is now a played bass (Bass group): *808 Clean* (deep round sub) and *808 Brassy* (distorted hip-hop growl). Every instrument card has a cog: it opens a panel with a 7-note piano and knobs (drag up/down, double-click resets, wheel works). The 808s get a mini-Massive: wave morph, sine, fat, pitch punch, filter low/band/high with cutoff/resonance/envelope, brass, waveshaper drive (soft/hard/fold) and mix. Drums get tune/punch/click/decay; others get drive, sub and more. Knobs apply from the next note. Hi-hats now start with a click and fast loops (32/64/128 per bar) shorten each hit so they stay audible. Nothing here has been heard on a real device.
- **Drum pad (0.11.0):** pick any drum (Kick, Snare, Hi-hat, Open hat) and the four lights
  become **eight loop buttons**. Hold a button and the drum loops at that many hits per bar:
  top row (big, slow) **1 · 2 · 4 · 8**, bottom row (small, fast) **16 · 32 · 64 · 128**.
  The first hit answers your finger at once; after that all loops sit on one shared beat grid
  so the rhythms line up. The scale arrows keep working but pitch the drum **up or down one
  note of your scale** (grey at the ends, like everywhere else). Settings → *Mode* shows the
  drum pad settings: tempo, beats per bar, lock to the beat, and *Latch* (tap to start a loop,
  tap again to stop). Desktop keys: **J K L ;** = 1 2 4 8, **M , . /** = 16 32 64 128,
  F/D = pitch up/down, Z/X = octave. The mode button shows *Drums* and opens these settings.
- **Three play modes (0.5.0):** the button under the page arrows cycles **Harm → Mono → Piano**
  (key **H**); the sliders button next to it opens Settings → *Mode*, which shows only the
  settings of the active mode.
  - **Harm** — fingers choose notes, the app adds the rest of the chord (see below).
  - **Mono** — one note at a time, sliding smoothly. Hold Do, press ▲/▼ and Do keeps sounding;
    press another light and it slides to that note. Lift the finger and the note fades by your
    Release; press a light *before it has died* and it slides from the fading note instead of
    starting fresh. With two fingers down, the newest wins and lifting it slides back to the
    finger still down. Settings: Glide time, Catch window, Slide between fingers.
  - **Piano** — every finger plays its own independent note (the original behaviour, the default).
    Setting: finger limit (the oldest finger is cut when a new one lands).
- **Harmony (0.3.0):** the *Harm* button on the left strip switches it on; the small
  sliders button next to it opens Settings → Harmony (notes at a time 2–6, voicing,
  level of the added notes). Your fingers choose notes and the app adds the rest from the
  scale, so you always hear a chord of the chosen size:
  - one finger: it builds the best chord around it (Do → Do Mi Sol with 3 notes);
  - a second finger: that note takes the place of an added note and the rest re-fit;
  - once every note is a finger, a new finger drops the oldest one (the last N fingers sound).
  The chord is picked by a small search over the scale: sweet intervals and thirds are
  rewarded, clashes and clusters cost, chords stay compact, and notes already sounding are
  kept when it is a near tie. It works for any scale (pentatonic, blues…). Added notes glow
  softly (dashed ring) on their light when it is on the current page. Bending the first
  finger bends the whole chord. Harmony rests while the arpeggiator is on.
- The thumb ladder on the left only shows where the four lights sit in the scale.

## Scale editor (tap the scale name, or Q)
The piano is only a way to pick the scale. **Play** mode just plays. **Select**
mode: tap a note and it is picked in *every* octave (all the Dos light up
together); tap again to remove it — any number of notes (blues = 6, pentatonic = 5 …). The
first note you pick is the root. Presets row for
quick starts, − / + to change key, **Save** keeps it under "Mine", **Use**
loads it into the instrument.

## Settings
Sound (0.6.0): 15 instruments in five groups. **Keys:** Piano, Glass, Bell, Organ.
**Synth:** Lead, Halo, Breath. **Guitar:** Spanish guitar (nylon), Rock guitar (distorted).
**Bass:** Bass guitar (electric, fingerstyle). **Drums:** 808, Kick, Snare, Hi-hat, Open hat.
The guitars and the bass are real recordings (one sample per semitone, played from the
nearest recorded note), loaded the first time you pick them (about a quarter of a second).
They sound one octave (guitars) and two octaves (bass) under the light, like the real
instruments. Piano and the synths are generated on the device. Drums are tuned by the note
you press; the closed hat cuts off a ringing open hat, and the 808 rings while held.

**Credits:** guitar and bass samples are from the FluidR3 GM soundfont by Frank Wen
(Creative Commons Attribution 3.0, https://creativecommons.org/licenses/by/3.0/),
pre-rendered by the midi-js-soundfonts project. See `www/samples/LICENSE.txt`.

All settings and saved scales persist between runs.


## 0.11.1 – track length
Tap the current bar chip in the top bar (or the + popup) to pick the track length: 1/8, 1/4, 1/2, 1, 2, 4 or 8 bars. The loop and recordings run over the whole track; drum "hits per bar" still counts per single bar. Takes are now stored in beats, so changing the length or BPM never deletes anything: shortening hides notes beyond the end (kept, silent), lengthening brings them back. Old 0.11.0 takes are migrated on load.
