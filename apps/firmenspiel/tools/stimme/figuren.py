"""Wer womit spricht. stimme: Anteile der mitgelieferten Supertonic-Stimmen, tempo: 1.0 ist das eigene Tempo der Stimme.
Jede Mischung ist eine eigene, entworfene Stimme. Die Ähnlichkeit zweier Figuren bleibt unter 0,88 (WeSpeaker, 1 wäre gleich), Grundton in Hz als Anhalt."""
FIGUR = {
    'clara':     {'stimme': {'F2': .7, 'F4': .3}, 'tempo': .93},  # hell und herzlich, um 210
    'sophie':    {'stimme': {'F4': 1}, 'tempo': .92},             # schnell, klar, um 207
    'miriam':    {'stimme': {'F5': 1}, 'tempo': .97},             # warm und sanft, um 161
    'anna':      {'stimme': {'F1': 1}, 'tempo': .97},             # präzise, trocken, um 192
    'elif':      {'stimme': {'F1': .5, 'F4': .5}, 'tempo': .95},  # lebhaft, um 189
    'katharina': {'stimme': {'F2': .5, 'F5': .5}, 'tempo': .95},  # pointiert, um 174
    'nova':      {'stimme': {'F1': .5, 'F3': .5}, 'tempo': 1.04}, # KI-Kollegin, freundlich und knapp, um 184
    'kira':      {'stimme': {'F3': 1}, 'tempo': 1.02},            # ruhig und klar, um 185
    'jonas':     {'stimme': {'M1': .5, 'M4': .5}, 'tempo': .99},  # gesellig, um 125
    'tobias':    {'stimme': {'M2': .5, 'M4': .5}, 'tempo': .93},  # geduldig, um 110
    'lukas':     {'stimme': {'M1': 1}, 'tempo': 1.0},             # freundlich hartnäckig, um 132
    'felix':     {'stimme': {'M4': 1}, 'tempo': .99},             # jung, wissbegierig, um 119
    'paul':      {'stimme': {'M2': 1}, 'tempo': .91},             # ruhig, gründlich, um 86
    'david':     {'stimme': {'M5': 1}, 'tempo': 1.0},             # entspannt, um 84
    'max':       {'stimme': {'M3': 1}, 'tempo': .88},             # gelassen, sachlich, um 102
    # KI-Kollegen neben Nova (data/kollegen.js)
    'luma':      {'stimme': {'F4': .5, 'F5': .5}, 'tempo': .93},  # E-Mail, weich, um 168
    'kiwi':      {'stimme': {'F1': .5, 'F2': .5}, 'tempo': .98},  # Termine, munter, um 190
    'echo':      {'stimme': {'M4': .5, 'M5': .5}, 'tempo': 1.0},  # Gespräche, ruhig, um 100
    'byte':      {'stimme': {'M2': .5, 'M3': .5}, 'tempo': .92},  # Dokumente, tief und klar, um 90
}
