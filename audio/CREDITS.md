# Audio Credits & License

All audio assets in this directory are derived from **CC0 1.0 Universal (Public Domain)** recordings, edited and mastered via Python DSP (multi-mic layering, transient slicing, biquad EQ, Battlefield HDR-style dynamic compression & soft-clip saturation, exponential tail shaping, and peak normalization).

## Source Materials (CC0)

1. **The Free Firearm Sound Library** — Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney (CC0 1.0)
   - URL: https://opengameart.org/content/the-free-firearm-sound-library (GitHub mirror: https://github.com/buddingmonkey/FreeFirearmsSFXLibrary)
   - AR-15 / M4 (5.56×45mm) multi-mic & mechanical tracks used:
     - `Master Tracks/AR-15/D_27.wav` (192 kHz, behind shooter 1st-person perspective)
     - `Master Tracks/AR-15/D_28.wav` (192 kHz, right of shooter / ejection port)
     - `Prepared SFX/AR-15/D_32P.wav` (96 kHz, near-front muzzle blast)
     - `Prepared SFX/AR-15/D_24P.wav` (96 kHz, mid-front punch & early reflections)
     - `Master Tracks/AR-15/D_25.wav` (192 kHz, far-distance reverberant tail)
     - `Master Tracks/AR-15/D_13.wav`, `D_12.wav`, `D_7.wav`, `D_16.wav` (192 kHz, authentic AR-15/M4 bolt drop, bolt cycling & hammer mechanics)
2. **Gunshots** — OpenGameArt.org (CC0 1.0)
   - URL: https://opengameart.org/content/gunshots
   - Files used: `22 Magnum.wav` (96 kHz high-frequency surface chip transient for concrete/metal bullet impacts)
3. **Metal Impact Sounds** — OpenGameArt.org (CC0 1.0)
   - URL: https://opengameart.org/content/metal-impact-sounds
   - Files used: `clink1_0.wav`, `clink2.wav`, `clink3.wav`, `bing1.wav`, `thud2.wav` (steel target plate impacts, concrete thud base, and modern tactical hitmarker / headshot dink layers)

## Generated Assets (17 WAV files, ~426 KB total)

- `ar_je_shot_01..03.wav`: Battlefield-style M4 / AR-15 near-field 5.56mm shots + real BCG bolt mechanics (3 takes, 44.1 kHz mono 16-bit, 0.36s)
- `ar_je_tail_01..02.wav`: Battlefield-style authentic far-mic 5.56mm reverberant tail + slapback reflections (2 takes, 32 kHz mono 16-bit, 1.35s)
- `impact_concrete_01..03.wav`: Floor & wall concrete/plaster bullet impacts (3 variations, 32 kHz mono 16-bit)
- `impact_metal_01..03.wav`: Target torso steel plate impacts (3 variations, 32 kHz mono 16-bit)
- `impact_head_plate_01..02.wav`: Target head steel plate impacts (2 variations, 32 kHz mono 16-bit)
- `hitmarker_body_01..02.wav`: Modern tactical body hitmarker tick (2 variations, 44.1 kHz mono 16-bit)
- `hitmarker_head_01..02.wav`: Modern tactical headshot metallic dink + crunch (2 variations, 44.1 kHz mono 16-bit)
