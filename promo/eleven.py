# Generates the intro's music and sound effects with the ElevenLabs API, into promo/audio/.
# sound.py uses a file from there in place of its synthesised version whenever one exists.
# usage: ELEVENLABS_API_KEY=... python3 promo/eleven.py [only_name ...]
import json, os, sys, urllib.request
KEY = os.environ.get('ELEVENLABS_API_KEY') or sys.exit('set ELEVENLABS_API_KEY')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audio')
os.makedirs(OUT, exist_ok=True)

MUSIC = ("Instrumental launch-trailer track for a developer product, 120 BPM, D minor. 0-6 s: dreamy analog synth pad and a "
         "soft plucked arpeggio, no drums, building. At 6 s a clean drop: punchy kick, tight claps, crisp hi-hats, warm "
         "sidechained synth bass, glossy modern synthwave. 17-18 s: drums cut out for a short riser. 18 s: big hit and the "
         "full groove returns, then a smooth ending with the last chord ringing out by 23 s. No vocals.")
SFX = {   # name: (prompt, seconds)
    'logo':     ("Bright magical shimmer chime with a soft airy whoosh, sleek tech logo reveal", 1.6),
    'word':     ("Short soft deep punchy thud hit for kinetic typography, tight and clean", 0.5),
    'whoosh':   ("Fast clean airy whoosh transition, modern UI motion graphics", 0.8),
    'whoosh_down': ("Smooth downward swoosh, airy transition out, modern motion graphics", 0.9),
    'impact':   ("Deep cinematic sub impact boom with short tail, modern trailer hit", 1.5),
    'tick':     ("Single tiny crisp digital counter tick, very short click", 0.5),
    'ding':     ("Bright clean success ding notification, glassy bell", 1.2),
    'swipe':    ("Quick smartphone screen swipe, soft finger swoosh on glass, UI page transition", 0.5),
    'riser':    ("Short tension riser building up with white noise sweep, ends abruptly", 1.3),
    'key':      ("Single mechanical keyboard key press, crisp clicky, close mic", 0.5),
    'button':   ("Satisfying UI button tap click with a soft pop", 0.5),
}

def post(path, body, out):
    req = urllib.request.Request('https://api.elevenlabs.io' + path, data=json.dumps(body).encode(),
                                 headers={'xi-api-key': KEY, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
    with urllib.request.urlopen(req, timeout=300) as r, open(out, 'wb') as f: f.write(r.read())
    print('wrote', out)

only = set(sys.argv[1:])
if not only or 'music' in only:
    post('/v1/music', {'prompt': MUSIC, 'music_length_ms': 23000, 'force_instrumental': True}, os.path.join(OUT, 'music.mp3'))
for name, (text, secs) in SFX.items():
    if only and name not in only: continue
    post('/v1/sound-generation', {'text': text, 'duration_seconds': secs, 'prompt_influence': 0.6}, os.path.join(OUT, name + '.mp3'))
