# 30-second opener

`index.html` is the film: one self-contained page (GSAP, fonts and logo inlined). It autoplays and loops;
`?debug=1` adds a scrub bar, `?clean=1` holds it at frame 0 for rendering.

Edit `src.html`, then rebuild and render:

```bash
npm i gsap@3.12.5            # once, in this folder (build.py inlines node_modules/gsap/dist/gsap.min.js)
python3 build.py              # src.html -> index.html
node snap.cjs shots 2 9 16 21 28          # stills at chosen seconds, to check frames
node render.cjs video.mp4 60              # every frame by seeking the timeline; writes cues.json too
python3 sound.py cues.json sound.wav      # synthesised music + effects on the cues
ffmpeg -i video.mp4 -i sound.wav -af "volume=0.2dB,alimiter=limit=0.85" -c:v copy -c:a aac -b:a 256k -shortest out.mp4
```
