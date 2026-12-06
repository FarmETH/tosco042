# Fitness Clean: usage note

Files: `FitnessClean_33.cube` (video, CapCut desktop and any editor that reads .cube) and `FitnessClean.xmp` (Lightroom and Camera Raw). The mobile `.dng` is made from the .xmp in Lightroom (steps below).

## The one rule: correct first, then apply

The LUT is a look, not a fix. It was built on a neutral Rec.709 base, so it gives the same result across cameras and phones only when each clip or photo is balanced first:

1. **Exposure:** skin sits in the upper mids, nothing important is clipped to pure white or black.
2. **White balance:** something white or grey in the shot (towel, wall, shirt) reads neutral, not blue or orange.
3. **Then** apply the look. Never apply it to log footage directly: convert log to Rec.709 first (camera LUT or colour space transform), then correct, then Fitness Clean.

Put the look last in the chain. Do not stack it with other filters or presets.

## CapCut (desktop, Mac or Windows)

1. Import and place your clip, select it.
2. Do the correction: Adjustment, Basic (exposure, temperature, tint).
3. Adjustment, **LUT**, **Import**, choose `FitnessClean_33.cube`.
4. Set **Intensity** (table below).
5. Many clips: add an adjustment layer above the whole edit and put the LUT there, so one change updates everything. Keep per-clip corrections on the clips themselves.

CapCut mobile: current guides say the phone app cannot import custom .cube files. Grade video on desktop. If the team edits only on phones, a matched slider recipe for the Adjust panel can be written as a fallback.

## Lightroom

**Desktop (Classic or Lightroom):** Develop or Edit, Presets panel, the + or three-dot menu, **Import Presets**, choose `FitnessClean.xmp`. It appears as *Fitness Clean*.

**Mobile, direct:** open a photo, Presets, Yours, three-dot menu, **Import Presets**, choose the .xmp (recent app versions).

**Mobile, DNG route** (older apps, or to share with the team):
1. In Lightroom, apply Fitness Clean to any photo.
2. Share, **Export as**: File Type **DNG**, Settings **Preset**. Save as `FitnessClean.dng`.
3. On the phone, add the DNG to Lightroom, open it, three-dot menu, **Create Preset**.

Then on every photo: correct exposure and white balance, click Fitness Clean, set **Amount**.

The preset never touches exposure, white balance, profile or lens settings, so it will not undo your correction.

## Intensity guide

| Strength | When |
|---|---|
| 100% | Default. Balanced daylight, studio, phone footage. |
| 75 to 85% | Already contrasty gym light, hard sun, very saturated kit. |
| 50 to 60% | Several cameras cut together, or log converted to Rec.709. |

If skin starts looking orange, the clip is too warm before the LUT: fix white balance, do not lower the look.

## Technical

- 33-point 3D LUT, `LUT_3D_SIZE 33`, domain 0 to 1, red changes fastest. Input and output: Rec.709 display-referred (gamma-encoded), which is what CapCut and phone footage use.
- Black lands on 3/255 and white on 252/255, so nothing clips. Validation numbers in `validation.json`.
- The .xmp tone curve uses the exact LUT curve points. Its colour moves are a hand match in Lightroom's sliders, so photo and video are close, not pixel-identical.
- Regenerate everything: `python3 tools/build_lut.py && python3 tools/build_xmp.py` (needs numpy).
