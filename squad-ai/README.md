# Squad AI Whitebox Prototype

Standalone top-down 2D twin-stick shooter prototype focused on **fireteam coordinated bounding advance** and **active cover-seeking**. Isolated from the main WebGL FPS prototype in the repository root (`index.html`, `main.js`, etc.).

## Run Locally

Serve the repository root with any static HTTP server (or open `squad-ai/index.html` directly in a browser):

```text
squad-ai/index.html
```

Controls: `WASD` / Arrow keys move, mouse aims & fires, `AI Debug` toggles overlays, `Pause` pauses simulation, `Tune` opens live sliders (`Peek Delay`, `Peek Hold`, `Fire Cadence`, `Bound Time`), `Reset` restarts the match.

## Architecture & Systems (`index.html`)

All logic lives in a streamlined self-contained script inside `index.html`:

- **Squad Composition (5 soldiers, 2 fireteams)**
  - **Team A:** `CPT` (radio relay capable, bounds with Alpha), `SCT` (longer vision, fast), `RFL-1`
  - **Team B:** `RFL-2`, `HVY` (high HP, high-capacity suppressive fire)
- **Non-Telepathic Perception & Comms**
  - Per-agent `belief` (`SEEN` | `HEARD` | `SHOUT` | `RADIO`) with confidence & timestamp, `140°` FOV (`520px+` range).
  - Physical expanding waves (`signals`) for `GUNSHOT`, local `SHOUT`, and `CPT` `RADIO` relay (wall-attenuated for audio/voice; losing `CPT` disables long-range radio relay).
  - Shared `squadCombat` persistence keeps the squad in contact until 18s of total silence, then clears all soldiers back to `PATROL`.
- **Grid A\* Navigation, Cover Commitment & Corner Prediction**
  - `20px` nav grid (`40×19`) with obstacle clearance padding and corner-cut prevention (`findPath`).
  - `coverNodes` and `angleNodes` are tagged with their parent obstacle `obsId`.
  - **Cover Commitment (`committedCover`)**: once a soldier establishes a valid cover position behind obstacle `C`, they stay committed to `C` (peeking only from `angleNodes` on that same `obsId`) unless flanked/exposed or advancing to a new obstacle that yields meaningful front-line gain (`>= 65px` closer).
  - **Reverse Player-Peek Prediction (`predictPlayerPeekPoint`)**: when the player is hidden behind cover, the AI reuses the same obstacle/`angleNodes` geometry around `belief` to predict which cover corner the player can peek out from, and only suppresses that visible corner (shown as a dashed amber marker in `AI Debug`).
  - Hard muzzle-to-target LOS check in `tryFireSoldier` prevents firing into walls.
- **Fireteam Depth, Visual Elimination & Uncontested Overwatch**
  - **2-Layer Squad Depth (`FRONT` / `REAR`)**: defined by obstacle cover layers (`countCoverLayersBetween`). The front team bounds to **Layer-1 cover** (one wall away from the player), while the rear team holds **Layer-2+ cover** (an extra cover buffer behind the front line), covering the front team and snapping onto player flanks immediately (`FLANK! COVERING FRONT!`).
  - **Visual Elimination & CQB Slicing the Pie (`pieStep`)**: when contact is unseen, cover spots inside any soldier's unobstructed FOV are visually eliminated (`spotClearedAt`, green `×` vs amber `◇` in `AI Debug`). When separated by a single cover obstacle (`layers === 1`), the soldier pulls back to a large standoff radius (`~76px`, corridor-clamped) and arcs around the exact wall corner vertex `P` in `~12.6°` slices (`pieStep 0→5`), pausing briefly after each step to confirm while keeping the muzzle locked on the newly exposed edge past `P` (drawn as a dashed blue arc in `AI Debug`).
  - **Uncontested Angle-Holding**: if a soldier holds a firing angle and is **not** receiving return fire (`underReturnFire === false`), they hold the position steadily without pointlessly ducking back into cover; taking return fire or near-misses activates the stamina-gated `COVER ↔ PEEK` rhythm.
  - **2×2 Cover-Advantage Matrix**: on direct visual contact (`canSee`), compares cover presence (`44px`):
    - Bot in cover + Player exposed (`ADVANTAGE`): holds angle firmly and returns accurate fire.
    - Bot exposed + Player in cover (`DISADVANTAGE`): immediately retreats to occluded cover (`COVER`).
    - Both in cover (`EVEN`): holds angle and trades from cover.
    - Both exposed (`OPEN_DUEL`): hip-fires (`0.22` spread) while retreating back to cover.
  - **Hard Ally Collision, Ally-Aware A\*, Friendly-Fire Discipline & Split Lanes**:
    - Pairwise soldier collision (`resolveSoldierCollisions`) prevents teammates from stacking; `findPath` penalizes cells occupied by allies (`+4.5`) and avoids direct shortcuts through teammates.
    - `hasAllyInLineOfFire` blocks both direct and suppressive shots when a teammate is inside the line of fire (`ally.r + 9`).
    - Team A (`-1`) and Team B (`+1`) prefer opposite lateral lanes relative to the squad-to-threat axis and avoid cover nodes inside an overwatching teammate's firing corridor, creating staggered crossfire angles.
  - **Stamina Pacing (`0–100`)**: drains on sprinting, contested peeking, and firing; recovers while resting behind cover. Gates new bounds (`stamina >= 38`) and contested peeks (`stamina >= 28`).
  - **4 States:**
    - `PATROL`: follows waypoints with natural scan sweep.
    - `ADVANCE`: active fireteam bounds via A\* to a new forward cover obstacle (`>= 65px` closer) when rested, or holds its established forward cover if already at the front line.
    - `OVERWATCH`: holds `committedCover` and alternates `COVER ↔ PEEK` on the same obstacle; shoots directly when `canSee`, and **only** suppresses the predicted player peek corner when a teammate actively needs cover (`ADVANCE` or `COVER`) and `mag >= 3`.
    - `COVER`: triggered while reloading or heavily suppressed (`suppression >= 0.85`, clears below `0.45`); tucks into `committedCover` (or nearest valid cover) and rejoins `ADVANCE` / `OVERWATCH` once recovered.
