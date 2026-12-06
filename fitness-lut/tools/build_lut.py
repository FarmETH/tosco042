"""Fitness Clean: builds the 33-point .cube LUT, validates it, and writes lut-data.js for the demo page.

Run with any Python 3 that has numpy (no other packages needed):
    python3 tools/build_lut.py

The look works on display-referred Rec.709 / sRGB footage (what CapCut and phone video give you),
AFTER exposure and white balance are corrected. All maths is done in gamma-encoded Rec.709 Y'CbCr so the
tone curve changes brightness without twisting hue, and saturation can be steered per hue.
"""
import base64, json, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
N = 33
TITLE = "Fitness Clean v1"

# ---------------------------------------------------------------- the look (all knobs in one place)
# Tone curve on luma, in 0-255 like a Lightroom point curve. Soft toe (black 0 -> 3, nothing crushed),
# gentle S through the mids, soft shoulder (255 -> 252, nothing clipped).
CURVE = [(0, 3), (40, 34), (96, 92), (160, 168), (216, 226), (255, 252)]
SAT_BOOST = 0.12          # max chroma boost for muted colours (vibrance-style)
SAT_BOOST_MIN = 0.04      # boost left for already-saturated colours
SKIN_HUE = (14, 46)       # full protection inside this HSV hue band (degrees)
SKIN_EDGE = (2, 60)       # protection fades to zero at these hues
SKIN_PROTECT = 0.9        # 0.9 = skin hues get only 10% of the boost
HI_WARM = (-0.009, 0.0055) # (Cb, Cr) shift in highlights: slightly warm
SH_TINT = (-0.0015, 0.0010)  # (Cb, Cr) in deep shadows: neutral, a hair warm, never teal
SH_DESAT = 0.10           # calm chroma noise in the deepest shadows
KNEE = 0.75               # gamut knee: start of soft chroma compression near the RGB cube walls
SKIN_TINT_KEEP = 0.4      # skin hues get only 40% of the highlight/shadow tint


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def monotone_curve(points):
    """Fritsch-Carlson monotone cubic through the points (0-255 scale). Returns f(x) on 0-1."""
    xs = np.array([p[0] for p in points], float) / 255.0
    ys = np.array([p[1] for p in points], float) / 255.0
    d = np.diff(ys) / np.diff(xs)
    m = np.zeros_like(xs)
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs) - 1):
        m[i] = 0.0 if d[i - 1] * d[i] <= 0 else (d[i - 1] + d[i]) / 2
    for i in range(len(d)):
        if d[i] == 0:
            m[i] = m[i + 1] = 0
        else:
            a, b = m[i] / d[i], m[i + 1] / d[i]
            s = a * a + b * b
            if s > 9:
                t = 3 / np.sqrt(s)
                m[i], m[i + 1] = t * a * d[i], t * b * d[i]

    def f(x):
        x = np.clip(x, 0, 1)
        i = np.clip(np.searchsorted(xs, x, side="right") - 1, 0, len(xs) - 2)
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        h00 = 2 * t**3 - 3 * t**2 + 1; h10 = t**3 - 2 * t**2 + t
        h01 = -2 * t**3 + 3 * t**2;   h11 = t**3 - t**2
        return h00 * ys[i] + h10 * h * m[i] + h01 * ys[i + 1] + h11 * h * m[i + 1]
    return f


TONE = monotone_curve(CURVE)
KR, KB = 0.2126, 0.0722
KG = 1 - KR - KB


def to_ycc(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    y = KR * r + KG * g + KB * b
    return y, (b - y) / (2 * (1 - KB)), (r - y) / (2 * (1 - KR))


def from_ycc(y, cb, cr):
    r = y + 2 * (1 - KR) * cr
    b = y + 2 * (1 - KB) * cb
    g = (y - KR * r - KB * b) / KG
    return np.stack([r, g, b], -1)


def hsv_hue(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    c = mx - mn
    cs = np.where(c == 0, 1, c)
    h = np.where(mx == r, ((g - b) / cs) % 6, np.where(mx == g, (b - r) / cs + 2, (r - g) / cs + 4)) * 60
    return np.where(c == 0, 0, h)


def look(rgb):
    """The grade itself. rgb: (..., 3) array in 0-1, gamma-encoded Rec.709."""
    y, cb, cr = to_ycc(rgb)
    yo = TONE(y)
    # chroma: vibrance-style boost, skin hues protected
    c_in = np.hypot(cb, cr)
    vib = 1 - smoothstep(0.10, 0.40, c_in)
    boost = SAT_BOOST_MIN + (SAT_BOOST - SAT_BOOST_MIN) * vib
    h = hsv_hue(rgb)
    w_skin = smoothstep(SKIN_EDGE[0], SKIN_HUE[0], h) * (1 - smoothstep(SKIN_HUE[1], SKIN_EDGE[1], h))
    k = 1 + boost * (1 - SKIN_PROTECT * w_skin)
    # keep perceived saturation steady when the curve moves brightness
    k *= np.clip((yo + 0.05) / (y + 0.05), 0.85, 1.15) ** 0.35
    # calm the deepest shadows
    k *= 1 - SH_DESAT * (1 - smoothstep(0.03, 0.22, yo))
    cb, cr = cb * k, cr * k
    # tints: warm highlights (fading out right at white so white stays clean), neutral shadows
    w_hi = smoothstep(0.50, 0.92, yo) * (1 - 0.6 * smoothstep(0.93, 1.0, yo))
    w_sh = 1 - smoothstep(0.04, 0.30, yo)
    tint = 1 - (1 - SKIN_TINT_KEEP) * w_skin * smoothstep(0.0, 0.04, c_in)
    cb = cb + (HI_WARM[0] * w_hi + SH_TINT[0] * w_sh) * tint
    cr = cr + (HI_WARM[1] * w_hi + SH_TINT[1] * w_sh) * tint
    out = from_ycc(yo, cb, cr)
    # soft gamut knee: u = how far each colour reaches toward the RGB cube wall (1 = touching it).
    # Above KNEE, chroma is compressed smoothly so u never reaches 1: no channel is ever clipped,
    # and different inputs never collapse onto the same output.
    yb = yo[..., None]
    d = out - yb
    reach = np.where(d > 0, d / np.maximum(1 - yb, 1e-9), np.where(d < 0, -d / np.maximum(yb, 1e-9), 0))
    u = reach.max(-1, keepdims=True)
    span = 1 - KNEE
    u_soft = np.where(u > KNEE, KNEE + span * np.tanh((u - KNEE) / span), u)
    out = yb + d * np.where(u > 1e-9, u_soft / np.maximum(u, 1e-9), 1)
    # colours already touching the cube wall (u_in near 1: neon kit, bright saturated highlights) take the
    # same curve per channel instead. A per-channel curve can never leave the cube, so the corner of the
    # LUT stays smooth instead of being squashed by the knee. Both paths are in gamut, so the blend is too.
    yi = y[..., None]
    di = rgb - yi
    u_in = np.where(di > 0, di / np.maximum(1 - yi, 1e-9), np.where(di < 0, -di / np.maximum(yi, 1e-9), 0)).max(-1, keepdims=True)
    w_wall = smoothstep(0.55, 0.95, u_in)
    out = out * (1 - w_wall) + TONE(rgb) * w_wall
    return np.clip(out, 0, 1)  # numerical safety only; validation checks nothing actually hits 0 or 1


# ---------------------------------------------------------------- lattice and .cube
def lattice():
    v = np.linspace(0, 1, N)
    b, g, r = np.meshgrid(v, v, v, indexing="ij")  # b slowest, r fastest
    return np.stack([r, g, b], -1).reshape(-1, 3)


def write_cube(path, data):
    lines = [f'TITLE "{TITLE}"',
             "# Fitness Clean: clean contrast, warm highlights, neutral shadows, skin-protected saturation.",
             "# Input/output: Rec.709 display-referred (gamma-encoded). Apply AFTER exposure and white balance correction.",
             "# Generated by tools/build_lut.py (numpy). Rough draft sample by Tosco.",
             f"LUT_3D_SIZE {N}", "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"]
    lines += [f"{r:.6f} {g:.6f} {b:.6f}" for r, g, b in data]
    with open(path, "w", newline="\n") as f:
        f.write("\n".join(lines) + "\n")


def parse_cube(path):
    size, rows, kw = None, [], {}
    for ln in open(path):
        s = ln.strip()
        if not s or s.startswith("#"):
            continue
        head = s.split()[0]
        if head == "LUT_3D_SIZE":
            size = int(s.split()[1])
        elif head in ("TITLE", "DOMAIN_MIN", "DOMAIN_MAX", "LUT_1D_SIZE"):
            kw[head] = s
        else:
            rows.append([float(x) for x in s.split()])
    return size, np.array(rows), kw


def apply_lut(lut, rgb):
    """Independent trilinear interpolation (the same maths the WebGL shader does in hardware)."""
    cube = lut.reshape(N, N, N, 3)  # [b][g][r]
    p = np.clip(rgb, 0, 1) * (N - 1)
    i0 = np.minimum(np.floor(p).astype(int), N - 2)
    f = p - i0
    out = 0
    for dr in (0, 1):
        for dg in (0, 1):
            for db in (0, 1):
                w = ((f[..., 0] if dr else 1 - f[..., 0]) * (f[..., 1] if dg else 1 - f[..., 1]) *
                     (f[..., 2] if db else 1 - f[..., 2]))
                out = out + w[..., None] * cube[i0[..., 2] + db, i0[..., 1] + dg, i0[..., 0] + dr]
    return out


# ---------------------------------------------------------------- colour science for the checks
def srgb_to_lab(rgb):
    c = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 216 / 24389, np.cbrt(xyz), (24389 / 27 * xyz + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255


# Monk Skin Tone scale, 10 swatches (approximate hex values of the published MST orbs, skintone.google)
MST = ["#f6ede4", "#f3e7db", "#f7ead0", "#eadaba", "#d7bd96", "#a07e56", "#825c43", "#604134", "#3a312a", "#292420"]


def main():
    data = look(lattice())
    cube_path = os.path.join(ROOT, "FitnessClean_33.cube")
    write_cube(cube_path, data)

    # ---- format validation: read the file back as text, like an app would
    size, rows, kw = parse_cube(cube_path)
    ident = lattice()
    checks = {}
    checks["LUT_3D_SIZE"] = size
    checks["rows"] = int(len(rows))
    checks["rows_expected"] = N**3
    checks["three_values_per_row"] = bool(rows.shape[1] == 3)
    checks["min_value"] = float(rows.min())
    checks["max_value"] = float(rows.max())
    checks["values_in_0_1"] = bool(rows.min() >= 0 and rows.max() <= 1)
    checks["has_domain_lines"] = "DOMAIN_MIN" in kw and "DOMAIN_MAX" in kw
    # ordering: row i must be the look of (r,g,b) with r = i % N (red fastest), b = i // N^2
    checks["red_fastest_ordering_max_err"] = float(np.abs(rows - look(ident)).max())
    swapped = look(ident[:, ::-1])  # what a blue-fastest file would contain
    checks["blue_fastest_would_differ_by"] = float(np.abs(rows - swapped).max())
    checks["row1_is_r_step"] = bool(rows[1][0] > rows[0][0] and abs(rows[1][2] - rows[0][2]) < 0.01)

    # ---- no clipping: nothing lands exactly on 0 or 1, and the neutral axis is strictly increasing
    grey_in = np.linspace(0, 1, 1024)
    grey = apply_lut(rows, np.stack([grey_in] * 3, -1))
    gy = to_ycc(grey)[0]
    checks["outputs_at_exact_0"] = int((rows <= 0).sum())
    checks["outputs_at_exact_1"] = int((rows >= 1).sum())
    checks["neutral_axis_strictly_increasing"] = bool(np.all(np.diff(gy) > 0))
    checks["black_out_8bit"] = round(float(gy[0] * 255), 2)
    checks["white_out_8bit"] = round(float(gy[-1] * 255), 2)

    # ---- smoothness: second differences along each lattice axis (identity = 0), max step between neighbours
    cube = rows.reshape(N, N, N, 3)
    d2 = max(float(np.abs(np.diff(cube, 2, axis=a)).max()) for a in range(3))
    step = max(float(np.abs(np.diff(cube, 1, axis=a)).max()) for a in range(3))
    checks["max_second_difference"] = round(d2, 5)
    checks["max_neighbour_step"] = round(step, 5)
    checks["identity_neighbour_step"] = round(1 / (N - 1), 5)
    # identity-adjacent: blending with identity at strength s scales every change linearly; report deviation per s
    dev = np.abs(rows - ident)
    checks["max_deviation_from_identity"] = round(float(dev.max()), 4)
    checks["mean_deviation_from_identity"] = round(float(dev.mean()), 4)
    lab_i, lab_o = srgb_to_lab(ident), srgb_to_lab(rows)
    de = np.linalg.norm(lab_o - lab_i, axis=-1)
    checks["mean_dE76_full_strength"] = round(float(de.mean()), 2)
    checks["p95_dE76_full_strength"] = round(float(np.percentile(de, 95)), 2)
    # near-grey continuity: a grey and the same grey nudged by 1/255 in any direction must stay close
    rng = np.random.default_rng(7)
    g0 = np.repeat(rng.uniform(0.05, 0.95, (400, 1)), 3, 1)
    nud = g0 + rng.choice([-1, 1], (400, 3)) / 255
    checks["near_grey_max_jump_for_1_8bit_nudge"] = round(float(np.abs(apply_lut(rows, nud) - apply_lut(rows, g0)).max() * 255), 3)

    # ---- tint of the neutral axis (Lab a*, b*): shadows must not go teal (a*<0 and b*<0)
    steps = np.array([0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.97])
    gl = srgb_to_lab(apply_lut(rows, np.stack([steps] * 3, -1)))
    checks["grey_tint"] = [{"in": float(s), "L": round(float(l[0]), 1), "a": round(float(l[1]), 2), "b": round(float(l[2]), 2)} for s, l in zip(steps, gl)]
    sh = gl[steps <= 0.2]
    checks["shadows_teal_free"] = bool(np.all(sh[:, 1] >= -0.3) and np.all(sh[:, 2] >= -0.3))

    # ---- skin: Monk Skin Tone swatches, hue angle shift and chroma change in Lab
    skin = []
    for i, hx in enumerate(MST):
        src = hexrgb(hx)
        out = apply_lut(rows, src[None])[0]
        a, b = srgb_to_lab(src), srgb_to_lab(out)
        ha, hb = np.degrees(np.arctan2(a[2], a[1])), np.degrees(np.arctan2(b[2], b[1]))
        ca, cb_ = np.hypot(a[1], a[2]), np.hypot(b[1], b[2])
        skin.append({"mst": i + 1, "hex": hx, "out": "#" + "".join(f"{int(round(v * 255)):02x}" for v in out),
                     "hsv_hue": round(float(hsv_hue(src[None])[0]), 1),
                     "L_in": round(float(a[0]), 1), "L_out": round(float(b[0]), 1),
                     "hue_shift_deg": round(float(hb - ha), 2),
                     "C_in": round(float(ca), 2), "C_out": round(float(cb_), 2),
                     "chroma_change_pct": round(float((cb_ / ca - 1) * 100), 1) if ca > 1 else None})
    checks["skin"] = skin
    # compare: what the same boost would do to skin without protection (for the page)
    blue = hexrgb("#3d6fb6"); green = hexrgb("#4f9a4a")
    def chroma_pct(c):
        a, b = srgb_to_lab(c), srgb_to_lab(apply_lut(rows, c[None])[0])
        return round(float((np.hypot(b[1], b[2]) / np.hypot(a[1], a[2]) - 1) * 100), 1)
    checks["non_skin_chroma_change_pct"] = {"blue #3d6fb6": chroma_pct(blue), "green #4f9a4a": chroma_pct(green)}

    ok = (checks["LUT_3D_SIZE"] == N and checks["rows"] == N**3 and checks["values_in_0_1"]
          and checks["red_fastest_ordering_max_err"] < 1e-5 and checks["row1_is_r_step"]
          and checks["outputs_at_exact_0"] == 0 and checks["outputs_at_exact_1"] == 0
          and checks["neutral_axis_strictly_increasing"] and checks["shadows_teal_free"]
          and checks["max_neighbour_step"] < 3 * checks["identity_neighbour_step"]
          and all(abs(s["hue_shift_deg"]) < 3 and abs(s["C_out"] - s["C_in"]) < 2 for s in skin))
    checks["ALL_PASS"] = bool(ok)
    with open(os.path.join(ROOT, "validation.json"), "w") as f:
        json.dump(checks, f, indent=1)

    # ---- data for the page: exact .cube values as uint16 (precision 1/65535, below the file's 6 decimals' meaning for 8/10-bit)
    q = np.round(rows * 65535).astype("<u2").tobytes()
    curve_x = np.linspace(0, 1, 65)
    page = {"size": N, "title": TITLE, "b64": base64.b64encode(q).decode(),
            "curve": [round(float(v), 4) for v in TONE(curve_x)], "curvePoints": CURVE,
            "mst": MST, "checks": checks,
            "skinBand": {"full": SKIN_HUE, "edge": SKIN_EDGE, "protect": SKIN_PROTECT}}
    with open(os.path.join(ROOT, "lut-data.js"), "w") as f:
        f.write("/* generated by tools/build_lut.py from FitnessClean_33.cube; do not edit */\nwindow.LUTDATA=" + json.dumps(page, separators=(",", ":")) + ";\n")

    print("ALL_PASS", ok)
    for k, v in checks.items():
        if k not in ("skin", "grey_tint"):
            print(f"  {k}: {v}")
    print("  grey_tint:", [(g["in"], g["a"], g["b"]) for g in checks["grey_tint"]])
    for s in skin:
        print(f"  MST{s['mst']:>2} {s['hex']} -> {s['out']}  hue {s['hsv_hue']:5.1f}  dHue {s['hue_shift_deg']:+.2f}  C {s['C_in']}->{s['C_out']} ({s['chroma_change_pct']}%)  L {s['L_in']}->{s['L_out']}")


if __name__ == "__main__":
    main()
