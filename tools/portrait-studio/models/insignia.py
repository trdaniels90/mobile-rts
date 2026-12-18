"""Faction insignia for the portrait models: configurable decal material, never baked into a model (Phase 2.3, owner).

A model asks for a slot (insignia_rgba('rebels', 'door')); the picture comes from tools/portrait-studio/insignia/:
  <faction>-<slot>.png   (a picture made for that place, e.g. rebels-door.png, rebels-sign.png), else
  <faction>.png          (one picture for every place), else
  nothing: the slot stays bare paint (the model places no decal).
Pictures are RGBA, square or not; the decal keeps their aspect. The Rebels have none for now: the jackal was temporary and
must not become part of any vehicle, structure or portrait (owner, Phase 2.3), and no replacement is to be designed here.
The HUD's emblem is separate (art/insignia/<faction>.png, baked by tools/bake-hud.js), and replaceable on its own.
RH_INSIGNIA (an env var) points at another folder, to try a design without touching this one."""
import os

DIR = os.environ.get('RH_INSIGNIA') or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'insignia')


def insignia_path(faction, slot=None):
    for n in ([f'{faction}-{slot}.png'] if slot else []) + [f'{faction}.png']:
        p = os.path.join(DIR, n)
        if os.path.isfile(p): return p
    return None


def insignia_rgba(faction, slot=None):
    """The PIL RGBA picture for this faction's insignia in this slot, or None (leave the slot bare)."""
    p = insignia_path(faction, slot)
    if not p: return None
    from PIL import Image
    return Image.open(p).convert('RGBA')
