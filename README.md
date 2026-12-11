# TankCity

[![Live Demo](https://img.shields.io/badge/Play_Online-GitHub_Pages-f43f5e?style=for-the-badge&logo=github)](https://houssemdub.github.io/TankCity/)
![Platform](https://img.shields.io/badge/Platform-NES_NROM--128_(Mapper_0)-38bdf8?style=for-the-badge)
![Architecture](https://img.shields.io/badge/6502-Static_Recompiler-fbbf24?style=for-the-badge)
![ROMless](https://img.shields.io/badge/Build-100%25_ROMless-34d399?style=for-the-badge)
![Leaderboard](https://img.shields.io/badge/Leaderboard-Supabase_RLS-3ecf8e?style=for-the-badge&logo=supabase)

A **ROMless static 6502 recompiler & native HTML5 web port** for *Battle City* (NES NROM-128 / Mapper 0), featuring a hardware-accurate 2C02 PPU with 8 KB CHR-ROM, 2A03 APU synthesizer, and AZERTY/QWERTY/Gamepad support.

**Live Site:** https://houssemdub.github.io/TankCity/

> **Note:** This repository contains **zero copyrighted ROM data**. Supply your own legally owned `.nes` ROM in the browser to play.

## Features

- **In-Browser 6502 Block Lifter (NROM-128 / Mapper 0):** Lifts 16 KB PRG-ROM (mirrored across `$8000-$BFFF` and `$C000-$FFFF`) into flat basic blocks with authentic 6502 stack (`$0100-$01FF`), flags, NMI preemption, and on-demand lifting for indirect jumps & jump tables.
- **2C02 PPU (CHR-ROM):** Pre-decoded 8 KB CHR-ROM tile atlas, Loopy scrolling (`$2000/$2005/$2006`), Horizontal mirroring, Sprite-0 hit, OAM DMA (`$4014`), and 8x8 sprites.
- **2A03 APU:** Web Audio API (`AudioWorkletNode` with `ScriptProcessorNode` fallback), 240 Hz frame counter, envelopes, length counters, sweeps, and DC blocker.
- **Arcade Cabinet UI:** CRT scanline + vignette toggle, Quick Save (`F5`) / Quick Load (`F8`), Pause (`P`), mute/volume slider, local Top 10 scoreboard, and Battle City cheats (God Mode Helmet Shield, Infinite Lives, Freeze Enemies, 30 Lives Boost).

## Controls

| Action | AZERTY (Default) | QWERTY |
|---|---|---|
| Drive (Up / Left / Down / Right) | `Z` `Q` `S` `D` or Arrow Keys | `W` `A` `S` `D` or Arrow Keys |
| Fire (B / A) | `J` / `C` / `K` / `X` / `Space` | `J` / `Z` / `K` / `X` / `Space` |
| Start / Select | `Enter` / `Shift` | `Enter` / `Shift` |
| Pause / Save / Load | `P` / `F5` / `F8` | `P` / `F5` / `F8` |

Gamepad API (D-Pad / Analog Stick + A / B / Start) is also supported.

## Local Build (Optional Standalone)

```powershell
# 1. Recompile your local .nes ROM into TankCity/src/cpu/recompiled.js
python .\TankCity\tools\recompile.py ".\BattleCity (Japan)\BattleCity (Japan).nes" .\TankCity

# 2. Bundle standalone offline HTML (TankCity/dist/TankCity.html)
node .\TankCity\tools\build.mjs

# 3. Bundle ROMless GitHub Pages HTML (docs/index.html)
node .\TankCity\tools\build_pages.mjs
```

See [DOCS.md](./DOCS.md) for architecture details.
