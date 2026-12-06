"""Writes FitnessClean.xmp, a Lightroom / Camera Raw preset (crs namespace) matched to the .cube by hand.

The tone curve points are the exact points the LUT uses (imported from build_lut.py). The colour work is an
approximation in Lightroom's own controls: Vibrance for the muted-colour boost, small Orange/Red saturation
cuts so skin gets roughly the same 'protected' treatment, Color Grading for warm highlights and neutral shadows.
Exposure, white balance, profile and lens settings are deliberately NOT in the preset, so it never undoes
the correction you made first.
"""
import os, sys, uuid
import xml.dom.minidom
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_lut import CURVE

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = "Fitness Clean"
S = {  # crs attribute -> value
    "Vibrance": "+10", "Saturation": "0",
    "SaturationAdjustmentRed": "-4", "SaturationAdjustmentOrange": "-8", "SaturationAdjustmentYellow": "0",
    "SaturationAdjustmentGreen": "0", "SaturationAdjustmentAqua": "0", "SaturationAdjustmentBlue": "+4",
    "SaturationAdjustmentPurple": "0", "SaturationAdjustmentMagenta": "0",
    "HueAdjustmentRed": "0", "HueAdjustmentOrange": "0", "HueAdjustmentYellow": "0", "HueAdjustmentGreen": "0",
    "HueAdjustmentAqua": "0", "HueAdjustmentBlue": "0", "HueAdjustmentPurple": "0", "HueAdjustmentMagenta": "0",
    "LuminanceAdjustmentRed": "0", "LuminanceAdjustmentOrange": "0", "LuminanceAdjustmentYellow": "0",
    "LuminanceAdjustmentGreen": "0", "LuminanceAdjustmentAqua": "0", "LuminanceAdjustmentBlue": "0",
    "LuminanceAdjustmentPurple": "0", "LuminanceAdjustmentMagenta": "0",
    # Color Grading (stored in the SplitToning* / ColorGrade* keys since Process Version 2012 / LR 10)
    "SplitToningShadowHue": "40", "SplitToningShadowSaturation": "2",
    "SplitToningHighlightHue": "45", "SplitToningHighlightSaturation": "8",
    "SplitToningBalance": "0", "ColorGradeMidtoneHue": "0", "ColorGradeMidtoneSat": "0",
    "ColorGradeShadowLum": "0", "ColorGradeMidtoneLum": "0", "ColorGradeHighlightLum": "0",
    "ColorGradeBlending": "50", "ColorGradeGlobalHue": "0", "ColorGradeGlobalSat": "0", "ColorGradeGlobalLum": "0",
    "ToneCurveName2012": "Custom",
}
FLAGS = {"PresetType": "Normal", "Cluster": "", "UUID": uuid.uuid5(uuid.NAMESPACE_URL, "fitness-clean-v1").hex.upper(),
         "SupportsAmount": "False", "SupportsAmount2": "True", "SupportsColor": "True", "SupportsMonochrome": "False",
         "SupportsHighDynamicRange": "True", "SupportsNormalDynamicRange": "True", "SupportsSceneReferred": "True",
         "SupportsOutputReferred": "True", "RequiresRGBTables": "False", "CameraModelRestriction": "",
         "Copyright": "", "ContactInfo": "", "Version": "16.0", "ProcessVersion": "11.0", "HasSettings": "True"}


def alt(tag, text):
    return f'   <crs:{tag}>\n    <rdf:Alt>\n     <rdf:li xml:lang="x-default">{text}</rdf:li>\n    </rdf:Alt>\n   </crs:{tag}>\n'


def seq(tag, pts):
    items = "".join(f"     <rdf:li>{x}, {y}</rdf:li>\n" for x, y in pts)
    return f"   <crs:{tag}>\n    <rdf:Seq>\n{items}    </rdf:Seq>\n   </crs:{tag}>\n"


attrs = "".join(f'\n    crs:{k}="{v}"' for k, v in {**FLAGS, **S}.items())
body = (alt("Name", NAME) + alt("ShortName", NAME) + alt("SortName", NAME) + alt("Group", NAME)
        + alt("Description", "Clean contrast, warm highlights, neutral shadows, skin-safe saturation. Apply after exposure and white balance. Matches FitnessClean_33.cube.")
        + seq("ToneCurvePV2012", CURVE)
        + seq("ToneCurvePV2012Red", [(0, 0), (255, 255)]) + seq("ToneCurvePV2012Green", [(0, 0), (255, 255)])
        + seq("ToneCurvePV2012Blue", [(0, 0), (255, 255)]))
xmp = f'''<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Adobe XMP Core 7.0-c000 1.000000, 0000/00/00-00:00:00        ">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"{attrs}>
{body}  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
'''
path = os.path.join(ROOT, "FitnessClean.xmp")
open(path, "w", newline="\n").write(xmp)
xml.dom.minidom.parse(path)  # raises if the XML is malformed
print("wrote", path, "and it parses as XML")
