<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# DAW project guide

**Nocturne**, a browser DAW modelled on Logic Pro, with its own dark-only, monochrome visual identity (see [Visual identity](#visual-identity)). Built with Next.js 16, React 19, TypeScript, Tone.js 15, Tailwind 4 and shadcn (`base-vega` style, built on Base UI rather than Radix). The app lives at `/app`; `/` is still a placeholder page.

## Commands

```bash
npm run dev        # http://localhost:3000/app
npm run typecheck
npm run lint
npm run build
npx prettier --write lib/daw hooks/useDaw.tsx screens   # format the app code
```

There is no automated test suite. Verify audio behaviour in the browser (see [Verifying changes](#verifying-changes)).

## Where things are

| Path                                          | Purpose                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------ |
| `hooks/useDaw.tsx`                            | All app state and actions, keyboard shortcuts, `useDaw`, `usePlayhead`   |
| `hooks/useReorderDrag.ts`                     | Drag to reorder a list: tracks and effects in the effects panel          |
| `hooks/useTrackDrag.ts`                       | Track reordering on top of it, shared by the sidebar and the mixer       |
| `hooks/usePlayheadFollow.ts`                  | Pages a timeline along with the playhead; the timeline and piano roll    |
| `hooks/useAnimationFrame.ts`                  | Runs a callback every frame, for meters that write straight to the DOM   |
| `lib/constants.ts`                            | Every constant shared across files: limits, defaults, palette, sizes     |
| `lib/daw/DawEngine.ts`                        | Owns every Tone.js object: routing, transport, scheduling, loops, meters |
| `lib/daw/tracks.ts`                           | `Track`, `Region`, `EffectInstance` types, the master, bus routing, solo |
| `lib/daw/regions.ts`                          | No-overlap placement, trimming and stretching rules                      |
| `lib/daw/midi.ts`                             | MIDI note timing, new regions and notes, growing a region to its notes   |
| `lib/daw/noteEdits.ts`                        | Piano roll edits: move, resize, quantize, back to beats (pure)           |
| `lib/daw/noteScheduler.ts`                    | Queues MIDI notes just ahead of playback, including across loops         |
| `lib/daw/stretch/wsola.ts`                    | Pitch-preserving time-stretch (WSOLA), pure and testable in Node         |
| `lib/daw/stretch/stretchAudio.ts`             | Runs the stretch on a Web Worker (`stretch.worker.ts`)                   |
| `lib/daw/streaming/audioSource.ts`            | Audio read a block at a time, from disk or memory, and the block cache   |
| `lib/daw/streaming/audioCache.ts`             | The disk cache of decoded audio in the origin private file system        |
| `lib/daw/streaming/cacheWriter.ts`            | Writes cache files on a worker (`cacheWriter.worker.ts`)                 |
| `lib/daw/streaming/prepareAudio.ts`           | Makes a file playable: decoded once into the cache, or kept in memory    |
| `lib/daw/streaming/regionStreamer.ts`         | Plays regions block by block (`RegionRun`), live and in bounces          |
| `lib/daw/timeline.ts`                         | Tempo, pixel scale, snapping and timeline length                         |
| `lib/daw/mixer.ts`                            | Pan clamping                                                             |
| `lib/daw/format.ts`                           | Every display formatter: position, dB, pan, effect values, file sizes    |
| `lib/daw/waveform.ts`                         | Builds the SVG waveform outline, reads its peaks, scales it for the song |
| `lib/daw/metronome.ts`                        | Queues the click on each beat, including across loops                    |
| `lib/daw/bounce.ts`                           | Renders the whole song offline, mirroring the live signal path           |
| `lib/daw/audioEncoding.ts`                    | Encodes a bounce as 24-bit WAV or 320 kbps MP3                           |
| `lib/daw/project.ts`                          | `project.json` and the single-file `.daw` archive: writing and reading   |
| `lib/daw/projectFolder.ts`                    | Project folders: copying audio in once, saving, removing unused audio    |
| `lib/daw/projectFiles.ts`                     | Pickers for project folders, archives and bounces, download fallback     |
| `lib/daw/projectMemory.ts`                    | Remembers the open project's folder or file handle in IndexedDB          |
| `lib/daw/library/library.ts`                  | Library types, `defineLibraryCategory` and `loadLibrarySound`            |
| `lib/daw/library/registry.ts`                 | `LIBRARY_CATEGORIES`, the categories the library lists                   |
| `lib/daw/library/categories/*.ts`             | One file per category, its sounds in `public/library/<folder>`           |
| `lib/daw/library/preview.ts`                  | Plays one library sound or instrument at a time, apart from the song     |
| `lib/daw/instruments/instrument.ts`           | The instrument contract, `defineInstrument` and shared helpers           |
| `lib/daw/instruments/registry.ts`             | `INSTRUMENTS` and `INSTRUMENT_CATEGORIES`, what tracks can play          |
| `lib/daw/instruments/*Instrument.ts`          | One file per instrument (synth)                                          |
| `lib/daw/instruments/VoicePool.ts`            | Plays notes on Tone voices at exact times; replaces `Tone.PolySynth`     |
| `lib/daw/instruments/drums.ts`                | One-shot drums: `createDrumProcessor`, key tuning and preview patterns   |
| `lib/daw/effects/effect.ts`                   | The effect contract, `defineEffect` and shared helpers                   |
| `lib/daw/effects/registry.ts`                 | `EFFECTS` and `EFFECT_CATEGORIES`, what users can add and its menu       |
| `lib/daw/effects/EqGraph.tsx`                 | The EQ display both EQs share: response curve, spectra, point overlay    |
| `lib/daw/effects/levelTap.ts`                 | Reads an effect's output level and a compressor's gain reduction         |
| `lib/daw/effects/*Effect.ts(x)`               | One file per effect                                                      |
| `components/BrandMark.tsx`                    | The former violet mark, unused. The app shows no logo or favicon         |
| `components/Tray.tsx`                         | The recessed tray that groups related controls                           |
| `components/SegmentedControl.tsx`             | Radio-group style segmented choice, used by the Bounce dialog            |
| `screens/app/AppScreen.tsx`                   | Page layout                                                              |
| `screens/app/views/TopPanel/`                 | Control bar: menus, panel toggles, transport, display, status            |
| `screens/app/views/TopPanel/GeneralMenu/`     | File, Edit and View menus, one file each                                 |
| `screens/app/views/TopPanel/PositionDisplay/` | Bar and time readouts, tempo and signature fields                        |
| `screens/app/views/LibraryPanel/`             | The library: Sounds and Instruments tabs, preview, add and load          |
| `screens/app/views/SidebarPanel/`             | Track headers: the panel and one row per track                           |
| `screens/app/views/TracksPanel/`              | Zoom, loop strip, ruler, playhead and its follower, region drag and trim |
| `screens/app/views/MixerPanel.tsx`            | The mixer: a channel strip per track                                     |
| `screens/app/views/ChannelStrip/`             | A channel strip, its fader scale, its Audio FX slots and its output slot |
| `screens/app/views/TrackControls/`            | Track menu, output menu items, name, mute and solo, pan, volume, meter   |
| `screens/app/views/EffectsPanel/`             | The selected track's strip and effects side by side, in place of mixer   |
| `screens/app/views/EffectWindows/`            | Floating effect and instrument editor windows                            |
| `screens/app/views/PianoRollPanel/`           | The piano roll: keyboard, ruler, note grid, toolbar and note gestures    |
| `screens/app/views/KeyboardWindow/`           | The floating keyboard that plays the selected instrument track live      |
| `lib/daw/musicalTyping.ts`                    | Which computer keys play which notes, and the keyboard's octave range    |
| `screens/app/views/EffectView/`               | Effect menu, title bar, fixed-height body and knob, shared by both       |
| `screens/app/views/InstrumentView/`           | Instrument menu, title bar and knobs, for windows and the effects panel  |
| `screens/app/views/BounceDialog/`             | The Bounce dialog: range, format, quality, rate, tails and normalising   |
| `screens/app/views/RemoveTrackDialog.tsx`     | Confirms deleting a track that holds regions                             |
| `screens/app/views/UnsavedChangesDialog.tsx`  | Save, Don't Save or Cancel before a new or opened project replaces it    |
| `screens/app/views/SaveAsDialog.tsx`          | Names a project folder before the folder picker asks where it goes       |
| `screens/app/views/BusyDialog.tsx`            | The progress dialog saving and opening share; can't be dismissed         |
| `screens/app/views/SavingDialog.tsx`          | Covers the app while a slow save writes, with the audio copied so far    |
| `screens/app/views/OpeningDialog.tsx`         | Covers the app while a project opens, with the audio loaded so far       |
| `screens/app/views/ClearCacheDialog.tsx`      | Confirms File → Clear Audio Cache…, which starts the app over            |
| `screens/app/views/StartDialog.tsx`           | What the app opens on: recent, existing or new project; can't be closed  |
| `screens/app/views/NewProjectDialog.tsx`      | Asks which tracks a new project starts with; can't be dismissed          |

Each file exports one component. Small private parts only it uses, like a menu's items, sit beside it in the same file. A component with parts of its own gets a folder named after it. Constants that more than one file needs go in `lib/constants.ts`; a constant only one file uses stays in that file. Display formatters go in `lib/daw/format.ts`.

## Architecture

**State and audio are separate.** React owns the song (`tracks`, selection, loop, open effect windows). `DawEngine` owns all audio objects. A `useEffect` passes `tracks` to `engine.syncTracks` on every change, so `syncTracks` must diff against what exists and stay safe to call repeatedly. Never hold Tone objects in React state.

**Track rows and strips only re-render for their own track.** `useDaw` returns the whole song, so every component reading it re-renders on any change, as when a knob turns. With 69 tracks that made every knob step cost about 45 ms. `useDawActions` returns the same object for the app's whole life, whose functions always run the latest version of each action, so components that only call actions use it instead. `SidebarTrack` and `ChannelStrip` are `memo`ised and take their selection, drag state and instrument row as props, and their controls (`TrackControls`, the strip's slots) read only `useDawActions`. Keep it that way: reading `useDaw` in a row or its controls brings back a re-render of every track on every change. Their callbacks must be stable too, such as `useTrackDrag`'s `startDrag`. Actions throw if called during the first render, so call them from handlers and effects.

**Per-frame updates bypass React.** The playhead uses `usePlayhead` (`useSyncExternalStore`), so only the components showing it re-render. Both playheads move by `transform` on their own layer (`will-change-transform`): repainting the lanes under a moving playhead re-rasterised every waveform it crossed, which on a large song starved the audio thread until playback slowed and stopped. Level meters and the EQ spectrum read from the engine in a `requestAnimationFrame` loop and write straight to the DOM. Don't put per-frame values in the `useDaw` context.

**Signal path:**

```
Region blocks, or the instrument -> track input (Gain) -> effects, in order -> Tone.Channel (fader, pan) -> its output bus's input
Tracks routed to a bus -> bus input (Gain) -> effects, in order -> Tone.Channel (fader, pan) -> its output bus's input
Master input -> master effects -> Tone.Volume (fader) -> speakers
```

Each channel also feeds an analyser after the fader, which drives its meter. Bypassed effects are wired out of the chain. The metronome connects straight to the speakers, so the master's fader and effects don't apply to it and solo can't silence it.

**The track headers and the timeline share one scroll container** (in `AppScreen.tsx`), so they never drift apart while scrolling. The sidebar sticks to its left edge and the loop strip, ruler and "Tracks" header stick to its top, so anything sticky needs an opaque background. The sidebar covers the scroller's first `SIDEBAR_WIDTH` pixels, which code that scrolls the timeline, such as `PlayheadFollower`, has to subtract.

**Tracks are audio, instrument or bus tracks** (`Track.kind`). An instrument track always has an `instrument` (`InstrumentInstance`: type and values), and `syncInstrument` builds its processor feeding the track's input, so effects, fader, pan, solo and meter work as for audio. Regions keep to their own kind of track (`canHoldRegions`): audio regions on audio tracks, MIDI regions on instrument tracks, and drags, pastes and library sounds are refused elsewhere. An instrument's window shares the effect windows' stack, keyed by the instrument's id in `openEffectIds`.

**Every track plays into a bus** (`Track.outputId`): a bus track's id, or the master's, which every new track starts on. A bus (`kind: "bus"`) holds no regions and no instrument; it plays the tracks routed to it through its own effects, fader, pan and meter, so they can be treated as one, like drums. A bus can play into another bus, but never in a loop: `canOutputTo` refuses a bus that plays into the track, `getOutputOptions` lists what a menu may offer, and `readProjectManifest` refuses a file that has one. `syncTracks` creates every channel before `syncOutput` wires each to its bus's input, as a track's bus can come after it in the list, and a bounce builds its graph in the same two passes. `getOutputPath` gives the buses a track passes through, ending with the master.

**The master is a bus with `isMaster: true`** and `outputId: null`, as it plays to the speakers. It is always the last item in `tracks`, so code that adds tracks must insert before it. It can't hold regions, and has no Solo button, pan or menu.

**Solo is worked out in `tracks.ts`, not by Tone.** `getSoloedOutIds` returns the tracks soloing silences, cached for each version of `tracks`: a soloed track is heard with every bus it passes through, and a soloed bus with every track that plays into it. The engine and bounces silence those tracks like muted ones, by their fader. Tone's `Channel.solo` silences every channel that isn't soloed, buses included, so it is never set.

**Regions are audio or MIDI** (`Region` is `AudioRegion | MidiRegion`, told apart by `kind`). Both have `startTime`, `offset` and `duration` in seconds, so moving, trimming, splitting and the gestures work the same; `offset` is how far into its content a region starts. A MIDI region's notes are in beats from its content start (`startTime` less `offset`), so their pitch, start, length and velocity stay on the grid. Only notes starting inside a region play, and they stop at its end, so a trim hides notes rather than deleting them; a MIDI region's `offset` may go below 0, as it can grow leftwards. A split gives each half the notes that start in it. A region grows (`fitRegionToNotes`) to the next bar line when a note runs or moves past its end, up to the next region. Only audio regions stretch. Note selections use `getNoteKey`, as note ids are only unique within a region.

**Notes are scheduled just ahead, on a voice pool.** `NoteScheduler` hands each instrument the notes due in the next 150 ms, like the metronome, so edits during playback are heard on the next pass, and cuts notes at a loop's end. Instruments play through `VoicePool`, not `Tone.PolySynth`, which holds future notes on a timer and starts them late with no lookahead, and can't take them back. The pool schedules each note on its voice at once, at its exact time, so Stop, seeking, a loop change or a tempo change call `silence`, which cancels queued notes' envelopes and releases the ones sounding. Bounces schedule every note up front, in time order. `NoteScheduler.queue` covers each span in one step and stops: counting a position up to the horizon by adding the remainder can round to no progress at all and spin forever, which froze the app. The piano roll auditions notes through the track's channel (`auditionNote`).

**Audio plays from disk, never whole from memory.** Decoded audio is about 90 MB for a 4-minute stereo track, so a 60-track mix held in memory took gigabytes and crashed the browser. `prepareAudio` decodes each file once, at most two at a time, into the disk cache (`audioCache.ts`, in the origin private file system, named after the file's content and the sample rate) with its waveform, and drops it from memory. Opening a project again finds it there and decodes nothing. Each audio is then an `AudioSource`, read a block (`BLOCK_FRAMES`, about 0.7 s) at a time as it plays, with recent blocks kept up to `BLOCK_CACHE_BYTES`. Where the cache can't be used, as in some private windows, the same `AudioSource` holds the decoded audio in memory instead. Audio from outside a project folder (imports, library sounds, archives) is copied into the cache as well, rather than into memory, and that copy is what a save writes out. The cache prunes entries no project has used for two weeks, or older ones while it fills most of the browser's quota, never those in use. Only File → Clear Audio Cache… deletes all of it, after closing the song.

**Regions stream just ahead of playback.** `RegionStreamer` walks the timeline ahead of the audio on a Tone context timer: 1.5 s just after playback starts or moves, so a jump reads little at once, growing to 5 s (`MAX_REGION_QUEUE_AHEAD`) as it plays, as queued audio keeps playing while the page is busy. The timer also keeps running in background tabs, and the walk wraps at the loop's end like the note scheduler's. Each region it reaches gets a `RegionRun`: one pass from a point in its audio to another, faded in and out exactly as `Tone.Player` did, whose blocks are read and started as they come due. A change to a region during playback cuts its runs (`cut`, fading out as `Player.stop` did) and walks it again from just ahead of now, so a split plays on without a seam. Blocks overlap by `BLOCK_OVERLAP` frames and crossfade there, summing exactly to the original. Pressing Play waits for the first blocks to be read (`preloadRegions`), so the start isn't missed. The Transport serves only as the clock for the playhead. While looping, it keeps counting past the loop's end and `wrapPosition` folds that back into the loop. The metronome queues its clicks the same way. A bounce plays regions through the same `RegionRun`s on a plain `OfflineAudioContext`, which, unlike Tone's own, can `suspend`, and reads the next 5 s of blocks at each pause.

**Zoom is a view setting inside `TracksPanel`.** Its components read the scale from `ScaleContext` (`usePixelsPerSecond`), so nothing outside the timeline re-renders on a pinch. Waveforms are traced at a fixed `WAVEFORM_COLUMNS_PER_SECOND` and stretched to fit. `PlayheadFollower` reads the zoom through a ref, because jumping to the playhead whenever the zoom changes would undo the pointer anchoring.

**Region drags are one shared gesture.** `TracksPanel` holds a `RegionGesture` (move, trim or stretch) in `RegionGestureContext`. The pressed `RegionClip` drives it and every clip in its `regionIds` draws itself from it, so selected regions preview and commit together through `moveRegions`, `copyRegions`, `trimRegions` and `stretchRegions`.

**Stretched audio is rendered before a region uses it.** A region's `stretch` says how many times its original length it plays, and its `audioOffset`, `duration` and `audioDuration` are all measured in the stretched audio, so trimming, splitting and scheduling work unchanged. Tone's `playbackRate` would change the pitch too, and `GrainPlayer` sounds grainy, so `prepareStretchedAudio` renders a stretched copy with WSOLA on a worker, one at a time, always from the original audio, into the disk cache beside it, where it streams like any audio. `stretchRegions` awaits `engine.prepareStretch` before changing any region, and `replaceAudio` renders (or finds in the cache) every stretch a project needs before it swaps the song in, so `syncTracks` and bounces always find the source (`getRegionSource`). Copies, pastes and splits share their region's. The waveform is traced from the original and spread over the stretched length.

**Tempo and signature only move the grid.** Regions, loops and the playhead are all stored in seconds, and the Transport just counts seconds at its default tempo. The tempo counts quarter notes whatever the signature, as in Logic, and MIDI notes are measured in them (`getSecondsPerBeat`). The signature (`TimeSignature`: `beats` to a bar, each a note of 1/`unit`) only decides how those are grouped: a beat of the bar is `getSecondsPerBarBeat`, an eighth note in 6/8, and the grid, snapping, the click, the bar readout and the bars MIDI regions fill go by it and `getSecondsPerBar`. Anything that counts bars takes the signature next to `bpm`. Changing the BPM redraws the bars and re-spaces the click and notes, but never moves or reschedules audio. MIDI regions don't follow the tempo yet, so their notes, which are in beats, move inside them. Anything measured in beats or bars has to take `bpm` as an input.

**Projects are folders, like Logic's.** A project is a folder named after it, holding `project.json` and an `Audio Files` folder with the original files, which `project.json` refers to by relative path. Saving must never take longer as a song grows, so audio is written once and a save only writes `project.json` (tens of milliseconds): `ProjectFolder` copies each audio file in as soon as the song uses it, streamed and a few at a time, and swaps the engine's copy from the cache for the folder's file (`setAudioFile`). A save writes any audio still missing first, then `project.json` (whole, through the browser's temporary file), and only then deletes the files of audio nothing uses any more, not even the clipboard, and releases that audio from the engine (`releaseAudio`). It only deletes files it wrote or `project.json` listed. Imports are de-duplicated by content (`importAudio` hashes each file, comparing it with opened audio only when the sizes match), and copies, splits and pastes share their region's `audioId`, so each piece of audio is one file. The single-file `.daw` archive is the same `project.json` in a zip with an `audio` folder, for sharing (Export Archive…), opening old projects (Open Archive…) and browsers that can't write folders. It is streamed in and out (`writeProjectArchive`, and `readProjectArchive` slices audio straight out of the file) so it never has to fit in memory. A new field on `Track`, `Region`, `EffectInstance` or `InstrumentInstance` must be added to both `createManifest` and `readProjectManifest`, or it won't survive a save. IDs aren't saved: opening creates fresh ones, because the ID counter restarts on reload. Opening a project calls `engine.replaceAudio`, which tears down every channel and voice, and `syncTracks` rebuilds them. `loadProject` in `useDaw` does this for folders and archives, from File → Open, Open Archive… and the start dialog, and takes an `AbortSignal` so an unmounted load can't swap its audio in after a newer one.

### Adding to the library

To add sounds, put the files in a folder of `public/library` and list them in that folder's category file in `lib/daw/library/categories/`. To add a category, create one such file with `defineLibraryCategory` and add it to `LIBRARY_CATEGORIES` in `registry.ts`. Nothing else is needed.

```ts
export const Synths = defineLibraryCategory({
    id: "synths",
    name: "Synths",
    icon: Piano,
    folder: "synths",
    sounds: [
        {
            file: "Warm Pad.wav",
            name: "Warm Pad",
            bpm: 90,
            key: "A minor",
            bars: 8,
        },
    ],
});
```

- A sound's `id` is the category's id and its file, so it stays the same across reloads. Keep category ids stable for the same reason.
- `loadLibrarySound` fetches each sound once and returns it as a `File` named after the sound, so adding it goes through the same `importAudio` path as a local file, the region takes the sound's name, and a saved project keeps the audio under that name. A source other than `public`, such as a server, only needs a different loader.
- Previews go through `LibraryPreview`, which `DawEngine` owns, and the library reads which sound is playing through `useLibraryPreview` (`useSyncExternalStore`), like the playhead.

### Adding an instrument

Create one file in `lib/daw/instruments/`, then add it to `INSTRUMENTS` in `registry.ts`, with a `category` from `INSTRUMENT_CATEGORIES`. Nothing else is needed: the library, the instrument menus, windows and saving pick it up.

```ts
export const SquareInstrument = defineInstrument({
    type: "square",
    name: "Square",
    description: "A plain square wave",
    category: "leads",
    params: {
        release: timeParam("Release", 0.02, 2, 0.3),
    },
    createProcessor: (values) => {
        const synth = new VoicePool(
            Tone.Synth,
            {
                oscillator: { type: "square" },
                envelope: { release: values.release },
            },
            -12
        );

        return createPoolProcessor(synth, [], (next) =>
            synth.set({ envelope: { release: next.release } })
        );
    },
});
```

- Params are effect params, shown as a knob grid in the instrument's window and the effects panel.
- Build it on a `VoicePool` of any monophonic Tone synth class, never `Tone.PolySynth` (see the scheduling note above). Its options are type-checked against the class.
- Set the pool's volume (its last argument) so its preview peaks around −12 dB, like the others, measured at the preview's output.
- `preview` lists the notes the library plays; without it, four chords around middle C. Basses share `BASS_PREVIEW`.
- Guard setters that rebuild things, such as `partials` or a fat oscillator's `spread`, with `createChangeGuard`.
- A drum is a one-shot, built with `createDrumProcessor` from `drums.ts` on a single Tone synth (or a few, as the snare's noise and body): every note strikes it at its exact time, its length is ignored, and a new hit cuts the last. Pass every synth it strikes, so Stop can cancel their queued hits. Pitched drums (kicks, tom) follow the key, with middle C at their Tune knob (`getDrumFrequency`); the rest sound the same on every key. `createDrumPreview` writes a preview as sixteenth-note steps.
- Graphs that aren't one chain, such as the Choir Pad's parallel formant filters, pass their output node and extra nodes as `createPoolProcessor`'s last argument.
- The `type` is saved in projects, so keep it stable. A project with an unknown one opens with the default instrument and a notice.

### Adding an effect

Create one file in `lib/daw/effects/`, then add it to `EFFECTS` in `registry.ts`, with a `category` from `EFFECT_CATEGORIES` (add one there, in alphabetical order, if none fits). Nothing else is needed: the effect menu lists it under its category.

```ts
export const GainEffect = defineEffect({
    type: "gain",
    name: "Gain",
    category: "utility",
    params: {
        level: {
            label: "Level",
            min: -60,
            max: 0,
            default: -6,
            format: formatDecibels,
        },
    },
    createProcessor: (values) => {
        const gain = new Tone.Gain(Tone.dbToGain(values.level));

        return createSerialProcessor([gain], (next) =>
            smoothTo(gain.gain, Tone.dbToGain(next.level))
        );
    },
});
```

- Every effect is `EFFECT_BODY_HEIGHT` (365 px) tall, so effects line up and fill the effects panel. It is worked out from `BOTTOM_PANEL_HEIGHT`, so it follows the panel. A taller editor is cut off. `EqGraph` fills whatever height its editor's knobs leave, so put it in a flex column that stretches to the body.
- Without an `Editor`, the window shows a grid of knobs in param order: up to three in one row, four to six in two columns (a short last row centred), more in three. Order params so they pair up across the columns, as `ChorusEffect.ts` does. A custom `Editor` receives ready-made `knobs` to lay out, as in `EqualizerEffect.tsx`, and `setValue` for controls of its own, like the Graphic EQ's draggable points.
- An effect that builds itself asynchronously, like `Tone.Reverb`, must return its `ready` promise, or a bounce starts before it can process audio. One built on Tone's AudioWorklet nodes (`Freeverb`, `JCReverb`, `BitCrusher`) returns `whenWorkletsReady(node)`.
- `EffectBody` sets `--track` to the track's colour, so an editor can draw in it, as `EqGraph` does for its output spectrum.
- For live readouts, return extra methods from the processor and read them through the editor's `getProcessor` prop, in a `useAnimationFrame` loop that writes to the DOM, as the Limiter's and Compressor's meters do. `createLevelTap` reads the peak level of a node, and `createReductionReader` a compressor's gain reduction. Tap a node before the processor's last, which the engine disconnects when it rewires a chain.
- The `type` and param names are saved in projects, so keep them stable. An effect whose params have to change gives its definition an `upgradeValues`, which turns a saved project's values into today's, as the Limiter does.
- Use `mixParam` for a dry/wet knob, and `step` on a param to make its knob snap (its arrow keys then move a whole step). Mix phase-shifted sound with the dry in proportion, as the Phaser does: Tone's `wet` is an equal-power crossfade, which at half makes in-phase sound 3 dB louder.
- `update` receives all values whenever any one changes, so guard setters that are expensive (see below).

## Product behaviour

These were decided with the user. Keep them unless asked otherwise.

- **Tempo and scale:** 30 to 300 whole BPM, starting at 120 and saved with the project. The timeline's scale is set by zoom, not tempo, so audio keeps its size and place when the tempo changes and isn't stretched to follow it. The timeline is at least 32 bars, always 8 bars past the last region, and always long enough for the loop.
- **Zoom:** pinch on a trackpad (Ctrl+wheel in Chromium and Firefox, gesture events in Safari) to zoom the timeline horizontally, keeping the moment under the pointer in place. It goes up to 480 px per second, and out until the whole timeline fills the view (never below 4). Every song that replaces another, opened or new, starts zoomed out that far, so the whole timeline shows with no blank space beside it (`songKey`); after that the zoom is the user's until the next song. Bar numbers and grid lines thin out when they'd crowd. Zoom isn't saved. The timeline never ends short of the view: when it gets shorter (a faster tempo, a smaller signature, the last region gone) or the view gets wider (the library closes, the window grows), it zooms in just far enough to fill it (`fillView`). Nothing is drawn past its end: the timeline clips there (`overflow-x-clip`, not `hidden`, which would stop the ruler sticking), and a bar number with no room before the end is left out, as it used to stick out and add a strip of empty scrolling.
- **Time signature:** 4/4 at first and saved with the project; projects from before open in 4/4. Both numbers in the display's Signature cell are fields like the tempo's: type a value and press Enter, or use Up and Down, and Escape cancels. A bar holds 1 to 16 beats, and a beat is a half, quarter, eighth or sixteenth note (2, 4, 8, 16); Up and Down step through those, and a typed value moves to the nearest. Changing it regroups the grid and nothing else: bar lines, bar numbers, the Bar readout, snapping, the timeline's length in bars, the metronome (a click on every beat of the bar, the higher one on its first) and the bar a new MIDI region fills or grows to. Audio, regions, loops, notes and the playhead stay where they are in time. The tempo still counts quarter notes, so 6/8 at 120 clicks eighth notes at 240 a minute.
- **Tempo field:** type a value and press Enter, or use Up and Down (Shift for steps of 10). Escape cancels, and out-of-range values move to the nearest limit.
- **Keyboard window:** Cmd+K or View → Keyboard opens and closes a floating keyboard, dragged by its title bar like an effect window and stacked with them (`KEYBOARD_WINDOW_ID` in `openEffectIds`), first placed centred near the bottom. It plays the main selected instrument track live, through `startNote` and `stopNote`; otherwise it greys out and asks for one. It shows exactly the keys the computer keyboard plays, C to the E above the next C (from C4 at first), large enough to click, each faintly labelled with the computer key that plays it. Logic's Musical Typing keys play by position (`KeyboardEvent.code`): A W S E D F T G Y H U J K O L P ; from C up to the E above the next C, with Z and X, or the − and + in its title bar, shifting an octave (C-1 to C7). Several keys can be held at once, held keys light in the played track's colour, and clicking or dragging across keys plays them too. While it's open those keys play notes instead of the app's shortcuts (S, K and the like), as in Logic, through a capturing listener; Space, Enter and Cmd shortcuts still work. Notes stop when their key is let go, the window closes, another track is selected or the browser window loses focus. It stays open when a project opens.
- **Metronome:** the button or K toggles it (K plays a note while the keyboard window is open), and it can change during playback. It clicks on every beat with a higher click on each downbeat, is off by default, and isn't saved with the project.
- **Control bar:** three columns, the outer two equal, so the display is always in the exact centre. Left to right: the File, Edit and View menus and the project's name (in a readout, with a dot while there are unsaved changes), then the transport against the display's left, the display, the metronome against its right, then the status and, at the right end, the panel buttons. The app shows no logo.
- **Panels:** the panel buttons at the right end of the control bar (Library, Mixer, Effects, Piano Roll) switch the area below the tracks between the mixer, the effects panel and the piano roll, as do Cmd+M, Cmd+E and Cmd+P. All start closed. Only one shows at a time: opening one closes the other, and the open one's button or shortcut hides it. The effects panel shows the selected track's channel strip exactly as the mixer does, with its instrument, Audio FX and output slots, then an instrument track's instrument, then that track's effects in chain order, each with bypass and remove. While it shows a track, adding an effect to that track doesn't also open a window. All are `BOTTOM_PANEL_HEIGHT` (416 px) tall, so switching between them doesn't move the tracks, and all shrink to 288 px before the track lanes drop below 128 px. A shrunk effects panel scrolls its effects.
- **Adding tracks:** the + in the Tracks header offers Audio Track, Instrument Track or Bus Track. The new track goes right under the selected track, or under the lowest one when several are selected, and above the master when only the master is. It is selected, and so is a duplicate or the first imported track. The view only scrolls if that track is out of sight, and then just far enough to show it, so adding or duplicating never loses the user's place.
- **Instrument tracks:** a new instrument track plays the first instrument (Electric Piano), is named after it and starts Blue. There are 27 instruments, all synthesized: Keys (Electric Piano, Synth Piano, Drawbar Organ, Clavinet, FM Bell, Marimba, Vibraphone), Drums (808 Kick, Punch Kick, Snare, Clap, Closed Hat, Open Hat, Tom, Crash, each its own instrument rather than a kit), Bass (Analog, Sub, 808, Reese, Pluck), Leads (Saw, Square), Pads (Warm Pad, String Ensemble, Synth Brass, Choir Pad) and Plucks (Synth Pluck). Kicks and the tom follow the key, with middle C at their Tune knob; the other drums sound the same on every key. Its header shows a piano icon where audio tracks show a waveform, each in its track's colour, as a bus's merge icon is. Every instrument track always has an instrument, swapped from the library, the ⋯ menu's Instrument submenu, the channel strip's instrument slot (above Audio FX, as in Logic) or the chevron in its window or effects-panel device. A swap takes the new instrument's defaults, applies to every selected instrument track, keeps an open window open on the new one, and renames a track still named after its old instrument. Clicking the slot opens the instrument's window, with its knobs. While any track is an instrument track, every strip keeps an instrument row and its Audio FX list shows one row fewer, so faders keep their height and line up.
- **Library:** the first panel button, View → Library or Cmd+L shows a panel left of the track headers that runs the full height, beside the mixer too. It starts closed and stays open alongside the bottom panels. A Sounds | Instruments switch sits on top, and like Logic's Library it follows the selected track: selecting a track of the other kind switches to the tab that suits it, and the user can still switch by hand. In each tab the left column lists categories, its right the chosen category's items. In Instruments, clicking one plays a few notes with its default sound, through the same preview as sounds; its + loads it onto the main selected instrument track (a check marks the one loaded), or adds a new instrument track playing it when the selection isn't one, as the footer says. In Sounds, the right column lists the chosen category's sounds, each with whichever of its tempo, key and length it has. Clicking a sound plays a preview from its start, replacing any other; its leading button plays or stops it, and a preview stops by itself at the end or when the library closes. Previews go straight to the speakers at −6 dB, like the metronome, so the transport, solo and master don't touch them, and they ignore the song's tempo. The + button adds the sound to the main selected track in the first free spot at or after the playhead, as an import does; it is disabled unless an audio track is selected, and the footer names the track it adds to.
- **Faders:** −60 to +6 dB, where the bottom is silence. New tracks start at −12 dB and the master at 0 dB.
- **Pan:** a knob in each sidebar row and channel strip, from L100 to R100 and centred by default. Drag up or down (Shift for fine control), use the arrow keys, or double-click to centre. It is Web Audio's stereo panner, so a stereo track is balanced rather than collapsed. The master has no pan, and pan is saved with the project.
- **Snapping:** drags snap to the beats of the bar, as the signature counts them. Shift gives free placement, for regions, trims, the ruler and loops.
- **Pause** holds the playhead. **Stop** returns to the last place the playhead was set, or the loop start. **Reset** stops and goes to bar 1.
- **Play with a loop** always starts at the loop start, including after Pause. Scrubbing the ruler during playback uses `resume` so it doesn't jump.
- **Following the playhead:** the timeline pages along with the playhead, like Logic's Catch. Scrolling the playhead out of view stops this, so the song can be explored during playback. It catches up again once the playhead is back in view, or on play, pause, stop or a move of the playhead.
- **Space** toggles play and pause. **Enter** goes to the start and keeps the current play state.
- **Loops:** one at a time. Drag on empty strip creates, drag on the loop moves, click on the loop deletes.
- **MIDI regions:** double-click an empty part of an instrument lane to add an empty region filling what's free of that bar, as in Logic. Double-click a MIDI region to open the piano roll on its track, scrolled to that region and centred on its notes, even when it's already open (`pianoRollRequest`). MIDI regions show their notes as small bars scaled to the pitches they use. They move, copy, trim, split, paste and delete like audio regions, but don't stretch: Option on an edge trims, and their edges keep the trim pointer while Option is held (`TrimHandle`'s `canStretch`).
- **Piano roll:** shows the main selected instrument track's notes over the whole timeline, at its own zoom (pinch, 160 px per second by default), with a keyboard down the left drawn like a real one, black keys 60% as long as white (press a key to hear it). A white key spans its row and half of each black key's row beside it, all of which lights on hover and plays it, bar numbers and the track's regions along the top (press to move the playhead), and its regions lit on the grid. Selected regions show as on the timeline: outlined in white on the grid, with a light track-colour tint, and a taller, outlined bar in the ruler. Otherwise it asks for an instrument track. It opens on the track's notes, or middle C, and its first region, and follows the main selected region like Logic's: selecting a MIDI region (a single click, also on another track, which the piano roll then shows) scrolls to it and centres on its notes, unless its start is already in view, and follows the playhead during playback exactly as the timeline does (`usePlayheadFollow`): scrolling the playhead out of view stops it until the playhead is back in view or the transport changes.
    - Double-click empty space to draw a note at the grid line left of the pointer, at the last length resized to (or the snap length), velocity 100. It goes into the region there, or one ending less than a bar before, which grows to hold it (`findNoteRegion`); otherwise a new one-bar region is made for it.
    - Cmd+C copies the selected notes while the piano roll is open (instead of the selected region), and Cmd+V pastes them at the playhead, keeping their spacing, into the selected instrument track's region there by the same rule as drawing; the pasted notes become the selection. The clipboard holds either notes or a region, whichever was copied last. Selecting a region or a track (other than by pressing one of its controls), or drawing a selection rectangle, clears the selected notes, so copy, paste and delete act on whatever was clicked last. Drawn and pressed notes play through the track.
    - Press a note to select it, Cmd+click to add or remove it, drag on empty space for a selection rectangle (Cmd adds), Cmd+A for all (once the piano roll was the last part clicked, see Select All), Escape for none.
    - Drag a note to move every selected note in time and pitch, snapped to the grid (Shift for free), each staying after its region's start and before the next region; dragging past its region's end grows the region. Alt-drag copies them, and the copies become the selection. Drag either edge to resize them all by the same amount, never shorter than a 128th note.
    - Up and Down transpose the selected notes a semitone (Shift for an octave), Left and Right move them by the grid, Q quantizes the selected notes (or all), and Backspace or Delete deletes them, ahead of regions and tracks while the piano roll is open.
    - The toolbar sets the snap grid (1/4 to 1/32, 1/16 at first, also the length of new notes), the selected notes' velocity (1 to 127, averaged), and has Quantize and Delete. Notes are drawn darker the softer they're played.
- **Regions:** never overlap on a track. A drag lands in the nearest free spot, a paste that doesn't fit is refused with a notice, and an import goes in the first free spot at or after the playhead.
- **Importing many files:** File → Import Audio Files… picks any number of files and adds a track for each, above the master in the order picked, named after the file and with its audio at the playhead. The first new track is selected. The tracks appear at once with the importing spinner while the files decode in parallel; one whose file can't be read is removed again, with a notice naming the file (or counting them).
- **Multi-select regions:** Cmd+click (Ctrl+click elsewhere) a region adds it to the selection or takes it out; the last one added is the main region, which copy and paste use. A plain press on a region among several selected keeps them all for a drag, and selects it alone if released without moving. Dragging one moves every selected region by the same snapped time and the same number of lanes, Alt-drag copies them all (the copies become the selection), and none can reach the master. A lone region still lands in the nearest free spot; a group moves only while every region fits, otherwise it stays where it last fitted. Dragging an edge trims that edge of every selected region by the same snapped amount, each within its own bounds. Backspace or Delete removes them all, without asking.
- **Selection rectangle:** dragging on empty lane space draws a light rectangle (`useRegionMarquee`, the `marquee` utility), and every region it touches is selected as it grows or shrinks; the first becomes the main region. The selected tracks never change, not while drawing, on release, nor when an empty rectangle clears the regions. Releasing removes the rectangle and keeps the selection. Cmd (Ctrl elsewhere) at the start adds to the regions already selected. A click without a drag selects that lane's track, with no regions.
- **Region gestures:** drag moves (across tracks too), Alt-drag copies, edges trim (never past the audio's true bounds, minimum 0.25 s), Backspace or Delete removes.
- **Stretching:** as in Logic, Option-dragging (Alt elsewhere) either edge of a region squashes or prolongs its audio to the new length, keeping its pitch, while the other edge stays put. While Option is held, region edges show a `col-resize` pointer instead of `ew-resize`. The dragged edge snaps to beats (Shift for free), every selected region stretches by the same edge shift, and each stops at half or double its original length (`MIN_STRETCH`, `MAX_STRETCH`), 0.25 s, and its neighbours. The new size stays on screen while the audio renders, then the region changes. A stretched region shows its length against the original, such as "108.0%", in its name bar, and plain trims, splits, copies and saves keep its stretch. So a 108 BPM loop fits a 100 BPM song by Option-dragging its end to the matching bar. Cmd+C and Cmd+V paste into the selected track at the playhead. Cmd+X splits every selected region the playhead crosses into two pieces that play exactly as before, and selects the right pieces; selected regions it doesn't cross stay whole and are deselected. A split can cut anywhere, so pieces line up with the grid exactly; each piece only needs 10 ms (`MIN_SPLIT_DURATION`), room for its fade in and out. Trims keep their 0.25 s minimum. A notice explains a refused split, or names how many regions were too close to their edge when others split.
- **Track names:** double-click a name in the sidebar or a channel strip to edit it in place (a single click only selects the track), styled like the text. Enter or clicking away saves, Escape cancels, and an empty name keeps the old one. The master can't be renamed.
- **Buses:** a bus track is a row and a strip like any other, with an empty lane and a merge icon, named "Bus 1", "Bus 2"… (the first name not taken) and starting Blue, at 0 dB and playing into the master. It has effects, fader, pan, mute, solo and a meter, takes no regions (drags, pastes, imports and library sounds are refused, with a notice) and has no instrument, and the library and piano roll treat it like the master. Every strip in the mixer has an output slot under its Audio FX, showing the name of the bus the track plays into; the master's reads "Stereo Out" and can't be changed. Clicking it lists Master, then every bus the track may play into, with the current one checked, then New Bus; the ⋯ menu's Output submenu lists the same. A bus is never offered itself, nor a bus that plays into it. Picking one applies to every selected track that may play into it, and takes effect at once during playback. New Bus adds a bus right under the track, or under the lowest selected one, routes every selected track into it and selects it, so selecting the drum tracks and picking New Bus groups them in one step. Soloing a track keeps the buses it passes through audible; soloing a bus keeps the tracks playing into it audible and silences the rest. Muting a bus silences what plays through it, whose meters still move, and whose regions fade. Deleting a bus sends the tracks that played into it to wherever it played, and as it holds no regions it goes without asking. Outputs are saved with the project; projects from before buses open with every track on the master. The fader is shorter by the output slot's row.
- **Deleting tracks:** with a track selected and no region, Backspace or Delete removes it, its regions and its effects. A track with regions asks first in a dialog styled like Bounce, where Delete has focus, so Enter confirms and Escape cancels. An empty track goes at once. The track below then takes the selection, or the one above. The master can't be deleted.
- **Track menu:** the ⋯ button on each track header (not the master) offers Import Audio File… (Instrument, on an instrument track; neither on a bus), Duplicate Track, Track Color, Output and Delete Track. Track Color opens on hover beside the menu and lists the eight palette colours by name with a swatch; the track's current one is checked (none, for a colour an opened project brought in), and picking one recolours the track everywhere, is saved with the project and closes the menu. Duplicate adds "<name> copy" right below, selected, with the same colour, fader, pan, mute, solo, output and independent copies of its effects and instrument, but no regions. Delete Track works exactly like Backspace, through `requestTrackRemoval`.
- **Effect menu:** every menu that adds or swaps an effect (the effects panel's Add effect, a strip's empty Audio FX slot, a slot's chevron) lists categories as Logic's plug-in menu does, in its alphabetical order: Delay, Distortion, Dynamics, EQ, Imaging, Modulation, Pitch, Reverb. Each opens its effects in a submenu on hover, in `EFFECTS` order. A slot's menu starts with No Effect, above the categories.
- **Menus:** File, Edit and View sit together in one tray at the left end of the control bar. Edit offers Copy, Paste, Delete, Select All and Split at Playhead through the same actions as their shortcuts (`copySelection`, `pasteAtPlayhead`, `deleteSelection`, `selectAll`, `splitSelectedRegion`), greyed out when they can't apply. View toggles the library, the bottom panels and the keyboard window and closes on choice. Its labels line up on the left and its shortcuts on the right like every other menu's; a checked item shows its check inline before the label, which moves over for it.
- **Track keys:** with a track selected, M toggles mute and S toggles solo, as in Logic, for every selected track. The master has no solo.
- **Reordering tracks:** drag a track header in the sidebar up or down, or a channel strip in the mixer sideways, by its name or empty space (controls keep their own gestures). A light line (the `drop-line` utility) shows where it lands, near the ends the list scrolls, and Escape cancels. The lanes, mixer and sidebar follow one order, and the master stays last.
- **Reordering effects:** in the effects panel, drag an effect by its title bar (the bypass and remove buttons keep their clicks) to change its place in the chain, with the same light line, edge scrolling and Escape as tracks. The mixer's slots show the same order, and a drop in place changes nothing.
- **Muted and soloed-out tracks** fade their regions (`isTrackSilenced`): a muted track, one playing through a muted bus, or one that soloing silences.
- **Selection:** one or more regions, and one or more tracks. Clicking a region selects only its track, and dragging it to another lane takes the track selection along; regions a selection rectangle picked leave the track selection alone, dragged or not. Opening a project selects its first track, so nothing is unselected while any track exists.
- **Multi-select:** Cmd+click (Ctrl+click elsewhere) a track header or mixer strip, on its name or empty space, adds it to the selection or takes it out; one track always stays selected. A plain click selects only that track. The last track added is the main one (`selectedTrackId`), which the effects panel, paste, split and Delete use; `selectedTrackIds` holds them all, and every one is highlighted in the sidebar, mixer and lanes. Pressing a control, or picking in a track's menu, keeps a selection that holds the track, so the change applies to all of them: mute and solo set them all to the clicked track's new state, volume and pan move them all by the same amount (each stopping at its limits, so double-click centring shifts the others by the same step), Track Color recolours them all, and an output routes them all. The master takes part in mute and volume only. Changing a track outside the selection selects it alone and changes only it.
- **Shift+click:** on a track header or mixer strip, on its name or empty space, selects every track from the main one to the clicked one, in place of whatever was selected, as in a file list. The main track stays the one the range started from, so another Shift+click pivots on it, and a Cmd+click before it moves that start. It can reach the master.
- **Select All:** Cmd+A, or Edit → Select All, selects everything in the part of the app last clicked, as the area with key focus does in Logic (`focusArea` in `useDaw`, set from the nearest `data-focus-area`). After the sidebar or the mixer it selects every track but the master, which a change to all tracks isn't meant for, and keeps the main one. After the timeline it selects every region and leaves the selected tracks alone, like a selection rectangle. After the piano roll it selects every note of the track shown; opening the piano roll, or a region in it, counts as clicking it, and closing it hands the focus back to the timeline. Menus, dialogs and the control bar leave the focus where it was. It always stops the browser from selecting the page's text.
- **Menus in portals:** React bubbles events from a portal, such as an open track menu, through the component that renders it. Track rows and strips ignore those presses for selection and dragging (`isFromPortal`).
- **Region waveforms** are as tall as they can be while staying right beside each other: the loudest region of the song fills 95% of its lane, and every other region is drawn on that same scale (`getWaveformScale`, through `WaveformScaleContext`), so one 12 dB quieter is a quarter as tall. Against full scale, as they were drawn before, most audio was a sliver. A region counts by the part of its audio it shows, so trimming a loud part away can let the rest grow. They show the audio alone, as in Logic: faders, mute and solo never change their size, which was decided with the user, who didn't like them moving while mixing. Waveforms are never magnified more than 40 dB, so near silence doesn't look like sound.
- **Meters** show peak level after the fader.
- **Saving:** Cmd+S saves into the project's folder. A project without one (new, or opened from an archive) first asks for a name in the Save Project dialog (Enter goes on, Escape cancels), then for a location in the browser's folder picker, and makes a folder of that name there, adding a number if the name is taken unless that folder is empty; a picked folder that is itself empty and has that name is used as it is. Shift+Cmd+S always asks, into a new folder, copying the audio. Cmd+O opens a project folder, File → Open Archive… a `.daw` file, and File → Export Archive… saves a `.daw` copy to share without changing where the project is saved. Browsers without folder access (Firefox, Safari) download a `.daw` archive on every save, and Open takes archives. A save that takes longer than 300 ms (`PROGRESS_DIALOG_DELAY`), after any picker has closed, shows the Saving dialog (`BusyDialog`) with no buttons: "Saving project" over the project's name, then the step it is on and a progress bar, which counts the audio files copied ("3 of 12") once it copies any and otherwise keeps moving; Escape and clicks outside don't close it, and shortcuts wait.
- **EQ spectra:** the display of both EQs shows two live spectra behind the curve: the sound going in, in neutral grey, and the sound coming out, in the track's colour at 30%, with a faint outline. Both are see-through, so where the EQ cuts the grey stands above the colour, and where it boosts the colour stands above the grey. A small legend in the top left corner names them IN and OUT. The colour follows Track Color.
- **EQ range:** every band of the Equalizer and the Graphic EQ boosts or cuts by up to 12 dB (`EQ_MAX_GAIN_DB`), and their shared display spans ±15 dB, with a line and a label every 6 dB, so a change of a dB or two is plain to see. It was ±24 dB on a ±30 dB display, where 2 dB moved the curve under 8 px. A project saved with more opens at the limit.
- **Limiter:** works like Logic's, with three knobs. Gain (0 to +24 dB) makes the sound louder, and whatever would then pass full scale is held back, so only Gain decides how hard it limits; at 0 it only catches what was already over. Ceiling (−12 to 0 dB, −0.1 at first) is the level nothing comes out above, so −0.1 dB on the master keeps a mix just under 0 dB however far it is pushed. Release is how fast it lets go. Sample peaks never cross the ceiling; peaks between samples, as a true-peak meter counts them, still can. A project saved when it had Threshold and Output instead opens sounding the same: its Gain is how far the threshold was pulled down, and its Ceiling the two together (`upgradeValues`).
- **Limiter meters:** left of its knobs, two tall meters cut into segments like the track meters, each with its value under it. Level rises from the bottom and shows the peak the limiter puts out, on the track meters' scale and colours. Reduction hangs from the top, in the meters' yellow, and shows how many dB the limiter is cutting, down to 24.
- **Compressor meter:** above its knobs, a needle over a scale in dB, after Logic's: it rests on the right at 0 and swings left as the compressor cuts more, to 30 dB, with the first few dB taking the most room, and the value reads out beside its label. Its knobs sit in two rows of three under it: Threshold, Ratio and Knee, then Attack, Release and Makeup. Both effects' meters go back to rest when the song stops, and show nothing while the effect is bypassed.
- **Graphic EQ:** six peaking bands on the same display as the Equalizer, after the Logic Channel EQ. Drag a numbered point sideways for frequency (20 Hz to 20 kHz) and up or down for gain (±12 dB), with Shift for fine control, double-click to reset it, or move it with the arrow keys. Each band's frequency and gain read out under the graph above its Q knob. All six bands are peaks, because Web Audio's shelving filters ignore Q.
- **Freeverb and JC Reverb:** Tone's two algorithmic reverbs, beside the convolution Reverb. Room Size runs from about 0.6 s of decay to 11 s on Freeverb and 0.5 s to 9 s on JC Reverb, mapped onto the useful part of Tone's range (at Tone's 1 neither would ever fade), and they start at about 1.3 s and 1.1 s. Their wet level is set to match Reverb's at the same decay. Freeverb's Damping (500 Hz to 20 kHz, 6 kHz at first) is a low-pass ahead of the reverb that sweeps without clicks; Tone's own `dampening` is set where it passes sound untouched. Both run on Tone's comb-filter worklets, eight in Freeverb and four in JC Reverb, so each costs more than an EQ; one on a bus serves many tracks.
- **Phaser:** Tone's Phaser: two LFO-swept chains of allpass filters, 180° apart for stereo, mixed with the dry. Mix is linear, so it is deepest at 50% (the default), gone at 0% and 100%, and never louder than the dry outside its notches. Rate, Octaves (the sweep's range above Base Freq), Base Freq and Q follow Tone's defaults; Stages (1 to 12, 10 at first) sets how many notches it has. Tone builds a phaser's filters once, so changing Stages builds a new one and crossfades to it over 20 ms.
- **Clearing the cache:** File → Clear Audio Cache…, last in the menu, asks first in a dialog that shows how much browser storage the site uses and warns that the open project closes, naming it when it has unsaved changes. Clear Cache has focus, so Enter confirms and Escape cancels. It then closes the song (it plays from the cache), deletes the whole audio cache from the origin private file system (`clearAudioCache`), forgets the remembered project (`forgetProject`) and reloads the page, so the app starts over on the start dialog with no recent project. Project folders and archives on disk aren't touched; their audio is decoded again the next time they open. If clearing fails, the start dialog shows with a notice.
- **Bouncing:** File → Bounce… or Cmd+B opens a dialog: range (whole song or the loop), WAV (16-bit, 24-bit or 32-bit float) or MP3 (128 to 320 kbps), sample rate (44.1, 48 or 96 kHz; MP3 stops at 48), effect tails (up to 20 s, trailing silence trimmed) and normalising to −1 dB. It shows the file name, length and estimated size, and keeps its settings until reload. It renders the mix as heard, faster than real time, without stopping playback, and always asks where to save. Regions are cut at a loop's edges, and peaks over 0 dBFS clip except in 32-bit float.
- **Startup:** nothing opens by itself. The app opens on the start dialog, over an empty song, with up to three options, each a large row:
    - **Open "X"**, only when a project is remembered and still where it was. Browsers don't expose file paths, so opening or saving a project stores its folder's handle, or an opened archive's file handle, in IndexedDB (`projectMemory.ts`). At startup `isProjectStillThere` looks for the folder's `project.json` or the file: one that was moved or deleted isn't offered. After a reload the browser usually won't let the page read the project until the user allows it again, and then it can't be checked, so it is offered, and the click finds out: it is what lets the browser show its permission prompt, and a project that is refused, gone or unreadable leaves the dialog open with a notice in it, without that option;
    - **Open Existing Project…** opens the folder picker (the archive picker in browsers without folder access), as File → Open does. Cancelling it, or a project that can't be read, leaves the dialog open;
    - **Create New Project** goes on to the New Project dialog, whose Back returns here.
    - The dialog can't be dismissed: no Cancel or close button, Escape and clicks outside do nothing, and shortcuts wait. It hides while a project it was asked for opens, so only the Opening dialog shows, and comes back, with the reason in it, if that project can't be opened.
    - File → New no longer forgets the remembered project, so it is still offered after a reload. Only a downloaded save or an opened project without a handle stores "new", which offers nothing.
    - Neither check before the dialog may hang the app: if recalling the last project takes over 3 s (`STARTUP_CHECK_TIMEOUT`) none is offered, and if checking it does, it is offered. The app ships no demo project.
- **While starting** the song is just the master, and so it is behind the start dialog and the New Project dialog. Only if even the empty song can't start does the status show an error. Unsaved changes are still lost on reload.
- **Unsaved changes:** File → New and Open ask first in a dialog styled like the others: Save (focused, so Enter saves), Cancel (Escape) and Don't Save on the left, as on macOS. Save carries on once the project is written; cancelling its name or picker keeps the question open. Open asks after picking, since the picker must open straight from the click. Never use `window.confirm` or `alert`.
- **New** (File → New, no shortcut, as browsers keep Cmd+N) starts "Untitled" at 120 BPM with no loop, no folder and no unsaved changes, and asks for its tracks in the New Project dialog. So does Create New Project in the start dialog (see Startup).
- **New Project dialog:** two options side by side, Audio Track and Instrument Track, each with a count under it, 1 at first and from 0 to 32, typed or stepped with its − and + or the Up and Down keys; an option at 0 dims. Create has focus, so Enter creates, and the project then holds that many audio tracks ("Track 1", "Track 2"…), then that many instrument tracks playing the first instrument, then the master, with the first track selected. The dialog can't be dismissed: it has no Cancel or close button, Escape and clicks outside do nothing, and shortcuts wait, as there is no project to go back to. Only when it came from the start dialog does it have a Back button, which returns there. The counts start at 1 and 1 each time.
- **Opening** starts at bar 1 with the tracks scrolled to the top left (`songKey`, which changes whenever another song replaces the open one, New included), and doesn't restore the playhead, selection or open effect windows. One that takes longer than 300 ms (`PROGRESS_DIALOG_DELAY`), including from the start dialog, shows the Opening dialog with no buttons, laid out like Saving: "Opening project" over the project's name, then "Reading the project" with a bar that keeps moving, and "Loading audio files" with the count loaded ("2 of 5") and a bar that fills; Escape and clicks outside don't close it, and shortcuts wait. It is the only dialog on screen while a project opens. A folder or file that can't be read, or whose `project.json` names missing audio, leaves the current song untouched.

## Tone.js and Web Audio traps

Each of these caused or would cause a real bug here.

- `Tone.Channel` defaults to `channelCount: 1`, which collapses stereo to mono. Always pass `channelCount: 2`.
- `Tone.Channel`'s `mute` stores its state in the volume param, so moving a fader would unmute it. Mute by ramping the volume to `-Infinity`.
- Tone silences every `Channel` that isn't soloed, which would mute the bus a soloed track plays through. Never set `Channel.solo`; `getSoloedOutIds` decides what soloing silences.
- Rewiring a channel to another bus disconnects everything it feeds, as the old bus may be disposed already, so `syncOutput` connects its meter again.
- `rampTo` is exponential for decibels, which is invalid for negative values. Use `smoothTo` for effect params.
- `linearRampTo` first swaps a current value of exactly 0 for 1e-7, which throws a RangeError on a param whose maximum is 0, such as a compressor threshold turned all the way up. `smoothTo` holds the current value itself and then ramps, so never call `linearRampTo` directly.
- Transport position runs ahead of the audio by `lookAhead`, so the engine sets it to 0. As a result Transport events fire slightly late, so don't use `Transport.loop` or `sync()` for audio.
- Chrome rounds an `AudioBufferSourceNode`'s start offset to a whole frame of its buffer, but places a start time between frames exactly. `RegionRun` gives every block a whole-frame offset and moves its start time by the rest, or a run's first block would be out of step with the next.
- A resampled block (a bounce at another rate) starts one output frame early and ends one short, so each overlap has `FADE_GUARD` frames where only one block sounds.
- A new `GainNode` is 1 until its first automation event, so set `gain.value = 0` before fading in from silence, or a block starting a hair early lets one full-level sample through.
- The engine calls `processor.output.disconnect()` when rewiring a chain. Taps such as analysers must hang off an earlier node, or they get cut.
- `Tone.Analyser` and `Tone.Meter` with one channel read only the left channel. Sum through `Tone.Mono` or use two channels.
- `Tone.Meter`'s smoothing depends on how often it is read, so meters use time-based decay in `getTrackLevel`.
- `Tone.Filter` drives its filters' frequency, Q and gain from `Signal`s, and a filter whose settings come from another node has its coefficients worked out for every sample. That made each EQ band about ten times as costly, enough for a 69-track mix to overload the audio thread. Effects use `Tone.BiquadFilter`, whose settings are plain `Param`s and sound identical. Keep `Tone.Filter` only where something modulates the filter, as an instrument's filter envelope does.
- `Tone.PitchShift` shifts down one semitone too far. `toTonePitch` compensates.
- A `DynamicsCompressorNode`'s `reduction` leaves out its automatic makeup gain, so it is the real cut. Chrome stops running a compressor that is fed silence, and `reduction` then stays at its last value instead of going back to 0. `createReductionReader` lets go by itself once nothing comes out.
- Web Audio compressors add automatic makeup gain, worked out from what a full-scale sound would come out at, and `Tone.Limiter` has a 30 dB knee. `LimiterEffect` uses a hard-knee `Compressor` with its threshold fixed at 0 dB, where that makeup gain is none, so sound under full scale passes exactly as it came.
- A compressor's ratio stops at 20:1, so a twentieth of what's over the threshold still gets through, and a fast peak a little more. `LimiterEffect` follows it with a `WaveShaper` whose curve is the straight line from -1 to 1, which passes everything up to full scale untouched and flattens the rest. Leave it at no oversampling, whose filter would ring past the ceiling.
- `Tone.Reverb` rebuilds when `decay` or `preDelay` changes, so `ReverbEffect` waits for the knob to settle.
- Tone's worklet nodes (`FeedbackCombFilter`, so `Freeverb` and `JCReverb`, and `BitCrusher`) load their module in the background and pass nothing until it has loaded, also in a bounce's offline context. `whenWorkletsReady` resolves once they exist.
- `Tone.Freeverb`'s `dampening` is a one-pole IIR filter that boosts the treble above the sample rate over 2π, blows up at twice that, and swaps in a new filter with a click on every change. At exactly the sample rate over 2π it passes sound untouched, which is where `FreeverbEffect` leaves it.
- Tone's `Freeverb` and `JCReverb` take a room size of 1 as a comb feedback of about 1, so the tail never fades and builds up on held notes. Map the knob onto a range below it.
- A Web Audio lowpass or highpass filter takes its Q in dB, not as a ratio, so a Butterworth response is −3.01, not 0.707.
- LFO setters such as `spread`, and curve setters such as `distortion`, have side effects. Only set them when the value changed.
- `Tone.Chorus` and `Tone.Tremolo` need `.start()`.
- Tone nodes are created in the global context, and effects don't take one. `renderSong` switches the global context to the offline one only while it builds the graph synchronously, so live playback never creates nodes in it. Never `await` while it is switched.

## Verifying changes

Measure the audio rather than trusting the UI: drive the real app in a browser and feed it known test tones.

- Log `AudioBufferSourceNode.prototype.start` to check what gets scheduled, when and at which offset. Each region plays as blocks of `BLOCK_FRAMES` plus the overlap.
- To check streaming for seams, play a pure sine and record a track's output (a `ScriptProcessorNode` tapped where its channel connects to its meter's `ChannelSplitterNode`, with the master fader at its bottom so nothing reaches the speakers). For a sine, `x[n+1] - 2x[n] + x[n-1] + (2 - 2cos ω)x[n]` is about 1e-7 everywhere a seam is clean. Compare bounces with a 32-bit float bounce from before a change: the same project should match to within about 1e-7.
- `audioContext.playbackStats.underrunEvents` counts audio dropouts, and audio time running slower than wall time means the audio thread can't keep up. The first minute after a large project's first open, while the cache is written to disk, can glitch where later playback doesn't. For notes, log `OscillatorNode.prototype.start`: each voice starts its oscillators at the note's exact time (two per note for FM instruments).
- Read levels from the meters: each `[data-slot=level-meter-fill]` exposes its level through its `clip-path`.
- Pure tones through an Equalizer show exact frequencies on its spectrum.

When testing from an automated browser pane:

- A hidden pane pauses `requestAnimationFrame`, which freezes the playhead, meters and spectrum. Override it with a timer for the test.
- Closed menus can linger because their exit animation never runs. Select from `[role=menu][data-open]`.
- A synthetic `click` has `detail` 0, which a track's name takes for Enter on the focused name and turns into its input. Press the row itself, or pass `detail: 1`.
- A hidden pane never focuses anything, so `focus()` and `blur()` do nothing and a field never commits. Set its value with the native setter, dispatch `input`, then `focusout`, which is what React's `onBlur` hears.
- Automated drags may not pass modifier keys. Override `altKey` and `shiftKey` on `MouseEvent.prototype` to simulate them.
- Analysers attached from outside the app stop receiving audio once the graph goes idle. Attach a new one for each playback.
- Open effect windows sit above the timeline and can intercept clicks aimed at regions.
- The console keeps old hot-reload errors, so collect errors with your own listener after reloading.
- Every load starts on the start dialog. Click its Create New Project row, then the New Project dialog's Create (`[data-slot=dialog-content][data-open] button[type=submit]`), before driving the app. A project saved into the origin private file system is offered as recent after a reload and opens without a permission prompt.
- `usePlayheadFollow` only moves a view when the playhead or the transport changes, never when the view appears, or it would undo the piano roll's scroll to the selected region.
- `next.config.ts` turns off `experimental.reactDebugChannel`: with it, a fresh tab whose first hot-reload connection drops while opening never hydrates and stays on "Loading audio…" with dead buttons. Closing that connection before it opens reproduces it.
- Native file pickers can't be driven. Stub `window.showDirectoryPicker` to return a folder in the origin private file system (`navigator.storage.getDirectory()`), which has the same handle API, and list it to check what a save wrote. Stub `window.showSaveFilePicker` and `window.showOpenFilePicker` the same way for archives, or set all three to `undefined` to test the download fallback.

## Visual identity

Nocturne is dark only: `app/layout.tsx` puts `.dark` on the root and there is no light theme or theme switch. All tokens live in `app/globals.css`.

- **Monochrome:** every structural colour is a neutral grey with no hue at all, and "active" is brighter ink on a lighter surface, never a brand colour. Colour is kept for what has to be read at a glance: transport and track states, meters, and the tracks themselves. Those colours are the syntax colours of Cursor's dark theme (`#87c3ff` blue, `#a8cc7c` green, `#ebc88d` yellow, `#efb080` orange, `#83d6c5` teal, `#e394dc` pink, `#aaa0fa` purple). Don't add a colour for anything that is only "selected" or "on".
- **Surfaces**, from deepest to most raised: `display` (time display, EQ graph, trays), `background` (timeline canvas), `surface` (control bar, sidebar, mixer, effects panel), `card` (effect devices), `popover` (menus, dialogs, effect windows), then `muted` and `accent` for controls. Hover and selection are white at low opacity over whatever is underneath (`white/3` to `white/13`). Anything sticky over the timeline must use an opaque surface.
- **`primary`** is the same light ink as `foreground`, with dark text on it. Only a dialog's main button (`Button`'s default variant) and a checked `Switch` use it. Everything else that used to be violet uses `foreground` or white at an opacity.
- **The system's looks** are utilities in `globals.css`. Each sets its own `box-shadow`, so don't pair one with a `shadow-*` or `ring-*` class, and `cn` can't merge them with a `bg-*` or `text-*` class, so put them behind a variant (`aria-pressed:lit`) or on an element with no other background:
    - `well`: a recess that holds controls or a readout (`Tray`, `SegmentedControl`, the display, dB readouts, the EQ graph).
    - `lit`: the active state, raised `accent` with bright text. A pressed toggle (`Button` variant `toggle`), the chosen segment and an open menu trigger all share it.
    - `floating`: menus, dialogs and editor windows, on `popover` with one hairline and one shadow.
    - `label-caps`: 10 px semibold capitals that name a section or readout. Add `text-[9px]` where space is tight.
    - `drop-line` and `marquee`: where a drag would land, and the selection rectangle.
- **Status colours** stay familiar from Logic: `play` (green), `mute` (blue), `solo` (yellow), `loop` (orange), `playhead` (near white) and `meter-low/mid/high`. The Play button and a playing library preview light in `play`. Destructive notices use `destructive`.
- **Selection** is a lift, not a colour: a selected track's row and lane get `white/6` and `white/3`, its colour stripe widens, and its mixer strip gets `white/5` and a name plate in the solid track colour (tinted otherwise). Selected regions and notes are outlined in white.
- **Lines** are one hairline, `border` (white at 8%), wherever one panel meets another, and `white/5` between rows. There are no double lines or inner highlights on panels. Depth is kept for things that really sit above or below: `well`, `lit`, `floating`, fader caps and lit Mute and Solo keys.
- **Controls:** knob and pan arcs, slider ranges and the EQ curve are light ink on a dark track. Fader caps are brushed light grey with a dark notch. Level meters are cut into LED segments by a mask, which leaves the `clip-path` that carries the level alone. Effect slots are neutral chips, dimmed to an outline when bypassed, and an effect's power button is bright when on and faint when bypassed.
- **Type:** Geist (`font-sans`) for all UI at 13 px base, 11–12 px for secondary text, mostly `font-medium`. Geist Mono (`font-mono`, tabular, slashed zero) for every number: the display, dB, pan, values, shortcuts.
- **Track colours** come from `TRACK_COLORS` in `lib/constants.ts`, each with a name for the Track Color menu, in order around the colour wheel: Red, Orange, Yellow, Green, Teal, Blue, Purple, Pink. Every new track starts Blue (`NEW_TRACK_COLOR`), whether added, imported or in a new project; Duplicate Track keeps the original's colour. Regions use the track colour as a solid name bar with dark text over a 20% tint, with the waveform in the full colour. A muted track's regions dim and desaturate. Projects saved with the palette before the redesign open in today's colour of the nearest name (`FORMER_TRACK_COLORS` in `project.ts`).
- **Trays and segments:** related controls sit in a recessed `Tray` (`components/Tray.tsx`), and everything in one is a `Button` of the `toggle` variant, 28 px tall: icon buttons (`icon-sm`), the transport (the same, 36 px wide) and menu triggers such as File (`size="sm"`, through the trigger's `render` prop). So every tray is 34 px tall, hover is the same everywhere, and a pressed toggle and an open menu look identical (`lit`). A tray's padding is 3 px, the 2 px gap between its buttons plus the well's 1 px edge, so the space around the buttons equals the space between them. `SegmentedControl` follows the same measures. Buttons have no border, so a lit background fills its whole box. The project name, the status and the display are readouts in the same `well`, the first two at the trays' height. Each of the display's values sits in a row as tall as its text (`DisplayCell`), so a field, which is taller than a number, doesn't push its label below the others'.
- **No focus rings:** decided with the user. Controls show nothing extra when focused, and `globals.css` removes the browser outline. Menus keep their highlighted item, and the tempo field keeps its highlight while typing. Don't add `focus-visible:ring-*` back.
- **Radii** are the theme's steps: `rounded-xs` (2 px) for notes, loops and fader caps, `rounded-sm` (3 px) for keys, chips and slots, `rounded-md` (5 px) for buttons, menu items and inputs, 4 px for regions, `rounded-lg` (7 px) for trays, devices, menus and windows, `rounded-xl` (10 px) for dialogs.

## Conventions

- Prettier: 4 spaces, double quotes, Tailwind classes sorted automatically.
- Add UI primitives with `npx shadcn add <name>` (answer no when it offers to overwrite `button.tsx`, which carries Nocturne's variants), and style with the tokens in [Visual identity](#visual-identity) rather than raw colours.
- Plain `useDaw` consumers don't need `"use client"`; `AppScreen.tsx` and `useDaw.tsx` already mark the client boundary.
- Comments explain why, not what.
- Declare components at module level, never inside another component. One declared during render is a new type on every render, so React remounts it: inputs lose focus and pointer captures drop. Lint (`react-hooks/static-components`) catches this.

## Not built yet

MIDI regions following the tempo, editing velocity per note in a lane, MIDI import and export, MIDI keyboards (Web MIDI), velocity from the computer keyboard, recording, dragging sounds from the library onto the timeline, searching the library, autosave (unsaved work is lost on reload), undo, stretching audio to follow the tempo automatically, count-in, tempo automation, vertical zoom (track height), automation, resizing a loop by its edges, tempo-synced delay, and sends (a track feeding a bus alongside its output, as for a shared reverb).
